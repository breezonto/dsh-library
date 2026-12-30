import { randomBytes } from 'node:crypto';
import { lstat, readdir, readFile, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { LibraryError } from './errors.js';
import { expandHome, isWithinOrEqual } from './paths.js';

/** Directory basenames omitted from every library listing and PDF scan. */
export const EXCLUDED_DIRECTORIES = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  'target',
  '.next',
  '.nuxt',
  '.turbo',
  '.venv',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.gradle',
]);

export const MAX_LIST_ENTRIES = 2000;
export const MAX_BOOKS = 2000;
export const MAX_SCAN_ENTRIES = 20000;
export const MAX_SCAN_DEPTH = 12;
export const MAX_READ_BYTES = 64 * 1024 * 1024;
export const MAX_WRITE_BYTES = 16 * 1024 * 1024;

const PDF_NAME = /\.pdf$/i;

const IMAGE_MIMES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  avif: 'image/avif',
};

/** Extensions whose content the browser may treat as text (served as plain text). */
const TEXT_EXTENSIONS = new Set([
  'md', 'markdown', 'mdown', 'mkd', 'txt', 'text', 'log', 'rst', 'tex',
  'json', 'jsonc', 'geojson', 'csv', 'tsv', 'xml', 'svg', 'xsd', 'xsl', 'rss', 'atom',
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'css', 'scss', 'less', 'html', 'htm',
  'yaml', 'yml', 'toml', 'ini', 'conf', 'env', 'properties',
  'sh', 'bash', 'zsh', 'fish', 'bat', 'ps1', 'py', 'rb', 'php', 'pl', 'r', 'lua',
  'c', 'h', 'cc', 'cpp', 'cxx', 'hpp', 'hh', 'java', 'kt', 'kts', 'go', 'rs', 'swift',
  'sql', 'graphql', 'gql', 'proto', 'diff', 'patch', 'gitignore', 'gitattributes', 'editorconfig',
]);

/** Binary files this UI never writes. They are preview-only like the PDF/image viewers. */
const BINARY_WRITE_EXTENSIONS = new Set(['pdf', ...Object.keys(IMAGE_MIMES)]);

function compareText(left, right) {
  const a = left.toLowerCase();
  const b = right.toLowerCase();
  return a < b ? -1 : a > b ? 1 : left < right ? -1 : left > right ? 1 : 0;
}

function toPosixPath(value) {
  return value.split(sep).join('/');
}

function extension(name) {
  return extname(name).slice(1).toLowerCase();
}

/** Content type for the raw file route. Only PDFs/images get a rich type. */
export function contentTypeFor(name) {
  const ext = extension(name);
  if (ext === 'pdf') return 'application/pdf';
  if (IMAGE_MIMES[ext] !== undefined) return IMAGE_MIMES[ext];
  if (TEXT_EXTENSIONS.has(ext)) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

export function isBinaryFileName(name) {
  return BINARY_WRITE_EXTENSIONS.has(extension(name));
}

function requireRequestPath(rawPath) {
  if (typeof rawPath !== 'string' || rawPath.trim() === '') {
    throw new LibraryError(400, 'A path query parameter is required.');
  }
  const expanded = expandHome(rawPath.trim());
  if (!isAbsolute(expanded)) throw new LibraryError(400, 'The path must be absolute.');
  return resolve(expanded);
}

async function assertNoSymlinkSegments(root, absolute) {
  const rel = relative(root, absolute);
  if (rel === '') return;
  let current = root;
  for (const segment of rel.split(sep)) {
    if (segment === '') continue;
    current = join(current, segment);
    let info;
    try {
      info = await lstat(current);
    } catch {
      throw new LibraryError(404, 'Path does not exist.');
    }
    if (info.isSymbolicLink()) {
      throw new LibraryError(403, 'Symbolic links are not allowed in the library.');
    }
  }
}

/**
 * Resolve an absolute request path against the mounted directories. The most
 * specific matching mount is used first. Both the lexical path and the real
 * path must stay inside a mount, and no requested segment may be a symlink.
 */
export async function resolveMountPath(directories, rawPath) {
  const absolute = requireRequestPath(rawPath);
  const candidates = directories
    .filter((root) => isWithinOrEqual(root, absolute))
    .sort((left, right) => right.length - left.length);
  if (candidates.length === 0) {
    throw new LibraryError(403, 'The path is outside the library directories.');
  }
  let lastError;
  for (const root of candidates) {
    try {
      const rootReal = await realpath(root);
      const targetReal = await realpath(absolute);
      if (!isWithinOrEqual(rootReal, targetReal)) {
        throw new LibraryError(403, 'The path resolves outside the library directory.');
      }
      await assertNoSymlinkSegments(root, absolute);
      return { root, rootReal, path: absolute, realPath: targetReal };
    } catch (error) {
      lastError = error;
      if (error instanceof LibraryError && error.status === 403) throw error;
    }
  }
  throw lastError instanceof LibraryError ? lastError : new LibraryError(404, 'Path does not exist.');
}

/** List one directory level below a mounted library directory. */
export async function listDirectory(directories, rawPath) {
  const mount = await resolveMountPath(directories, rawPath);
  const info = await stat(mount.realPath);
  if (!info.isDirectory()) throw new LibraryError(400, 'Path is not a directory.');
  const dirents = await readdir(mount.realPath, { withFileTypes: true });
  const entries = [];
  let truncated = false;
  for (const dirent of dirents) {
    if (dirent.name.startsWith('.')) continue;
    if (dirent.isSymbolicLink()) continue;
    const kind = dirent.isDirectory() ? 'directory' : dirent.isFile() ? 'file' : undefined;
    if (kind === undefined) continue;
    if (kind === 'directory' && EXCLUDED_DIRECTORIES.has(dirent.name)) continue;
    if (entries.length >= MAX_LIST_ENTRIES) {
      truncated = true;
      break;
    }
    entries.push({
      name: dirent.name,
      path: join(mount.path, dirent.name),
      kind,
    });
  }
  entries.sort((left, right) =>
    (left.kind === right.kind ? 0 : left.kind === 'directory' ? -1 : 1)
    || compareText(left.name, right.name));
  return { path: mount.path, entries, truncated };
}

/**
 * Collect PDF books below one library directory. Directories are scanned
 * breadth-first with a depth and entry cap so a huge tree cannot pin the Host.
 */
export async function scanBooks(directories, rawPath, options = {}) {
  const recursive = options.recursive !== false;
  const mount = await resolveMountPath(directories, rawPath);
  const info = await stat(mount.realPath);
  if (!info.isDirectory()) throw new LibraryError(400, 'Path is not a directory.');

  const startPath = mount.path;
  const books = [];
  let scanned = 0;
  let truncated = false;
  const queue = [{ dir: startPath, realDir: mount.realPath, depth: 0 }];

  while (queue.length > 0 && !truncated) {
    const current = queue.shift();
    let dirents;
    try {
      dirents = await readdir(current.realDir, { withFileTypes: true });
    } catch (error) {
      if (current.depth === 0) throw error;
      continue;
    }
    for (const dirent of dirents) {
      scanned += 1;
      if (scanned > MAX_SCAN_ENTRIES) {
        truncated = true;
        break;
      }
      if (dirent.name.startsWith('.') || dirent.isSymbolicLink()) continue;
      const childPath = join(current.dir, dirent.name);
      const childReal = join(current.realDir, dirent.name);
      if (dirent.isDirectory()) {
        if (!recursive || EXCLUDED_DIRECTORIES.has(dirent.name)) continue;
        if (current.depth >= MAX_SCAN_DEPTH) {
          truncated = true;
          continue;
        }
        queue.push({ dir: childPath, realDir: childReal, depth: current.depth + 1 });
        continue;
      }
      if (!dirent.isFile() || !PDF_NAME.test(dirent.name)) continue;
      let childInfo;
      try {
        childInfo = await stat(childReal);
      } catch {
        continue;
      }
      if (books.length >= MAX_BOOKS) {
        truncated = true;
        break;
      }
      books.push({
        path: childPath,
        name: dirent.name,
        title: dirent.name.replace(/\.pdf$/i, ''),
        size: childInfo.size,
        mtimeMs: childInfo.mtimeMs,
        relativePath: toPosixPath(relative(startPath, childPath)),
      });
    }
  }

  books.sort((left, right) =>
    compareText(left.relativePath, right.relativePath) || compareText(left.name, right.name));
  return { path: startPath, books, truncated };
}

/** Read one file below a mounted library directory. */
export async function readLibraryFile(directories, rawPath) {
  const mount = await resolveMountPath(directories, rawPath);
  const info = await stat(mount.realPath);
  if (!info.isFile()) throw new LibraryError(400, 'Path is not a file.');
  if (info.size > MAX_READ_BYTES) {
    throw new LibraryError(413, `File is larger than the ${Math.round(MAX_READ_BYTES / (1024 * 1024))} MiB library read limit.`);
  }
  const buffer = await readFile(mount.realPath);
  return {
    path: mount.path,
    name: basename(mount.path),
    buffer,
    size: buffer.length,
    contentType: contentTypeFor(mount.path),
  };
}

/**
 * Write a text file below a mounted library directory. The write is atomic
 * (same-directory temporary file + rename) and refuses preview-only binaries.
 */
export async function writeLibraryFile(directories, rawPath, content) {
  if (typeof content !== 'string') throw new LibraryError(400, 'content must be a string.');
  const mount = await resolveMountPath(directories, rawPath);
  const info = await stat(mount.realPath);
  if (!info.isFile()) throw new LibraryError(400, 'Path is not a file.');
  if (isBinaryFileName(mount.path)) {
    throw new LibraryError(400, 'Binary files (PDF and images) are preview-only.');
  }
  const bytes = Buffer.byteLength(content, 'utf8');
  if (bytes > MAX_WRITE_BYTES) {
    throw new LibraryError(413, `File is larger than the ${Math.round(MAX_WRITE_BYTES / (1024 * 1024))} MiB library write limit.`);
  }
  const target = mount.realPath;
  const temp = join(
    dirname(target),
    `.dsh-library-${process.pid}-${randomBytes(6).toString('hex')}.tmp`,
  );
  try {
    await writeFile(temp, content, { encoding: 'utf8', mode: info.mode & 0o777 });
    await rename(temp, target);
  } catch (error) {
    try {
      await unlink(temp);
    } catch {
      // The temporary file was never created or was already renamed.
    }
    throw error;
  }
  return { path: mount.path, size: bytes };
}
