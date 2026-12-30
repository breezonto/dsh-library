/**
 * Host half of the dsh-library bundle.
 *
 * It owns the persisted list of mounted library directories and a small
 * same-origin HTTP API (`/api/library`) the browser half uses to list
 * directories, read/write text files, scan PDF books, and load the vendored
 * PDF.js assets. All filesystem access is confined to the mounted directories.
 */
import { fileURLToPath } from 'node:url';
import { createSettingsStore } from './host/settings.js';
import { createLibraryRoute } from './host/routes.js';

export const inject = ['storage', 'webServer'];

export function apply(ctx) {
  const store = createSettingsStore(ctx.storage, { logger: ctx.logger });
  const vendorRoot = fileURLToPath(new URL('./vendor/pdfjs/', import.meta.url));
  const route = createLibraryRoute({ store, vendorRoot, logger: ctx.logger });
  ctx.effect(() => ctx.webServer.register(route), 'dsh-library: HTTP route');
  ctx.effect(() => () => store.close(), 'dsh-library: close settings storage');
}
