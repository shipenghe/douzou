import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import { zipSync } from 'fflate'
const root = new URL('../', import.meta.url)
const [manifest, pkg, lock] = await Promise.all(
  ['manifest.json', 'package.json', 'package-lock.json'].map(async (file) =>
    JSON.parse(await readFile(new URL(file, root), 'utf8'))
  )
)
if (
  !manifest.version ||
  [pkg.version, lock.version, lock.packages?.['']?.version].some(
    (version) => version !== manifest.version
  )
)
  throw new Error('Manifest, package, and package-lock versions must match')
const files = {}
async function addTree(directory) {
  for (const item of await readdir(new URL(directory, root), {
    withFileTypes: true,
  })) {
    const relative = `${directory}${item.name}`
    if (item.isDirectory()) await addTree(`${relative}/`)
    else if (directory === 'icons/' && !item.name.endsWith('.png')) continue
    else
      files[`DouZou/${relative}`] = new Uint8Array(
        await readFile(new URL(relative, root))
      )
  }
}
// Runtime files only; source tests, development dependencies and fixtures stay out.
for (const item of await readdir(root, { withFileTypes: true })) {
  if (
    item.isFile() &&
    (item.name.endsWith('.js') ||
      item.name.endsWith('.html') ||
      item.name.endsWith('.css') ||
      [
        'manifest.json',
        'README.md',
        'README.en.md',
        'mseRemux.LICENSE.txt',
        'mseRemux.NOTICE.md',
      ].includes(item.name))
  ) {
    files[`DouZou/${item.name}`] = new Uint8Array(
      await readFile(new URL(item.name, root))
    )
  }
}
await addTree('icons/')
await addTree('_locales/')
for (const file of [
  manifest.background.service_worker,
  manifest.action.default_popup,
  manifest.options_ui.page,
  'download.html',
  'download.js',
  'localDelivery.js',
]) {
  if (!files[`DouZou/${file}`])
    throw new Error(`Missing runtime file: ${file}`)
}
const destination = new URL(
  `dist/DouZou-v${manifest.version}.zip`,
  root
)
await mkdir(new URL('dist/', root), { recursive: true })
await writeFile(destination, zipSync(files, { level: 9 }))
console.log(`${destination.pathname} (${Object.keys(files).length} files)`)
