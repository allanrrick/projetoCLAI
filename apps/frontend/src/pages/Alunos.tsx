import { useState } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  GraduationCap,
  Plus,
  Search,
  Pencil,
  UserX,
  X,
  LoaderCircle,
  UserCheck,
  Users,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context'
import { api } from '../lib/api'
import { formatDate, initials, normalize } from '../lib/format'
import { useResource } from '../hooks/useResource'
import { Empty, Loading, Notice, PageTitle } from '../components/common'
import { AlunoAutocomplete } from '../components/AlunoAutocomplete'
import type { Aluno, NovoAluno } from '../types'

export function Alunos() {
  const { can } = useAuth()
  const { data, error, loading, retry } = useResource(api.alunos)
  const { data: cursosCadastrados } = useResource(api.cursos)
  const location = useLocation()
  const [query, setQuery] = useState('')
  const [selectedAluno, setSelectedAluno] = useState<Aluno | null>(null)
  const [curso, setCurso] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [editingAluno, setEditingAluno] = useState<Aluno | null>(null)
  const [editForm, setEditForm] = useState<NovoAluno>({
    matricula: '',
    nome: '',
    email: null,
    curso: '',
  })
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState('')
  const [success, setSuccess] = useState(
      location.state?.success as string | undefined,
  )
  const alunos = data || []
  const cursos = [...new Set(alunos.map((aluno) => aluno.curso))].sort((a, b) =>
      a.localeCompare(b, 'pt-BR'),
  )
  const opcoesCursoEdit = [
    ...new Set([
      ...(cursosCadastrados || []).map((c) => c.nome),
      ...(editForm.curso ? [editForm.curso] : []),
    ]),
  ].sort((a, b) => a.localeCompare(b, 'pt-BR'))

  const filtered = (selectedAluno ? [selectedAluno] : alunos).filter(
      (aluno) =>
          normalize(
              `${aluno.nome} ${aluno.matricula} ${aluno.email || ''}`,
          ).includes(normalize(query.trim())) &&
          (!curso || aluno.curso === curso) &&
          (!status || (status === 'ativo') === aluno.ativo),
  )
  const pages = Math.max(1, Math.ceil(filtered.length / 8))
  const currentPage = Math.min(page, pages)
  const items = filtered.slice((currentPage - 1) * 8, currentPage * 8)

  function reset() {
    setQuery('')
    setSelectedAluno(null)
    setCurso('')
    setStatus('')
    setPage(1)
  }

  function openEdit(aluno: Aluno) {
    setEditingAluno(aluno)
    setEditForm({
      matricula: aluno.matricula,
      nome: aluno.nome,
      email: aluno.email,
      curso: aluno.curso,
    })
    setActionError('')
    setSuccess(undefined)
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingAluno) return
    setSaving(true)
    setActionError('')
    try {
      await api.atualizarAluno(editingAluno.idAluno, {
        ...editForm,
        matricula: editForm.matricula.trim(),
        nome: editForm.nome.trim(),
        email: editForm.email?.trim() || null,
        curso: editForm.curso.trim(),
      })
      setEditingAluno(null)
      setSuccess('Dados do aluno atualizados com sucesso.')
      retry()
    } catch (reason) {
      setActionError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível atualizar o aluno.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function deactivate(aluno: Aluno) {
    const confirmed = window.confirm(
        `Tem certeza de que deseja desativar o cadastro de ${aluno.nome}?`,
    )
    if (!confirmed) return
    setActionError('')
    setSuccess(undefined)
    try {
      await api.desativarAluno(aluno.idAluno)
      setSuccess(`O cadastro de ${aluno.nome} foi desativado com sucesso.`)
      retry()
    } catch (reason) {
      setActionError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível desativar o aluno.',
      )
    }
  }

  async function reactivate(aluno: Aluno) {
    const confirmed = window.confirm(
        `Deseja reativar o cadastro de ${aluno.nome}?`,
    )
    if (!confirmed) return
    setActionError('')
    setSuccess(undefined)
    try {
      await api.reativarAluno(aluno.idAluno)
      setSuccess(`O cadastro de ${aluno.nome} foi reativado com sucesso.`)
      retry()
    } catch (reason) {
      setActionError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível reativar o aluno.',
      )
    }
  }

  return (
      <>
        <PageTitle
            eyebrow="ACOMPANHAMENTO INTEGRADO"
            title="Alunos"
            description="Conheça cada trajetória. Acompanhe de perto."
            action={
                can('alunos:cadastrar') && (
                    <Link to="/alunos/novo" className="button primary">
                      <Plus size={19} />
                      Cadastrar aluno
                    </Link>
                )
            }
        />
        {success && (
            <div className="dismissible">
              <Notice success>{success}</Notice>
              <button
                  className="text-button"
                  aria-label="Fechar mensagem de sucesso"
                  onClick={() => setSuccess(undefined)}
              >
                Fechar
              </button>
            </div>
        )}
        {actionError && <Notice>{actionError}</Notice>}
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
              <div className="stats-grid">
                <div className="stat-card">
              <span className="stat-icon green">
                <Users size={22} />
              </span>
                  <div>
                    <span>Alunos cadastrados</span>
                    <strong>{alunos.length.toString().padStart(2, '0')}</strong>
                  </div>
                  <small>Total de perfis na CLAI</small>
                </div>
                <div className="stat-card">
              <span className="stat-icon blue">
                <UserCheck size={22} />
              </span>
                  <div>
                    <span>Alunos ativos</span>
                    <strong>
                      {alunos
                          .filter((aluno) => aluno.ativo)
                          .length.toString()
                          .padStart(2, '0')}
                    </strong>
                  </div>
                  <small>Com cadastro ativo</small>
                </div>
                <div className="stat-card">
              <span className="stat-icon amber">
                <GraduationCap size={22} />
              </span>
                  <div>
                    <span>Cursos representados</span>
                    <strong>{cursos.length.toString().padStart(2, '0')}</strong>
                  </div>
                  <small>Diferentes caminhos, o mesmo cuidado</small>
                </div>
              </div>
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>
                      Todos os alunos{' '}
                      <span className="count-badge">{alunos.length}</span>
                    </h2>
                    <p>
                      Informações organizadas para um acompanhamento mais próximo.
                    </p>
                  </div>
                </div>
                <div className="filter-bar">
                  <div className="search-field">
                    <Search size={18} />
                    <AlunoAutocomplete
                        id="buscar-alunos"
                        label="Buscar alunos"
                        placeholder="Buscar por nome, matrícula ou e-mail"
                        value={query}
                        selectedId={selectedAluno?.idAluno}
                        onChange={(value) => {
                          setQuery(value)
                          setSelectedAluno(null)
                          setPage(1)
                        }}
                        onSelect={(aluno) => {
                          setQuery(aluno.nome)
                          setSelectedAluno(aluno)
                          setPage(1)
                        }}
                    />
                  </div>
                  <select
                      aria-label="Filtrar por curso"
                      value={curso}
                      onChange={(event) => {
                        setCurso(event.target.value)
                        setPage(1)
                      }}
                  >
                    <option value="">Todos os cursos</option>
                    {cursos.map((item) => (
                        <option key={item}>{item}</option>
                    ))}
                  </select>
                  <select
                      aria-label="Filtrar por situação"
                      value={status}
                      onChange={(event) => {
                        setStatus(event.target.value)
                        setPage(1)
                      }}
                  >
                    <option value="">Todas as situações</option>
                    <option value="ativo">Ativo</option>
                    <option value="inativo">Inativo</option>
                  </select>
                  {(query || curso || status) && (
                      <button className="text-button" onClick={reset}>
                        Limpar
                      </button>
                  )}
                </div>
                {items.length === 0 ? (
                    <Empty
                        title={
                          alunos.length
                              ? 'Nenhum aluno encontrado'
                              : 'O cuidado começa com o primeiro cadastro'
                        }
                    >
                      {alunos.length
                          ? 'Tente outro termo ou limpe os filtros.'
                          : 'Cadastre um aluno para começar o acompanhamento.'}
                    </Empty>
                ) : (
                    <div
                        className="table-scroll"
                        role="region"
                        aria-label="Lista de alunos"
                        tabIndex={0}
                    >
                      <table>
                        <thead>
                        <tr>
                          <th scope="col">Aluno</th>
                          <th scope="col">Matrícula</th>
                          <th scope="col">Curso</th>
                          <th scope="col">Situação</th>
                          <th scope="col">Cadastro</th>
                          {(can('atendimentos:consultar') ||
                              can('planos:consultar') ||
                              can('alunos:editar') ||
                              can('alunos:desativar')) && (
                              <th scope="col">
                                <span className="sr-only">Ações</span>
                              </th>
                          )}
                        </tr>
                        </thead>
                        <tbody>
                        {items.map((aluno, index) => (
                            <tr key={aluno.idAluno}>
                              <td>
                                <div className="student-identity">
                            <span
                                className={`avatar student color-${index % 4}`}
                            >
                              {initials(aluno.nome)}
                            </span>
                                  <div>
                                    <strong>{aluno.nome}</strong>
                                    <small>
                                      {aluno.email || 'E-mail não informado'}
                                    </small>
                                  </div>
                                </div>
                              </td>
                              <td>
                                <span className="enrollment">{aluno.matricula}</span>
                              </td>
                              <td className="course-cell">{aluno.curso}</td>
                              <td>
                          <span
                              className={`status-pill ${aluno.ativo ? 'active' : 'inactive'}`}
                          >
                            <span />
                            {aluno.ativo ? 'Ativo' : 'Inativo'}
                          </span>
                              </td>
                              <td className="date-cell">
                                {formatDate(aluno.dataCadastro)}
                              </td>
                              {(can('atendimentos:consultar') ||
                                  can('planos:consultar') ||
                                  can('alunos:editar') ||
                                  can('alunos:desativar')) && (
                                  <td>
                                    <div className="row-actions">
                                      {can('alunos:editar') && (
                                          <button
                                              type="button"
                                              className="row-action"
                                              aria-label={`Editar ${aluno.nome}`}
                                              title="Editar aluno"
                                              onClick={() => openEdit(aluno)}
                                          >
                                            <Pencil size={16} />
                                          </button>
                                      )}
                                      {can('alunos:desativar') && aluno.ativo && (
                                          <button
                                              type="button"
                                              className="row-action danger-action"
                                              aria-label={`Desativar ${aluno.nome}`}
                                              title="Desativar aluno"
                                              onClick={() => void deactivate(aluno)}
                                          >
                                            <UserX size={16} />
                                          </button>
                                      )}
                                      {can('alunos:desativar') && !aluno.ativo && (
                                          <button
                                              type="button"
                                              className="row-action"
                                              aria-label={`Reativar ${aluno.nome}`}
                                              title="Reativar aluno"
                                              onClick={() => void reactivate(aluno)}
                                          >
                                            <UserCheck size={16} />
                                          </button>
                                      )}
                                      {can('planos:consultar') && (
                                          <Link
                                              to={`/planos-acao?aluno=${aluno.idAluno}`}
                                              className="row-action"
                                              aria-label={`Planos de ação de ${aluno.nome}`}
                                          >
                                            <ClipboardCheck size={17} />
                                          </Link>
                                      )}
                                      {can('atendimentos:consultar') && (
                                          <>
                                            <Link
                                                className="text-button"
                                                to={`/alunos/${aluno.idAluno}`}
                                                aria-label={`Ver perfil de ${aluno.nome}`}
                                            >
                                              Perfil e documentos
                                            </Link>
                                            <Link
                                                to={`/historico?aluno=${aluno.idAluno}`}
                                                className="row-action"
                                                aria-label={`Ver histórico de ${aluno.nome}`}
                                            >
                                              <ArrowRight size={18} />
                                            </Link>
                                          </>
                                      )}
                                    </div>
                                  </td>
                              )}
                            </tr>
                        ))}
                        </tbody>
                      </table>
                    </div>
                )}
                <div className="table-footer">
              <span aria-live="polite">
                {filtered.length === 0
                    ? '0 alunos'
                    : `Exibindo ${(currentPage - 1) * 8 + 1}–${Math.min(currentPage * 8, filtered.length)} de ${filtered.length} alunos`}
              </span>
                  <div className="pagination">
                    <button
                        aria-label="Página anterior"
                        disabled={currentPage === 1}
                        onClick={() => setPage(currentPage - 1)}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span>
                  {currentPage} de {pages}
                </span>
                    <button
                        aria-label="Próxima página"
                        disabled={currentPage === pages}
                        onClick={() => setPage(currentPage + 1)}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </section>
            </>
        )}
        {editingAluno && (
            <div
                className="modal-backdrop"
                role="presentation"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget && !saving)
                    setEditingAluno(null)
                }}
            >
              <section
                  className="edit-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="edit-aluno-title"
              >
                <header className="edit-modal-heading">
                  <div>
                    <p className="eyebrow">MANUTENÇÃO CADASTRAL</p>
                    <h2 id="edit-aluno-title">Editar aluno</h2>
                    <p>Atualize os dados cadastrais de {editingAluno.nome}.</p>
                  </div>
                  <button
                      type="button"
                      className="icon-button"
                      aria-label="Fechar formulário"
                      disabled={saving}
                      onClick={() => setEditingAluno(null)}
                  >
                    <X size={20} />
                  </button>
                </header>
                <form onSubmit={saveEdit}>
                  <div className="form-grid">
                    <div className="field">
                      <label htmlFor="edit-matricula">Matrícula</label>
                      <input
                          id="edit-matricula"
                          required
                          maxLength={20}
                          value={editForm.matricula}
                          onChange={(event) =>
                              setEditForm({
                                ...editForm,
                                matricula: event.target.value,
                              })
                          }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="edit-nome">Nome completo</label>
                      <input
                          id="edit-nome"
                          required
                          maxLength={150}
                          value={editForm.nome}
                          onChange={(event) =>
                              setEditForm({ ...editForm, nome: event.target.value })
                          }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="edit-email">E-mail</label>
                      <input
                          id="edit-email"
                          type="email"
                          maxLength={150}
                          value={editForm.email || ''}
                          onChange={(event) =>
                              setEditForm({
                                ...editForm,
                                email: event.target.value || null,
                              })
                          }
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="edit-curso">Curso</label>
                      {opcoesCursoEdit.length > 0 ? (
                          <select
                              id="edit-curso"
                              required
                              value={editForm.curso}
                              onChange={(event) =>
                                  setEditForm({ ...editForm, curso: event.target.value })
                              }
                          >
                            {opcoesCursoEdit.map((item) => (
                                <option key={item} value={item}>
                                  {item}
                                </option>
                            ))}
                          </select>
                      ) : (
                          <input
                              id="edit-curso"
                              required
                              maxLength={100}
                              value={editForm.curso}
                              onChange={(event) =>
                                  setEditForm({ ...editForm, curso: event.target.value })
                              }
                          />
                      )}
                    </div>
                  </div>
                  <div className="form-actions">
                    <button
                        type="button"
                        className="button secondary"
                        disabled={saving}
                        onClick={() => setEditingAluno(null)}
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