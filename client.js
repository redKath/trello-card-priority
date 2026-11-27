/* global TrelloPowerUp */

// Ordered highest to lowest; names match board labels case-insensitively.
const PRIORITIES = ['High', 'Medium', 'Low'];
const UNSET_RANK = PRIORITIES.length;
const RANK_BY_LABEL = new Map(
  PRIORITIES.map((name, rank) => [name.trim().toLowerCase(), rank])
);

function cardRank(card) {
  let best = UNSET_RANK;
  for (const label of card.labels || []) {
    if (!label || typeof label.name !== 'string') continue;
    const rank = RANK_BY_LABEL.get(label.name.trim().toLowerCase());
    if (rank !== undefined && rank < best) best = rank;
  }
  return best;
}

function byRankThenListOrder(a, b) {
  return (a.rank - b.rank) || (a.listIndex - b.listIndex);
}

function sortCardsByPriority(t, opts) {
  if (!opts || !Array.isArray(opts.cards)) {
    throw new TypeError('opts.cards must be an array');
  }
  const rows = opts.cards.map((card, listIndex) => ({
    id: card.id,
    rank: cardRank(card),
    listIndex
  }));
  rows.sort(byRankThenListOrder);
  return { sortedIds: rows.map((row) => row.id) };
}

TrelloPowerUp.initialize({
  'list-sorters': () => [{ text: 'Sort by priority', callback: sortCardsByPriority }]
});
