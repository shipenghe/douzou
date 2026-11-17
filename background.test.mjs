import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { webcrypto } from 'node:crypto'
import vm from 'node:vm'
import test from 'node:test'

const backgroundSource = await readFile(
  new URL('./background.js', import.meta.url),
  'utf8'
)
const downloadSource = await readFile(
  new URL('./download.js', import.meta.url),
  'utf8'
)
const imagePreflight = await readFile(
  new URL('./imagePreflight.js', import.meta.url),
  'utf8'
)
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9oY4EAAAAASUVORK5CYII=',
  'base64'
)

function fixture({
  bytes = PNG,
  mime = 'image/png',
  outcome = 'complete',
  sourceBlob = false,
  storageFailure = false,
} = {}) {
  const storage = {}
  const downloads = []
  const cancelled = []
  const objectUrls = new Map()
  let backgroundListener
  let offscreenListener
  let changedListener
  let installedListener
  let menuListener
  let offscreenExists = false
  let nextId = 1
  const extensionSender = {
    id: 'test-extension',
    url: 'chrome-extension://test-extension/popup.html',
  }
  const sourceSender = {
    id: 'test-extension',
    tab: { id: 2, url: 'https://example.com/page', title: '素材页' },
    frameId: 0,
    documentId: 'source-document',
    url: 'https://example.com/page',
  }
  const downloadStates = new Map()
  const fakeUrl = class extends URL {}
  fakeUrl.createObjectURL = (blob) => {
    const url = `blob:chrome-extension://test-extension/${nextId++}`
    objectUrls.set(url, blob)
    return url
  }
  fakeUrl.revokeObjectURL = (url) => objectUrls.delete(url)
  const chrome = {
    runtime: {
      id: 'test-extension',
      getURL: (path) => `chrome-extension://test-extension/${path}`,
      getManifest: () => ({ version: '1.0.0' }),
      onMessage: {
        addListener: (listener) => {
          backgroundListener = listener
        },
      },
      onInstalled: {
        addListener: (listener) => {
          installedListener = listener
        },
      },
      onStartup: { addListener() {} },
      async sendMessage(message) {
        if (!message.kind.startsWith('DOWNLOAD_BUFFER_'))
          throw new Error('Unexpected message')
        if (!offscreenListener)
          throw new Error('Offscreen document unavailable')
        return new Promise((resolve) =>
          offscreenListener(message, { id: chrome.runtime.id }, resolve)
        )
      },
    },
    storage: {
      session: {
        async get(keys) {
          return Object.fromEntries(keys.map((key) => [key, storage[key]]))
        },
        async set(value) {
          if (storageFailure && value.activeDownload)
            throw new Error('Storage unavailable')
          Object.assign(storage, value)
        },
      },
    },
    offscreen: {
      async hasDocument() {
        return offscreenExists
      },
      async createDocument() {
        offscreenExists = true
        vm.runInContext(downloadSource, offscreenContext)
      },
    },
    downloads: {
      onChanged: {
        addListener: (listener) => {
          changedListener = listener
        },
      },
      async download(options) {
        const blob = objectUrls.get(options.url)
        if (!blob) throw new Error('Missing local blob URL')
        const id = nextId++
        const item = { id, ...options, blob }
        downloads.push(item)
        downloadStates.set(id, { state: 'in_progress' })
        setTimeout(() => {
          downloadStates.set(id, {
            state: outcome,
            error: outcome === 'interrupted' ? 'NETWORK_FAILED' : undefined,
          })
          changedListener({
            id,
            state: { current: outcome },
            ...(outcome === 'interrupted'
              ? { error: { current: 'NETWORK_FAILED' } }
              : {}),
          })
        }, 0)
        return id
      },
      async search({ id }) {
        return [{ id, ...downloadStates.get(id) }]
      },
      async cancel(id) {
        cancelled.push(id)
      },
    },
    permissions: {
      async contains() {
        return true
      },
      async request() {
        return true
      },
    },
    declarativeNetRequest: { async updateSessionRules() {} },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {} },
    contextMenus: {
      removeAll(callback) {
        callback?.()
      },
      create(_options, callback) {
        callback?.()
      },
      async update() {},
      onClicked: {
        addListener: (listener) => {
          menuListener = listener
        },
      },
    },
    scripting: {
      async executeScript() {
        return [{ frameId: 0, documentId: 'source-document' }]
      },
    },
    tabs: {
      async get(id) {
        return { id, url: 'https://example.com/page', title: '素材页' }
      },
      async sendMessage(_tabId, message) {
        if (message.kind === 'READ_MEDIA_PREVIEW')
          return { ok: true, title: '页面标题' }
        if (message.kind === 'READ_DISPLAYED_IMAGE')
          return { ok: false, code: 'DISPLAYED_IMAGE_UNAVAILABLE' }
        if (message.kind === 'READ_CACHED_AUDIO')
          return { ok: false, code: 'CACHED_AUDIO_UNAVAILABLE' }
        if (message.kind === 'READ_BLOB' && sourceBlob) {
          const transferId = message.transferId
          const meta = await send(
            { kind: 'BLOB_META', transferId, size: bytes.length, mime },
            sourceSender
          )
          if (!meta.ok) return meta
          const chunk = await send(
            {
              kind: 'BLOB_CHUNK',
              transferId,
              sequence: 0,
              data: bytes.toString('base64'),
            },
            sourceSender
          )
          if (!chunk.ok) return chunk
          return send({ kind: 'BLOB_END', transferId }, sourceSender)
        }
        throw new Error(`Unexpected tab message: ${message.kind}`)
      },
      onRemoved: { addListener() {} },
      onUpdated: { addListener() {} },
    },
  }
  const offscreenContext = vm.createContext({
    chrome: {
      runtime: {
        id: chrome.runtime.id,
        onMessage: {
          addListener: (listener) => {
            offscreenListener = listener
          },
        },
      },
    },
    Blob,
    URL: fakeUrl,
    Uint8Array,
    Map,
    atob,
  })
  const context = vm.createContext({
    chrome,
    Blob,
    URL,
    Response,
    Uint8Array,
    DataView,
    Map,
    Date,
    crypto: webcrypto,
    setTimeout,
    clearTimeout,
    atob,
    btoa,
    fetch: async () =>
      new Response(bytes, {
        status: 200,
        headers: {
          'content-type': mime,
          'content-length': String(bytes.length),
        },
      }),
    MediaSaverI18n: {
      text: (value) => value,
      ready: Promise.resolve(),
      subscribe() {},
    },
    mediaSaverMseController: {
      recover: async () => {},
      autoEnabled: async () => false,
      onTabRemoved() {},
      onTabUpdated() {},
    },
    mediaSaverMediaEntryController: {
      recover: async () => {},
      injectTab: async () => {},
      onTabUpdated: async () => {},
    },
    MediaSaverVideoPlayback: { replace: async () => {} },
    __mediaSaverInspectAudio: async () => ({
      mime: 'audio/mpeg',
      duration: 42,
    }),
    checkMediaSaverRelease: async () => null,
  })
  vm.runInContext(imagePreflight, context)
  vm.runInContext(backgroundSource, context)
  function send(message, sender = extensionSender) {
    return new Promise((resolve) =>
      backgroundListener(message, sender, resolve)
    )
  }
  return {
    send,
    storage,
    downloads,
    cancelled,
    objectUrls,
    installed: () => installedListener(),
    menu: () => menuListener,
    context,
  }
}

function selection(mediaKind, url) {
  return {
    tabId: 2,
    frameId: 0,
    documentId: 'source-document',
    title: '原始标题',
    mediaKind,
    url,
  }
}

test('saves a selected image with its bytes and extension after download completion', async () => {
  const f = fixture()
  f.storage.selection = selection('image', 'https://example.com/photo.png')
  const result = await f.send({ kind: 'IMPORT' })
  assert.equal(result.ok, true)
  assert.match(result.message, /已保存到本机/)
  assert.equal(f.downloads.length, 1)
  assert.match(f.downloads[0].filename, /^photo \d{14}\.png$/)
  assert.deepEqual(Buffer.from(await f.downloads[0].blob.arrayBuffer()), PNG)
  assert.equal(f.storage.mediaActivity.status, 'sent')
  assert.equal(f.storage.selection, null)
  assert.equal(f.storage.lastDelivery.filename, f.downloads[0].filename)
  assert.equal(f.storage.activeDownload, null)
  assert.equal(f.objectUrls.size, 0)
})

test('retains audio format and duration for a local music file', async () => {
  const bytes = Buffer.from('synthetic mp3 content')
  const f = fixture({ bytes, mime: 'audio/mpeg' })
  f.storage.selection = selection('audio', 'https://example.com/song.mp3')
  const result = await f.send({ kind: 'IMPORT' })
  assert.equal(result.ok, true)
  assert.match(f.downloads[0].filename, /^song \d{14}\.mp3$/)
  assert.deepEqual(Buffer.from(await f.downloads[0].blob.arrayBuffer()), bytes)
  assert.equal(f.storage.mediaActivity.duration, 42)
})

test('marks an interrupted browser download as failed and keeps the selection', async () => {
  const f = fixture({ outcome: 'interrupted' })
  f.storage.selection = selection('image', 'https://example.com/photo.png')
  const result = await f.send({ kind: 'IMPORT' })
  assert.equal(result.ok, false)
  assert.match(result.error, /下载中断/)
  assert.equal(f.storage.mediaActivity.status, 'failed')
  assert.equal(f.storage.selection.url, 'https://example.com/photo.png')
  assert.equal(f.storage.lastDelivery, undefined)
  assert.equal(f.objectUrls.size, 0)
})

test('cancels a download if its completion state cannot be tracked', async () => {
  const f = fixture({ storageFailure: true })
  f.storage.selection = selection('image', 'https://example.com/photo.png')
  const result = await f.send({ kind: 'IMPORT' })
  assert.equal(result.ok, false)
  assert.match(result.error, /无法记录下载状态/)
  assert.equal(f.cancelled.length, 1)
  assert.equal(f.storage.activeDownload, undefined)
  assert.equal(f.objectUrls.size, 0)
})

test('saves a page-owned blob through source chunks without a canvas', async () => {
  const bytes = Buffer.from('GIF89a synthetic image')
  const f = fixture({ bytes, mime: 'image/gif', sourceBlob: true })
  f.storage.selection = selection('image', 'blob:https://example.com/opaque')
  const result = await f.send({ kind: 'IMPORT' })
  assert.equal(result.ok, true)
  assert.match(f.downloads[0].filename, /\.gif$/)
  assert.deepEqual(Buffer.from(await f.downloads[0].blob.arrayBuffer()), bytes)
})

test('sanitizes filenames and keeps them inside the download directory', () => {
  const f = fixture()
  const name = vm.runInContext(
    "fileName('image/png', { url: 'https://example.com/no-extension', title: '../bad: \\u0000 name?*' , mediaKind: 'image' })",
    f.context
  )
  assert.ok(!/[\\/:?*\u0000]/.test(name))
  assert.match(name, /\.png$/)
})

test('offscreen buffer checks chunk order and length, then releases the exact Blob', async () => {
  const f = fixture()
  await f.context.chrome.offscreen.createDocument()
  const send = (kind, extra = {}) =>
    f.context.chrome.runtime.sendMessage({
      kind: `DOWNLOAD_BUFFER_${kind}`,
      transferId: 'buffer-test',
      ...extra,
    })
  assert.equal((await send('BEGIN', { size: 4, mime: 'image/png' })).ok, true)
  assert.match(
    (await send('CHUNK', { sequence: 1, data: 'YWI=' })).error,
    /顺序/
  )
  assert.match((await send('END')).error, /不完整/)
  assert.equal((await send('CHUNK', { sequence: 0, data: 'YWI=' })).ok, true)
  assert.equal((await send('CHUNK', { sequence: 1, data: 'Y2Q=' })).ok, true)
  const ended = await send('END', { mime: 'image/gif' })
  assert.equal(ended.ok, true)
  assert.equal(f.objectUrls.get(ended.url).type, 'image/gif')
  assert.equal(await f.objectUrls.get(ended.url).text(), 'abcd')
  assert.equal((await send('RELEASE')).ok, true)
  assert.equal(f.objectUrls.size, 0)
})

test('does not expose Forge canvas actions in the new backend', () => {
  assert.doesNotMatch(
    backgroundSource,
    /OPEN_FORGE|SET_TARGET|CLEAR_TARGET|FORGE_DROP_REQUEST|sendTarget/
  )
})
