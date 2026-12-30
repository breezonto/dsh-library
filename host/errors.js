/** An expected library request failure with an HTTP status code. */
export class LibraryError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'LibraryError';
    this.status = status;
  }
}

/**
 * Turn filesystem errors into request failures the browser can present.
 * Unknown errors are logged by the route and reported with a generic message.
 */
export function asLibraryError(error) {
  if (error instanceof LibraryError) return error;
  const code = error !== null && typeof error === 'object' ? error.code : undefined;
  if (code === 'ENOENT') return new LibraryError(404, 'Path does not exist.');
  if (code === 'EACCES' || code === 'EPERM') return new LibraryError(403, 'Permission denied.');
  if (code === 'EISDIR') return new LibraryError(400, 'Path is a directory.');
  if (code === 'ENOTDIR') return new LibraryError(400, 'Path is not a directory.');
  if (code === 'ENOSPC') return new LibraryError(507, 'Not enough disk space.');
  return new LibraryError(500, 'Library request failed.');
}
