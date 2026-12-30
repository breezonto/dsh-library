import { homedir } from 'node:os';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { LibraryError } from './errors.js';

export const MAX_DIRECTORIES = 32;

/** Expand a leading `~` for the current OS user. */
export function expandHome(value) {
  if (value === '~') return homedir();
  if (value.startsWith('~/') || value.startsWith('~\\')) return resolve(homedir(), value.slice(2));
  return value;
}

/** Resolve a possibly `~`-prefixed path to an absolute path. */
export function normalizeAbsolute(value) {
  return resolve(expandHome(value));
}

/**
 * Whether `target` is `root` itself or lies inside it. Windows paths compare
 * case-insensitively because drive and directory names are not case-sensitive.
 */
export function isWithinOrEqual(root, target) {
  const caseInsensitive = process.platform === 'win32';
  const left = caseInsensitive ? String(root).toLowerCase() : String(root);
  const right = caseInsensitive ? String(target).toLowerCase() : String(target);
  const rel = relative(left, right);
  if (rel === '') return true;
  if (isAbsolute(rel)) return false;
  return rel !== '..' && !rel.startsWith(`..${sep}`);
}

/** Validate and normalize a client-supplied directory list. */
export function normalizeDirectories(input) {
  if (!Array.isArray(input)) throw new LibraryError(400, 'directories must be an array');
  if (input.length > MAX_DIRECTORIES) {
    throw new LibraryError(400, `at most ${MAX_DIRECTORIES} library directories are supported`);
  }
  const directories = [];
  const seen = new Set();
  for (const raw of input) {
    if (typeof raw !== 'string') throw new LibraryError(400, 'each library directory must be a string');
    const trimmed = raw.trim();
    if (trimmed === '') throw new LibraryError(400, 'a library directory must not be empty');
    const expanded = expandHome(trimmed);
    if (!isAbsolute(expanded)) {
      throw new LibraryError(400, `library directory must be an absolute path: ${raw}`);
    }
    const normalized = resolve(expanded);
    if (normalized.length > 4096) throw new LibraryError(400, 'library directory path is too long');
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    directories.push(normalized);
  }
  return directories;
}

/** Drop malformed or duplicate values from stored settings. */
export function sanitizeStoredDirectories(value) {
  if (!Array.isArray(value)) return [];
  const directories = [];
  const seen = new Set();
  for (const raw of value) {
    if (directories.length >= MAX_DIRECTORIES) break;
    if (typeof raw !== 'string') continue;
    try {
      const normalized = normalizeDirectories([raw]);
      const directory = normalized[0];
      if (directory !== undefined && !seen.has(directory)) {
        seen.add(directory);
        directories.push(directory);
      }
    } catch {
      // A malformed stored value is ignored; the UI can re-add the directory.
    }
  }
  return directories;
}
