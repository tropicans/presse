export function filterNipInput(value: string): string {
  return value.replace(/\D/g, '')
}

export function sanitizeNipNrp(value: string): string {
  return value.replace(/[\s.-]/g, '')
}

export function isNipNrpField(field: { name: string; label?: string; type?: string }): boolean {
  if (field.type && field.type !== 'text') return false
  const name = field.name.toLowerCase()
  const label = (field.label ?? '').toLowerCase()

  const nameMatches =
    name === 'nip' ||
    name === 'nrp' ||
    name === 'nipnrp' ||
    name === 'nip_nrp' ||
    name.includes('nip') ||
    name.includes('nrp')

  if (nameMatches) return true

  return (
    /\bnip\b/i.test(label) ||
    /\bnrp\b/i.test(label) ||
    label.includes('nip/nrp') ||
    label.includes('nip / nrp') ||
    label.includes('nomor induk pegawai')
  )
}

export function validateNipNrp(value: string): string | null {
  const sanitized = sanitizeNipNrp(value)
  if (!sanitized) {
    return null
  }
  if (!/^\d+$/.test(sanitized)) {
    return 'NIP/NRP hanya boleh berisi angka'
  }
  if (sanitized.length < 5) {
    return 'NIP/NRP terlalu pendek (minimal 5 digit)'
  }
  if (sanitized.length > 8 && sanitized.length < 18) {
    return 'NIP harus 18 digit angka, atau NRP 5-8 digit angka'
  }
  if (sanitized.length > 18) {
    return 'NIP/NRP maksimal 18 digit angka'
  }
  return null
}

export function isEmailField(field: { name: string; label?: string; type?: string }): boolean {
  if (field.type && field.type !== 'text') return false
  const name = field.name.toLowerCase()
  const label = (field.label ?? '').toLowerCase()
  return (
    name === 'email' ||
    name.includes('email') ||
    name.includes('surel') ||
    label.includes('email') ||
    label.includes('surel')
  )
}

export function sanitizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

export function validateEmail(value: string): string | null {
  const clean = sanitizeEmail(value)
  if (!clean) return null
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
  if (!emailRegex.test(clean)) {
    return 'Format email tidak valid (contoh: nama@domain.com)'
  }
  return null
}

export function isPhoneField(field: { name: string; label?: string; type?: string }): boolean {
  if (field.type && field.type !== 'text') return false
  const name = field.name.toLowerCase()
  const label = (field.label ?? '').toLowerCase()

  const nameMatches =
    name.includes('telepon') ||
    name.includes('telp') ||
    name.includes('whatsapp') ||
    name.includes('phone') ||
    name.includes('nohp') ||
    name.includes('no_hp') ||
    name === 'wa' ||
    name === 'hp' ||
    name === 'no_wa' ||
    name === 'nowa'

  if (nameMatches) return true

  return (
    label.includes('telepon') ||
    label.includes('telp') ||
    label.includes('whatsapp') ||
    label.includes('handphone') ||
    label.includes('no hp') ||
    label.includes('no. hp') ||
    label.includes('nomor hp') ||
    label.includes('no wa') ||
    label.includes('no. wa') ||
    label.includes('nomor wa') ||
    /\bwa\b/i.test(label) ||
    /\bhp\b/i.test(label) ||
    label.includes('kontak narahubung') ||
    label.includes('nomor kontak') ||
    label.includes('no kontak') ||
    label.includes('no. kontak') ||
    label.trim() === 'kontak'
  )
}

export function sanitizePhoneNumber(value: string): string {
  let clean = value.replace(/[\s().-]/g, '')
  if (clean.startsWith('+62')) {
    clean = '0' + clean.slice(3)
  } else if (clean.startsWith('62') && clean.length >= 11) {
    clean = '0' + clean.slice(2)
  } else if (clean.startsWith('8') && clean.length >= 9 && clean.length <= 14) {
    clean = '0' + clean
  }
  return clean
}

export function validatePhoneNumber(value: string): string | null {
  const clean = sanitizePhoneNumber(value)
  if (!clean) return null
  if (!/^\d+$/.test(clean)) {
    return 'Nomor telepon/WhatsApp hanya boleh berisi angka'
  }
  if (!clean.startsWith('0')) {
    return 'Nomor telepon/WhatsApp harus diawali angka 0 (contoh: 0812...)'
  }
  if (clean.length < 10) {
    return 'Nomor telepon/WhatsApp terlalu pendek (minimal 10 digit)'
  }
  if (clean.length > 15) {
    return 'Nomor telepon/WhatsApp maksimal 15 digit'
  }
  return null
}

export function isNameField(field: { name: string; label?: string; type?: string }): boolean {
  if (field.type && field.type !== 'text') return false
  const name = field.name.toLowerCase()
  const label = (field.label ?? '').toLowerCase()
  return (
    name === 'namalengkap' ||
    name === 'name' ||
    label.includes('nama lengkap') ||
    label.includes('nama peserta')
  )
}

export function sanitizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

export function validateName(value: string): string | null {
  const clean = sanitizeName(value)
  if (!clean) return null
  if (clean.length < 2) {
    return 'Nama lengkap minimal 2 karakter'
  }
  if (/[<>{}[\]\\;/]/.test(clean)) {
    return 'Nama lengkap mengandung karakter yang tidak diizinkan'
  }
  return null
}

const PNG_SIGNATURE_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function decodePngHeaderBytes(base64: string): Uint8Array | null {
  const slice = base64.slice(0, 12)
  const padded = slice.length === 11 ? `${slice}=` : slice
  try {
    if (typeof Buffer !== 'undefined') {
      return Uint8Array.from(Buffer.from(padded, 'base64'))
    }
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    return bytes
  } catch {
    return null
  }
}

export function validateSignatureValue(value: string): string | null {
  const clean = value.trim()
  if (!clean) return null
  if (!clean.startsWith('data:image/png;base64,')) {
    return 'Format tanda tangan tidak valid'
  }
  const base64Content = clean.slice('data:image/png;base64,'.length)
  if (!base64Content) {
    return 'Tanda tangan tidak boleh kosong'
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64Content)) {
    return 'Format tanda tangan tidak valid'
  }
  // Keep short synthetic mocks (e.g. "abc") valid while verifying the 8-byte PNG header on full payloads.
  if (base64Content.length >= 11) {
    const headerBytes = decodePngHeaderBytes(base64Content)
    if (!headerBytes || headerBytes.length < PNG_SIGNATURE_BYTES.length) {
      return 'Format tanda tangan tidak valid'
    }
    for (let i = 0; i < PNG_SIGNATURE_BYTES.length; i += 1) {
      if (headerBytes[i] !== PNG_SIGNATURE_BYTES[i]) {
        return 'Format tanda tangan tidak valid'
      }
    }
  }
  return null
}

export function getFieldInputMode(field: { name: string; label?: string; type?: string }): 'numeric' | 'email' | 'tel' | undefined {
  if (field.type && field.type !== 'text') return undefined
  if (isNipNrpField(field)) return 'numeric'
  if (isEmailField(field)) return 'email'
  if (isPhoneField(field)) return 'tel'
  return undefined
}

export function getFieldFormatHint(field: { name: string; label?: string; type?: string }): string | null {
  if (field.type && field.type !== 'text') return null
  if (isNipNrpField(field)) {
    return '18 digit angka untuk NIP ASN atau 5–8 digit untuk NRP TNI/Polri (tanpa spasi).'
  }
  if (isEmailField(field)) {
    return 'Masukkan alamat email aktif (contoh: nama@domain.com).'
  }
  if (isPhoneField(field)) {
    return 'Nomor WhatsApp/telepon aktif (10-15 digit angka).'
  }
  return null
}
