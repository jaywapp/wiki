import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { splitContent, writeSplitContent } from '../scripts/split-content.mjs';
import { createContentSource, documentUrl } from '../src/content-source.js';
import { readSorts, activeSort, createPositions } from '../src/view-state.js';

const doc = (name, text) => ({ id: name, path: name, title: name, category: 'c', tags: ['t'], updated: '2026-01-01', markdown: `# ${name}`, text, description: 'd', sourceUrl: 'https://example.com' });
const payload = { repository: 'r', branch: 'b', commit: 'abc', generatedAt: '2026-01-01', documents: [doc('ai/한 글.md', 'x'.repeat(1301)), doc('b.md', '')] };

test('the index carries the listing but neither markdown nor body text', () => {
  const { index, search, bodies } = splitContent(payload);
  assert.equal(index.commit, 'abc');
  assert.deepEqual(index.documents.map(item => item.readMinutes), [3, 1]);
  for (const item of index.documents) {
    assert.ok(!('markdown' in item) && !('text' in item));
    assert.ok(item.title && item.path && item.sourceUrl && item.description);
  }
  assert.equal(search['ai/한 글.md'].length, 1301);
  assert.equal(bodies[1].markdown, '# b.md');
});

test('each document is written to its own file and removed documents do not linger', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'wiki-split-'));
  const target = path.join(root, 'data');
  try {
    await mkdir(path.join(target, 'docs'), { recursive: true });
    await writeFile(path.join(target, 'docs', 'old.md.json'), '{}');
    await writeSplitContent(payload, target);
    assert.deepEqual((await readdir(path.join(target, 'docs'))).sort(), ['ai', 'b.md.json']);
    assert.equal(JSON.parse(await readFile(path.join(target, 'docs', 'ai', '한 글.md.json'), 'utf8')).markdown, '# ai/한 글.md');
    assert.equal(JSON.parse(await readFile(path.join(target, 'index.json'), 'utf8')).documents.length, 2);
    await assert.rejects(writeSplitContent({ documents: [doc('../../escape.md', '')] }, target), /Refusing/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('documents are fetched once, on demand, and a failed request can be retried', async () => {
  assert.equal(documentUrl('ai/한 글.md'), '/data/docs/ai/%ED%95%9C%20%EA%B8%80.md.json');
  const calls = [];
  let online = false;
  const source = createContentSource(async url => {
    calls.push(url);
    return online ? { ok: true, json: async () => ({ markdown: '# ok' }) } : { ok: false };
  });
  await assert.rejects(source.loadBody('b.md'));
  assert.equal(source.cachedBody('b.md'), undefined);
  online = true;
  assert.deepEqual(await Promise.all([source.loadBody('b.md'), source.loadBody('b.md')]), ['# ok', '# ok']);
  assert.equal(source.cachedBody('b.md'), '# ok');
  assert.equal(calls.length, 2);
});

test('a search starts by relevance whatever browsing order is remembered', () => {
  const order = options => activeSort({ query: options.query, ...readSorts(options) });
  assert.equal(order({ query: 'mcp', preference: 'new' }), 'relevance');
  assert.equal(order({ query: 'mcp', param: 'old', preference: 'new' }), 'old');
  assert.equal(order({ query: '', preference: 'title' }), 'title');
  assert.equal(order({ query: ' ', param: 'relevance', preference: 'relevance' }), 'new');
  assert.equal(order({ query: '', param: 'broken' }), 'new');
  assert.equal(readSorts({ query: 'mcp', param: 'old', preference: 'title' }).sort, 'title');
});

test('positions survive a reload, stay bounded and tolerate blocked storage', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const positions = createPositions(storage);
  for (let index = 0; index < 120; index++) positions.set(`k${index}`, { y: index, count: 50 });
  positions.save();
  const restored = createPositions(storage);
  assert.deepEqual(restored.get('k119'), { y: 119, count: 50 });
  assert.equal(restored.get('k0'), undefined);
  assert.equal(createPositions(null).get('k1'), undefined);
  assert.doesNotThrow(() => createPositions(null).save());
});
