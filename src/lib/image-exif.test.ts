import { describe, expect, it } from 'vitest'
import {
  assertSafeImageDimensions,
  MAX_IMAGE_DIMENSION,
  stripImageMetadata,
  stripJpegExif,
  stripPngMetadata,
  stripWebpMetadata,
} from './image-exif'

function makePngChunk(type: string, data: Buffer): Buffer {
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function makePng(width: number, height: number, extraChunks: Buffer[] = []): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdrData = Buffer.alloc(13)
  ihdrData.writeUInt32BE(width, 0)
  ihdrData.writeUInt32BE(height, 4)
  const ihdr = makePngChunk('IHDR', ihdrData)
  const idat = makePngChunk('IDAT', Buffer.from([0x78, 0x9c, 0x01, 0x00]))
  const iend = makePngChunk('IEND', Buffer.alloc(0))
  return Buffer.concat([signature, ihdr, ...extraChunks, idat, iend])
}

function makeRiffChunk(fourCC: string, data: Buffer): Buffer {
  const header = Buffer.alloc(8)
  header.write(fourCC, 0, 'ascii')
  header.writeUInt32LE(data.length, 4)
  const pad = data.length & 1 ? Buffer.from([0x00]) : Buffer.alloc(0)
  return Buffer.concat([header, data, pad])
}

function makeWebp(chunks: Buffer[]): Buffer {
  const body = Buffer.concat([Buffer.from('WEBP', 'ascii'), ...chunks])
  const header = Buffer.alloc(8)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(body.length, 4)
  return Buffer.concat([header, body])
}

function makeJpegWithSof(width: number, height: number): Buffer {
  const soi = Buffer.from([0xff, 0xd8])
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x07, 0x4a, 0x46, 0x49, 0x46, 0x00])
  const sof0 = Buffer.alloc(11)
  sof0[0] = 0xff
  sof0[1] = 0xc0
  sof0.writeUInt16BE(9, 2)
  sof0[4] = 8
  sof0.writeUInt16BE(height, 5)
  sof0.writeUInt16BE(width, 7)
  sof0[9] = 1
  sof0[10] = 0
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x03, 0x00, 0xff, 0xd9])
  return Buffer.concat([soi, app0, sof0, sos])
}

describe('Image Metadata Stripping (FILE-27)', () => {
  describe('stripJpegExif', () => {
    it('strips APP1 (Exif/GPS) marker segment from JPEG', () => {
      const soi = Buffer.from([0xff, 0xd8])
      const app1 = Buffer.concat([
        Buffer.from([0xff, 0xe1, 0x00, 0x08]),
        Buffer.from('Exif\0\0'),
      ])
      const dqt = Buffer.from([0xff, 0xdb, 0x00, 0x05, 0x01, 0x02, 0x03])
      const sos = Buffer.from([0xff, 0xda, 0x00, 0x03, 0x00, 0xff, 0xd9])

      const rawJpeg = Buffer.concat([soi, app1, dqt, sos])
      expect(rawJpeg.includes(Buffer.from('Exif'))).toBe(true)

      const cleaned = stripJpegExif(rawJpeg)
      expect(cleaned.includes(Buffer.from('Exif'))).toBe(false)
      expect(cleaned.includes(dqt)).toBe(true)
      expect(cleaned.length).toBe(rawJpeg.length - app1.length)
    })

    it('handles repeated 0xFF fill bytes, strips APP2/APP13/COM, keeps APP0/APP14, and truncates after EOI', () => {
      const soi = Buffer.from([0xff, 0xd8])
      const app0 = Buffer.concat([Buffer.from([0xff, 0xff, 0xe0, 0x00, 0x06]), Buffer.from('JFIF')])
      const app2 = Buffer.concat([Buffer.from([0xff, 0xe2, 0x00, 0x06]), Buffer.from('ICCP')])
      const app13 = Buffer.concat([Buffer.from([0xff, 0xeD, 0x00, 0x06]), Buffer.from('IPTC')])
      const app14 = Buffer.concat([Buffer.from([0xff, 0xee, 0x00, 0x06]), Buffer.from('Adob')])
      const com = Buffer.concat([Buffer.from([0xff, 0xfe, 0x00, 0x06]), Buffer.from('NOTE')])
      const sos = Buffer.from([0xff, 0xda, 0x00, 0x03, 0x00, 0xff, 0xd9])
      const trailing = Buffer.from('TRAILING_POLYGLOT')

      const raw = Buffer.concat([soi, app0, app2, app13, app14, com, sos, trailing])
      const cleaned = stripJpegExif(raw)

      expect(cleaned.includes(Buffer.from('JFIF'))).toBe(true)
      expect(cleaned.includes(Buffer.from('Adob'))).toBe(true)
      expect(cleaned.includes(Buffer.from('ICCP'))).toBe(false)
      expect(cleaned.includes(Buffer.from('IPTC'))).toBe(false)
      expect(cleaned.includes(Buffer.from('NOTE'))).toBe(false)
      expect(cleaned.includes(trailing)).toBe(false)
      expect(cleaned.subarray(cleaned.length - 2)).toEqual(Buffer.from([0xff, 0xd9]))
    })

    it('returns buffer unchanged if not a valid JPEG', () => {
      const notJpeg = Buffer.from('hello world not a jpeg')
      expect(stripJpegExif(notJpeg)).toEqual(notJpeg)
    })
  })

  describe('stripPngMetadata', () => {
    it('strips eXIf, tEXt, iCCP, tIME, and pHYs chunks from PNG', () => {
      const rawPng = makePng(100, 100, [
        makePngChunk('eXIf', Buffer.from('GPSLatitude: -6.2088, Longitude: 106.8456')),
        makePngChunk('tEXt', Buffer.from('Author\0Secret Admin')),
        makePngChunk('tIME', Buffer.alloc(7)),
        makePngChunk('iCCP', Buffer.from('profile')),
        makePngChunk('pHYs', Buffer.alloc(9)),
      ])

      const cleaned = stripPngMetadata(rawPng)
      expect(cleaned.includes(Buffer.from('GPSLatitude'))).toBe(false)
      expect(cleaned.includes(Buffer.from('Secret Admin'))).toBe(false)
      expect(cleaned.includes(Buffer.from('tIME'))).toBe(false)
      expect(cleaned.includes(Buffer.from('iCCP'))).toBe(false)
      expect(cleaned.includes(Buffer.from('pHYs'))).toBe(false)
      expect(cleaned.includes(Buffer.from('IHDR'))).toBe(true)
      expect(cleaned.includes(Buffer.from('IDAT'))).toBe(true)
      expect(cleaned.includes(Buffer.from('IEND'))).toBe(true)
    })

    it('returns buffer unchanged if not a valid PNG', () => {
      const notPng = Buffer.from('plain text file')
      expect(stripPngMetadata(notPng)).toEqual(notPng)
    })
  })

  describe('stripWebpMetadata', () => {
    it('removes EXIF, XMP , and ICCP chunks and clears VP8X flags while updating RIFF size', () => {
      const vp8xData = Buffer.alloc(10)
      vp8xData[0] = 0x20 | 0x10 | 0x08 | 0x04 | 0x02 // I | L | E | X | A
      vp8xData.writeUIntLE(15, 4, 3) // width = 16
      vp8xData.writeUIntLE(15, 7, 3) // height = 16

      const rawWebp = makeWebp([
        makeRiffChunk('VP8X', vp8xData),
        makeRiffChunk('ICCP', Buffer.from('icc-data')),
        makeRiffChunk('EXIF', Buffer.from('exif-gps')),
        makeRiffChunk('XMP ', Buffer.from('<xmp/>')),
        makeRiffChunk('VP8 ', Buffer.from([0x00, 0x00, 0x00, 0x9d, 0x01, 0x2a, 0x10, 0x00, 0x10, 0x00])),
      ])

      const cleaned = stripWebpMetadata(rawWebp)
      expect(cleaned.toString('ascii', 0, 4)).toBe('RIFF')
      expect(cleaned.toString('ascii', 8, 12)).toBe('WEBP')
      expect(cleaned.readUInt32LE(4)).toBe(cleaned.length - 8)
      expect(cleaned.includes(Buffer.from('exif-gps'))).toBe(false)
      expect(cleaned.includes(Buffer.from('<xmp/>'))).toBe(false)
      expect(cleaned.includes(Buffer.from('icc-data'))).toBe(false)
      expect(cleaned.includes(Buffer.from('VP8 '))).toBe(true)
      // VP8X flag byte at offset 12 + 8 = 20 should clear I(0x20), E(0x08), X(0x04) and keep L(0x10), A(0x02)
      expect(cleaned[20]).toBe(0x10 | 0x02)
    })
  })

  describe('assertSafeImageDimensions', () => {
    it('rejects oversized PNG, JPEG, and WebP images', () => {
      expect(() => assertSafeImageDimensions(makePng(MAX_IMAGE_DIMENSION + 1, 10), 'image/png')).toThrow()
      expect(() => assertSafeImageDimensions(makePng(9000, 9000), 'image/png')).toThrow()
      expect(() => assertSafeImageDimensions(makeJpegWithSof(9000, 9000), 'image/jpeg')).toThrow()

      const vp8x = Buffer.alloc(10)
      vp8x.writeUIntLE(MAX_IMAGE_DIMENSION, 4, 3) // width = MAX_IMAGE_DIMENSION + 1
      vp8x.writeUIntLE(10, 7, 3)
      expect(() => assertSafeImageDimensions(makeWebp([makeRiffChunk('VP8X', vp8x)]), 'image/webp')).toThrow()
    })
  })

  describe('stripImageMetadata dispatcher', () => {
    it('leaves PDF untouched', () => {
      const pdf = Buffer.from('%PDF-1.4 sample pdf content')
      expect(stripImageMetadata(pdf, 'application/pdf')).toEqual(pdf)
    })

    it('fails closed on malformed or truncated image buffers', () => {
      const truncatedPng = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      ])
      expect(() => stripImageMetadata(truncatedPng, 'image/png')).toThrow()
      expect(() => stripImageMetadata(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00]), 'image/jpeg')).toThrow()
      expect(() => stripImageMetadata(Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 '), 'image/webp')).toThrow()
    })

    it('dispatches valid WebP buffers through stripWebpMetadata', () => {
      const vp8 = Buffer.from([0x00, 0x00, 0x00, 0x9d, 0x01, 0x2a, 0x10, 0x00, 0x10, 0x00])
      const rawWebp = makeWebp([
        makeRiffChunk('EXIF', Buffer.from('secret')),
        makeRiffChunk('VP8 ', vp8),
      ])
      const cleaned = stripImageMetadata(rawWebp, 'image/webp')
      expect(cleaned.includes(Buffer.from('secret'))).toBe(false)
    })
  })
})
