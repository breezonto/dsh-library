import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  contentTypeFor,
  listDirectory,
  readLibraryFile,
  resolveMountPath,
  scanBooks,
  writeLibraryFile,
  MAX_SCAN_DEPTH,
} from '../host/files.js';
import { LibraryError } from '../host/errors.js';
import { isWithinOrEqual, normalizeDirectories, sanitizeStoredDirectories } from '../host/paths.js';
import { createSettingsStore } from '../host/settings.js';
import { createLibraryRoute } from '../host/routes.js';

async function tempRoot(t, prefix = 'dsh-library-test-') {
  const directory = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(directory, { recursive: true, force: true, maxRetries: 3 }));
  return directory;
}

async function touch(path, content = '') {
  await writeFile(path, content, 'utf8');
}

test('normalizeDirectories validates, expands and deduplicates', () => {
  assert.deepEqual(
    normalizeDirectories(['/', '/tmp/', ' /tmp']),
    ['/', '/tmp'],
  );
  assert.throws(() => normalizeDirectories('not-an-array'), (error) => error instanceof LibraryError && error.status === 400);
  assert.throws(() => normalizeDirectories(['relative/path']), (error) => error.status === 400);
  assert.throws(() => normalizeDirectories(['']), (error) => error.status === 400);
  assert.throws(() => normalizeDirectories([42]), (error) => error.status === 400);
  assert.throws(
    () => normalizeDirectories(Array.from({ length: 33 }, (_, index) => `/tmp/${index}`)),
    (error) => error.status === 400,
  );
});

test('sanitizeStoredDirectories keeps only valid absolute entries', () => {
  assert.deepEqual(
    sanitizeStoredDirectories(['/tmp/b', 3, '/tmp/b/', 'relative', '/tmp/a']),
    ['/tmp/b', '/tmp/a'],
  );
  assert.deepEqual(sanitizeStoredDirectories('not-an-array'), []);
});

test('isWithinOrEqual distinguishes sibling prefixes', () => {
  assert.equal(isWithinOrEqual('/a/b', '/a/b'), true);
  assert.equal(isWithinOrEqual('/a/b', '/a/b/c'), true);
  assert.equal(isWithinOrEqual('/a/b', '/a/bc'), false);
  assert.equal(isWithinOrEqual('/a/b', '/a'), false);
});

test('resolveMountPath confines paths, follows the most specific mount, and refuses symlinks', async (t) => {
  const root = await tempRoot(t);
  const books = join(root, 'books');
  const sub = join(root, 'sub');
  const outside = await tempRoot(t, 'dsh-library-outside-');
  await mkdir(books, { recursive: true });
  await mkdir(sub, { recursive: true });
  await touch(join(books, 'book.pdf'), 'book');
  await touch(join(sub, 'note.md'), 'note');
  await touch(join(outside, 'secret.txt'), 'secret');
  await symlink(join(outside, 'secret.txt'), join(root, 'outside-link.txt'));
  await symlink(join(sub, 'note.md'), join(root, 'inside-link.md'));

  const directories = [root, books];

  const nested = await resolveMountPath(directories, join(root, 'sub', 'note.md'));
  assert.equal(nested.path, join(root, 'sub', 'note.md'));
  assert.equal(nested.realPath, join(sub, 'note.md'));

  const specific = await resolveMountPath(directories, join(books, 'book.pdf'));
  assert.equal(specific.root, books);

  await assert.rejects(
    () => resolveMountPath(directories, join(outside, 'secret.txt')),
    (error) => error instanceof LibraryError && error.status === 403,
  );
  await assert.rejects(
    () => resolveMountPath(directories, join(root, 'outside-link.txt')),
    (error) => error.status === 403,
  );
  await assert.rejects(
    () => resolveMountPath(directories, join(root, 'inside-link.md')),
    (error) => error.status === 403,
  );
  await assert.rejects(
    () => resolveMountPath(directories, join(root, '..', 'outside', 'secret.txt')),
    (error) => error instanceof LibraryError && error.status === 403,
  );
  await assert.rejects(
    () => resolveMountPath(directories, join(root, 'missing.txt')),
    (error) => error instanceof LibraryError && error.status === 404,
  );
  await assert.rejects(
    () => resolveMountPath(directories, 'relative/path'),
    (error) => error instanceof LibraryError && error.status === 400,
  );
});

test('listDirectory returns direct children without hidden, excluded, or symlinked entries', async (t) => {
  const root = await tempRoot(t);
  const sub = join(root, 'sub');
  await mkdir(sub);
  await mkdir(join(root, '.hidden-dir'));
  await mkdir(join(root, '.git'));
  await mkdir(join(root, 'node_modules'));
  await touch(join(root, 'readme.md'), 'readme');
  await touch(join(root, '.hidden-file'), 'hidden');
  await touch(join(root, 'book.pdf'), 'pdf');
  await symlink(join(sub), join(root, 'link-dir'));
  await symlink(join(root, 'readme.md'), join(root, 'link-file.md'));

  const listing = await listDirectory([root], root);
  assert.equal(listing.path, root);
  assert.deepEqual(
    listing.entries.map((entry) => [entry.kind, entry.name]),
    [
      ['directory', 'sub'],
      ['file', 'book.pdf'],
      ['file', 'readme.md'],
    ],
  );
  assert.equal(listing.truncated, false);
  await assert.rejects(
    () => listDirectory([root], join(root, 'readme.md')),
    (error) => error instanceof LibraryError && error.status === 400,
  );
});

test('scanBooks finds nested PDFs and skips binaries, hidden entries, excluded folders, and symlinks', async (t) => {
  const root = await tempRoot(t);
  const nested = join(root, 'nested');
  const deep = join(nested, 'deep');
  await mkdir(deep, { recursive: true });
  await mkdir(join(root, '.hidden-dir'));
  await mkdir(join(root, 'node_modules'));
  await touch(join(root, 'A.pdf'), 'a');
  await touch(join(root, 'skip.txt'), 'text');
  await touch(join(root, '.hidden.pdf'), 'hidden');
  await touch(join(nested, 'B.PDF'), 'bb');
  await touch(join(deep, 'C.pdf'), 'ccc');
  await touch(join(root, '.hidden-dir', 'D.pdf'), 'd');
  await touch(join(root, 'node_modules', 'E.pdf'), 'e');
  await symlink(join(root, 'A.pdf'), join(root, 'link.pdf'));
  await symlink(nested, join(root, 'link-dir'));

  const recursive = await scanBooks([root], root, { recursive: true });
  assert.deepEqual(
    recursive.books.map((book) => book.relativePath),
    ['A.pdf', 'nested/B.PDF', 'nested/deep/C.pdf'],
  );
  assert.deepEqual(
    recursive.books.map((book) => book.title),
    ['A', 'B', 'C'],
  );
  assert.equal(typeof recursive.books[0].size, 'number');
  assert.equal(typeof recursive.books[0].mtimeMs, 'number');
  assert.equal(recursive.truncated, false);

  const shallow = await scanBooks([root], root, { recursive: false });
  assert.deepEqual(shallow.books.map((book) => book.relativePath), ['A.pdf']);
});

test('scanBooks caps traversal depth and reports truncation', async (t) => {
  const root = await tempRoot(t);
  let current = root;
  for (let depth = 1; depth <= MAX_SCAN_DEPTH + 1; depth += 1) {
    current = join(current, 'd' + depth);
    await mkdir(current);
  }
  await touch(join(root, 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'd9', 'd10', 'd11', 'd12', 'at-limit.pdf'), 'ok');
  await touch(join(current, 'past-limit.pdf'), 'too-deep');

  const result = await scanBooks([root], root, { recursive: true });
  assert.deepEqual(result.books.map((book) => book.title), ['at-limit']);
  assert.equal(result.truncated, true);
});

test('readLibraryFile and writeLibraryFile stay inside the mounts', async (t) => {
  const root = await tempRoot(t);
  await touch(join(root, 'note.md'), 'hello');
  await touch(join(root, 'paper.pdf'), 'pdf-bytes');

  const text = await readLibraryFile([root], join(root, 'note.md'));
  assert.equal(text.name, 'note.md');
  assert.equal(text.buffer.toString('utf8'), 'hello');
  assert.equal(text.contentType, 'text/plain; charset=utf-8');

  const pdf = await readLibraryFile([root], join(root, 'paper.pdf'));
  assert.equal(pdf.contentType, 'application/pdf');
  assert.equal(pdf.buffer.toString('utf8'), 'pdf-bytes');

  const written = await writeLibraryFile([root], join(root, 'note.md'), 'updated');
  assert.equal(written.size, 7);
  assert.equal((await stat(join(root, 'note.md'))).isFile(), true);
  assert.equal((await readLibraryFile([root], join(root, 'note.md'))).buffer.toString('utf8'), 'updated');

  await assert.rejects(
    () => writeLibraryFile([root], join(root, 'paper.pdf'), 'nope'),
    (error) => error instanceof LibraryError && error.status === 400,
  );
  await assert.rejects(
    () => writeLibraryFile([root], join(root, 'new.md'), 'nope'),
    (error) => error instanceof LibraryError && error.status === 404,
  );
  await assert.rejects(
    () => readLibraryFile([root], join(root, 'missing.md')),
    (error) => error instanceof LibraryError && error.status === 404,
  );
});

test('contentTypeFor serves preview types and treats unknown files as octets', () => {
  assert.equal(contentTypeFor('/x/book.pdf'), 'application/pdf');
  assert.equal(contentTypeFor('/x/cover.png'), 'image/png');
  assert.equal(contentTypeFor('/x/note.md'), 'text/plain; charset=utf-8');
  assert.equal(contentTypeFor('/x/archive.bin'), 'application/octet-stream');
});

function fakeStorage() {
  const tables = { settings: {} };
  let closes = 0;
  const unit = {
    async loadAll() {
      return { tables: structuredClone(tables), global: null };
    },
    async putRecord(table, key, value) {
      tables[table] ??= {};
      tables[table][key] = structuredClone(value);
    },
    async close() {
      closes += 1;
    },
  };
  return {
    storage: {
      backend: {
        get(name) {
          return name === 'json' ? { kv: { async open() { return unit; } } } : undefined;
        },
      },
    },
    tables,
    closes() { return closes; },
  };
}

test('settings store persists validated directories and rejects missing paths', async (t) => {
  const root = await tempRoot(t);
  const fake = fakeStorage();
  const store = createSettingsStore(fake.storage);

  assert.deepEqual(await store.getSettings(), { directories: [] });
  assert.deepEqual(await store.putSettings({ directories: [root, root] }), { directories: [root] });
  assert.deepEqual(await store.getSettings(), { directories: [root] });
  assert.deepEqual(fake.tables.settings.directories, [root]);

  await assert.rejects(
    () => store.putSettings({ directories: [join(root, 'missing')] }),
    (error) => error instanceof LibraryError && error.status === 400,
  );
  await touch(join(root, 'file.txt'), 'x');
  await assert.rejects(
    () => store.putSettings({ directories: [join(root, 'file.txt')] }),
    (error) => error instanceof LibraryError && error.status === 400,
  );
  await assert.rejects(
    () => store.putSettings({ directories: ['relative'] }),
    (error) => error instanceof LibraryError && error.status === 400,
  );
  await store.close();
  assert.equal(fake.closes(), 1);
});

function fakeRequest(url, method) {
  const listeners = new Map();
  const req = {
    url,
    method,
    aborted: false,
    on(event, listener) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(listener);
      return req;
    },
    emit(event, value) {
      for (const listener of listeners.get(event) ?? []) listener(value);
    },
  };
  return req;
}

function fakeResponse() {
  const res = {
    status: 0,
    headers: {},
    body: Buffer.alloc(0),
    writableEnded: false,
    destroyed: false,
    writeHead(status, headers) {
      res.status = status;
      res.headers = headers ?? {};
    },
    end(chunk) {
      res.writableEnded = true;
      if (chunk !== undefined) res.body = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    },
  };
  return res;
}

async function callRoute(route, { url, method = 'GET', body }) {
  const req = fakeRequest(url, method);
  const res = fakeResponse();
  const done = route.handler(req, res);
  if (body !== undefined) {
    await new Promise((resolve) => setImmediate(resolve));
    req.emit('data', Buffer.from(body));
    req.emit('end');
  }
  await done;
  return res;
}

test('HTTP route serves settings, listings, files, and vendor PDF.js assets', async (t) => {
  const root = await tempRoot(t);
  await touch(join(root, 'note.md'), 'hello');
  await mkdir(join(root, 'books'));
  await touch(join(root, 'books', 'book.pdf'), 'pdf');

  const fake = fakeStorage();
  const store = createSettingsStore(fake.storage);
  const vendorRoot = fileURLToPath(new URL('../vendor/pdfjs/', import.meta.url));
  const route = createLibraryRoute({ store, vendorRoot });
  assert.equal(route.kind, 'prefix');
  assert.equal(route.path, '/api/library');

  const putSettings = await callRoute(route, {
    url: '/api/library/settings',
    method: 'PUT',
    body: JSON.stringify({ directories: [root] }),
  });
  assert.equal(putSettings.status, 200);
  assert.deepEqual(JSON.parse(putSettings.body.toString('utf8')).directories, [root]);

  const settings = await callRoute(route, { url: '/api/library/settings' });
  assert.equal(settings.status, 200);
  assert.deepEqual(JSON.parse(settings.body.toString('utf8')), { directories: [root] });

  const listing = await callRoute(route, {
    url: '/api/library/list?path=' + encodeURIComponent(root),
  });
  assert.equal(listing.status, 200);
  assert.deepEqual(
    JSON.parse(listing.body.toString('utf8')).entries.map((entry) => entry.name),
    ['books', 'note.md'],
  );

  const books = await callRoute(route, {
    url: '/api/library/books?path=' + encodeURIComponent(root),
  });
  assert.equal(books.status, 200);
  assert.deepEqual(
    JSON.parse(books.body.toString('utf8')).books.map((book) => book.title),
    ['book'],
  );

  const raw = await callRoute(route, {
    url: '/api/library/file?path=' + encodeURIComponent(join(root, 'note.md')),
  });
  assert.equal(raw.status, 200);
  assert.equal(raw.headers['content-type'], 'text/plain; charset=utf-8');
  assert.equal(raw.body.toString('utf8'), 'hello');

  const write = await callRoute(route, {
    url: '/api/library/file?path=' + encodeURIComponent(join(root, 'note.md')),
    method: 'PUT',
    body: JSON.stringify({ content: 'changed' }),
  });
  assert.equal(write.status, 200);
  assert.deepEqual(JSON.parse(write.body.toString('utf8')), {
    ok: true,
    path: join(root, 'note.md'),
    size: 7,
  });
  assert.equal((await readLibraryFile([root], join(root, 'note.md'))).buffer.toString('utf8'), 'changed');

  const outside = await callRoute(route, {
    url: '/api/library/list?path=' + encodeURIComponent('/etc'),
  });
  assert.equal(outside.status, 403);
  assert.deepEqual(Object.keys(JSON.parse(outside.body.toString('utf8'))), ['error']);

  const pdfjs = await callRoute(route, {
    url: '/api/library/vendor/pdfjs/pdf.min.mjs',
  });
  assert.equal(pdfjs.status, 200);
  assert.equal(pdfjs.headers['content-type'], 'text/javascript; charset=utf-8');
  assert.ok(pdfjs.body.length > 1000);

  const traversal = await callRoute(route, {
    url: '/api/library/vendor/pdfjs/' + encodeURIComponent('../../package.json'),
  });
  assert.equal(traversal.status, 404);
});
