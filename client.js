/* global TrelloPowerUp */

// Never change a `key` once the team uses it: cards store the key, so a renamed key shows as "Not set".
// Labels, colors, and ranks can change freely. Lower rank sorts higher.
// Allowed colors: blue, green, orange, red, yellow, purple, pink, sky, lime, light-gray.
const PRIORITIES = [
  { key: 'high',   label: 'High',   color: 'red',    rank: 1 },
  { key: 'medium', label: 'Medium', color: 'orange', rank: 2 },
  { key: 'low',    label: 'Low',    color: 'green',  rank: 3 }
];

const STORAGE_KEY = 'priority';
const UNSET_RANK = PRIORITIES.length + 1;
const READ_BATCH_SIZE = 10;
const ICON_URL = new URL('./icon.svg', window.location.href).href;
const ICON_LIGHT_URL = new URL('./icon-light.svg', window.location.href).href;
const FILTER_URL = new URL('./filter.html', window.location.href).href;

function findPriority(storedKey) {
  return PRIORITIES.find((priority) => priority.key === storedKey) || null;
}

function getCardPriority(t) {
  return t.get('card', 'shared', STORAGE_KEY, null).then(findPriority);
}

function saveAndClose(storageWrite, t) {
  return storageWrite.then(() => t.closePopup());
}

function openPriorityPicker(t) {
  const items = PRIORITIES.map((priority) => ({
    text: priority.label,
    callback: (popupT) => saveAndClose(popupT.set('card', 'shared', STORAGE_KEY, priority.key), popupT)
  }));
  items.push({
    text: 'Clear priority',
    callback: (popupT) => saveAndClose(popupT.remove('card', 'shared', STORAGE_KEY), popupT)
  });
  return t.popup({ title: 'Set priority', items: items });
}

function openPriorityFilter(t) {
  return t.boardBar({
    url: FILTER_URL,
    height: 360,
    resizable: true,
    title: 'Filter by priority'
  });
}

async function readCardPriorities(t, cards) {
  const entries = [];
  for (let start = 0; start < cards.length; start += READ_BATCH_SIZE) {
    const batch = cards.slice(start, start + READ_BATCH_SIZE);
    const storedKeys = await Promise.all(
      batch.map((card) => t.get(card.id, 'shared', STORAGE_KEY, null))
    );
    storedKeys.forEach((storedKey, offset) => {
      entries.push({
        card: batch[offset],
        priority: findPriority(storedKey),
        listIndex: start + offset
      });
    });
  }
  return entries;
}

function byRankThenListOrder(a, b) {
  return (a.rank - b.rank) || (a.listIndex - b.listIndex);
}

async function sortCardsByPriority(t, opts) {
  if (!opts || !Array.isArray(opts.cards)) {
    throw new TypeError('opts.cards must be an array');
  }
  const entries = await readCardPriorities(t, opts.cards);
  const rows = entries.map((entry) => ({
    id: entry.card.id,
    rank: entry.priority ? entry.priority.rank : UNSET_RANK,
    listIndex: entry.listIndex
  }));
  rows.sort(byRankThenListOrder);
  return { sortedIds: rows.map((row) => row.id) };
}

function buildThresholds() {
  const ordered = [...PRIORITIES].sort((a, b) => a.rank - b.rank);
  return ordered.map((priority, index) => {
    if (index === 0) return { label: priority.label + ' only', maxRank: priority.rank };
    if (index === ordered.length - 1) return { label: 'Any priority', maxRank: priority.rank };
    return { label: priority.label + ' or higher', maxRank: priority.rank };
  });
}

async function loadBoardListsWithPriority(t) {
  const lists = await t.lists('id', 'name', 'cards');
  if (!Array.isArray(lists)) {
    throw new TypeError('t.lists must return an array');
  }
  const allCards = [];
  for (const list of lists) {
    for (const card of list.cards || []) {
      allCards.push(card);
    }
  }
  const entries = await readCardPriorities(t, allCards);
  const priorityByCardId = new Map(entries.map((entry) => [entry.card.id, entry.priority]));
  return lists.map((list) => ({
    id: list.id,
    name: list.name,
    cards: (list.cards || []).map((card) => ({
      id: card.id,
      name: card.name,
      priority: priorityByCardId.get(card.id) || null
    }))
  }));
}

function filterListsByThreshold(lists, maxRank) {
  if (!Array.isArray(lists)) {
    throw new TypeError('lists must be an array');
  }
  if (typeof maxRank !== 'number' || Number.isNaN(maxRank)) {
    throw new TypeError('maxRank must be a number');
  }
  const groups = [];
  for (const list of lists) {
    const cards = (list.cards || []).filter(
      (card) => card.priority && card.priority.rank <= maxRank
    );
    if (cards.length > 0) {
      groups.push({ id: list.id, name: list.name, cards });
    }
  }
  return groups;
}

function renderGroups(container, groups, onCardClick) {
  container.replaceChildren();
  if (groups.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No cards match this priority filter.';
    container.appendChild(empty);
    return;
  }
  for (const group of groups) {
    const section = document.createElement('section');
    section.className = 'list-group';

    const heading = document.createElement('h3');
    heading.className = 'list-title';
    heading.textContent = group.name + ' (' + group.cards.length + ')';
    section.appendChild(heading);

    const listEl = document.createElement('div');
    listEl.className = 'card-list';
    for (const card of group.cards) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'card-item';
      button.addEventListener('click', () => onCardClick(card.id));

      const badge = document.createElement('span');
      badge.className = 'priority-pill';
      badge.dataset.color = card.priority.color;
      badge.textContent = card.priority.label;

      const title = document.createElement('span');
      title.className = 'card-name';
      title.textContent = card.name;

      button.append(badge, title);
      listEl.appendChild(button);
    }
    section.appendChild(listEl);
    container.appendChild(section);
  }
}

function initFilterPanel(t) {
  const thresholds = buildThresholds();
  const controls = document.getElementById('thresholds');
  const summary = document.getElementById('summary');
  const results = document.getElementById('results');

  let activeMaxRank = thresholds[0].maxRank;
  let loadedLists = null;
  let renderSeq = 0;

  function draw() {
    for (const button of controls.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.maxRank) === activeMaxRank));
    }
    if (!loadedLists) return;
    const groups = filterListsByThreshold(loadedLists, activeMaxRank);
    const cardCount = groups.reduce((total, group) => total + group.cards.length, 0);
    summary.textContent = cardCount + (cardCount === 1 ? ' card' : ' cards') +
      ' in ' + groups.length + (groups.length === 1 ? ' list' : ' lists');
    renderGroups(results, groups, (cardId) => t.showCard(cardId));
  }

  for (const threshold of thresholds) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'threshold-btn';
    button.dataset.maxRank = String(threshold.maxRank);
    button.textContent = threshold.label;
    button.addEventListener('click', () => {
      activeMaxRank = threshold.maxRank;
      draw();
    });
    controls.appendChild(button);
  }
  draw();

  t.render(async () => {
    const seq = ++renderSeq;
    summary.textContent = 'Loading…';
    const lists = await loadBoardListsWithPriority(t);
    if (seq !== renderSeq) return;
    loadedLists = lists;
    draw();
  });
}

if (typeof document !== 'undefined' && document.body && document.body.dataset.view === 'filter') {
  initFilterPanel(TrelloPowerUp.iframe());
} else {
  TrelloPowerUp.initialize({
    'board-buttons': () => [{
      icon: { dark: ICON_LIGHT_URL, light: ICON_URL },
      text: 'Priority',
      callback: openPriorityFilter
    }],

    'card-buttons': () => [{ icon: ICON_URL, text: 'Priority', callback: openPriorityPicker }],

    'card-badges': (t) => getCardPriority(t).then((priority) => (
      priority ? [{ text: priority.label, color: priority.color }] : []
    )),

    'card-detail-badges': (t) => getCardPriority(t).then((priority) => [{
      title: 'Priority',
      text: priority ? priority.label : 'Not set',
      color: priority ? priority.color : null,
      callback: openPriorityPicker
    }]),

    'list-sorters': () => [{ text: 'Sort by priority', callback: sortCardsByPriority }]
  });
}
