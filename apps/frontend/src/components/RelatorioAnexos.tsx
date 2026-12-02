import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { Documento } from '../types'
import { api } from '../lib/api'
import { safeDocumentUrl } from '../lib/format'
import { Notice } from './common'

export function RelatorioAnexos({
                                  id,
                                  documentos = [],
                                  onUpdate,
                                }: {
  id: number
  documentos?: Documento[]
  onUpdate: (docs: Documento[]) => void
}) {
  const [files, setFiles] = useState<File[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [inputKey, setInputKey] = useState(0)

  async function upload() {
    if (!files.length || pending) return
    if (
        files.length > 5 ||
        files.some(
            (file) =>
                file.size > 10 * 1024 * 1024 ||
                file.size === 0 ||
                !['application/pdf', 'image/png', 'image/jpeg'].includes(file.type),
        )
    ) {
      setError(
          'Envie até 5 arquivos PDF, PNG ou JPEG, não vazios e com até 10 MB cada.',
      )
      return
    }
    setPending(true)
    setError('')
    setSuccess('')
    try {
      const docs = await api.anexarRelatorio(id, files)
      onUpdate([...documentos, ...docs])
      setFiles([])
      setInputKey((value) => value + 1)
      setSuccess('Documentos anexados ao relatório.')
    } catch (reason) {
      setError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível anexar os documentos.',
      )
    } finally {
      setPending(false)
    }
  }

  async function removerAnexo(doc: Documento) {
    if (!window.confirm(`Deseja remover o anexo "${doc.nome}"?`)) return
    setError('')
    setSuccess('')
    try {
      await api.excluirAnexoRelatorio(id, doc.id)
      onUpdate(documentos.filter((d) => d.id !== doc.id))
      setSuccess('Anexo removido.')
    } catch (reason) {
      setError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível remover o anexo.',
      )
    }
  }

  return (
      <section
          className="report-attachments"
          aria-label={`Documentos para assinatura do relatório ${id}`}
      >
        <h4>Documentos para assinatura</h4>
        {documentos.length > 0 ? (
            <ul className="attachments">
              {documentos.map((doc) => {
                const url = safeDocumentUrl(doc.url)
                return (
                    <li key={doc.id}>
                      {url ? (
                          <a href={url} target="_blank" rel="noopener noreferrer">
                            {doc.nome}
                          </a>
                      ) : (
                          doc.nome
                      )}
                      <button
                          type="button"
                          className="icon-button"
                          aria-label={`Remover anexo ${doc.nome}`}
                          title="Remover anexo"
                          onClick={() => void removerAnexo(doc)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </li>
                )
              })}
            </ul>
        ) : (
            <p>Nenhum documento anexado.</p>
        )}
        <label htmlFor={`anexos-${id}`}>
          Anexar documentos (até 5 PDF, PNG ou JPEG de 10 MB por envio)
        </label>
        <input
            key={inputKey}
            id={`anexos-${id}`}
            type="file"
            accept="application/pdf,image/png,image/jpeg"
            multiple
            disabled={pending}
            onChange={(event) => {
              setFiles(Array.from(event.target.files || []))
              setError('')
              setSuccess('')
            }}
        />
        <button
            type="button"
            className="button secondary"
            onClick={upload}
            disabled={pending || !files.length}
        >
          {pending ? 'Enviando…' : 'Enviar documentos'}
        </button>
        {error && <Notice>{error}</Notice>}
        {success && <Notice success>{success}</Notice>}
      </section>
  )
}