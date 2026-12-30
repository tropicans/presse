/**
 * Lightweight, zero-dependency, memory-safe image metadata stripper.
 * Strips EXIF, XMP, ICC, GPS, camera metadata, and comments from JPEG, PNG,
 * and WebP buffers without re-encoding the compressed pixel stream.
 */

export const MAX_IMAGE_DIMENSION = 16384
export const MAX_TOTAL_PIXELS = 64_000_000

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const PNG_STRIPPED_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME', 'iCCP', 'pHYs'])
const WEBP_STRIPPED_CHUNKS = new Set(['EXIF', 'XMP ', 'ICCP'])
const VP8X_METADATA_FLAGS_MASK = 0x20 | 0x08 | 0x04 // ICCP (bit 5), EXIF (bit 3), XMP (bit 2)

function isJpegHeader(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8
}

function isPngHeader(buffer: Buffer): boolean {
  return buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)
}

function isWebpHeader(buffer: Buffer): boolean {
  return (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  )
}

function validateDimensions(width: number, height: number): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Dimensi gambar tidak valid.')
  }
  if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
    throw new Error(
      `Dimensi gambar (${width}x${height}) melebihi batas maksimum ${MAX_IMAGE_DIMENSION}px.`,
    )
  }
  if (width * height > MAX_TOTAL_PIXELS) {
    throw new Error(
      `Resolusi gambar (${width}x${height}) melebihi batas maksimum 64 megapiksel.`,
    )
  }
}

export function assertSafeImageDimensions(buffer: Buffer, mime: string): void {
  if (mime === 'image/png') {
    if (!isPngHeader(buffer) || buffer.length < 24) {
      throw new Error('Header berkas PNG rusak atau terpotong.')
    }
    const ihdrLength = buffer.readUInt32BE(8)
    const ihdrType = buffer.toString('ascii', 12, 16)
    if (ihdrType !== 'IHDR' || ihdrLength < 13 || buffer.length < 8 + 4 + 4 + ihdrLength + 4) {
      throw new Error('Chunk IHDR berkas PNG tidak valid atau terpotong.')
    }
    const width = buffer.readUInt32BE(16)
    const height = buffer.readUInt32BE(20)
    validateDimensions(width, height)
    return
  }

  if (mime === 'image/jpeg') {
    if (!isJpegHeader(buffer)) {
      throw new Error('Header berkas JPEG tidak valid.')
    }
    let offset = 2
    while (offset < buffer.length) {
      if (buffer[offset] !== 0xff) {
        throw new Error('Struktur marker berkas JPEG tidak valid.')
      }
      while (offset < buffer.length && buffer[offset] === 0xff) {
        offset++
      }
      if (offset >= buffer.length) {
        throw new Error('Header berkas JPEG terpotong.')
      }
      const marker = buffer[offset]
      offset++

      if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0xd8) {
        continue
      }
      if (marker === 0xda || marker === 0xd9) {
        break
      }
      if (marker === 0x00 || offset + 2 > buffer.length) {
        throw new Error('Segmen berkas JPEG rusak atau terpotong.')
      }
      const length = buffer.readUInt16BE(offset)
      if (length < 2 || offset + length > buffer.length) {
        throw new Error('Panjang segmen berkas JPEG tidak valid.')
      }
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        if (length < 7) {
          throw new Error('Segmen SOF berkas JPEG tidak valid.')
        }
        const height = buffer.readUInt16BE(offset + 3)
        const width = buffer.readUInt16BE(offset + 5)
        validateDimensions(width, height)
        return
      }
      offset += length
    }
    throw new Error('Header dimensi JPEG (SOF) tidak ditemukan atau tidak valid.')
  }

  if (mime === 'image/webp') {
    if (!isWebpHeader(buffer)) {
      throw new Error('Header berkas WebP tidak valid.')
    }
    let offset = 12
    while (offset + 8 <= buffer.length) {
      const fourCC = buffer.toString('ascii', offset, offset + 4)
      const chunkSize = buffer.readUInt32LE(offset + 4)
      const payloadStart = offset + 8
      if (chunkSize > 0x7fffffff || payloadStart + chunkSize > buffer.length) {
        throw new Error('Chunk berkas WebP rusak atau terpotong.')
      }

      if (fourCC === 'VP8X') {
        if (chunkSize < 10) {
          throw new Error('Chunk VP8X pada berkas WebP tidak valid.')
        }
        const width = 1 + buffer.readUIntLE(payloadStart + 4, 3)
        const height = 1 + buffer.readUIntLE(payloadStart + 7, 3)
        validateDimensions(width, height)
        return
      }

      if (fourCC === 'VP8L') {
        if (chunkSize < 5 || buffer[payloadStart] !== 0x2f) {
          throw new Error('Chunk VP8L pada berkas WebP tidak valid.')
        }
        const bits = buffer.readUInt32LE(payloadStart + 1)
        const width = (bits & 0x3fff) + 1
        const height = ((bits >>> 14) & 0x3fff) + 1
        validateDimensions(width, height)
        return
      }

      if (fourCC === 'VP8 ') {
        if (
          chunkSize < 10 ||
          buffer[payloadStart + 3] !== 0x9d ||
          buffer[payloadStart + 4] !== 0x01 ||
          buffer[payloadStart + 5] !== 0x2a
        ) {
          throw new Error('Chunk VP8 pada berkas WebP tidak valid.')
        }
        const width = buffer.readUInt16LE(payloadStart + 6) & 0x3fff
        const height = buffer.readUInt16LE(payloadStart + 8) & 0x3fff
        validateDimensions(width, height)
        return
      }

      offset = payloadStart + chunkSize + (chunkSize & 1)
    }
    throw new Error('Header dimensi WebP tidak ditemukan atau tidak valid.')
  }
}

export function stripJpegExif(buffer: Buffer): Buffer {
  if (!isJpegHeader(buffer)) {
    return buffer
  }

  const chunks: Buffer[] = [Buffer.from([0xff, 0xd8])]
  let offset = 2

  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) {
      throw new Error('Struktur marker berkas JPEG tidak valid.')
    }

    // Consume repeated 0xFF fill bytes before marker byte
    while (offset < buffer.length && buffer[offset] === 0xff) {
      offset++
    }

    if (offset >= buffer.length) {
      throw new Error('Berkas JPEG rusak atau terpotong.')
    }

    const marker = buffer[offset]
    offset++

    // Standalone markers without payload length:
    // RST0..RST7 (0xD0..0xD7), TEM (0x01), SOI (0xD8)
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0xd8) {
      chunks.push(Buffer.from([0xff, marker]))
      continue
    }

    // EOI (End of Image - 0xD9)
    if (marker === 0xd9) {
      chunks.push(Buffer.from([0xff, 0xd9]))
      break
    }

    // Byte stuffing outside scan data is invalid
    if (marker === 0x00 || offset + 2 > buffer.length) {
      throw new Error('Segmen berkas JPEG rusak atau terpotong.')
    }

    const length = buffer.readUInt16BE(offset)
    if (length < 2 || offset + length > buffer.length) {
      throw new Error('Panjang segmen berkas JPEG tidak valid.')
    }

    // SOS (Start of Scan - 0xDA): copy scan data up to EOI (0xFF 0xD9) when present
    if (marker === 0xda) {
      const scanStart = offset + length
      let eoiOffset = -1
      for (let i = scanStart; i < buffer.length - 1; i++) {
        if (buffer[i] === 0xff && buffer[i + 1] === 0xd9) {
          eoiOffset = i + 2
          break
        }
      }
      const endOffset = eoiOffset !== -1 ? eoiOffset : buffer.length
      chunks.push(Buffer.from([0xff, 0xda]))
      chunks.push(buffer.subarray(offset, endOffset))
      break
    }

    // Strip APP1..APP15 (except APP0 0xE0 and APP14 0xEE) and COM (0xFE)
    const isStrippableMetadata =
      (marker >= 0xe1 && marker <= 0xef && marker !== 0xee) || marker === 0xfe
    if (isStrippableMetadata) {
      offset += length
      continue
    }

    // Preserve structural markers (e.g. APP0 JFIF, APP14 Adobe, DQT, DHT, SOF*)
    chunks.push(Buffer.from([0xff, marker]))
    chunks.push(buffer.subarray(offset, offset + length))
    offset += length
  }

  return Buffer.concat(chunks)
}

export function stripPngMetadata(buffer: Buffer): Buffer {
  if (!isPngHeader(buffer)) {
    return buffer
  }

  const chunks: Buffer[] = [PNG_SIGNATURE]
  let offset = 8
  let sawIend = false

  while (offset < buffer.length) {
    if (offset + 8 > buffer.length) {
      throw new Error('Header chunk berkas PNG rusak atau terpotong.')
    }

    const length = buffer.readUInt32BE(offset)
    const chunkType = buffer.toString('ascii', offset + 4, offset + 8)
    const totalChunkLength = 4 + 4 + length + 4 // length + type + data + crc

    if (length > 0x7fffffff || offset + totalChunkLength > buffer.length) {
      throw new Error('Chunk berkas PNG rusak atau terpotong.')
    }

    if (PNG_STRIPPED_CHUNKS.has(chunkType)) {
      offset += totalChunkLength
      continue
    }

    chunks.push(buffer.subarray(offset, offset + totalChunkLength))
    offset += totalChunkLength

    if (chunkType === 'IEND') {
      sawIend = true
      break
    }
  }

  if (!sawIend) {
    throw new Error('Berkas PNG tidak lengkap (chunk IEND tidak ditemukan).')
  }

  return Buffer.concat(chunks)
}

export function stripWebpMetadata(buffer: Buffer): Buffer {
  if (!isWebpHeader(buffer)) {
    return buffer
  }

  const keptChunks: Buffer[] = [Buffer.from('WEBP', 'ascii')]
  let offset = 12

  while (offset < buffer.length) {
    if (offset + 8 > buffer.length) {
      throw new Error('Header chunk berkas WebP rusak atau terpotong.')
    }

    const fourCC = buffer.toString('ascii', offset, offset + 4)
    const chunkSize = buffer.readUInt32LE(offset + 4)
    const paddedSize = chunkSize + (chunkSize & 1)
    const totalChunkLength = 8 + chunkSize

    if (chunkSize > 0x7fffffff || offset + totalChunkLength > buffer.length) {
      throw new Error('Chunk berkas WebP rusak atau terpotong.')
    }

    const nextOffset = offset + 8 + paddedSize

    if (WEBP_STRIPPED_CHUNKS.has(fourCC)) {
      offset = Math.min(nextOffset, buffer.length)
      continue
    }

    const sliceEnd = Math.min(offset + 8 + paddedSize, buffer.length)
    let chunkCopy = buffer.subarray(offset, sliceEnd)

    if (fourCC === 'VP8X') {
      if (chunkSize < 10) {
        throw new Error('Chunk VP8X pada berkas WebP tidak valid.')
      }
      chunkCopy = Buffer.from(chunkCopy)
      chunkCopy[8] &= ~VP8X_METADATA_FLAGS_MASK
    }

    keptChunks.push(chunkCopy)
    if (paddedSize > chunkSize && sliceEnd === offset + totalChunkLength) {
      keptChunks.push(Buffer.from([0x00]))
    }

    offset = nextOffset
  }

  const body = Buffer.concat(keptChunks)
  const riffHeader = Buffer.alloc(8)
  riffHeader.write('RIFF', 0, 'ascii')
  riffHeader.writeUInt32LE(body.length, 4)

  return Buffer.concat([riffHeader, body])
}

export function stripImageMetadata(buffer: Buffer, mime: string): Buffer {
  if (mime === 'image/jpeg') {
    if (!isJpegHeader(buffer)) {
      throw new Error('Header berkas JPEG tidak valid.')
    }
    assertSafeImageDimensions(buffer, mime)
    return stripJpegExif(buffer)
  }
  if (mime === 'image/png') {
    if (!isPngHeader(buffer)) {
      throw new Error('Header berkas PNG tidak valid.')
    }
    assertSafeImageDimensions(buffer, mime)
    return stripPngMetadata(buffer)
  }
  if (mime === 'image/webp') {
    if (!isWebpHeader(buffer)) {
      throw new Error('Header berkas WebP tidak valid.')
    }
    assertSafeImageDimensions(buffer, mime)
    return stripWebpMetadata(buffer)
  }
  return buffer
}
