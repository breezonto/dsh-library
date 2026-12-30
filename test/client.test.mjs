/**
 * dsh-library client — the Library opens in its own browser tab (or desktop
 * window). Exercises the client entry with a minimal DOM/service harness so
 * panel-selection redirect, URL construction, and the browser title run without
 * a browser.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const CLIENT = join(fileURLToPath(new URL('..', import.meta.url)), 'client.js')

/** Load the client entry without a browser and return its plugin exports. */
function loadClient(window, document, MutationObserver) {
  const source = readFileSync(CLIENT, 'utf8')
  let registration = null
  window.__ModuleLoader__ = { load(reg) { registration = reg } }
  const run = new Function('window', 'self', 'document', 'MutationObserver', source)
  run(window, window, document, MutationObserver)
  assert.ok(registration, 'client.js must register with the module loader')

  const reactStub = {
    Component: class extends Object {},
    Fragment: Symbol('Fragment'),
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  }
  const require = (specifier) => {
    if (specifier === 'react') return reactStub
    throw new Error(`unexpected require("${specifier}") at materialization`)
  }
  require.async = async () => { throw new Error('unexpected async chunk load') }
  require.asset = (reference) => reference
  return registration.factory(require)
}

/** Harness for the client parts and DSH services the Library opens with. */
function createHarness({ search = '', href = 'http://localhost/', title = 'DSH Plaza | Workspaces', blockOpen = false } = {}) {
  let documentTitle = title
  const observers = new Set()
  class TestMutationObserver {
    constructor(callback) { this.callback = callback }
    observe() { observers.add(this.callback) }
    disconnect() { observers.delete(this.callback) }
  }
  const document = {
    head: {},
    documentElement: { dataset: {} },
  }
  Object.defineProperty(document, 'title', {
    get() { return documentTitle },
    set(value) { documentTitle = value },
  })
  const opened = []
  const window = {
    location: { search, href },
    open(url, target, features) {
      opened.push({ url, target, features })
      return blockOpen ? null : {}
    },
  }
  window.window = window

  let activePanelId = null
  const panelListeners = new Set()
  const registrations = []
  const effects = []
  const layout = {
    panelInfo: {
      getSnapshot: () => ({ activePanelId }),
      subscribe: (listener) => {
        panelListeners.add(listener)
        return () => { panelListeners.delete(listener) }
      },
    },
    selectPanel: (panelId) => {
      activePanelId = panelId
      for (const listener of [...panelListeners]) listener()
    },
  }
  const ctx = {
    uiWorkspace: {},
    layout,
    effect: (fn, label) => {
      const cleanup = fn()
      if (typeof cleanup === 'function') effects.push({ label, cleanup })
    },
    locale: {
      bind: () => (key) => key,
      register: () => () => {},
    },
    slots: {
      inject: (_name, factory) => factory(),
      register: (options, component) => {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
  const exports = loadClient(window, document, TestMutationObserver)
  exports.apply(ctx)

  return {
    exports,
    registrations,
    effects,
    layout,
    get title() { return document.title },
    get dataset() { return document.documentElement.dataset },
    get activePanelId() { return activePanelId },
    get opened() { return opened },
    setExternalTitle(value) {
      document.title = value
      for (const callback of [...observers]) callback()
    },
    selectPanel(id) { layout.selectPanel(id) },
    notifyLayoutChange() {
      for (const listener of [...panelListeners]) listener()
    },
  }
}

test('the client injects the layout service', () => {
  const harness = createHarness()
  assert.ok(harness.exports.inject.includes('layout'))
})

test('selecting Library opens a new browser tab and restores the previous panel', async () => {
  const harness = createHarness({
    search: '?x=1',
    href: 'http://localhost/?x=1#section',
    title: 'DSH Plaza | Workspaces',
  })
  assert.equal(harness.activePanelId, null)

  harness.selectPanel('library')
  assert.equal(harness.opened.length, 1)
  const { url, target, features } = harness.opened[0]
  const openedUrl = new URL(url)
  assert.equal(openedUrl.searchParams.get('library'), '1')
  assert.equal(openedUrl.searchParams.get('x'), '1')
  assert.equal(openedUrl.searchParams.get('plaza'), null)
  assert.equal(openedUrl.hash, '')
  assert.equal(target, '_blank')
  assert.equal(features, 'noopener,noreferrer')

  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(harness.activePanelId, null, 'the current tab returns to its previous panel')
  assert.equal(harness.title, 'DSH Plaza | Workspaces')
  assert.equal(harness.dataset.librarySurface, undefined)
  assert.equal(harness.registrations.some(entry => entry.options.name === 'main' && entry.options.key === 'library'), true)
})

test('a blocked new tab leaves the Library inline without retrying on layout changes', async () => {
  const harness = createHarness({ title: 'DSH Plaza | Workspaces', blockOpen: true })
  harness.selectPanel('library')
  assert.equal(harness.opened.length, 1)
  assert.equal(harness.activePanelId, 'library')
  assert.equal(harness.title, 'DSH Plaza | Library')
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(harness.activePanelId, 'library', 'the inline Library stays available')

  harness.notifyLayoutChange()
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(harness.opened.length, 1, 'a geometry notification must not retry window.open')
  assert.equal(harness.activePanelId, 'library')
})

test('a ?library=1 tab selects the Library, hides the sidebar, and owns the title', async () => {
  const harness = createHarness({
    search: '?library=1',
    href: 'http://localhost/?library=1',
    title: 'DSH Local Build',
  })
  assert.equal(harness.activePanelId, 'library')
  assert.equal(harness.opened.length, 0, 'a Library tab must not open another Library tab')
  assert.equal(harness.title, 'DSH Plaza | Library')
  assert.equal(harness.dataset.librarySurface, 'true')
  assert.equal(harness.registrations.some(entry => entry.options.name === 'sidebar.panellist' && entry.options.id === 'library'), true)

  harness.setExternalTitle('Release checklist — DSH Plaza')
  assert.equal(harness.title, 'DSH Plaza | Library', 'the shell overwrite is corrected')

  harness.selectPanel(null)
  assert.equal(harness.title, 'Release checklist — DSH Plaza')
  assert.equal(harness.dataset.librarySurface, undefined)
})
