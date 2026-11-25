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
const SORT_READ_BATCH_SIZE = 10;
const ICON_URL = new URL('./icon.svg', window.location.href).href;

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

async function readCardRanks(t, cards) {
  const rows = [];
  for (let start = 0; start < cards.length; start += SORT_READ_BATCH_SIZE) {
    const batch = cards.slice(start, start + SORT_READ_BATCH_SIZE);
    const storedKeys = await Promise.all(batch.map((card) => t.get(card.id, 'shared', STORAGE_KEY, null)));
    storedKeys.forEach((storedKey, offset) => {
      const priority = findPriority(storedKey);
      rows.push({ id: batch[offset].id, rank: priority ? priority.rank : UNSET_RANK, listIndex: start + offset });
    });
  }
  return rows;
}

function byRankThenListOrder(a, b) {
  return (a.rank - b.rank) || (a.listIndex - b.listIndex);
}

async function sortCardsByPriority(t, opts) {
  const rows = await readCardRanks(t, opts.cards);
  rows.sort(byRankThenListOrder);
  return { sortedIds: rows.map((row) => row.id) };
}

TrelloPowerUp.initialize({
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
