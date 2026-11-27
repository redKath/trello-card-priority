const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadSortByPriority() {
  let capabilities = null;
  const context = {
    TrelloPowerUp: { initialize: (registered) => { capabilities = registered; } }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'client.js'), 'utf8'), context);
  return capabilities['list-sorters']()[0].callback;
}

const card = (id, ...labelNames) => ({
  id,
  labels: labelNames.map((name) => ({ name }))
});

test('sort by priority: High, Medium, Low, then unset, keeping list order within a level', () => {
  const sortByPriority = loadSortByPriority();
  const cards = [
    card('c0'),
    card('c1', 'Bug'),
    card('c2', 'Low'),
    card('c3', 'High'),
    card('c4', ''),
    card('c5', 'Medium'),
    card('c6', 'Urgent'),
    card('c7', 'High'),
    card('c8', 'Medium'),
    { id: 'c9' }
  ];

  const result = sortByPriority(null, { cards });

  assert.deepStrictEqual([...result.sortedIds], [
    'c3', 'c7',
    'c5', 'c8',
    'c2',
    'c0', 'c1', 'c4', 'c6', 'c9'
  ]);
  assert.deepStrictEqual(cards.map((c) => c.id), [
    'c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9'
  ]);
});

test('sort by priority: matches labels case-insensitively and ignores surrounding spaces', () => {
  const sortByPriority = loadSortByPriority();
  const cards = [
    card('c0', ' low '),
    card('c1', 'HIGH'),
    card('c2', '  Medium')
  ];

  const result = sortByPriority(null, { cards });

  assert.deepStrictEqual([...result.sortedIds], ['c1', 'c2', 'c0']);
});

test('sort by priority: uses the highest priority label when a card has several', () => {
  const sortByPriority = loadSortByPriority();
  const cards = [
    card('c0', 'Medium'),
    card('c1', 'Low', 'High'),
    card('c2', 'Bug', 'Low', 'Medium'),
    { id: 'c3', labels: [null, { name: null }, { name: 'Low' }] }
  ];

  const result = sortByPriority(null, { cards });

  assert.deepStrictEqual([...result.sortedIds], ['c1', 'c0', 'c2', 'c3']);
});

test('sort by priority: returns empty sortedIds for an empty list', () => {
  const sortByPriority = loadSortByPriority();

  const result = sortByPriority(null, { cards: [] });

  assert.deepStrictEqual([...result.sortedIds], []);
});

test('sort by priority: throws TypeError when opts.cards is missing or not an array', () => {
  const sortByPriority = loadSortByPriority();

  for (const badOpts of [undefined, null, {}, { cards: null }, { cards: 'c1' }]) {
    assert.throws(() => sortByPriority(null, badOpts), {
      name: 'TypeError',
      message: /opts\.cards/
    });
  }
});
