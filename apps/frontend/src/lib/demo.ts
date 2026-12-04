import type {
  Aluno,
  Atendimento,
  AtualizarAtendimento,
  Curso,
  Disciplina,
  HistoricoParams,
  NovoAluno,
  NovoAtendimento,
  NovoPea,
  NovoPei,
  NovoPlanoAcao,
  NovoRelatorio,
  NovoUsuario,
  Pea,
  Pei,
  Permission,
  PlanoAcao,
  RelatorioAcompanhamento,
  Session,
} from '../types'
import { ApiError } from './api'
import { normalize } from './format'

const fullPermissions: Permission[] = [
  'alunos:consultar',
  'alunos:cadastrar',
  'alunos:editar',
  'alunos:desativar',
  'atendimentos:consultar',
  'atendimentos:cadastrar',
  'planos:consultar',
  'planos:cadastrar',
]

export const session: Session = {
  nome: 'Profissional CLAI',
  email: 'demo@example.com',
  perfil: 'PROFISSIONAL_CLAI',
  permissoes: fullPermissions,
}

export function cadastrarUsuario(input: NovoUsuario): Session {
  const permissoes: Permission[] =
      input.perfil === 'ASSISTENTE' ? ['alunos:consultar'] : fullPermissions
  return {
    nome: input.nome,
    email: input.email,
    perfil: input.perfil || 'PROFISSIONAL_CLAI',
    permissoes,
  }
}

const alunos: Aluno[] = [
  {
    idAluno: 1,
    matricula: 'DEMO001',
    nome: 'Ana Oliveira (exemplo)',
    email: 'ana@example.com',
    curso: 'Análise e Desenvolvimento de Sistemas',
    ativo: true,
    dataCadastro: '2026-10-09',
  },
  {
    idAluno: 2,
    matricula: 'DEMO002',
    nome: 'Bruno Santos (exemplo)',
    email: 'bruno@example.com',
    curso: 'Engenharia Civil',
    ativo: true,
    dataCadastro: '2026-10-10',
  },
  {
    idAluno: 3,
    matricula: 'DEMO003',
    nome: 'Clara Lima (exemplo)',
    email: null,
    curso: 'Licenciatura em Matemática',
    ativo: true,
    dataCadastro: '2026-10-12',
  },
  {
    idAluno: 4,
    matricula: 'DEMO004',
    nome: 'Daniel Costa (exemplo)',
    email: 'daniel@example.com',
    curso: 'Técnico em Informática',
    ativo: false,
    dataCadastro: '2026-10-13',
  },
]

const atendimentos: Atendimento[] = [
  {
    idAtendimento: 1,
    idAluno: 1,
    data: '2026-10-10',
    hora: '09:00',
    observacoes:
        'Acolhimento inicial e levantamento das necessidades de acompanhamento. Registro fictício para demonstração.',
    profissional: 'Profissional CLAI',
    documentos: [],
  },
  {
    idAtendimento: 2,
    idAluno: 1,
    data: '2026-10-14',
    hora: '14:30',
    observacoes:
        'Orientação sobre recursos de acessibilidade e organização da rotina de estudos. Registro fictício para demonstração.',
    profissional: 'Profissional CLAI',
    documentos: [],
  },
  {
    idAtendimento: 3,
    idAluno: 2,
    data: '2026-10-13',
    hora: '10:00',
    observacoes:
        'Acompanhamento pedagógico. Registro fictício para demonstração.',
    profissional: 'Profissional CLAI',
    documentos: [],
  },
]

export const getAlunos = () => structuredClone(alunos)

export function getAtendimentos(id: number, params: HistoricoParams = {}) {
  const { inicio, fim, ordem = 'desc' } = params
  if (inicio && fim && inicio > fim)
    throw new ApiError(
        'A data final deve ser igual ou posterior à data inicial.',
        400,
    )
  const query = normalize(params.q?.trim() || '')
  return structuredClone(
      atendimentos
          .filter(
              (item) =>
                  item.idAluno === id &&
                  (!inicio || item.data >= inicio) &&
                  (!fim || item.data <= fim) &&
                  (!query ||
                      normalize(item.observacoes).includes(query) ||
                      normalize(item.profissional).includes(query) ||
                      item.documentos.some((doc) => normalize(doc.nome).includes(query))),
          )
          .sort(
              (a, b) =>
                  `${a.data}T${a.hora}`.localeCompare(`${b.data}T${b.hora}`) *
                  (ordem === 'desc' ? -1 : 1),
          ),
  )
}

const cursos: Curso[] = [
  'Análise e Desenvolvimento de Sistemas',
  'Automação Industrial',
  'Engenharia Civil',
  'Engenharia de Controle e Automação',
  'Licenciatura em Física',
  'Licenciatura em Matemática',
  'Técnico em Edificações',
  'Técnico em Eletromecânica',
  'Técnico em Informática',
].map((nome, index) => ({ idCurso: index + 1, nome }))

const disciplinas: Disciplina[] = []

export const getCursos = () =>
    structuredClone(cursos).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

export const getDisciplinas = () =>
    structuredClone(disciplinas).sort((a, b) =>
        a.nome.localeCompare(b.nome, 'pt-BR'),
    )

export function cadastrarCurso(value: string): Curso {
  const nome = value.trim().replace(/\s+/g, ' ')
  if (!nome || nome.length > 100)
    throw new ApiError('Informe o nome do curso com até 100 caracteres.', 400)
  if (cursos.some((curso) => normalize(curso.nome) === normalize(nome)))
    throw new ApiError('Já existe um curso com este nome.', 409)
  const curso = { idCurso: Date.now(), nome }
  cursos.push(curso)
  return structuredClone(curso)
}

export function atualizarCurso(id: number, value: string): Curso {
  const curso = cursos.find((item) => item.idCurso === id)
  if (!curso) throw new ApiError('Curso não encontrado.', 404)
  const nome = value.trim().replace(/\s+/g, ' ')
  if (!nome || nome.length > 100)
    throw new ApiError('Informe o nome do curso com até 100 caracteres.', 400)
  if (
      cursos.some(
          (item) =>
              item.idCurso !== id && normalize(item.nome) === normalize(nome),
      )
  )
    throw new ApiError('Já existe outro curso com este nome.', 409)
  curso.nome = nome
  return structuredClone(curso)
}

export function excluirCurso(id: number): void {
  const index = cursos.findIndex((item) => item.idCurso === id)
  if (index === -1) throw new ApiError('Curso não encontrado.', 404)
  cursos.splice(index, 1)
}

export function cadastrarDisciplina(value: string): Disciplina {
  const nome = value.trim().replace(/\s+/g, ' ')
  if (!nome || nome.length > 150)
    throw new ApiError(
        'Informe o nome da disciplina com até 150 caracteres.',
        400,
    )
  if (disciplinas.some((item) => normalize(item.nome) === normalize(nome)))
    throw new ApiError('Já existe uma disciplina com este nome.', 409)
  const disciplina = { idDisciplina: Date.now(), nome }
  disciplinas.push(disciplina)
  return structuredClone(disciplina)
}

export function atualizarDisciplina(id: number, value: string): Disciplina {
  const disciplina = disciplinas.find((item) => item.idDisciplina === id)
  if (!disciplina) throw new ApiError('Disciplina não encontrada.', 404)
  const nome = value.trim().replace(/\s+/g, ' ')
  if (!nome || nome.length > 150)
    throw new ApiError(
        'Informe o nome da disciplina com até 150 caracteres.',
        400,
    )
  if (
      disciplinas.some(
          (item) =>
              item.idDisciplina !== id && normalize(item.nome) === normalize(nome),
      )
  )
    throw new ApiError('Já existe outra disciplina com este nome.', 409)
  disciplina.nome = nome
  return structuredClone(disciplina)
}

export function excluirDisciplina(id: number): void {
  const index = disciplinas.findIndex((item) => item.idDisciplina === id)
  if (index === -1) throw new ApiError('Disciplina não encontrada.', 404)
  disciplinas.splice(index, 1)
}

export function cadastrarAluno(input: NovoAluno): Aluno {
  if (
      alunos.some(
          (aluno) =>
              aluno.matricula === input.matricula ||
              (input.email &&
                  aluno.email?.toLowerCase() === input.email.toLowerCase()),
      )
  ) {
    throw new ApiError('Já existe um aluno com esta matrícula ou e-mail.', 409)
  }
  const aluno = {
    ...input,
    idAluno: Date.now(),
    ativo: true,
    dataCadastro: new Date().toLocaleDateString('en-CA'),
  }
  alunos.push(aluno)
  return structuredClone(aluno)
}

export function atualizarAluno(id: number, input: NovoAluno): Aluno {
  const aluno = alunos.find((item) => item.idAluno === id)
  if (!aluno) throw new ApiError('Aluno não encontrado.', 404)
  if (
      alunos.some(
          (item) =>
              item.idAluno !== id &&
              (item.matricula === input.matricula ||
                  (input.email &&
                      item.email?.toLowerCase() === input.email.toLowerCase())),
      )
  )
    throw new ApiError(
        'Matrícula ou e-mail já cadastrado para outro aluno.',
        409,
    )
  Object.assign(aluno, input)
  return structuredClone(aluno)
}

export function desativarAluno(id: number): void {
  const aluno = alunos.find((item) => item.idAluno === id)
  if (!aluno) throw new ApiError('Aluno não encontrado.', 404)
  if (!aluno.ativo) throw new ApiError('Aluno já está desativado.', 409)
  aluno.ativo = false
}

export function reativarAluno(id: number): void {
  const aluno = alunos.find((item) => item.idAluno === id)
  if (!aluno) throw new ApiError('Aluno não encontrado.', 404)
  if (aluno.ativo) throw new ApiError('Aluno já está ativo.', 409)
  aluno.ativo = true
}

export function cadastrarAtendimento(input: NovoAtendimento): Atendimento {
  const { documentos, ...dados } = input
  if (!alunos.some((aluno) => aluno.idAluno === dados.idAluno))
    throw new ApiError('Aluno não encontrado.', 404)
  const id = Date.now()
  const atendimento = {
    ...dados,
    idAtendimento: id,
    profissional: session.nome,
    documentos: documentos.map((file, i) => ({
      id: `${id}-${i}`,
      nome: file.name,
      url: URL.createObjectURL(file),
    })),
  }
  atendimentos.push(atendimento)
  return structuredClone(atendimento)
}

export function atualizarAtendimento(
    id: number,
    input: AtualizarAtendimento,
): Atendimento {
  const item = atendimentos.find((a) => a.idAtendimento === id)
  if (!item) throw new ApiError('Atendimento não encontrado.', 404)
  item.data = input.data
  item.hora = input.hora
  item.observacoes = input.observacoes
  if (input.removerDocumento) {
    item.documentos = []
  } else if (input.documento) {
    item.documentos = [
      {
        id: `${id}-${Date.now()}`,
        nome: input.documento.name,
        url: URL.createObjectURL(input.documento),
      },
    ]
  }
  return structuredClone(item)
}

export function excluirAtendimento(id: number): void {
  const index = atendimentos.findIndex((item) => item.idAtendimento === id)
  if (index === -1) throw new ApiError('Atendimento não encontrado.', 404)
  atendimentos.splice(index, 1)
}

const relatorios: RelatorioAcompanhamento[] = [
  {
    id: 1,
    alunoId: 1,
    periodoLetivo: '2026.2',
    componenteCurricular: 'Estrutura de Dados',
    docente: 'Prof. Carlos Mendes',
    comentarioRelacionamento: 'Participa ativamente das aulas práticas.',
    comentarioCognitivo: 'Boa assimilação com apoio de material visual.',
    comentarioSocioemocional: 'Demonstra engajamento e autonomia.',
    avancosGerais: 'Evolução consistente na resolução de exercícios.',
    relatoDificuldades: 'Necessita de tempo adicional em avaliações escritas.',
    fatoresExternos: '',
    aspectos: [
      {
        id: 1,
        grupo: 'RELACIONAMENTO',
        opcao: 'Interage bem com colegas e docentes',
      },
      {
        id: 2,
        grupo: 'COGNITIVO',
        opcao: 'Compreende os conceitos trabalhados',
      },
    ],
    habilidades: [
      {
        id: 1,
        ordem: 1,
        habilidadeDesenvolvida: 'Implementação de listas encadeadas',
        nivelAprendizado: 'OTIMO',
        observacoes: 'Concluiu todas as atividades práticas.',
      },
    ],
    parecer:
        'Recomenda-se manter o acompanhamento semestral e o tempo adicional em provas.',
    dataRelatorio: '2026-10-15',
  },
]

export const getRelatorios = () => structuredClone(relatorios)

export function cadastrarRelatorio(
    input: NovoRelatorio,
): RelatorioAcompanhamento {
  if (!alunos.some((aluno) => aluno.idAluno === input.alunoId))
    throw new ApiError('Aluno não encontrado.', 404)
  const relatorio: RelatorioAcompanhamento = {
    ...input,
    id: Date.now(),
  }
  relatorios.unshift(relatorio)
  return structuredClone(relatorio)
}

export function atualizarRelatorio(
    id: number,
    input: NovoRelatorio,
): RelatorioAcompanhamento {
  const item = relatorios.find((r) => r.id === id)
  if (!item) throw new ApiError('Relatório não encontrado.', 404)
  Object.assign(item, input)
  return structuredClone(item)
}

export function excluirRelatorio(id: number): void {
  const index = relatorios.findIndex((r) => r.id === id)
  if (index === -1) throw new ApiError('Relatório não encontrado.', 404)
  relatorios.splice(index, 1)
}

const peis: Pei[] = [
  {
    id: 1,
    alunoMatricula: 'DEMO001',
    periodoLetivo: '2026.2',
    historico:
        'Estudante ingressante pelo sistema de reserva de vagas, com acompanhamento contínuo da CLAI.',
    necessidadesEspecificas:
        'Ampliação de material didático e tempo adicional em avaliações.',
    afinidades: [
      { id: 1, afinidade: 'Desenvolvimento web e interfaces visuais' },
      { id: 2, afinidade: 'Projetos práticos em equipe' },
    ],
    dificuldades: 'Leitura de textos extensos sem adaptação tipográfica.',
    propostasAdaptacao:
        'Disponibilização prévia de slides e roteiros práticos com fonte ampliada.',
    dataCriacao: '2026-10-12',
  },
]

export function getPeis(matricula: string): Pei[] {
  return structuredClone(
      peis.filter((item) => item.alunoMatricula === matricula),
  )
}

export function cadastrarPei(input: NovoPei): Pei {
  const aluno = alunos.find((item) => item.matricula === input.alunoMatricula)
  if (!aluno) throw new ApiError('Aluno não encontrado.', 404)
  const novo: Pei = {
    id: Date.now(),
    alunoMatricula: input.alunoMatricula,
    periodoLetivo: input.periodoLetivo,
    historico: input.historico,
    necessidadesEspecificas: input.necessidades,
    afinidades: input.afinidades.map((item, idx) => ({
      id: idx + 1,
      afinidade: item.afinidade,
    })),
    dificuldades: input.dificuldades,
    propostasAdaptacao: input.propostas,
    dataCriacao: new Date().toLocaleDateString('en-CA'),
  }
  peis.unshift(novo)
  return structuredClone(novo)
}

export function atualizarPei(id: number, input: NovoPei): Pei {
  const item = peis.find((p) => p.id === id)
  if (!item) throw new ApiError('PEI não encontrado.', 404)
  item.periodoLetivo = input.periodoLetivo
  item.historico = input.historico
  item.necessidadesEspecificas = input.necessidades
  item.afinidades = input.afinidades.map((af, idx) => ({
    id: idx + 1,
    afinidade: af.afinidade,
  }))
  item.dificuldades = input.dificuldades
  item.propostasAdaptacao = input.propostas
  return structuredClone(item)
}

export function excluirPei(id: number): void {
  const index = peis.findIndex((p) => p.id === id)
  if (index === -1) throw new ApiError('PEI não encontrado.', 404)
  peis.splice(index, 1)
}

const peas: Pea[] = [
  {
    id: 1,
    alunoMatricula: 'DEMO001',
    disciplina: 'Algoritmos e Programação',
    periodoLetivo: '2026.2',
    docente: 'Prof. Marcos Vieira',
    objetivos: 'Desenvolver lógica de programação com exercícios guiados.',
    conteudos: 'Estruturas condicionais, laços de repetição e funções.',
    estrategiasEnsino:
        'Uso de fluxogramas visuais e monitoria individualizada.',
    avaliacaoAdaptada:
        'Provas práticas em laboratório com tempo estendido em 50%.',
    dataCriacao: '2026-10-14',
  },
]

export function getPeas(matricula: string, disciplina?: string): Pea[] {
  const termo = normalize(disciplina?.trim() || '')
  return structuredClone(
      peas.filter(
          (item) =>
              item.alunoMatricula === matricula &&
              (!termo || normalize(item.disciplina).includes(termo)),
      ),
  )
}

export function cadastrarPea(input: NovoPea): Pea {
  const aluno = alunos.find((item) => item.matricula === input.alunoMatricula)
  if (!aluno) throw new ApiError('Aluno não encontrado.', 404)
  const novo: Pea = {
    ...input,
    id: Date.now(),
    dataCriacao: new Date().toLocaleDateString('en-CA'),
  }
  peas.unshift(novo)
  return structuredClone(novo)
}

export function atualizarPea(id: number, input: NovoPea): Pea {
  const item = peas.find((p) => p.id === id)
  if (!item) throw new ApiError('PEA não encontrado.', 404)
  Object.assign(item, input)
  return structuredClone(item)
}

export function excluirPea(id: number): void {
  const index = peas.findIndex((p) => p.id === id)
  if (index === -1) throw new ApiError('PEA não encontrado.', 404)
  peas.splice(index, 1)
}

const planosAcao: PlanoAcao[] = [
  {
    idPlano: 1,
    idAluno: 1,
    alunoNome: 'Ana Oliveira (exemplo)',
    alunoMatricula: 'DEMO001',
    alunoCurso: 'Análise e Desenvolvimento de Sistemas',
    alunoEmail: 'ana@example.com',
    responsavelNome: 'Helena Oliveira',
    responsavelParentesco: 'Mãe',
    responsavelContato: '(83) 99999-1001',
    possuiComorbidades: false,
    comorbidades: null,
    usoMedicacaoContinua: false,
    medicacaoContinua: null,
    servicosApoio: 'Acompanhamento pedagógico e orientação de estudos',
    documentosComprobatorios: 'Relatório multiprofissional inicial',
    necessidadesEspecificas:
        'Materiais didáticos com estrutura visual clara e antecedência nas entregas.',
    percursoEducacional:
        'Boa adaptação às disciplinas técnicas e participação ativa em projetos.',
    principaisDemandas:
        'Organização de cronograma de avaliações e apoio em atividades extensas.',
    propostasIntervencao:
        'Encontros quinzenais com a equipe da CLAI e articulação com os docentes.',
    assinaturaCoordenador: 'Coordenação Local CLAI - Campus Cajazeiras',
    dataDocumento: '2026-10-14',
    autor: 'Profissional CLAI',
    criadoEm: '2026-10-14T10:00:00',
  },
]

export function getPlanosAcao(idAluno: number): PlanoAcao[] {
  const aluno = alunos.find((item) => item.idAluno === idAluno)
  if (!aluno) throw new ApiError('Aluno não encontrado.', 404)
  return structuredClone(planosAcao.filter((item) => item.idAluno === idAluno))
}

export function cadastrarPlanoAcao(input: NovoPlanoAcao): PlanoAcao {
  const aluno = alunos.find((item) => item.idAluno === input.idAluno)
  if (!aluno) throw new ApiError('Aluno não encontrado.', 404)
  const novo: PlanoAcao = {
    ...input,
    idPlano: Date.now(),
    alunoNome: aluno.nome,
    alunoMatricula: aluno.matricula,
    alunoCurso: aluno.curso,
    alunoEmail: aluno.email,
    autor: session.nome,
    criadoEm: new Date().toISOString(),
  }
  planosAcao.unshift(novo)
  return structuredClone(novo)
}

export function atualizarPlanoAcao(
    idPlano: number,
    input: NovoPlanoAcao,
): PlanoAcao {
  const item = planosAcao.find((p) => p.idPlano === idPlano)
  if (!item) throw new ApiError('Plano de ação não encontrado.', 404)
  const aluno = alunos.find((a) => a.idAluno === input.idAluno)
  if (!aluno) throw new ApiError('Aluno não encontrado.', 404)
  Object.assign(item, input, {
    alunoNome: aluno.nome,
    alunoMatricula: aluno.matricula,
    alunoCurso: aluno.curso,
    alunoEmail: aluno.email,
  })
  return structuredClone(item)
}

export function excluirPlanoAcao(idPlano: number): void {
  const index = planosAcao.findIndex((p) => p.idPlano === idPlano)
  if (index === -1) throw new ApiError('Plano de ação não encontrado.', 404)
  planosAcao.splice(index, 1)
}

export function anexarRelatorio(id: number, arquivos: File[]) {
  const item = relatorios.find((relatorio) => relatorio.id === id)
  if (!item) throw new ApiError('Relatório não encontrado.', 404)
  const docs = arquivos.map((file) => ({
    id: crypto.randomUUID(),
    nome: file.name,
    url: URL.createObjectURL(file),
  }))
  item.documentos = [...(item.documentos || []), ...docs]
  return docs
}

export function excluirAnexoRelatorio(
    relatorioId: number,
    documentoId: string,
): void {
  const item = relatorios.find((relatorio) => relatorio.id === relatorioId)
  if (!item) throw new ApiError('Relatório não encontrado.', 404)
  item.documentos = (item.documentos || []).filter((d) => d.id !== documentoId)
}