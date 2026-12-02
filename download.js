// An offscreen document owns object URLs while Chrome's download manager reads
// them. MV3 service workers cannot create object URLs.
const buffers = new Map()

function decodeBase64(value) {
  if (typeof value !== 'string' || value.length > 300_000)
    throw new Error('媒体分块无效')
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function handle(message) {
  const { transferId, kind } = message
  if (typeof transferId !== 'string' || !transferId) throw new Error('传输无效')
  if (kind === 'DOWNLOAD_BUFFER_BEGIN') {
    if (
      !Number.isSafeInteger(message.size) ||
      message.size <= 0 ||
      message.size > 200 * 1024 * 1024 ||
      buffers.has(transferId)
    )
      throw new Error('媒体大小无效或正在下载')
    buffers.set(transferId, {
      size: message.size,
      mime: message.mime,
      chunks: [],
      received: 0,
      nextSequence: 0,
      url: null,
    })
    return { ok: true }
  }
  const buffer = buffers.get(transferId)
  if (!buffer) throw new Error('媒体传输已中断')
  if (kind === 'DOWNLOAD_BUFFER_CHUNK') {
    if (buffer.url || message.sequence !== buffer.nextSequence)
      throw new Error('媒体分块顺序无效')
    const bytes = decodeBase64(message.data)
    if (!bytes.length || buffer.received + bytes.length > buffer.size)
      throw new Error('媒体分块大小无效')
    buffer.chunks.push(bytes)
    buffer.received += bytes.length
    buffer.nextSequence++
    return { ok: true }
  }
  if (kind === 'DOWNLOAD_BUFFER_END') {
    if (buffer.url || buffer.received !== buffer.size)
      throw new Error('媒体传输不完整')
    let mime =
      typeof message.mime === 'string' &&
      /^(image|video|audio)\//.test(message.mime)
        ? message.mime
        : buffer.mime
    let blob = new Blob(buffer.chunks, { type: mime })
    if (message.mediaKind === 'image') {
      // The shared preflight has already validated these bytes. Use their
      // format to name the local file even when the response MIME is wrong.
      const header = new Uint8Array(await blob.slice(0, 32).arrayBuffer())
      const format = globalThis.__mediaSaverImagePreflight.formatOf(header)
      if (!['jpeg', 'png', 'webp'].includes(format))
        throw new Error('不支持该图片格式')
      mime = `image/${format}`
      if (blob.type !== mime) blob = blob.slice(0, blob.size, mime)
    }
    buffer.url = URL.createObjectURL(blob)
    buffer.chunks = []
    return { ok: true, url: buffer.url, mime }
  }
  if (kind === 'DOWNLOAD_BUFFER_RELEASE' || kind === 'DOWNLOAD_BUFFER_ABORT') {
    if (buffer.url) URL.revokeObjectURL(buffer.url)
    buffers.delete(transferId)
    return { ok: true }
  }
  throw new Error('无效的下载操作')
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message?.kind?.startsWith('DOWNLOAD_BUFFER_')) return
  if (sender.id !== chrome.runtime.id) {
    sendResponse({ ok: false, error: '无效的插件请求来源' })
    return
  }
  handle(message).then(sendResponse, (error) =>
    sendResponse({ ok: false, error: error?.message || '下载失败' })
  )
  return true
})
