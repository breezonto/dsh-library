/* dsh-library — edit and preview text-encoded files (and preview PDFs and
 * images) in the chat session.
 *
 * A "Library" panel (left sidebar) that edits the file selected in the panel's
 * built-in file tree. Two modes — Edit and Preview — switch through a toggle,
 * and a file-type label shows the detected renderer. File types are a small
 * extensible registry so JSON, XML, CSV etc. can be added later without touching
 * the editor shell. Binary types (PDF, images) set `binary: true`: PDF renders
 * with a PDF.js canvas and the plugin's own toolbar, and images render in
 * Preview or on an infinite pan/zoom canvas in Edit mode.
 *
 * Reads and writes go through the same-origin `/api/library` Host API. Nothing
 * here imports a Harness Client package as a module.
 */

window.__ModuleLoader__.load({
  id: '@local/dsh-library',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'dsh-library';
    const PANEL_ID = 'library';
    const LIBRARY_BROWSER_TITLE = 'DSH Plaza | Library';
    const LIBRARY_SURFACE_QUERY = 'library';

    /** URL of the standalone Library browser tab. */
    function libraryPageUrl() {
      const url = new URL(window.location.href);
      url.searchParams.set(LIBRARY_SURFACE_QUERY, '1');
      // A Library tab never inherits another standalone surface's selector.
      url.searchParams.delete('plaza');
      url.hash = '';
      return url.toString();
    }

    /** Whether this page was opened as the standalone Library surface. */
    function wantsLibrarySurface() {
      const params = new URLSearchParams(window.location.search);
      return params.get(LIBRARY_SURFACE_QUERY) === '1';
    }

    /** Mark the shell frame/sidebar column so the standalone CSS can hide it. */
    function markLibrarySurfaceChrome() {
      const slot = document.querySelector('[data-slot="sidebar"]');
      const column = slot === null ? null : slot.parentElement;
      const frame = column === null ? null : column.parentElement;
      if (typeof HTMLElement !== 'undefined' && column instanceof HTMLElement) column.dataset.librarySidebarCol = '';
      if (typeof HTMLElement !== 'undefined' && frame instanceof HTMLElement) frame.dataset.libraryFrame = '';
      return () => {
        if (typeof HTMLElement !== 'undefined' && column instanceof HTMLElement) delete column.dataset.librarySidebarCol;
        if (typeof HTMLElement !== 'undefined' && frame instanceof HTMLElement) delete frame.dataset.libraryFrame;
      };
    }

    const CSS = [
      // ---- View shell ----
      '.ce-view{display:flex;flex-direction:column;box-sizing:border-box;flex:1;min-height:0;background:var(--dsw-alias-bg-base);}',
      '.ce-empty{max-width:640px;margin:32px auto 0;text-align:center;font-size:13px;line-height:20px;color:var(--dsw-alias-label-tertiary);}',
      '.ce-status{max-width:640px;margin:32px auto 0;text-align:center;font-size:13px;line-height:20px;color:var(--dsw-alias-label-tertiary);}',
      '.ce-status-error{color:var(--dsw-alias-state-error-primary);}',
      // ---- Header ----
      '.ce-header{display:flex;align-items:center;gap:12px;flex:none;box-sizing:border-box;padding:6px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);}',
      '.ce-title{flex:none;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary);}',
      '.ce-header-actions{display:flex;align-items:center;gap:8px;flex:0 1 auto;min-width:0;margin-left:auto;}',
      '.ce-docbar{display:flex;align-items:center;gap:12px;flex:none;box-sizing:border-box;padding:6px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);}',
      '.ce-doc-identity{display:flex;align-items:center;gap:8px;flex:1;min-width:0;}',
      '.ce-doc-title{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary);}',
      '.ce-controls{display:flex;align-items:center;gap:8px;flex:none;}',
      '.ce-mode-toggle{display:inline-flex;flex:none;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);overflow:hidden;}',
      '.ce-mode-btn{border:none;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:20px;padding:2px 10px;cursor:pointer;}',
      '.ce-mode-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-mode-btn:disabled{opacity:0.5;cursor:default;}',
      '.ce-mode-active{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}',
      '.ce-type-label{flex:none;box-sizing:border-box;border:none;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-tertiary);font:inherit;font-size:11px;line-height:16px;padding:1px 6px;white-space:nowrap;}',
      '.ce-save{border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:20px;padding:2px 12px;cursor:pointer;}',
      '.ce-save:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-save:disabled{opacity:0.5;cursor:default;}',
      '.ce-save-error{flex:none;box-sizing:border-box;padding:6px 12px;font-size:12px;line-height:16px;color:var(--dsw-alias-state-error-primary);border-bottom:1px solid var(--dsw-alias-border-l1);}',
      // ---- Editor ----
      '.ce-editor{flex:1;min-height:0;box-sizing:border-box;width:100%;padding:12px 16px;border:none;outline:none;resize:none;background:transparent;color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:13px;line-height:20px;}',
      // ---- Preview ----
      '.ce-preview{flex:1;min-height:0;box-sizing:border-box;overflow:auto;padding:16px 20px;}',
      '.ce-doc{max-width:760px;font-size:14px;line-height:22px;color:var(--dsw-alias-label-primary);overflow-wrap:break-word;word-break:break-word;}',
      '.ce-doc p{margin:0 0 12px;}',
      '.ce-doc h1,.ce-doc h2,.ce-doc h3,.ce-doc h4,.ce-doc h5,.ce-doc h6{margin:20px 0 8px;font-weight:600;line-height:1.3;color:var(--dsw-alias-label-primary);}',
      '.ce-doc h1:first-child,.ce-doc h2:first-child,.ce-doc h3:first-child,.ce-doc h4:first-child,.ce-doc h5:first-child,.ce-doc h6:first-child{margin-top:0;}',
      '.ce-doc h1{font-size:24px;}',
      '.ce-doc h2{font-size:20px;}',
      '.ce-doc h3{font-size:17px;}',
      '.ce-doc h4{font-size:15px;}',
      '.ce-doc h5{font-size:14px;}',
      '.ce-doc h6{font-size:13px;color:var(--dsw-alias-label-secondary);}',
      '.ce-doc ul,.ce-doc ol{margin:0 0 12px;padding-left:22px;}',
      '.ce-doc li{margin:3px 0;}',
      '.ce-doc blockquote{margin:0 0 12px;padding:2px 0 2px 12px;border-left:3px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);}',
      '.ce-doc hr{margin:16px 0;border:none;border-top:1px solid var(--dsw-alias-border-l1);}',
      '.ce-doc strong{font-weight:600;}',
      '.ce-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:0.9em;background:var(--dsw-alias-bg-layer-2);border-radius:var(--dsw-radius-sm);padding:1px 4px;}',
      '.ce-pre{margin:0 0 12px;padding:10px 12px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);overflow:auto;}',
      '.ce-pre code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:12px;}',
      '.ce-link{color:var(--dsw-alias-brand-primary);text-decoration:none;}',
      '.ce-link:hover{text-decoration:underline;}',
      '.ce-img{max-width:100%;border-radius:var(--dsw-radius-sm);}',
      '.ce-plain{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:13px;line-height:20px;white-space:pre-wrap;word-break:break-word;}',
      // ---- Syntax highlighting ----
      '.ce-code-view{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;font-size:13px;line-height:20px;white-space:pre;overflow:auto;margin:0;}',
      '.ce-syn-string{color:var(--dsw-alias-state-success-primary);}',
      '.ce-syn-number{color:var(--dsw-alias-brand-primary);}',
      '.ce-syn-keyword{color:var(--dsw-alias-state-warn-primary);}',
      '.ce-syn-punct{color:var(--dsw-alias-label-tertiary);}',
      '.ce-syn-tag{color:var(--dsw-alias-brand-primary);}',
      '.ce-syn-attr{color:var(--dsw-alias-state-warn-primary);}',
      '.ce-syn-comment{color:var(--dsw-alias-label-tertiary);font-style:italic;}',
      '.ce-syn-error{color:var(--dsw-alias-state-error-primary);}',
      // ---- CSV table ----
      '.ce-table-wrap{overflow:auto;padding:4px 0;}',
      '.ce-table{border-collapse:collapse;font-size:13px;line-height:20px;}',
      '.ce-table th,.ce-table td{border:1px solid var(--dsw-alias-border-l1);padding:3px 10px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:320px;}',
      '.ce-table th{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600;position:sticky;top:0;}',
      '.ce-table tbody tr:nth-child(even){background:var(--dsw-alias-bg-layer-1);}',
      '.ce-table tbody tr:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      // ---- PDF viewer (PDF.js canvas + plugin toolbar) ----
      '.ce-pdf-view{flex:1;min-height:0;box-sizing:border-box;display:flex;flex-direction:column;background:var(--dsw-alias-bg-layer-1);}',
      '.ce-pdf-view:fullscreen{width:100vw;height:100vh;}',
      '.ce-pdf-toolbar{flex:none;display:flex;align-items:center;gap:4px;box-sizing:border-box;padding:6px 10px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);overflow-x:auto;}',
      '.ce-input.ce-pdf-page{flex:none;width:58px;padding:0 4px;text-align:center;}',
      '.ce-pdf-total{flex:none;font-size:12px;line-height:20px;color:var(--dsw-alias-label-secondary);white-space:nowrap;}',
      '.ce-pdf-spacer{flex:1;min-width:0;}',
      '.ce-pdf-body{position:relative;flex:1;min-height:0;display:flex;}',
      '.ce-pdf-sidebar{flex:none;width:220px;max-width:42%;box-sizing:border-box;overflow:auto;padding:8px 6px;border-right:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);}',
      '.ce-pdf-tabs{display:flex;gap:4px;padding:2px 2px 8px;}',
      '.ce-pdf-tab{flex:1;box-sizing:border-box;padding:3px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:16px;cursor:pointer;}',
      '.ce-pdf-tab[aria-selected="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}',
      '.ce-pdf-outline-item{display:flex;align-items:center;gap:8px;box-sizing:border-box;width:100%;padding:3px 6px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;text-align:left;cursor:pointer;}',
      '.ce-pdf-outline-item:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-pdf-outline-item[data-current]{background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-pdf-outline-item:disabled{opacity:0.5;cursor:default;}',
      '.ce-pdf-outline-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.ce-pdf-outline-page{flex:none;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}',
      '.ce-pdf-outline-empty{padding:4px 6px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);}',
      '.ce-pdf-thumbs{display:flex;flex-direction:column;align-items:center;gap:2px;padding:0 0 8px;}',
      '.ce-pdf-thumb{display:flex;flex-direction:column;align-items:center;width:100%;box-sizing:border-box;padding:4px 0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;}',
      '.ce-pdf-thumb:hover,.ce-pdf-thumb[data-current]{background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-pdf-thumb-canvas{display:block;width:132px;background:#fff;box-shadow:0 0 0 1px var(--dsw-alias-border-l1);}',
      '.ce-pdf-thumb-skeleton{width:132px;height:176px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:2px;}',
      '.ce-pdf-thumb-num{font-size:11px;line-height:15px;}',
      '.ce-pdf-scroll{flex:1;min-height:0;overflow:auto;box-sizing:border-box;padding:16px;cursor:grab;user-select:none;scrollbar-gutter:stable;}',
      '.ce-pdf-scroll:active{cursor:grabbing;}',
      '.ce-pdf-scroll:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px;}',
      '.ce-pdf-canvas{display:block;margin:0 auto;background:#fff;box-shadow:0 0 0 1px var(--dsw-alias-border-l1),0 4px 16px rgba(0,0,0,0.18);}',
      '.ce-pdf-pages{display:flex;gap:16px;}',
      '.ce-pdf-pages[data-orientation="vertical"]{flex-direction:column;align-items:stretch;}',
      '.ce-pdf-pages[data-orientation="horizontal"]{flex-direction:row;align-items:flex-start;}',
      '.ce-pdf-page-slot{flex:none;}',
      '.ce-pdf-page-wrap{position:relative;flex:none;margin:0 auto;background:#fff;box-shadow:0 0 0 1px var(--dsw-alias-border-l1),0 4px 16px rgba(0,0,0,0.18);}',
      '.ce-pdf-page-canvas{display:block;width:100%;height:100%;background:#fff;}',
      '.ce-pdf-page-skeleton{position:absolute;inset:0;background:var(--dsw-alias-bg-layer-2);}',
      '.ce-pdf-mode-switch{position:absolute;right:20px;bottom:16px;z-index:2;display:flex;align-items:center;gap:2px;padding:3px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);box-shadow:var(--dsw-elevation-prominent);}',
      '.ce-pdf-mode-switch .ce-zoom-btn[aria-pressed="true"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}',
      // ---- Image preview (centered, zoom + pan) ----
      '.ce-zoom{position:relative;flex:1;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-layer-1);touch-action:none;cursor:grab;user-select:none;}',
      '.ce-zoom:active{cursor:grabbing;}',
      '.ce-zoom-world{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform;}',
      '.ce-zoom-img{position:absolute;left:0;top:0;transform-origin:0 0;max-width:none;max-height:none;box-shadow:0 0 0 1px var(--dsw-alias-border-l1),0 6px 20px rgba(0,0,0,0.25);user-select:none;-webkit-user-drag:none;}',
      '.ce-zoom-hint{position:absolute;left:12px;bottom:12px;padding:3px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;pointer-events:none;}',
      '.ce-zoom-toolbar{position:absolute;right:12px;bottom:12px;display:flex;align-items:center;gap:2px;padding:3px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);box-shadow:var(--dsw-elevation-prominent);}',
      '.ce-zoom-btn{width:26px;height:26px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font-size:15px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;}',
      '.ce-zoom-btn:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-zoom-pct{min-width:46px;height:26px;padding:0 8px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1;cursor:pointer;}',
      '.ce-zoom-pct:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      // ---- Editor + file-tree layout ----
      '.ce-main{display:flex;flex:1;min-height:0;}',
      '.ce-content{flex:1;min-width:0;display:flex;flex-direction:column;min-height:0;}',
      '.ce-sidebar{flex:none;width:250px;min-width:0;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;border-left:1px solid var(--dsw-alias-border-l1);font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);transition:width 160ms ease;}',
      '.ce-sidebar[data-folded]{width:34px;}',
      '.ce-sidebar-view{flex:none;padding:6px;border-bottom:1px solid var(--dsw-alias-border-l1);}',
      '.ce-sidebar-view .ce-mode-toggle{display:flex;width:100%;box-sizing:border-box;}',
      '.ce-sidebar-view .ce-mode-btn{flex:1;min-width:0;text-align:center;}',
      '.ce-tree-row{display:flex;align-items:center;gap:6px;box-sizing:border-box;width:100%;padding:2px 6px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;}',
      '.ce-tree-row:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-tree-selected{background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-tree-caret{flex:none;width:12px;color:var(--dsw-alias-label-tertiary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;}',
      '.ce-tree-note{padding:2px 6px;color:var(--dsw-alias-label-tertiary);}',
      '.ce-fs{flex:1;display:flex;flex-direction:column;min-height:0;}',
      '.ce-fs-toolbar{flex:none;display:flex;align-items:center;gap:4px;padding:4px 6px;border-bottom:1px solid var(--dsw-alias-border-l1);}',
      '.ce-fs-btn{flex:none;width:24px;height:24px;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1;cursor:pointer;}',
      '.ce-fs-btn:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-fs-path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}',
      '.ce-fs-list{flex:1;min-height:0;overflow:auto;padding:4px 6px;}',
      // ---- Foldable sidebar (file-tree rail) ----
      '.ce-fs-rail{flex:1;display:flex;flex-direction:column;align-items:flex-start;padding:8px 5px;}',
      '.ce-fs-viewswitch{display:flex;flex-direction:column;gap:4px;margin-bottom:8px;}',
      '.ce-fs-view-btn{display:flex;align-items:center;justify-content:center;}',
      '@media (prefers-reduced-motion: reduce){.ce-sidebar{transition:none;}}',
      // ---- Library header, directory browser and modal ----
      '.ce-btn{border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:20px;padding:2px 10px;cursor:pointer;white-space:nowrap;}',
      '.ce-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-btn:disabled{opacity:0.5;cursor:default;}',
      '.ce-fs-btn:disabled{opacity:0.4;cursor:default;}',
      '.ce-fs-btn:disabled:hover{background:transparent;}',
      '.ce-btn-primary{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-brand-primary);color:#fff;}',
      '.ce-btn-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);opacity:0.9;}',
      '.ce-locations{flex:none;max-height:34%;overflow:auto;padding:4px 6px;border-bottom:1px solid var(--dsw-alias-border-l1);}',
      '.ce-locations-title{padding:2px 4px 4px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}',
      '.ce-root-row{display:flex;flex-direction:column;align-items:stretch;gap:0;box-sizing:border-box;width:100%;padding:3px 6px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;}',
      '.ce-root-row:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-root-row[data-active]{background:var(--dsw-alias-interactive-bg-hover);}',
      '.ce-root-name{font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.ce-root-path{font-size:10px;line-height:14px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.ce-empty-actions{display:flex;justify-content:center;margin-top:12px;}',
      '.ce-overlay{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;background:rgba(0,0,0,0.35);}',
      '.ce-modal{display:flex;flex-direction:column;width:min(620px,100%);max-height:min(80vh,720px);box-sizing:border-box;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);box-shadow:var(--dsw-elevation-prominent);overflow:hidden;}',
      '.ce-modal-head{display:flex;align-items:center;gap:8px;flex:none;padding:12px 14px;border-bottom:1px solid var(--dsw-alias-border-l1);}',
      '.ce-modal-title{flex:1;min-width:0;font-size:14px;line-height:20px;font-weight:600;color:var(--dsw-alias-label-primary);}',
      '.ce-modal-body{flex:1;min-height:0;overflow:auto;padding:12px 14px;}',
      '.ce-modal-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex:none;padding:10px 14px;border-top:1px solid var(--dsw-alias-border-l1);}',
      '.ce-modal-note{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);margin:0 0 10px;}',
      '.ce-dir-list{display:flex;flex-direction:column;gap:4px;margin:0 0 12px;}',
      '.ce-dir-row{display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);}',
      '.ce-dir-path{flex:1;min-width:0;overflow-wrap:anywhere;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);}',
      '.ce-dir-remove{flex:none;}',
      '.ce-field-row{display:flex;align-items:center;gap:8px;}',
      '.ce-input{flex:1;min-width:0;box-sizing:border-box;height:28px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;outline:none;}',
      '.ce-input:focus{border-color:var(--dsw-alias-brand-primary);}',
      '.ce-error{font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary);margin:8px 0 0;}',
      // ---- PDF book gallery ----
      '.ce-books{flex:1;min-height:0;display:flex;flex-direction:column;}',
      '.ce-booksbar{display:flex;align-items:center;gap:8px;flex:none;flex-wrap:wrap;box-sizing:border-box;padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);}',
      '.ce-books-title{flex:1;min-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary);}',
      '.ce-books-count{flex:none;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);}',
      '.ce-books-search{flex:none;width:180px;max-width:45%;}',
      '.ce-books-check{display:inline-flex;align-items:center;gap:5px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);cursor:pointer;user-select:none;white-space:nowrap;}',
      '.ce-books-scroll{flex:1;min-height:0;overflow:auto;padding:16px;}',
      '.ce-books-notice{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary);margin-bottom:10px;}',
      '.ce-books-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:18px 16px;align-items:start;}',
      '.ce-book{display:flex;flex-direction:column;gap:6px;padding:0;border:none;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;min-width:0;}',
      '.ce-book-cover{position:relative;display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:3/4;overflow:hidden;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);box-shadow:0 1px 2px rgba(0,0,0,0.08);transition:border-color 120ms ease,transform 120ms ease,box-shadow 120ms ease;}',
      '.ce-book:hover .ce-book-cover{border-color:var(--dsw-alias-brand-primary);transform:translateY(-2px);box-shadow:0 6px 16px rgba(0,0,0,0.16);}',
      '.ce-book-cover img{display:block;width:100%;height:100%;object-fit:contain;background:#fff;}',
      '.ce-book-placeholder{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:100%;height:100%;background:linear-gradient(135deg,var(--dsw-alias-bg-layer-2),var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;}',
      '.ce-book-badge{display:inline-flex;align-items:center;justify-content:center;padding:2px 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;font-size:10px;line-height:14px;letter-spacing:0.04em;color:var(--dsw-alias-label-secondary);}',
      '.ce-book-cover[data-state="loading"]::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 20%,var(--dsw-alias-interactive-bg-hover) 50%,transparent 80%);animation:ce-sheet 1.4s linear infinite;pointer-events:none;}',
      '@keyframes ce-sheet{from{transform:translateX(-100%);}to{transform:translateX(100%);}}',
      '.ce-book-title{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:12px;line-height:17px;font-weight:500;color:var(--dsw-alias-label-primary);word-break:break-word;}',
      '.ce-book-sub{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary);}',
      '.ce-book-skeleton{pointer-events:none;}',
      '.ce-book-skeleton .ce-book-cover,.ce-book-skeleton .ce-book-title,.ce-book-skeleton .ce-book-sub{background:var(--dsw-alias-bg-layer-2);border-radius:var(--dsw-radius-sm);}',
      '.ce-book-skeleton .ce-book-title{height:17px;}',
      '.ce-book-skeleton .ce-book-sub{height:15px;width:60%;}',
      '.ce-btn:focus-visible,.ce-root-row:focus-visible,.ce-tree-row:focus-visible,.ce-fs-btn:focus-visible,.ce-mode-btn:focus-visible,.ce-save:focus-visible,.ce-book:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}',
      '@media (prefers-reduced-motion: reduce){.ce-book-cover{transition:none;}.ce-book-cover[data-state="loading"]::after{animation:none;}}',
      // ---- Standalone Library browser tab ----
      'html[data-library-surface] [data-library-frame]{grid-template-columns:0px minmax(0px,1fr) 0px !important;}',
      'html[data-library-surface] [data-library-sidebar-col]{display:none !important;}',
      'html[data-library-surface] [data-sidebar-mask],',
      'html[data-library-surface] [data-shell-leading],',
      'html[data-library-surface] [data-side="sidebar"]{display:none !important;}',
    ].join('\n');

    // ---- Small pure helpers ----
    function basename(path) {
      const parts = String(path).split(/[\\/]/);
      return parts[parts.length - 1] || path;
    }
    function parentDir(path) {
      const value = String(path).replace(/[\\/]+$/, '');
      const index = Math.max(value.lastIndexOf('/'), value.lastIndexOf('\\'));
      if (index < 0) return value;
      if (index === 0) return '/';
      const parent = value.slice(0, index);
      return /^[A-Za-z]:$/.test(parent) ? parent + '\\' : parent;
    }
    function comparisonPath(value) {
      return String(value).replace(/\\/g, '/').replace(/\/+$/, '');
    }
    function isWithinDir(root, path) {
      const left = comparisonPath(root);
      const right = comparisonPath(path);
      return right === left || right.startsWith(left + '/');
    }
    function findRoot(directories, path) {
      let best = null;
      for (const root of directories) {
        if (isWithinDir(root, path) && (best == null || root.length > best.length)) best = root;
      }
      return best;
    }
    function formatBytes(size) {
      if (typeof size !== 'number' || !isFinite(size) || size < 0) return '';
      if (size < 1024) return size + ' B';
      if (size < 1024 * 1024) return (size / 1024).toFixed(size < 10240 ? 1 : 0) + ' KB';
      return (size / (1024 * 1024)).toFixed(size < 10 * 1024 * 1024 ? 1 : 0) + ' MB';
    }

    // ---- Markdown renderer (Preview renderer for the "Markdown" file type) ----
    function safeUrl(url) {
      if (/^(https?:|mailto:)/i.test(url)) return url;
      if (url.startsWith('#')) return url;
      if (url.startsWith('/') && !url.startsWith('//')) return url;
      return null;
    }

    function renderInline(text) {
      const nodes = [];
      let i = 0;
      while (i < text.length) {
        const rest = text.slice(i);
        let consumed = false;

        const code = /^`([^`\n]+)`/.exec(rest);
        if (code) {
          nodes.push(h('code', { className: 'ce-code' }, code[1]));
          i += code[0].length;
          consumed = true;
        }

        if (!consumed) {
          const image = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/.exec(rest);
          if (image) {
            const url = safeUrl(image[2]);
            if (url !== null) nodes.push(h('img', { className: 'ce-img', src: url, alt: image[1] || '' }));
            else if (image[1] !== '') nodes.push(image[1]);
            i += image[0].length;
            consumed = true;
          }
        }

        if (!consumed) {
          const link = /^\[([^\]]+)\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/.exec(rest);
          if (link) {
            const url = safeUrl(link[2]);
            if (url !== null) nodes.push(h('a', { className: 'ce-link', href: url, target: '_blank', rel: 'noopener noreferrer' }, ...renderInline(link[1])));
            else nodes.push(...renderInline(link[1]));
            i += link[0].length;
            consumed = true;
          }
        }

        if (!consumed) {
          const bold = /^\*\*([^*]+)\*\*/.exec(rest);
          if (bold) {
            nodes.push(h('strong', null, ...renderInline(bold[1])));
            i += bold[0].length;
            consumed = true;
          }
        }

        if (!consumed) {
          const boldAlt = /^__([^_]+)__/.exec(rest);
          if (boldAlt) {
            nodes.push(h('strong', null, ...renderInline(boldAlt[1])));
            i += boldAlt[0].length;
            consumed = true;
          }
        }

        if (!consumed) {
          const strike = /^~~([^~]+)~~/.exec(rest);
          if (strike) {
            nodes.push(h('del', null, ...renderInline(strike[1])));
            i += strike[0].length;
            consumed = true;
          }
        }

        if (!consumed) {
          const italic = /^\*([^*]+)\*/.exec(rest);
          if (italic) {
            nodes.push(h('em', null, ...renderInline(italic[1])));
            i += italic[0].length;
            consumed = true;
          }
        }

        if (!consumed) {
          const italicAlt = /^_([^_]+)_/.exec(rest);
          if (italicAlt) {
            nodes.push(h('em', null, ...renderInline(italicAlt[1])));
            i += italicAlt[0].length;
            consumed = true;
          }
        }

        if (!consumed) {
          nodes.push(rest[0]);
          i += 1;
        }
      }
      return nodes;
    }

    function isBlockStart(line) {
      if (/^\s{0,3}(#{1,6}\s|>|[-*+]\s|\d+[.)]\s|```|~~~)/.test(line)) return true;
      return /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line);
    }

    function renderBlocks(src) {
      const lines = src.replace(/\r\n?/g, '\n').split('\n');
      const blocks = [];
      let i = 0;
      while (i < lines.length) {
        const line = lines[i];
        if (line.trim() === '') { i += 1; continue; }

        const fence = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
        if (fence) {
          const marker = fence[1][0];
          const len = fence[1].length;
          const codeLines = [];
          i += 1;
          while (i < lines.length) {
            if (new RegExp('^\\s{0,3}' + marker + '{' + len + ',}\\s*$').test(lines[i])) { i += 1; break; }
            codeLines.push(lines[i]);
            i += 1;
          }
          blocks.push({ type: 'code', text: codeLines.join('\n') });
          continue;
        }

        const heading = /^(#{1,6})\s+(.*)$/.exec(line);
        if (heading) { blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] }); i += 1; continue; }

        if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) { blocks.push({ type: 'hr' }); i += 1; continue; }

        if (/^\s{0,3}>/.test(line)) {
          const quoteLines = [];
          while (i < lines.length && /^\s{0,3}>/.test(lines[i])) { quoteLines.push(lines[i].replace(/^\s{0,3}>\s?/, '')); i += 1; }
          blocks.push({ type: 'quote', text: quoteLines.join(' ') });
          continue;
        }

        if (/^\s*[-*+]\s+/.test(line)) {
          const items = [];
          while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*+]\s+/, '')); i += 1; }
          blocks.push({ type: 'ul', items });
          continue;
        }

        if (/^\s*\d+[.)]\s+/.test(line)) {
          const items = [];
          while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+[.)]\s+/, '')); i += 1; }
          blocks.push({ type: 'ol', items });
          continue;
        }

        const paraLines = [];
        while (i < lines.length && lines[i].trim() !== '' && !isBlockStart(lines[i])) { paraLines.push(lines[i]); i += 1; }
        blocks.push({ type: 'p', text: paraLines.join(' ') });
      }
      return blocks;
    }

    function renderBlock(block, idx) {
      switch (block.type) {
        case 'p': return h('p', { key: idx }, ...renderInline(block.text));
        case 'heading': {
          const level = Math.min(6, Math.max(1, block.level));
          return h('h' + level, { key: idx }, ...renderInline(block.text));
        }
        case 'code': return h('pre', { className: 'ce-pre', key: idx }, h('code', null, block.text));
        case 'hr': return h('hr', { key: idx });
        case 'quote': return h('blockquote', { key: idx }, ...renderInline(block.text));
        case 'ul': return h('ul', { key: idx }, block.items.map((item, j) => h('li', { key: j }, ...renderInline(item))));
        case 'ol': return h('ol', { key: idx }, block.items.map((item, j) => h('li', { key: j }, ...renderInline(item))));
        default: return null;
      }
    }

    function renderMarkdown(text) {
      return renderBlocks(text).map((block, idx) => renderBlock(block, idx));
    }

    // ---- Syntax-highlighting tokenizer ----
    // Sticky regexes match exactly at the current offset, so alternations and
    // zero-width lookaheads work without per-char string slicing.
    function tokenize(source, rules) {
      const out = [];
      let i = 0;
      let plain = '';
      const flush = () => { if (plain !== '') { out.push(plain); plain = ''; } };
      while (i < source.length) {
        let matchedLen = -1;
        let matchedClass = null;
        for (const rule of rules) {
          rule.re.lastIndex = i;
          const m = rule.re.exec(source);
          if (m !== null && m[0].length > 0) {
            matchedLen = m[0].length;
            matchedClass = rule.className;
            break;
          }
        }
        if (matchedLen > 0) {
          flush();
          out.push(h('span', { className: matchedClass }, source.slice(i, i + matchedLen)));
          i += matchedLen;
        } else {
          plain += source[i];
          i += 1;
        }
      }
      flush();
      return out;
    }

    const JSON_RULES = [
      { re: /"(?:\\.|[^"\\])*"/y, className: 'ce-syn-string' },
      { re: /-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/y, className: 'ce-syn-number' },
      { re: /\b(?:true|false|null)\b/y, className: 'ce-syn-keyword' },
      { re: /[{}\[\],:]/y, className: 'ce-syn-punct' },
    ];

    const XML_RULES = [
      { re: /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>/y, className: 'ce-syn-comment' },
      { re: /<\/?[A-Za-z_][\w:.-]*|\/?>/y, className: 'ce-syn-tag' },
      { re: /"[^"]*"/y, className: 'ce-syn-string' },
      { re: /[\w:.-]+(?=\s*=)/y, className: 'ce-syn-attr' },
    ];

    function renderJSON(text) {
      let parsed;
      try { parsed = JSON.parse(text); }
      catch { return h('div', { className: 'ce-syn-error' }, 'Invalid JSON'); }
      return h('pre', { className: 'ce-code-view' }, tokenize(JSON.stringify(parsed, null, 2), JSON_RULES));
    }

    function renderXML(text) {
      return h('pre', { className: 'ce-code-view' }, tokenize(text, XML_RULES));
    }

    function parseCSV(text) {
      const rows = [];
      let row = [];
      let field = '';
      let inQuotes = false;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (inQuotes) {
          if (ch === '"') {
            if (text[i + 1] === '"') { field += '"'; i += 1; }
            else inQuotes = false;
          } else {
            field += ch;
          }
        } else if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field); field = '';
        } else if (ch === '\n') {
          row.push(field); rows.push(row); row = []; field = '';
        } else if (ch !== '\r') {
          field += ch;
        }
      }
      if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
      return rows.filter((r) => r.some((cell) => cell !== ''));
    }

    function renderCSV(text) {
      const rows = parseCSV(text);
      if (rows.length === 0) return h('div', { className: 'ce-status' }, 'Empty CSV');
      const header = rows[0];
      const body = rows.slice(1);
      return h('div', { className: 'ce-table-wrap' },
        h('table', { className: 'ce-table' },
          h('thead', null,
            h('tr', null, header.map((cell, j) => h('th', { key: j }, cell)))),
          h('tbody', null,
            body.map((row, i) => h('tr', { key: i },
              row.map((cell, j) => h('td', { key: j }, cell)))))));
    }

    // ---- File-type registry (extensible; add more entries before the catch-all) ----
    const FILE_TYPES = [
      {
        id: 'markdown',
        label: 'Markdown',
        match: (name) => /\.(md|markdown|mdown|mkd)$/i.test(name),
        render: (text) => renderMarkdown(text),
      },
      {
        id: 'json',
        label: 'JSON',
        match: (name) => /\.(json|jsonc|geojson)$/i.test(name),
        render: (text) => renderJSON(text),
      },
      {
        id: 'csv',
        label: 'CSV',
        match: (name) => /\.csv$/i.test(name),
        render: (text) => renderCSV(text),
      },
      {
        id: 'xml',
        label: 'XML',
        match: (name) => /\.(xml|svg|xsd|xsl|rss|atom)$/i.test(name),
        render: (text) => renderXML(text),
      },
      {
        id: 'pdf',
        label: 'PDF',
        match: (name) => /\.pdf$/i.test(name),
        // Binary file: no text renderer. The view renders pages with PDF.js in
        // a canvas viewer with the plugin's own toolbar and disables Edit/Save.
        binary: true,
        kind: 'pdf',
      },
      {
        id: 'image',
        label: 'Image',
        // Raster formats only; SVG stays in the XML text entry (it is editable
        // text-encoded XML).
        match: (name) => /\.(png|jpe?g|gif|webp|bmp|ico|avif)$/i.test(name),
        binary: true,
        kind: 'image',
      },
      {
        id: 'text',
        label: 'Plain text',
        match: () => true,
        render: (text) => h('pre', { className: 'ce-plain' }, text),
      },
    ];

    function fileTypeFor(id) {
      return FILE_TYPES.find((ft) => ft.id === id) ?? FILE_TYPES[0];
    }
    function detectFileType(name) {
      return FILE_TYPES.find((ft) => ft.match(name)) ?? FILE_TYPES[FILE_TYPES.length - 1];
    }

    // ---- MIME type for a binary preview ----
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

    function binaryMimeFor(type, name) {
      if (type == null || type.binary !== true) return null;
      if (type.kind === 'pdf') return 'application/pdf';
      if (type.kind === 'image') {
        const m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
        return (m != null && IMAGE_MIMES[m[1].toLowerCase()]) || 'application/octet-stream';
      }
      return 'application/octet-stream';
    }

    // ---- Module-level services set in apply ----
    let uiWorkspace = null;

    // ---- Last directory (browser localStorage) ----
    const CWD_STORAGE_KEY = 'dsh-library.lastCwd';

    function readLastCwd() {
      try {
        const value = window.localStorage.getItem(CWD_STORAGE_KEY);
        return (typeof value === 'string' && value.length > 0) ? value : null;
      } catch { return null; }
    }

    function writeLastCwd(path) {
      try {
        if (typeof path === 'string' && path.length > 0) window.localStorage.setItem(CWD_STORAGE_KEY, path);
      } catch { /* storage unavailable or full — persistence is best-effort */ }
    }

    // ---- HTTP helpers (same-origin Host API, all paths confined to mounts) ----
    function errorText(error) {
      if (error != null && typeof error.message === 'string' && error.message !== '') return error.message;
      return String(error);
    }

    async function responseError(response) {
      try {
        const body = await response.json();
        if (body != null && typeof body.error === 'string' && body.error !== '') return body.error;
      } catch { /* not a JSON error body */ }
      return 'Library request failed (' + response.status + ').';
    }

    async function apiJson(url, options = {}) {
      const response = await fetch(url, {
        method: options.method ?? 'GET',
        headers: options.body === undefined ? undefined : { 'content-type': 'application/json' },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: options.signal,
      });
      if (!response.ok) {
        const error = new Error(await responseError(response));
        error.status = response.status;
        throw error;
      }
      return response.json();
    }

    async function fetchBytes(path, signal) {
      const response = await fetch('/api/library/file?path=' + encodeURIComponent(path), { signal });
      if (!response.ok) {
        const error = new Error(await responseError(response));
        error.status = response.status;
        throw error;
      }
      return response.arrayBuffer();
    }

    async function saveFile(path, content) {
      return apiJson('/api/library/file?path=' + encodeURIComponent(path), {
        method: 'PUT',
        body: { content },
      });
    }

    async function pickHostDirectory() {
      if (uiWorkspace == null || typeof uiWorkspace.pickDirectory !== 'function') {
        throw new Error('The directory picker is not available.');
      }
      return uiWorkspace.pickDirectory();
    }

    function listHostDirectory(path, signal) {
      if (uiWorkspace == null || typeof uiWorkspace.listDirectory !== 'function') {
        return Promise.reject(new Error('Directory browsing is not available.'));
      }
      return uiWorkspace.listDirectory(path, signal);
    }

    function createHostDirectory(path, name) {
      if (uiWorkspace == null || typeof uiWorkspace.createDirectory !== 'function') {
        return Promise.reject(new Error('Directory creation is not available.'));
      }
      return uiWorkspace.createDirectory(path, name);
    }

    function canBrowseHostDirectories() {
      return uiWorkspace != null && typeof uiWorkspace.listDirectory === 'function';
    }

    // ---- Data hooks ----
    function useLibrarySettings() {
      const [state, setState] = React.useState({ status: 'loading', directories: [], error: null });
      const [nonce, setNonce] = React.useState(0);
      React.useEffect(() => {
        let cancelled = false;
        const controller = new AbortController();
        setState((previous) => previous.status === 'ready'
          ? previous
          : { status: 'loading', directories: [], error: null });
        apiJson('/api/library/settings', { signal: controller.signal })
          .then((result) => {
            if (cancelled) return;
            setState({
              status: 'ready',
              directories: Array.isArray(result.directories) ? result.directories : [],
              error: null,
            });
          })
          .catch((error) => {
            if (cancelled || controller.signal.aborted) return;
            setState({ status: 'error', directories: [], error: errorText(error) });
          });
        return () => { cancelled = true; controller.abort(); };
      }, [nonce]);
      return {
        ...state,
        reload() { setNonce((value) => value + 1); },
        replaceDirectories(directories) {
          setState({
            status: 'ready',
            directories: Array.isArray(directories) ? directories : [],
            error: null,
          });
        },
      };
    }

    function useDirectory(path) {
      const [state, setState] = React.useState({ status: 'idle', entries: [], truncated: false, error: null, code: null });
      const [nonce, setNonce] = React.useState(0);
      React.useEffect(() => {
        if (path == null) {
          setState({ status: 'idle', entries: [], truncated: false, error: null, code: null });
          return undefined;
        }
        let cancelled = false;
        const controller = new AbortController();
        setState({ status: 'loading', entries: [], truncated: false, error: null, code: null });
        apiJson('/api/library/list?path=' + encodeURIComponent(path), { signal: controller.signal })
          .then((result) => {
            if (cancelled) return;
            setState({
              status: 'ready',
              entries: Array.isArray(result.entries) ? result.entries : [],
              truncated: result.truncated === true,
              error: null,
              code: null,
            });
          })
          .catch((error) => {
            if (cancelled || controller.signal.aborted) return;
            setState({
              status: 'error', entries: [], truncated: false, error: errorText(error),
              code: typeof error?.status === 'number' ? error.status : null,
            });
          });
        return () => { cancelled = true; controller.abort(); };
      }, [path, nonce]);
      return { ...state, reload() { setNonce((value) => value + 1); } };
    }

    function useBooks(path, recursive) {
      const [state, setState] = React.useState({ status: 'idle', books: [], truncated: false, error: null, code: null });
      const [nonce, setNonce] = React.useState(0);
      React.useEffect(() => {
        if (path == null) {
          setState({ status: 'idle', books: [], truncated: false, error: null, code: null });
          return undefined;
        }
        let cancelled = false;
        const controller = new AbortController();
        setState({ status: 'loading', books: [], truncated: false, error: null, code: null });
        const params = 'path=' + encodeURIComponent(path) + '&recursive=' + (recursive ? '1' : '0');
        apiJson('/api/library/books?' + params, { signal: controller.signal })
          .then((result) => {
            if (cancelled) return;
            setState({
              status: 'ready',
              books: Array.isArray(result.books) ? result.books : [],
              truncated: result.truncated === true,
              error: null,
              code: null,
            });
          })
          .catch((error) => {
            if (cancelled || controller.signal.aborted) return;
            setState({
              status: 'error', books: [], truncated: false, error: errorText(error),
              code: typeof error?.status === 'number' ? error.status : null,
            });
          });
        return () => { cancelled = true; controller.abort(); };
      }, [path, recursive, nonce]);
      return { ...state, reload() { setNonce((value) => value + 1); } };
    }

    // ---- Read one file's bytes; text is decoded only for text types ----
    function useFileContent(path, binary) {
      const [state, setState] = React.useState({ status: 'idle', text: '', data: null, absolutePath: null, error: null, code: null });
      React.useEffect(() => {
        if (path == null) {
          setState({ status: 'idle', text: '', data: null, absolutePath: null, error: null, code: null });
          return undefined;
        }
        let cancelled = false;
        const controller = new AbortController();
        setState({ status: 'loading', text: '', data: null, absolutePath: path, error: null, code: null });
        fetch('/api/library/file?path=' + encodeURIComponent(path), { signal: controller.signal })
          .then(async (response) => {
            if (!response.ok) {
              const error = new Error(await responseError(response));
              error.status = response.status;
              throw error;
            }
            const data = await response.arrayBuffer();
            let text = '';
            if (!binary) {
              try {
                text = new TextDecoder('utf-8', { fatal: false }).decode(data);
              } catch {
                throw new Error('Could not decode this file as text.');
              }
            }
            if (!cancelled) {
              setState({ status: 'ready', text, data, absolutePath: path, error: null, code: null });
            }
          })
          .catch((error) => {
            if (cancelled || controller.signal.aborted) return;
            setState({
              status: 'error', text: '', data: null, absolutePath: path, error: errorText(error),
              code: typeof error?.status === 'number' ? error.status : null,
            });
          });
        return () => { cancelled = true; controller.abort(); };
      }, [path, binary]);
      return state;
    }

    // ---- Blob URL for image previews ----
    function useObjectUrl(data, mime) {
      const [url, setUrl] = React.useState(null);
      React.useEffect(() => {
        if (data == null || mime == null) {
          setUrl(null);
          return undefined;
        }
        let objectUrl = null;
        try {
          objectUrl = URL.createObjectURL(new Blob([data], { type: mime }));
        } catch {
          setUrl(null);
          return undefined;
        }
        setUrl(objectUrl);
        return () => { URL.revokeObjectURL(objectUrl); };
      }, [data, mime]);
      return url;
    }

    // ---- PDF.js browser engine for book cover thumbnails ----
    const PDFJS_BASE = '/api/library/vendor/pdfjs/';
    const PDFJS_VERSION = '6.3.289';
    let pdfjsPromise = null;

    function loadPdfjs() {
      if (pdfjsPromise == null) {
        pdfjsPromise = import(PDFJS_BASE + 'pdf.min.mjs?v=' + PDFJS_VERSION).then((module) => {
          module.GlobalWorkerOptions.workerSrc = PDFJS_BASE + 'pdf.worker.min.mjs?v=' + PDFJS_VERSION;
          return module;
        }).catch((error) => {
          pdfjsPromise = null;
          throw error;
        });
      }
      return pdfjsPromise;
    }

    function createSlots(limit) {
      let active = 0;
      const waiting = [];
      const drain = () => {
        while (active < limit && waiting.length > 0) {
          const job = waiting.shift();
          active += 1;
          Promise.resolve()
            .then(job.run)
            .then(job.resolve, job.reject)
            .finally(() => {
              active -= 1;
              drain();
            });
        }
      };
      return (run) => new Promise((resolve, reject) => {
        waiting.push({ run, resolve, reject });
        drain();
      });
    }

    const coverSlot = createSlots(2);
    const coverCache = new Map();
    const coverPending = new Map();
    const COVER_CACHE_LIMIT = 300;

    function coverKey(book) {
      return book.path + '|' + (book.size ?? '') + '|' + (book.mtimeMs ?? '');
    }

    function putCover(key, url) {
      if (coverCache.size >= COVER_CACHE_LIMIT && !coverCache.has(key)) {
        const oldest = coverCache.keys().next().value;
        if (oldest !== undefined) coverCache.delete(oldest);
      }
      coverCache.set(key, url);
    }

    async function renderBookCover(book) {
      const pdfjs = await loadPdfjs();
      const bytes = await fetchBytes(book.path);
      const loading = pdfjs.getDocument({
        data: new Uint8Array(bytes),
        cMapUrl: PDFJS_BASE + 'cmaps/',
        cMapPacked: true,
        standardFontDataUrl: PDFJS_BASE + 'standard_fonts/',
        wasmUrl: PDFJS_BASE + 'wasm/',
        useWorkerFetch: true,
        isEvalSupported: false,
        enableXfa: false,
      });
      let document = null;
      try {
        document = await loading.promise;
        const page = await document.getPage(1);
        const base = page.getViewport({ scale: 1 });
        if (!(base.width > 0) || !(base.height > 0)) throw new Error('PDF page has no size.');
        const fit = Math.min(320 / base.width, 440 / base.height);
        const viewport = page.getViewport({ scale: Math.max(0.01, fit) * 2 });
        const canvas = window.document.createElement('canvas');
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        await page.render({ canvas, viewport, background: '#ffffff' }).promise;
        const url = canvas.toDataURL('image/jpeg', 0.85);
        if (url === 'data:,') throw new Error('PDF cover was empty.');
        return url;
      } finally {
        try { await loading.destroy(); } catch { /* noop */ }
      }
    }

    function loadBookCover(book) {
      const key = coverKey(book);
      if (coverCache.has(key)) return Promise.resolve(coverCache.get(key));
      if (coverPending.has(key)) return coverPending.get(key);
      const pending = coverSlot(() => renderBookCover(book))
        .then((url) => {
          putCover(key, url);
          coverPending.delete(key);
          return url;
        })
        .catch((error) => {
          coverPending.delete(key);
          throw error;
        });
      coverPending.set(key, pending);
      return pending;
    }

    function relativeFolder(relativePath) {
      if (typeof relativePath !== 'string') return '';
      const index = relativePath.lastIndexOf('/');
      return index <= 0 ? '' : relativePath.slice(0, index);
    }

    function BookCard({ book, onOpen, t }) {
      const [cover, setCover] = React.useState(() => {
        const cached = coverCache.get(coverKey(book));
        return cached != null ? { status: 'ready', url: cached } : { status: 'idle', url: null };
      });
      const [visible, setVisible] = React.useState(false);
      const cardRef = React.useRef(null);

      React.useEffect(() => {
        const node = cardRef.current;
        if (node == null || typeof IntersectionObserver !== 'function') {
          setVisible(true);
          return undefined;
        }
        const observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setVisible(true);
            observer.disconnect();
          }
        }, { rootMargin: '240px 0px', threshold: 0.01 });
        observer.observe(node);
        return () => observer.disconnect();
      }, []);

      React.useEffect(() => {
        if (!visible) return undefined;
        const cached = coverCache.get(coverKey(book));
        if (cached != null) {
          setCover({ status: 'ready', url: cached });
          return undefined;
        }
        let cancelled = false;
        setCover({ status: 'loading', url: null });
        loadBookCover(book).then(
          (url) => { if (!cancelled) setCover({ status: 'ready', url }); },
          () => { if (!cancelled) setCover({ status: 'error', url: null }); },
        );
        return () => { cancelled = true; };
      }, [visible, book.path, book.size, book.mtimeMs]);

      const folder = relativeFolder(book.relativePath);
      const size = formatBytes(book.size);
      const tooltip = book.path + (size === '' ? '' : ' · ' + size);
      return h('button', {
        type: 'button',
        className: 'ce-book',
        ref: cardRef,
        title: tooltip,
        'aria-label': t('books.open') + ': ' + book.title,
        onClick: () => onOpen(book),
      },
        h('div', { className: 'ce-book-cover', 'data-state': cover.status },
          cover.url != null
            ? h('img', { src: cover.url, alt: book.title, draggable: false })
            : h('div', { className: 'ce-book-placeholder' },
                h('span', { className: 'ce-book-badge' }, 'PDF'))),
        h('div', { className: 'ce-book-title' }, book.title),
        folder === '' ? null : h('div', { className: 'ce-book-sub' }, folder));
    }

    function BooksGallery({ cwd, t, onOpen }) {
      const [recursive, setRecursive] = React.useState(() => {
        try { return window.localStorage.getItem('dsh-library.booksRecursive') !== '0'; } catch { return true; }
      });
      const [query, setQuery] = React.useState('');
      const books = useBooks(cwd, recursive);

      React.useEffect(() => { setQuery(''); }, [cwd]);

      const toggleRecursive = () => setRecursive((previous) => {
        const next = !previous;
        try { window.localStorage.setItem('dsh-library.booksRecursive', next ? '1' : '0'); } catch { /* noop */ }
        return next;
      });

      const all = books.books;
      const needle = query.trim().toLowerCase();
      const shown = needle === ''
        ? all
        : all.filter((book) =>
            book.title.toLowerCase().includes(needle)
            || book.relativePath.toLowerCase().includes(needle));

      const countLabel = books.status !== 'ready'
        ? ''
        : needle === ''
          ? t('books.count', { count: all.length })
          : t('books.matchCount', { count: shown.length, total: all.length });

      return h('div', { className: 'ce-books' },
        h('div', { className: 'ce-booksbar' },
          h('div', { className: 'ce-books-title', title: cwd ?? '' },
            t('books.title') + (cwd == null ? '' : ' · ' + basename(cwd))),
          h('span', { className: 'ce-books-count' }, countLabel),
          h('input', {
            type: 'search',
            className: 'ce-input ce-books-search',
            value: query,
            placeholder: t('books.search'),
            'aria-label': t('books.search'),
            onChange: (event) => setQuery(event.target.value),
          }),
          h('label', { className: 'ce-books-check' },
            h('input', { type: 'checkbox', checked: recursive, onChange: toggleRecursive }),
            t('books.recursive')),
          h('button', {
            type: 'button', className: 'ce-fs-btn', onClick: books.reload,
            title: t('tree.refresh'), 'aria-label': t('tree.refresh'),
          }, '↻')),
        h('div', { className: 'ce-books-scroll' },
          books.status === 'loading'
            ? h('div', { className: 'ce-books-grid' },
                Array.from({ length: 8 }, (_, index) => h('div', {
                  key: 'skeleton-' + index,
                  className: 'ce-book ce-book-skeleton',
                  'aria-hidden': true,
                },
                h('div', { className: 'ce-book-cover' }),
                h('div', { className: 'ce-book-title' }),
                h('div', { className: 'ce-book-sub' }))))
            : books.status === 'error'
              ? h('div', { className: 'ce-status ce-status-error' },
                  t('books.scanError') + (books.error ? ': ' + books.error : ''))
              : books.status === 'idle'
                ? h('div', { className: 'ce-status' }, t('view.loading'))
                : all.length === 0
                  ? h('div', { className: 'ce-empty' }, t('books.empty'))
                  : shown.length === 0
                    ? h('div', { className: 'ce-empty' }, t('books.noMatch'))
                    : h('div', null,
                        books.truncated
                          ? h('div', { className: 'ce-books-notice' },
                              t('books.truncated', { count: all.length }))
                          : null,
                        h('div', { className: 'ce-books-grid' },
                          shown.map((book) => h(BookCard, {
                            key: book.path, book, onOpen, t,
                          }))))));
    }

    // ---- Directory browser (right bar of the Library panel) ----
    function DirectoryBrowser({ directories, cwd, onNavigate, selectedPath, onSelectFile, view, onViewChange, t }) {
      const listing = useDirectory(cwd);
      const [folded, setFolded] = React.useState(() => {
        try { return window.localStorage.getItem('dsh-library.fileTreeFolded') === '1'; } catch { return false; }
      });
      const toggleFold = () => setFolded((previous) => {
        const next = !previous;
        try { window.localStorage.setItem('dsh-library.fileTreeFolded', next ? '1' : '0'); } catch { /* noop */ }
        return next;
      });

      // A remembered (or previously selected) directory may have been deleted
      // while its mount still exists. Recover to the first mount on a 404; other
      // failures keep the error visible.
      React.useEffect(() => {
        if (listing.status !== 'error' || listing.code !== 404 || cwd == null) return;
        const first = directories[0];
        if (first != null && comparisonPath(first) !== comparisonPath(cwd)) onNavigate(first);
      }, [listing.status, listing.code, cwd, directories, onNavigate]);

      if (folded) {
        return h('div', { className: 'ce-sidebar', 'data-folded': '' },
          h('div', { className: 'ce-fs-rail' },
            h('div', { className: 'ce-fs-viewswitch', role: 'tablist' },
              h('button', {
                type: 'button', role: 'tab', 'aria-selected': view === 'files',
                className: 'ce-fs-btn ce-fs-view-btn' + (view === 'files' ? ' ce-mode-active' : ''),
                title: t('views.files'), 'aria-label': t('views.files'),
                onClick: () => onViewChange('files'),
              }, h(FilesViewIcon, { size: 14 })),
              h('button', {
                type: 'button', role: 'tab', 'aria-selected': view === 'books',
                className: 'ce-fs-btn ce-fs-view-btn' + (view === 'books' ? ' ce-mode-active' : ''),
                title: t('views.books'), 'aria-label': t('views.books'),
                onClick: () => onViewChange('books'),
              }, h(BooksViewIcon, { size: 14 }))),
            h('button', {
              type: 'button', className: 'ce-fs-btn', onClick: toggleFold,
              title: t('tree.expand'), 'aria-label': t('tree.expand'),
            }, '«')));
      }

      const activeRoot = cwd == null ? null : findRoot(directories, cwd);
      const atRoot = activeRoot != null && cwd != null
        && comparisonPath(activeRoot) === comparisonPath(cwd);
      const goUp = () => {
        if (cwd != null && !atRoot) onNavigate(parentDir(cwd));
      };
      const dirs = listing.entries.filter((entry) => entry.kind === 'directory');
      const files = listing.entries.filter((entry) => entry.kind === 'file');

      return h('div', { className: 'ce-sidebar' },
        h('div', { className: 'ce-fs' },
          h('div', { className: 'ce-sidebar-view' },
            h('div', { className: 'ce-mode-toggle', role: 'tablist' },
              h('button', {
                type: 'button', role: 'tab', 'aria-selected': view === 'files',
                className: 'ce-mode-btn' + (view === 'files' ? ' ce-mode-active' : ''),
                onClick: () => onViewChange('files'),
              }, t('views.files')),
              h('button', {
                type: 'button', role: 'tab', 'aria-selected': view === 'books',
                className: 'ce-mode-btn' + (view === 'books' ? ' ce-mode-active' : ''),
                onClick: () => onViewChange('books'),
              }, t('views.books')))),
          h('div', { className: 'ce-locations' },
            h('div', { className: 'ce-locations-title' }, t('tree.locations')),
            directories.map((directory) => h('button', {
              type: 'button',
              key: directory,
              className: 'ce-root-row',
              'data-active': activeRoot === directory ? '' : undefined,
              title: directory,
              onClick: () => onNavigate(directory),
            },
            h('span', { className: 'ce-root-name' }, basename(directory)),
            h('span', { className: 'ce-root-path' }, directory)))),
          h('div', { className: 'ce-fs-toolbar' },
            h('button', {
              type: 'button', className: 'ce-fs-btn', onClick: goUp, disabled: atRoot,
              title: t('tree.up'), 'aria-label': t('tree.up'),
            }, '↑'),
            h('button', {
              type: 'button', className: 'ce-fs-btn', onClick: listing.reload,
              title: t('tree.refresh'), 'aria-label': t('tree.refresh'),
            }, '↻'),
            h('span', { className: 'ce-fs-path', title: cwd ?? '' }, cwd ?? ''),
            h('button', {
              type: 'button', className: 'ce-fs-btn', onClick: toggleFold,
              title: t('tree.collapse'), 'aria-label': t('tree.collapse'),
            }, '»')),
          h('div', { className: 'ce-fs-list' },
            listing.status === 'loading'
              ? h('div', { className: 'ce-tree-note' }, '…')
              : listing.status === 'error'
                ? h('div', { className: 'ce-tree-note' },
                    t('view.dirError') + (listing.error ? ': ' + listing.error : ''))
                : listing.status === 'idle'
                  ? h('div', { className: 'ce-tree-note' }, t('view.emptyDir'))
                  : h('div', null,
                      dirs.map((entry) => h('button', {
                        type: 'button',
                        key: entry.path,
                        className: 'ce-tree-row',
                        onClick: () => onNavigate(entry.path),
                      },
                      h('span', { className: 'ce-tree-caret', 'aria-hidden': true }, '▸'),
                      h('span', null, entry.name))),
                      files.map((entry) => h('button', {
                        type: 'button',
                        key: entry.path,
                        className: 'ce-tree-row' + (selectedPath === entry.path ? ' ce-tree-selected' : ''),
                        onClick: () => onSelectFile(entry.path),
                      },
                      h('span', { className: 'ce-tree-caret', 'aria-hidden': true }, ' '),
                      h('span', null, entry.name))),
                      dirs.length === 0 && files.length === 0
                        ? h('div', { className: 'ce-tree-note' }, t('view.emptyDir'))
                        : null,
                      listing.truncated
                        ? h('div', { className: 'ce-tree-note' }, t('view.truncated'))
                        : null))));
    }

    // ---- Manage mounted library directories ----
    function SettingsModal({ directories, onSave, onBrowse, onClose, t, renderFactorySlot, initialDirectory }) {
      const [input, setInput] = React.useState('');
      const [busy, setBusy] = React.useState(false);
      const [error, setError] = React.useState(null);
      const [browseOpen, setBrowseOpen] = React.useState(false);
      const mounted = React.useRef(true);

      React.useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
      }, []);

      React.useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key === 'Escape' && !browseOpen) onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
      }, [onClose, browseOpen]);

      const commit = async (next) => {
        setBusy(true);
        setError(null);
        try {
          return await onSave(next);
        } catch (failure) {
          if (mounted.current) setError(errorText(failure));
          return null;
        } finally {
          if (mounted.current) setBusy(false);
        }
      };

      const add = async (raw) => {
        const value = String(raw ?? '').trim();
        if (value === '') return;
        const updated = await commit([...directories, value]);
        if (updated == null) return;
        if (updated.length <= directories.length) {
          setError(t('directories.alreadyAdded'));
          return;
        }
        setInput('');
      };

      const browse = async () => {
        if (typeof renderFactorySlot === 'function' && canBrowseHostDirectories()) {
          setError(null);
          setBrowseOpen(true);
          return;
        }
        setBusy(true);
        setError(null);
        try {
          const picked = await onBrowse();
          if (picked == null) return;
          setBusy(false);
          await add(picked);
        } catch (failure) {
          if (mounted.current) setError(t('directories.pickFailed') + (errorText(failure) ? ': ' + errorText(failure) : ''));
        } finally {
          if (mounted.current) setBusy(false);
        }
      };

      const handlePicked = (directory) => {
        setBrowseOpen(false);
        void add(directory);
      };

      const remove = async (path) => {
        await commit(directories.filter((directory) => directory !== path));
      };

      const directoryDialog = typeof renderFactorySlot === 'function' && canBrowseHostDirectories()
        ? renderFactorySlot('directory.browser.dialog', {
            open: browseOpen,
            busy: false,
            listDirectory: (path, signal) => listHostDirectory(
              path === undefined && initialDirectory != null ? initialDirectory : path,
              signal,
            ),
            ...(uiWorkspace != null && typeof uiWorkspace.createDirectory === 'function'
              ? { createDirectory: (path, name) => createHostDirectory(path, name) }
              : {}),
            onOpen: handlePicked,
            onClose: () => setBrowseOpen(false),
          })
        : null;

      return h('div', {
        className: 'ce-overlay',
        role: 'presentation',
        onMouseDown: (event) => { if (event.target === event.currentTarget) onClose(); },
      },
      h('div', {
        className: 'ce-modal',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': t('directories.title'),
      },
      h('div', { className: 'ce-modal-head' },
        h('div', { className: 'ce-modal-title' }, t('directories.title')),
        h('button', {
          type: 'button', className: 'ce-fs-btn', onClick: onClose,
          title: t('directories.close'), 'aria-label': t('directories.close'),
        }, '×')),
      h('div', { className: 'ce-modal-body' },
        h('p', { className: 'ce-modal-note' }, t('directories.hint')),
        directories.length === 0
          ? h('p', { className: 'ce-modal-note' }, t('directories.empty'))
          : h('div', { className: 'ce-dir-list' },
              directories.map((directory) => h('div', { className: 'ce-dir-row', key: directory },
                h('span', { className: 'ce-dir-path' }, directory),
                h('button', {
                  type: 'button',
                  className: 'ce-btn ce-dir-remove',
                  disabled: busy,
                  title: t('directories.remove') + ': ' + directory,
                  'aria-label': t('directories.remove') + ': ' + directory,
                  onClick: () => remove(directory),
                }, t('directories.remove'))))),
        h('div', { className: 'ce-field-row' },
          h('input', {
            type: 'text',
            className: 'ce-input',
            value: input,
            autoFocus: true,
            placeholder: t('directories.placeholder'),
            'aria-label': t('directories.add'),
            onChange: (event) => setInput(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void add(input);
              }
            },
          }),
          h('button', {
            type: 'button', className: 'ce-btn', disabled: busy, onClick: () => browse(),
          }, t('directories.browse')),
          h('button', {
            type: 'button', className: 'ce-btn ce-btn-primary',
            disabled: busy || input.trim() === '',
            onClick: () => add(input),
          }, t('directories.add'))),
        error == null ? null : h('div', { className: 'ce-error' }, error)),
      h('div', { className: 'ce-modal-foot' },
        h('button', {
          type: 'button', className: 'ce-btn ce-btn-primary', onClick: onClose,
        }, t('directories.done'))),
      directoryDialog));
    }

    // ---- Sidebar panel icon ----
    function LibraryPanelIcon({ size }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 36 36', 'aria-hidden': true },
        h('path', { d: 'M8 9 h6 v19 h-6 z', fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinejoin: 'round' }),
        h('path', { d: 'M15.5 12 h6 v16 h-6 z', fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinejoin: 'round' }),
        h('path', { d: 'M23 8 h6 v20 h-6 z', fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinejoin: 'round' }),
        h('path', { d: 'M6.5 30 h23', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' }),
      );
    }

    // ---- View icons (Files / Books) ----
    function FilesViewIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': true },
        h('path', {
          d: 'M3 4 h10 M3 8 h10 M3 12 h7',
          fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round',
        }));
    }

    function BooksViewIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 16 16', 'aria-hidden': true },
        h('path', {
          d: 'M3 3.5 h4 v9 H3 z M9 3.5 h4 v9 H9 z',
          fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinejoin: 'round',
        }));
    }

    // ---- Image preview (centered, bounded zoom + pan) ----
    // The image fits the viewport and is centred; scroll to zoom around the
    // cursor and drag to pan. Zoom is clamped to [fit, MAX] and pan is clamped
    // to the image edges, so the image never becomes a tiny speck or drags away
    // leaving a large empty border (no unbounded canvas).
    const ZOOM_MAX_SCALE = 32;

    function ZoomImage(props) {
      const { src, alt, t } = props;
      const viewportRef = React.useRef(null);
      const imageRef = React.useRef(null);
      const dragRef = React.useRef(null);
      const [view, setView] = React.useState({ scale: 1, ox: 0, oy: 0 });
      const viewRef = React.useRef(view);

      // Clamp zoom and pan so the preview never turns into an unbounded board:
      // zoom can't go below "fit" (no zoom-out to a tiny image), and the image
      // can't be panned past its edges (no empty padding larger than the image).
      const clampView = (next) => {
        const vp = viewportRef.current;
        const img = imageRef.current;
        if (vp == null || img == null) return next;
        const iw = (img.naturalWidth || img.width) || 1;
        const ih = (img.naturalHeight || img.height) || 1;
        const vw = vp.clientWidth;
        const vh = vp.clientHeight;
        if (vw === 0 || vh === 0) return next;
        const fitScale = Math.min(1, vw / iw, vh / ih);
        const scale = Math.min(ZOOM_MAX_SCALE, Math.max(fitScale, next.scale));
        const dw = iw * scale;
        const dh = ih * scale;
        const ox = dw <= vw ? (vw - dw) / 2 : Math.min(0, Math.max(vw - dw, next.ox));
        const oy = dh <= vh ? (vh - dh) / 2 : Math.min(0, Math.max(vh - dh, next.oy));
        return { scale, ox, oy };
      };

      const commit = (next) => {
        const clamped = clampView(next);
        viewRef.current = clamped;
        setView(clamped);
      };

      const fitToView = () => {
        const vp = viewportRef.current;
        const img = imageRef.current;
        if (vp == null || img == null) return;
        const iw = (img.naturalWidth || img.width) || 1;
        const ih = (img.naturalHeight || img.height) || 1;
        const vw = vp.clientWidth;
        const vh = vp.clientHeight;
        if (vw === 0 || vh === 0) return;
        const scale = Math.min(1, vw / iw, vh / ih);
        commit({ scale, ox: (vw - iw * scale) / 2, oy: (vh - ih * scale) / 2 });
      };

      // Non-passive native wheel so preventDefault stops page scroll/zoom.
      React.useEffect(() => {
        const vp = viewportRef.current;
        if (vp == null) return undefined;
        const onWheel = (event) => {
          event.preventDefault();
          const rect = vp.getBoundingClientRect();
          const cx = event.clientX - rect.left;
          const cy = event.clientY - rect.top;
          const v = viewRef.current;
          let delta = event.deltaY;
          if (event.deltaMode === 1) delta *= 33.33;
          else if (event.deltaMode === 2) delta *= 300;
          const scale = v.scale * Math.exp(-delta * 0.002);
          const wx = (cx - v.ox) / v.scale;
          const wy = (cy - v.oy) / v.scale;
          commit({ ...v, scale, ox: cx - wx * scale, oy: cy - wy * scale });
        };
        vp.addEventListener('wheel', onWheel, { passive: false });
        return () => vp.removeEventListener('wheel', onWheel);
      }, []);

      const onPointerDown = (event) => {
        if (event.button !== 0) return;
        if (event.target != null && typeof event.target.closest === 'function'
          && event.target.closest('.ce-zoom-toolbar') != null) return;
        dragRef.current = { sx: event.clientX, sy: event.clientY, view: { ...viewRef.current } };
        if (typeof viewportRef.current.setPointerCapture === 'function') {
          viewportRef.current.setPointerCapture(event.pointerId);
        }
      };
      const onPointerMove = (event) => {
        const drag = dragRef.current;
        if (drag == null) return;
        const dx = event.clientX - drag.sx;
        const dy = event.clientY - drag.sy;
        commit({ ...drag.view, ox: drag.view.ox + dx, oy: drag.view.oy + dy });
      };
      const endDrag = () => { dragRef.current = null; };

      const zoomBy = (factor) => {
        const vp = viewportRef.current;
        if (vp == null) return;
        const v = viewRef.current;
        const cx = vp.clientWidth / 2;
        const cy = vp.clientHeight / 2;
        const scale = v.scale * factor;
        const wx = (cx - v.ox) / v.scale;
        const wy = (cy - v.oy) / v.scale;
        commit({ ...v, scale, ox: cx - wx * scale, oy: cy - wy * scale });
      };

      return h('div', {
        className: 'ce-zoom',
        ref: viewportRef,
        onPointerDown,
        onPointerMove,
        onPointerUp: endDrag,
        onPointerLeave: endDrag,
      },
        h('div', { className: 'ce-zoom-world', style: { transform: 'translate(' + view.ox + 'px,' + view.oy + 'px) scale(' + view.scale + ')' } },
          h('img', { ref: imageRef, className: 'ce-zoom-img', src, alt, draggable: false, onLoad: fitToView })),
        h('div', { className: 'ce-zoom-hint' }, t('zoom.hint')),
        h('div', { className: 'ce-zoom-toolbar' },
          h('button', { type: 'button', className: 'ce-zoom-btn', title: t('zoom.zoomOut'), 'aria-label': t('zoom.zoomOut'), onClick: () => zoomBy(1 / 1.25) }, '−'),
          h('button', { type: 'button', className: 'ce-zoom-pct', title: t('zoom.fit'), 'aria-label': t('zoom.fit'), onClick: fitToView }, Math.round(view.scale * 100) + '%'),
          h('button', { type: 'button', className: 'ce-zoom-btn', title: t('zoom.zoomIn'), 'aria-label': t('zoom.zoomIn'), onClick: () => zoomBy(1.25) }, '+')));

    }

    // ---- PDF viewer (PDF.js canvas + plugin toolbar) ----
    // PDFs render into our own canvas instead of an <iframe>, so the browser's
    // built-in PDF toolbar never appears. Page navigation and zoom live in a
    // `ce-pdf-toolbar` built from the same widgets as the image viewer.
    const PDF_MIN_SCALE = 0.1;
    const PDF_MAX_SCALE = 8;
    const PDF_ZOOM_STEP = 1.25;
    const PDF_VIEW_PADDING = 16;
    const PDF_VIEW_MODE_KEY = 'dsh-library.pdfViewMode';
    const PDF_VIEW_MODES = ['single', 'continuous', 'horizontal'];

    function readPdfViewMode() {
      try {
        const value = window.localStorage.getItem(PDF_VIEW_MODE_KEY);
        return PDF_VIEW_MODES.includes(value) ? value : 'continuous';
      } catch { return 'continuous'; }
    }

    function writePdfViewMode(value) {
      try { window.localStorage.setItem(PDF_VIEW_MODE_KEY, value); } catch { /* noop */ }
    }

    function clampPdfScale(value) {
      if (!Number.isFinite(value)) return 1;
      return Math.min(PDF_MAX_SCALE, Math.max(PDF_MIN_SCALE, value));
    }

    const PDF_THUMB_WIDTH = 132;

    // One lazily rendered page thumbnail for the sidebar.
    function PdfThumbnail(props) {
      const { documentRef, pageNumber, active, rotation, onSelect, t } = props;
      const itemRef = React.useRef(null);
      const canvasRef = React.useRef(null);
      const [visible, setVisible] = React.useState(false);
      const [state, setState] = React.useState('loading');

      React.useEffect(() => {
        const node = itemRef.current;
        if (node == null || typeof IntersectionObserver !== 'function') {
          setVisible(true);
          return undefined;
        }
        const observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setVisible(true);
            observer.disconnect();
          }
        }, { rootMargin: '200px 0px', threshold: 0.01 });
        observer.observe(node);
        return () => observer.disconnect();
      }, []);

      React.useEffect(() => {
        if (!visible) return undefined;
        const document = documentRef.current;
        if (document == null) return undefined;
        let cancelled = false;
        let task = null;
        setState('loading');
        (async () => {
          try {
            const page = await document.getPage(pageNumber);
            if (cancelled) return;
            const pageRotation = ((page.rotate ?? 0) + rotation) % 360;
            const base = page.getViewport({ scale: 1, rotation: pageRotation });
            if (!(base.width > 0) || !(base.height > 0)) throw new Error('PDF page has no size.');
            const pixelRatio = 2;
            const viewport = page.getViewport({
              scale: (PDF_THUMB_WIDTH / base.width) * pixelRatio,
              rotation: pageRotation,
            });
            const canvas = canvasRef.current;
            if (canvas == null || cancelled) return;
            canvas.width = Math.max(1, Math.ceil(viewport.width));
            canvas.height = Math.max(1, Math.ceil(viewport.height));
            canvas.style.width = PDF_THUMB_WIDTH + 'px';
            canvas.style.height = Math.max(1, Math.round((viewport.height / viewport.width) * PDF_THUMB_WIDTH)) + 'px';
            task = page.render({ canvas, viewport, background: '#ffffff' });
            await task.promise;
            if (!cancelled) setState('ready');
          } catch {
            if (!cancelled) setState('error');
          }
        })();
        return () => {
          cancelled = true;
          try { task?.cancel?.(); } catch { /* noop */ }
        };
      }, [visible, pageNumber, rotation, documentRef]);

      const label = t('pdf.page', { page: pageNumber });
      return h('button', {
        type: 'button',
        ref: itemRef,
        className: 'ce-pdf-thumb',
        'data-current': active ? '' : undefined,
        title: label,
        'aria-label': label,
        onClick: () => onSelect(pageNumber),
      },
        h('canvas', {
          ref: canvasRef,
          className: 'ce-pdf-thumb-canvas',
          style: state === 'ready' ? undefined : { display: 'none' },
          'aria-hidden': true,
        }),
        state === 'ready'
          ? null
          : h('div', { className: 'ce-pdf-thumb-skeleton', 'aria-hidden': true }),
        h('span', { className: 'ce-pdf-thumb-num' }, String(pageNumber)));
    }

    // One lazily rendered page for the continuous/horizontal views.
    function PdfPageView(props) {
      const { documentRef, pageNumber, scale, rotation, referenceSize, t } = props;
      const wrapRef = React.useRef(null);
      const canvasRef = React.useRef(null);
      const pageRef = React.useRef(null);
      const [visible, setVisible] = React.useState(false);
      const [pageSize, setPageSize] = React.useState(null);
      const [ready, setReady] = React.useState(false);

      React.useEffect(() => {
        const node = wrapRef.current;
        if (node == null || typeof IntersectionObserver !== 'function') {
          setVisible(true);
          return undefined;
        }
        const observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setVisible(true);
            observer.disconnect();
          }
        }, { rootMargin: '800px 800px 800px 800px' });
        observer.observe(node);
        return () => observer.disconnect();
      }, []);

      React.useEffect(() => {
        if (!visible) return undefined;
        const document = documentRef.current;
        if (document == null) return undefined;
        let cancelled = false;
        let task = null;
        (async () => {
          try {
            let page = pageRef.current;
            if (page == null) {
              page = await document.getPage(pageNumber);
              if (cancelled) return;
              pageRef.current = page;
              const base = page.getViewport({ scale: 1 });
              if (!(base.width > 0) || !(base.height > 0)) throw new Error('PDF page has no size.');
              setPageSize((previous) => (previous != null
                && previous.width === base.width && previous.height === base.height
                ? previous
                : { width: base.width, height: base.height }));
            }
            const canvas = canvasRef.current;
            if (canvas == null || cancelled) return;
            const pixelRatio = Math.max(1, window.devicePixelRatio || 1);
            const viewport = page.getViewport({
              scale: scale * pixelRatio,
              rotation: ((page.rotate ?? 0) + rotation) % 360,
            });
            canvas.width = Math.max(1, Math.ceil(viewport.width));
            canvas.height = Math.max(1, Math.ceil(viewport.height));
            task = page.render({ canvas, viewport, background: '#ffffff' });
            await task.promise;
            if (!cancelled) setReady(true);
          } catch {
            if (!cancelled) setReady(false);
          }
        })();
        return () => {
          cancelled = true;
          try { task?.cancel?.(); } catch { /* noop */ }
        };
      }, [visible, pageNumber, scale, rotation, documentRef]);

      const base = pageSize ?? referenceSize;
      let width = 300;
      let height = 400;
      if (base != null) {
        const rotated = rotation % 180 !== 0;
        width = (rotated ? base.height : base.width) * scale;
        height = (rotated ? base.width : base.height) * scale;
      }
      width = Math.max(1, Math.round(width));
      height = Math.max(1, Math.round(height));

      return h('div', {
        ref: wrapRef,
        className: 'ce-pdf-page-wrap',
        'data-page': pageNumber,
        style: { width: width + 'px', height: height + 'px' },
      },
        h('canvas', {
          ref: canvasRef,
          className: 'ce-pdf-page-canvas',
          style: ready ? undefined : { display: 'none' },
          'aria-label': t('pdf.page', { page: pageNumber }),
        }),
        ready ? null : h('div', { className: 'ce-pdf-page-skeleton', 'aria-hidden': true }));
    }

    function PdfViewer(props) {
      const { data, name, path, t } = props;
      const [loadState, setLoadState] = React.useState({ status: 'loading', numPages: 0, error: null });
      const [pageNumber, setPageNumber] = React.useState(1);
      const [pageInput, setPageInput] = React.useState('1');
      const [pageInfo, setPageInfo] = React.useState(null);
      const [pageError, setPageError] = React.useState(null);
      const [scale, setScale] = React.useState(1);
      const [fitMode, setFitMode] = React.useState('width');
      const [rotation, setRotation] = React.useState(0);
      const [viewMode, setViewMode] = React.useState(readPdfViewMode);
      const [referenceSize, setReferenceSize] = React.useState(null);
      const [outline, setOutline] = React.useState([]);
      const [sidebarOpen, setSidebarOpen] = React.useState(false);
      const [sidebarTab, setSidebarTab] = React.useState('contents');
      const [isFullscreen, setIsFullscreen] = React.useState(false);
      const docRef = React.useRef(null);
      const viewRef = React.useRef(null);
      const scrollRef = React.useRef(null);
      const canvasRef = React.useRef(null);
      const renderRef = React.useRef(null);
      const scaleRef = React.useRef(scale);
      const pendingAnchorRef = React.useRef(null);
      const dragRef = React.useRef(null);
      const pageElsRef = React.useRef(new Map());
      const pageNumberRef = React.useRef(pageNumber);
      pageNumberRef.current = pageNumber;

      // Load the document once per byte payload. A copy of the bytes is handed
      // to PDF.js because the worker may take ownership of the buffer.
      React.useEffect(() => {
        let cancelled = false;
        let loadingTask = null;
        let document = null;
        setLoadState({ status: 'loading', numPages: 0, error: null });
        setPageInfo(null);
        setPageError(null);
        setPageNumber(1);
        setPageInput('1');
        setFitMode('width');
        setRotation(0);
        setReferenceSize(null);
        pageElsRef.current.clear();
        setOutline([]);
        setSidebarOpen(false);
        setSidebarTab('contents');
        pendingAnchorRef.current = null;
        dragRef.current = null;
        (async () => {
          if (data == null) throw new Error('No PDF data.');
          const pdfjs = await loadPdfjs();
          if (cancelled) return;
          loadingTask = pdfjs.getDocument({
            data: new Uint8Array(data.slice(0)),
            cMapUrl: PDFJS_BASE + 'cmaps/',
            cMapPacked: true,
            standardFontDataUrl: PDFJS_BASE + 'standard_fonts/',
            wasmUrl: PDFJS_BASE + 'wasm/',
            useWorkerFetch: true,
            isEvalSupported: false,
            enableXfa: false,
          });
          document = await loadingTask.promise;
          if (cancelled) return;
          docRef.current = document;
          setLoadState({ status: 'ready', numPages: document.numPages, error: null });
        })().catch((error) => {
          if (cancelled) return;
          setLoadState({ status: 'error', numPages: 0, error: errorText(error) });
        });
        return () => {
          cancelled = true;
          try { renderRef.current?.cancel?.(); } catch { /* noop */ }
          if (docRef.current === document) docRef.current = null;
          // PDF.js 6 exposes teardown on the loading task, not on the document.
          if (loadingTask != null) loadingTask.destroy().catch(() => {});
        };
      }, [data]);

      // Load the requested page and its base geometry for single-page mode.
      React.useEffect(() => {
        if (viewMode !== 'single') {
          setPageInfo(null);
          setPageError(null);
          return undefined;
        }
        if (loadState.status !== 'ready') return undefined;
        const document = docRef.current;
        if (document == null) return undefined;
        let cancelled = false;
        setPageInfo(null);
        setPageError(null);
        document.getPage(pageNumber).then((page) => {
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          if (!(base.width > 0) || !(base.height > 0)) throw new Error('PDF page has no size.');
          setPageInfo({ number: pageNumber, page, width: base.width, height: base.height });
        }).catch((error) => {
          if (!cancelled) setPageError(errorText(error));
        });
        return () => { cancelled = true; };
      }, [loadState.status, pageNumber, viewMode]);

      // Page 1 is the reference size for continuous/horizontal fit and
      // placeholders; other pages may be wider/taller.
      React.useEffect(() => {
        if (loadState.status !== 'ready') return undefined;
        const document = docRef.current;
        if (document == null) return undefined;
        let cancelled = false;
        document.getPage(1).then((page) => {
          if (cancelled) return;
          const base = page.getViewport({ scale: 1 });
          if (base.width > 0 && base.height > 0) setReferenceSize({ width: base.width, height: base.height });
        }).catch(() => {});
        return () => { cancelled = true; };
      }, [loadState.status]);

      // Resolve the PDF's document outline (table of contents) to page numbers.
      React.useEffect(() => {
        if (loadState.status !== 'ready') return undefined;
        const document = docRef.current;
        if (document == null) return undefined;
        let cancelled = false;
        (async () => {
          let raw = [];
          try {
            raw = await document.getOutline();
          } catch { raw = []; }
          if (cancelled) return;
          const entries = [];
          const walk = async (items, depth) => {
            if (!Array.isArray(items)) return;
            for (const item of items) {
              if (cancelled) return;
              if (item == null) continue;
              let page = null;
              try {
                let dest = item.dest;
                if (typeof dest === 'string') dest = await document.getDestination(dest);
                if (Array.isArray(dest) && dest.length > 0 && dest[0] != null) {
                  page = typeof dest[0] === 'number'
                    ? dest[0] + 1
                    : (await document.getPageIndex(dest[0])) + 1;
                }
              } catch { page = null; }
              if (cancelled) return;
              entries.push({
                key: entries.length,
                title: String(item.title ?? '').trim(),
                depth,
                page: Number.isFinite(page) ? page : null,
              });
              if (Array.isArray(item.items) && item.items.length > 0) await walk(item.items, depth + 1);
            }
          };
          await walk(raw, 0);
          if (cancelled) return;
          setOutline(entries);
          setSidebarOpen(true);
          setSidebarTab(entries.length > 0 ? 'contents' : 'thumbnails');
        })().catch(() => {});
        return () => { cancelled = true; };
      }, [loadState.status]);

      const applyScale = React.useCallback((next) => {
        const value = clampPdfScale(next);
        scaleRef.current = value;
        setScale(value);
      }, []);

      const applyFit = React.useCallback(() => {
        const viewport = scrollRef.current;
        const info = viewMode === 'single' ? pageInfo : referenceSize;
        if (viewport == null || info == null) return;
        const width = rotation % 180 !== 0 ? info.height : info.width;
        if (!(width > 0)) return;
        const available = Math.max(1, viewport.clientWidth - PDF_VIEW_PADDING * 2);
        applyScale(available / width);
      }, [pageInfo, referenceSize, viewMode, rotation, applyScale]);

      const applyFitPage = React.useCallback(() => {
        const viewport = scrollRef.current;
        const info = viewMode === 'single' ? pageInfo : referenceSize;
        if (viewport == null || info == null) return;
        const width = rotation % 180 !== 0 ? info.height : info.width;
        const height = rotation % 180 !== 0 ? info.width : info.height;
        if (!(width > 0) || !(height > 0)) return;
        const availableWidth = Math.max(1, viewport.clientWidth - PDF_VIEW_PADDING * 2);
        const availableHeight = Math.max(1, viewport.clientHeight - PDF_VIEW_PADDING * 2);
        applyScale(Math.min(availableWidth / width, availableHeight / height));
      }, [pageInfo, referenceSize, viewMode, rotation, applyScale]);

      // Fit follows the available space until the user zooms manually.
      React.useEffect(() => {
        if (loadState.status !== 'ready' || fitMode === 'manual') return undefined;
        const info = viewMode === 'single' ? pageInfo : referenceSize;
        if (info == null) return undefined;
        const viewport = scrollRef.current;
        if (viewport == null) return undefined;
        const reapply = () => {
          if (fitMode === 'page') applyFitPage();
          else applyFit();
        };
        reapply();
        if (typeof ResizeObserver === 'function') {
          const observer = new ResizeObserver(() => reapply());
          observer.observe(viewport);
          return () => observer.disconnect();
        }
        window.addEventListener('resize', reapply);
        return () => window.removeEventListener('resize', reapply);
      }, [loadState.status, pageInfo, referenceSize, viewMode, fitMode, applyFit, applyFitPage]);

      // Ctrl/Cmd + wheel zooms anchored under the pointer; a plain wheel scrolls.
      // In single-page mode the wheel scrolls the current page and flips to the
      // previous/next page at its top/bottom edge. Vertical continuous mode uses
      // native scroll; horizontal continuous mode maps the wheel to scrollLeft.
      // Wheel zoom applies its scroll correction in the canvas render effect in
      // single mode, and in a layout effect for continuous views.
      React.useEffect(() => {
        if (loadState.status !== 'ready') return undefined;
        if (viewMode === 'single' ? pageInfo == null : referenceSize == null) return undefined;
        const viewport = scrollRef.current;
        if (viewport == null) return undefined;
        const onWheel = (event) => {
          let deltaX = event.deltaX;
          let deltaY = event.deltaY;
          if (event.deltaMode === 1) { deltaX *= 33.33; deltaY *= 33.33; }
          else if (event.deltaMode === 2) { deltaX *= 300; deltaY *= 300; }

          if (!event.ctrlKey && !event.metaKey) {
            if (viewMode === 'single') {
              if (deltaY === 0) return;
              event.preventDefault();
              const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
              if (deltaY > 0 && viewport.scrollTop >= maxScroll - 1) {
                if (pageNumberRef.current < loadState.numPages) goToPage(pageNumberRef.current + 1);
              } else if (deltaY < 0 && viewport.scrollTop <= 0) {
                if (pageNumberRef.current > 1) goToPage(pageNumberRef.current - 1);
              } else {
                viewport.scrollTop = Math.max(0, Math.min(maxScroll, viewport.scrollTop + deltaY));
              }
              return;
            }
            if (viewMode === 'horizontal') {
              if (deltaX === 0 && deltaY === 0) return;
              event.preventDefault();
              viewport.scrollLeft = Math.max(0, viewport.scrollLeft + deltaY + deltaX);
              return;
            }
            // Vertical continuous scroll: let the browser scroll natively.
            return;
          }

          event.preventDefault();
          if (deltaY === 0) return;
          const current = scaleRef.current;
          const next = clampPdfScale(current * Math.exp(-deltaY * 0.002));
          if (next === current) return;
          let anchor = null;
          if (viewMode === 'single') {
            const canvas = canvasRef.current;
            if (canvas == null) return;
            const rect = canvas.getBoundingClientRect();
            const pageWidth = rotation % 180 !== 0 ? pageInfo.height : pageInfo.width;
            const pageHeight = rotation % 180 !== 0 ? pageInfo.width : pageInfo.height;
            const width = rect.width > 0 ? rect.width : pageWidth * current;
            const height = rect.height > 0 ? rect.height : pageHeight * current;
            anchor = {
              pageX: ((event.clientX - rect.left) / width) * pageWidth,
              pageY: ((event.clientY - rect.top) / height) * pageHeight,
              clientX: event.clientX,
              clientY: event.clientY,
            };
          } else {
            let pageEl = null;
            const target = event.target;
            if (target != null && typeof target.closest === 'function') pageEl = target.closest('.ce-pdf-page-wrap');
            if (pageEl == null && typeof window.document.elementFromPoint === 'function') {
              const hit = window.document.elementFromPoint(event.clientX, event.clientY);
              if (hit != null && typeof hit.closest === 'function') pageEl = hit.closest('.ce-pdf-page-wrap');
            }
            if (pageEl != null) {
              const pageNum = Number(pageEl.getAttribute('data-page'));
              const rect = pageEl.getBoundingClientRect();
              if (Number.isFinite(pageNum) && rect.width > 0 && rect.height > 0) {
                anchor = {
                  pageNumber: pageNum,
                  pageX: (event.clientX - rect.left) / current,
                  pageY: (event.clientY - rect.top) / current,
                  clientX: event.clientX,
                  clientY: event.clientY,
                };
              }
            }
          }
          pendingAnchorRef.current = anchor;
          setFitMode('manual');
          applyScale(next);
        };
        viewport.addEventListener('wheel', onWheel, { passive: false });
        return () => viewport.removeEventListener('wheel', onWheel);
      }, [loadState.status, viewMode, pageInfo, referenceSize, rotation, applyScale]);

      // Render the current page into the canvas; cancel superseded renders.
      React.useEffect(() => {
        if (viewMode !== 'single' || pageInfo == null) return undefined;
        const canvas = canvasRef.current;
        if (canvas == null) return undefined;
        const page = pageInfo.page;
        const pixelRatio = Math.max(1, window.devicePixelRatio || 1);
        const viewport = page.getViewport({
          scale: scale * pixelRatio,
          rotation: ((page.rotate ?? 0) + rotation) % 360,
        });
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        canvas.style.width = Math.max(1, Math.round(viewport.width / pixelRatio)) + 'px';
        canvas.style.height = Math.max(1, Math.round(viewport.height / pixelRatio)) + 'px';
        const scrollEl = scrollRef.current;
        const anchor = pendingAnchorRef.current;
        if (scrollEl != null && anchor != null) {
          pendingAnchorRef.current = null;
          const viewportRect = scrollEl.getBoundingClientRect();
          const canvasRect = canvas.getBoundingClientRect();
          scrollEl.scrollLeft += (canvasRect.left - viewportRect.left + anchor.pageX * scale)
            - (anchor.clientX - viewportRect.left);
          scrollEl.scrollTop += (canvasRect.top - viewportRect.top + anchor.pageY * scale)
            - (anchor.clientY - viewportRect.top);
        }
        try { renderRef.current?.cancel?.(); } catch { /* noop */ }
        let task;
        try {
          task = page.render({ canvas, viewport, background: '#ffffff' });
        } catch (error) {
          setPageError(errorText(error));
          return undefined;
        }
        renderRef.current = task;
        task.promise.then(() => {
          if (renderRef.current === task) renderRef.current = null;
        }).catch((error) => {
          if (renderRef.current === task) renderRef.current = null;
          if (error != null && error.name === 'RenderingCancelledException') return;
          setPageError(errorText(error));
        });
        return () => {
          if (renderRef.current === task) renderRef.current = null;
          try { task.cancel(); } catch { /* noop */ }
        };
      }, [viewMode, pageInfo, scale, rotation]);

      const numPages = loadState.numPages;
      const scrollToPage = React.useCallback((target) => {
        if (viewMode === 'single') return;
        const viewport = scrollRef.current;
        if (viewport == null) return;
        const element = pageElsRef.current.get(target);
        if (element == null) return;
        const viewportRect = viewport.getBoundingClientRect();
        const pageRect = element.getBoundingClientRect();
        if (viewMode === 'horizontal') {
          viewport.scrollLeft += pageRect.left - viewportRect.left - PDF_VIEW_PADDING;
        } else {
          viewport.scrollTop += pageRect.top - viewportRect.top - PDF_VIEW_PADDING;
        }
      }, [viewMode]);

      const goToPage = (value) => {
        if (numPages < 1) return;
        const next = Math.min(numPages, Math.max(1, value));
        pageNumberRef.current = next;
        setPageNumber(next);
        setPageInput(String(next));
        scrollToPage(next);
      };
      const commitPageInput = () => {
        const parsed = Number.parseInt(pageInput, 10);
        if (Number.isFinite(parsed)) goToPage(parsed);
        else setPageInput(String(pageNumber));
      };
      const zoomBy = (factor) => {
        setFitMode('manual');
        applyScale(scaleRef.current * factor);
      };
      const fitToWidth = () => {
        setFitMode('width');
        applyFit();
      };
      const fitToPage = () => {
        setFitMode('page');
        applyFitPage();
      };
      const rotateBy = (delta) => setRotation((previous) => (previous + delta + 360) % 360);
      const selectViewMode = (next) => {
        if (!PDF_VIEW_MODES.includes(next) || next === viewMode) return;
        pendingAnchorRef.current = null;
        dragRef.current = null;
        setViewMode(next);
        writePdfViewMode(next);
      };

      // Track the page nearest the viewport center while a continuous view
      // scrolls; this updates the toolbar without moving the scroll position.
      React.useEffect(() => {
        if (viewMode === 'single' || loadState.status !== 'ready') return undefined;
        const viewport = scrollRef.current;
        if (viewport == null) return undefined;
        let frame = 0;
        const update = () => {
          frame = 0;
          const elements = pageElsRef.current;
          if (elements.size === 0) return;
          const viewportRect = viewport.getBoundingClientRect();
          const vertical = viewMode === 'continuous';
          const centerX = viewportRect.left + viewportRect.width / 2;
          const centerY = viewportRect.top + viewportRect.height / 2;
          let best = null;
          // Fast path: the page under the viewport center is the current page.
          if (typeof window.document.elementFromPoint === 'function') {
            const hit = window.document.elementFromPoint(centerX, centerY);
            if (hit != null && typeof hit.closest === 'function') {
              const slot = hit.closest('.ce-pdf-page-slot');
              const wrap = slot == null ? null : slot.querySelector('.ce-pdf-page-wrap');
              const number = wrap == null ? NaN : Number(wrap.getAttribute('data-page'));
              if (Number.isFinite(number)) best = number;
            }
          }
          if (best == null) {
            best = pageNumberRef.current;
            const center = vertical ? centerY : centerX;
            let bestDistance = Infinity;
            for (const [number, element] of elements) {
              const rect = element.getBoundingClientRect();
              const pageCenter = vertical ? rect.top + rect.height / 2 : rect.left + rect.width / 2;
              const distance = Math.abs(pageCenter - center);
              if (distance < bestDistance) { bestDistance = distance; best = number; }
            }
          }
          if (best !== pageNumberRef.current) {
            pageNumberRef.current = best;
            setPageNumber(best);
            setPageInput(String(best));
          }
        };
        const onScroll = () => {
          if (frame === 0) frame = window.requestAnimationFrame(update);
        };
        viewport.addEventListener('scroll', onScroll, { passive: true });
        return () => {
          viewport.removeEventListener('scroll', onScroll);
          if (frame !== 0) window.cancelAnimationFrame(frame);
        };
      }, [viewMode, loadState.status, referenceSize, numPages]);

      // When the layout changes into a continuous view, bring the current page
      // into view once the page list has mounted.
      React.useEffect(() => {
        if (viewMode === 'single') return undefined;
        const frame = window.requestAnimationFrame(() => {
          const viewport = scrollRef.current;
          if (viewport != null) {
            if (viewMode === 'horizontal') viewport.scrollTop = 0;
            else viewport.scrollLeft = 0;
          }
          scrollToPage(pageNumberRef.current);
        });
        return () => window.cancelAnimationFrame(frame);
      }, [viewMode, loadState.status, referenceSize, numPages, scrollToPage]);

      // Single-page navigation starts each page at its top-left.
      React.useEffect(() => {
        if (viewMode !== 'single') return undefined;
        const viewport = scrollRef.current;
        if (viewport == null) return undefined;
        viewport.scrollTop = 0;
        viewport.scrollLeft = 0;
        return undefined;
      }, [viewMode, pageInfo]);

      // Continuous views apply the wheel-zoom scroll correction after the page
      // wrappers have re-rendered at the new scale.
      React.useLayoutEffect(() => {
        if (viewMode === 'single') return;
        const anchor = pendingAnchorRef.current;
        const viewport = scrollRef.current;
        if (anchor == null || viewport == null) return;
        pendingAnchorRef.current = null;
        const element = pageElsRef.current.get(anchor.pageNumber);
        if (element == null) return;
        const viewportRect = viewport.getBoundingClientRect();
        const pageRect = element.getBoundingClientRect();
        viewport.scrollLeft += (pageRect.left - viewportRect.left + anchor.pageX * scale)
          - (anchor.clientX - viewportRect.left);
        viewport.scrollTop += (pageRect.top - viewportRect.top + anchor.pageY * scale)
          - (anchor.clientY - viewportRect.top);
      }, [scale, viewMode, rotation]);

      React.useEffect(() => {
        const onChange = () => {
          const view = viewRef.current;
          setIsFullscreen(view != null && window.document.fullscreenElement === view);
        };
        window.document.addEventListener('fullscreenchange', onChange);
        return () => window.document.removeEventListener('fullscreenchange', onChange);
      }, []);

      const toggleFullscreen = () => {
        const view = viewRef.current;
        if (view == null) return;
        if (window.document.fullscreenElement === view) {
          if (typeof window.document.exitFullscreen === 'function') window.document.exitFullscreen().catch(() => {});
        } else if (typeof view.requestFullscreen === 'function') {
          view.requestFullscreen().catch(() => {});
        }
      };

      // Print the document through a separate window of rendered pages, so the
      // surface stays the browser's print dialog rather than a PDF iframe.
      const printPdf = async () => {
        const pdfDocument = docRef.current;
        if (pdfDocument == null) return;
        let printWindow = null;
        try { printWindow = window.open('', '_blank'); } catch { printWindow = null; }
        if (printWindow == null) return;
        const printDocument = printWindow.document;
        printDocument.open();
        printDocument.write('<!doctype html><html><head><meta charset="utf-8"><style>'
          + '@page{margin:12mm}'
          + 'html,body{margin:0;padding:0;background:#fff;}'
          + 'canvas{display:block;width:100%;height:auto;margin:0 auto 10mm;}'
          + 'canvas:last-child{margin-bottom:0;}'
          + '@media print{canvas{break-after:page;page-break-after:always;}'
          + 'canvas:last-child{break-after:auto;page-break-after:auto;}}'
          + '</style></head><body></body></html>');
        printDocument.close();
        printDocument.title = name;
        try {
          for (let index = 1; index <= pdfDocument.numPages; index++) {
            const page = await pdfDocument.getPage(index);
            const viewport = page.getViewport({
              scale: 2,
              rotation: ((page.rotate ?? 0) + rotation) % 360,
            });
            const canvas = printDocument.createElement('canvas');
            canvas.width = Math.max(1, Math.ceil(viewport.width));
            canvas.height = Math.max(1, Math.ceil(viewport.height));
            printDocument.body.appendChild(canvas);
            await page.render({ canvas, viewport, background: '#ffffff' }).promise;
          }
          printWindow.focus();
          printWindow.print();
        } catch { /* keep the main viewer usable when printing fails */ }
      };

      const onKeyDown = (event) => {
        const target = event.target;
        if (target != null && target !== viewRef.current
          && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
        if (event.altKey || event.metaKey) return;
        if (event.key === 'ArrowLeft') { event.preventDefault(); goToPage(pageNumber - 1); }
        else if (event.key === 'ArrowRight') { event.preventDefault(); goToPage(pageNumber + 1); }
        else if (event.key === 'Home') { event.preventDefault(); goToPage(1); }
        else if (event.key === 'End') { event.preventDefault(); goToPage(numPages); }
        else if (event.key === '+' || event.key === '=') { event.preventDefault(); zoomBy(PDF_ZOOM_STEP); }
        else if (event.key === '-') { event.preventDefault(); zoomBy(1 / PDF_ZOOM_STEP); }
        else if (event.key === '0') { event.preventDefault(); fitToWidth(); }
        else if (event.key === 'f' || event.key === 'F') { event.preventDefault(); toggleFullscreen(); }
      };

      // Drag to pan when the page is larger than the viewport.
      const onPointerDown = (event) => {
        if (event.button !== 0) return;
        const viewport = scrollRef.current;
        if (viewport == null) return;
        dragRef.current = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
        try { viewport.focus({ preventScroll: true }); } catch { /* noop */ }
        if (typeof viewport.setPointerCapture === 'function') viewport.setPointerCapture(event.pointerId);
      };
      const onPointerMove = (event) => {
        const drag = dragRef.current;
        const viewport = scrollRef.current;
        if (drag == null || viewport == null) return;
        viewport.scrollLeft = drag.left - (event.clientX - drag.x);
        viewport.scrollTop = drag.top - (event.clientY - drag.y);
      };
      const endDrag = () => { dragRef.current = null; };

      let body;
      if (loadState.status === 'loading') {
        body = h('div', { className: 'ce-status' }, t('pdf.loading'));
      } else if (loadState.status === 'error') {
        body = h('div', { className: 'ce-status ce-status-error' },
          t('pdf.error') + (loadState.error ? ': ' + loadState.error : ''));
      } else if (pageError != null) {
        body = h('div', { className: 'ce-status ce-status-error' }, t('pdf.error') + ': ' + pageError);
      } else if (viewMode === 'single' ? pageInfo == null : referenceSize == null) {
        body = h('div', { className: 'ce-status' }, t('pdf.loading'));
      } else {
        const contents = outline.length === 0
          ? h('div', { className: 'ce-pdf-outline-empty' }, t('pdf.noContents'))
          : outline.map((entry) => h('button', {
              type: 'button',
              key: entry.key,
              className: 'ce-pdf-outline-item',
              'data-current': entry.page === pageNumber ? '' : undefined,
              style: { paddingLeft: (6 + entry.depth * 12) + 'px' },
              title: entry.title || undefined,
              disabled: entry.page == null,
              onClick: () => { if (entry.page != null) goToPage(entry.page); },
            },
            h('span', { className: 'ce-pdf-outline-label' }, entry.title || '—'),
            entry.page == null ? null : h('span', { className: 'ce-pdf-outline-page' }, String(entry.page))));
        const thumbnails = Array.from({ length: numPages }, (_, index) => h(PdfThumbnail, {
          key: 'thumb-' + (index + 1),
          documentRef: docRef,
          pageNumber: index + 1,
          active: pageNumber === index + 1,
          rotation,
          onSelect: goToPage,
          t,
        }));
        const sidebar = sidebarOpen
          ? h('div', { className: 'ce-pdf-sidebar' },
              h('div', { className: 'ce-pdf-tabs', role: 'tablist' },
                h('button', {
                  type: 'button', role: 'tab', className: 'ce-pdf-tab',
                  'aria-selected': sidebarTab === 'contents',
                  onClick: () => setSidebarTab('contents'),
                }, t('pdf.contents')),
                h('button', {
                  type: 'button', role: 'tab', className: 'ce-pdf-tab',
                  'aria-selected': sidebarTab === 'thumbnails',
                  onClick: () => setSidebarTab('thumbnails'),
                }, t('pdf.thumbnails'))),
              sidebarTab === 'contents'
                ? contents
                : h('div', { className: 'ce-pdf-thumbs' }, thumbnails))
          : null;
        const pageList = viewMode === 'single'
          ? null
          : h('div', {
              className: 'ce-pdf-pages',
              'data-orientation': viewMode === 'horizontal' ? 'horizontal' : 'vertical',
            },
              Array.from({ length: numPages }, (_, index) => {
                const number = index + 1;
                return h('div', {
                  key: number,
                  className: 'ce-pdf-page-slot',
                  ref: (element) => {
                    if (element != null) pageElsRef.current.set(number, element);
                    else pageElsRef.current.delete(number);
                  },
                }, h(PdfPageView, {
                  documentRef: docRef,
                  pageNumber: number,
                  scale,
                  rotation,
                  referenceSize,
                  t,
                }));
              }));
        const modeSwitch = h('div', {
          className: 'ce-pdf-mode-switch',
          role: 'group',
          'aria-label': t('pdf.viewMode'),
        },
          h('button', {
            type: 'button', className: 'ce-zoom-btn',
            'aria-pressed': viewMode === 'single',
            title: t('pdf.viewSingle'), 'aria-label': t('pdf.viewSingle'),
            onClick: () => selectViewMode('single'),
          }, '▢'),
          h('button', {
            type: 'button', className: 'ce-zoom-btn',
            'aria-pressed': viewMode === 'continuous',
            title: t('pdf.viewContinuous'), 'aria-label': t('pdf.viewContinuous'),
            onClick: () => selectViewMode('continuous'),
          }, '↕'),
          h('button', {
            type: 'button', className: 'ce-zoom-btn',
            'aria-pressed': viewMode === 'horizontal',
            title: t('pdf.viewHorizontal'), 'aria-label': t('pdf.viewHorizontal'),
            onClick: () => selectViewMode('horizontal'),
          }, '↔'));
        body = h('div', { className: 'ce-pdf-body' },
          sidebar,
          h('div', {
            className: 'ce-pdf-scroll', ref: scrollRef, tabIndex: 0,
            'aria-label': name,
            onPointerDown,
            onPointerMove,
            onPointerUp: endDrag,
            onPointerLeave: endDrag,
            onPointerCancel: endDrag,
          },
            viewMode === 'single'
              ? h('canvas', { className: 'ce-pdf-canvas', ref: canvasRef, 'aria-label': name })
              : pageList),
          modeSwitch);
      }

      const downloadHref = typeof path === 'string' && path !== ''
        ? '/api/library/file?path=' + encodeURIComponent(path)
        : null;
      return h('div', { className: 'ce-pdf-view', ref: viewRef, onKeyDown },
        loadState.status === 'ready'
          ? h('div', { className: 'ce-pdf-toolbar' },
              h('button', {
                type: 'button', className: 'ce-zoom-btn',
                title: t('pdf.contents'), 'aria-label': t('pdf.contents'),
                'aria-pressed': sidebarOpen,
                onClick: () => setSidebarOpen((previous) => !previous),
              }, '≡'),
              h('button', {
                type: 'button', className: 'ce-zoom-btn',
                disabled: pageNumber <= 1,
                title: t('pdf.prevPage'), 'aria-label': t('pdf.prevPage'),
                onClick: () => goToPage(pageNumber - 1),
              }, '‹'),
              h('input', {
                type: 'number', className: 'ce-input ce-pdf-page',
                min: 1, max: numPages, step: 1, value: pageInput,
                'aria-label': t('pdf.pageNumber'),
                onChange: (event) => {
                  const value = event.target.value;
                  setPageInput(value);
                  if (viewMode === 'single') {
                    const parsed = Number.parseInt(value, 10);
                    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= numPages) setPageNumber(parsed);
                  }
                },
                onBlur: () => {
                  if (viewMode === 'single') setPageInput(String(pageNumber));
                  else commitPageInput();
                },
                onKeyDown: (event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    commitPageInput();
                  }
                },
              }),
              h('span', { className: 'ce-pdf-total' }, '/ ' + numPages),
              h('button', {
                type: 'button', className: 'ce-zoom-btn',
                disabled: pageNumber >= numPages,
                title: t('pdf.nextPage'), 'aria-label': t('pdf.nextPage'),
                onClick: () => goToPage(pageNumber + 1),
              }, '›'),
              h('span', { className: 'ce-pdf-spacer' }),
              h('button', {
                type: 'button', className: 'ce-zoom-btn',
                title: t('zoom.zoomOut'), 'aria-label': t('zoom.zoomOut'),
                disabled: scale <= PDF_MIN_SCALE,
                onClick: () => zoomBy(1 / PDF_ZOOM_STEP),
              }, '−'),
              h('button', {
                type: 'button', className: 'ce-zoom-pct',
                title: t('pdf.fitWidth'), 'aria-label': t('pdf.fitWidth'),
                onClick: fitToWidth,
              }, Math.round(scale * 100) + '%'),
              h('button', {
                type: 'button', className: 'ce-zoom-btn',
                title: t('zoom.zoomIn'), 'aria-label': t('zoom.zoomIn'),
                disabled: scale >= PDF_MAX_SCALE,
                onClick: () => zoomBy(PDF_ZOOM_STEP),
              }, '+'),
              h('button', {
                type: 'button', className: 'ce-zoom-btn',
                title: t('pdf.fitPage'), 'aria-label': t('pdf.fitPage'),
                onClick: fitToPage,
              }, '⤢'),
              h('button', {
                type: 'button', className: 'ce-zoom-btn',
                title: t('pdf.rotateLeft'), 'aria-label': t('pdf.rotateLeft'),
                onClick: () => rotateBy(-90),
              }, '↺'),
              h('button', {
                type: 'button', className: 'ce-zoom-btn',
                title: t('pdf.rotateRight'), 'aria-label': t('pdf.rotateRight'),
                onClick: () => rotateBy(90),
              }, '↻'),
              downloadHref == null
                ? null
                : h('a', {
                    className: 'ce-zoom-btn',
                    href: downloadHref,
                    download: name,
                    title: t('pdf.download'), 'aria-label': t('pdf.download'),
                    style: { textDecoration: 'none' },
                  }, '⤓'),
              h('button', {
                type: 'button', className: 'ce-zoom-btn',
                title: t('pdf.print'), 'aria-label': t('pdf.print'),
                onClick: () => { void printPdf(); },
              }, '⎙'),
              h('button', {
                type: 'button', className: 'ce-zoom-btn',
                title: isFullscreen ? t('pdf.exitFullscreen') : t('pdf.fullscreen'),
                'aria-label': isFullscreen ? t('pdf.exitFullscreen') : t('pdf.fullscreen'),
                onClick: toggleFullscreen,
              }, '⛶'))
          : null,
        body);
    }

    // ---- The Library editor panel ----
    function LibraryPage(props) {
      const { t } = props;
      const settings = useLibrarySettings();

      // The standalone Library tab removes the shell's left sidebar column so
      // the Library gets the full window width.
      React.useLayoutEffect(() => {
        if (!wantsLibrarySurface()) return undefined;
        return markLibrarySurfaceChrome();
      }, []);
      const [view, setView] = React.useState('files');
      const [cwd, setCwd] = React.useState(null);
      const [selectedPath, setSelectedPath] = React.useState(null);
      const [directoriesOpen, setDirectoriesOpen] = React.useState(false);
      const [draft, setDraft] = React.useState(null);
      const [savedText, setSavedText] = React.useState(null);
      const [mode, setMode] = React.useState('preview');
      const [typeId, setTypeId] = React.useState('markdown');
      const [saving, setSaving] = React.useState(false);
      const [saveError, setSaveError] = React.useState(null);
      const fileKeyRef = React.useRef(null);

      const directoriesKey = settings.directories.join('\n');

      // Keep the current directory inside a mounted directory and restore the
      // last-used location when it is still mounted.
      React.useEffect(() => {
        if (settings.status !== 'ready') return;
        const directories = settings.directories;
        setCwd((current) => {
          if (current != null && findRoot(directories, current) != null) return current;
          const saved = readLastCwd();
          if (saved != null && findRoot(directories, saved) != null) return saved;
          return directories.length > 0 ? directories[0] : null;
        });
      }, [settings.status, directoriesKey]);

      // A selected file stops being reachable when its mounted directory is removed.
      React.useEffect(() => {
        if (settings.status !== 'ready' || selectedPath == null) return;
        if (findRoot(settings.directories, selectedPath) == null) setSelectedPath(null);
      }, [settings.status, directoriesKey, selectedPath]);

      React.useEffect(() => {
        if (cwd != null) writeLastCwd(cwd);
      }, [cwd]);

      const selectedName = selectedPath == null ? null : basename(selectedPath);
      const detectedType = selectedName == null ? null : detectFileType(selectedName);
      const isBinary = detectedType != null && detectedType.binary === true;
      const binaryKind = isBinary ? detectedType.kind : null;
      const binaryMime = binaryMimeFor(detectedType, selectedName);
      const fileText = useFileContent(selectedPath, isBinary);
      const fileCurrent = selectedPath != null && fileText.absolutePath === selectedPath;
      const fileStatus = selectedPath == null ? 'idle' : fileCurrent ? fileText.status : 'loading';
      // Only image previews need an object URL; PDFs render from the bytes.
      const objectUrl = useObjectUrl(
        binaryKind === 'image' && fileCurrent ? fileText.data : null,
        binaryKind === 'image' ? binaryMime : null);

      React.useEffect(() => {
        fileKeyRef.current = selectedPath != null && fileStatus === 'ready' ? selectedPath : null;
        if (selectedPath != null && fileStatus === 'ready') {
          const type = detectFileType(selectedName);
          setTypeId(type.id);
          if (type.binary === true) {
            // Binary files (PDF, images) are preview-only: no editable draft
            // and the mode is forced back to Preview.
            setDraft(null);
            setSavedText(null);
            setMode('preview');
          } else {
            setDraft(fileText.text);
            setSavedText(fileText.text);
          }
        } else {
          setDraft(null);
          setSavedText(null);
        }
        setSaveError(null);
      }, [fileStatus, fileText.text, fileText.absolutePath, selectedPath]);

      const dirty = draft !== null && draft !== savedText;

      const onSave = () => {
        if (!dirty || saving || selectedPath == null) return;
        const targetPath = selectedPath;
        const content = draft;
        setSaving(true);
        setSaveError(null);
        saveFile(targetPath, content)
          .then(() => { if (fileKeyRef.current === targetPath) setSavedText(content); })
          .catch((error) => { if (fileKeyRef.current === targetPath) setSaveError(errorText(error)); })
          .finally(() => { setSaving(false); });
      };

      const openFile = (path) => {
        setSelectedPath(path);
        setView('files');
      };

      const openBook = (book) => {
        setCwd(parentDir(book.path));
        setSelectedPath(book.path);
        setView('files');
      };

      const saveDirectories = async (next) => {
        const result = await apiJson('/api/library/settings', {
          method: 'PUT',
          body: { directories: next },
        });
        const updated = Array.isArray(result.directories) ? result.directories : [];
        settings.replaceDirectories(updated);
        return updated;
      };

      const fileType = fileTypeFor(typeId);

      let body;
      if (view === 'books') {
        body = cwd == null
          ? h('div', { className: 'ce-empty' }, t('directories.emptyHint'))
          : h(BooksGallery, { cwd, t, onOpen: openBook });
      } else if (selectedPath == null) {
        body = h('div', { className: 'ce-empty' }, t('view.empty'));
      } else if (fileStatus === 'loading') {
        body = h('div', { className: 'ce-status' }, t('view.loading'));
      } else if (fileStatus === 'error') {
        body = h('div', { className: 'ce-status ce-status-error' },
          t('view.error') + (fileText.error ? ': ' + fileText.error : ''));
      } else if (isBinary) {
        if (binaryKind === 'image') {
          body = objectUrl == null
            ? h('div', { className: 'ce-status' }, t('view.loading'))
            : h(ZoomImage, { key: objectUrl, src: objectUrl, alt: selectedName, t });
        } else {
          body = h(PdfViewer, { data: fileText.data, name: selectedName, path: selectedPath, t });
        }
      } else if (mode === 'edit') {
        body = h('textarea', {
          className: 'ce-editor', value: draft ?? '', spellCheck: false,
          onChange: (event) => { setDraft(event.target.value); },
        });
      } else {
        let previewNodes;
        try {
          previewNodes = fileType.render(draft ?? '');
        } catch (_error) {
          previewNodes = h('div', { className: 'ce-status ce-status-error' }, t('view.error'));
        }
        body = h('div', { className: 'ce-preview' },
          h('article', { className: 'ce-doc' }, previewNodes));
      }

      const docBar = view === 'files' && selectedPath != null
        ? h('div', { className: 'ce-docbar' },
            h('div', { className: 'ce-doc-identity' },
              h('div', { className: 'ce-doc-title', title: selectedName }, selectedName),
              h('span', { className: 'ce-type-label', title: fileType.label }, fileType.label)),
            isBinary ? null : h('div', { className: 'ce-controls' },
              h('div', { className: 'ce-mode-toggle', role: 'tablist' },
                h('button', {
                  type: 'button', role: 'tab', 'aria-selected': mode === 'edit',
                  className: 'ce-mode-btn' + (mode === 'edit' ? ' ce-mode-active' : ''),
                  onClick: () => { setMode('edit'); },
                }, t('mode.edit')),
                h('button', {
                  type: 'button', role: 'tab', 'aria-selected': mode === 'preview',
                  className: 'ce-mode-btn' + (mode === 'preview' ? ' ce-mode-active' : ''),
                  onClick: () => { setMode('preview'); },
                }, t('mode.preview'))),
              h('button', {
                type: 'button', className: 'ce-save',
                disabled: !dirty || saving,
                onClick: onSave,
              }, saving ? t('save.saving') : t('save.label'))))
        : null;

      const header = h('div', { className: 'ce-header' },
        h('div', { className: 'ce-title' }, t('view.title')),
        h('div', { className: 'ce-header-actions' },
          h('button', {
            type: 'button', className: 'ce-btn', onClick: () => setDirectoriesOpen(true),
          }, t('directories.label'))));

      let content;
      if (settings.status === 'loading') {
        content = h('div', { className: 'ce-status' }, t('view.loading'));
      } else if (settings.status === 'error') {
        content = h('div', null,
          h('div', { className: 'ce-status ce-status-error' },
            t('directories.loadFailed') + (settings.error ? ': ' + settings.error : '')),
          h('div', { className: 'ce-empty-actions' },
            h('button', { type: 'button', className: 'ce-btn', onClick: settings.reload },
              t('directories.retry'))));
      } else if (settings.directories.length === 0) {
        content = h('div', { className: 'ce-empty' },
          h('div', null, t('directories.empty')),
          h('div', null, t('directories.emptyHint')),
          h('div', { className: 'ce-empty-actions' },
            h('button', {
              type: 'button', className: 'ce-btn ce-btn-primary',
              onClick: () => setDirectoriesOpen(true),
            }, t('directories.add'))));
      } else {
        content = h('div', { className: 'ce-main' },
          h('div', { className: 'ce-content' },
            docBar,
            view === 'files' && saveError != null
              ? h('div', { className: 'ce-save-error' }, saveError)
              : null,
            body),
          h(DirectoryBrowser, {
            directories: settings.directories,
            cwd,
            onNavigate: setCwd,
            selectedPath,
            onSelectFile: openFile,
            view,
            onViewChange: setView,
            t,
          }));
      }

      return h('div', { className: 'ce-view', 'data-dsh-library': '' },
        h('style', null, CSS),
        header,
        content,
        directoriesOpen
          ? h(SettingsModal, {
              directories: settings.directories,
              onSave: saveDirectories,
              onBrowse: pickHostDirectory,
              onClose: () => setDirectoriesOpen(false),
              t,
              renderFactorySlot: props.renderFactorySlot,
              initialDirectory: cwd ?? settings.directories[0] ?? null,
            })
          : null);
    }

    // Error boundary: a render/effect error must not blank the whole view.
    class LibraryBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      render() {
        if (this.state.error != null) {
          const message = this.state.error && this.state.error.message
            ? this.state.error.message
            : String(this.state.error);
          return h('div', { className: 'ce-view', 'data-dsh-library': '' },
            h('style', null, CSS),
            h('div', { className: 'ce-status ce-status-error' }, 'dsh-library error: ' + message));
        }
        return h(LibraryPage, this.props);
      }
    }

    return {
      inject: ['slots', 'locale', 'uiWorkspace', 'layout'],
      apply(ctx) {
        uiWorkspace = ctx.uiWorkspace;
        const t = ctx.locale.bind(NS);

        ctx.effect(() => ctx.locale.register(NS, {
          en: {
            'view.label': 'Library',
            'view.title': 'Library',
            'view.empty': "Select a file from the list on the right.",
            'view.loading': 'Loading…',
            'view.error': 'Could not read this file.',
            'view.dirError': 'Could not list this folder.',
            'view.emptyDir': 'No files here.',
            'view.truncated': 'Some entries are hidden.',
            'tree.collapse': 'Hide file tree',
            'tree.expand': 'Show file tree',
            'zoom.hint': 'Drag to pan · Scroll to zoom',
            'zoom.zoomIn': 'Zoom in',
            'zoom.zoomOut': 'Zoom out',
            'zoom.fit': 'Fit to view',
            'pdf.loading': 'Loading PDF…',
            'pdf.error': 'Could not display this PDF.',
            'pdf.prevPage': 'Previous page',
            'pdf.nextPage': 'Next page',
            'pdf.pageNumber': 'Page number',
            'pdf.fitWidth': 'Fit to width',
            'pdf.contents': 'Contents',
            'pdf.thumbnails': 'Thumbnails',
            'pdf.noContents': 'This PDF has no table of contents.',
            'pdf.page': 'Page {page}',
            'pdf.fitPage': 'Fit to page',
            'pdf.rotateLeft': 'Rotate left',
            'pdf.rotateRight': 'Rotate right',
            'pdf.download': 'Download',
            'pdf.print': 'Print',
            'pdf.fullscreen': 'Fullscreen',
            'pdf.exitFullscreen': 'Exit fullscreen',
            'pdf.viewMode': 'Viewing mode',
            'pdf.viewSingle': 'Single page',
            'pdf.viewContinuous': 'Continuous scroll',
            'pdf.viewHorizontal': 'Horizontal scroll',
            'mode.edit': 'Edit',
            'mode.preview': 'Preview',
            'mode.editDisabled': 'This file is preview-only.',
            'type.label': 'File type',
            'save.label': 'Save',
            'save.saving': 'Saving…',
            'views.files': "Files",
            'views.books': "Books",
            'directories.label': "Directories",
            'directories.title': "Library directories",
            'directories.hint': "Files and PDF books in these directories are available here. Only listed directories can be opened.",
            'directories.empty': "No directories yet.",
            'directories.emptyHint': "Add a directory to start browsing its files and PDF books.",
            'directories.add': "Add directory",
            'directories.browse': "Browse…",
            'directories.placeholder': "/absolute/path/to/directory",
            'directories.remove': "Remove",
            'directories.close': "Close",
            'directories.done': "Done",
            'directories.alreadyAdded': "That directory is already in the library.",
            'directories.pickFailed': "Could not open the directory picker.",
            'directories.loadFailed': "Could not load the library directories.",
            'directories.retry': "Retry",
            'tree.locations': "Library directories",
            'tree.up': "Up",
            'tree.refresh': "Refresh",
            'books.title': "Books",
            'books.search': "Search books…",
            'books.recursive': "Include subfolders",
            'books.count': "Books: {count}",
            'books.matchCount': "Matches: {count} of {total}",
            'books.empty': "No PDF books in this folder.",
            'books.noMatch': "No books match your search.",
            'books.truncated': "Showing the first {count} books.",
            'books.open': "Open book",
            'books.scanError': "Could not scan this folder for PDFs.",
          },
          es: {
            'view.label': 'Library',
            'view.title': 'Library',
            'view.empty': "Selecciona un archivo de la lista de la derecha.",
            'view.loading': 'Cargando…',
            'view.error': 'No se pudo leer este archivo.',
            'view.dirError': 'No se pudo listar esta carpeta.',
            'view.emptyDir': 'No hay archivos aquí.',
            'view.truncated': 'Algunas entradas están ocultas.',
            'tree.collapse': 'Ocultar árbol de archivos',
            'tree.expand': 'Mostrar árbol de archivos',
            'zoom.hint': 'Arrastra para moverte · Rueda para acercar',
            'zoom.zoomIn': 'Acercar',
            'zoom.zoomOut': 'Alejar',
            'zoom.fit': 'Ajustar a la vista',
            'pdf.loading': 'Cargando PDF…',
            'pdf.error': 'No se pudo mostrar este PDF.',
            'pdf.prevPage': 'Página anterior',
            'pdf.nextPage': 'Página siguiente',
            'pdf.pageNumber': 'Número de página',
            'pdf.fitWidth': 'Ajustar al ancho',
            'pdf.contents': 'Contenido',
            'pdf.thumbnails': 'Miniaturas',
            'pdf.noContents': 'Este PDF no tiene tabla de contenido.',
            'pdf.page': 'Página {page}',
            'pdf.fitPage': 'Ajustar a la página',
            'pdf.rotateLeft': 'Girar a la izquierda',
            'pdf.rotateRight': 'Girar a la derecha',
            'pdf.download': 'Descargar',
            'pdf.print': 'Imprimir',
            'pdf.fullscreen': 'Pantalla completa',
            'pdf.exitFullscreen': 'Salir de pantalla completa',
            'pdf.viewMode': 'Modo de visualización',
            'pdf.viewSingle': 'Página única',
            'pdf.viewContinuous': 'Desplazamiento continuo',
            'pdf.viewHorizontal': 'Desplazamiento horizontal',
            'mode.edit': 'Editar',
            'mode.preview': 'Vista previa',
            'mode.editDisabled': 'Este archivo es de solo vista previa.',
            'type.label': 'Tipo de archivo',
            'save.label': 'Guardar',
            'save.saving': 'Guardando…',
            'views.files': "Archivos",
            'views.books': "Libros",
            'directories.label': "Directorios",
            'directories.title': "Directorios de la biblioteca",
            'directories.hint': "Los archivos y libros PDF de estos directorios están disponibles aquí. Solo se pueden abrir los directorios de la lista.",
            'directories.empty': "Aún no hay directorios.",
            'directories.emptyHint': "Añade un directorio para explorar sus archivos y libros PDF.",
            'directories.add': "Añadir directorio",
            'directories.browse': "Examinar…",
            'directories.placeholder': "/ruta/absoluta/al/directorio",
            'directories.remove': "Quitar",
            'directories.close': "Cerrar",
            'directories.done': "Listo",
            'directories.alreadyAdded': "Ese directorio ya está en la biblioteca.",
            'directories.pickFailed': "No se pudo abrir el selector de directorios.",
            'directories.loadFailed': "No se pudieron cargar los directorios de la biblioteca.",
            'directories.retry': "Reintentar",
            'tree.locations': "Directorios de la biblioteca",
            'tree.up': "Subir",
            'tree.refresh': "Actualizar",
            'books.title': "Libros",
            'books.search': "Buscar libros…",
            'books.recursive': "Incluir subcarpetas",
            'books.count': "Libros: {count}",
            'books.matchCount': "Coincidencias: {count} de {total}",
            'books.empty': "No hay libros PDF en esta carpeta.",
            'books.noMatch': "Ningún libro coincide con la búsqueda.",
            'books.truncated': "Se muestran los primeros {count} libros.",
            'books.open': "Abrir libro",
            'books.scanError': "No se pudo explorar esta carpeta en busca de PDF.",
          },
          zh: {
            'view.label': 'Library',
            'view.title': 'Library',
            'view.empty': "从右侧列表中选择一个文件。",
            'view.loading': '加载中…',
            'view.error': '无法读取此文件。',
            'view.dirError': '无法列出此文件夹。',
            'view.emptyDir': '此处没有文件。',
            'view.truncated': '部分条目已隐藏。',
            'tree.collapse': '隐藏文件树',
            'tree.expand': '显示文件树',
            'zoom.hint': '拖拽平移 · 滚轮缩放',
            'zoom.zoomIn': '放大',
            'zoom.zoomOut': '缩小',
            'zoom.fit': '适应视图',
            'pdf.loading': '正在加载 PDF…',
            'pdf.error': '无法显示此 PDF。',
            'pdf.prevPage': '上一页',
            'pdf.nextPage': '下一页',
            'pdf.pageNumber': '页码',
            'pdf.fitWidth': '适应宽度',
            'pdf.contents': '目录',
            'pdf.thumbnails': '缩略图',
            'pdf.noContents': '此 PDF 没有目录。',
            'pdf.page': '第 {page} 页',
            'pdf.fitPage': '适应页面',
            'pdf.rotateLeft': '向左旋转',
            'pdf.rotateRight': '向右旋转',
            'pdf.download': '下载',
            'pdf.print': '打印',
            'pdf.fullscreen': '全屏',
            'pdf.exitFullscreen': '退出全屏',
            'pdf.viewMode': '显示模式',
            'pdf.viewSingle': '单页',
            'pdf.viewContinuous': '连续滚动',
            'pdf.viewHorizontal': '水平滚动',
            'mode.edit': '编辑',
            'mode.preview': '预览',
            'mode.editDisabled': '此文件仅支持预览。',
            'type.label': '文件类型',
            'save.label': '保存',
            'save.saving': '保存中…',
            'views.files': "文件",
            'views.books': "书籍",
            'directories.label': "目录",
            'directories.title': "资料库目录",
            'directories.hint': "这些目录中的文件和 PDF 书籍可在此访问。仅可打开列表中的目录。",
            'directories.empty': "尚未添加目录。",
            'directories.emptyHint': "添加目录以浏览其中的文件和 PDF 书籍。",
            'directories.add': "添加目录",
            'directories.browse': "浏览…",
            'directories.placeholder': "/绝对/路径/到/目录",
            'directories.remove': "移除",
            'directories.close': "关闭",
            'directories.done': "完成",
            'directories.alreadyAdded': "该目录已在资料库中。",
            'directories.pickFailed': "无法打开目录选择器。",
            'directories.loadFailed': "无法加载资料库目录。",
            'directories.retry': "重试",
            'tree.locations': "资料库目录",
            'tree.up': "上一级",
            'tree.refresh': "刷新",
            'books.title': "书籍",
            'books.search': "搜索书籍…",
            'books.recursive': "包含子文件夹",
            'books.count': "书籍：{count}",
            'books.matchCount': "匹配：{count} / {total}",
            'books.empty': "此文件夹中没有 PDF 书籍。",
            'books.noMatch': "没有与搜索匹配的书籍。",
            'books.truncated': "仅显示前 {count} 本书。",
            'books.open': "打开书籍",
            'books.scanError': "无法在此文件夹中扫描 PDF。",
          },
          ja: {
            'view.label': 'Library',
            'view.title': 'Library',
            'view.empty': "右側の一覧からファイルを選択してください。",
            'view.loading': '読み込み中…',
            'view.error': 'このファイルを読み込めませんでした。',
            'view.dirError': 'このフォルダーを一覧表示できませんでした。',
            'view.emptyDir': 'ここにファイルはありません。',
            'view.truncated': '一部のエントリは非表示です。',
            'tree.collapse': 'ファイルツリーを隠す',
            'tree.expand': 'ファイルツリーを表示',
            'zoom.hint': 'ドラッグで移動・スクロールでズーム',
            'zoom.zoomIn': '拡大',
            'zoom.zoomOut': '縮小',
            'zoom.fit': '表示に合わせる',
            'pdf.loading': 'PDF を読み込み中…',
            'pdf.error': 'この PDF を表示できませんでした。',
            'pdf.prevPage': '前のページ',
            'pdf.nextPage': '次のページ',
            'pdf.pageNumber': 'ページ番号',
            'pdf.fitWidth': '幅に合わせる',
            'pdf.contents': '目次',
            'pdf.thumbnails': 'サムネイル',
            'pdf.noContents': 'この PDF には目次がありません。',
            'pdf.page': '{page} ページ',
            'pdf.fitPage': 'ページに合わせる',
            'pdf.rotateLeft': '左に回転',
            'pdf.rotateRight': '右に回転',
            'pdf.download': 'ダウンロード',
            'pdf.print': '印刷',
            'pdf.fullscreen': '全画面表示',
            'pdf.exitFullscreen': '全画面表示を終了',
            'pdf.viewMode': '表示モード',
            'pdf.viewSingle': '単一ページ',
            'pdf.viewContinuous': '連続スクロール',
            'pdf.viewHorizontal': '横スクロール',
            'mode.edit': '編集',
            'mode.preview': 'プレビュー',
            'mode.editDisabled': 'このファイルはプレビューのみです。',
            'type.label': 'ファイルの種類',
            'save.label': '保存',
            'save.saving': '保存中…',
            'views.files': "ファイル",
            'views.books': "書籍",
            'directories.label': "ディレクトリ",
            'directories.title': "ライブラリのディレクトリ",
            'directories.hint': "これらのディレクトリ内のファイルと PDF 書籍をここで利用できます。一覧にあるディレクトリのみ開けます。",
            'directories.empty': "ディレクトリはまだありません。",
            'directories.emptyHint': "ディレクトリを追加して、ファイルや PDF 書籍を閲覧しましょう。",
            'directories.add': "ディレクトリを追加",
            'directories.browse': "参照…",
            'directories.placeholder': "/ディレクトリへの絶対パス",
            'directories.remove': "削除",
            'directories.close': "閉じる",
            'directories.done': "完了",
            'directories.alreadyAdded': "そのディレクトリはすでにライブラリにあります。",
            'directories.pickFailed': "ディレクトリ選択を開けませんでした。",
            'directories.loadFailed': "ライブラリのディレクトリを読み込めませんでした。",
            'directories.retry': "再試行",
            'tree.locations': "ライブラリのディレクトリ",
            'tree.up': "上へ",
            'tree.refresh': "更新",
            'books.title': "書籍",
            'books.search': "書籍を検索…",
            'books.recursive': "サブフォルダーを含める",
            'books.count': "書籍：{count}",
            'books.matchCount': "一致：{count} / {total}",
            'books.empty': "このフォルダーに PDF 書籍はありません。",
            'books.noMatch': "検索に一致する書籍はありません。",
            'books.truncated': "最初の {count} 冊のみ表示しています。",
            'books.open': "書籍を開く",
            'books.scanError': "このフォルダーの PDF をスキャンできませんでした。",
          },
          fr: {
            'view.label': 'Library',
            'view.title': 'Library',
            'view.empty': "Sélectionnez un fichier dans la liste à droite.",
            'view.loading': 'Chargement…',
            'view.error': 'Impossible de lire ce fichier.',
            'view.dirError': 'Impossible de lister ce dossier.',
            'view.emptyDir': 'Aucun fichier ici.',
            'view.truncated': 'Certaines entrées sont masquées.',
            'tree.collapse': "Masquer l'arborescence",
            'tree.expand': "Afficher l'arborescence",
            'zoom.hint': 'Glisser pour déplacer · Molette pour zoomer',
            'zoom.zoomIn': 'Zoom avant',
            'zoom.zoomOut': 'Zoom arrière',
            'zoom.fit': 'Ajuster à la vue',
            'pdf.loading': 'Chargement du PDF…',
            'pdf.error': 'Impossible d’afficher ce PDF.',
            'pdf.prevPage': 'Page précédente',
            'pdf.nextPage': 'Page suivante',
            'pdf.pageNumber': 'Numéro de page',
            'pdf.fitWidth': 'Ajuster à la largeur',
            'pdf.contents': 'Sommaire',
            'pdf.thumbnails': 'Miniatures',
            'pdf.noContents': 'Ce PDF n’a pas de table des matières.',
            'pdf.page': 'Page {page}',
            'pdf.fitPage': 'Ajuster à la page',
            'pdf.rotateLeft': 'Pivoter à gauche',
            'pdf.rotateRight': 'Pivoter à droite',
            'pdf.download': 'Télécharger',
            'pdf.print': 'Imprimer',
            'pdf.fullscreen': 'Plein écran',
            'pdf.exitFullscreen': 'Quitter le plein écran',
            'pdf.viewMode': 'Mode d’affichage',
            'pdf.viewSingle': 'Page unique',
            'pdf.viewContinuous': 'Défilement continu',
            'pdf.viewHorizontal': 'Défilement horizontal',
            'mode.edit': 'Modifier',
            'mode.preview': 'Aperçu',
            'mode.editDisabled': 'Ce fichier est en lecture seule.',
            'type.label': 'Type de fichier',
            'save.label': 'Enregistrer',
            'save.saving': 'Enregistrement…',
            'views.files': "Fichiers",
            'views.books': "Livres",
            'directories.label': "Dossiers",
            'directories.title': "Dossiers de la bibliothèque",
            'directories.hint': "Les fichiers et les livres PDF de ces dossiers sont disponibles ici. Seuls les dossiers listés peuvent être ouverts.",
            'directories.empty': "Aucun dossier pour l'instant.",
            'directories.emptyHint': "Ajoutez un dossier pour parcourir ses fichiers et ses livres PDF.",
            'directories.add': "Ajouter un dossier",
            'directories.browse': "Parcourir…",
            'directories.placeholder': "/chemin/absolu/vers/le/dossier",
            'directories.remove': "Retirer",
            'directories.close': "Fermer",
            'directories.done': "Terminé",
            'directories.alreadyAdded': "Ce dossier est déjà dans la bibliothèque.",
            'directories.pickFailed': "Impossible d'ouvrir le sélecteur de dossier.",
            'directories.loadFailed': "Impossible de charger les dossiers de la bibliothèque.",
            'directories.retry': "Réessayer",
            'tree.locations': "Dossiers de la bibliothèque",
            'tree.up': "Monter",
            'tree.refresh': "Actualiser",
            'books.title': "Livres",
            'books.search': "Rechercher des livres…",
            'books.recursive': "Inclure les sous-dossiers",
            'books.count': "Livres : {count}",
            'books.matchCount': "Correspondances : {count} sur {total}",
            'books.empty': "Aucun livre PDF dans ce dossier.",
            'books.noMatch': "Aucun livre ne correspond à la recherche.",
            'books.truncated': "Affichage des {count} premiers livres.",
            'books.open': "Ouvrir le livre",
            'books.scanError': "Impossible d'analyser ce dossier pour les PDF.",
          },
          de: {
            'view.label': 'Library',
            'view.title': 'Library',
            'view.empty': "Wählen Sie eine Datei aus der Liste rechts aus.",
            'view.loading': 'Wird geladen…',
            'view.error': 'Diese Datei konnte nicht gelesen werden.',
            'view.dirError': 'Dieser Ordner konnte nicht aufgelistet werden.',
            'view.emptyDir': 'Keine Dateien hier.',
            'view.truncated': 'Einige Einträge sind ausgeblendet.',
            'tree.collapse': 'Dateibaum ausblenden',
            'tree.expand': 'Dateibaum einblenden',
            'zoom.hint': 'Ziehen zum Bewegen · Scrollen zum Zoomen',
            'zoom.zoomIn': 'Vergrößern',
            'zoom.zoomOut': 'Verkleinern',
            'zoom.fit': 'An Ansicht anpassen',
            'pdf.loading': 'PDF wird geladen…',
            'pdf.error': 'Dieses PDF konnte nicht angezeigt werden.',
            'pdf.prevPage': 'Vorherige Seite',
            'pdf.nextPage': 'Nächste Seite',
            'pdf.pageNumber': 'Seitennummer',
            'pdf.fitWidth': 'An Breite anpassen',
            'pdf.contents': 'Inhalt',
            'pdf.thumbnails': 'Miniaturansichten',
            'pdf.noContents': 'Dieses PDF hat kein Inhaltsverzeichnis.',
            'pdf.page': 'Seite {page}',
            'pdf.fitPage': 'An Seite anpassen',
            'pdf.rotateLeft': 'Nach links drehen',
            'pdf.rotateRight': 'Nach rechts drehen',
            'pdf.download': 'Herunterladen',
            'pdf.print': 'Drucken',
            'pdf.fullscreen': 'Vollbild',
            'pdf.exitFullscreen': 'Vollbild beenden',
            'pdf.viewMode': 'Anzeigemodus',
            'pdf.viewSingle': 'Einzelne Seite',
            'pdf.viewContinuous': 'Fortlaufendes Scrollen',
            'pdf.viewHorizontal': 'Horizontales Scrollen',
            'mode.edit': 'Bearbeiten',
            'mode.preview': 'Vorschau',
            'mode.editDisabled': 'Diese Datei ist nur zur Vorschau verfügbar.',
            'type.label': 'Dateityp',
            'save.label': 'Speichern',
            'save.saving': 'Wird gespeichert…',
            'views.files': "Dateien",
            'views.books': "Bücher",
            'directories.label': "Verzeichnisse",
            'directories.title': "Bibliotheksverzeichnisse",
            'directories.hint': "Dateien und PDF-Bücher in diesen Verzeichnissen sind hier verfügbar. Nur aufgelistete Verzeichnisse können geöffnet werden.",
            'directories.empty': "Noch keine Verzeichnisse.",
            'directories.emptyHint': "Fügen Sie ein Verzeichnis hinzu, um seine Dateien und PDF-Bücher zu durchsuchen.",
            'directories.add': "Verzeichnis hinzufügen",
            'directories.browse': "Durchsuchen…",
            'directories.placeholder': "/absoluter/Pfad/zum/Verzeichnis",
            'directories.remove': "Entfernen",
            'directories.close': "Schließen",
            'directories.done': "Fertig",
            'directories.alreadyAdded': "Dieses Verzeichnis ist bereits in der Bibliothek.",
            'directories.pickFailed': "Der Verzeichnisauswahl-Dialog konnte nicht geöffnet werden.",
            'directories.loadFailed': "Die Bibliotheksverzeichnisse konnten nicht geladen werden.",
            'directories.retry': "Erneut versuchen",
            'tree.locations': "Bibliotheksverzeichnisse",
            'tree.up': "Übergeordnet",
            'tree.refresh': "Aktualisieren",
            'books.title': "Bücher",
            'books.search': "Bücher suchen…",
            'books.recursive': "Unterordner einschließen",
            'books.count': "Bücher: {count}",
            'books.matchCount': "Treffer: {count} von {total}",
            'books.empty': "Keine PDF-Bücher in diesem Ordner.",
            'books.noMatch': "Keine Bücher entsprechen der Suche.",
            'books.truncated': "Die ersten {count} Bücher werden angezeigt.",
            'books.open': "Buch öffnen",
            'books.scanError': "Dieser Ordner konnte nicht nach PDFs durchsucht werden.",
          },
          ru: {
            'view.label': 'Library',
            'view.title': 'Library',
            'view.empty': "Выберите файл в списке справа.",
            'view.loading': 'Загрузка…',
            'view.error': 'Не удалось прочитать этот файл.',
            'view.dirError': 'Не удалось показать содержимое этой папки.',
            'view.emptyDir': 'Здесь нет файлов.',
            'view.truncated': 'Некоторые записи скрыты.',
            'tree.collapse': 'Скрыть дерево файлов',
            'tree.expand': 'Показать дерево файлов',
            'zoom.hint': 'Перетащите для перемещения · Колесо для масштаба',
            'zoom.zoomIn': 'Увеличить',
            'zoom.zoomOut': 'Уменьшить',
            'zoom.fit': 'По размеру окна',
            'pdf.loading': 'Загрузка PDF…',
            'pdf.error': 'Не удалось показать этот PDF.',
            'pdf.prevPage': 'Предыдущая страница',
            'pdf.nextPage': 'Следующая страница',
            'pdf.pageNumber': 'Номер страницы',
            'pdf.fitWidth': 'По ширине',
            'pdf.contents': 'Содержание',
            'pdf.thumbnails': 'Миниатюры',
            'pdf.noContents': 'В этом PDF нет оглавления.',
            'pdf.page': 'Страница {page}',
            'pdf.fitPage': 'По размеру страницы',
            'pdf.rotateLeft': 'Повернуть влево',
            'pdf.rotateRight': 'Повернуть вправо',
            'pdf.download': 'Скачать',
            'pdf.print': 'Печать',
            'pdf.fullscreen': 'На весь экран',
            'pdf.exitFullscreen': 'Выйти из полноэкранного режима',
            'pdf.viewMode': 'Режим просмотра',
            'pdf.viewSingle': 'Одна страница',
            'pdf.viewContinuous': 'Непрерывная прокрутка',
            'pdf.viewHorizontal': 'Горизонтальная прокрутка',
            'mode.edit': 'Правка',
            'mode.preview': 'Предпросмотр',
            'mode.editDisabled': 'Этот файл доступен только для просмотра.',
            'type.label': 'Тип файла',
            'save.label': 'Сохранить',
            'save.saving': 'Сохранение…',
            'views.files': "Файлы",
            'views.books': "Книги",
            'directories.label': "Каталоги",
            'directories.title': "Каталоги библиотеки",
            'directories.hint': "Файлы и PDF-книги из этих каталогов доступны здесь. Открывать можно только перечисленные каталоги.",
            'directories.empty': "Каталогов пока нет.",
            'directories.emptyHint': "Добавьте каталог, чтобы просматривать его файлы и PDF-книги.",
            'directories.add': "Добавить каталог",
            'directories.browse': "Обзор…",
            'directories.placeholder': "/абсолютный/путь/к/каталогу",
            'directories.remove': "Удалить",
            'directories.close': "Закрыть",
            'directories.done': "Готово",
            'directories.alreadyAdded': "Этот каталог уже добавлен в библиотеку.",
            'directories.pickFailed': "Не удалось открыть выбор каталога.",
            'directories.loadFailed': "Не удалось загрузить каталоги библиотеки.",
            'directories.retry': "Повторить",
            'tree.locations': "Каталоги библиотеки",
            'tree.up': "Вверх",
            'tree.refresh': "Обновить",
            'books.title': "Книги",
            'books.search': "Поиск книг…",
            'books.recursive': "Включая подпапки",
            'books.count': "Книги: {count}",
            'books.matchCount': "Совпадения: {count} из {total}",
            'books.empty': "В этой папке нет PDF-книг.",
            'books.noMatch': "Нет книг, соответствующих запросу.",
            'books.truncated': "Показаны первые {count} книг.",
            'books.open': "Открыть книгу",
            'books.scanError': "Не удалось просканировать эту папку на наличие PDF.",
          },
          pt: {
            'view.label': 'Library',
            'view.title': 'Library',
            'view.empty': "Selecione um arquivo na lista à direita.",
            'view.loading': 'Carregando…',
            'view.error': 'Não foi possível ler este arquivo.',
            'view.dirError': 'Não foi possível listar esta pasta.',
            'view.emptyDir': 'Nenhum arquivo aqui.',
            'view.truncated': 'Algumas entradas estão ocultas.',
            'tree.collapse': 'Ocultar árvore de arquivos',
            'tree.expand': 'Mostrar árvore de arquivos',
            'zoom.hint': 'Arraste para mover · Role para ampliar',
            'zoom.zoomIn': 'Ampliar',
            'zoom.zoomOut': 'Reduzir',
            'zoom.fit': 'Ajustar à vista',
            'pdf.loading': 'Carregando PDF…',
            'pdf.error': 'Não foi possível exibir este PDF.',
            'pdf.prevPage': 'Página anterior',
            'pdf.nextPage': 'Próxima página',
            'pdf.pageNumber': 'Número da página',
            'pdf.fitWidth': 'Ajustar à largura',
            'pdf.contents': 'Sumário',
            'pdf.thumbnails': 'Miniaturas',
            'pdf.noContents': 'Este PDF não tem sumário.',
            'pdf.page': 'Página {page}',
            'pdf.fitPage': 'Ajustar à página',
            'pdf.rotateLeft': 'Girar à esquerda',
            'pdf.rotateRight': 'Girar à direita',
            'pdf.download': 'Baixar',
            'pdf.print': 'Imprimir',
            'pdf.fullscreen': 'Tela cheia',
            'pdf.exitFullscreen': 'Sair da tela cheia',
            'pdf.viewMode': 'Modo de visualização',
            'pdf.viewSingle': 'Página única',
            'pdf.viewContinuous': 'Rolagem contínua',
            'pdf.viewHorizontal': 'Rolagem horizontal',
            'mode.edit': 'Editar',
            'mode.preview': 'Pré-visualizar',
            'mode.editDisabled': 'Este arquivo é somente visualização.',
            'type.label': 'Tipo de arquivo',
            'save.label': 'Salvar',
            'save.saving': 'Salvando…',
            'views.files': "Arquivos",
            'views.books': "Livros",
            'directories.label': "Diretórios",
            'directories.title': "Diretórios da biblioteca",
            'directories.hint': "Arquivos e livros PDF nestes diretórios ficam disponíveis aqui. Somente os diretórios listados podem ser abertos.",
            'directories.empty': "Ainda não há diretórios.",
            'directories.emptyHint': "Adicione um diretório para navegar por seus arquivos e livros PDF.",
            'directories.add': "Adicionar diretório",
            'directories.browse': "Procurar…",
            'directories.placeholder': "/caminho/absoluto/do/diretório",
            'directories.remove': "Remover",
            'directories.close': "Fechar",
            'directories.done': "Concluir",
            'directories.alreadyAdded': "Esse diretório já está na biblioteca.",
            'directories.pickFailed': "Não foi possível abrir o seletor de diretórios.",
            'directories.loadFailed': "Não foi possível carregar os diretórios da biblioteca.",
            'directories.retry': "Tentar novamente",
            'tree.locations': "Diretórios da biblioteca",
            'tree.up': "Subir",
            'tree.refresh': "Atualizar",
            'books.title': "Livros",
            'books.search': "Pesquisar livros…",
            'books.recursive': "Incluir subpastas",
            'books.count': "Livros: {count}",
            'books.matchCount': "Correspondências: {count} de {total}",
            'books.empty': "Não há livros PDF nesta pasta.",
            'books.noMatch': "Nenhum livro corresponde à pesquisa.",
            'books.truncated': "Mostrando os primeiros {count} livros.",
            'books.open': "Abrir livro",
            'books.scanError': "Não foi possível procurar PDFs nesta pasta.",
          },
        }), 'dsh-library: dictionaries');

        // Selecting Library in the shell opens it in its own browser tab (or
        // desktop window) and leaves the current tab on its previous panel.
        ctx.effect(() => {
          let lastActive = ctx.layout.panelInfo.getSnapshot().activePanelId;
          let redirecting = false;
          const unsubscribe = ctx.layout.panelInfo.subscribe(() => {
            const active = ctx.layout.panelInfo.getSnapshot().activePanelId;
            // panelInfo's store also notifies for sidebar/rightbar geometry.
            if (active === lastActive) return;
            const previousActive = lastActive;
            lastActive = active;
            if (active !== PANEL_ID || wantsLibrarySurface()) return;
            if (redirecting) return;
            let opened = null;
            try { opened = window.open(libraryPageUrl(), '_blank', 'noopener,noreferrer'); }
            catch { opened = null; }
            if (opened == null) return;
            redirecting = true;
            const restore = previousActive ?? null;
            const finish = () => {
              redirecting = false;
              try { ctx.layout.selectPanel(restore); }
              catch {
                try { ctx.layout.selectPanel(null); }
                catch { /* noop */ }
              }
            };
            if (typeof queueMicrotask === 'function') queueMicrotask(finish);
            else setTimeout(finish, 0);
          });
          return unsubscribe;
        }, 'dsh-library: open the Library in its own browser tab');

        // Standalone Library pages hide the shell's left sidebar; the title
        // effect below owns the browser title.
        ctx.effect(() => {
          const sync = () => {
            const active = ctx.layout.panelInfo.getSnapshot().activePanelId === PANEL_ID;
            if (active && wantsLibrarySurface()) document.documentElement.dataset.librarySurface = 'true';
            else delete document.documentElement.dataset.librarySurface;
          };
          sync();
          const unsubscribe = ctx.layout.panelInfo.subscribe(sync);
          return () => {
            unsubscribe();
            delete document.documentElement.dataset.librarySurface;
          };
        }, 'dsh-library: standalone Library surface');

        // The Library owns the browser title while its main panel is selected
        // (its standalone tab, or an inline fallback when a new tab is blocked).
        ctx.effect(() => {
          const desiredTitle = () => (
            ctx.layout.panelInfo.getSnapshot().activePanelId === PANEL_ID
              ? LIBRARY_BROWSER_TITLE
              : null
          );
          let fallback = null;
          let projected = null;
          let observer = null;
          const applyTitle = () => {
            const title = desiredTitle();
            if (title === null) {
              if (projected !== null && document.title === projected && fallback !== null) document.title = fallback;
              projected = null;
              return;
            }
            if (document.title === title) {
              projected = title;
              return;
            }
            if (document.title !== projected) fallback = document.title;
            projected = title;
            document.title = title;
          };
          applyTitle();
          const unsubscribe = ctx.layout.panelInfo.subscribe(applyTitle);
          if (typeof MutationObserver === 'function') {
            observer = new MutationObserver(applyTitle);
            observer.observe(document.head, { childList: true, subtree: true, characterData: true });
          }
          return () => {
            if (observer !== null) observer.disconnect();
            unsubscribe();
            if (projected !== null && document.title === projected && fallback !== null) {
              document.title = fallback;
            }
          };
        }, 'dsh-library: browser title');

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 5, label: () => t('view.label'), locale: NS,
        }, LibraryPanelIcon));

        ctx.slots.inject('main', () => {
          const dispose = ctx.slots.register({
            name: 'main', key: PANEL_ID, locale: NS,
          }, LibraryBoundary);
          if (wantsLibrarySurface()) {
            try { ctx.layout.selectPanel(PANEL_ID); }
            catch (error) { console.error('dsh-library: could not select the Library main panel', error); }
          }
          return dispose;
        });
      },
    };
  },
});
