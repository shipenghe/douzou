import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import test from 'node:test'

const source = await readFile(new URL('./popup.js', import.meta.url), 'utf8')
const html = await readFile(new URL('./popup.html', import.meta.url), 'utf8')
const ids = [
  'panel', 'selection', 'selection-detail', 'selection-panel',
  'selection-preview', 'selection-icon', 'selection-title', 'image-icon',
  'video-icon', 'audio-icon', 'toggle-video-preview', 'video-preview',
  'audio-preview', 'media-card', 'media-status', 'media-feedback',
  'select-media', 'import-media', 'authorize-video', 'capture-hint',
  'auto-video-toggle', 'guide', 'installed-version', 'open-settings',
]
function fixture(
  initial = {},
  tab = { id: 123, url: 'https://example.test/watch' },
  release = null,
  translate = (value) => value,
  savedLocale = 'zh_CN'
) {
  const elements = Object.fromEntries(ids.map((id) => [id, {
    dataset: {}, hidden: false, disabled: false, textContent: '', title: '',
    events: {}, attributes: {},
    addEventListener(type, handler) { this.events[type] = handler },
    setAttribute(name, value) { this.attributes[name] = value },
    toggleAttribute(name, force) {
      if (force) this.attributes[name] = ''
      else delete this.attributes[name]
    },
    removeAttribute(name) { delete this.attributes[name]; delete this[name] },
  }]))
  const state = { selection: null, busy: false, ...initial }
  const calls = []
  const requested = []
  let permission = true
  let importError = null
  let stateHandler = null
  let previewHandler = async () => ({ ok: true, selection: null })
  let playbackReader = async () => null
  let storageListener
  let locale = 'zh_CN'
  let localeListener
  const chrome = {
    runtime: {
      getManifest: () => ({ version: '0.1.12' }),
      async openOptionsPage() { calls.push('OPEN_OPTIONS') },
      async sendMessage(message) {
        calls.push(message.kind)
        if (message.kind === 'CHECK_EXTENSION_UPDATE') return { ok: true, release }
        if (message.kind === 'GET_STATE') return stateHandler?.() || { ok: true, ...state }
        if (message.kind === 'GET_SELECTION_PREVIEW') return previewHandler(message)
        if (message.kind === 'SET_AUTO_CAPTURE') {
          state.autoCaptureEnabled = message.enabled
          return { ok: true }
        }
        if (message.kind === 'IMPORT') {
          if (importError) return { ok: false, ...importError }
          const selected = state.selection
          state.selection = null
          state.mediaActivity = {
            id: selected.mediaId, mediaKind: selected.mediaKind,
            status: 'sent', filename: 'song.m4a', message: '已保存到本机',
          }
          return { ok: true, message: '已保存到本机' }
        }
        if (message.kind === 'START_PICKER' || message.kind === 'ENSURE_MEDIA_ENTRY')
          return { ok: true }
        return { ok: false, error: '未知请求' }
      },
    },
    tabs: { async query() { return [tab] } },
    permissions: { async request(value) { requested.push(value); return permission } },
    storage: { onChanged: { addListener(listener) { storageListener = listener } } },
  }
  vm.runInNewContext(source, {
    chrome, URL, setTimeout, clearTimeout,
    MediaSaverI18n: {
      ready: Promise.resolve().then(() => {
        locale = savedLocale
      }),
      applyDOM() {}, text: translate,
      message(key) {
        if (key !== 'extensionName') return ''
        return locale === 'en' ? 'DouZou' : '兜走'
      },
      subscribe(listener) { localeListener = listener },
    },
    MediaSaverVideoPlayback: { async read(id) { return playbackReader(id) } },
    document: { getElementById(id) { return elements[id] } },
    window: { close() { calls.push('CLOSE') } },
  })
  return {
    elements, state, calls, requested,
    setImportError(value) { importError = value },
    setPermission(value) { permission = value },
    setStateHandler(value) { stateHandler = value },
    setPreviewHandler(value) { previewHandler = value },
    setPlaybackReader(value) { playbackReader = value },
    change(changes) { storageListener(changes, 'session') },
    changeActivity() { storageListener({ mediaActivity: {} }, 'session') },
    setLocale(value) {
      locale = value
      localeListener()
    },
    async ready() { await new Promise((resolve) => setImmediate(resolve)) },
    async click(id) { await elements[id].events.click(); await this.ready() },
  }
}

const selection = {
  mediaId: 'media-1', mediaKind: 'audio', url: 'https://cdn.example.test/song.m4a',
  title: 'Sample song', tabId: 123,
}

test('popup has no receiving-canvas controls', () => {
  assert.doesNotMatch(html, /画布|target-card|set-target/)
  assert.match(html, /兜走/)
})

test('download is available without a canvas target', async () => {
  const f = fixture({ selection })
  await f.ready()
  assert.equal(f.elements['installed-version'].title, '兜走 v0.1.12')
  assert.equal(f.elements['select-media'].disabled, false)
  assert.equal(f.elements['import-media'].hidden, false)
  assert.equal(f.elements['import-media'].textContent, '下载到本机')
  await f.click('import-media')
  assert.ok(f.calls.includes('IMPORT'))
  assert.equal(f.elements['selection'].textContent, '下载完成 · 音频')
  assert.equal(f.elements['media-feedback'].hidden, true)
})

test('the version tooltip follows the saved locale and later locale changes', async () => {
  const f = fixture({}, undefined, null, undefined, 'en')
  await f.ready()
  const badge = f.elements['installed-version']
  assert.equal(badge.title, `DouZou ${badge.textContent}`)
  f.setLocale('zh_CN')
  assert.equal(badge.title, `兜走 ${badge.textContent}`)
})

test('a selected video requests its source permission before download', async () => {
  const f = fixture({ selection: { ...selection, mediaKind: 'video', url: 'https://cdn.example.test/video.mp4' } })
  await f.ready()
  await f.click('import-media')
  assert.equal(f.requested.length, 1)
  assert.equal(f.requested[0].origins[0], 'https://cdn.example.test/*')
  assert.ok(f.calls.includes('IMPORT'))
})

test('denied source permission does not start a download', async () => {
  const f = fixture({ selection: { ...selection, mediaKind: 'video' } })
  f.setPermission(false)
  await f.ready()
  await f.click('import-media')
  assert.equal(f.calls.includes('IMPORT'), false)
  assert.match(f.elements['media-feedback'].textContent, /未授权/)
})

test('source permission can be granted and retried in the same card', async () => {
  const f = fixture({ selection })
  f.setImportError({ code: 'AUDIO_SOURCE_PERMISSION', error: '请授权素材来源' })
  await f.ready()
  await f.click('import-media')
  assert.equal(f.elements['authorize-video'].hidden, false)
  f.setImportError(null)
  await f.click('authorize-video')
  assert.ok(f.requested.some((request) => request.origins.includes('https://cdn.example.test/*')))
  assert.equal(f.elements['selection'].textContent, '下载完成 · 音频')
})

test('a confirmed background download retains the clip range and filename in one card', async () => {
  const f = fixture({
    mediaActivity: { id: 'clip', mediaKind: 'video', status: 'sent',
      filename: 'clip.mp4', isClip: true, sourceStart: 20, sourceEnd: 30,
      message: '已保存到本机' },
  })
  await f.ready()
  assert.equal(f.elements['selection'].textContent, '下载完成 · 视频片段')
  assert.match(f.elements['selection-detail'].textContent, /片段 00:20–00:30/)
  assert.match(f.elements['selection-detail'].textContent, /clip.mp4/)
  assert.equal(f.elements['media-feedback'].hidden, true)
})

test('the audio card shows the same file-relative times and verified scopes as Forge', async () => {
  const cases = [
    ['preview', 60, '试听片段 00:00–01:00'],
    ['full', 189, '全曲 00:00–03:09'],
    [undefined, 31, '00:00–00:31 · 已保存到本机'],
  ]
  for (const [audioScope, duration, expected] of cases) {
    const f = fixture({
      mediaActivity: {
        id: 'sent',
        status: 'sent',
        mediaKind: 'audio',
        audioScope,
        duration,
      },
    })
    await f.ready()
    assert.equal(f.elements['selection-detail'].textContent, expected)
  }
})

test('background activity shows download failure', async () => {
  const f = fixture({
    mediaActivity: { id: 'clip', mediaKind: 'video', status: 'failed',
      message: '下载已中断' },
  })
  await f.ready()
  assert.equal(f.elements['selection'].textContent, '下载失败 · 视频')
  assert.equal(f.elements['media-feedback'].textContent, '下载已中断')
  assert.equal(f.elements['media-status'].dataset.kind, 'error')
})

test('the media card plays only the latest saved video or audio', async () => {
  for (const mediaKind of ['video', 'audio']) {
    const f = fixture({
      mediaActivity: { id: 'delivered', mediaKind, status: 'sent' },
      playableVideoId: 'delivered',
    })
    const player = f.elements[`${mediaKind}-preview`]
    const button = f.elements['toggle-video-preview']
    const events = []
    player.play = async () => events.push('play')
    player.pause = () => events.push('pause')
    player.load = () => events.push('load')
    f.setPlaybackReader(async (id) => {
      assert.equal(id, 'delivered')
      return new Blob(['fixture'], { type: `${mediaKind}/mp4` })
    })
    await f.ready()
    assert.equal(button.hidden, false)
    assert.equal(button.attributes['aria-controls'], `${mediaKind}-preview`)
    await f.click('toggle-video-preview')
    assert.equal(player.hidden, false)
    assert.match(player.src, /^blob:/)
    assert.equal(button.attributes['aria-expanded'], 'true')

    f.state.mediaActivity = { id: 'next', mediaKind: 'image', status: 'sent' }
    f.changeActivity()
    await f.ready()
    assert.equal(player.hidden, true)
    assert.equal(player.src, undefined)
    assert.equal(button.hidden, true)
    assert.deepEqual(events, ['play', 'pause', 'load'])
  }
})

test('a saved image card shows the downloaded filename without an image source label', async () => {
  const f = fixture({
    mediaActivity: {
      id: 'converted-avif',
      mediaKind: 'image',
      status: 'sent',
      imageScope: 'original',
      filename: 'sample.png',
    },
  })
  await f.ready()
  assert.equal(f.elements['selection'].textContent, '下载完成 · 图片')
  assert.equal(f.elements['selection-detail'].textContent, 'sample.png')
})

test('a Chinese saved filename is never treated as interface copy', async () => {
  const filename = '我的歌曲.m4a'
  const f = fixture(
    { mediaActivity: { id: 'song', mediaKind: 'audio', status: 'sent', filename } },
    undefined,
    null,
    (value) => value.includes(filename) ? 'MISSING TRANSLATION' : value
  )
  await f.ready()
  assert.match(f.elements['selection-detail'].textContent, /我的歌曲\.m4a/)
  assert.doesNotMatch(f.elements['selection-detail'].textContent, /MISSING/)
})

test('preview loads after first render and ignores a stale response from another document', async () => {
  const selection = {
    tabId: 123,
    url: 'blob:https://example.test/video',
    frameId: 0,
    documentId: 'first',
    mediaKind: 'video',
  }
  const f = fixture({ selection })
  const replies = new Map()
  f.setPreviewHandler(
    (message) =>
      new Promise((resolve) => replies.set(message.documentId, resolve))
  )
  await f.ready()
  assert.equal(f.elements.panel.dataset.ready, 'true')
  assert.equal(f.elements['selection-preview'].hidden, true)
  assert.equal(f.elements.selection.textContent, '已选中 · 视频')
  f.state.selection = { ...selection, documentId: 'second' }
  f.change({ selection: { newValue: f.state.selection } })
  await f.ready()
  replies.get('first')({
    ok: true,
    selection: {
      ...selection,
      title: '旧视频',
      previewDataUrl: 'data:image/png;base64,AAAA',
    },
  })
  await f.ready()
  assert.equal(f.elements['selection-title'].textContent, '')
  assert.equal(f.elements['selection-preview'].hidden, true)
  replies.get('second')({
    ok: true,
    selection: {
      ...f.state.selection,
      title: '新视频',
      previewDataUrl: 'data:image/png;base64,BBBB',
    },
  })
  await f.ready()
  assert.equal(f.elements['selection-title'].textContent, '新视频')
  assert.equal(
    f.elements['selection-preview'].src,
    'data:image/png;base64,BBBB'
  )
  f.change({ lastStatus: {} })
  await f.ready()
  assert.equal(
    f.calls.filter((event) => event === 'GET_SELECTION_PREVIEW').length,
    2
  )
  assert.equal(f.elements['selection-title'].textContent, '新视频')
})

test('update badge and options link remain available', async () => {
  const f = fixture({}, undefined, { available: true, version: '0.2.0' })
  await f.ready()
  assert.equal(f.elements['open-settings'].dataset.updateAvailable, 'true')
  await f.click('open-settings')
  assert.ok(f.calls.includes('OPEN_OPTIONS'))
})
