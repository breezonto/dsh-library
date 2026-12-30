import { stat } from 'node:fs/promises';
import { LibraryError } from './errors.js';
import { normalizeDirectories, sanitizeStoredDirectories } from './paths.js';

/**
 * Durable library settings. The unit lives in the DSH storage backend, so the
 * mounted directory list survives reloads, restarts, and other profiles that
 * share the same storage location.
 */
export const LIBRARY_UNIT = {
  name: 'library',
  version: 1,
  tables: ['settings'],
  hasGlobal: false,
};

async function assertUsableDirectories(directories) {
  for (const directory of directories) {
    let info;
    try {
      info = await stat(directory);
    } catch {
      throw new LibraryError(400, `Library directory does not exist: ${directory}`);
    }
    if (!info.isDirectory()) {
      throw new LibraryError(400, `Library path is not a directory: ${directory}`);
    }
  }
}

export function createSettingsStore(storage, options = {}) {
  const logger = options.logger;
  let unitPromise = null;

  function open() {
    if (unitPromise !== null) return unitPromise;
    const backend = storage?.backend?.get?.('json');
    if (backend?.kv === undefined) {
      unitPromise = Promise.reject(new Error('dsh-library: JSON storage backend is not available'));
    } else {
      unitPromise = backend.kv.open(LIBRARY_UNIT).catch((error) => {
        unitPromise = null;
        throw error;
      });
    }
    return unitPromise;
  }

  async function getSettings() {
    const unit = await open();
    const snapshot = await unit.loadAll();
    return {
      directories: sanitizeStoredDirectories(snapshot.tables.settings?.directories),
    };
  }

  async function putSettings(input) {
    if (input === null || typeof input !== 'object') {
      throw new LibraryError(400, 'A settings object is required.');
    }
    const directories = normalizeDirectories(input.directories);
    await assertUsableDirectories(directories);
    const unit = await open();
    await unit.putRecord('settings', 'directories', directories);
    return { directories };
  }

  async function close() {
    if (unitPromise === null) return;
    const pending = unitPromise;
    unitPromise = null;
    try {
      const unit = await pending;
      await unit.close();
    } catch (error) {
      logger?.warn?.(`dsh-library: could not close the settings storage unit: ${String(error)}`);
    }
  }

  return { getSettings, putSettings, close, open };
}
