import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import prettier from 'prettier'

const douzou = fileURLToPath(new URL('../', import.meta.url))
const forge = resolve(douzou, process.argv[2] || '../inkloom-forge-anywhere')
const shared = [
  'audioFile.mjs',
  'audioFormats.js',
  'hoverMediaController.js',
  'imagePreflight.js',
  'linkCandidate.js',
  'mediaFallback.js',
  'mseAutoMarker.js',
  'mseCaptureBridge.js',
  'mseCaptureController.js',
  'mseCaptureMain.js',
  'mseRemux.mjs',
  'mseRemuxEntry.mjs',
  'picker.js',
  'qqMusicAudio.js',
  'source.js',
  'videoCandidates.js',
  'videoPlayback.js',
  'videoPreview.mjs',
]

// Namespaces keep installed versions compatible and isolate page hooks when
// both products are installed. The remaining replacements are display copy.
function normalize(source) {
  return source
    .replaceAll('__mediaSaver_mse_prepare_v1', '__forge_mse_prepare_v2')
    .replaceAll('media-saver-', 'forge-')
    .replaceAll('MediaSaver', 'Forge')
    .replaceAll('mediaSaver', 'forge')
    .replace(
      'Check the accepted static image formats.',
      'Check the static image formats Forge accepts.'
    )
    .replaceAll('媒体文件过大，无法保存', '媒体文件过大，无法导入')
    .replaceAll('保存媒体失败', '发送媒体失败')
    .replaceAll('保存失败', '发送失败')
    .replaceAll('预览不可用，请在画布中播放', '预览不可用')
}

function section(source, start, end) {
  const first = source.indexOf(start)
  const last = source.indexOf(end, first + start.length)
  if (first < 0 || last < 0)
    throw new Error(`Section changed: ${start} to ${end}`)
  return source.slice(first, last)
}

function same(forgeSource, douzouSource) {
  const format = (source) =>
    prettier.format(normalize(source), {
      parser: 'babel',
      semi: false,
      singleQuote: true,
      trailingComma: 'es5',
    })
  return format(forgeSource) === format(douzouSource)
}

const sections = {
  'background.js': [
    ['function safePreview(', 'async function refreshContextMenu('],
    [
      'async function prepareAudio(',
      'function finishDelivery(',
      'async function boundedBlob(',
    ],
    ['async function boundedBlob(', 'function lockTransfer('],
    ['async function captureRequest(', 'async function tryPageMedia('],
    [
      '    let clipHasAudio\n',
      '    if (!contextSelection ||',
      '    if (!t.downloadPromise)',
    ],
    ['async function contextSelection(', 'async function sendFromContextMenu('],
  ],
  'hoverVideo.js': [
    ['  function visibleAt(', '  function sendLabel('],
    [
      '  function resolveMedia(',
      '  async function hasTarget(',
      '  async function entryAllowed(',
    ],
  ],
  'popup.js': [['function isWebPage(', 'function renderMediaCard(']],
}

const failures = []
for (const file of [...shared, ...Object.keys(sections)]) {
  const [original, local] = await Promise.all(
    [forge, douzou].map((folder) => readFile(resolve(folder, file), 'utf8'))
  )
  if (shared.includes(file)) {
    if (!same(original, local)) failures.push(file)
    continue
  }
  for (const [start, forgeEnd, douzouEnd = forgeEnd] of sections[file]) {
    if (
      !same(
        section(original, start, forgeEnd),
        section(local, start, douzouEnd)
      )
    )
      failures.push(`${file} · ${start.trim()}`)
  }
}
if (failures.length) {
  process.exitCode = 1
  console.error(`Forge media source differs:\n${failures.join('\n')}`)
} else {
  console.log(
    `Forge media parity verified across ${shared.length} shared files and ${
      Object.keys(sections).length
    } integration files.`
  )
}
