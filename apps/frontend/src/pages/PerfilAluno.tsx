import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
    BookOpenCheck,
    ClipboardCheck,
    Eye,
    FileCheck2,
    FileSpreadsheet,
    FileText,
    History,
    Paperclip,
    Pencil,
    Plus,
    X,
} from 'lucide-react'
import { useAuth } from '../context'
import { useResource } from '../hooks/useResource'
import { api } from '../lib/api'
import { formatDate, safeDocumentUrl } from '../lib/format'
import { Empty, Loading, Notice, PageTitle } from '../components/common'
import { PdfButton } from '../components/PdfButton'
import type {
    Aluno,
    DocumentoAluno,
    Pea,
    Pei,
    PlanoAcao,
    RelatorioAcompanhamento,
} from '../types'

type DocumentoDetalhado =
    | { kind: 'pei'; title: string; data: Pei }
    | { kind: 'pea'; title: string; data: Pea }
    | { kind: 'plano'; title: string; data: PlanoAcao }
    | { kind: 'relatorio'; title: string; data: RelatorioAcompanhamento }

const TIPO_CONFIG: Record<
    DocumentoAluno['tipo'],
    { label: string; bg: string; color: string; Icon: typeof FileText }
> = {
    pei: {
        label: 'PEI',
        bg: '#ecfdf5',
        color: '#15803d',
        Icon: BookOpenCheck,
    },
    pea: {
        label: 'PEA',
        bg: '#eff6ff',
        color: '#1d4ed8',
        Icon: FileSpreadsheet,
    },
    plano: {
        label: 'Plano de Ação',
        bg: '#fef3c7',
        color: '#b45309',
        Icon: ClipboardCheck,
    },
    relatorio: {
        label: 'Relatório',
        bg: '#f3e8ff',
        color: '#7e22ce',
        Icon: FileCheck2,
    },
    anexo: {
        label: 'Anexo',
        bg: '#f1f5f9',
        color: '#475569',
        Icon: Paperclip,
    },
}

function DetailBlock({ label, value }: { label: string; value: string }) {
    return (
        <div
            style={{
                padding: '0.95rem 1.1rem',
                borderRadius: '12px',
                border: '1px solid rgba(15, 23, 42, 0.08)',
                background: '#ffffff',
            }}
        >
      <span
          style={{
              display: 'block',
              fontSize: '0.8rem',
              fontWeight: 700,
              color: '#1e293b',
              marginBottom: '0.35rem',
          }}
      >
        {label}
      </span>
            <p
                style={{
                    margin: 0,
                    fontSize: '0.93rem',
                    lineHeight: 1.55,
                    color: '#334155',
                    whiteSpace: 'pre-wrap',
                }}
            >
                {value}
            </p>
        </div>
    )
}

export function PerfilAluno() {
    const { id } = useParams()
    const { can } = useAuth()
    const load = useCallback(
        (signal: AbortSignal) => api.perfilAluno(Number(id), signal),
        [id],
    )
    const { data: perfil, loading, error, retry } = useResource(load)
    const [tipo, setTipo] = useState('')

    const [viewingDoc, setViewingDoc] = useState<DocumentoDetalhado | null>(null)
    const [loadingModal, setLoadingModal] = useState(false)
    const [modalError, setModalError] = useState('')

    const aluno = perfil?.aluno
    const documentos =
        perfil?.documentos.filter((doc) => !tipo || doc.tipo === tipo) || []

    function editLinkFor(doc: DocumentoAluno, currentAluno: Aluno): string | null {
        const docId = Number(doc.id.split('-').at(-1))
        switch (doc.tipo) {
            case 'relatorio':
                return `/relatorios?aluno=${currentAluno.idAluno}&editar=${docId}`
            case 'pei':
                return `/pei?matricula=${encodeURIComponent(currentAluno.matricula)}&editar=${docId}`
            case 'pea':
                return `/pea?matricula=${encodeURIComponent(currentAluno.matricula)}&editar=${docId}`
            case 'plano':
                return `/planos-acao?aluno=${currentAluno.idAluno}&editar=${docId}`
            default:
                return null
        }
    }

    async function openVisualizar(doc: DocumentoAluno, currentAluno: Aluno) {
        const docId = Number(doc.id.split('-').at(-1))
        if (!docId || doc.tipo === 'anexo') return

        setLoadingModal(true)
        setModalError('')
        setViewingDoc(null)

        try {
            if (doc.tipo === 'pei') {
                const lista = await api.peis(currentAluno.matricula)
                const encontrado = lista.find((item) => item.id === docId)
                if (!encontrado) throw new Error('PEI não encontrado.')
                setViewingDoc({ kind: 'pei', title: doc.nome, data: encontrado })
            } else if (doc.tipo === 'pea') {
                const lista = await api.peas(currentAluno.matricula)
                const encontrado = lista.find((item) => item.id === docId)
                if (!encontrado) throw new Error('PEA não encontrado.')
                setViewingDoc({ kind: 'pea', title: doc.nome, data: encontrado })
            } else if (doc.tipo === 'plano') {
                const lista = await api.planosAcao(currentAluno.idAluno)
                const encontrado = lista.find((item) => item.idPlano === docId)
                if (!encontrado) throw new Error('Plano de ação não encontrado.')
                setViewingDoc({ kind: 'plano', title: doc.nome, data: encontrado })
            } else if (doc.tipo === 'relatorio') {
                const lista = await api.relatorios()
                const encontrado = lista.find((item) => item.id === docId)
                if (!encontrado) throw new Error('Relatório não encontrado.')
                setViewingDoc({ kind: 'relatorio', title: doc.nome, data: encontrado })
            }
        } catch (reason) {
            setModalError(
                reason instanceof Error
                    ? reason.message
                    : 'Não foi possível carregar as especificações do documento.',
            )
        } finally {
            setLoadingModal(false)
        }
    }

    return (
        <>
            <PageTitle
                eyebrow="ACOMPANHAMENTO"
                title={aluno ? aluno.nome : 'Perfil do aluno'}
                description="Informações, atendimentos e documentos do estudante."
                action={
                    <Link className="button secondary" to="/alunos">
                        Voltar aos alunos
                    </Link>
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
            ) : aluno && perfil ? (
                <>
                    <section className="panel profile-details">
                        <h2>Dados do aluno</h2>
                        <dl className="profile-grid">
                            <div>
                                <dt>Matrícula</dt>
                                <dd>{aluno.matricula}</dd>
                            </div>
                            <div>
                                <dt>Curso</dt>
                                <dd>{aluno.curso}</dd>
                            </div>
                            <div>
                                <dt>E-mail</dt>
                                <dd>{aluno.email || 'Não informado'}</dd>
                            </div>
                            <div>
                                <dt>Situação</dt>
                                <dd>{aluno.ativo ? 'Ativo' : 'Inativo'}</dd>
                            </div>
                        </dl>
                        <div className="profile-metrics" aria-label="Indicadores do aluno">
                            <div>
                                <History size={20} />
                                <strong>{perfil.totalAtendimentos}</strong>
                                <span>Atendimentos</span>
                            </div>
                            <div>
                                <FileText size={20} />
                                <strong>{perfil.totalDocumentos}</strong>
                                <span>Documentos</span>
                            </div>
                        </div>
                        <div className="profile-actions">
                            <Link
                                className="button secondary"
                                to={`/historico?aluno=${aluno.idAluno}`}
                            >
                                Ver histórico
                            </Link>
                            {can('atendimentos:cadastrar') && (
                                <>
                                    <Link
                                        className="button primary"
                                        to={`/atendimentos/novo?aluno=${aluno.idAluno}`}
                                    >
                                        <Plus size={16} />
                                        Novo atendimento
                                    </Link>
                                    <Link
                                        className="button secondary"
                                        to={`/relatorios?aluno=${aluno.idAluno}`}
                                    >
                                        Criar relatório
                                    </Link>
                                    <Link
                                        className="button secondary"
                                        to={`/pei?matricula=${encodeURIComponent(aluno.matricula)}`}
                                    >
                                        Criar PEI
                                    </Link>
                                    <Link
                                        className="button secondary"
                                        to={`/pea?matricula=${encodeURIComponent(aluno.matricula)}`}
                                    >
                                        Criar PEA
                                    </Link>
                                </>
                            )}
                            {can('planos:cadastrar') && (
                                <Link
                                    className="button secondary"
                                    to={`/planos-acao?aluno=${aluno.idAluno}`}
                                >
                                    Criar plano de ação
                                </Link>
                            )}
                        </div>
                    </section>

                    <section className="panel">
                        <div
                            className="panel-heading"
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: '1rem',
                            }}
                        >
                            <div>
                                <h2>
                                    Documentos do aluno{' '}
                                    <span className="count-badge">{documentos.length}</span>
                                </h2>
                                <p>
                                    Visualize, edite ou exporte os documentos pedagógicos e
                                    anexos do estudante.
                                </p>
                            </div>
                            <div className="field" style={{ minWidth: '210px', margin: 0 }}>
                                <label htmlFor="tipo-documento">Filtrar por tipo</label>
                                <select
                                    id="tipo-documento"
                                    value={tipo}
                                    onChange={(event) => setTipo(event.target.value)}
                                >
                                    <option value="">Todos os documentos</option>
                                    <option value="relatorio">Relatórios</option>
                                    <option value="pei">PEI</option>
                                    <option value="pea">PEA</option>
                                    <option value="plano">Planos de ação</option>
                                    <option value="anexo">Anexos</option>
                                </select>
                            </div>
                        </div>

                        {modalError && <Notice>{modalError}</Notice>}

                        {!documentos.length ? (
                            <Empty title="Nenhum documento encontrado">
                                Os documentos registrados para este aluno aparecerão aqui.
                            </Empty>
                        ) : (
                            <div
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '0.75rem',
                                }}
                            >
                                {documentos.map((doc) => {
                                    const url = safeDocumentUrl(doc.url)
                                    const editHref = editLinkFor(doc, aluno)
                                    const canEditDoc =
                                        doc.tipo === 'plano'
                                            ? can('planos:cadastrar')
                                            : can('atendimentos:cadastrar')
                                    const cfg = TIPO_CONFIG[doc.tipo] || TIPO_CONFIG.anexo
                                    const Icon = cfg.Icon

                                    return (
                                        <article
                                            key={doc.id}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                flexWrap: 'wrap',
                                                gap: '1rem',
                                                padding: '1rem 1.2rem',
                                                borderRadius: '14px',
                                                border: '1px solid rgba(15, 23, 42, 0.08)',
                                                background: '#ffffff',
                                            }}
                                        >
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '0.9rem',
                                                }}
                                            >
                        <span
                            style={{
                                width: '42px',
                                height: '42px',
                                borderRadius: '12px',
                                background: cfg.bg,
                                color: cfg.color,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                            }}
                        >
                          <Icon size={20} />
                        </span>
                                                <div>
                                                    <div
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: '0.5rem',
                                                            flexWrap: 'wrap',
                                                        }}
                                                    >
                                                        <strong style={{ fontSize: '0.98rem' }}>
                                                            {doc.nome}
                                                        </strong>
                                                        <span
                                                            style={{
                                                                fontSize: '0.72rem',
                                                                fontWeight: 600,
                                                                padding: '0.15rem 0.55rem',
                                                                borderRadius: '999px',
                                                                background: cfg.bg,
                                                                color: cfg.color,
                                                            }}
                                                        >
                              {cfg.label}
                            </span>
                                                    </div>
                                                    <span
                                                        style={{
                                                            display: 'block',
                                                            fontSize: '0.84rem',
                                                            color: '#64748b',
                                                            marginTop: '0.15rem',
                                                        }}
                                                    >
                            Registrado em{' '}
                                                        {doc.data ? formatDate(doc.data) : 'Sem data'}
                          </span>
                                                </div>
                                            </div>

                                            <div className="profile-actions" style={{ margin: 0 }}>
                                                {doc.tipo !== 'anexo' && (
                                                    <button
                                                        type="button"
                                                        className="button secondary"
                                                        disabled={loadingModal}
                                                        onClick={() => void openVisualizar(doc, aluno)}
                                                    >
                                                        <Eye size={15} />
                                                        Visualizar
                                                    </button>
                                                )}
                                                {editHref && canEditDoc && (
                                                    <Link className="button secondary" to={editHref}>
                                                        <Pencil size={15} />
                                                        Editar
                                                    </Link>
                                                )}
                                                {doc.tipo === 'anexo' ? (
                                                    url ? (
                                                        <a
                                                            className="button secondary"
                                                            href={url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                        >
                                                            Baixar anexo
                                                        </a>
                                                    ) : (
                                                        <span>Arquivo indisponível</span>
                                                    )
                                                ) : (
                                                    <PdfButton
                                                        tipo={doc.tipo}
                                                        id={Number(doc.id.split('-').at(-1))}
                                                    />
                                                )}
                                                {doc.tipo === 'anexo' && doc.tipoPdf && doc.idPdf && (
                                                    <PdfButton tipo={doc.tipoPdf} id={doc.idPdf} />
                                                )}
                                            </div>
                                        </article>
                                    )
                                })}
                            </div>
                        )}
                    </section>

                    {(loadingModal || viewingDoc) && (
                        <div
                            className="modal-backdrop"
                            role="presentation"
                            onMouseDown={(event) => {
                                if (event.target === event.currentTarget && !loadingModal)
                                    setViewingDoc(null)
                            }}
                        >
                            <section
                                className="edit-modal"
                                role="dialog"
                                aria-modal="true"
                                aria-labelledby="modal-doc-title"
                                style={{
                                    maxWidth: '760px',
                                    width: '94%',
                                    padding: '0',
                                    overflow: 'hidden',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    maxHeight: '88vh',
                                }}
                            >
                                {/* Cabeçalho fixo do modal */}
                                <header
                                    style={{
                                        display: 'flex',
                                        alignItems: 'flex-start',
                                        justifyContent: 'space-between',
                                        gap: '1rem',
                                        padding: '1.35rem 1.75rem',
                                        borderBottom: '1px solid rgba(15, 23, 42, 0.08)',
                                        background: '#f8fafc',
                                    }}
                                >
                                    <div>
                                        <div
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.55rem',
                                                marginBottom: '0.35rem',
                                            }}
                                        >
                      <span
                          className="eyebrow"
                          style={{ margin: 0, letterSpacing: '0.06em' }}
                      >
                        ESPECIFICAÇÕES DO DOCUMENTO
                      </span>
                                            {viewingDoc && (
                                                <span
                                                    style={{
                                                        fontSize: '0.72rem',
                                                        fontWeight: 600,
                                                        padding: '0.15rem 0.6rem',
                                                        borderRadius: '999px',
                                                        background: TIPO_CONFIG[viewingDoc.kind].bg,
                                                        color: TIPO_CONFIG[viewingDoc.kind].color,
                                                    }}
                                                >
                          {TIPO_CONFIG[viewingDoc.kind].label}
                        </span>
                                            )}
                                        </div>
                                        <h2
                                            id="modal-doc-title"
                                            style={{ margin: 0, fontSize: '1.25rem' }}
                                        >
                                            {loadingModal ? 'Carregando…' : viewingDoc?.title}
                                        </h2>
                                        <p
                                            style={{
                                                margin: '0.25rem 0 0',
                                                fontSize: '0.88rem',
                                                color: '#64748b',
                                            }}
                                        >
                                            {aluno.nome} · Matrícula {aluno.matricula}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        className="icon-button"
                                        aria-label="Fechar visualização"
                                        onClick={() => setViewingDoc(null)}
                                    >
                                        <X size={20} />
                                    </button>
                                </header>

                                {/* Corpo rolável */}
                                <div
                                    style={{
                                        padding: '1.5rem 1.75rem',
                                        overflowY: 'auto',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '1.15rem',
                                    }}
                                >
                                    {loadingModal ? (
                                        <Loading />
                                    ) : viewingDoc?.kind === 'pei' ? (
                                        <>
                                            <div
                                                style={{
                                                    display: 'grid',
                                                    gridTemplateColumns:
                                                        'repeat(auto-fit, minmax(180px, 1fr))',
                                                    gap: '0.85rem',
                                                    padding: '0.95rem 1.1rem',
                                                    borderRadius: '12px',
                                                    background: '#f8fafc',
                                                    border: '1px solid rgba(15, 23, 42, 0.07)',
                                                }}
                                            >
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Período letivo
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {viewingDoc.data.periodoLetivo}
                                                    </strong>
                                                </div>
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Data de criação
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {formatDate(viewingDoc.data.dataCriacao)}
                                                    </strong>
                                                </div>
                                            </div>

                                            <DetailBlock
                                                label="Histórico do aluno"
                                                value={viewingDoc.data.historico}
                                            />
                                            <DetailBlock
                                                label="Necessidades educacionais específicas"
                                                value={viewingDoc.data.necessidadesEspecificas}
                                            />
                                            {viewingDoc.data.afinidades?.length > 0 && (
                                                <div
                                                    style={{
                                                        padding: '0.95rem 1.1rem',
                                                        borderRadius: '12px',
                                                        border: '1px solid rgba(15, 23, 42, 0.08)',
                                                        background: '#ffffff',
                                                    }}
                                                >
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.82rem',
                                  fontWeight: 700,
                                  color: '#1e293b',
                                  marginBottom: '0.5rem',
                              }}
                          >
                            Afinidades e potencialidades
                          </span>
                                                    <ul
                                                        className="attachments"
                                                        style={{ margin: 0, padding: 0 }}
                                                    >
                                                        {viewingDoc.data.afinidades.map((af, idx) => (
                                                            <li key={af.id || idx}>{af.afinidade}</li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                            <DetailBlock
                                                label="Dificuldades identificadas"
                                                value={viewingDoc.data.dificuldades}
                                            />
                                            <DetailBlock
                                                label="Propostas de adaptação"
                                                value={viewingDoc.data.propostasAdaptacao}
                                            />
                                        </>
                                    ) : viewingDoc?.kind === 'pea' ? (
                                        <>
                                            <div
                                                style={{
                                                    display: 'grid',
                                                    gridTemplateColumns:
                                                        'repeat(auto-fit, minmax(160px, 1fr))',
                                                    gap: '0.85rem',
                                                    padding: '0.95rem 1.1rem',
                                                    borderRadius: '12px',
                                                    background: '#f8fafc',
                                                    border: '1px solid rgba(15, 23, 42, 0.07)',
                                                }}
                                            >
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Disciplina
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {viewingDoc.data.disciplina}
                                                    </strong>
                                                </div>
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Período letivo
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {viewingDoc.data.periodoLetivo}
                                                    </strong>
                                                </div>
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Docente
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {viewingDoc.data.docente}
                                                    </strong>
                                                </div>
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Data de criação
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {formatDate(viewingDoc.data.dataCriacao)}
                                                    </strong>
                                                </div>
                                            </div>

                                            <DetailBlock
                                                label="Objetivos adaptados"
                                                value={viewingDoc.data.objetivos}
                                            />
                                            <DetailBlock
                                                label="Conteúdos programáticos"
                                                value={viewingDoc.data.conteudos}
                                            />
                                            <DetailBlock
                                                label="Estratégias de ensino"
                                                value={viewingDoc.data.estrategiasEnsino}
                                            />
                                            <DetailBlock
                                                label="Avaliação adaptada"
                                                value={viewingDoc.data.avaliacaoAdaptada}
                                            />
                                        </>
                                    ) : viewingDoc?.kind === 'plano' ? (
                                        <>
                                            <div
                                                style={{
                                                    display: 'grid',
                                                    gridTemplateColumns:
                                                        'repeat(auto-fit, minmax(180px, 1fr))',
                                                    gap: '0.85rem',
                                                    padding: '0.95rem 1.1rem',
                                                    borderRadius: '12px',
                                                    background: '#f8fafc',
                                                    border: '1px solid rgba(15, 23, 42, 0.07)',
                                                }}
                                            >
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Data do documento
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {formatDate(viewingDoc.data.dataDocumento)}
                                                    </strong>
                                                </div>
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Coordenação
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {viewingDoc.data.assinaturaCoordenador}
                                                    </strong>
                                                </div>
                                                {viewingDoc.data.responsavelNome && (
                                                    <div>
                            <span
                                style={{
                                    display: 'block',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    color: '#64748b',
                                    textTransform: 'uppercase',
                                }}
                            >
                              Responsável
                            </span>
                                                        <strong style={{ fontSize: '0.95rem' }}>
                                                            {viewingDoc.data.responsavelNome}
                                                            {viewingDoc.data.responsavelParentesco
                                                                ? ` (${viewingDoc.data.responsavelParentesco})`
                                                                : ''}
                                                        </strong>
                                                    </div>
                                                )}
                                                {viewingDoc.data.responsavelContato && (
                                                    <div>
                            <span
                                style={{
                                    display: 'block',
                                    fontSize: '0.75rem',
                                    fontWeight: 600,
                                    color: '#64748b',
                                    textTransform: 'uppercase',
                                }}
                            >
                              Contato
                            </span>
                                                        <strong style={{ fontSize: '0.95rem' }}>
                                                            {viewingDoc.data.responsavelContato}
                                                        </strong>
                                                    </div>
                                                )}
                                            </div>

                                            <DetailBlock
                                                label="Necessidades específicas"
                                                value={viewingDoc.data.necessidadesEspecificas}
                                            />
                                            <DetailBlock
                                                label="Percurso educacional"
                                                value={viewingDoc.data.percursoEducacional}
                                            />
                                            <DetailBlock
                                                label="Principais demandas"
                                                value={viewingDoc.data.principaisDemandas}
                                            />
                                            <DetailBlock
                                                label="Propostas de intervenção"
                                                value={viewingDoc.data.propostasIntervencao}
                                            />
                                            {viewingDoc.data.possuiComorbidades &&
                                                viewingDoc.data.comorbidades && (
                                                    <DetailBlock
                                                        label="Comorbidades"
                                                        value={viewingDoc.data.comorbidades}
                                                    />
                                                )}
                                            {viewingDoc.data.usoMedicacaoContinua &&
                                                viewingDoc.data.medicacaoContinua && (
                                                    <DetailBlock
                                                        label="Medicação contínua"
                                                        value={viewingDoc.data.medicacaoContinua}
                                                    />
                                                )}
                                            {viewingDoc.data.servicosApoio && (
                                                <DetailBlock
                                                    label="Serviços de apoio"
                                                    value={viewingDoc.data.servicosApoio}
                                                />
                                            )}
                                            {viewingDoc.data.documentosComprobatorios && (
                                                <DetailBlock
                                                    label="Documentos comprobatórios"
                                                    value={viewingDoc.data.documentosComprobatorios}
                                                />
                                            )}
                                        </>
                                    ) : viewingDoc?.kind === 'relatorio' ? (
                                        <>
                                            <div
                                                style={{
                                                    display: 'grid',
                                                    gridTemplateColumns:
                                                        'repeat(auto-fit, minmax(160px, 1fr))',
                                                    gap: '0.85rem',
                                                    padding: '0.95rem 1.1rem',
                                                    borderRadius: '12px',
                                                    background: '#f8fafc',
                                                    border: '1px solid rgba(15, 23, 42, 0.07)',
                                                }}
                                            >
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Componente
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {viewingDoc.data.componenteCurricular}
                                                    </strong>
                                                </div>
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Período letivo
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {viewingDoc.data.periodoLetivo}
                                                    </strong>
                                                </div>
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Docente
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {viewingDoc.data.docente}
                                                    </strong>
                                                </div>
                                                <div>
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.75rem',
                                  fontWeight: 600,
                                  color: '#64748b',
                                  textTransform: 'uppercase',
                              }}
                          >
                            Data
                          </span>
                                                    <strong style={{ fontSize: '0.95rem' }}>
                                                        {formatDate(viewingDoc.data.dataRelatorio)}
                                                    </strong>
                                                </div>
                                            </div>

                                            {viewingDoc.data.aspectos?.length > 0 && (
                                                <div
                                                    style={{
                                                        padding: '0.95rem 1.1rem',
                                                        borderRadius: '12px',
                                                        border: '1px solid rgba(15, 23, 42, 0.08)',
                                                        background: '#ffffff',
                                                    }}
                                                >
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.82rem',
                                  fontWeight: 700,
                                  color: '#1e293b',
                                  marginBottom: '0.5rem',
                              }}
                          >
                            Aspectos observados
                          </span>
                                                    <ul
                                                        className="attachments"
                                                        style={{ margin: 0, padding: 0 }}
                                                    >
                                                        {viewingDoc.data.aspectos.map((a, idx) => (
                                                            <li key={idx}>{a.opcao}</li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                            {viewingDoc.data.comentarioRelacionamento && (
                                                <DetailBlock
                                                    label="Relacionamento"
                                                    value={viewingDoc.data.comentarioRelacionamento}
                                                />
                                            )}
                                            {viewingDoc.data.comentarioCognitivo && (
                                                <DetailBlock
                                                    label="Cognitivo"
                                                    value={viewingDoc.data.comentarioCognitivo}
                                                />
                                            )}
                                            {viewingDoc.data.comentarioSocioemocional && (
                                                <DetailBlock
                                                    label="Socioemocional"
                                                    value={viewingDoc.data.comentarioSocioemocional}
                                                />
                                            )}
                                            {viewingDoc.data.habilidades?.length > 0 && (
                                                <div
                                                    style={{
                                                        padding: '0.95rem 1.1rem',
                                                        borderRadius: '12px',
                                                        border: '1px solid rgba(15, 23, 42, 0.08)',
                                                        background: '#ffffff',
                                                    }}
                                                >
                          <span
                              style={{
                                  display: 'block',
                                  fontSize: '0.82rem',
                                  fontWeight: 700,
                                  color: '#1e293b',
                                  marginBottom: '0.5rem',
                              }}
                          >
                            Habilidades desenvolvidas
                          </span>
                                                    <ul
                                                        className="attachments"
                                                        style={{ margin: 0, padding: 0 }}
                                                    >
                                                        {viewingDoc.data.habilidades.map((h, idx) => (
                                                            <li key={idx}>
                                                                {h.habilidadeDesenvolvida} ({h.nivelAprendizado})
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                            {viewingDoc.data.avancosGerais && (
                                                <DetailBlock
                                                    label="Avanços gerais"
                                                    value={viewingDoc.data.avancosGerais}
                                                />
                                            )}
                                            {viewingDoc.data.relatoDificuldades && (
                                                <DetailBlock
                                                    label="Relato de dificuldades"
                                                    value={viewingDoc.data.relatoDificuldades}
                                                />
                                            )}
                                            {viewingDoc.data.fatoresExternos && (
                                                <DetailBlock
                                                    label="Fatores externos"
                                                    value={viewingDoc.data.fatoresExternos}
                                                />
                                            )}
                                            <DetailBlock
                                                label="Parecer conclusivo"
                                                value={viewingDoc.data.parecer}
                                            />
                                        </>
                                    ) : null}
                                </div>

                                {/* Rodapé fixo do modal */}
                                <footer
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'flex-end',
                                        alignItems: 'center',
                                        gap: '0.65rem',
                                        padding: '1rem 1.75rem',
                                        borderTop: '1px solid rgba(15, 23, 42, 0.08)',
                                        background: '#f8fafc',
                                    }}
                                >
                                    {viewingDoc && (
                                        <>
                                            <PdfButton
                                                tipo={viewingDoc.kind}
                                                id={
                                                    viewingDoc.kind === 'plano'
                                                        ? viewingDoc.data.idPlano
                                                        : viewingDoc.data.id
                                                }
                                            />
                                            <Link
                                                className="button secondary"
                                                to={
                                                    viewingDoc.kind === 'pei'
                                                        ? `/pei?matricula=${encodeURIComponent(aluno.matricula)}&editar=${viewingDoc.data.id}`
                                                        : viewingDoc.kind === 'pea'
                                                            ? `/pea?matricula=${encodeURIComponent(aluno.matricula)}&editar=${viewingDoc.data.id}`
                                                            : viewingDoc.kind === 'plano'
                                                                ? `/planos-acao?aluno=${aluno.idAluno}&editar=${viewingDoc.data.idPlano}`
                                                                : `/relatorios?aluno=${aluno.idAluno}&editar=${viewingDoc.data.id}`
                                                }
                                            >
                                                <Pencil size={15} />
                                                Editar
                                            </Link>
                                        </>
                                    )}
                                    <button
                                        type="button"
                                        className="button primary"
                                        onClick={() => setViewingDoc(null)}
                                    >
                                        Fechar
                                    </button>
                                </footer>
                            </section>
                        </div>
                    )}
                </>
            ) : null}
        </>
    )
}