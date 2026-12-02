import { useState } from 'react'
import { Download } from 'lucide-react'
import { api, isDemo } from '../lib/api'
import { Notice } from './common'

export function PdfButton({ tipo, id }: { tipo: string; id: number }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function download() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const blob = await api.exportarPdf(tipo, id)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `clai-${tipo}-${id}.pdf`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Não foi possível exportar o PDF.',
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <div className="document-action">
      <button
        type="button"
        className="button secondary"
        onClick={download}
        disabled={pending || isDemo}
        title={isDemo ? 'Exportação indisponível na demonstração' : undefined}
      >
        <Download size={16} />
        {pending ? 'Gerando PDF…' : 'Exportar PDF'}
      </button>
      {error && <Notice>{error}</Notice>}
    </div>
  )
}
