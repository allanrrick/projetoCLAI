import { FileText } from 'lucide-react'
import { isDemo } from '../lib/api'

export function PdfButton({ tipo, id }: { tipo: string; id: number }) {
  const label = (
    <>
      <FileText size={16} />
      Abrir em PDF
    </>
  )
  return (
    <div className="document-action">
      {isDemo ? (
        <button
          type="button"
          className="button secondary"
          disabled
          title="Exportação indisponível na demonstração"
        >
          {label}
        </button>
      ) : (
        <a
          className="button secondary"
          href={`/documentos/${encodeURIComponent(tipo)}/${id}/pdf`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {label}
        </a>
      )}
    </div>
  )
}
