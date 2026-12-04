import { PdfButton } from '../components/PdfButton'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Pencil,
  Trash2,
  X,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context'
import { api } from '../lib/api'
import { formatDate, initials } from '../lib/format'
import { useResource } from '../hooks/useResource'
import { Empty, Loading, Notice, PageTitle } from '../components/common'
import type { PlanoAcao } from '../types'

function localDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function PlanosAcaoPage() {
  const [params, setParams] = useSearchParams()
  const { session, can } = useAuth()
  const {
    data: alunos,
    error: loadError,
    loading,
    retry,
  } = useResource(api.alunos)

  const selectedParam = Number(params.get('aluno'))
  const editarParamId = Number(params.get('editar'))
  const alunoSelecionado =
      alunos?.find((item) => item.idAluno === selectedParam) || alunos?.[0]
  const idAlunoAtivo = alunoSelecionado?.idAluno || 0

  const [editingPlano, setEditingPlano] = useState<PlanoAcao | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [responsavelNome, setResponsavelNome] = useState('')
  const [responsavelParentesco, setResponsavelParentesco] = useState('')
  const [responsavelContato, setResponsavelContato] = useState('')
  const [possuiComorbidades, setPossuiComorbidades] = useState(false)
  const [comorbidades, setComorbidades] = useState('')
  const [usoMedicacaoContinua, setUsoMedicacaoContinua] = useState(false)
  const [medicacaoContinua, setMedicacaoContinua] = useState('')
  const [servicosApoio, setServicosApoio] = useState('')
  const [documentosComprobatorios, setDocumentosComprobatorios] = useState('')
  const [necessidadesEspecificas, setNecessidadesEspecificas] = useState('')
  const [percursoEducacional, setPercursoEducacional] = useState('')
  const [principaisDemandas, setPrincipaisDemandas] = useState('')
  const [propostasIntervencao, setPropostasIntervencao] = useState('')
  const [assinaturaCoordenador, setAssinaturaCoordenador] = useState(
      session.nome,
  )
  const [dataDocumento, setDataDocumento] = useState(localDate())

  const [planos, setPlanos] = useState<PlanoAcao[]>([])
  const [loadingPlanos, setLoadingPlanos] = useState(false)
  const [planosError, setPlanosError] = useState('')
  const [reloadCount, setReloadCount] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [pending, setPending] = useState(false)

  const startEdit = useCallback((plano: PlanoAcao) => {
    setEditingPlano(plano)
    setResponsavelNome(plano.responsavelNome || '')
    setResponsavelParentesco(plano.responsavelParentesco || '')
    setResponsavelContato(plano.responsavelContato || '')
    setPossuiComorbidades(plano.possuiComorbidades)
    setComorbidades(plano.comorbidades || '')
    setUsoMedicacaoContinua(plano.usoMedicacaoContinua)
    setMedicacaoContinua(plano.medicacaoContinua || '')
    setServicosApoio(plano.servicosApoio || '')
    setDocumentosComprobatorios(plano.documentosComprobatorios || '')
    setNecessidadesEspecificas(plano.necessidadesEspecificas)
    setPercursoEducacional(plano.percursoEducacional)
    setPrincipaisDemandas(plano.principaisDemandas)
    setPropostasIntervencao(plano.propostasIntervencao)
    setAssinaturaCoordenador(plano.assinaturaCoordenador)
    setDataDocumento(plano.dataDocumento)
    setError('')
    setSuccess('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    if (!idAlunoAtivo) return
    const controller = new AbortController()
    let active = true
    api
        .planosAcao(idAlunoAtivo, controller.signal)
        .then((items) => {
          if (!active) return
          setPlanos(items)
          setPlanosError('')
          if (editarParamId) {
            const alvo = items.find((p) => p.idPlano === editarParamId)
            if (alvo) startEdit(alvo)
          }
        })
        .catch((reason: unknown) => {
          if (!active || controller.signal.aborted) return
          setPlanos([])
          setPlanosError(
              reason instanceof Error
                  ? reason.message
                  : 'Não foi possível carregar os planos de ação.',
          )
        })
        .finally(() => {
          if (active && !controller.signal.aborted) setLoadingPlanos(false)
        })
    return () => {
      active = false
      controller.abort()
    }
  }, [idAlunoAtivo, reloadCount, editarParamId, startEdit])

  function resetForm() {
    setEditingPlano(null)
    setResponsavelNome('')
    setResponsavelParentesco('')
    setResponsavelContato('')
    setPossuiComorbidades(false)
    setComorbidades('')
    setUsoMedicacaoContinua(false)
    setMedicacaoContinua('')
    setServicosApoio('')
    setDocumentosComprobatorios('')
    setNecessidadesEspecificas('')
    setPercursoEducacional('')
    setPrincipaisDemandas('')
    setPropostasIntervencao('')
    setAssinaturaCoordenador(session.nome)
    setDataDocumento(localDate())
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
    if (pending || !alunoSelecionado) return

    if (
        !necessidadesEspecificas.trim() ||
        !percursoEducacional.trim() ||
        !principaisDemandas.trim() ||
        !propostasIntervencao.trim() ||
        !assinaturaCoordenador.trim() ||
        !dataDocumento.trim()
    ) {
      setError(
          'Preencha todas as seções obrigatórias do plano de ação, a assinatura da coordenação e a data do documento. Campos com apenas espaços não são válidos.',
      )
      return
    }
    if (possuiComorbidades && !comorbidades.trim()) {
      setError(
          'Descreva as comorbidades quando marcado que o aluno possui comorbidades.',
      )
      return
    }
    if (usoMedicacaoContinua && !medicacaoContinua.trim()) {
      setError(
          'Descreva a medicação de uso contínuo quando marcado que o aluno faz uso.',
      )
      return
    }

    setError('')
    setSuccess('')
    setPending(true)
    try {
      const payload = {
        idAluno: alunoSelecionado.idAluno,
        responsavelNome: responsavelNome.trim() || null,
        responsavelParentesco: responsavelParentesco.trim() || null,
        responsavelContato: responsavelContato.trim() || null,
        possuiComorbidades,
        comorbidades: possuiComorbidades ? comorbidades.trim() : null,
        usoMedicacaoContinua,
        medicacaoContinua: usoMedicacaoContinua
            ? medicacaoContinua.trim()
            : null,
        servicosApoio: servicosApoio.trim() || null,
        documentosComprobatorios: documentosComprobatorios.trim() || null,
        necessidadesEspecificas: necessidadesEspecificas.trim(),
        percursoEducacional: percursoEducacional.trim(),
        principaisDemandas: principaisDemandas.trim(),
        propostasIntervencao: propostasIntervencao.trim(),
        assinaturaCoordenador: assinaturaCoordenador.trim(),
        dataDocumento: dataDocumento.trim(),
      }
      if (editingPlano) {
        const atualizado = await api.atualizarPlanoAcao(
            editingPlano.idPlano,
            payload,
        )
        setPlanos((prev) =>
            prev.map((p) =>
                p.idPlano === atualizado.idPlano ? atualizado : p,
            ),
        )
        setSuccess('Plano de ação atualizado com sucesso.')
      } else {
        const criado = await api.cadastrarPlanoAcao(payload)
        setPlanos((prev) => [criado, ...prev])
        setSuccess('Plano de ação registrado com sucesso.')
      }
      resetForm()
      if (params.has('editar')) {
        const next = new URLSearchParams(params)
        next.delete('editar')
        setParams(next, { replace: true })
      }
    } catch (reason) {
      setError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível salvar o plano de ação.',
      )
    } finally {
      setPending(false)
    }
  }

  async function handleDelete(plano: PlanoAcao) {
    if (
        !window.confirm(
            `Tem certeza de que deseja excluir o plano de ação do dia ${formatDate(plano.dataDocumento)}?`,
        )
    ) {
      return
    }
    setError('')
    setSuccess('')
    try {
      await api.excluirPlanoAcao(plano.idPlano)
      setPlanos((prev) => prev.filter((p) => p.idPlano !== plano.idPlano))
      if (editingPlano?.idPlano === plano.idPlano) {
        resetForm()
      }
      setSuccess('Plano de ação excluído com sucesso.')
    } catch (reason) {
      setError(
          reason instanceof Error
              ? reason.message
              : 'Não foi possível excluir o plano de ação.',
      )
    }
  }

  return (
      <>
        <PageTitle
            eyebrow="ANEXO II · MODELO INSTITUCIONAL"
            title="Planos de ação da CLAI"
            description="Registre, edite e consulte o plano de ação individualizado vinculado ao estudante."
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
        ) : !alunos?.length ? (
            <Empty title="Cadastre um aluno para registrar planos de ação">
              Os planos de ação são vinculados aos estudantes cadastrados na CLAI.
            </Empty>
        ) : (
            <>
              <section className="panel student-picker">
                <label htmlFor="plano-aluno-select">Selecione um aluno</label>
                <select
                    id="plano-aluno-select"
                    value={alunoSelecionado?.idAluno || ''}
                    disabled={Boolean(editingPlano)}
                    onChange={(event) => {
                      setError('')
                      setSuccess('')
                      setPlanosError('')
                      setLoadingPlanos(true)
                      resetForm()
                      setParams({ aluno: event.target.value })
                    }}
                >
                  {alunos.map((aluno) => (
                      <option key={aluno.idAluno} value={aluno.idAluno}>
                        {aluno.nome} · {aluno.matricula} ({aluno.curso})
                      </option>
                  ))}
                </select>
              </section>

              {alunoSelecionado && (
                  <div className="form-layout">
                    {can('planos:cadastrar') && (
                        <section className="panel form-panel">
                          <div className="student-summary">
                    <span className="avatar large">
                      {initials(alunoSelecionado.nome)}
                    </span>
                            <div>
                              <h2>{alunoSelecionado.nome}</h2>
                              <p>
                                Matrícula {alunoSelecionado.matricula}
                                <span>•</span>
                                {alunoSelecionado.curso}
                                <span>•</span>
                                {alunoSelecionado.email || 'E-mail não informado'}
                              </p>
                            </div>
                          </div>
                          <div className="panel-heading">
                    <span className="section-icon">
                      <ClipboardCheck size={22} />
                    </span>
                            <div>
                              <h2>
                                {editingPlano
                                    ? 'Editar plano de ação'
                                    : 'Novo plano de ação'}
                              </h2>
                              <p>
                                {editingPlano
                                    ? `Editando plano de ${formatDate(editingPlano.dataDocumento)}.`
                                    : 'Os campos marcados com * são obrigatórios.'}
                              </p>
                            </div>
                            {editingPlano && (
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
                                  <label htmlFor="responsavelNome">
                                    Nome do responsável
                                  </label>
                                  <input
                                      id="responsavelNome"
                                      name="responsavelNome"
                                      placeholder="Familiar ou contato de referência"
                                      maxLength={150}
                                      value={responsavelNome}
                                      onChange={(event) =>
                                          setResponsavelNome(event.target.value)
                                      }
                                  />
                                </div>
                                <div className="field">
                                  <label htmlFor="responsavelParentesco">
                                    Parentesco / vínculo
                                  </label>
                                  <input
                                      id="responsavelParentesco"
                                      name="responsavelParentesco"
                                      placeholder="Ex.: Mãe, Pai, Responsável legal"
                                      maxLength={80}
                                      value={responsavelParentesco}
                                      onChange={(event) =>
                                          setResponsavelParentesco(event.target.value)
                                      }
                                  />
                                </div>
                                <div className="field full">
                                  <label htmlFor="responsavelContato">
                                    Contato do responsável
                                  </label>
                                  <input
                                      id="responsavelContato"
                                      name="responsavelContato"
                                      placeholder="Telefone ou e-mail do responsável"
                                      maxLength={100}
                                      value={responsavelContato}
                                      onChange={(event) =>
                                          setResponsavelContato(event.target.value)
                                      }
                                  />
                                </div>

                                <div className="field full">
                                  <label className="checkbox-option">
                                    <input
                                        type="checkbox"
                                        checked={possuiComorbidades}
                                        onChange={(event) =>
                                            setPossuiComorbidades(event.target.checked)
                                        }
                                    />
                                    <span>O aluno possui comorbidades?</span>
                                  </label>
                                </div>
                                {possuiComorbidades && (
                                    <div className="field full">
                                      <label htmlFor="comorbidades">
                                        Descrição das comorbidades *
                                      </label>
                                      <textarea
                                          id="comorbidades"
                                          name="comorbidades"
                                          rows={2}
                                          placeholder="Descreva as comorbidades associadas…"
                                          value={comorbidades}
                                          onChange={(event) =>
                                              setComorbidades(event.target.value)
                                          }
                                          required
                                      />
                                    </div>
                                )}

                                <div className="field full">
                                  <label className="checkbox-option">
                                    <input
                                        type="checkbox"
                                        checked={usoMedicacaoContinua}
                                        onChange={(event) =>
                                            setUsoMedicacaoContinua(event.target.checked)
                                        }
                                    />
                                    <span>Faz uso de medicação contínua?</span>
                                  </label>
                                </div>
                                {usoMedicacaoContinua && (
                                    <div className="field full">
                                      <label htmlFor="medicacaoContinua">
                                        Descrição da medicação contínua *
                                      </label>
                                      <textarea
                                          id="medicacaoContinua"
                                          name="medicacaoContinua"
                                          rows={2}
                                          placeholder="Informe os medicamentos de uso contínuo e observações…"
                                          value={medicacaoContinua}
                                          onChange={(event) =>
                                              setMedicacaoContinua(event.target.value)
                                          }
                                          required
                                      />
                                    </div>
                                )}

                                <div className="field full">
                                  <label htmlFor="servicosApoio">
                                    Serviços de apoio utilizados ou necessários
                                  </label>
                                  <textarea
                                      id="servicosApoio"
                                      name="servicosApoio"
                                      rows={2}
                                      placeholder="Intérprete, ledor, atendimento educacional especializado, psicopedagogia…"
                                      value={servicosApoio}
                                      onChange={(event) =>
                                          setServicosApoio(event.target.value)
                                      }
                                  />
                                </div>
                                <div className="field full">
                                  <label htmlFor="documentosComprobatorios">
                                    Documentos comprobatórios apresentados
                                  </label>
                                  <textarea
                                      id="documentosComprobatorios"
                                      name="documentosComprobatorios"
                                      rows={2}
                                      placeholder="Laudos médicos, pareceres pedagógicos ou relatórios entregues…"
                                      value={documentosComprobatorios}
                                      onChange={(event) =>
                                          setDocumentosComprobatorios(event.target.value)
                                      }
                                  />
                                </div>

                                <div className="field full">
                                  <label htmlFor="necessidadesEspecificas">
                                    Necessidades específicas *
                                  </label>
                                  <textarea
                                      id="necessidadesEspecificas"
                                      name="necessidadesEspecificas"
                                      rows={3}
                                      placeholder="Descreva as necessidades educacionais específicas do estudante…"
                                      value={necessidadesEspecificas}
                                      onChange={(event) =>
                                          setNecessidadesEspecificas(event.target.value)
                                      }
                                      required
                                  />
                                </div>
                                <div className="field full">
                                  <label htmlFor="percursoEducacional">
                                    Avanços, dificuldades e potencialidades no percurso
                                    educacional *
                                  </label>
                                  <textarea
                                      id="percursoEducacional"
                                      name="percursoEducacional"
                                      rows={3}
                                      placeholder="Relate o percurso educacional, avanços, dificuldades e potencialidades…"
                                      value={percursoEducacional}
                                      onChange={(event) =>
                                          setPercursoEducacional(event.target.value)
                                      }
                                      required
                                  />
                                </div>
                                <div className="field full">
                                  <label htmlFor="principaisDemandas">
                                    Principais demandas *
                                  </label>
                                  <textarea
                                      id="principaisDemandas"
                                      name="principaisDemandas"
                                      rows={3}
                                      placeholder="Identifique as principais demandas acadêmicas e de inclusão…"
                                      value={principaisDemandas}
                                      onChange={(event) =>
                                          setPrincipaisDemandas(event.target.value)
                                      }
                                      required
                                  />
                                </div>
                                <div className="field full">
                                  <label htmlFor="propostasIntervencao">
                                    Propostas iniciais de intervenção *
                                  </label>
                                  <textarea
                                      id="propostasIntervencao"
                                      name="propostasIntervencao"
                                      rows={3}
                                      placeholder="Defina as propostas e encaminhamentos iniciais da CLAI…"
                                      value={propostasIntervencao}
                                      onChange={(event) =>
                                          setPropostasIntervencao(event.target.value)
                                      }
                                      required
                                  />
                                </div>

                                <div className="field">
                                  <label htmlFor="assinaturaCoordenador">
                                    Assinatura / identificação da coordenação *
                                  </label>
                                  <input
                                      id="assinaturaCoordenador"
                                      name="assinaturaCoordenador"
                                      placeholder="Nome e cargo do responsável pela assinatura"
                                      maxLength={150}
                                      value={assinaturaCoordenador}
                                      onChange={(event) =>
                                          setAssinaturaCoordenador(event.target.value)
                                      }
                                      required
                                  />
                                </div>
                                <div className="field">
                                  <label htmlFor="dataDocumento">
                                    Data do documento *
                                  </label>
                                  <input
                                      id="dataDocumento"
                                      name="dataDocumento"
                                      type="date"
                                      value={dataDocumento}
                                      onChange={(event) =>
                                          setDataDocumento(event.target.value)
                                      }
                                      required
                                  />
                                </div>
                              </div>
                            </fieldset>
                            <div className="form-actions">
                              {editingPlano && (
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
                                    : editingPlano
                                        ? 'Salvar alterações'
                                        : 'Registrar plano de ação'}
                              </button>
                            </div>
                          </form>
                        </section>
                    )}

                    <section className="panel">
                      <div className="panel-heading">
                        <div>
                          <h2>
                            Planos registrados de {alunoSelecionado.nome}{' '}
                            <span className="count-badge">{planos.length}</span>
                          </h2>
                          <p>
                            Histórico de planos de ação vinculados a{' '}
                            {alunoSelecionado.matricula}.
                          </p>
                        </div>
                      </div>
                      {loadingPlanos ? (
                          <Loading />
                      ) : planosError ? (
                          <div className="panel-body">
                            <Notice>{planosError}</Notice>
                            <button
                                type="button"
                                className="button secondary"
                                onClick={() => {
                                  setLoadingPlanos(true)
                                  setReloadCount((count) => count + 1)
                                }}
                            >
                              Tentar novamente
                            </button>
                          </div>
                      ) : planos.length === 0 ? (
                          <Empty title="Ainda não há planos de ação para este aluno">
                            Registre um plano de ação para documentar as demandas e
                            intervenções da CLAI.
                          </Empty>
                      ) : (
                          <ul className="timeline">
                            {planos.map((plano) => {
                              const isOpen = expandedId === plano.idPlano
                              return (
                                  <li key={plano.idPlano}>
                          <span className="timeline-dot">
                            <ClipboardCheck size={16} />
                          </span>
                                    <article>
                                      <div className="timeline-header">
                                        <div>
                                          <h3>
                                            Plano de ação ·{' '}
                                            {formatDate(plano.dataDocumento)}
                                          </h3>
                                          <p
                                              className="professional"
                                              style={{ marginTop: '0.2rem' }}
                                          >
                                            Coordenação: {plano.assinaturaCoordenador}
                                          </p>
                                        </div>
                                        <div className="row-actions">
                                          <button
                                              type="button"
                                              className="button secondary"
                                              onClick={() =>
                                                  setExpandedId(
                                                      isOpen ? null : plano.idPlano,
                                                  )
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
                                          {can('planos:cadastrar') && (
                                              <>
                                                <button
                                                    type="button"
                                                    className="row-action"
                                                    aria-label="Editar plano de ação"
                                                    title="Editar plano de ação"
                                                    onClick={() => startEdit(plano)}
                                                >
                                                  <Pencil size={15} />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="row-action danger-action"
                                                    aria-label="Excluir plano de ação"
                                                    title="Excluir plano de ação"
                                                    onClick={() => void handleDelete(plano)}
                                                >
                                                  <Trash2 size={15} />
                                                </button>
                                              </>
                                          )}
                                        </div>
                                      </div>

                                      {isOpen && (
                                          <div
                                              style={{
                                                marginTop: '0.9rem',
                                                paddingTop: '0.9rem',
                                                borderTop:
                                                    '1px solid rgba(15, 23, 42, 0.08)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '0.6rem',
                                              }}
                                          >
                                            <p className="professional">
                                              Registrado por {plano.autor}
                                              {plano.responsavelNome
                                                  ? ` · Responsável: ${plano.responsavelNome}${plano.responsavelParentesco ? ` (${plano.responsavelParentesco})` : ''}`
                                                  : ''}
                                            </p>
                                            <p className="observations">
                                              <strong>Necessidades específicas:</strong>{' '}
                                              {plano.necessidadesEspecificas}
                                              {'\n'}
                                              <strong>Percurso educacional:</strong>{' '}
                                              {plano.percursoEducacional}
                                              {'\n'}
                                              <strong>Principais demandas:</strong>{' '}
                                              {plano.principaisDemandas}
                                              {'\n'}
                                              <strong>Propostas de intervenção:</strong>{' '}
                                              {plano.propostasIntervencao}
                                              {plano.possuiComorbidades &&
                                              plano.comorbidades
                                                  ? `\nComorbidades: ${plano.comorbidades}`
                                                  : ''}
                                              {plano.usoMedicacaoContinua &&
                                              plano.medicacaoContinua
                                                  ? `\nMedicação contínua: ${plano.medicacaoContinua}`
                                                  : ''}
                                              {plano.servicosApoio
                                                  ? `\nServiços de apoio: ${plano.servicosApoio}`
                                                  : ''}
                                              {plano.documentosComprobatorios
                                                  ? `\nDocumentos comprobatórios: ${plano.documentosComprobatorios}`
                                                  : ''}
                                            </p>
                                            <div>
                                              <PdfButton tipo="plano" id={plano.idPlano} />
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
        )}
      </>
  )
}