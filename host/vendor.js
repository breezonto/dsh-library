import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { LibraryError } from './errors.js';
import { isWithinOrEqual } from './paths.js';

const VENDOR_TYPES = {
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

function vendorContentType(name) {
  return VENDOR_TYPES[extname(name).toLowerCase()] ?? 'application/octet-stream';
}

/**
 * Read one file below `root` with a strict segment check. Used only for the
 * shipped PDF.js browser assets; no library data reaches this resolver.
 */
export async function readVendorAsset(root, relativePath) {
  if (typeof relativePath !== 'string' || relativePath === '') {
    throw new LibraryError(404, 'Asset not found.');
  }
  const segments = relativePath.split('/');
  if (segments.some((segment) =>
    segment === ''
    || segment === '.'
    || segment === '..'
    || segment.includes('\\')
    || segment.includes('\0'))) {
    throw new LibraryError(404, 'Asset not found.');
  }
  const rootResolved = resolve(root);
  const target = resolve(rootResolved, ...segments);
  if (!isWithinOrEqual(rootResolved, target)) throw new LibraryError(404, 'Asset not found.');
  let realRoot;
  let realTarget;
  try {
    realRoot = await realpath(rootResolved);
    realTarget = await realpath(target);
  } catch {
    throw new LibraryError(404, 'Asset not found.');
  }
  if (!isWithinOrEqual(realRoot, realTarget)) throw new LibraryError(404, 'Asset not found.');
  const info = await stat(realTarget);
  if (!info.isFile()) throw new LibraryError(404, 'Asset not found.');
  const buffer = await readFile(realTarget);
  return {
    buffer,
    size: buffer.length,
    contentType: vendorContentType(target),
  };
}
