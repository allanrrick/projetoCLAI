import { PdfButton } from '../components/PdfButton'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  BookOpenCheck,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { formatDate } from '../lib/format'
import { useResource } from '../hooks/useResource'
import { Empty, Loading, Notice, PageTitle } from '../components/common'
import type { Pei } from '../types'

export function PeiPage() {
  const [params, setParams] = useSearchParams()
  const {
    data: alunos,
    error: loadError,
    loading,
    retry,
  } = useResource(api.alunos)
  const [matriculaSelecionada, setMatriculaSelecionada] = useState(
      params.get('matricula') || '',
  )
  const [editingPei, setEditingPei] = useState<Pei | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [periodoLetivo, setPeriodoLetivo] = useState('')
  const [historico, setHistorico] = useState('')
  const [necessidades, setNecessidades] = useState('')
  const [afinidades, setAfinidades] = useState<string[]>([''])
  const [dificuldades, setDificuldades] = useState('')
  const [propostas, setPropostas] = useState('')

  const [peis, setPeis] = useState<Pei[]>([])
  const [loadingPeis, setLoadingPeis] = useState(false)
  const [reloadCount, setReloadCount] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [pending, setPending] = useState(false)

  const matriculaAtiva = matriculaSelecionada || alunos?.[0]?.matricula || ''
  const editarParamId = Number(params.get('editar'))

  const startEdit = useCallback((item: Pei) => {
    setEditingPei(item)
    setMatriculaSelecionada(item.alunoMatricula || matriculaAtiva)
    setPeriodoLetivo(item.periodoLetivo)
    setHistorico(item.historico)
    setNecessidades(item.necessidadesEspecificas)
    setAfinidades(
        item.afinidades?.length
            ? item.afinidades.map((a) => a.afinidade)
            : [''],
    )
    setDificuldades(item.dificuldades)
    setPropostas(item.propostasAdaptacao)
    setError('')
    setSuccess('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [matriculaAtiva])

  useEffect(() => {
    if (!matriculaAtiva) return
    let active = true
    api
        .peis(matriculaAtiva)
        .then((items) => {
          if (!active) return
          setPeis(items)
          if (editarParamId) {
            const alvo = items.find((i) => i.id === editarParamId)
            if (alvo) startEdit(alvo)
          }
        })
        .catch(() => {
          if (active) setPeis([])
        })
        .finally(() => {
          if (active) setLoadingPeis(false)
        })
    return () => {
      active = false
    }
  }, [matriculaAtiva, reloadCount, editarParamId, startEdit])

  function resetForm() {
    setEditingPei(null)
    setPeriodoLetivo('')
    setHistorico('')
    setNecessidades('')
    setAfinidades([''])
    setDificuldades('')
    setPropostas('')
  }


  function cancelEdit() {
    resetForm()
    setError('')
    if (params.has('editar')) {
      const next = new URLSearchParams(params)
      next.delete('editar')
      setParams(next, { replace: true })
    }
  }

  function updateAfinidade(index: number, value: string) {
    setAfinidades((prev) => prev.map((item, i) => (i === index ? value : item)))
  }

  function addAfinidade() {
    setAfinidades((prev) => [...prev, ''])
  }

  function removeAfinidade(index: number) {
    setAfinidades((prev) => prev.filter((_, i) => i !== index))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const alunoMatricula = matriculaAtiva.trim()
    const afinidadesValidas = afinidades
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
        .map((afinidade) => ({ afinidade }))

    if (
        !alunoMatricula ||
        !periodoLetivo.trim() ||
        !historico.trim() ||
        !necessidades.trim() ||
        !dificuldades.trim() ||
        !propostas.trim() ||
        afinidadesValidas.length === 0
    ) {
      setError(
          'Preencha todos os campos obrigatórios do PEI (aluno, período letivo, histórico, necessidades específicas, dificuldades, propostas de adaptação e ao menos uma afinidade).',
      )
      return
    }

    setError('')
    setSuccess('')
    setPending(true)
    try {
      const payload = {
        alunoMatricula,
        periodoLetivo: periodoLetivo.trim(),
        historico: historico.trim(),
        necessidades: necessidades.trim(),
        afinidades: afinidadesValidas,
        dificuldades: dificuldades.trim(),
        propostas: propostas.trim(),
      }
      if (editingPei) {
        await api.atualizarPei(editingPei.id, payload)
        setSuccess(
            'Plano Educacional Individualizado (PEI) atualizado com sucesso.',
        )
      } else {
        await api.cadastrarPei(payload)
        setSuccess(
            'Plano Educacional Individualizado (PEI) registrado com sucesso.',
        )
      }
      resetForm()
      if (params.has('editar')) {
        const next = new URLSearchParams(params)
        next.delete('editar')
        setParams(next, { replace: true })
      }
      setMatriculaSelecionada(alunoMatricula)
      setLoadingPeis(true)
      setReloadCount((count) => count + 1)
    } catch (reason) {
      setError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível salvar o PEI.',
      )
    } finally {
      setPending(false)
    }
  }

  async function handleDelete(item: Pei) {
    if (
        !window.confirm(
            `Tem certeza de que deseja excluir o PEI do período letivo ${item.periodoLetivo}?`,
        )
    ) {
      return
    }
    setError('')
    setSuccess('')
    try {
      await api.excluirPei(item.alunoMatricula || matriculaAtiva, item.id)
      if (editingPei?.id === item.id) {
        resetForm()
      }
      setSuccess('PEI excluído com sucesso.')
      setLoadingPeis(true)
      setReloadCount((count) => count + 1)
    } catch (reason) {
      setError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível excluir o PEI.',
      )
    }
  }

  return (
      <>
        <PageTitle
            eyebrow="INCLUSÃO PEDAGÓGICA"
            title="Plano Educacional Individualizado (PEI)"
            description="Registre, edite e consulte o histórico, as necessidades específicas, afinidades, dificuldades e propostas de adaptação do estudante."
        />
        {loading ? (
            <Loading />
        ) : loadError ? (
            <>
              <Notice>{loadError}</Notice>
              <button className="button secondary" onClick={retry}>
                Tentar novamente
              </button>
            </>
        ) : (
            <div className="form-layout">
              <section className="panel form-panel">
                <div className="panel-heading">
              <span className="section-icon">
                <BookOpenCheck size={22} />
              </span>
                  <div>
                    <h2>{editingPei ? 'Editar PEI' : 'Registrar PEI'}</h2>
                    <p>
                      {editingPei
                          ? `Editando registro do período letivo ${editingPei.periodoLetivo}.`
                          : 'Os campos marcados com * são obrigatórios.'}
                    </p>
                  </div>
                  {editingPei && (
                      <button
                          type="button"
                          className="button secondary"
                          onClick={cancelEdit}
                      >
                        <X size={16} />
                        Cancelar edição
                      </button>
                  )}
                </div>
                {error && <Notice>{error}</Notice>}
                {success && <Notice success>{success}</Notice>}
                <form onSubmit={submit} noValidate>
                  <fieldset disabled={pending}>
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="pei-aluno">Aluno *</label>
                        <select
                            id="pei-aluno"
                            name="alunoMatricula"
                            value={matriculaAtiva}
                            disabled={Boolean(editingPei)}
                            onChange={(event) => {
                              setLoadingPeis(true)
                              setMatriculaSelecionada(event.target.value)
                            }}
                            required
                        >
                          <option value="">Selecione o aluno</option>
                          {alunos?.map((aluno) => (
                              <option key={aluno.idAluno} value={aluno.matricula}>
                                {aluno.nome} · {aluno.matricula} ({aluno.curso})
                              </option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="pei-periodo">Período letivo *</label>
                        <input
                            id="pei-periodo"
                            name="periodoLetivo"
                            placeholder="Ex.: 2026.2"
                            maxLength={50}
                            value={periodoLetivo}
                            onChange={(event) => setPeriodoLetivo(event.target.value)}
                            required
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="pei-historico">Histórico do aluno *</label>
                        <textarea
                            id="pei-historico"
                            name="historico"
                            rows={3}
                            placeholder="Descreva a trajetória acadêmica e de acompanhamento do estudante…"
                            value={historico}
                            onChange={(event) => setHistorico(event.target.value)}
                            required
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="pei-necessidades">
                          Necessidades educacionais específicas *
                        </label>
                        <textarea
                            id="pei-necessidades"
                            name="necessidades"
                            rows={3}
                            placeholder="Informe as condições, recursos e apoios específicos necessários…"
                            value={necessidades}
                            onChange={(event) => setNecessidades(event.target.value)}
                            required
                        />
                      </div>
                      <div className="field full">
                        <div className="subform-header">
                      <span className="field-group-title">
                        Afinidades e potencialidades *
                      </span>
                          <button
                              type="button"
                              className="button secondary"
                              onClick={addAfinidade}
                          >
                            <Plus size={16} />
                            Adicionar afinidade
                          </button>
                        </div>
                        <div className="dynamic-list">
                          {afinidades.map((afinidade, index) => (
                              <div className="inline-input-row" key={index}>
                                <input
                                    id={`afinidade-${index}`} aria-label={`Afinidade ${index + 1}`}
                                    placeholder="Ex.: Projetos práticos, recursos visuais, trabalho colaborativo…"
                                    value={afinidade}
                                    onChange={(event) =>
                                        updateAfinidade(index, event.target.value)
                                    }
                                />
                                {afinidades.length > 1 && (
                                    <button
                                        type="button"
                                        className="icon-button"
                                        aria-label={`Remover afinidade ${index + 1}`}
                                        onClick={() => removeAfinidade(index)}
                                    >
                                      <Trash2 size={16} />
                                    </button>
                                )}
                              </div>
                          ))}
                        </div>
                      </div>
                      <div className="field full">
                        <label htmlFor="pei-dificuldades">
                          Dificuldades identificadas *
                        </label>
                        <textarea
                            id="pei-dificuldades"
                            name="dificuldades"
                            rows={3}
                            placeholder="Descreva as barreiras ou dificuldades pedagógicas observadas…"
                            value={dificuldades}
                            onChange={(event) => setDificuldades(event.target.value)}
                            required
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="pei-propostas">
                          Propostas de adaptação *
                        </label>
                        <textarea
                            id="pei-propostas"
                            name="propostas"
                            rows={3}
                            placeholder="Estratégias pedagógicas, adaptações curriculares e avaliativas recomendadas…"
                            value={propostas}
                            onChange={(event) => setPropostas(event.target.value)}
                            required
                        />
                      </div>
                    </div>
                  </fieldset>
                  <div className="form-actions">
                    {editingPei && (
                        <button
                            type="button"
                            className="button secondary"
                            onClick={cancelEdit}
                            disabled={pending}
                        >
                          Cancelar
                        </button>
                    )}
                    <button
                        type="submit"
                        className="button primary"
                        disabled={pending}
                    >
                      {pending
                          ? 'Salvando…'
                          : editingPei
                              ? 'Salvar alterações'
                              : 'Registrar PEI'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>
                      PEIs do aluno{' '}
                      <span className="count-badge">{peis.length}</span>
                    </h2>
                    <p>
                      Consulte os Planos Educacionais Individualizados vinculados ao
                      estudante selecionado.
                    </p>
                  </div>
                </div>
                {loadingPeis ? (
                    <Loading />
                ) : peis.length === 0 ? (
                    <Empty title="Nenhum PEI registrado para este aluno">
                      Preencha o formulário acima para cadastrar o Plano Educacional
                      Individualizado.
                    </Empty>
                ) : (
                    <ul className="timeline">
                      {peis.map((item) => {
                        const isOpen = expandedId === item.id
                        return (
                            <li key={item.id}>
                      <span className="timeline-dot">
                        <BookOpenCheck size={16} />
                      </span>
                              <article>
                                <div className="timeline-header">
                                  <div>
                                    <h3>Período letivo {item.periodoLetivo}</h3>
                                    <p
                                        className="professional"
                                        style={{ marginTop: '0.2rem' }}
                                    >
                                      Registrado em {formatDate(item.dataCriacao)}
                                    </p>
                                  </div>
                                  <div className="row-actions">
                                    <button
                                        type="button"
                                        className="button secondary"
                                        onClick={() =>
                                            setExpandedId(isOpen ? null : item.id)
                                        }
                                    >
                                      {isOpen ? (
                                          <>
                                            <ChevronUp size={15} />
                                            Ocultar
                                          </>
                                      ) : (
                                          <>
                                            <ChevronDown size={15} />
                                            Ver detalhes
                                          </>
                                      )}
                                    </button>
                                    <button
                                        type="button"
                                        className="row-action"
                                        aria-label="Editar PEI"
                                        title="Editar PEI"
                                        onClick={() => startEdit(item)}
                                    >
                                      <Pencil size={15} />
                                    </button>
                                    <button
                                        type="button"
                                        className="row-action danger-action"
                                        aria-label="Excluir PEI"
                                        title="Excluir PEI"
                                        onClick={() => void handleDelete(item)}
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </div>
                                </div>

                                {isOpen && (
                                    <div
                                        style={{
                                          marginTop: '0.9rem',
                                          paddingTop: '0.9rem',
                                          borderTop: '1px solid rgba(15, 23, 42, 0.08)',
                                          display: 'flex',
                                          flexDirection: 'column',
                                          gap: '0.6rem',
                                        }}
                                    >
                                      <p className="observations">
                                        <strong>Necessidades específicas:</strong>{' '}
                                        {item.necessidadesEspecificas}
                                        {'\n'}
                                        <strong>Histórico:</strong> {item.historico}
                                        {'\n'}
                                        <strong>Dificuldades:</strong> {item.dificuldades}
                                        {'\n'}
                                        <strong>Propostas de adaptação:</strong>{' '}
                                        {item.propostasAdaptacao}
                                      </p>
                                      {item.afinidades?.length > 0 && (
                                          <ul className="attachments">
                                            {item.afinidades.map((af, idx) => (
                                                <li key={af.id || idx}>{af.afinidade}</li>
                                            ))}
                                          </ul>
                                      )}
                                      <div>
                                        <PdfButton tipo="pei" id={item.id} />
                                      </div>
                                    </div>
                                )}
                              </article>
                            </li>
                        )
                      })}
                    </ul>
                )}
              </section>
            </div>
        )}
      </>
  )
}