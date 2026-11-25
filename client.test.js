const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadCapabilities() {
  let capabilities = null;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'client.js'), 'utf8'), {
    URL,
    window: { location: { href: 'https://example.test/card-priority/' } },
    TrelloPowerUp: { initialize: (registered) => { capabilities = registered; } }
  });
  return capabilities;
}

function fakeTrelloWithStoredKeys(storedKeyByCardId) {
  return {
    get: (cardId, visibility, key, defaultValue) => Promise.resolve(
      cardId in storedKeyByCardId ? storedKeyByCardId[cardId] : defaultValue
    )
  };
}

test('sort by priority: high, medium, low, then unset or unknown, keeping list order within a level', async () => {
  const sortByPriority = loadCapabilities()['list-sorters']()[0].callback;
  const storedKeyByCardId = { c2: 'low', c3: 'high', c5: 'medium', c6: 'urgent', c8: 'high', c11: 'medium' };
  const cards = Array.from({ length: 12 }, (_, index) => ({ id: 'c' + index }));

  const result = await sortByPriority(fakeTrelloWithStoredKeys(storedKeyByCardId), { cards });

  assert.deepStrictEqual([...result.sortedIds], [
    'c3', 'c8', 'c5', 'c11', 'c2',
    'c0', 'c1', 'c4', 'c6', 'c7', 'c9', 'c10'
  ]);
});
