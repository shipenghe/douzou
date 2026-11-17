// Validate downloaded image bytes without imposing a destination's format limits.
;(() => {
  if (globalThis.__mediaSaverImagePreflight) return

  function ascii(bytes, start, length) {
    return String.fromCharCode(...bytes.subarray(start, start + length))
  }

  function formatOf(bytes) {
    if (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    )
      return 'jpeg'
    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      ascii(bytes, 1, 3) === 'PNG' &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    )
      return 'png'
    if (
      bytes.length >= 12 &&
      ascii(bytes, 0, 4) === 'RIFF' &&
      ascii(bytes, 8, 4) === 'WEBP'
    )
      return 'webp'
    if (bytes.length >= 12 && ascii(bytes, 4, 4) === 'ftyp') {
      const size = new DataView(
        bytes.buffer,
        bytes.byteOffset,
        bytes.byteLength
      ).getUint32(0)
      if (size === 0 || size >= 16) {
        const end = Math.min(bytes.length, size || bytes.length)
        const brands = [ascii(bytes, 8, 4)]
        for (let offset = 16; offset + 4 <= end; offset += 4)
          brands.push(ascii(bytes, offset, 4))
        if (brands.includes('avif') || brands.includes('avis')) return 'avif'
      }
    }
    if (bytes.length >= 6 && /^GIF8[79]a$/.test(ascii(bytes, 0, 6)))
      return 'gif'
    return 'other'
  }

  async function validate(blob) {
    const header = new Uint8Array(await blob.slice(0, 32).arrayBuffer())
    const format = formatOf(header)
    if (format === 'other') throw new Error('不支持此图片格式')
    return format
  }

  globalThis.__mediaSaverImagePreflight = { validate, formatOf }
})()
