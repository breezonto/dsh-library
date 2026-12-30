# dsh-library — Wiki

## FAQ

**How do I open the Library?**
Click **Library** in the left sidebar. DSH opens the current page with
`?library=1` in a new browser tab (or a new window in the desktop application).
That tab selects the Library page, hides the shell's left sidebar, and shows
**DSH Plaza | Library** as its title. The original tab returns to whatever panel
it was showing. If the browser blocks the new tab, the Library opens inline in
the current tab.

**How do I add a library directory?**
Open the **Library** tab, click **Directories**, then **Browse…** to open
DSH's in-app directory browser and choose a directory, or type an absolute path
and click **Add directory**. The list is saved immediately; **Done** closes the
dialog. You can mount several directories.

**Why can't I browse my home folder like before?**
The Library now accesses only the directories you mount. This is the explicit
trust boundary: every request is resolved against the mounted list, and paths
outside it are refused. Add `~` or any other absolute directory in
**Directories** to access it.

**Where are my mounts stored?**
In DSH's JSON storage unit named `library`, under
`settings.directories`. The list survives page reloads and DSH restarts.

**Does saving still open a terminal?**
No. The browser sends the text to the Host's `PUT /api/library/file` route and
the Host writes it atomically. No terminal is involved.

**Where do I switch between Files and Books?**
Use the **Files**/**Books** switch at the top of the right directory sidebar.
It stays available in the folded sidebar rail as compact icon buttons.

**How does the book gallery get covers?**
The **Books** view fetches each PDF's bytes, then lazily imports the vendored
PDF.js module (served by the Host) and renders page 1 to a canvas. The result
is cached in memory for the page session. Covers are rendered only when a card
comes near the viewport, with at most two PDFs rendering at once.

**Why does a book have a PDF placeholder instead of a cover?**
The PDF may be encrypted, malformed, larger than the 64 MiB read limit, or the
browser may not support module Workers/dynamic imports. The placeholder keeps
the card clickable; the file still opens in the Library's own PDF viewer from
the file view.

**Why is a book title just the file name?**
The gallery currently derives titles from the filename (without `.pdf`). PDF
metadata extraction is a planned enhancement.

**How do I read a PDF?**
PDFs open in the Library's own canvas viewer. The toolbar has a sidebar toggle,
page navigation (`‹`, page number, `›`), zoom controls, fit page, rotate,
download, print, and fullscreen. The sidebar has **Contents** (the PDF's
document outline) and **Thumbnails** tabs. The mode switch in the bottom-right
corner selects single-page, vertical continuous scroll, or horizontal continuous
scroll. Ctrl + mouse wheel zooms around the pointer; a plain wheel scrolls (and
flips to the previous/next page at the edges in single-page mode, or scrolls
horizontally in horizontal mode). Drag the page to pan; press ←/→ or Home/End to
change pages, `+`/`-` to zoom, `0` to fit width, and `f` for fullscreen while the
viewer has focus.

**What happens to hidden files, `node_modules`, and symlinks?**
They are not listed or scanned. Hidden names are skipped; common build and
dependency folders are excluded; symbolic links are refused as traversal
segments and skipped in listings/scans. The mounted directory path itself may
be a symlink; links *inside* it are not followed.

**Does it remember where I was?**
Yes. The last browsed directory is stored in browser `localStorage`
(`dsh-library.lastCwd`) and restored on re-entry only if it is still inside a
mounted directory. If it is gone, the panel falls back to the first mounted
directory.

**Can I open a subfolder's books without switching folders?**
Yes. **Books** scans the current directory, and **Include subfolders** controls
whether the scan descends into nested folders. Both states are remembered in
`localStorage` (`dsh-library.booksRecursive`).

**Is the search in the Books view search file contents?**
No. It filters by book title and relative path. The scan is filename-based.

## Known limitations

- Book titles have no PDF metadata; covers are page one only.
- The book scan is capped at 2000 books, 20,000 entries, and depth 12; a folder
  that hits a cap shows a truncation notice.
- Files over 64 MiB are refused by the read route; text writes are capped at
  16 MiB.
- PDFs and images are preview-only (no binary editing or save).
- The PDF viewer renders pages as a canvas; in-document search and selectable
  text are not implemented yet.
- No file creation, rename, or delete yet.
- Unsaved editor changes are discarded when switching files.
- The editor is a plain textarea (syntax highlighting is in Preview only).
- Images use a bounded zoom/pan view; very large images may be slow.

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Library tab missing | Plugin not enabled, or the new client didn't reload. Re-enable the row in **Plugins** and refresh the page. |
| "Could not load the library directories" | The Host route is unavailable or the storage backend failed. If `set_plugin` reported `restart-required`, restart DSH so the new Host half loads. |
| "Could not list this folder" | The mounted directory was removed or is unreadable. Open **Directories** and remove/re-add it. |
| "Path is outside the library directories" | The requested path is not under any mounted directory. Add the correct directory first. |
| "Symbolic links are not allowed in the library" | The path contains a symlink. Mount the real directory or select the real file. |
| `directory picker failed: directoryPicker.pick needs the native capability` | The old client called the native picker. Reload the plugin so the Library opens DSH's in-app directory browser instead, or type an absolute path. |
| Empty Books view | No PDFs in the current directory (or subfolders when enabled), or the scan hit a limit. Try **Up**, enable **Include subfolders**, or refresh. |
| Blank/placeholder covers | PDF.js could not load or the PDF is unreadable/encrypted/over the size cap. The file still opens in the file view. |
| Save disabled | There are no unsaved edits, or the file is a PDF/image (preview-only). |
| Save failed | The file no longer exists, its mount was removed, permission was denied, or the write exceeded 16 MiB. The error text names the request failure. |

## Glossary

- **Bundle** — a DSH plugin package (`package.json` with `dsh.bundle.patch`).
- **Host half** — `index.js` + `host/*`, runs in the Node Host process.
- **Client half / browser half** — `client.js`, runs in the Web page.
- **Mounted library directory** — an absolute directory listed in the plugin's
  settings; the only places the Library can read or write.
- **Mount / location** — one entry in the mounted directory list.
- **Slot** — a named extension point (`sidebar.panellist`, `main`, …).
- **`sidebar.panellist`** — the left-sidebar panel list; each id addresses the
  matching `main` panel.
- **`main`** — the root-scoped central panel slot (keyed by panel id).
- **`FILE_TYPES`** — the renderer registry; text entries carry `render(text)`,
  binary entries set `binary: true` + `kind` and render from raw bytes.
- **`useFileContent`** — fetches one file's bytes from the Host and decodes text
  only for text types.
- **Book gallery** — the **Books** view of PDF cards backed by `scanBooks` and
  page-one cover thumbnails.
- **Cover cache** — in-memory Map of rendered cover data URLs keyed by book
  path, size, and mtime.
- **`lastCwd`** — the browser `localStorage` key (`dsh-library.lastCwd`) holding
  the last browsed directory.
