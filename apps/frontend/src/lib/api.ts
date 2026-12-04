import type {
  Aluno,
  Atendimento,
  AtualizarAtendimento,
  Curso,
  Disciplina,
  Documento,
  HistoricoParams,
  PaginaHistorico,
  PerfilAluno,
  DocumentoAluno,
  NovoAluno,
  NovoAtendimento,
  NovoPea,
  NovoPei,
  NovoPlanoAcao,
  NovoRelatorio,
  NovoUsuario,
  Pea,
  Pei,
  PlanoAcao,
  RelatorioAcompanhamento,
  Session,
} from '../types'

export const isDemo = import.meta.env.VITE_DEMO_MODE === 'true'
const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
let currentSession: Session | null = null

export function resourceUrl(path: string): string {
  return path.startsWith('/') && !path.startsWith('//')
      ? `${base}${path}`
      : path
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status = 0) {
    super(message)
    this.status = status
  }
}

function validateSession(session: unknown): Session {
  if (
      !session ||
      typeof session !== 'object' ||
      !Array.isArray((session as Session).permissoes) ||
      !(session as Session).permissoes.every(
          (permission) => typeof permission === 'string',
      ) ||
      typeof (session as Session).nome !== 'string' ||
      typeof (session as Session).email !== 'string'
  ) {
    throw new ApiError('Não foi possível verificar as permissões da sua conta.')
  }
  return session as Session
}

function mapAtendimento(
    raw: Record<string, unknown>,
    idAluno: number,
): Atendimento {
  const idAtendimento =
      typeof raw.idAtendimento === 'number'
          ? raw.idAtendimento
          : typeof raw.id === 'number'
              ? raw.id
              : 0
  const data = typeof raw.data === 'string' ? raw.data : ''
  const hora = typeof raw.hora === 'string' ? raw.hora : ''
  const observacoes = typeof raw.observacoes === 'string' ? raw.observacoes : ''
  const profissional =
      typeof raw.profissional === 'string' && raw.profissional.trim()
          ? raw.profissional
          : 'Profissional CLAI'

  let documentos: Documento[] = []
  if (Array.isArray(raw.documentos)) {
    documentos = raw.documentos.filter((doc): doc is Documento =>
        Boolean(
            doc &&
            typeof doc === 'object' &&
            typeof (doc as Documento).id === 'string' &&
            typeof (doc as Documento).nome === 'string',
        ),
    )
  } else if (typeof raw.documentoUrl === 'string' && raw.documentoUrl.trim()) {
    const fileName = raw.documentoUrl.split(/[/\\]/).pop() || 'documento'
    const displayName = fileName.replace(/^[0-9a-fA-F-]{36}_/, '')
    documentos = [
      {
        id: String(idAtendimento || fileName),
        nome: displayName,
        url: `${base}/atendimentos/documentos/${encodeURIComponent(fileName)}`,
      },
    ]
  }

  return {
    idAtendimento,
    idAluno: typeof raw.idAluno === 'number' ? raw.idAluno : idAluno,
    data,
    hora,
    observacoes,
    profissional,
    documentos,
  }
}

async function request<T>(
    path: string,
    options: RequestInit = {},
    responseType: 'json' | 'blob' = 'json',
    timeoutMs = 15000,
): Promise<T> {
  const headers = new Headers(options.headers)
  headers.set(
      'Accept',
      responseType === 'blob' ? 'application/pdf' : 'application/json',
  )
  if (options.body && !(options.body instanceof FormData))
    headers.set('Content-Type', 'application/json')
  if (options.method && options.method !== 'GET' && currentSession?.csrfToken) {
    headers.set(
        currentSession.csrfHeaderName || 'X-CSRF-TOKEN',
        currentSession.csrfToken,
    )
  }
  let response: Response
  try {
    response = await fetch(`${base}${path}`, {
      ...options,
      credentials: 'include',
      headers,
      signal: options.signal
          ? AbortSignal.any([options.signal, AbortSignal.timeout(timeoutMs)])
          : AbortSignal.timeout(timeoutMs),
      redirect: 'error',
    })
  } catch (reason) {
    if (options.signal?.aborted) throw reason
    throw new ApiError(
        'Não foi possível conectar ao servidor. Verifique a conexão e tente novamente.',
    )
  }
  const contentType = response.headers.get('content-type') || ''
  const isJson =
      contentType.includes('application/json') ||
      contentType.includes('application/problem+json')
  if (!response.ok) {
    let detail = ''
    if (isJson) {
      const parsed = await response.json().catch(() => ({}))
      const body = parsed && typeof parsed === 'object' ? parsed : {}
      detail =
          typeof body.Erro === 'string'
              ? body.Erro
              : typeof body.message === 'string'
                  ? body.message
                  : typeof body.detail === 'string'
                      ? body.detail
                      : ''
    }
    const messages: Record<number, string> = {
      400: detail || 'Confira os dados informados e tente novamente.',
      401:
          path === '/auth/login'
              ? 'E-mail ou senha inválidos.'
              : 'Sua sessão não está ativa. Entre para continuar.',
      403: 'Você não tem permissão para realizar esta ação.',
      404: detail || 'Este recurso ainda não está disponível no servidor.',
      409:
          path === '/alunos'
              ? 'Já existe um aluno com esta matrícula ou e-mail.'
              : path === '/academico/cursos'
                  ? 'Já existe um curso com este nome.'
                  : path === '/academico/disciplinas'
                      ? 'Já existe uma disciplina com este nome.'
                      : detail || 'Já existe um registro com estes dados.',
      413: 'Os documentos excedem o tamanho permitido.',
    }
    if (
        response.status === 401 &&
        path !== '/auth/login' &&
        path !== '/auth/cadastro' &&
        path !== '/auth/sessao'
    ) {
      currentSession = null
      window.dispatchEvent(new Event('clai:unauthorized'))
    }
    throw new ApiError(
        messages[response.status] ||
        detail ||
        'Não foi possível concluir a operação. Tente novamente.',
        response.status,
    )
  }
  if (response.status === 204) return undefined as T
  if (responseType === 'blob') {
    if (!contentType.includes('application/pdf'))
      throw new ApiError('O servidor não retornou um PDF válido.')
    return (await response.blob()) as T
  }
  if (!isJson) {
    throw new ApiError(
        'O servidor retornou uma resposta inesperada. Tente entrar novamente.',
    )
  }
  return response.json()
}

const demo = isDemo ? import('./demo') : null
export const api = {
  async session(): Promise<Session> {
    const raw = demo
        ? (await demo).session
        : await request<Session>('/auth/sessao')
    const session = validateSession(raw)
    currentSession = session
    return session
  },
  async login(email: string, senha: string): Promise<Session> {
    if (demo) return (await demo).session
    await request<unknown>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, senha }),
    })
    return this.session()
  },
  async cadastrarUsuario(input: NovoUsuario): Promise<Session> {
    if (demo) return (await demo).cadastrarUsuario(input)
    const created = await request<Session>('/auth/cadastro', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    const session = validateSession(created)
    currentSession = session
    return session
  },
  async logout(): Promise<void> {
    if (!demo) await request<void>('/auth/logout', { method: 'POST' })
    currentSession = null
  },

  // --- ALUNOS ---
  async alunos(signal?: AbortSignal): Promise<Aluno[]> {
    const result = demo
        ? (await demo).getAlunos()
        : await request<Aluno[]>('/alunos', { signal })
    if (!Array.isArray(result))
      throw new ApiError('Não foi possível carregar a lista de alunos.')
    return result
  },
  async cadastrarAluno(input: NovoAluno): Promise<Aluno> {
    return demo
        ? (await demo).cadastrarAluno(input)
        : request<Aluno>('/alunos', {
          method: 'POST',
          body: JSON.stringify(input),
        })
  },
  async atualizarAluno(id: number, input: NovoAluno): Promise<Aluno> {
    return demo
        ? (await demo).atualizarAluno(id, input)
        : request<Aluno>(`/alunos/${id}`, {
          method: 'PUT',
          body: JSON.stringify(input),
        })
  },
  async desativarAluno(id: number): Promise<void> {
    if (demo) return (await demo).desativarAluno(id)
    await request<unknown>(`/alunos/${id}`, { method: 'DELETE' })
  },
  async reativarAluno(id: number): Promise<void> {
    if (demo) return (await demo).reativarAluno(id)
    await request<unknown>(`/alunos/${id}/reativar`, {
      method: 'PATCH',
    })
  },

  // --- CURSOS E DISCIPLINAS ---
  async cursos(signal?: AbortSignal): Promise<Curso[]> {
    const result = demo
        ? (await demo).getCursos()
        : await request<Curso[]>('/academico/cursos', { signal })
    if (!Array.isArray(result))
      throw new ApiError('Não foi possível carregar os cursos.')
    return result
  },
  async cadastrarCurso(nome: string): Promise<Curso> {
    return demo
        ? (await demo).cadastrarCurso(nome)
        : request<Curso>('/academico/cursos', {
          method: 'POST',
          body: JSON.stringify({ nome }),
        })
  },
  async atualizarCurso(id: number, nome: string): Promise<Curso> {
    return demo
        ? (await demo).atualizarCurso(id, nome)
        : request<Curso>(`/academico/cursos/${id}`, {
          method: 'PUT',
          body: JSON.stringify({ nome }),
        })
  },
  async excluirCurso(id: number): Promise<void> {
    if (demo) return (await demo).excluirCurso(id)
    await request<void>(`/academico/cursos/${id}`, { method: 'DELETE' })
  },
  async disciplinas(signal?: AbortSignal): Promise<Disciplina[]> {
    const result = demo
        ? (await demo).getDisciplinas()
        : await request<Disciplina[]>('/academico/disciplinas', { signal })
    if (!Array.isArray(result))
      throw new ApiError('Não foi possível carregar as disciplinas.')
    return result
  },
  async cadastrarDisciplina(nome: string): Promise<Disciplina> {
    return demo
        ? (await demo).cadastrarDisciplina(nome)
        : request<Disciplina>('/academico/disciplinas', {
          method: 'POST',
          body: JSON.stringify({ nome }),
        })
  },
  async atualizarDisciplina(id: number, nome: string): Promise<Disciplina> {
    return demo
        ? (await demo).atualizarDisciplina(id, nome)
        : request<Disciplina>(`/academico/disciplinas/${id}`, {
          method: 'PUT',
          body: JSON.stringify({ nome }),
        })
  },
  async excluirDisciplina(id: number): Promise<void> {
    if (demo) return (await demo).excluirDisciplina(id)
    await request<void>(`/academico/disciplinas/${id}`, { method: 'DELETE' })
  },

  // --- ATENDIMENTOS ---
  async atendimentos(
      idAluno: number,
      matricula?: string,
      params: HistoricoParams = {},
      signal?: AbortSignal,
  ): Promise<Atendimento[]> {
    if (demo) return (await demo).getAtendimentos(idAluno, params)
    const chave = matricula ? encodeURIComponent(matricula) : String(idAluno)
    const query = new URLSearchParams()
    if (params.q?.trim()) query.set('q', params.q.trim())
    if (params.inicio) query.set('inicio', params.inicio)
    if (params.fim) query.set('fim', params.fim)
    if (params.ordem) query.set('ordem', params.ordem)
    const search = query.toString()
    const result = await request<Record<string, unknown>[]>(
        `/atendimentos/${chave}${search ? `?${search}` : ''}`,
        { signal },
    )
    if (!Array.isArray(result))
      throw new ApiError('Não foi possível carregar o histórico.')
    return result.map((item) => mapAtendimento(item, idAluno))
  },
  async historicoPaginado(
      idAluno: number,
      matricula: string,
      params: HistoricoParams,
      page: number,
      signal?: AbortSignal,
  ): Promise<PaginaHistorico> {
    const size = 20
    if (demo) {
      const items = (await demo).getAtendimentos(idAluno, params)
      return {
        content: items.slice(page * size, (page + 1) * size),
        number: page,
        size,
        totalElements: items.length,
        last: (page + 1) * size >= items.length,
      }
    }
    const query = new URLSearchParams({
      page: String(page),
      size: String(size),
    })
    if (params.q?.trim()) query.set('q', params.q.trim())
    if (params.inicio) query.set('inicio', params.inicio)
    if (params.fim) query.set('fim', params.fim)
    if (params.ordem) query.set('ordem', params.ordem)
    const raw = await request<
        Record<string, unknown> | Record<string, unknown>[]
    >(`/atendimentos/${encodeURIComponent(matricula)}?${query}`, { signal })
    if (Array.isArray(raw))
      return {
        content: raw.map((item) => mapAtendimento(item, idAluno)),
        number: page,
        size,
        totalElements: raw.length,
        last: true,
      }
    if (
        !Array.isArray(raw.content) ||
        typeof raw.totalElements !== 'number' ||
        typeof raw.last !== 'boolean'
    )
      throw new ApiError('Não foi possível carregar o histórico.')
    return {
      content: raw.content.map((item) => mapAtendimento(item, idAluno)),
      number: Number(raw.number),
      size: Number(raw.size),
      totalElements: raw.totalElements,
      last: raw.last,
    }
  },
  async cadastrarAtendimento(input: NovoAtendimento): Promise<Atendimento> {
    if (demo) return (await demo).cadastrarAtendimento(input)
    const { documentos, matricula, data, hora, observacoes, idAluno } = input
    const body = new FormData()
    body.append('matricula', matricula)
    body.append('data', data)
    body.append('hora', hora)
    body.append('observacoes', observacoes)
    if (documentos[0]) {
      body.append('documento', documentos[0])
    }
    const result = await request<Record<string, unknown>>('/atendimentos', {
      method: 'POST',
      body,
    })
    return mapAtendimento(result || {}, idAluno)
  },
  async atualizarAtendimento(
      id: number,
      input: AtualizarAtendimento,
  ): Promise<Atendimento> {
    if (demo) return (await demo).atualizarAtendimento(id, input)
    const body = new FormData()
    body.append('data', input.data)
    body.append('hora', input.hora)
    body.append('observacoes', input.observacoes)
    if (input.removerDocumento) {
      body.append('removerDocumento', 'true')
    } else if (input.documento) {
      body.append('documento', input.documento)
    }
    const result = await request<Record<string, unknown>>(
        `/atendimentos/${id}`,
        {
          method: 'PUT',
          body,
        },
    )
    return mapAtendimento(result || {}, input.idAluno)
  },
  async excluirAtendimento(id: number): Promise<void> {
    if (demo) return (await demo).excluirAtendimento(id)
    await request<void>(`/atendimentos/${id}`, { method: 'DELETE' })
  },

  // --- PERFIL & PDF ---
  async perfilAluno(id: number, signal?: AbortSignal): Promise<PerfilAluno> {
    if (!demo) {
      const perfil = await request<PerfilAluno>(`/documentos/aluno/${id}`, {
        signal,
      })
      return {
        ...perfil,
        documentos: perfil.documentos.map((doc) => ({
          ...doc,
          url: resourceUrl(doc.url),
        })),
      }
    }
    const data = await demo
    const aluno = data.getAlunos().find((item) => item.idAluno === id)
    if (!aluno) throw new ApiError('Aluno não encontrado.', 404)
    const documentos: DocumentoAluno[] = []
    const append = (
        tipo: DocumentoAluno['tipo'],
        docId: number,
        nome: string,
        date: string,
    ) =>
        documentos.push({
          id: `${tipo}-${docId}`,
          tipo,
          nome,
          data: date,
          url: '',
        })
    data
        .getRelatorios()
        .filter((item) => item.alunoId === id)
        .forEach((item) => {
          append(
              'relatorio',
              item.id,
              `Relatório · ${item.componenteCurricular}`,
              item.dataRelatorio,
          )
          item.documentos?.forEach((doc) =>
              documentos.push({
                id: `anexo-${doc.id}`,
                tipo: 'anexo',
                nome: doc.nome,
                data: item.dataRelatorio,
                url: doc.url || '',
              }),
          )
        })
    data
        .getPeis(aluno.matricula)
        .forEach((item) =>
            append('pei', item.id, `PEI · ${item.periodoLetivo}`, item.dataCriacao),
        )
    data
        .getPeas(aluno.matricula)
        .forEach((item) =>
            append('pea', item.id, `PEA · ${item.disciplina}`, item.dataCriacao),
        )
    data
        .getPlanosAcao(id)
        .forEach((item) =>
            append('plano', item.idPlano, 'Plano de ação', item.dataDocumento),
        )
    const atendimentos = data.getAtendimentos(id)
    atendimentos.forEach((item) =>
        item.documentos.forEach((doc) =>
            documentos.push({
              id: `atendimento-${doc.id}`,
              tipo: 'anexo',
              nome: doc.nome,
              data: item.data,
              url: doc.url || '',
            }),
        ),
    )
    documentos.sort((a, b) => b.data.localeCompare(a.data))
    return {
      aluno,
      totalAtendimentos: atendimentos.length,
      totalDocumentos: documentos.length,
      documentos,
    }
  },
  async exportarPdf(tipo: string, id: number, signal?: AbortSignal): Promise<Blob> {
    return request<Blob>(
        `/documentos/${encodeURIComponent(tipo)}/${id}/pdf`,
        { signal },
        'blob',
        95000,
    )
  },

  // --- RELATÓRIOS ---
  async anexarRelatorio(id: number, arquivos: File[]): Promise<Documento[]> {
    if (demo) return (await demo).anexarRelatorio(id, arquivos)
    const form = new FormData()
    arquivos.forEach((file) => form.append('documentos', file))
    const docs = await request<{ id: number; nome: string; url: string }[]>(
        `/relatorios/${id}/documentos`,
        { method: 'POST', body: form },
    )
    return docs.map((doc) => ({
      id: String(doc.id),
      nome: doc.nome,
      url: resourceUrl(doc.url),
    }))
  },
  async excluirAnexoRelatorio(
      relatorioId: number,
      documentoId: string | number,
  ): Promise<void> {
    if (demo)
      return (await demo).excluirAnexoRelatorio(
          relatorioId,
          String(documentoId),
      )
    await request<void>(
        `/relatorios/${relatorioId}/documentos/${documentoId}`,
        { method: 'DELETE' },
    )
  },
  async relatorios(): Promise<RelatorioAcompanhamento[]> {
    const result = demo
        ? (await demo).getRelatorios()
        : await request<RelatorioAcompanhamento[]>('/relatorios')
    if (!Array.isArray(result))
      throw new ApiError('Não foi possível carregar os relatórios.')
    return result.map((item) => ({
      ...item,
      documentos: item.documentos?.map((doc) => ({
        ...doc,
        id: String(doc.id),
        url: doc.url ? resourceUrl(doc.url) : undefined,
      })),
    }))
  },
  async cadastrarRelatorio(
      input: NovoRelatorio,
  ): Promise<RelatorioAcompanhamento> {
    return demo
        ? (await demo).cadastrarRelatorio(input)
        : request<RelatorioAcompanhamento>('/relatorios', {
          method: 'POST',
          body: JSON.stringify(input),
        })
  },
  async atualizarRelatorio(
      id: number,
      input: NovoRelatorio,
  ): Promise<RelatorioAcompanhamento> {
    const item = demo
        ? await (await demo).atualizarRelatorio(id, input)
        : await request<RelatorioAcompanhamento>(`/relatorios/${id}`, {
          method: 'PUT',
          body: JSON.stringify(input),
        })
    return {
      ...item,
      documentos: item.documentos?.map((doc) => ({
        ...doc,
        id: String(doc.id),
        url: doc.url ? resourceUrl(doc.url) : undefined,
      })),
    }
  },
  async excluirRelatorio(id: number): Promise<void> {
    if (demo) return (await demo).excluirRelatorio(id)
    await request<void>(`/relatorios/${id}`, { method: 'DELETE' })
  },

  // --- PEI ---
  async peis(matricula: string): Promise<Pei[]> {
    if (demo) return (await demo).getPeis(matricula)
    const result = await request<Pei[]>(
        `/aluno/${encodeURIComponent(matricula)}/pei`,
    )
    if (!Array.isArray(result))
      throw new ApiError('Não foi possível carregar os registros de PEI.')
    return result.map((item) => ({
      ...item,
      alunoMatricula: item.alunoMatricula || matricula,
    }))
  },
  async cadastrarPei(input: NovoPei): Promise<void> {
    if (demo) {
      ;(await demo).cadastrarPei(input)
      return
    }
    await request<unknown>(
        `/aluno/${encodeURIComponent(input.alunoMatricula)}/pei`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
    )
  },
  async atualizarPei(id: number, input: NovoPei): Promise<Pei> {
    if (demo) return (await demo).atualizarPei(id, input)
    return request<Pei>(
        `/aluno/${encodeURIComponent(input.alunoMatricula)}/pei/${id}`,
        {
          method: 'PUT',
          body: JSON.stringify(input),
        },
    )
  },
  async excluirPei(matricula: string, id: number): Promise<void> {
    if (demo) return (await demo).excluirPei(id)
    await request<void>(`/aluno/${encodeURIComponent(matricula)}/pei/${id}`, {
      method: 'DELETE',
    })
  },

  // --- PEA ---
  async peas(matricula: string, disciplina?: string): Promise<Pea[]> {
    if (demo) return (await demo).getPeas(matricula, disciplina)
    const query = new URLSearchParams()
    if (disciplina?.trim()) query.set('disciplina', disciplina.trim())
    const search = query.toString()
    const result = await request<Pea[]>(
        `/aluno/${encodeURIComponent(matricula)}/pea${search ? `?${search}` : ''}`,
    )
    if (!Array.isArray(result))
      throw new ApiError('Não foi possível carregar os registros de PEA.')
    return result.map((item) => ({
      ...item,
      alunoMatricula: item.alunoMatricula || matricula,
    }))
  },
  async cadastrarPea(input: NovoPea): Promise<Pea> {
    if (demo) return (await demo).cadastrarPea(input)
    return request<Pea>(
        `/aluno/${encodeURIComponent(input.alunoMatricula)}/pea`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
    )
  },
  async atualizarPea(id: number, input: NovoPea): Promise<Pea> {
    if (demo) return (await demo).atualizarPea(id, input)
    return request<Pea>(
        `/aluno/${encodeURIComponent(input.alunoMatricula)}/pea/${id}`,
        {
          method: 'PUT',
          body: JSON.stringify(input),
        },
    )
  },
  async excluirPea(matricula: string, id: number): Promise<void> {
    if (demo) return (await demo).excluirPea(id)
    await request<void>(`/aluno/${encodeURIComponent(matricula)}/pea/${id}`, {
      method: 'DELETE',
    })
  },

  // --- PLANOS DE AÇÃO ---
  async planosAcao(
      idAluno: number,
      signal?: AbortSignal,
  ): Promise<PlanoAcao[]> {
    if (demo) return (await demo).getPlanosAcao(idAluno)
    const result = await request<PlanoAcao[]>(
        `/planos-acao/aluno/${encodeURIComponent(String(idAluno))}`,
        { signal },
    )
    if (!Array.isArray(result))
      throw new ApiError('Não foi possível carregar os planos de ação.')
    return result
  },
  async cadastrarPlanoAcao(input: NovoPlanoAcao): Promise<PlanoAcao> {
    if (demo) return (await demo).cadastrarPlanoAcao(input)
    return request<PlanoAcao>('/planos-acao', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },
  async atualizarPlanoAcao(
      idPlano: number,
      input: NovoPlanoAcao,
  ): Promise<PlanoAcao> {
    if (demo) return (await demo).atualizarPlanoAcao(idPlano, input)
    return request<PlanoAcao>(`/planos-acao/${idPlano}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    })
  },
  async excluirPlanoAcao(idPlano: number): Promise<void> {
    if (demo) return (await demo).excluirPlanoAcao(idPlano)
    await request<void>(`/planos-acao/${idPlano}`, { method: 'DELETE' })
  },
}
