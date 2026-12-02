// Only the local delivery path needs the browser download manager.
const pendingDownloads = new Map()
const settlingDownloads = new Set()
let offscreenCreatePromise = null

async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return
  if (!offscreenCreatePromise)
    offscreenCreatePromise = chrome.offscreen
      .createDocument({
        url: 'download.html',
        reasons: ['BLOBS'],
        justification:
          'Hold selected media until the browser finishes saving it',
      })
      .finally(() => {
        offscreenCreatePromise = null
      })
  await offscreenCreatePromise
}

async function bufferMessage(t, kind, extra = {}) {
  await ensureOffscreen()
  const response = await chrome.runtime.sendMessage({
    kind: `DOWNLOAD_BUFFER_${kind}`,
    transferId: t.id,
    ...extra,
  })
  if (!response?.ok) throw new Error(response?.error || '本地下载失败')
  return response
}

async function releaseBuffer(record) {
  if (!record?.transferId) return
  try {
    await bufferMessage({ id: record.transferId }, 'RELEASE')
  } catch {}
}

async function settleDownload(downloadId, downloadState, errorCode) {
  if (settlingDownloads.has(downloadId)) return
  settlingDownloads.add(downloadId)
  try {
    const current = await state()
    const record = current.activeDownload
    if (!record || record.downloadId !== downloadId) return
    const pending = pendingDownloads.get(downloadId)
    pendingDownloads.delete(downloadId)
    const complete = downloadState === 'complete'
    const message = complete
      ? '已保存到本机'
      : errorCode === 'USER_CANCELED'
      ? '下载已取消'
      : '下载中断，请重试'
    const next = { activeDownload: null }
    if (current.mediaActivity?.id === record.mediaId) {
      next.mediaActivity = {
        ...current.mediaActivity,
        ...record.details,
        status: complete ? 'sent' : 'failed',
        filename: record.filename,
        message,
        updatedAt: Date.now(),
      }
    }
    if (complete) {
      next.lastDelivery = {
        mediaKind: record.mediaKind,
        filename: record.filename,
        timestamp: Date.now(),
        ...(record.previewDataUrl
          ? { previewDataUrl: record.previewDataUrl }
          : {}),
      }
      if (current.selection?.mediaId === record.mediaId) next.selection = null
      next.lastStatus = ''
      next.lastStatusTabId = null
      next.lastStatusAt = null
    }
    await save(next).catch(() => {})
    if (complete) {
      const remaining = next.selection === null ? null : current.selection
      await chrome.action
        .setBadgeText({ text: remaining ? '1' : '' })
        .catch(() => {})
    }
    await releaseBuffer(record)
    if (complete) pending?.resolve()
    else pending?.reject(new Error(message))
  } finally {
    settlingDownloads.delete(downloadId)
  }
}

async function beginLocalDownload(t) {
  const response = await bufferMessage(t, 'END', {
    mime: t.audio?.mime || t.mime,
    mediaKind: t.selection.mediaKind,
  })
  t.mime = response.mime
  t.filename = fileName(t.mime, t.selection)
  let downloadId
  try {
    downloadId = await chrome.downloads.download({
      url: response.url,
      filename: t.filename,
      conflictAction: 'uniquify',
      saveAs: false,
    })
  } catch (error) {
    await bufferMessage(t, 'ABORT').catch(() => {})
    throw new Error(error?.message || '无法开始本地下载')
  }
  if (!Number.isInteger(downloadId)) {
    await bufferMessage(t, 'ABORT').catch(() => {})
    throw new Error('浏览器未开始下载')
  }
  t.downloadId = downloadId
  t.downloadPromise = new Promise((resolve, reject) => {
    pendingDownloads.set(downloadId, { resolve, reject })
  })
  const current = await state()
  const details = {
    ...(t.audio && Number.isFinite(t.audio.duration) && t.audio.duration > 0
      ? { duration: t.audio.duration }
      : t.metadata?.sourceDuration
      ? { duration: t.metadata.sourceDuration }
      : {}),
    ...(t.clipRange || {
      isClip: false,
      ...(t.metadata?.sourceDuration
        ? { sourceStart: 0, sourceEnd: t.metadata.sourceDuration }
        : {}),
    }),
    ...(t.audio &&
    Number.isFinite(t.audio.duration) &&
    Number.isFinite(t.metadata?.audioTrackDuration) &&
    Math.abs(t.audio.duration - t.metadata.audioTrackDuration) <= 1 &&
    !t.metadata?.audioScope
      ? { audioScope: 'full' }
      : {}),
  }
  const record = {
    downloadId,
    transferId: t.id,
    mediaId: t.selection.mediaId,
    mediaKind: t.selection.mediaKind,
    filename: t.filename,
    previewDataUrl: current.mediaActivity?.previewDataUrl,
    details,
  }
  try {
    await save({ activeDownload: record })
  } catch {
    pendingDownloads.delete(downloadId)
    t.downloadPromise = null
    t.downloadId = null
    await chrome.downloads.cancel(downloadId).catch(() => {})
    await bufferMessage(t, 'ABORT').catch(() => {})
    t.begun = false
    throw new Error('无法记录下载状态，请重试')
  }
  const matches = await chrome.downloads
    .search({ id: downloadId })
    .catch(() => [])
  if (matches[0]?.state === 'complete' || matches[0]?.state === 'interrupted')
    void settleDownload(downloadId, matches[0].state, matches[0].error)
  return { ok: true, downloadId }
}

async function reconcileActiveDownload() {
  const { activeDownload } = await state()
  if (!activeDownload) return
  const matches = await chrome.downloads
    .search({ id: activeDownload.downloadId })
    .catch(() => [])
  const item = matches[0]
  if (item?.state === 'complete' || item?.state === 'interrupted')
    await settleDownload(item.id, item.state, item.error)
}

const MIME_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/flac': 'flac',
}
function inferMime(blobType, url, mediaKind) {
  if (mediaKind === 'audio' || mediaKind === 'image')
    return mediaKind + '/x-unknown'
  const declared = blobType?.split(';')[0].trim().toLowerCase()
  if (MIME_EXTENSIONS[declared] && declared.startsWith(mediaKind + '/'))
    return declared
  let path = ''
  try {
    path = new URL(url).pathname.toLowerCase()
  } catch {}
  const rawSuffix = path.match(/\.([a-z0-9]+)$/)?.[1]
  const suffix = rawSuffix === 'jpeg' ? 'jpg' : rawSuffix
  const mime = Object.entries(MIME_EXTENSIONS).find(
    ([type, ext]) => ext === suffix && type.startsWith(mediaKind + '/')
  )?.[0]
  if (mime) return mime
  throw new Error('无法识别媒体文件类型，请尝试其他素材')
}
function fileName(mime, selection) {
  const extension = MIME_EXTENSIONS[mime]
  if (!extension) throw new Error('不支持该媒体文件类型')
  let name = ''
  try {
    const path = decodeURIComponent(new URL(selection.url).pathname)
    const basename = path.split('/').pop() || ''
    const suffix = basename.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()
    if (suffix === extension || (suffix === 'jpeg' && extension === 'jpg'))
      name = basename.slice(0, -suffix.length - 1)
  } catch {}
  if (!name) name = selection.title || ''
  name = name
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 90)
    .trim()
  if (!name || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name))
    name = selection.mediaKind[0].toUpperCase() + selection.mediaKind.slice(1)
  const stamp = new Date()
    .toISOString()
    .replace(/[-:TZ.]/g, '')
    .slice(0, 14)
  return `${name} ${stamp}.${extension}`
}
async function beginTransfer(t, size, mime) {
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_TRANSFER_SIZE)
    throw new Error('媒体文件为空或大小无效')
  t.mime =
    t.audio?.mime || inferMime(mime, t.selection.url, t.selection.mediaKind)
  if (!t.mime.startsWith(t.selection.mediaKind + '/'))
    throw new Error('获取到的文件类型与所选素材不符')
  await bufferMessage(t, 'BEGIN', { size, mime: t.mime })
  t.begun = true
}
async function abortTransfer(t) {
  if (t?.begun && !t.downloadId) await bufferMessage(t, 'ABORT').catch(() => {})
}
function finishDelivery(t) {
  return beginLocalDownload(t)
}

chrome.downloads.onChanged.addListener((delta) => {
  const state = delta.state?.current
  if (state === 'complete' || state === 'interrupted')
    void settleDownload(delta.id, state, delta.error?.current)
})
