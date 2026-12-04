import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { formatDate, safeDocumentUrl } from '../lib/format'
import { useResource } from '../hooks/useResource'
import { Empty, Loading, Notice } from './common'
import { PdfButton } from './PdfButton'
import type { Aluno } from '../types'

export function DocumentosHistorico({ aluno }: { aluno: Aluno }) {
  const load = useCallback(
    (signal: AbortSignal) => api.perfilAluno(aluno.idAluno, signal),
    [aluno.idAluno],
  )
  const { data, loading, error, retry } = useResource(load)
  const documentos = data?.documentos ?? []

  return (
    <section
      className="panel"
      aria-label="Documentos no histórico"
      style={{ marginBottom: '1.25rem' }}
    >
      <div
        className="panel-heading"
        style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}
      >
        <div>
          <h2>
            Documentos registrados{' '}
            <span className="count-badge">{documentos.length}</span>
          </h2>
          <p>Relatórios, PEI, PEA, planos de ação e anexos de {aluno.nome}.</p>
        </div>
        <Link className="button secondary" to={`/alunos/${aluno.idAluno}`}>
          Ver perfil do aluno
        </Link>
      </div>
      {loading ? (
        <Loading />
      ) : error ? (
        <div className="panel-body">
          <Notice>{error}</Notice>
          <button className="button secondary" onClick={retry}>
            Tentar novamente
          </button>
        </div>
      ) : documentos.length === 0 ? (
        <Empty title="Nenhum documento registrado">
          Os documentos salvos para este aluno aparecerão aqui.
        </Empty>
      ) : (
        <ul className="profile-documents">
          {documentos.map((doc) => {
            const url = safeDocumentUrl(doc.url)
            const id = doc.idPdf ?? Number(doc.id.split('-').at(-1))
            const podeAbrirPdf =
              Number.isSafeInteger(id) &&
              id > 0 &&
              (doc.tipo !== 'anexo' || Boolean(doc.tipoPdf))
            return (
              <li key={doc.id}>
                <div>
                  <strong>{doc.nome}</strong>
                  <span>{formatDate(doc.data)}</span>
                </div>
                <div className="profile-actions">
                  {podeAbrirPdf ? (
                    <PdfButton tipo={doc.tipoPdf ?? doc.tipo} id={id} />
                  ) : url ? (
                    <a
                      className="button secondary"
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Abrir anexo
                    </a>
                  ) : (
                    <span>Arquivo indisponível</span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
