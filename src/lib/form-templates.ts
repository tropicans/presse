import type { FieldType, FormMode } from '@/lib/form-types'

export type FormTemplateId =
  | 'blank'
  | 'event_registration'
  | 'attendance_signature'
  | 'evaluation_survey'
  | 'quiz'

export interface FormTemplateOption {
  label: string
  isCorrect?: boolean
  points?: number
}

export interface FormTemplateField {
  label: string
  type: FieldType
  required: boolean
  placeholder?: string | null
  options?: FormTemplateOption[]
}

export interface FormTemplateDefinition {
  id: FormTemplateId
  name: string
  summary: string
  mode: FormMode
  description: string
  successMessage: string
  fields: FormTemplateField[]
}

export const FORM_TEMPLATES: readonly FormTemplateDefinition[] = [
  {
    id: 'blank',
    name: 'Kosong',
    summary: 'Mulai dari 1 pertanyaan dasar.',
    mode: 'STANDARD',
    description: '',
    successMessage: 'Terima kasih, tanggapan Anda berhasil dikirim.',
    fields: [
      {
        label: 'Pertanyaan 1',
        type: 'SHORT_TEXT',
        required: false,
        placeholder: 'Masukkan jawaban Anda',
      },
    ],
  },
  {
    id: 'event_registration',
    name: 'Pendaftaran Event',
    summary: 'Nama, email, WhatsApp, dan instansi.',
    mode: 'STANDARD',
    description: 'Silakan lengkapi data berikut untuk pendaftaran kegiatan.',
    successMessage: 'Terima kasih, pendaftaran Anda telah kami terima.',
    fields: [
      {
        label: 'Nama Lengkap',
        type: 'SHORT_TEXT',
        required: true,
        placeholder: 'Masukkan nama lengkap',
      },
      {
        label: 'Email',
        type: 'SHORT_TEXT',
        required: true,
        placeholder: 'nama@instansi.go.id',
      },
      {
        label: 'Nomor WhatsApp / Telepon',
        type: 'SHORT_TEXT',
        required: true,
        placeholder: '08xxxxxxxxxx',
      },
      {
        label: 'Instansi / Unit Kerja',
        type: 'SHORT_TEXT',
        required: true,
        placeholder: 'Masukkan asal instansi atau unit kerja',
      },
      {
        label: 'Catatan Tambahan',
        type: 'LONG_TEXT',
        required: false,
        placeholder: 'Tambahkan catatan bila diperlukan',
      },
    ],
  },
  {
    id: 'attendance_signature',
    name: 'Presensi + Tanda Tangan',
    summary: 'Daftar hadir lengkap dengan tanda tangan.',
    mode: 'STANDARD',
    description: 'Silakan isi daftar hadir kegiatan berikut dengan benar.',
    successMessage: 'Terima kasih, kehadiran Anda telah tercatat.',
    fields: [
      {
        label: 'Nama Lengkap',
        type: 'SHORT_TEXT',
        required: true,
        placeholder: 'Masukkan nama lengkap',
      },
      {
        label: 'Instansi / Unit Kerja',
        type: 'SHORT_TEXT',
        required: true,
        placeholder: 'Masukkan instansi atau unit kerja',
      },
      {
        label: 'Jabatan',
        type: 'SHORT_TEXT',
        required: true,
        placeholder: 'Masukkan jabatan Anda',
      },
      {
        label: 'Tanda Tangan',
        type: 'SIGNATURE',
        required: true,
        placeholder: null,
      },
    ],
  },
  {
    id: 'evaluation_survey',
    name: 'Survei Evaluasi',
    summary: 'Skala Likert 1–5 dan masukan peserta.',
    mode: 'STANDARD',
    description: 'Mohon berikan penilaian singkat Anda terhadap kegiatan ini.',
    successMessage: 'Terima kasih atas masukan dan evaluasi Anda.',
    fields: [
      {
        label: 'Secara keseluruhan, bagaimana kepuasan Anda terhadap kegiatan ini?',
        type: 'RADIO',
        required: true,
        options: [
          { label: '1 - Sangat Tidak Puas', isCorrect: false, points: 0 },
          { label: '2 - Tidak Puas', isCorrect: false, points: 0 },
          { label: '3 - Cukup', isCorrect: false, points: 0 },
          { label: '4 - Puas', isCorrect: false, points: 0 },
          { label: '5 - Sangat Puas', isCorrect: false, points: 0 },
        ],
      },
      {
        label: 'Apakah materi mudah dipahami dan relevan?',
        type: 'RADIO',
        required: true,
        options: [
          { label: '1 - Sangat Tidak Setuju', isCorrect: false, points: 0 },
          { label: '2 - Tidak Setuju', isCorrect: false, points: 0 },
          { label: '3 - Netral', isCorrect: false, points: 0 },
          { label: '4 - Setuju', isCorrect: false, points: 0 },
          { label: '5 - Sangat Setuju', isCorrect: false, points: 0 },
        ],
      },
      {
        label: 'Saran atau masukan untuk perbaikan berikutnya',
        type: 'LONG_TEXT',
        required: false,
        placeholder: 'Tuliskan saran Anda...',
      },
    ],
  },
  {
    id: 'quiz',
    name: 'Kuis',
    summary: 'Identitas peserta dan contoh soal berskor.',
    mode: 'QUIZ',
    description: 'Jawab seluruh pertanyaan kuis dengan teliti sebelum mengirim.',
    successMessage: 'Jawaban kuis Anda berhasil dikirim.',
    fields: [
      {
        label: 'Nama Lengkap',
        type: 'SHORT_TEXT',
        required: true,
        placeholder: 'Masukkan nama lengkap',
      },
      {
        label: 'Contoh Soal 1: Pilih jawaban yang benar',
        type: 'RADIO',
        required: true,
        options: [
          { label: 'Pilihan A (benar)', isCorrect: true, points: 10 },
          { label: 'Pilihan B', isCorrect: false, points: 0 },
          { label: 'Pilihan C', isCorrect: false, points: 0 },
        ],
      },
    ],
  },
] as const

const TEMPLATE_ID_SET = new Set<string>(FORM_TEMPLATES.map((template) => template.id))

export function isValidFormTemplateId(value: unknown): value is FormTemplateId {
  return typeof value === 'string' && TEMPLATE_ID_SET.has(value)
}

export function getFormTemplateById(id: FormTemplateId): FormTemplateDefinition {
  return FORM_TEMPLATES.find((template) => template.id === id) ?? FORM_TEMPLATES[0]
}
