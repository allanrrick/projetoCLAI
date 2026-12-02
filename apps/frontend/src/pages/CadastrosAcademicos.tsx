import { useState } from 'react'
import type { FormEvent } from 'react'
import { LoaderCircle, Pencil, Trash2, X } from 'lucide-react'
import { useAuth } from '../context'
import { useResource } from '../hooks/useResource'
import { api } from '../lib/api'
import { Empty, Loading, Notice, PageTitle } from '../components/common'
import type { Curso, Disciplina } from '../types'

function SecaoAcademica({ tipo }: { tipo: 'curso' | 'disciplina' }) {
  const { can } = useAuth()
  const isCurso = tipo === 'curso'
  const { data, error, loading, retry } = useResource<(Curso | Disciplina)[]>(
      isCurso ? api.cursos : api.disciplinas,
  )
  const [pending, setPending] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [success, setSuccess] = useState('')

  const [editingItem, setEditingItem] = useState<{
    id: number
    nome: string
  } | null>(null)
  const [editNome, setEditNome] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const nome = String(new FormData(form).get('nome') || '')
        .trim()
        .replace(/\s+/g, ' ')
    setSuccess('')
    if (!nome) {
      setSubmitError(
          'Informe um nome. Campos com apenas espaços não são válidos.',
      )
      return
    }
    setPending(true)
    setSubmitError('')
    try {
      await (isCurso ? api.cadastrarCurso(nome) : api.cadastrarDisciplina(nome))
      form.reset()
      setSuccess(
          isCurso
              ? 'Curso cadastrado com sucesso.'
              : 'Disciplina cadastrada com sucesso.',
      )
      retry()
    } catch (reason) {
      setSubmitError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível cadastrar.',
      )
    } finally {
      setPending(false)
    }
  }

  function openEdit(item: Curso | Disciplina) {
    const id = 'idCurso' in item ? item.idCurso : item.idDisciplina
    setEditingItem({ id, nome: item.nome })
    setEditNome(item.nome)
    setSubmitError('')
    setSuccess('')
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingItem || savingEdit) return
    const nome = editNome.trim().replace(/\s+/g, ' ')
    if (!nome) {
      setSubmitError(
          'Informe um nome. Campos com apenas espaços não são válidos.',
      )
      return
    }
    setSavingEdit(true)
    setSubmitError('')
    try {
      await (isCurso
          ? api.atualizarCurso(editingItem.id, nome)
          : api.atualizarDisciplina(editingItem.id, nome))
      setEditingItem(null)
      setSuccess(
          isCurso
              ? 'Curso atualizado com sucesso.'
              : 'Disciplina atualizada com sucesso.',
      )
      retry()
    } catch (reason) {
      setSubmitError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível atualizar.',
      )
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleDelete(item: Curso | Disciplina) {
    const id = 'idCurso' in item ? item.idCurso : item.idDisciplina
    const label = isCurso ? 'o curso' : 'a disciplina'
    if (
        !window.confirm(`Tem certeza de que deseja excluir ${label} "${item.nome}"?`)
    ) {
      return
    }
    setSubmitError('')
    setSuccess('')
    try {
      await (isCurso ? api.excluirCurso(id) : api.excluirDisciplina(id))
      setSuccess(
          isCurso
              ? 'Curso excluído com sucesso.'
              : 'Disciplina excluída com sucesso.',
      )
      retry()
    } catch (reason) {
      setSubmitError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível excluir.',
      )
    }
  }

  const showActions = can('alunos:editar') || can('alunos:desativar')

  return (
      <section className="panel form-panel" aria-labelledby={`${tipo}-titulo`}>
        <div className="panel-heading">
          <h2 id={`${tipo}-titulo`}>{isCurso ? 'Cursos' : 'Disciplinas'}</h2>
        </div>
        {success && <Notice success>{success}</Notice>}
        {submitError && <Notice>{submitError}</Notice>}
        {loading ? (
            <Loading />
        ) : error ? (
            <>
              <Notice>{error}</Notice>
              <div className="form-actions">
                <button className="button secondary" onClick={retry}>
                  Tentar novamente
                </button>
              </div>
            </>
        ) : (
            <>
              {can('alunos:cadastrar') && (
                  <form onSubmit={submit}>
                    <fieldset disabled={pending}>
                      <div className="form-grid">
                        <div className="field full">
                          <label htmlFor={`${tipo}-nome`}>
                            {isCurso ? 'Nome do curso *' : 'Nome da disciplina *'}
                          </label>
                          <input
                              id={`${tipo}-nome`}
                              name="nome"
                              maxLength={isCurso ? 100 : 150}
                              required
                          />
                        </div>
                      </div>
                    </fieldset>
                    <div className="form-actions">
                      <button
                          className="button primary"
                          type="submit"
                          disabled={pending}
                      >
                        {pending
                            ? 'Salvando…'
                            : isCurso
                                ? 'Cadastrar curso'
                                : 'Cadastrar disciplina'}
                      </button>
                    </div>
                  </form>
              )}
              {!data?.length ? (
                  <Empty
                      title={
                        isCurso
                            ? 'Nenhum curso cadastrado'
                            : 'Nenhuma disciplina cadastrada'
                      }
                  />
              ) : (
                  <div className="table-scroll">
                    <table
                        aria-label={
                          isCurso ? 'Cursos cadastrados' : 'Disciplinas cadastradas'
                        }
                    >
                      <thead>
                      <tr>
                        <th scope="col" style={{ width: '100%' }}>
                          Nome
                        </th>
                        {showActions && (
                            <th scope="col" style={{ textAlign: 'right' }}>
                              <span className="sr-only">Ações</span>
                            </th>
                        )}
                      </tr>
                      </thead>
                      <tbody>
                      {data.map((item) => {
                        const id =
                            'idCurso' in item ? item.idCurso : item.idDisciplina
                        return (
                            <tr key={id}>
                              <td style={{ width: '100%' }}>{item.nome}</td>
                              {showActions && (
                                  <td style={{ whiteSpace: 'nowrap' }}>
                                    <div
                                        className="row-actions"
                                        style={{ justifyContent: 'flex-end' }}
                                    >
                                      {can('alunos:editar') && (
                                          <button
                                              type="button"
                                              className="row-action"
                                              aria-label={`Editar ${item.nome}`}
                                              title="Editar"
                                              onClick={() => openEdit(item)}
                                          >
                                            <Pencil size={16} />
                                          </button>
                                      )}
                                      {can('alunos:desativar') && (
                                          <button
                                              type="button"
                                              className="row-action danger-action"
                                              aria-label={`Excluir ${item.nome}`}
                                              title="Excluir"
                                              onClick={() => void handleDelete(item)}
                                          >
                                            <Trash2 size={16} />
                                          </button>
                                      )}
                                    </div>
                                  </td>
                              )}
                            </tr>
                        )
                      })}
                      </tbody>
                    </table>
                  </div>
              )}
            </>
        )}

        {editingItem && (
            <div
                className="modal-backdrop"
                role="presentation"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget && !savingEdit)
                    setEditingItem(null)
                }}
            >
              <section
                  className="edit-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={`edit-${tipo}-title`}
              >
                <header className="edit-modal-heading">
                  <div>
                    <p className="eyebrow">MANUTENÇÃO ACADÊMICA</p>
                    <h2 id={`edit-${tipo}-title`}>
                      {isCurso ? 'Editar curso' : 'Editar disciplina'}
                    </h2>
                    <p>Atualize o nome cadastrado.</p>
                  </div>
                  <button
                      type="button"
                      className="icon-button"
                      aria-label="Fechar formulário"
                      disabled={savingEdit}
                      onClick={() => setEditingItem(null)}
                  >
                    <X size={20} />
                  </button>
                </header>
                <form onSubmit={saveEdit}>
                  <div className="form-grid">
                    <div className="field full">
                      <label htmlFor={`edit-${tipo}-nome`}>Nome *</label>
                      <input
                          id={`edit-${tipo}-nome`}
                          required
                          maxLength={isCurso ? 100 : 150}
                          value={editNome}
                          onChange={(event) => setEditNome(event.target.value)}
                      />
                    </div>
                  </div>
                  <div className="form-actions">
                    <button
                        type="button"
                        className="button secondary"
                        disabled={savingEdit}
                        onClick={() => setEditingItem(null)}
                    >
                      Cancelar
                    </button>
                    <button
                        type="submit"
                        className="button primary"
                        disabled={savingEdit}
                    >
                      {savingEdit && <LoaderCircle size={17} className="spin" />}
                      {savingEdit ? 'Salvando…' : 'Salvar alterações'}
                    </button>
                  </div>
                </form>
              </section>
            </div>
        )}
      </section>
  )
}

export function CadastrosAcademicos() {
  return (
      <>
        <PageTitle
            eyebrow="ACADÊMICO"
            title="Cadastros acadêmicos"
            description="Cadastre, edite e consulte cursos e disciplinas."
        />
        <div className="form-layout">
          <SecaoAcademica tipo="curso" />
          <SecaoAcademica tipo="disciplina" />
        </div>
      </>
  )
}