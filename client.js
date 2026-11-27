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
const UNSET_FILTER_KEY = 'none';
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

function buildFilterOptions() {
  const ordered = [...PRIORITIES].sort((a, b) => a.rank - b.rank);
  return [
    ...ordered.map((priority) => ({ key: priority.key, label: priority.label, color: priority.color })),
    { key: UNSET_FILTER_KEY, label: 'No priority', color: 'none' }
  ];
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

function filterListsByPriorities(lists, selectedKeys) {
  if (!Array.isArray(lists)) {
    throw new TypeError('lists must be an array');
  }
  if (!Array.isArray(selectedKeys)) {
    throw new TypeError('selectedKeys must be an array');
  }
  const selected = new Set(selectedKeys);
  const groups = [];
  for (const list of lists) {
    const cards = (list.cards || []).filter((card) => {
      if (selected.size === 0) return true;
      const key = card.priority ? card.priority.key : UNSET_FILTER_KEY;
      return selected.has(key);
    });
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

      if (card.priority) {
        const badge = document.createElement('span');
        badge.className = 'priority-pill';
        badge.dataset.color = card.priority.color;
        badge.textContent = card.priority.label;
        button.append(badge);
      }

      const title = document.createElement('span');
      title.className = 'card-name';
      title.textContent = card.name;

      button.append(title);
      listEl.appendChild(button);
    }
    section.appendChild(listEl);
    container.appendChild(section);
  }
}

function initFilterPanel(t) {
  const options = buildFilterOptions();
  const filtersEl = document.getElementById('filters');
  const clearBtn = document.getElementById('clear');
  const summary = document.getElementById('summary');
  const results = document.getElementById('results');

  const selectedKeys = new Set();
  let loadedLists = null;
  let renderSeq = 0;

  function draw() {
    clearBtn.hidden = selectedKeys.size === 0;
    if (!loadedLists) return;
    const groups = filterListsByPriorities(loadedLists, [...selectedKeys]);
    const cardCount = groups.reduce((total, group) => total + group.cards.length, 0);
    summary.textContent = cardCount + (cardCount === 1 ? ' card' : ' cards') +
      ' in ' + groups.length + (groups.length === 1 ? ' list' : ' lists');
    renderGroups(results, groups, (cardId) => t.showCard(cardId));
  }

  for (const option of options) {
    const label = document.createElement('label');
    label.className = 'filter-option';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = option.key;
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selectedKeys.add(option.key);
      else selectedKeys.delete(option.key);
      draw();
    });

    const swatch = document.createElement('span');
    swatch.className = 'filter-swatch';
    swatch.dataset.color = option.color;
    swatch.textContent = option.label;

    label.append(checkbox, swatch);
    filtersEl.appendChild(label);
  }

  clearBtn.addEventListener('click', () => {
    selectedKeys.clear();
    for (const checkbox of filtersEl.querySelectorAll('input[type="checkbox"]')) {
      checkbox.checked = false;
    }
    draw();
  });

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
