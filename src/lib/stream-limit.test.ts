import { describe, expect, it } from 'vitest'
import { PayloadTooLargeError, readLimitedFormData } from './stream-limit'

function buildMultipartChunks(
  fieldName: string,
  filename: string,
  content: Uint8Array,
  boundary: string,
  chunkSize = 1024,
): { stream: ReadableStream<Uint8Array>; contentType: string; totalBytes: number } {
  const encoder = new TextEncoder()
  const header = encoder.encode(
    `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\n` +
      'Content-Type: application/octet-stream\r\n\r\n',
  )
  const footer = encoder.encode(`\r\n--${boundary}--\r\n`)

  const full = new Uint8Array(header.byteLength + content.byteLength + footer.byteLength)
  full.set(header, 0)
  full.set(content, header.byteLength)
  full.set(footer, header.byteLength + content.byteLength)

  let offset = 0
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= full.byteLength) {
        controller.close()
        return
      }
      const end = Math.min(offset + chunkSize, full.byteLength)
      controller.enqueue(full.slice(offset, end))
      offset = end
    },
  })

  return {
    stream,
    contentType: `multipart/form-data; boundary=${boundary}`,
    totalBytes: full.byteLength,
  }
}

describe('readLimitedFormData', () => {
  it('parses under-limit multipart payload successfully', async () => {
    const payload = new TextEncoder().encode('hello multipart world')
    const { stream, contentType, totalBytes } = buildMultipartChunks(
      'file',
      'hello.txt',
      payload,
      '----test-boundary-ok',
      16,
    )

    const request = new Request('http://localhost:3456/api/public/files/upload', {
      method: 'POST',
      headers: {
        'content-type': contentType,
      },
      body: stream,
      duplex: 'half',
    } as RequestInit)

    expect(request.headers.get('content-length')).toBeNull()

    const formData = await readLimitedFormData(request, totalBytes)
    const entry = formData.get('file')
    expect(entry).toBeInstanceOf(File)
    const file = entry as File
    expect(file.name).toBe('hello.txt')
    expect(await file.text()).toBe('hello multipart world')
  })

  it('throws PayloadTooLargeError for chunked over-limit multipart without Content-Length', async () => {
    const payload = new Uint8Array(8192).fill(0x41)
    const { stream, contentType, totalBytes } = buildMultipartChunks(
      'file',
      'large.bin',
      payload,
      '----test-boundary-over',
      512,
    )

    const request = new Request('http://localhost:3456/api/public/files/upload', {
      method: 'POST',
      headers: {
        'content-type': contentType,
      },
      body: stream,
      duplex: 'half',
    } as RequestInit)

    expect(request.headers.get('content-length')).toBeNull()

    await expect(readLimitedFormData(request, totalBytes - 1)).rejects.toThrow(
      PayloadTooLargeError,
    )
  })

  it('does not misclassify malformed under-limit multipart bodies as PayloadTooLargeError', async () => {
    const invalidBody = new TextEncoder().encode('not-multipart-content')
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(invalidBody)
        controller.close()
      },
    })

    const request = new Request('http://localhost:3456/api/public/files/upload', {
      method: 'POST',
      headers: {
        'content-type': 'multipart/form-data; boundary=----missing-boundary',
      },
      body: stream,
      duplex: 'half',
    } as RequestInit)

    await expect(readLimitedFormData(request, 1024)).rejects.not.toThrow(
      PayloadTooLargeError,
    )
  })
})
