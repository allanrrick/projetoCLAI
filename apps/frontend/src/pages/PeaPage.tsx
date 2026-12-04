import { PdfButton } from '../components/PdfButton'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { formatDate } from '../lib/format'
import { useResource } from '../hooks/useResource'
import { Empty, Loading, Notice, PageTitle } from '../components/common'
import type { Pea } from '../types'

export function PeaPage() {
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
  const [editingPea, setEditingPea] = useState<Pea | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [periodoLetivo, setPeriodoLetivo] = useState('')
  const [disciplina, setDisciplina] = useState('')
  const [docente, setDocente] = useState('')
  const [objetivos, setObjetivos] = useState('')
  const [conteudos, setConteudos] = useState('')
  const [estrategiasEnsino, setEstrategiasEnsino] = useState('')
  const [avaliacaoAdaptada, setAvaliacaoAdaptada] = useState('')

  const [filtroDisciplina, setFiltroDisciplina] = useState('')
  const [peas, setPeas] = useState<Pea[]>([])
  const [loadingPeas, setLoadingPeas] = useState(false)
  const [reloadCount, setReloadCount] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [pending, setPending] = useState(false)

  const matriculaAtiva = matriculaSelecionada || alunos?.[0]?.matricula || ''
  const editarParamId = Number(params.get('editar'))

  const startEdit = useCallback((item: Pea) => {
    setEditingPea(item)
    setMatriculaSelecionada(item.alunoMatricula || matriculaAtiva)
    setPeriodoLetivo(item.periodoLetivo)
    setDisciplina(item.disciplina)
    setDocente(item.docente)
    setObjetivos(item.objetivos)
    setConteudos(item.conteudos)
    setEstrategiasEnsino(item.estrategiasEnsino)
    setAvaliacaoAdaptada(item.avaliacaoAdaptada)
    setError('')
    setSuccess('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [matriculaAtiva])

  useEffect(() => {
    if (!matriculaAtiva) return
    let active = true
    api
        .peas(matriculaAtiva, filtroDisciplina)
        .then((items) => {
          if (!active) return
          setPeas(items)
          if (editarParamId) {
            const alvo = items.find((i) => i.id === editarParamId)
            if (alvo) startEdit(alvo)
          }
        })
        .catch(() => {
          if (active) setPeas([])
        })
        .finally(() => {
          if (active) setLoadingPeas(false)
        })
    return () => {
      active = false
    }
  }, [matriculaAtiva, filtroDisciplina, reloadCount, editarParamId, startEdit])

  function resetForm() {
    setEditingPea(null)
    setPeriodoLetivo('')
    setDisciplina('')
    setDocente('')
    setObjetivos('')
    setConteudos('')
    setEstrategiasEnsino('')
    setAvaliacaoAdaptada('')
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const alunoMatricula = matriculaAtiva.trim()

    if (
        !alunoMatricula ||
        !disciplina.trim() ||
        !periodoLetivo.trim() ||
        !docente.trim() ||
        !objetivos.trim() ||
        !conteudos.trim() ||
        !estrategiasEnsino.trim() ||
        !avaliacaoAdaptada.trim()
    ) {
      setError(
          'Preencha todos os campos obrigatórios do PEA (aluno, disciplina, período letivo, docente, objetivos adaptados, conteúdos programáticos, estratégias de ensino e avaliação adaptada).',
      )
      return
    }

    setError('')
    setSuccess('')
    setPending(true)
    try {
      const payload = {
        alunoMatricula,
        disciplina: disciplina.trim(),
        periodoLetivo: periodoLetivo.trim(),
        docente: docente.trim(),
        objetivos: objetivos.trim(),
        conteudos: conteudos.trim(),
        estrategiasEnsino: estrategiasEnsino.trim(),
        avaliacaoAdaptada: avaliacaoAdaptada.trim(),
      }
      if (editingPea) {
        await api.atualizarPea(editingPea.id, payload)
        setSuccess('Plano de Ensino Adaptado (PEA) atualizado com sucesso.')
      } else {
        await api.cadastrarPea(payload)
        setSuccess('Plano de Ensino Adaptado (PEA) registrado com sucesso.')
      }
      resetForm()
      if (params.has('editar')) {
        const next = new URLSearchParams(params)
        next.delete('editar')
        setParams(next, { replace: true })
      }
      setMatriculaSelecionada(alunoMatricula)
      setLoadingPeas(true)
      setReloadCount((count) => count + 1)
    } catch (reason) {
      setError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível salvar o PEA.',
      )
    } finally {
      setPending(false)
    }
  }

  async function handleDelete(item: Pea) {
    if (
        !window.confirm(
            `Tem certeza de que deseja excluir o PEA de ${item.disciplina} (${item.periodoLetivo})?`,
        )
    ) {
      return
    }
    setError('')
    setSuccess('')
    try {
      await api.excluirPea(item.alunoMatricula || matriculaAtiva, item.id)
      if (editingPea?.id === item.id) {
        resetForm()
      }
      setSuccess('PEA excluído com sucesso.')
      setLoadingPeas(true)
      setReloadCount((count) => count + 1)
    } catch (reason) {
      setError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível excluir o PEA.',
      )
    }
  }

  return (
      <>
        <PageTitle
            eyebrow="ENSINO ADAPTADO"
            title="Plano de Ensino Adaptado (PEA)"
            description="Registre, edite e consulte as adaptações curriculares, estratégias de ensino e avaliações por estudante e disciplina."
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
                <FileSpreadsheet size={22} />
              </span>
                  <div>
                    <h2>{editingPea ? 'Editar PEA' : 'Registrar PEA'}</h2>
                    <p>
                      {editingPea
                          ? `Editando plano de ${editingPea.disciplina} (${editingPea.periodoLetivo}).`
                          : 'Os campos marcados com * são obrigatórios.'}
                    </p>
                  </div>
                  {editingPea && (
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
                        <label htmlFor="pea-aluno">Aluno *</label>
                        <select
                            id="pea-aluno"
                            name="alunoMatricula"
                            value={matriculaAtiva}
                            disabled={Boolean(editingPea)}
                            onChange={(event) => {
                              setLoadingPeas(true)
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
                        <label htmlFor="pea-periodo">Período letivo *</label>
                        <input
                            id="pea-periodo"
                            name="periodoLetivo"
                            placeholder="Ex.: 2026.2"
                            maxLength={50}
                            value={periodoLetivo}
                            onChange={(event) => setPeriodoLetivo(event.target.value)}
                            required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="pea-disciplina">Disciplina *</label>
                        <input
                            id="pea-disciplina"
                            name="disciplina"
                            placeholder="Nome da disciplina"
                            maxLength={150}
                            value={disciplina}
                            onChange={(event) => setDisciplina(event.target.value)}
                            required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="pea-docente">Docente *</label>
                        <input
                            id="pea-docente"
                            name="docente"
                            placeholder="Docente responsável pela disciplina"
                            maxLength={150}
                            value={docente}
                            onChange={(event) => setDocente(event.target.value)}
                            required
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="pea-objetivos">Objetivos adaptados *</label>
                        <textarea
                            id="pea-objetivos"
                            name="objetivos"
                            rows={3}
                            placeholder="Descreva os objetivos de aprendizagem adaptados para o estudante…"
                            value={objetivos}
                            onChange={(event) => setObjetivos(event.target.value)}
                            required
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="pea-conteudos">
                          Conteúdos programáticos *
                        </label>
                        <textarea
                            id="pea-conteudos"
                            name="conteudos"
                            rows={3}
                            placeholder="Liste os conteúdos e unidades que serão trabalhados…"
                            value={conteudos}
                            onChange={(event) => setConteudos(event.target.value)}
                            required
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="pea-estrategias">
                          Estratégias de ensino *
                        </label>
                        <textarea
                            id="pea-estrategias"
                            name="estrategiasEnsino"
                            rows={3}
                            placeholder="Metodologias, recursos didáticos e tecnologias assistivas…"
                            value={estrategiasEnsino}
                            onChange={(event) =>
                                setEstrategiasEnsino(event.target.value)
                            }
                            required
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="pea-avaliacao">Avaliação adaptada *</label>
                        <textarea
                            id="pea-avaliacao"
                            name="avaliacaoAdaptada"
                            rows={3}
                            placeholder="Instrumentos, critérios e adaptações avaliativas…"
                            value={avaliacaoAdaptada}
                            onChange={(event) =>
                                setAvaliacaoAdaptada(event.target.value)
                            }
                            required
                        />
                      </div>
                    </div>
                  </fieldset>
                  <div className="form-actions">
                    {editingPea && (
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
                          : editingPea
                              ? 'Salvar alterações'
                              : 'Registrar PEA'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>
                      PEAs vinculados{' '}
                      <span className="count-badge">{peas.length}</span>
                    </h2>
                    <p>
                      Consulte os Planos de Ensino Adaptados vinculados ao aluno e
                      filtre por disciplina.
                    </p>
                  </div>
                </div>
                <div className="filter-bar">
                  <div className="search-field">
                    <Search size={18} />
                    <input
                        aria-label="Filtrar PEA por disciplina"
                        placeholder="Filtrar por disciplina"
                        value={filtroDisciplina}
                        onChange={(event) => {
                          setLoadingPeas(true)
                          setFiltroDisciplina(event.target.value)
                        }}
                    />
                  </div>
                  {filtroDisciplina && (
                      <button
                          type="button"
                          className="text-button"
                          onClick={() => {
                            setLoadingPeas(true)
                            setFiltroDisciplina('')
                          }}
                      >
                        Limpar
                      </button>
                  )}
                </div>
                {loadingPeas ? (
                    <Loading />
                ) : peas.length === 0 ? (
                    <Empty title="Nenhum PEA encontrado">
                      {filtroDisciplina
                          ? 'Nenhum plano encontrado para a disciplina informada.'
                          : 'Preencha o formulário acima para registrar o primeiro PEA deste estudante.'}
                    </Empty>
                ) : (
                    <ul className="timeline">
                      {peas.map((item) => {
                        const isOpen = expandedId === item.id
                        return (
                            <li key={item.id}>
                      <span className="timeline-dot">
                        <FileSpreadsheet size={16} />
                      </span>
                              <article>
                                <div className="timeline-header">
                                  <div>
                                    <h3>
                                      {item.disciplina} · {item.periodoLetivo}
                                    </h3>
                                    <p
                                        className="professional"
                                        style={{ marginTop: '0.2rem' }}
                                    >
                                      Docente: {item.docente} ·{' '}
                                      {formatDate(item.dataCriacao)}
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
                                        aria-label="Editar PEA"
                                        title="Editar PEA"
                                        onClick={() => startEdit(item)}
                                    >
                                      <Pencil size={15} />
                                    </button>
                                    <button
                                        type="button"
                                        className="row-action danger-action"
                                        aria-label="Excluir PEA"
                                        title="Excluir PEA"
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
                                        <strong>Objetivos:</strong> {item.objetivos}
                                        {'\n'}
                                        <strong>Conteúdos:</strong> {item.conteudos}
                                        {'\n'}
                                        <strong>Estratégias de ensino:</strong>{' '}
                                        {item.estrategiasEnsino}
                                        {'\n'}
                                        <strong>Avaliação adaptada:</strong>{' '}
                                        {item.avaliacaoAdaptada}
                                      </p>
                                      <div>
                                        <PdfButton tipo="pea" id={item.id} />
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