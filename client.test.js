const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const toPlain = (value) => JSON.parse(JSON.stringify(value));

function loadClient(globals = {}) {
  let capabilities = null;
  const context = {
    URL,
    ...globals,
    window: { location: { href: 'https://example.test/card-priority/' } },
    TrelloPowerUp: { initialize: (registered) => { capabilities = registered; } }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'client.js'), 'utf8'), context);
  return {
    capabilities,
    buildThresholds: context.buildThresholds,
    loadBoardListsWithPriority: context.loadBoardListsWithPriority,
    filterListsByThreshold: context.filterListsByThreshold
  };
}

function fakeTrello(storedKeyByCardId, lists = []) {
  return {
    get: (cardId, visibility, key, defaultValue) => Promise.resolve(
      cardId in storedKeyByCardId ? storedKeyByCardId[cardId] : defaultValue
    ),
    lists: () => Promise.resolve(lists)
  };
}

test('sort by priority: high, medium, low, then unset or unknown, keeping list order within a level', async () => {
  const sortByPriority = loadClient().capabilities['list-sorters']()[0].callback;
  const storedKeyByCardId = { c2: 'low', c3: 'high', c5: 'medium', c6: 'urgent', c8: 'high', c11: 'medium' };
  const cards = Array.from({ length: 12 }, (_, index) => ({ id: 'c' + index }));

  const result = await sortByPriority(fakeTrello(storedKeyByCardId), { cards });

  assert.deepStrictEqual([...result.sortedIds], [
    'c3', 'c8', 'c5', 'c11', 'c2',
    'c0', 'c1', 'c4', 'c6', 'c7', 'c9', 'c10'
  ]);
});

test('sort by priority: rejects with TypeError when opts.cards is missing or not an array', async () => {
  const sortByPriority = loadClient().capabilities['list-sorters']()[0].callback;

  for (const badOpts of [undefined, null, {}, { cards: null }, { cards: 'c1' }]) {
    await assert.rejects(
      () => sortByPriority(fakeTrello({}), badOpts),
      { name: 'TypeError', message: /opts\.cards/ }
    );
  }
});

test('board button opens the priority filter board bar', () => {
  const button = loadClient().capabilities['board-buttons']()[0];
  let opened = null;
  const fakeT = { boardBar: (opts) => { opened = opts; return 'bar'; } };

  assert.strictEqual(button.text, 'Priority');
  assert.strictEqual(button.icon.dark, 'https://example.test/card-priority/icon-light.svg');
  assert.strictEqual(button.icon.light, 'https://example.test/card-priority/icon.svg');
  assert.strictEqual(button.callback(fakeT), 'bar');
  assert.deepStrictEqual(toPlain(opened), {
    url: 'https://example.test/card-priority/filter.html',
    height: 360,
    resizable: true,
    title: 'Filter by priority'
  });
});

test('thresholds cover High only, Medium or higher, and Any priority', () => {
  const { buildThresholds } = loadClient();

  assert.deepStrictEqual(toPlain(buildThresholds()), [
    { label: 'High only', maxRank: 1 },
    { label: 'Medium or higher', maxRank: 2 },
    { label: 'Any priority', maxRank: 3 }
  ]);
});

test('filter panel: loads priorities across lists, filters by threshold, preserves card order, and drops empty lists', async () => {
  const { loadBoardListsWithPriority, filterListsByThreshold } = loadClient();
  const boardLists = [
    { id: 'l1', name: 'To Do', cards: [{ id: 'c1', name: 'Low card' }, { id: 'c2', name: 'High card' }, { id: 'c3', name: 'Unset card' }] },
    { id: 'l2', name: 'Doing', cards: [{ id: 'c4', name: 'No priority' }] },
    { id: 'l3', name: 'Review', cards: [{ id: 'c5', name: 'Med card' }, { id: 'c6', name: 'Second High' }] }
  ];
  const stored = { c1: 'low', c2: 'high', c5: 'medium', c6: 'high' };

  const loaded = await loadBoardListsWithPriority(fakeTrello(stored, boardLists));

  const highOnly = toPlain(filterListsByThreshold(loaded, 1));
  assert.deepStrictEqual(highOnly.map((g) => [g.name, g.cards.map((c) => c.id)]), [
    ['To Do', ['c2']],
    ['Review', ['c6']]
  ]);

  const mediumOrHigher = toPlain(filterListsByThreshold(loaded, 2));
  assert.deepStrictEqual(mediumOrHigher.map((g) => [g.name, g.cards.map((c) => c.id)]), [
    ['To Do', ['c2']],
    ['Review', ['c5', 'c6']]
  ]);

  const anyPriority = toPlain(filterListsByThreshold(loaded, 3));
  assert.deepStrictEqual(anyPriority.map((g) => [g.name, g.cards.map((c) => c.id)]), [
    ['To Do', ['c1', 'c2']],
    ['Review', ['c5', 'c6']]
  ]);
});

test('loadBoardListsWithPriority rejects with TypeError when t.lists does not return an array', async () => {
  const { loadBoardListsWithPriority } = loadClient();

  for (const badLists of [null, undefined, {}, 'bad']) {
    await assert.rejects(
      () => loadBoardListsWithPriority({ lists: async () => badLists }),
      { name: 'TypeError', message: /t\.lists/ }
    );
  }
});

test('filterListsByThreshold throws TypeError on invalid lists or maxRank', () => {
  const { filterListsByThreshold } = loadClient();

  for (const badLists of [null, undefined, {}, 'bad']) {
    assert.throws(
      () => filterListsByThreshold(badLists, 1),
      { name: 'TypeError', message: /lists/ }
    );
  }
  for (const badRank of [null, undefined, '1', NaN]) {
    assert.throws(
      () => filterListsByThreshold([], badRank),
      { name: 'TypeError', message: /maxRank/ }
    );
  }
});
