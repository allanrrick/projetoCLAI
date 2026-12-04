import { RelatorioAnexos } from '../components/RelatorioAnexos'
import { PdfButton } from '../components/PdfButton'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ChevronDown,
  ChevronUp,
  FileCheck2,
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
import type {
  GrupoAspecto,
  NivelAprendizado,
  RelatorioAcompanhamento,
  RelatorioAspecto,
} from '../types'

const OPCOES_ASPECTOS: {
  grupo: GrupoAspecto
  titulo: string
  opcoes: string[]
}[] = [
  {
    grupo: 'RELACIONAMENTO',
    titulo: 'Aspectos de relacionamento',
    opcoes: [
      'Interage bem com colegas e docentes',
      'Participa de atividades em grupo',
      'Solicita auxílio quando necessário',
      'Comunica-se de forma assertiva',
    ],
  },
  {
    grupo: 'COGNITIVO',
    titulo: 'Aspectos cognitivos',
    opcoes: [
      'Compreende os conceitos trabalhados',
      'Realiza as atividades no tempo proposto',
      'Utiliza recursos de tecnologia assistiva',
      'Demonstra autonomia nos estudos',
    ],
  },
  {
    grupo: 'SOCIOEMOCIONAL',
    titulo: 'Aspectos socioemocionais',
    opcoes: [
      'Demonstra motivação e interesse',
      'Adapta-se bem à rotina acadêmica',
      'Apresenta pontualidade e assiduidade',
      'Lida bem com avaliações e prazos',
    ],
  },
]

const NIVEIS_LABELS: Record<NivelAprendizado, string> = {
  SATISFATORIO: 'Satisfatório',
  BOM: 'Bom',
  OTIMO: 'Ótimo',
}

function localDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

type HabilidadeDraft = {
  habilidadeDesenvolvida: string
  nivelAprendizado: NivelAprendizado
  observacoes: string
}

export function Relatorios() {
  const [params, setParams] = useSearchParams()
  const {
    data: alunos,
    error: loadError,
    loading,
    retry,
  } = useResource(api.alunos)
  const [relatorios, setRelatorios] = useState<RelatorioAcompanhamento[]>([])
  const [loadedRevision, setLoadedRevision] = useState(-1)
  const [relatoriosError, setRelatoriosError] = useState('')
  const [revision, setRevision] = useState(0)
  const loadingRelatorios = loadedRevision !== revision

  const [editingRelatorio, setEditingRelatorio] =
      useState<RelatorioAcompanhamento | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [alunoId, setAlunoId] = useState(params.get('aluno') || '')
  const [periodoLetivo, setPeriodoLetivo] = useState('')
  const [dataRelatorio, setDataRelatorio] = useState(localDate())
  const [componenteCurricular, setComponenteCurricular] = useState('')
  const [docente, setDocente] = useState('')
  const [comentarioRelacionamento, setComentarioRelacionamento] = useState('')
  const [comentarioCognitivo, setComentarioCognitivo] = useState('')
  const [comentarioSocioemocional, setComentarioSocioemocional] = useState('')
  const [avancosGerais, setAvancosGerais] = useState('')
  const [relatoDificuldades, setRelatoDificuldades] = useState('')
  const [fatoresExternos, setFatoresExternos] = useState('')
  const [parecer, setParecer] = useState('')

  const [aspectosSelecionados, setAspectosSelecionados] = useState<
      RelatorioAspecto[]
  >([])
  const [habilidades, setHabilidades] = useState<HabilidadeDraft[]>([
    {
      habilidadeDesenvolvida: '',
      nivelAprendizado: 'BOM',
      observacoes: '',
    },
  ])
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [pending, setPending] = useState(false)

  const editarParamId = Number(params.get('editar'))

  const startEdit = useCallback((item: RelatorioAcompanhamento) => {
    setEditingRelatorio(item)
    setAlunoId(String(item.alunoId))
    setPeriodoLetivo(item.periodoLetivo)
    setDataRelatorio(item.dataRelatorio)
    setComponenteCurricular(item.componenteCurricular)
    setDocente(item.docente)
    setComentarioRelacionamento(item.comentarioRelacionamento || '')
    setComentarioCognitivo(item.comentarioCognitivo || '')
    setComentarioSocioemocional(item.comentarioSocioemocional || '')
    setAvancosGerais(item.avancosGerais || '')
    setRelatoDificuldades(item.relatoDificuldades || '')
    setFatoresExternos(item.fatoresExternos || '')
    setParecer(item.parecer)
    setAspectosSelecionados(
        item.aspectos?.map((a) => ({
          grupo: a.grupo,
          opcao: a.opcao,
          descricaoOutros: a.descricaoOutros ?? null,
        })) || [],
    )
    setHabilidades(
        item.habilidades?.length
            ? item.habilidades.map((h) => ({
              habilidadeDesenvolvida: h.habilidadeDesenvolvida,
              nivelAprendizado: h.nivelAprendizado,
              observacoes: h.observacoes || '',
            }))
            : [
              {
                habilidadeDesenvolvida: '',
                nivelAprendizado: 'BOM',
                observacoes: '',
              },
            ],
    )
    setError('')
    setSuccess('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    let active = true
    api
        .relatorios()
        .then((items) => {
          if (!active) return
          setRelatorios(items)
          setRelatoriosError('')
          if (editarParamId) {
            const alvo = items.find((r) => r.id === editarParamId)
            if (alvo) startEdit(alvo)
          }
        })
        .catch((reason: unknown) => {
          if (active)
            setRelatoriosError(
                reason instanceof Error
                    ? reason.message
                    : 'Não foi possível carregar os relatórios.',
            )
        })
        .finally(() => {
          if (active) setLoadedRevision(revision)
        })
    return () => {
      active = false
    }
  }, [revision, editarParamId, startEdit])

  function resetForm(keepAlunoId?: string) {
    setEditingRelatorio(null)
    if (keepAlunoId !== undefined) setAlunoId(keepAlunoId)
    setPeriodoLetivo('')
    setDataRelatorio(localDate())
    setComponenteCurricular('')
    setDocente('')
    setComentarioRelacionamento('')
    setComentarioCognitivo('')
    setComentarioSocioemocional('')
    setAvancosGerais('')
    setRelatoDificuldades('')
    setFatoresExternos('')
    setParecer('')
    setAspectosSelecionados([])
    setHabilidades([
      {
        habilidadeDesenvolvida: '',
        nivelAprendizado: 'BOM',
        observacoes: '',
      },
    ])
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

  function toggleAspecto(grupo: GrupoAspecto, opcao: string) {
    setAspectosSelecionados((prev) => {
      const exists = prev.some(
          (item) => item.grupo === grupo && item.opcao === opcao,
      )
      return exists
          ? prev.filter((item) => !(item.grupo === grupo && item.opcao === opcao))
          : [...prev, { grupo, opcao }]
    })
  }

  function updateHabilidade(index: number, patch: Partial<HabilidadeDraft>) {
    setHabilidades((prev) =>
        prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    )
  }

  function addHabilidade() {
    if (habilidades.length >= 7) return
    setHabilidades((prev) => [
      ...prev,
      {
        habilidadeDesenvolvida: '',
        nivelAprendizado: 'BOM',
        observacoes: '',
      },
    ])
  }

  function removeHabilidade(index: number) {
    setHabilidades((prev) => prev.filter((_, i) => i !== index))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const selectedId = Number(alunoId)

    if (
        !selectedId ||
        !periodoLetivo.trim() ||
        !componenteCurricular.trim() ||
        !docente.trim() ||
        !dataRelatorio.trim() ||
        !parecer.trim()
    ) {
      setError(
          'Preencha aluno, período letivo, componente curricular, docente, data do relatório e parecer conclusivo.',
      )
      return
    }

    const habilidadesValidas = habilidades
        .map((item) => ({
          habilidadeDesenvolvida: item.habilidadeDesenvolvida.trim(),
          nivelAprendizado: item.nivelAprendizado,
          observacoes: item.observacoes.trim() || null,
        }))
        .filter((item) => item.habilidadeDesenvolvida.length > 0)
        .map((item, idx) => ({
          ...item,
          ordem: idx + 1,
        }))

    setError('')
    setSuccess('')
    setPending(true)
    try {
      const payload = {
        alunoId: selectedId,
        periodoLetivo: periodoLetivo.trim(),
        componenteCurricular: componenteCurricular.trim(),
        docente: docente.trim(),
        dataRelatorio: dataRelatorio.trim(),
        comentarioRelacionamento: comentarioRelacionamento.trim() || null,
        comentarioCognitivo: comentarioCognitivo.trim() || null,
        comentarioSocioemocional: comentarioSocioemocional.trim() || null,
        avancosGerais: avancosGerais.trim() || null,
        relatoDificuldades: relatoDificuldades.trim() || null,
        fatoresExternos: fatoresExternos.trim() || null,
        aspectos: aspectosSelecionados,
        habilidades: habilidadesValidas,
        parecer: parecer.trim(),
      }
      if (editingRelatorio) {
        const atualizado = await api.atualizarRelatorio(
            editingRelatorio.id,
            payload,
        )
        setRelatorios((prev) =>
            prev.map((r) =>
                r.id === atualizado.id
                    ? { ...atualizado, alunoId: atualizado.alunoId || selectedId }
                    : r,
            ),
        )
        setSuccess('Relatório de acompanhamento atualizado com sucesso.')
      } else {
        const criado = await api.cadastrarRelatorio(payload)
        setRelatorios((prev) => [
          { ...criado, alunoId: criado.alunoId || selectedId },
          ...prev,
        ])
        setSuccess('Relatório de acompanhamento registrado com sucesso.')
      }
      resetForm(String(selectedId))
      if (params.has('editar')) {
        const next = new URLSearchParams(params)
        next.delete('editar')
        setParams(next, { replace: true })
      }
    } catch (reason) {
      setError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível salvar o relatório de acompanhamento.',
      )
    } finally {
      setPending(false)
    }
  }

  async function handleDelete(item: RelatorioAcompanhamento) {
    if (
        !window.confirm(
            `Tem certeza de que deseja excluir o relatório de ${item.componenteCurricular} (${item.periodoLetivo})?`,
        )
    ) {
      return
    }
    setError('')
    setSuccess('')
    try {
      await api.excluirRelatorio(item.id)
      setRelatorios((prev) => prev.filter((r) => r.id !== item.id))
      if (editingRelatorio?.id === item.id) {
        resetForm()
      }
      setSuccess('Relatório excluído com sucesso.')
    } catch (reason) {
      setError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível excluir o relatório.',
      )
    }
  }

  const relatoriosVisiveis = alunoId
      ? relatorios.filter((item) => item.alunoId === Number(alunoId))
      : relatorios

  return (
      <>
        <PageTitle
            eyebrow="ACOMPANHAMENTO INDIVIDUALIZADO"
            title="Relatório de acompanhamento"
            description="Registre, edite e consulte o desenvolvimento acadêmico, cognitivo e socioemocional do estudante."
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
                <FileCheck2 size={22} />
              </span>
                  <div>
                    <h2>
                      {editingRelatorio
                          ? 'Editar relatório de acompanhamento'
                          : 'Preencher relatório de acompanhamento'}
                    </h2>
                    <p>
                      {editingRelatorio
                          ? `Editando relatório de ${editingRelatorio.componenteCurricular} (${editingRelatorio.periodoLetivo}).`
                          : 'Os campos marcados com * são obrigatórios.'}
                    </p>
                  </div>
                  {editingRelatorio && (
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
                      <div className="field full">
                        <label htmlFor="relatorio-aluno">Aluno *</label>
                        <select
                            id="relatorio-aluno"
                            name="alunoId"
                            value={alunoId}
                            onChange={(event) => setAlunoId(event.target.value)}
                            required
                        >
                          <option value="">Selecione o aluno</option>
                          {alunos?.map((aluno) => (
                              <option key={aluno.idAluno} value={aluno.idAluno}>
                                {aluno.nome} · {aluno.matricula} ({aluno.curso})
                              </option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="periodoLetivo">Período letivo *</label>
                        <input
                            id="periodoLetivo"
                            name="periodoLetivo"
                            placeholder="Ex.: 2026.2"
                            maxLength={50}
                            value={periodoLetivo}
                            onChange={(event) => setPeriodoLetivo(event.target.value)}
                            required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="dataRelatorio">Data do relatório *</label>
                        <input
                            id="dataRelatorio"
                            name="dataRelatorio"
                            type="date"
                            value={dataRelatorio}
                            onChange={(event) => setDataRelatorio(event.target.value)}
                            required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="componenteCurricular">
                          Componente curricular *
                        </label>
                        <input
                            id="componenteCurricular"
                            name="componenteCurricular"
                            placeholder="Disciplina ou atividade"
                            maxLength={150}
                            value={componenteCurricular}
                            onChange={(event) =>
                                setComponenteCurricular(event.target.value)
                            }
                            required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="docente">Docente *</label>
                        <input
                            id="docente"
                            name="docente"
                            placeholder="Nome do docente responsável"
                            maxLength={150}
                            value={docente}
                            onChange={(event) => setDocente(event.target.value)}
                            required
                        />
                      </div>

                      {OPCOES_ASPECTOS.map(({ grupo, titulo, opcoes }) => (
                          <div className="field full" key={grupo}>
                            <span className="field-group-title">{titulo}</span>
                            <div className="checkbox-grid">
                              {opcoes.map((opcao) => {
                                const checked = aspectosSelecionados.some(
                                    (item) =>
                                        item.grupo === grupo && item.opcao === opcao,
                                )
                                return (
                                    <label key={opcao} className="checkbox-option">
                                      <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() => toggleAspecto(grupo, opcao)}
                                      />
                                      <span>{opcao}</span>
                                    </label>
                                )
                              })}
                            </div>
                          </div>
                      ))}

                      <div className="field full">
                        <label htmlFor="comentarioRelacionamento">
                          Comentário sobre relacionamento
                        </label>
                        <textarea
                            id="comentarioRelacionamento"
                            name="comentarioRelacionamento"
                            rows={2}
                            placeholder="Observações sobre interação e convivência…"
                            value={comentarioRelacionamento}
                            onChange={(event) =>
                                setComentarioRelacionamento(event.target.value)
                            }
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="comentarioCognitivo">
                          Comentário cognitivo
                        </label>
                        <textarea
                            id="comentarioCognitivo"
                            name="comentarioCognitivo"
                            rows={2}
                            placeholder="Observações sobre compreensão e aprendizagem…"
                            value={comentarioCognitivo}
                            onChange={(event) =>
                                setComentarioCognitivo(event.target.value)
                            }
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="comentarioSocioemocional">
                          Comentário socioemocional
                        </label>
                        <textarea
                            id="comentarioSocioemocional"
                            name="comentarioSocioemocional"
                            rows={2}
                            placeholder="Observações sobre autonomia, motivação e adaptação…"
                            value={comentarioSocioemocional}
                            onChange={(event) =>
                                setComentarioSocioemocional(event.target.value)
                            }
                        />
                      </div>

                      <div className="field full">
                        <div className="subform-header">
                      <span className="field-group-title">
                        Habilidades desenvolvidas (até 7)
                      </span>
                          {habilidades.length < 7 && (
                              <button
                                  type="button"
                                  className="button secondary"
                                  onClick={addHabilidade}
                              >
                                <Plus size={16} />
                                Adicionar habilidade
                              </button>
                          )}
                        </div>
                        <div className="dynamic-list">
                          {habilidades.map((item, index) => (
                              <div className="dynamic-row" key={index}>
                                <div className="field">
                                  <label htmlFor={`habilidade-${index}`}>
                                    Habilidade {index + 1}
                                  </label>
                                  <input
                                      id={`habilidade-${index}`}
                                      placeholder="Descreva a habilidade trabalhada"
                                      value={item.habilidadeDesenvolvida}
                                      onChange={(event) =>
                                          updateHabilidade(index, {
                                            habilidadeDesenvolvida: event.target.value,
                                          })
                                      }
                                  />
                                </div>
                                <div className="field">
                                  <label htmlFor={`nivel-${index}`}>
                                    Nível de aprendizado {index + 1}
                                  </label>
                                  <select
                                      id={`nivel-${index}`}
                                      value={item.nivelAprendizado}
                                      onChange={(event) =>
                                          updateHabilidade(index, {
                                            nivelAprendizado: event.target
                                                .value as NivelAprendizado,
                                          })
                                      }
                                  >
                                    <option value="SATISFATORIO">Satisfatório</option>
                                    <option value="BOM">Bom</option>
                                    <option value="OTIMO">Ótimo</option>
                                  </select>
                                </div>
                                <div className="field full">
                                  <label htmlFor={`obs-habilidade-${index}`}>
                                    Observações da habilidade {index + 1}
                                  </label>
                                  <div className="inline-input-row">
                                    <input
                                        id={`obs-habilidade-${index}`}
                                        placeholder="Observações complementares (opcional)"
                                        value={item.observacoes}
                                        onChange={(event) =>
                                            updateHabilidade(index, {
                                              observacoes: event.target.value,
                                            })
                                        }
                                    />
                                    {habilidades.length > 1 && (
                                        <button
                                            type="button"
                                            className="icon-button"
                                            aria-label={`Remover habilidade ${index + 1}`}
                                            onClick={() => removeHabilidade(index)}
                                        >
                                          <Trash2 size={16} />
                                        </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                          ))}
                        </div>
                      </div>

                      <div className="field full">
                        <label htmlFor="avancosGerais">Avanços gerais</label>
                        <textarea
                            id="avancosGerais"
                            name="avancosGerais"
                            rows={2}
                            placeholder="Principais avanços percebidos no período…"
                            value={avancosGerais}
                            onChange={(event) => setAvancosGerais(event.target.value)}
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="relatoDificuldades">
                          Relato de dificuldades
                        </label>
                        <textarea
                            id="relatoDificuldades"
                            name="relatoDificuldades"
                            rows={2}
                            placeholder="Principais dificuldades identificadas…"
                            value={relatoDificuldades}
                            onChange={(event) =>
                                setRelatoDificuldades(event.target.value)
                            }
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="fatoresExternos">Fatores externos</label>
                        <textarea
                            id="fatoresExternos"
                            name="fatoresExternos"
                            rows={2}
                            placeholder="Fatores externos relevantes ao acompanhamento…"
                            value={fatoresExternos}
                            onChange={(event) =>
                                setFatoresExternos(event.target.value)
                            }
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="parecer">Parecer conclusivo *</label>
                        <textarea
                            id="parecer"
                            name="parecer"
                            rows={3}
                            placeholder="Síntese e encaminhamentos do relatório…"
                            value={parecer}
                            onChange={(event) => setParecer(event.target.value)}
                            required
                        />
                      </div>
                    </div>
                  </fieldset>
                  <div className="form-actions">
                    {editingRelatorio && (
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
                          : editingRelatorio
                              ? 'Salvar alterações'
                              : 'Salvar relatório'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>
                      Relatórios registrados{' '}
                      <span className="count-badge">
                    {relatoriosVisiveis.length}
                  </span>
                    </h2>
                    <p>
                      Consulte os relatórios de acompanhamento emitidos para os
                      estudantes.
                    </p>
                  </div>
                </div>
                {loadingRelatorios ? (
                    <Loading />
                ) : relatoriosError ? (
                    <>
                      <Notice>{relatoriosError}</Notice>
                      <button
                          className="button secondary"
                          onClick={() => setRevision((value) => value + 1)}
                      >
                        Tentar novamente
                      </button>
                    </>
                ) : relatoriosVisiveis.length === 0 ? (
                    <Empty title="Nenhum relatório registrado">
                      Preencha o formulário acima para registrar o primeiro relatório
                      de acompanhamento.
                    </Empty>
                ) : (
                    <ul className="timeline">
                      {relatoriosVisiveis.map((item) => {
                        const estudante = alunos?.find(
                            (aluno) => aluno.idAluno === item.alunoId,
                        )
                        const isOpen = expandedId === item.id
                        return (
                            <li key={item.id}>
                      <span className="timeline-dot">
                        <FileCheck2 size={16} />
                      </span>
                              <article>
                                <div className="timeline-header">
                                  <div>
                                    <h3>
                                      {item.componenteCurricular} · {item.periodoLetivo}
                                    </h3>
                                    <p
                                        className="professional"
                                        style={{ marginTop: '0.2rem' }}
                                    >
                                      {estudante ? `${estudante.nome} · ` : ''}
                                      Docente: {item.docente} ·{' '}
                                      {formatDate(item.dataRelatorio)}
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
                                        aria-label="Editar relatório"
                                        title="Editar relatório"
                                        onClick={() => startEdit(item)}
                                    >
                                      <Pencil size={15} />
                                    </button>
                                    <button
                                        type="button"
                                        className="row-action danger-action"
                                        aria-label="Excluir relatório"
                                        title="Excluir relatório"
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
                                          gap: '0.75rem',
                                        }}
                                    >
                                      <p className="observations">{item.parecer}</p>
                                      {item.aspectos?.length > 0 && (
                                          <ul className="attachments">
                                            {item.aspectos.map((aspecto, idx) => (
                                                <li
                                                    key={`${aspecto.grupo}-${aspecto.opcao}-${idx}`}
                                                >
                                                  {aspecto.opcao}
                                                </li>
                                            ))}
                                          </ul>
                                      )}
                                      {item.habilidades?.length > 0 && (
                                          <ul className="attachments">
                                            {item.habilidades.map((hab, idx) => (
                                                <li key={`${hab.ordem}-${idx}`}>
                                                  {hab.habilidadeDesenvolvida} (
                                                  {NIVEIS_LABELS[hab.nivelAprendizado] ||
                                                      hab.nivelAprendizado}
                                                  )
                                                </li>
                                            ))}
                                          </ul>
                                      )}
                                      <div>
                                        <PdfButton tipo="relatorio" id={item.id} />
                                      </div>
                                      <RelatorioAnexos
                                          id={item.id}
                                          documentos={item.documentos}
                                          onUpdate={(docs) =>
                                              setRelatorios((current) =>
                                                  current.map((relatorio) =>
                                                      relatorio.id === item.id
                                                          ? { ...relatorio, documentos: docs }
                                                          : relatorio,
                                                  ),
                                              )
                                          }
                                      />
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