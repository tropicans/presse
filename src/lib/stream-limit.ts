export class PayloadTooLargeError extends Error {
  constructor(message = 'Ukuran payload melebihi batas maksimum') {
    super(message)
    this.name = 'PayloadTooLargeError'
  }
}

export async function readLimitedFormData(
  request: Request,
  maxBytes: number,
): Promise<FormData> {
  if (!request.body) {
    return request.formData()
  }

  let total = 0
  let overLimit = false

  const limiter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      total += chunk.byteLength
      if (total > maxBytes) {
        overLimit = true
        controller.error(new PayloadTooLargeError('Ukuran payload melebihi batas maksimum'))
        return
      }
      controller.enqueue(chunk)
    },
  })

  try {
    return await new Response(request.body.pipeThrough(limiter), {
      headers: request.headers,
    }).formData()
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      throw error
    }
    const cause = error && typeof error === 'object' && 'cause' in error
      ? (error as { cause?: unknown }).cause
      : undefined
    if (cause instanceof PayloadTooLargeError) {
      throw cause
    }
    if (overLimit) {
      throw new PayloadTooLargeError('Ukuran payload melebihi batas maksimum')
    }
    throw error
  }
}
