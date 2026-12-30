# REQ-2 — Remember the last working directory

## Summary

Persist the directory browser's current directory and restore it the next time
the Library view opens, so the user resumes where they left off. The restored
path is accepted only while it is still inside a mounted library directory.

## Motivation

Re-entering the Library view always reset the browser to the first mounted
directory, so a user who regularly works in a deep path had to navigate back to
it every time they returned from another panel. The Library may mount several
directories, so a remembered path also has to be validated against the current
mount list.

## Acceptance criteria

- Navigating in the directory browser (folder rows, **Up**, a mount in the
  location list, or opening a book from the gallery) persists the current
  directory.
- Leaving the Library view and re-entering it restores the last directory when
  it is still inside a mounted directory.
- The remembered directory survives a full page reload and a DSH restart (same
  browser origin).
- If the remembered directory is not inside any current mount (the mount was
  removed or the path was deleted), the view falls back to the first mounted
  directory instead of showing a directory error.
- When the directory list changes, a current directory outside every mount is
  replaced the same way; a selected file outside every mount is cleared.

## Design notes / constraints

- **Storage is browser `localStorage`** under the key `dsh-library.lastCwd`.
  It is best-effort: reads/writes are wrapped in try/catch, so a browser with
  storage disabled or full degrades to the first mounted directory.
- **Write:** a `useEffect` watching `cwd` writes the value on every navigation.
- **Read / restore:** after `/api/library/settings` loads, `LibraryPage`
  chooses (in order) the current `cwd` if it is still inside a mount, the
  remembered path if it is inside a mount, or the first mount. The effect
  depends on the settings status and a joined directory key, so adding or
  removing a mount re-evaluates it.
- **Containment check:** `findRoot(directories, path)` uses the same
  separator-aware prefix comparison as the Host; it does not touch the
  filesystem. The Host still validates every actual request.
- **Gallery navigation:** clicking a book card sets `cwd` to that book's
  directory, so the next Books visit opens on the same folder.
- **No Host dependency for this preference:** the remembered path is a browser
  convenience, not authoritative library state.

## Status

done
