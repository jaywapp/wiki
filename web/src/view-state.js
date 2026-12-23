const SORTS = ['new', 'old', 'title', 'reverse', 'relevance'];
const BROWSE_SORTS = SORTS.filter(sort => sort !== 'relevance');
const pick = (allowed, ...values) => values.find(value => allowed.includes(value));

// Browsing and searching keep separate orders: relevance means nothing without a query,
// and a remembered browsing order must not bury the best match of a search.
export function readSorts({ query, param, preference }) {
  const searching = Boolean(query?.trim());
  return {
    sort: pick(BROWSE_SORTS, searching ? undefined : param, preference, 'new'),
    searchSort: pick(SORTS, searching ? param : undefined, 'relevance'),
  };
}
export const activeSort = ({ query, sort, searchSort }) => query?.trim() ? searchSort : sort;

// Scroll position and list length per history entry, kept across reloads of the same tab.
const LIMIT = 100;
export function createPositions(storage, name = 'wiki-positions') {
  let entries = new Map();
  try {
    const saved = JSON.parse(storage.getItem(name));
    if (Array.isArray(saved)) entries = new Map(saved.filter(item => Array.isArray(item) && item.length === 2));
  } catch {}
  return {
    get: key => entries.get(key),
    set(key, position) {
      entries.delete(key);
      entries.set(key, position);
      if (entries.size > LIMIT) entries.delete(entries.keys().next().value);
    },
    save() { try { storage.setItem(name, JSON.stringify([...entries])); } catch {} },
  };
}
