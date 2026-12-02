import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { FileText, History, Pencil, Plus } from 'lucide-react'
import { useAuth } from '../context'
import { useResource } from '../hooks/useResource'
import { api } from '../lib/api'
import { formatDate, safeDocumentUrl } from '../lib/format'
import { Empty, Loading, Notice, PageTitle } from '../components/common'
import { PdfButton } from '../components/PdfButton'
import type { Aluno, DocumentoAluno } from '../types'

export function PerfilAluno() {
    const { id } = useParams()
    const { can } = useAuth()
    const load = useCallback(
        (signal: AbortSignal) => api.perfilAluno(Number(id), signal),
        [id],
    )
    const { data: perfil, loading, error, retry } = useResource(load)
    const [tipo, setTipo] = useState('')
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
                        <div className="panel-heading">
                            <h2>Documentos do aluno</h2>
                            <div className="field">
                                <label htmlFor="tipo-documento">Tipo de documento</label>
                                <select
                                    id="tipo-documento"
                                    value={tipo}
                                    onChange={(event) => setTipo(event.target.value)}
                                >
                                    <option value="">Todos</option>
                                    <option value="relatorio">Relatórios</option>
                                    <option value="pei">PEI</option>
                                    <option value="pea">PEA</option>
                                    <option value="plano">Planos de ação</option>
                                    <option value="anexo">Anexos</option>
                                </select>
                            </div>
                        </div>
                        {!documentos.length ? (
                            <Empty title="Nenhum documento encontrado">
                                Os documentos registrados para este aluno aparecerão aqui.
                            </Empty>
                        ) : (
                            <ul className="profile-documents">
                                {documentos.map((doc) => {
                                    const url = safeDocumentUrl(doc.url)
                                    const editHref = editLinkFor(doc, aluno)
                                    const canEditDoc =
                                        doc.tipo === 'plano'
                                            ? can('planos:cadastrar')
                                            : can('atendimentos:cadastrar')

                                    return (
                                        <li key={doc.id}>
                                            <div>
                                                <strong>{doc.nome}</strong>
                                                <span>
                          {doc.data ? formatDate(doc.data) : 'Sem data'}
                        </span>
                                            </div>
                                            <div className="profile-actions">
                                                {editHref && canEditDoc && (
                                                    <Link
                                                        className="button secondary"
                                                        to={editHref}
                                                        title="Editar documento"
                                                    >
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
                                        </li>
                                    )
                                })}
                            </ul>
                        )}
                    </section>
                </>
            ) : null}
        </>
    )
}