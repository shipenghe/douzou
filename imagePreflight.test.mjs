import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const source = await readFile(
  new URL('./imagePreflight.js', import.meta.url),
  'utf8'
)
const context = vm.createContext({ Uint8Array, DataView })
vm.runInContext(source, context)
const validate = (bytes, mime = '') =>
  context.__mediaSaverImagePreflight.validate(new Blob([bytes], { type: mime }))

function webp(chunk, data) {
  const header = Buffer.alloc(20)
  header.write('RIFF', 0)
  header.writeUInt32LE(12 + data.length, 4)
  header.write('WEBP', 8)
  header.write(chunk, 12)
  header.writeUInt32LE(data.length, 16)
  return Buffer.concat([header, data])
}

test('identifies JPEG, PNG and WebP based on bytes, not MIME', async () => {
  assert.equal(await validate(Buffer.from([0xff, 0xd8, 0xff, 0]), 'image/avif'), 'jpeg')
  assert.equal(await validate(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), 'image/avif'), 'png')
  assert.equal(await validate(webp('VP8 ', Buffer.from([1, 2])), 'image/avif'), 'webp')
})

test('accepts AVIF and GIF even when the MIME header claims JPEG', async () => {
  const avif = Buffer.concat([
    Buffer.from([0, 0, 0, 24]),
    Buffer.from('ftypavif'),
    Buffer.alloc(12),
  ])
  assert.equal(await validate(avif, 'image/jpeg'), 'avif')
  assert.equal(await validate(Buffer.from('GIF89a'), 'image/jpeg'), 'gif')
})

test('accepts animated WebP for local saving', async () => {
  assert.equal(await validate(webp('ANIM', Buffer.alloc(2))), 'webp')
  assert.equal(await validate(webp('VP8X', Buffer.from([2]))), 'webp')
})

test('does not claim an unknown image is AVIF based only on MIME', async () => {
  await assert.rejects(validate(Buffer.from('unknown'), 'image/avif'), {
    message: '不支持此图片格式',
  })
})
