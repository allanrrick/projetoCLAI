import { useState } from 'react'
import { FileText } from 'lucide-react'
import { api, isDemo } from '../lib/api'
import { Notice } from './common'

export function PdfButton({ tipo, id }: { tipo: string; id: number }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function openPdf() {
    if (pending) return
    const tab = window.open('about:blank', '_blank')
    if (tab) tab.opener = null
    setPending(true)
    setError('')
    try {
      const blob = await api.exportarPdf(tipo, id)
      const url = URL.createObjectURL(blob)
      if (tab && !tab.closed) {
        tab.location.replace(url)
        const cleanup = window.setInterval(() => {
          if (!tab.closed) return
          window.clearInterval(cleanup)
          URL.revokeObjectURL(url)
        }, 2000)
      } else {
        const link = document.createElement('a')
        link.href = url
        link.download = `clai-${tipo}-${id}.pdf`
        document.body.append(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 60000)
        setError('O navegador bloqueou a nova aba; o PDF foi baixado.')
      }
    } catch (reason) {
      if (tab && !tab.closed) tab.close()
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
        onClick={openPdf}
        disabled={pending || isDemo}
        title={isDemo ? 'Exportação indisponível na demonstração' : undefined}
      >
        <FileText size={16} />
        {pending ? 'Gerando PDF…' : 'Abrir em PDF'}
      </button>
      {error && <Notice>{error}</Notice>}
    </div>
  )
}
