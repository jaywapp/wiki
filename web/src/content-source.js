// Loads the catalogue first and everything heavier only when it is needed.
export const documentUrl = path => `/data/docs/${path.split('/').map(encodeURIComponent).join('/')}.json`;

export function createContentSource(request = (...args) => fetch(...args)) {
  const bodies = new Map();
  let search;
  async function json(url) {
    const response = await request(url);
    if (!response.ok) throw new Error(`Content unavailable: ${url}`);
    return response.json();
  }
  return {
    loadIndex: () => json('/data/index.json'),
    // Markdown that is already in memory, or undefined.
    cachedBody: path => bodies.get(path)?.markdown,
    loadBody(path) {
      let entry = bodies.get(path);
      if (!entry) {
        entry = {};
        entry.promise = json(documentUrl(path)).then(body => {
          if (typeof body?.markdown !== 'string') throw new Error(`Invalid document: ${path}`);
          return (entry.markdown = body.markdown);
        });
        // Forget failures so the next attempt asks the network again.
        entry.promise.catch(() => bodies.delete(path));
        bodies.set(path, entry);
      }
      return entry.promise;
    },
    loadSearch() {
      if (!search) {
        search = json('/data/search.json');
        search.catch(() => { search = undefined; });
      }
      return search;
    },
  };
}
