import { useCallback, useEffect, useState } from 'react'
import {
  CalendarDays,
  Clock3,
  FileText,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { formatDate, initials, safeDocumentUrl } from '../lib/format'
import { useResource } from '../hooks/useResource'
import { useHistoricoPaginado } from '../hooks/useHistoricoPaginado'
import { PdfButton } from '../components/PdfButton'
import { DocumentosHistorico } from '../components/DocumentosHistorico'
import { useAuth } from '../context'
import { Empty, Loading, Notice, PageTitle } from '../components/common'
import type { Aluno, Atendimento } from '../types'

export function Historico() {
  const [params, setParams] = useSearchParams()
  const { can } = useAuth()
  const [documentosRevision, setDocumentosRevision] = useState(0)
  const { data: alunos, loading, error, retry } = useResource(api.alunos)
  const aluno = alunos?.find(
      (item) => item.idAluno === Number(params.get('aluno')),
  )
  return (
      <>
        <PageTitle
            eyebrow="ACOMPANHAMENTO"
            title="Histórico do aluno"
            description="Consulte os atendimentos e documentos registrados para o estudante."
            action={
                can('atendimentos:cadastrar') && (
                    <Link
                        to={`/atendimentos/novo${aluno ? `?aluno=${aluno.idAluno}` : ''}`}
                        className="button primary"
                    >
                      <Plus size={19} />
                      Novo atendimento
                    </Link>
                )
            }
        />
        {loading ? (
            <Loading />
        ) : error ? (
            <>
              <Notice>{error}</Notice>
              <button className="button secondary" onClick={retry}>
                Tentar novamente
              </button>
            </>
        ) : (
            <>
              <section className="panel student-picker">
                <label htmlFor="aluno-historico">Selecione um aluno</label>
                <select
                    id="aluno-historico"
                    value={aluno?.idAluno || ''}
                    onChange={(event) =>
                        setParams(
                            event.target.value ? { aluno: event.target.value } : {},
                            { state: null },
                        )
                    }
                >
                  <option value="">Selecione para consultar o histórico</option>
                  {alunos?.map((item) => (
                      <option key={item.idAluno} value={item.idAluno}>
                        {item.nome} · {item.matricula}
                      </option>
                  ))}
                </select>
              </section>
              {aluno ? (
                <>
                  <DocumentosHistorico key={`documentos-${aluno.idAluno}-${documentosRevision}`} aluno={aluno} />
                  <StudentHistory
                    key={aluno.idAluno}
                    aluno={aluno}
                    onDocumentsChange={() => setDocumentosRevision((current) => current + 1)}
                  />
                </>
              ) : (
                  <section className="panel">
                    <Empty
                        title={
                          params.get('aluno')
                              ? 'Aluno não encontrado'
                              : 'Cada trajetória tem uma história'
                        }
                    >
                      Selecione um aluno para consultar seus atendimentos.
                    </Empty>
                  </section>
              )}
            </>
        )}
      </>
  )
}

function StudentHistory({ aluno, onDocumentsChange }: {
  aluno: Aluno
  onDocumentsChange: () => void
}) {
  const { can } = useAuth()
  const location = useLocation()
  const [sort, setSort] = useState<'asc' | 'desc'>('desc')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const invalidDates = Boolean(start && end && start > end)

  const [editing, setEditing] = useState<Atendimento | null>(null)
  const [editData, setEditData] = useState('')
  const [editHora, setEditHora] = useState('')
  const [editObservacoes, setEditObservacoes] = useState('')
  const [editArquivo, setEditArquivo] = useState<File | null>(null)
  const [removerDocumento, setRemoverDocumento] = useState(false)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    const timeout = window.setTimeout(
        () => setDebouncedQuery(query.trim()),
        300,
    )
    return () => window.clearTimeout(timeout)
  }, [query])

  const load = useCallback(
      (page: number, signal: AbortSignal) =>
          invalidDates
              ? Promise.resolve({
                content: [],
                number: 0,
                size: 20,
                totalElements: 0,
                last: true,
              })
              : api.historicoPaginado(
                  aluno.idAluno,
                  aluno.matricula,
                  { q: debouncedQuery, inicio: start, fim: end, ordem: sort },
                  page,
                  signal,
              ),
      [
        aluno.idAluno,
        aluno.matricula,
        debouncedQuery,
        start,
        end,
        sort,
        invalidDates,
      ],
  )

  const {
    items: atendimentos,
    total,
    loading,
    loadingMore,
    last,
    moreError,
    error,
    retry,
    loadMore,
  } = useHistoricoPaginado(load)

  const [success, setSuccess] = useState(
      location.state?.success as string | undefined,
  )
  const historyLoading = loading || query.trim() !== debouncedQuery
  const hasFilters = Boolean(debouncedQuery || start || end)

  function reset() {
    setQuery('')
    setDebouncedQuery('')
    setStart('')
    setEnd('')
    setSort('desc')
  }

  function openEdit(item: Atendimento) {
    setEditing(item)
    setEditData(item.data)
    setEditHora(item.hora.slice(0, 5))
    setEditObservacoes(item.observacoes)
    setEditArquivo(null)
    setRemoverDocumento(false)
    setActionError('')
    setSuccess(undefined)
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing || saving) return
    if (!editObservacoes.trim()) {
      setActionError('Informe as observações do atendimento.')
      return
    }
    setSaving(true)
    setActionError('')
    try {
      await api.atualizarAtendimento(editing.idAtendimento, {
        idAluno: aluno.idAluno,
        data: editData,
        hora: editHora,
        observacoes: editObservacoes.trim(),
        documento: editArquivo,
        removerDocumento,
      })
      setEditing(null)
      setSuccess('Atendimento atualizado com sucesso.')
      onDocumentsChange()
      retry()
    } catch (reason) {
      setActionError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível atualizar o atendimento.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(item: Atendimento) {
    if (
        !window.confirm(
            `Tem certeza de que deseja excluir o atendimento do dia ${formatDate(item.data)}?`,
        )
    ) {
      return
    }
    setActionError('')
    setSuccess(undefined)
    try {
      await api.excluirAtendimento(item.idAtendimento)
      setSuccess('Atendimento excluído com sucesso.')
      onDocumentsChange()
      retry()
    } catch (reason) {
      setActionError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível excluir o atendimento.',
      )
    }
  }

  return (
      <>
        {success && (
            <div className="dismissible">
              <Notice success>{success}</Notice>
              <button className="text-button" onClick={() => setSuccess(undefined)}>
                Fechar
              </button>
            </div>
        )}
        {actionError && <Notice>{actionError}</Notice>}
        <section className="panel">
          <div className="student-summary">
            <span className="avatar large">{initials(aluno.nome)}</span>
            <div>
              <h2>{aluno.nome}</h2>
              <p>
                {aluno.matricula} <span>·</span> {aluno.curso}
              </p>
            </div>
            <span
                className={`status-pill ${aluno.ativo ? 'active' : 'inactive'}`}
            >
            <span />
              {aluno.ativo ? 'Ativo' : 'Inativo'}
          </span>
          </div>
          <div className="history-filters">
            <div className="search-field">
              <label htmlFor="busca-historico" className="sr-only">
                Buscar no histórico
              </label>
              <Search size={18} aria-hidden="true" />
              <input
                  id="busca-historico"
                  value={query}
                  placeholder="Buscar nas observações, profissional ou anexos"
                  onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <div className="date-filters">
              <div className="field">
                <label htmlFor="inicio">De</label>
                <input
                    id="inicio"
                    type="date"
                    value={start}
                    aria-invalid={invalidDates || undefined}
                    aria-describedby={
                      invalidDates ? 'historico-periodo-erro' : undefined
                    }
                    onChange={(event) => setStart(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="fim">Até</label>
                <input
                    id="fim"
                    type="date"
                    value={end}
                    min={start || undefined}
                    aria-invalid={invalidDates || undefined}
                    aria-describedby={
                      invalidDates ? 'historico-periodo-erro' : undefined
                    }
                    onChange={(event) => setEnd(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="ordem">Ordenação</label>
                <select
                    id="ordem"
                    value={sort}
                    onChange={(event) =>
                        setSort(event.target.value === 'asc' ? 'asc' : 'desc')
                    }
                >
                  <option value="desc">Mais recentes primeiro</option>
                  <option value="asc">Mais antigos primeiro</option>
                </select>
              </div>
              {(query || start || end || sort !== 'desc') && (
                  <button className="text-button" onClick={reset}>
                    Limpar filtros
                  </button>
              )}
            </div>
          </div>
          {invalidDates && (
              <Notice>
            <span id="historico-periodo-erro">
              A data final deve ser igual ou posterior à data inicial.
            </span>
              </Notice>
          )}
          <p className="result-count" aria-live="polite" aria-atomic="true">
            {!historyLoading && !error && !invalidDates && (
                <>
                  {total}{' '}
                  {total === 1
                      ? 'atendimento encontrado'
                      : 'atendimentos encontrados'}
                </>
            )}
          </p>
          {invalidDates ? null : historyLoading ? (
              <Loading />
          ) : error ? (
              <div className="panel-body">
                <Notice>{error}</Notice>
                <button className="button secondary" onClick={retry}>
                  Tentar novamente
                </button>
              </div>
          ) : atendimentos.length === 0 ? (
              <Empty
                  title={
                    hasFilters
                        ? 'Nenhum atendimento encontrado'
                        : 'Ainda não há atendimentos para este aluno'
                  }
              >
                {hasFilters
                    ? 'Ajuste a busca ou o período selecionado.'
                    : 'Os atendimentos registrados aparecerão aqui.'}
              </Empty>
          ) : (
              <>
                <ol className="timeline">
                  {atendimentos.map((item) => (
                      <li key={item.idAtendimento}>
                  <span className="timeline-dot">
                    <CalendarDays size={17} />
                  </span>
                        <article>
                          <div className="timeline-header">
                            <h3>{formatDate(item.data)}</h3>
                            <div className="row-actions">
                        <span>
                          <Clock3 size={14} />
                          {item.hora.slice(0, 5)}
                        </span>
                              {can('atendimentos:cadastrar') && (
                                  <>
                                    <button
                                        type="button"
                                        className="row-action"
                                        aria-label="Editar atendimento"
                                        title="Editar atendimento"
                                        onClick={() => openEdit(item)}
                                    >
                                      <Pencil size={15} />
                                    </button>
                                    <button
                                        type="button"
                                        className="row-action danger-action"
                                        aria-label="Excluir atendimento"
                                        title="Excluir atendimento"
                                        onClick={() => void handleDelete(item)}
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </>
                              )}
                            </div>
                          </div>
                          <p className="professional">
                            Registrado por {item.profissional}
                          </p>
                          <p className="observations">{item.observacoes}</p>
                          <PdfButton tipo="atendimento" id={item.idAtendimento} />
                          {item.documentos.length > 0 && (
                              <ul className="attachments">
                                {item.documentos.map((doc) => {
                                  const href = safeDocumentUrl(doc.url)
                                  return (
                                      <li key={doc.id}>
                                        <FileText size={16} />
                                        {href ? (
                                            <a
                                                href={href}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                            >
                                              {doc.nome}
                                            </a>
                                        ) : (
                                            <span>{doc.nome}</span>
                                        )}
                                      </li>
                                  )
                                })}
                              </ul>
                          )}
                        </article>
                      </li>
                  ))}
                </ol>
                {moreError && <Notice>{moreError}</Notice>}
                {!last && (
                    <button
                        className="button secondary"
                        disabled={loadingMore}
                        onClick={loadMore}
                    >
                      {loadingMore ? 'Carregando…' : 'Carregar mais atendimentos'}
                    </button>
                )}
              </>
          )}
        </section>

        {editing && (
            <div
                className="modal-backdrop"
                role="presentation"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget && !saving)
                    setEditing(null)
                }}
            >
              <section
                  className="edit-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="edit-atendimento-title"
              >
                <header className="edit-modal-heading">
                  <div>
                    <p className="eyebrow">ACOMPANHAMENTO</p>
                    <h2 id="edit-atendimento-title">Editar atendimento</h2>
                    <p>Atualize os dados do atendimento de {aluno.nome}.</p>
                  </div>
                  <button
                      type="button"
                      className="icon-button"
                      aria-label="Fechar formulário"
                      disabled={saving}
                      onClick={() => setEditing(null)}
                  >
                    <X size={20} />
                  </button>
                </header>
                <form onSubmit={saveEdit}>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="edit-atend-data">Data *</label>
                      <input
                          id="edit-atend-data"
                          type="date"
                          required
                          value={editData}
                          onChange={(event) => setEditData(event.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="edit-atend-hora">Horário *</label>
                      <input
                          id="edit-atend-hora"
                          type="time"
                          required
                          value={editHora}
                          onChange={(event) => setEditHora(event.target.value)}
                      />
                    </div>
                    <div className="field full">
                      <label htmlFor="edit-atend-obs">Observações *</label>
                      <textarea
                          id="edit-atend-obs"
                          rows={5}
                          required
                          value={editObservacoes}
                          onChange={(event) => setEditObservacoes(event.target.value)}
                      />
                    </div>
                    {editing.documentos.length > 0 && !removerDocumento && (
                        <div className="field full">
                          <label>Anexo atual</label>
                          <div className="row-actions">
                            <span>{editing.documentos[0].nome}</span>
                            <button
                                type="button"
                                className="text-button"
                                onClick={() => {
                                  setRemoverDocumento(true)
                                  setEditArquivo(null)
                                }}
                            >
                              Remover anexo
                            </button>
                          </div>
                        </div>
                    )}
                    <div className="field full">
                      <label htmlFor="edit-atend-doc">
                        {editing.documentos.length > 0 && !removerDocumento
                            ? 'Substituir documento (opcional)'
                            : 'Anexar documento (opcional)'}
                      </label>
                      <input
                          id="edit-atend-doc"
                          type="file"
                          accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                          onChange={(event) => {
                            const file = event.target.files?.[0] || null
                            setEditArquivo(file)
                            if (file) setRemoverDocumento(false)
                          }}
                      />
                    </div>
                  </div>
                  <div className="form-actions">
                    <button
                        type="button"
                        className="button secondary"
                        disabled={saving}
                        onClick={() => setEditing(null)}
                    >
                      Cancelar
                    </button>
                    <button
                        type="submit"
                        className="button primary"
                        disabled={saving}
                    >
                      {saving && <LoaderCircle size={17} className="spin" />}
                      {saving ? 'Salvando…' : 'Salvar alterações'}
                    </button>
                  </div>
                </form>
              </section>
            </div>
        )}
      </>
  )
}
