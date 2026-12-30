# Vendored PDF.js

These files are copied from `pdfjs-dist@6.3.289` (Mozilla PDF.js) and are
served by the dsh-library Host at:

- `GET /api/library/vendor/pdfjs/pdf.min.mjs`
- `GET /api/library/vendor/pdfjs/pdf.worker.min.mjs`
- `GET /api/library/vendor/pdfjs/cmaps/*`
- `GET /api/library/vendor/pdfjs/standard_fonts/*`
- `GET /api/library/vendor/pdfjs/wasm/*`

The browser half loads `pdf.min.mjs` only when a book cover is first rendered.
It never renders PDF.js inside the Library's own module bundle, so the
30k-line PDF renderer stays off the application's startup path.

License: Apache-2.0 (see `LICENSE` in this directory).
