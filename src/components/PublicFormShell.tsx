'use client'

import Image from 'next/image'
import AttendanceForm from '@/components/AttendanceForm'
import FormDescription from '@/components/FormDescription'
import FormLogo from '@/components/FormLogo'
import type { PublicFormDefinition } from '@/lib/forms'

interface PublicFormShellProps {
  form: PublicFormDefinition
}

export default function PublicFormShell({ form }: PublicFormShellProps) {
  return (
    <div className="page-wrapper public-ledger-page">
      <main className="form-card public-ledger-card">
        <div className="form-header public-ledger-header">
          <Image
            src="/garuda.png"
            alt="Garuda Pancasila"
            width={52}
            height={52}
            className="header-logo public-ledger-logo"
            priority
          />
          <h1 className="header-title">{form.title}</h1>
          <FormDescription
            description={form.description}
            fallback="Lengkapi form berikut dengan data yang benar sebelum dikirim."
            className="header-subtitle"
            variant="public"
          />
        </div>
        <div className="form-body public-ledger-body">
          <AttendanceForm form={form} />
        </div>
        <footer className="editorial-powered-footer">
          <FormLogo size={16} monochrome />
          <span>Powered by <strong>Form</strong></span>
        </footer>
      </main>
    </div>
  )
}
