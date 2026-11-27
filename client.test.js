const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadClient(globals = {}) {
  let capabilities = null;
  const context = {
    URL,
    URLSearchParams,
    ...globals,
    APP_KEY: 'test-key',
    APP_NAME: 'Card Priority',
    window: { location: { href: 'https://example.test/card-priority/' } },
    TrelloPowerUp: { initialize: (registered) => { capabilities = registered; } }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'client.js'), 'utf8'), context);
  return { capabilities, planLabelChanges: context.planLabelChanges, syncPriorityLabel: context.syncPriorityLabel };
}

function fakeTrelloWithStoredKeys(storedKeyByCardId) {
  return {
    get: (cardId, visibility, key, defaultValue) => Promise.resolve(
      cardId in storedKeyByCardId ? storedKeyByCardId[cardId] : defaultValue
    )
  };
}

test('sort by priority: high, medium, low, then unset or unknown, keeping list order within a level', async () => {
  const sortByPriority = loadClient().capabilities['list-sorters']()[0].callback;
  const storedKeyByCardId = { c2: 'low', c3: 'high', c5: 'medium', c6: 'urgent', c8: 'high', c11: 'medium' };
  const cards = Array.from({ length: 12 }, (_, index) => ({ id: 'c' + index }));
  
  const result = await sortByPriority(fakeTrelloWithStoredKeys(storedKeyByCardId), { cards });
  
  assert.deepStrictEqual([...result.sortedIds], [
    'c3', 'c8', 'c5', 'c11', 'c2',
    'c0', 'c1', 'c4', 'c6', 'c7', 'c9', 'c10'
  ]);
});

test('label plan: swaps priority labels, creates missing ones, leaves other labels alone', () => {
  const { planLabelChanges } = loadClient();
  const board = [
    { id: 'L-high', name: 'Priority: High' },
    { id: 'L-low', name: 'Priority: Low' },
    { id: 'L-bug', name: 'Bug' }
  ];
  const high = { key: 'high', label: 'High', color: 'red' };
  const low = { key: 'low', label: 'Low', color: 'green' };
  const medium = { key: 'medium', label: 'Medium', color: 'orange' };
  const cardWithHigh = [board[0], board[2]];
  const toPlainObject = (value) => JSON.parse(JSON.stringify(value));
  
  assert.deepStrictEqual(toPlainObject(planLabelChanges(cardWithHigh, board, low)),
    { removeIds: ['L-high'], addId: 'L-low', createLabel: null });
  assert.deepStrictEqual(toPlainObject(planLabelChanges(cardWithHigh, board, medium)),
    { removeIds: ['L-high'], addId: null, createLabel: { name: 'Priority: Medium', color: 'orange' } });
  assert.deepStrictEqual(toPlainObject(planLabelChanges(cardWithHigh, board, high)),
    { removeIds: [], addId: null, createLabel: null });
  assert.deepStrictEqual(toPlainObject(planLabelChanges(cardWithHigh, board, null)),
    { removeIds: ['L-high'], addId: null, createLabel: null });
});

function fakeLabelTrello(cardLabels, boardLabels) {
  return {
    getRestApi: () => ({ isAuthorized: async () => true, getToken: async () => 'test-token' }),
    card: async () => ({ id: 'card1', labels: cardLabels }),
    board: async () => ({ id: 'board1', labels: boardLabels })
  };
}

function fakeFetch(respond) {
  const requests = [];
  const fetch = async (url, options) => {
    const parsed = new URL(url);
    requests.push(options.method + ' ' + parsed.pathname + (parsed.searchParams.has('value') ? ' value=' + parsed.searchParams.get('value') : ''));
    return respond(options.method, parsed.pathname);
  };
  return { fetch, requests };
}

const okResponse = (body) => ({ ok: true, status: 200, json: async () => body });
const high = { key: 'high', label: 'High', color: 'red' };
const medium = { key: 'medium', label: 'Medium', color: 'orange' };

test('label sync: creates the missing label, removes the old one, adds the new one', async () => {
  const { fetch, requests } = fakeFetch((method, pathname) => okResponse(pathname === '/1/boards/board1/labels' ? { id: 'L-new' } : {}));
  const { syncPriorityLabel } = loadClient({ fetch, console });
  const highLabel = { id: 'L-high', name: 'Priority: High' };
  
  await syncPriorityLabel(fakeLabelTrello([highLabel], [highLabel]), medium);
  
  assert.deepStrictEqual(requests, [
    'POST /1/boards/board1/labels',
    'DELETE /1/cards/card1/idLabels/L-high',
    'POST /1/cards/card1/idLabels value=L-new'
  ]);
});

test('label sync: HTTP failure and missing label id are logged and do not reject', async () => {
  const cases = [
    () => ({ ok: false, status: 401, json: async () => ({}) }),
    () => okResponse({})
  ];
  for (const respond of cases) {
    const logged = [];
    const { fetch } = fakeFetch(respond);
    const { syncPriorityLabel } = loadClient({ fetch, console: { error: (...args) => logged.push(args) } });
    
    await syncPriorityLabel(fakeLabelTrello([], []), high);
    
    assert.strictEqual(logged.length, 1);
    assert.strictEqual(logged[0][0], '[syncPriorityLabel] failed');
  }
});

test('label sync: network failure is logged and does not reject', async () => {
  const logged = [];
  const fetch = async () => { throw new TypeError('Failed to fetch'); };
  const { syncPriorityLabel } = loadClient({ fetch, console: { error: (...args) => logged.push(args) } });
  
  await syncPriorityLabel(fakeLabelTrello([], [{ id: 'L-high', name: 'Priority: High' }]), high);
  
  assert.match(logged[0][1].message, /network error/);
});

test('label sync: unexpected errors are rethrown', async () => {
  const brokenJson = { ok: true, status: 200, json: async () => { throw new TypeError('bug in response parsing'); } };
  const { syncPriorityLabel } = loadClient({ fetch: async () => brokenJson, console });
  
  await assert.rejects(syncPriorityLabel(fakeLabelTrello([], []), high), TypeError);
});
