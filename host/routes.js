import { LibraryError, asLibraryError } from './errors.js';
import { listDirectory, readLibraryFile, scanBooks, writeLibraryFile } from './files.js';
import { readVendorAsset } from './vendor.js';

export const LIBRARY_API_PREFIX = '/api/library';

const MAX_SETTINGS_BODY = 1024 * 1024;
const MAX_FILE_BODY = 20 * 1024 * 1024;

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(text),
    'x-content-type-options': 'nosniff',
  });
  res.end(text);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        settled = true;
        reject(new LibraryError(413, 'Request body is too large.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
  });
}

function parseJson(buffer) {
  const text = buffer.toString('utf8');
  if (text.trim() === '') throw new LibraryError(400, 'A JSON body is required.');
  try {
    return JSON.parse(text);
  } catch {
    throw new LibraryError(400, 'The request body is not valid JSON.');
  }
}

function sendError(res, error, logger) {
  if (res.writableEnded || res.destroyed) return;
  const failure = asLibraryError(error);
  if (failure.status >= 500) {
    logger?.warn?.(`dsh-library: request failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  }
  sendJson(res, failure.status, { error: failure.message });
}

/**
 * The same-origin HTTP API behind the Library panel. Every path is resolved
 * against the settings-held mounts by `host/files.js`; this route never
 * accepts an arbitrary filesystem path directly.
 */
export function createLibraryRoute({ store, vendorRoot, logger }) {
  return {
    kind: 'prefix',
    path: LIBRARY_API_PREFIX,
    handler: async (req, res) => {
      try {
        const url = new URL(req.url ?? '/', 'http://library.local');
        const method = (req.method ?? 'GET').toUpperCase();
        const rest = url.pathname.startsWith(LIBRARY_API_PREFIX)
          ? url.pathname.slice(LIBRARY_API_PREFIX.length)
          : url.pathname;
        const segments = rest.split('/').filter((segment) => segment !== '');
        const action = segments[0];

        if (action === 'settings' && segments.length === 1) {
          if (method === 'GET') {
            sendJson(res, 200, await store.getSettings());
            return;
          }
          if (method === 'PUT') {
            const body = parseJson(await readBody(req, MAX_SETTINGS_BODY));
            const settings = await store.putSettings(body);
            sendJson(res, 200, { ok: true, ...settings });
            return;
          }
        }

        const { directories } = await store.getSettings();

        if (action === 'list' && segments.length === 1) {
          if (method !== 'GET') throw new LibraryError(405, 'Method not allowed.');
          sendJson(res, 200, await listDirectory(directories, url.searchParams.get('path')));
          return;
        }

        if (action === 'books' && segments.length === 1) {
          if (method !== 'GET') throw new LibraryError(405, 'Method not allowed.');
          const recursive = url.searchParams.get('recursive') !== '0';
          sendJson(res, 200, await scanBooks(directories, url.searchParams.get('path'), { recursive }));
          return;
        }

        if (action === 'file' && segments.length === 1) {
          const path = url.searchParams.get('path');
          if (method === 'GET') {
            const file = await readLibraryFile(directories, path);
            res.writeHead(200, {
              'content-type': file.contentType,
              'content-length': file.size,
              'cache-control': 'no-store',
              'x-content-type-options': 'nosniff',
            });
            res.end(file.buffer);
            return;
          }
          if (method === 'PUT') {
            const body = parseJson(await readBody(req, MAX_FILE_BODY));
            const content = body !== null && typeof body === 'object' ? body.content : undefined;
            const result = await writeLibraryFile(directories, path, content);
            sendJson(res, 200, { ok: true, ...result });
            return;
          }
        }

        if (action === 'vendor' && segments[1] === 'pdfjs') {
          if (method !== 'GET') throw new LibraryError(405, 'Method not allowed.');
          const relativePath = segments.slice(2).map((segment) => {
            try {
              return decodeURIComponent(segment);
            } catch {
              throw new LibraryError(400, 'Invalid asset path encoding.');
            }
          }).join('/');
          const asset = await readVendorAsset(vendorRoot, relativePath);
          res.writeHead(200, {
            'content-type': asset.contentType,
            'content-length': asset.size,
            'cache-control': 'public, max-age=3600',
            'x-content-type-options': 'nosniff',
          });
          res.end(asset.buffer);
          return;
        }

        throw new LibraryError(404, 'Unknown library route.');
      } catch (error) {
        if (req.aborted || res.destroyed) return;
        sendError(res, error, logger);
      }
    },
  };
}
