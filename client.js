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

function labelName(priority) {
  return 'Priority: ' + priority.label;
}

// Labels are matched by name, so a hand-renamed priority label is ignored and a fresh one gets created.
function planLabelChanges(cardLabels, boardLabels, priority) {
  const priorityNames = PRIORITIES.map(labelName);
  const targetName = priority ? labelName(priority) : null;
  const removeIds = cardLabels
    .filter((label) => priorityNames.includes(label.name) && label.name !== targetName)
    .map((label) => label.id);
  if (!priority || cardLabels.some((label) => label.name === targetName)) {
    return { removeIds, addId: null, createLabel: null };
  }
  const existing = boardLabels.find((label) => label.name === targetName);
  return {
    removeIds,
    addId: existing ? existing.id : null,
    createLabel: existing ? null : { name: targetName, color: priority.color }
  };
}

class LabelSyncError extends Error {}

async function trelloRequest(token, method, path, params) {
  const query = new URLSearchParams(Object.assign({ key: APP_KEY, token: token }, params));
  let response;
  try {
    response = await fetch('https://api.trello.com/1' + path + '?' + query, { method: method });
  } catch (networkError) {
    throw new LabelSyncError(method + ' ' + path + ' -> network error', { cause: networkError });
  }
  if (!response.ok) throw new LabelSyncError(method + ' ' + path + ' -> ' + response.status);
  return response.json();
}

async function createBoardLabel(token, boardId, label) {
  const created = await trelloRequest(token, 'POST', '/boards/' + encodeURIComponent(boardId) + '/labels', label);
  if (!created || typeof created.id !== 'string') throw new LabelSyncError('POST /boards/labels -> response has no label id');
  return created.id;
}

async function syncPriorityLabel(t, priority) {
  const api = t.getRestApi();
  if (!(await api.isAuthorized())) return;
  const [card, board, token] = await Promise.all([t.card('id', 'labels'), t.board('id', 'labels'), api.getToken()]);
  const plan = planLabelChanges(card.labels, board.labels, priority);
  const cardPath = '/cards/' + encodeURIComponent(card.id) + '/idLabels';
  try {
    const addId = plan.createLabel ? await createBoardLabel(token, board.id, plan.createLabel) : plan.addId;
    await Promise.all(plan.removeIds.map((id) => trelloRequest(token, 'DELETE', cardPath + '/' + encodeURIComponent(id))));
    if (addId) await trelloRequest(token, 'POST', cardPath, { value: addId });
  } catch (err) {
    if (!(err instanceof LabelSyncError)) throw err;
    console.error('[syncPriorityLabel] failed', err);
  }
}

function openAuthorization(t) {
  return t.popup({ title: 'Enable label filter', url: './authorize.html', height: 140 });
}

function saveAndClose(storageWrite, priority, t) {
  return storageWrite
    .then(() => syncPriorityLabel(t, priority))
    .then(() => t.closePopup());
}

async function openPriorityPicker(t) {
  const items = PRIORITIES.map((priority) => ({
    text: priority.label,
    callback: (popupT) => saveAndClose(popupT.set('card', 'shared', STORAGE_KEY, priority.key), priority, popupT)
  }));
  items.push({
    text: 'Clear priority',
    callback: (popupT) => saveAndClose(popupT.remove('card', 'shared', STORAGE_KEY), null, popupT)
  });
  if (!(await t.getRestApi().isAuthorized())) items.push({ text: 'Enable label filter…', callback: openAuthorization });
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
  
  'list-sorters': () => [{ text: 'Sort by priority', callback: sortCardsByPriority }],
  
  'authorization-status': (t) => t.getRestApi().isAuthorized().then((authorized) => ({ authorized: authorized })),
  
  'show-authorization': openAuthorization
}, { appKey: APP_KEY, appName: APP_NAME });
