import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const pdfFixture = readFileSync(
  new URL('./fixtures/documento.pdf', import.meta.url),
)

const aluno = {
  idAluno: 1,
  matricula: 'API001',
  nome: 'Aluno da API',
  email: null,
  curso: 'Curso teste',
  ativo: true,
  dataCadastro: '2026-10-15',
}
const historicoAsc = [
  {
    id: 11,
    data: '2026-10-14',
    hora: '08:15:00',
    observacoes: 'Acolhimento inicial',
    profissional: 'Marina Costa',
    documentoUrl: null,
  },
  {
    id: 12,
    data: '2026-10-15',
    hora: '09:00:00',
    observacoes: 'Apoio para adaptação acadêmica',
    profissional: 'José Silva',
    documentoUrl: 'uploads/123e4567-e89b-12d3-a456-426614174000_plano.pdf',
  },
  {
    id: 13,
    data: '2026-10-15',
    hora: '14:30:00',
    observacoes: 'Revisão do plano de apoio',
    profissional: 'Renata Lima',
    documentoUrl: null,
  },
]
const historicoDesc = [...historicoAsc].reverse()

async function freezeClock(page: Page) {
  await page.clock.install({ time: new Date('2026-10-19T12:00:00Z') })
  await page.clock.pauseAt(new Date('2026-10-19T12:01:00Z'))
}

async function session(
  page: Page,
  permissoes = [
    'alunos:consultar',
    'alunos:cadastrar',
    'atendimentos:consultar',
    'atendimentos:cadastrar',
    'planos:consultar',
    'planos:cadastrar',
  ],
) {
  await page.route('**/api/academico/cursos', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: [
            { idCurso: 1, nome: 'Análise e Desenvolvimento de Sistemas' },
            { idCurso: 2, nome: 'Engenharia Civil' },
          ],
        })
      : route.fallback(),
  )
  await page.route('**/api/academico/disciplinas', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: [] })
      : route.fallback(),
  )
  await page.context().route('**/api/auth/sessao', (route) =>
    route.fulfill({
      json: {
        nome: 'Pessoa teste',
        email: 'teste@example.com',
        permissoes,
        csrfToken: 'csrf-teste',
        csrfHeaderName: 'X-CSRF-TOKEN',
      },
    }),
  )
  await page.route('**/api/alunos', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: [aluno] })
      : route.fallback(),
  )
  await page.route('**/api/documentos/aluno/*', (route) =>
    route.fulfill({
      json: {
        aluno,
        totalAtendimentos: 0,
        totalDocumentos: 0,
        documentos: [],
      },
    }),
  )
}

test('envia o contrato real de alunos, normaliza espaços e informa erro sem apagar os campos', async ({
  page,
}) => {
  await session(page)
  let payload: unknown
  let csrf: string | undefined
  await page.route('**/api/alunos', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    payload = route.request().postDataJSON()
    csrf = route.request().headers()['x-csrf-token']
    return route.fulfill({ status: 409, json: { Erro: 'Aluno já cadastrado' } })
  })
  await page.goto('/alunos/novo')
  await page.getByLabel('Nome completo *').fill('  Pessoa teste  ')
  await page.getByLabel('Matrícula *').fill(' API001 ')
  await page.getByLabel('Curso *').selectOption('Engenharia Civil')
  await page.getByRole('button', { name: 'Cadastrar aluno' }).click()
  await expect(page.getByRole('alert')).toContainText('Já existe um aluno')
  expect(payload).toEqual({
    nome: 'Pessoa teste',
    matricula: 'API001',
    email: null,
    curso: 'Engenharia Civil',
  })
  expect(csrf).toBe('csrf-teste')
  await expect(page.getByLabel('Nome completo *')).toHaveValue(
    '  Pessoa teste  ',
  )
  await expect(page.getByLabel('Curso *')).toHaveValue('Engenharia Civil')
})

test('esconde ações sem permissão e bloqueia a navegação direta sem consultar atendimentos', async ({
  page,
}) => {
  await session(page, ['alunos:consultar'])
  let requested = false
  await page.route('**/api/atendimentos/API001*', (route) => {
    requested = true
    return route.fulfill({ json: [] })
  })
  await page.goto('/alunos')
  await expect(page.locator('tbody')).toContainText('Aluno da API')
  await expect(page.getByRole('link', { name: 'Cadastrar aluno' })).toHaveCount(
    0,
  )
  await expect(
    page.getByRole('link', { name: 'Histórico', exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('link', { name: /Ver histórico de/ }),
  ).toHaveCount(0)
  await page.goto('/historico?aluno=1')
  await expect(
    page.getByRole('heading', { name: 'Acesso restrito' }),
  ).toBeVisible()
  expect(requested).toBeFalsy()
  await page.goto('/alunos/novo')
  await expect(
    page.getByRole('heading', { name: 'Acesso restrito' }),
  ).toBeVisible()
  await page.goto('/planos-acao?aluno=1')
  await expect(
    page.getByRole('heading', { name: 'Acesso restrito' }),
  ).toBeVisible()
})

test('trata 403 sem expor registros e permite tentar novamente', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/atendimentos/API001*', (route) =>
    route.fulfill({ status: 403, json: {} }),
  )
  await page.goto('/historico?aluno=1')
  await expect(page.getByRole('alert')).toContainText('Você não tem permissão')
  await expect(page.locator('.timeline')).toHaveCount(0)
  await page.route('**/api/atendimentos/API001*', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(
    page.getByText('Ainda não há atendimentos para este aluno'),
  ).toBeVisible()
})

test('expiração de sessão remove dados da interface e exige nova autenticação', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/atendimentos/API001*', (route) =>
    route.fulfill({ status: 401, json: {} }),
  )
  await page.goto('/historico?aluno=1')
  await expect(
    page.getByRole('heading', { name: 'Bem-vindo à CLAI' }),
  ).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Sua sessão expirou')
  await expect(page.getByText('Aluno da API')).toHaveCount(0)
})

test('API indisponível não ativa demonstração e não libera dados', async ({
  page,
}) => {
  await page.route('**/api/auth/sessao', (route) => route.abort('failed'))
  await page.goto('/alunos')
  await expect(page.getByRole('alert')).toContainText(
    'Não foi possível conectar',
  )
  await expect(page.getByText('Ana Oliveira (exemplo)')).toHaveCount(0)
  await expect(page.getByRole('navigation')).toHaveCount(0)
})

test('envia atendimento multipart com matrícula, data, hora, observações e documento e mapeia resposta do backend', async ({
  page,
}) => {
  await session(page)
  let body = ''
  let contentType = ''
  await page.route('**/api/atendimentos', (route) => {
    body = route.request().postData() || ''
    contentType = route.request().headers()['content-type']
    return route.fulfill({
      status: 201,
      json: {
        id: 1,
        data: '2026-10-15',
        hora: '09:30',
        observacoes: 'Registro de teste',
        documentoUrl: 'uploads/123e4567-e89b-12d3-a456-426614174000_teste.pdf',
        profissional: 'Pessoa teste',
      },
    })
  })
  await page.route('**/api/atendimentos/API001*', (route) =>
    route.fulfill({
      json: [
        {
          id: 1,
          data: '2026-10-15',
          hora: '09:30',
          observacoes: 'Registro de teste',
          documentoUrl:
            'uploads/123e4567-e89b-12d3-a456-426614174000_teste.pdf',
          profissional: 'Pessoa teste',
        },
      ],
    }),
  )
  await page.goto('/atendimentos/novo?aluno=1')
  await page.getByLabel('Data *').fill('2026-10-15')
  await page.getByLabel('Hora *').fill('09:30')
  await page.getByLabel('Observações *').fill('Registro de teste')
  await page.getByLabel('Documentos', { exact: true }).setInputFiles({
    name: 'teste.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  })
  await page.getByRole('button', { name: 'Registrar atendimento' }).click()
  await expect(page).toHaveURL(/historico\?aluno=1/)
  expect(contentType).toContain('multipart/form-data; boundary=')
  expect(body).toContain('name="matricula"')
  expect(body).toContain('API001')
  expect(body).toContain('name="data"')
  expect(body).toContain('2026-10-15')
  expect(body).toContain('name="hora"')
  expect(body).toContain('09:30')
  expect(body).toContain('Registro de teste')
  expect(body).toContain('name="documento"; filename="teste.pdf"')
  await expect(page.getByRole('link', { name: 'teste.pdf' })).toHaveAttribute(
    'href',
    'http://127.0.0.1:5174/api/atendimentos/documentos/123e4567-e89b-12d3-a456-426614174000_teste.pdf',
  )
})

test('login trata credenciais inválidas e consulta as permissões após autenticar', async ({
  page,
}) => {
  let authenticated = false
  await page.route('**/api/auth/sessao', (route) =>
    authenticated
      ? route.fulfill({
          json: {
            nome: 'Conta autenticada',
            email: 'conta@example.com',
            permissoes: ['alunos:consultar'],
          },
        })
      : route.fulfill({ status: 401, json: {} }),
  )
  await page.route('**/api/auth/login', (route) => {
    const credentials = route.request().postDataJSON()
    authenticated =
      credentials.email === 'conta@example.com' &&
      credentials.senha === 'correta'
    return authenticated
      ? route.fulfill({ status: 204 })
      : route.fulfill({ status: 401, json: {} })
  })
  await page.route('**/api/alunos', (route) => route.fulfill({ json: [aluno] }))
  await page.goto('/alunos')
  await expect(
    page.getByRole('heading', { name: 'Bem-vindo à CLAI' }),
  ).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByLabel('E-mail', { exact: true }).fill('conta@example.com')
  await page.getByLabel('Senha', { exact: true }).fill('incorreta')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveCount(1)
  await expect(page.getByRole('alert')).toContainText(
    'E-mail ou senha inválidos.',
  )
  await page.getByLabel('Senha', { exact: true }).fill('correta')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.locator('tbody')).toContainText('Aluno da API')
  await expect(page.getByRole('link', { name: 'Cadastrar aluno' })).toHaveCount(
    0,
  )
})

test('cadastra novo usuário, valida confirmação de senha e autentica sessão', async ({
  page,
}) => {
  await page.route('**/api/auth/sessao', (route) =>
    route.fulfill({ status: 401, json: {} }),
  )
  let payload: unknown
  await page.route('**/api/auth/cadastro', (route) => {
    payload = route.request().postDataJSON()
    return route.fulfill({
      status: 201,
      json: {
        nome: 'Novo Profissional',
        email: 'novo@example.com',
        perfil: 'PROFISSIONAL_CLAI',
        permissoes: [
          'alunos:consultar',
          'alunos:cadastrar',
          'atendimentos:consultar',
          'atendimentos:cadastrar',
        ],
      },
    })
  })
  await page.route('**/api/alunos', (route) => route.fulfill({ json: [aluno] }))
  await page.goto('/alunos')
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(
    page.getByRole('heading', { name: 'Criar conta na CLAI' }),
  ).toBeVisible()
  await page.getByLabel('Nome completo').fill('Novo Profissional')
  await page.getByLabel('E-mail', { exact: true }).fill('novo@example.com')
  await page.getByLabel('Senha', { exact: true }).fill('senha123')
  await page.getByLabel('Confirmar senha').fill('outra123')
  await page.getByRole('button', { name: 'Cadastrar conta' }).click()
  await expect(page.getByRole('alert')).toContainText(
    'A confirmação de senha não confere.',
  )
  await page.getByLabel('Confirmar senha').fill('senha123')
  await page.getByRole('button', { name: 'Cadastrar conta' }).click()
  await expect(page.locator('tbody')).toContainText('Aluno da API')
  expect(payload).toEqual({
    nome: 'Novo Profissional',
    email: 'novo@example.com',
    senha: 'senha123',
    perfil: 'PROFISSIONAL_CLAI',
  })
})

test('falha no logout mantém a conta e a tentativa bem-sucedida volta ao login', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/auth/logout', (route) =>
    route.fulfill({ status: 500, json: {} }),
  )
  await page.goto('/alunos')
  await page.getByRole('button', { name: 'Sair da conta' }).click()
  await expect(page.getByRole('alert')).toContainText(
    'Não foi possível concluir',
  )
  await expect(page.locator('tbody')).toContainText('Aluno da API')
  await page.route('**/api/auth/logout', (route) =>
    route.fulfill({ status: 204 }),
  )
  await page.getByRole('button', { name: 'Sair da conta' }).click()
  await expect(
    page.getByRole('heading', { name: 'Bem-vindo à CLAI' }),
  ).toBeVisible()
  await expect(page.getByText('Aluno da API')).toHaveCount(0)
})

test('não cria links de anexo para scripts ou origens externas', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/atendimentos/API001*', (route) =>
    route.fulfill({
      json: [
        {
          idAtendimento: 1,
          idAluno: 1,
          data: '2026-10-15',
          hora: '09:30',
          observacoes: 'Teste de documentos',
          profissional: 'Pessoa teste',
          documentos: [
            { id: '1', nome: 'script.pdf', url: 'javascript:alert(1)' },
            {
              id: '2',
              nome: 'externo.pdf',
              url: 'https://externo.example.com/documento',
            },
            {
              id: '3',
              nome: 'seguro.pdf',
              url: '/api/atendimentos/documentos/3',
            },
          ],
        },
      ],
    }),
  )
  await page.goto('/historico?aluno=1')
  await expect(page.getByText('script.pdf')).toBeVisible()
  await expect(page.getByRole('link', { name: 'script.pdf' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'externo.pdf' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'seguro.pdf' })).toHaveAttribute(
    'href',
    'http://127.0.0.1:5174/api/atendimentos/documentos/3',
  )
})

test('pagina a lista e volta à primeira página após aplicar filtro', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/alunos', (route) =>
    route.fulfill({
      json: Array.from({ length: 11 }, (_, index) => ({
        ...aluno,
        idAluno: index + 1,
        nome: `Estudante ${index + 1}`,
        matricula: `M${index + 1}`,
      })),
    }),
  )
  await page.goto('/alunos')
  await expect(page.locator('tbody tr')).toHaveCount(8)
  await page.getByRole('button', { name: 'Próxima página' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(3)
  await page
    .getByRole('combobox', { name: 'Buscar alunos' })
    .fill('Estudante 11')
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(
    page.getByRole('button', { name: 'Página anterior' }),
  ).toBeDisabled()
})

test('consulta pela matrícula e apresenta a ordem do servidor com data, hora e profissional', async ({
  page,
}, testInfo) => {
  await session(page)
  const consultas: URL[] = []
  await page.route('**/api/atendimentos/API001*', (route) => {
    const url = new URL(route.request().url())
    consultas.push(url)
    return route.fulfill({
      json:
        url.searchParams.get('ordem') === 'asc' ? historicoAsc : historicoDesc,
    })
  })
  await page.goto('/historico?aluno=1')
  const itens = page.locator('.timeline > li')
  await expect(itens.locator('.observations')).toHaveText([
    'Revisão do plano de apoio',
    'Apoio para adaptação acadêmica',
    'Acolhimento inicial',
  ])
  expect(consultas.at(-1)?.pathname).toBe('/api/atendimentos/API001')
  expect(Object.fromEntries(consultas.at(-1)!.searchParams)).toEqual({
    page: '0',
    size: '20',
    ordem: 'desc',
  })
  await expect(itens.locator('h3')).toHaveText([
    '15/10/2026',
    '15/10/2026',
    '14/10/2026',
  ])
  await expect(itens.locator('.timeline-header .row-actions > span')).toHaveText([
    '14:30',
    '09:00',
    '08:15',
  ])
  await expect(itens.locator('.professional')).toHaveText([
    'Registrado por Renata Lima',
    'Registrado por José Silva',
    'Registrado por Marina Costa',
  ])
  await expect(page.getByRole('link', { name: 'plano.pdf' })).toHaveAttribute(
    'href',
    'http://127.0.0.1:5174/api/atendimentos/documentos/123e4567-e89b-12d3-a456-426614174000_plano.pdf',
  )
  const consultaAsc = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === '/api/atendimentos/API001' &&
      new URL(request.url()).searchParams.get('ordem') === 'asc',
  )
  await page.getByLabel('Ordenação').selectOption('asc')
  await consultaAsc
  await expect(itens.locator('.observations')).toHaveText([
    'Acolhimento inicial',
    'Apoio para adaptação acadêmica',
    'Revisão do plano de apoio',
  ])
  await expect(itens.locator('.timeline-header .row-actions > span')).toHaveText([
    '08:15',
    '09:00',
    '14:30',
  ])
  await page.screenshot({
    path: testInfo.outputPath('historico-desktop.png'),
    fullPage: true,
    animations: 'disabled',
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByLabel('Buscar no histórico')).toBeVisible()
  await expect(page.getByLabel('Ordenação')).toBeVisible()
  await page.screenshot({
    path: testInfo.outputPath('historico-mobile.png'),
    fullPage: true,
    animations: 'disabled',
  })
})

test('aguarda 300 ms após a última alteração da busca e envia o texto aparado', async ({
  page,
}) => {
  await freezeClock(page)
  await session(page)
  const consultas: URL[] = []
  await page.route('**/api/atendimentos/API001*', (route) => {
    const url = new URL(route.request().url())
    consultas.push(url)
    return route.fulfill({
      json: url.searchParams.has('q')
        ? [historicoAsc[2], historicoAsc[1]]
        : historicoDesc,
    })
  })
  await page.goto('/historico?aluno=1')
  await expect(page.locator('.timeline > li')).toHaveCount(3)
  const consultasIniciais = consultas.length
  const busca = page.getByLabel('Buscar no histórico')
  await busca.fill('  apo')
  await page.clock.runFor(299)
  expect(consultas).toHaveLength(consultasIniciais)
  await busca.fill('  apoio  ')
  await page.clock.runFor(299)
  expect(consultas).toHaveLength(consultasIniciais)
  const consultaBusca = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === '/api/atendimentos/API001' &&
      new URL(request.url()).searchParams.get('q') === 'apoio',
  )
  await page.clock.runFor(1)
  await consultaBusca
  await expect(page.locator('.timeline .observations')).toHaveText([
    'Revisão do plano de apoio',
    'Apoio para adaptação acadêmica',
  ])
  expect(consultas).toHaveLength(consultasIniciais + 1)
  expect(Object.fromEntries(consultas.at(-1)!.searchParams)).toEqual({
    page: '0',
    size: '20',
    q: 'apoio',
    ordem: 'desc',
  })
  await expect(busca).toHaveValue('  apoio  ')
})

test('combina busca, período e ordem na API e limpa todos os filtros', async ({
  page,
}) => {
  await session(page)
  const consultas: URL[] = []
  await page.route('**/api/atendimentos/API001*', (route) => {
    const url = new URL(route.request().url())
    consultas.push(url)
    let resposta =
      url.searchParams.get('ordem') === 'asc' ? historicoAsc : historicoDesc
    if (url.searchParams.has('inicio'))
      resposta = [historicoAsc[1], historicoAsc[2]]
    if (url.searchParams.has('q')) resposta = [historicoAsc[1]]
    return route.fulfill({ json: resposta })
  })
  await page.goto('/historico?aluno=1')
  const contador = page.locator('.result-count')
  await expect(contador).toHaveText('3 atendimentos encontrados')
  await expect(contador).toHaveAttribute('aria-live', 'polite')
  await expect(contador).toHaveAttribute('aria-atomic', 'true')
  await page.getByLabel('Ordenação').selectOption('asc')
  await expect(page.locator('.timeline .observations').first()).toHaveText(
    'Acolhimento inicial',
  )
  await page.getByLabel('De', { exact: true }).fill('2026-10-15')
  await expect(contador).toHaveText('2 atendimentos encontrados')
  const consultaFim = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/atendimentos/API001' &&
      new URL(response.url()).searchParams.get('fim') === '2026-10-15',
  )
  await page.getByLabel('Até', { exact: true }).fill('2026-10-15')
  await consultaFim
  await page.getByLabel('Buscar no histórico').fill('  JOSÉ  ')
  await expect(contador).toHaveText('1 atendimento encontrado')
  await expect(page.locator('.timeline .observations')).toHaveText([
    'Apoio para adaptação acadêmica',
  ])
  expect(Object.fromEntries(consultas.at(-1)!.searchParams)).toEqual({
    page: '0',
    size: '20',
    q: 'JOSÉ',
    inicio: '2026-10-15',
    fim: '2026-10-15',
    ordem: 'asc',
  })
  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await expect(contador).toHaveText('3 atendimentos encontrados')
  await expect(page.getByLabel('Buscar no histórico')).toHaveValue('')
  await expect(page.getByLabel('De', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Até', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Ordenação')).toHaveValue('desc')
  await expect(
    page.getByRole('button', { name: 'Limpar filtros' }),
  ).toHaveCount(0)
  expect(Object.fromEntries(consultas.at(-1)!.searchParams)).toEqual({
    page: '0',
    size: '20',
    ordem: 'desc',
  })
  await expect(page.locator('.timeline .observations')).toHaveText([
    'Revisão do plano de apoio',
    'Apoio para adaptação acadêmica',
    'Acolhimento inicial',
  ])
})

test('distingue aluno sem histórico de consulta sem resultados e anuncia o contador zero', async ({
  page,
}) => {
  await session(page)
  const consultas: URL[] = []
  await page.route('**/api/atendimentos/API001*', (route) => {
    consultas.push(new URL(route.request().url()))
    return route.fulfill({ json: [] })
  })
  await page.goto('/historico?aluno=1')
  const semHistorico = page.getByRole('heading', {
    name: 'Ainda não há atendimentos para este aluno',
  })
  const semResultado = page.getByRole('heading', {
    name: 'Nenhum atendimento encontrado',
  })
  const contador = page.locator(
    '.result-count[aria-live="polite"][aria-atomic="true"]',
  )
  await expect(semHistorico).toBeVisible()
  await expect(semResultado).toHaveCount(0)
  await expect(contador).toHaveText('0 atendimentos encontrados')
  await page.getByLabel('Buscar no histórico').fill('inexistente')
  await expect(semResultado).toBeVisible()
  await expect(semHistorico).toHaveCount(0)
  await expect(contador).toHaveText('0 atendimentos encontrados')
  expect(consultas.at(-1)?.searchParams.get('q')).toBe('inexistente')
  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await expect(semHistorico).toBeVisible()
  await expect(semResultado).toHaveCount(0)
  await expect(contador).toHaveText('0 atendimentos encontrados')
  expect(consultas.at(-1)?.searchParams.has('q')).toBe(false)
})

test('avisa sobre intervalo inválido sem consultar a API e permite corrigir as datas', async ({
  page,
}) => {
  await freezeClock(page)
  await session(page)
  const consultas: URL[] = []
  await page.route('**/api/atendimentos/API001*', (route) => {
    const url = new URL(route.request().url())
    consultas.push(url)
    return route.fulfill({
      json: url.searchParams.has('inicio') ? [] : historicoDesc,
    })
  })
  await page.goto('/historico?aluno=1')
  await expect(page.locator('.timeline > li')).toHaveCount(3)
  const inicio = page.getByLabel('De', { exact: true })
  const fim = page.getByLabel('Até', { exact: true })
  await inicio.fill('2026-10-16')
  await expect(page.locator('.result-count')).toHaveText(
    '0 atendimentos encontrados',
  )
  const consultasValidas = consultas.length
  await fim.fill('2026-10-15')
  await expect(page.getByRole('alert')).toHaveText(
    'A data final deve ser igual ou posterior à data inicial.',
  )
  await expect(inicio).toHaveAttribute('aria-invalid', 'true')
  await expect(fim).toHaveAttribute('aria-invalid', 'true')
  await expect(inicio).toHaveAttribute(
    'aria-describedby',
    'historico-periodo-erro',
  )
  await expect(fim).toHaveAttribute(
    'aria-describedby',
    'historico-periodo-erro',
  )
  await page.clock.runFor(1000)
  expect(consultas).toHaveLength(consultasValidas)
  await expect(page.locator('.timeline')).toHaveCount(0)
  await expect(page.locator('.result-count')).toBeEmpty()
  const consultaCorrigida = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === '/api/atendimentos/API001' &&
      new URL(request.url()).searchParams.get('fim') === '2026-10-17',
  )
  await fim.fill('2026-10-17')
  await consultaCorrigida
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(inicio).not.toHaveAttribute('aria-invalid', 'true')
  await expect(fim).not.toHaveAttribute('aria-invalid', 'true')
  await expect(page.locator('.result-count')).toHaveText(
    '0 atendimentos encontrados',
  )
})

test('cancela a consulta pendente ao trocar de aluno e preserva o histórico atual', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const sinais: { url: string; aborted: boolean }[] = []
    Reflect.set(window, 'historicoSinais', sinais)
    const fetchOriginal = window.fetch.bind(window)
    window.fetch = (input, options) => {
      const url = input instanceof Request ? input.url : String(input)
      if (url.includes('/atendimentos/')) {
        const estado = { url, aborted: Boolean(options?.signal?.aborted) }
        sinais.push(estado)
        options?.signal?.addEventListener(
          'abort',
          () => {
            estado.aborted = true
          },
          { once: true },
        )
      }
      return fetchOriginal(input, options)
    }
  })
  await session(page)
  await page.route('**/api/alunos', (route) =>
    route.fulfill({
      json: [
        aluno,
        {
          ...aluno,
          idAluno: 2,
          matricula: 'API002',
          nome: 'Outro aluno',
        },
      ],
    }),
  )
  let liberarResposta!: () => void
  const respostaAntiga = new Promise<void>((resolve) => {
    liberarResposta = resolve
  })
  let pendentes = 0
  let concluidas = 0
  await page.route('**/api/atendimentos/API001*', async (route) => {
    if (new URL(route.request().url()).searchParams.get('q') !== 'pendente')
      return route.fulfill({ json: historicoDesc })
    pendentes += 1
    await respostaAntiga
    await route.fulfill({
      json: [{ ...historicoAsc[0], observacoes: 'Resposta antiga pendente' }],
    })
    concluidas += 1
  })
  await page.route('**/api/atendimentos/API002*', (route) =>
    route.fulfill({
      json: [
        {
          ...historicoAsc[0],
          id: 21,
          observacoes: 'Histórico do outro aluno',
        },
      ],
    }),
  )
  try {
    await page.goto('/historico?aluno=1')
    await expect(page.locator('.timeline > li')).toHaveCount(3)
    await page.getByLabel('Buscar no histórico').fill('pendente')
    await expect.poll(() => pendentes).toBeGreaterThan(0)
    await page.getByLabel('Selecione um aluno').selectOption('2')
    await expect(page.locator('.timeline .observations')).toHaveText([
      'Histórico do outro aluno',
    ])
    await expect(page.getByLabel('Buscar no histórico')).toHaveValue('')
    await expect
      .poll(() =>
        page.evaluate(() => {
          const sinais = Reflect.get(window, 'historicoSinais') as {
            url: string
            aborted: boolean
          }[]
          const pendentes = sinais.filter((estado) =>
            estado.url.includes('q=pendente'),
          )
          return pendentes.length > 0 && pendentes.every((item) => item.aborted)
        }),
      )
      .toBe(true)
  } finally {
    liberarResposta()
  }
  await expect.poll(() => concluidas).toBe(pendentes)
  await expect(page.locator('.timeline .observations')).toHaveText([
    'Histórico do outro aluno',
  ])
  await expect(page.getByText('Resposta antiga pendente')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('exibe a mensagem em português de application/problem+json e permite nova consulta', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/atendimentos/API001*', (route) =>
    route.fulfill({
      status: 404,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        type: 'about:blank',
        title: 'Not Found',
        status: 404,
        detail: 'Aluno não encontrado com a matrícula: API001',
      }),
    }),
  )
  await page.goto('/historico?aluno=1')
  await expect(page.getByRole('alert')).toHaveText(
    'Aluno não encontrado com a matrícula: API001',
  )
  await expect(page.locator('.timeline')).toHaveCount(0)
  await page.route('**/api/atendimentos/API001*', (route) =>
    route.fulfill({ json: historicoDesc }),
  )
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.locator('.timeline > li')).toHaveCount(3)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('exibe observações completas para 1 e 2+ atendimentos e estado vazio apenas com 0 atendimentos, inclusive após recarregar', async ({
  page,
}) => {
  await session(page)
  const alunoVazio = {
    ...aluno,
    idAluno: 2,
    matricula: 'API002',
    nome: 'Aluno Sem Histórico',
  }
  const alunoUnico = {
    ...aluno,
    idAluno: 3,
    matricula: 'API003',
    nome: 'Aluno Primeiro Atendimento',
  }
  await page.route('**/api/alunos', (route) =>
    route.fulfill({ json: [aluno, alunoVazio, alunoUnico] }),
  )
  await page.route('**/api/atendimentos/API001*', (route) =>
    route.fulfill({ json: historicoDesc }),
  )
  await page.route('**/api/atendimentos/API002*', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.route('**/api/atendimentos/API003*', (route) =>
    route.fulfill({
      json: [
        {
          id: 31,
          data: '2026-10-18',
          hora: '14:20:00',
          observacoes: 'Observação real do primeiro atendimento.',
          profissional: 'Paula Mendes',
          documentoUrl: null,
        },
      ],
    }),
  )

  await page.goto('/historico?aluno=2')
  await expect(
    page.getByText('Ainda não há atendimentos para este aluno'),
  ).toBeVisible()
  await expect(page.locator('.timeline')).toHaveCount(0)
  await page.reload()
  await expect(
    page.getByText('Ainda não há atendimentos para este aluno'),
  ).toBeVisible()

  await page.getByLabel('Selecione um aluno').selectOption('3')
  await expect(page.locator('.timeline > li')).toHaveCount(1)
  await expect(page.locator('.timeline .observations')).toHaveText([
    'Observação real do primeiro atendimento.',
  ])
  await expect(page.locator('.timeline h3')).toHaveText(['18/10/2026'])
  await expect(page.locator('.timeline .timeline-header .row-actions > span')).toHaveText([
    '14:20',
  ])
  await expect(page.locator('.timeline .professional')).toHaveText([
    'Registrado por Paula Mendes',
  ])
  await expect(
    page.getByText('Ainda não há atendimentos para este aluno'),
  ).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.timeline .observations')).toHaveText([
    'Observação real do primeiro atendimento.',
  ])

  await page.getByLabel('Selecione um aluno').selectOption('1')
  await expect(page.locator('.timeline > li')).toHaveCount(3)
  await expect(page.locator('.timeline .observations')).toHaveText([
    'Revisão do plano de apoio',
    'Apoio para adaptação acadêmica',
    'Acolhimento inicial',
  ])
  await page.reload()
  await expect(page.locator('.timeline > li')).toHaveCount(3)
})

test('busca alunos somente a partir de três caracteres e após 300 ms da última alteração', async ({
  page,
}) => {
  await session(page)
  await freezeClock(page)
  let consultas = 0
  await page.route('**/api/alunos', (route) => {
    consultas++
    return route.fulfill({ json: [aluno] })
  })
  await page.goto('/alunos')
  await expect(page.locator('tbody')).toContainText('Aluno da API')
  const busca = page.getByRole('combobox', { name: 'Buscar alunos' })
  consultas = 0
  await busca.fill('Al')
  await page.clock.fastForward(1000)
  expect(consultas).toBe(0)
  await expect(busca).toHaveAttribute('aria-expanded', 'false')
  await busca.fill('Alu')
  await page.clock.fastForward(200)
  expect(consultas).toBe(0)
  await busca.fill('Aluno')
  await page.clock.fastForward(299)
  expect(consultas).toBe(0)
  await page.clock.fastForward(1)
  await expect.poll(() => consultas).toBe(1)
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(1)
})

test('limita sugestões a cinco, distingue homônimos e mantém os filtros da tabela', async ({
  page,
}) => {
  await session(page)
  const alunos = Array.from({ length: 7 }, (_, index) => ({
    ...aluno,
    idAluno: index + 1,
    nome: index < 2 ? 'Ana Souza' : `Ana Estudante ${index + 1}`,
    matricula: `MAT00${index + 1}`,
    curso: index === 1 ? 'Curso B' : 'Curso A',
  }))
  await page.route('**/api/alunos', (route) => route.fulfill({ json: alunos }))
  await page.goto('/alunos')
  const busca = page.getByRole('combobox', { name: 'Buscar alunos' })
  await busca.fill('Ana')
  const sugestoes = page.getByRole('listbox').getByRole('option')
  await expect(sugestoes).toHaveCount(5)
  await expect(sugestoes.nth(0)).toContainText('Ana Souza')
  await expect(sugestoes.nth(0)).toContainText('MAT001')
  await expect(sugestoes.nth(1)).toContainText('MAT002')
  await page.getByRole('option', { name: /MAT002/ }).click()
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody')).toContainText('MAT002')
  await expect(page.locator('tbody')).not.toContainText('MAT001')
  await page.getByLabel('Filtrar por curso').selectOption('Curso A')
  await expect(page.getByText('Nenhum aluno encontrado')).toBeVisible()
  await page.getByRole('button', { name: 'Limpar', exact: true }).click()
  await expect(busca).toHaveValue('')
  await expect(page.locator('tbody tr')).toHaveCount(7)
})

test('seleciona homônimo por teclado e envia a matrícula do identificador correto no atendimento', async ({
  page,
}) => {
  await session(page)
  const alunos = [
    { ...aluno, nome: 'Ana Souza', matricula: 'MAT001' },
    { ...aluno, idAluno: 2, nome: 'Ana Souza', matricula: 'MAT002' },
  ]
  await page.route('**/api/alunos', (route) => route.fulfill({ json: alunos }))
  let corpo = ''
  let envios = 0
  await page.route('**/api/atendimentos', (route) => {
    envios++
    corpo = route.request().postData() || ''
    return route.fulfill({ status: 201, json: { id: 1 } })
  })
  await page.route('**/api/atendimentos/MAT002*', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.goto('/atendimentos/novo')
  const busca = page.getByRole('combobox', { name: 'Aluno *', exact: true })
  await busca.fill('Ana')
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(2)
  await busca.press('ArrowUp')
  await expect(busca).toHaveAttribute(
    'aria-activedescendant',
    'idAluno-opcao-2',
  )
  await busca.press('ArrowDown')
  await expect(busca).toHaveAttribute(
    'aria-activedescendant',
    'idAluno-opcao-1',
  )
  await busca.press('ArrowDown')
  await busca.press('Enter')
  expect(envios).toBe(0)
  await expect(busca).toHaveValue('Ana Souza')
  await expect(page.locator('input[name="idAluno"]')).toHaveValue('2')
  await expect(busca).toHaveAttribute('aria-expanded', 'false')
  await page.getByLabel('Data *').fill('2026-11-13')
  await page.getByLabel('Hora *').fill('09:00')
  await page
    .getByLabel('Observações *')
    .fill('Atendimento do segundo aluno homônimo.')
  await page.getByRole('button', { name: 'Registrar atendimento' }).click()
  await expect(page).toHaveURL(/historico\?aluno=2/)
  expect(envios).toBe(1)
  expect(corpo).toContain('MAT002')
  expect(corpo).not.toContain('MAT001')
})

test('editar o nome invalida a seleção anterior e texto livre não registra atendimento', async ({
  page,
}) => {
  await session(page)
  let envios = 0
  await page.route('**/api/atendimentos', (route) => {
    envios++
    return route.fulfill({ status: 201, json: {} })
  })
  await page.goto('/atendimentos/novo?aluno=1')
  const busca = page.getByRole('combobox', { name: 'Aluno *', exact: true })
  await expect(busca).toHaveValue('Aluno da API')
  await expect(page.locator('input[name="idAluno"]')).toHaveValue('1')
  await busca.fill('Aluno')
  await expect(page.locator('input[name="idAluno"]')).toHaveValue('')
  await page.getByLabel('Data *').fill('2026-11-13')
  await page.getByLabel('Hora *').fill('09:00')
  await page
    .getByLabel('Observações *')
    .fill('Registro sem selecionar sugestão.')
  await page.getByRole('button', { name: 'Registrar atendimento' }).click()
  await expect(page.getByRole('alert')).toContainText('Selecione um aluno')
  expect(envios).toBe(0)
})

test('resposta antiga não substitui as sugestões de uma busca mais recente', async ({
  page,
}) => {
  await session(page)
  let buscar = false
  let consultas = 0
  let liberarAntiga: () => void = () => {}
  let finalizarAntiga: () => void = () => {}
  const aguardarAntiga = new Promise<void>((resolve) => {
    liberarAntiga = resolve
  })
  const antigaConcluida = new Promise<void>((resolve) => {
    finalizarAntiga = resolve
  })
  await page.route('**/api/alunos', async (route) => {
    if (!buscar) return route.fulfill({ json: [aluno] })
    consultas++
    if (consultas === 1) {
      await aguardarAntiga
      await route
        .fulfill({ json: [{ ...aluno, nome: 'Ana Antiga' }] })
        .catch(() => {})
      finalizarAntiga()
      return
    }
    return route.fulfill({
      json: [
        { ...aluno, idAluno: 2, nome: 'Bruno Atual', matricula: 'ATUAL002' },
      ],
    })
  })
  await page.goto('/alunos')
  await expect(page.locator('tbody')).toContainText('Aluno da API')
  buscar = true
  const busca = page.getByRole('combobox', { name: 'Buscar alunos' })
  await busca.fill('Ana')
  await expect.poll(() => consultas).toBe(1)
  try {
    await expect(
      page.getByRole('status').filter({ hasText: 'Buscando alunos' }),
    ).toBeVisible()
    await busca.fill('Bru')
    await expect(
      page.getByRole('option', { name: /Bruno Atual/ }),
    ).toBeVisible()
  } finally {
    liberarAntiga()
  }
  await antigaConcluida
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(1)
  await expect(page.getByRole('option', { name: /Bruno Atual/ })).toBeVisible()
  await expect(page.getByRole('option', { name: /Ana Antiga/ })).toHaveCount(0)
  await busca.fill('Br')
  await expect(busca).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('listbox')).toHaveCount(0)
})

test('trata erro e ausência de sugestões, permite tentar novamente e fecha com Escape e Tab', async ({
  page,
}) => {
  await session(page)
  let buscar = false
  let falhar = true
  await page.route('**/api/alunos', (route) => {
    if (!buscar) return route.fulfill({ json: [aluno] })
    return falhar
      ? route.fulfill({
          status: 500,
          json: { Erro: 'Falha ao buscar alunos.' },
        })
      : route.fulfill({ json: [aluno] })
  })
  await page.goto('/alunos')
  await expect(page.locator('tbody')).toContainText('Aluno da API')
  buscar = true
  const busca = page.getByRole('combobox', { name: 'Buscar alunos' })
  await busca.fill('XYZ')
  await expect(page.getByRole('alert')).toContainText('Falha ao buscar alunos.')
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(0)
  falhar = false
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Nenhuma sugestão encontrada.' }),
  ).toBeVisible()
  await busca.fill('Aluno')
  await expect(page.getByRole('option', { name: /API001/ })).toBeVisible()
  await busca.press('Escape')
  await expect(busca).toHaveValue('Aluno')
  await expect(busca).toHaveAttribute('aria-expanded', 'false')
  await busca.press('ArrowDown')
  await expect(page.getByRole('option', { name: /API001/ })).toBeVisible()
  await busca.press('Tab')
  await expect(busca).toHaveAttribute('aria-expanded', 'false')
})

test('mantém consulta de alunos pelo assistente e bloqueia atendimento sem permissão', async ({
  page,
}) => {
  await session(page, ['alunos:consultar'])
  await page.goto('/alunos')
  await page.getByRole('combobox', { name: 'Buscar alunos' }).fill('Aluno')
  await page.getByRole('option', { name: /API001/ }).click()
  await expect(page.locator('tbody')).toContainText('API001')
  await page.goto('/atendimentos/novo')
  await expect(
    page.getByRole('heading', { name: 'Acesso restrito' }),
  ).toBeVisible()
  await expect(
    page.getByRole('combobox', { name: 'Aluno *', exact: true }),
  ).toHaveCount(0)
})

test('cadastra cursos e disciplinas na mesma página com CSRF e atualiza as listas', async ({
  page,
}) => {
  await session(page)
  const cursos: { idCurso: number; nome: string }[] = []
  const disciplinas: { idDisciplina: number; nome: string }[] = []
  const enviados: unknown[] = []
  const tokens: (string | undefined)[] = []
  let liberar: () => void = () => {}
  const respostaPendente = new Promise<void>((resolve) => {
    liberar = resolve
  })
  await page.route('**/api/academico/cursos', async (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: cursos })
    const dados = route.request().postDataJSON()
    enviados.push(dados)
    tokens.push(route.request().headers()['x-csrf-token'])
    await respostaPendente
    const curso = { idCurso: 41, nome: dados.nome }
    cursos.push(curso)
    return route.fulfill({ status: 201, json: curso })
  })
  await page.route('**/api/academico/disciplinas', (route) => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: disciplinas })
    const dados = route.request().postDataJSON()
    enviados.push(dados)
    tokens.push(route.request().headers()['x-csrf-token'])
    const disciplina = { idDisciplina: 52, nome: dados.nome }
    disciplinas.push(disciplina)
    return route.fulfill({ status: 201, json: disciplina })
  })
  await page.goto('/cadastros-academicos')
  const areaCursos = page.getByRole('region', { name: 'Cursos', exact: true })
  const areaDisciplinas = page.getByRole('region', {
    name: 'Disciplinas',
    exact: true,
  })
  await expect(areaCursos.getByText('Nenhum curso cadastrado')).toBeVisible()
  await expect(
    areaDisciplinas.getByText('Nenhuma disciplina cadastrada'),
  ).toBeVisible()
  await page.getByLabel('Nome do curso *').fill('  Ciência   de Dados  ')
  await page
    .getByRole('button', { name: 'Cadastrar curso', exact: true })
    .click()
  try {
    await expect(page.getByRole('button', { name: 'Salvando…' })).toBeDisabled()
    await expect(page.getByLabel('Nome do curso *')).toBeDisabled()
  } finally {
    liberar()
  }
  await expect(
    areaCursos
      .getByRole('status')
      .filter({ hasText: 'Curso cadastrado com sucesso.' }),
  ).toHaveText('Curso cadastrado com sucesso.')
  await expect(areaCursos.locator('tbody')).toContainText('Ciência de Dados')
  await page.getByLabel('Nome da disciplina *').fill('  Banco   de Dados ')
  await page
    .getByRole('button', { name: 'Cadastrar disciplina', exact: true })
    .click()
  await expect(
    areaDisciplinas
      .getByRole('status')
      .filter({ hasText: 'Disciplina cadastrada com sucesso.' }),
  ).toHaveText('Disciplina cadastrada com sucesso.')
  await expect(areaDisciplinas.locator('tbody')).toContainText('Banco de Dados')
  expect(enviados).toEqual([
    { nome: 'Ciência de Dados' },
    { nome: 'Banco de Dados' },
  ])
  expect(tokens).toEqual(['csrf-teste', 'csrf-teste'])
})

test('consulta cadastros acadêmicos sem oferecer manutenção ao assistente', async ({
  page,
}) => {
  await session(page, ['alunos:consultar'])
  await page.route('**/api/academico/disciplinas', (route) =>
    route.fulfill({ json: [{ idDisciplina: 1, nome: 'Algoritmos' }] }),
  )
  await page.goto('/alunos')
  await page.getByRole('link', { name: 'Cadastros acadêmicos' }).click()
  await expect(
    page.getByRole('table', { name: 'Cursos cadastrados' }),
  ).toContainText('Engenharia Civil')
  await expect(
    page.getByRole('table', { name: 'Disciplinas cadastradas' }),
  ).toContainText('Algoritmos')
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Cadastrar/ })).toHaveCount(0)
})

test('bloqueia acesso direto aos cadastros sem permissão e não consulta a API', async ({
  page,
}) => {
  await session(page, [])
  let consultou = false
  await page.route('**/api/academico/*', (route) => {
    consultou = true
    return route.fulfill({ json: [] })
  })
  await page.goto('/cadastros-academicos')
  await expect(
    page.getByRole('heading', { name: 'Acesso restrito' }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Cadastros acadêmicos' }),
  ).toHaveCount(0)
  expect(consultou).toBeFalsy()
})

test('trata carregamento e erro de cada cadastro sem bloquear a outra seção', async ({
  page,
}) => {
  await session(page)
  let liberar: () => void = () => {}
  const respostaPendente = new Promise<void>((resolve) => {
    liberar = resolve
  })
  await page.route('**/api/academico/cursos', async (route) => {
    await respostaPendente
    return route.fulfill({
      status: 500,
      json: { Erro: 'Falha ao consultar cursos.' },
    })
  })
  await page.goto('/cadastros-academicos')
  const cursos = page.getByRole('region', { name: 'Cursos', exact: true })
  try {
    await expect(cursos.getByRole('status')).toContainText('Carregando')
    await expect(page.getByLabel('Nome da disciplina *')).toBeVisible()
  } finally {
    liberar()
  }
  await expect(cursos.getByRole('alert')).toContainText(
    'Falha ao consultar cursos.',
  )
  await page.route('**/api/academico/cursos', (route) =>
    route.fulfill({ json: [] }),
  )
  await cursos.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(cursos.getByText('Nenhum curso cadastrado')).toBeVisible()
  await expect(cursos.getByRole('alert')).toHaveCount(0)
})

test('mantém os campos após falhas de cadastro e exige login quando a sessão expira', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/academico/cursos', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: [] })
      : route.fallback(),
  )
  await page.goto('/cadastros-academicos')
  const cursos = page.getByRole('region', { name: 'Cursos', exact: true })
  await page.getByLabel('Nome do curso *').fill('Curso de teste')
  for (const [status, mensagem] of [
    [409, 'Já existe'],
    [400, 'Dados inválidos.'],
    [403, 'Você não tem permissão'],
  ] as const) {
    await page.route('**/api/academico/cursos', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status, json: { Erro: 'Dados inválidos.' } })
        : route.fallback(),
    )
    await page
      .getByRole('button', { name: 'Cadastrar curso', exact: true })
      .click()
    await expect(cursos.getByRole('alert')).toContainText(mensagem)
    await expect(page.getByLabel('Nome do curso *')).toHaveValue(
      'Curso de teste',
    )
    await expect(cursos.getByText('Nenhum curso cadastrado')).toBeVisible()
  }
  await page.route('**/api/academico/cursos', (route) =>
    route.request().method() === 'POST'
      ? route.abort('failed')
      : route.fallback(),
  )
  await page
    .getByRole('button', { name: 'Cadastrar curso', exact: true })
    .click()
  await expect(cursos.getByRole('alert')).toContainText(
    'Não foi possível conectar',
  )
  await page.route('**/api/academico/cursos', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 401, json: {} })
      : route.fallback(),
  )
  await page
    .getByRole('button', { name: 'Cadastrar curso', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Bem-vindo à CLAI' }),
  ).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Sua sessão expirou')
})

test('preenche o select de aluno com cursos da API e envia o nome do curso escolhido', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/academico/cursos', (route) =>
    route.fulfill({ json: [{ idCurso: 41, nome: 'Curso da API' }] }),
  )
  let dados: unknown
  await page.route('**/api/alunos', (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    dados = route.request().postDataJSON()
    return route.fulfill({ status: 201, json: aluno })
  })
  await page.goto('/alunos/novo')
  await expect(page.getByLabel('Curso *').locator('option')).toHaveCount(2)
  await expect(
    page.getByRole('option', { name: 'Engenharia Civil' }),
  ).toHaveCount(0)
  await page.getByLabel('Nome completo *').fill('Estudante de teste')
  await page.getByLabel('Matrícula *').fill('CURSO001')
  await page.getByLabel('Curso *').selectOption('Curso da API')
  await page
    .getByRole('button', { name: 'Cadastrar aluno', exact: true })
    .click()
  await expect(page).toHaveURL(/\/alunos$/)
  expect(dados).toEqual({
    nome: 'Estudante de teste',
    matricula: 'CURSO001',
    curso: 'Curso da API',
    email: null,
  })
})

test('informa erro ou ausência de cursos no cadastro de aluno sem usar uma lista fixa', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/academico/cursos', (route) =>
    route.fulfill({ status: 500, json: { Erro: 'Cursos indisponíveis.' } }),
  )
  await page.goto('/alunos/novo')
  await expect(page.getByRole('alert')).toContainText('Cursos indisponíveis.')
  await expect(page.getByLabel('Curso *')).toHaveCount(0)
  await page.route('**/api/academico/cursos', (route) =>
    route.fulfill({ json: [] }),
  )
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.getByRole('alert')).toContainText(
    'Cadastre um curso antes de cadastrar alunos.',
  )
  await page.getByRole('link', { name: 'Abrir cadastros acadêmicos' }).click()
  await expect(page).toHaveURL(/cadastros-academicos$/)
})

test('pagina o histórico, preserva registros após falha e reinicia ao filtrar', async ({
  page,
}) => {
  await session(page)
  const records = Array.from({ length: 21 }, (_, index) => ({
    ...historicoAsc[0],
    id: index + 1,
    observacoes: `Registro ${index + 1}`,
  }))
  let fail = true
  const consultas: URL[] = []
  await page.route('**/api/atendimentos/API001*', (route) => {
    const url = new URL(route.request().url())
    consultas.push(url)
    const number = Number(url.searchParams.get('page'))
    if (number === 1 && fail) {
      fail = false
      return route.fulfill({
        status: 500,
        json: { detail: 'Falha temporária' },
      })
    }
    const filtered = url.searchParams.has('q') ? [records[20]] : records
    return route.fulfill({
      json: {
        content: filtered.slice(number * 20, (number + 1) * 20),
        number,
        size: 20,
        totalElements: filtered.length,
        last: (number + 1) * 20 >= filtered.length,
      },
    })
  })
  await page.goto('/historico?aluno=1')
  await expect(page.locator('.timeline > li')).toHaveCount(20)
  await expect(page.locator('.result-count')).toHaveText(
    '21 atendimentos encontrados',
  )
  await page.getByRole('button', { name: 'Carregar mais atendimentos' }).click()
  await expect(page.getByRole('alert')).toContainText('Falha temporária')
  await expect(page.locator('.timeline > li')).toHaveCount(20)
  await page.getByRole('button', { name: 'Carregar mais atendimentos' }).click()
  await expect(page.locator('.timeline > li')).toHaveCount(21)
  await expect(
    page.getByRole('button', { name: 'Carregar mais atendimentos' }),
  ).toHaveCount(0)
  await page.getByLabel('Buscar no histórico').fill('Registro 21')
  await expect(page.locator('.timeline > li')).toHaveCount(1)
  expect(consultas.at(-1)?.searchParams.get('page')).toBe('0')
  await expect(page.locator('.observations')).toHaveText('Registro 21')
})

test('descarta uma página pendente quando a busca do histórico muda', async ({
  page,
}) => {
  await session(page)
  let resolvePage: (() => void) | undefined
  await page.route('**/api/atendimentos/API001*', async (route) => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('page') === '1') {
      await new Promise<void>((resolve) => {
        resolvePage = resolve
      })
      return route
        .fulfill({
          json: {
            content: [
              { ...historicoAsc[0], id: 99, observacoes: 'Página antiga' },
            ],
            number: 1,
            size: 20,
            totalElements: 21,
            last: true,
          },
        })
        .catch(() => {})
    }
    const search = url.searchParams.has('q')
    return route.fulfill({
      json: {
        content: [
          {
            ...historicoAsc[0],
            observacoes: search ? 'Busca nova' : 'Primeira página',
          },
        ],
        number: 0,
        size: 20,
        totalElements: search ? 1 : 21,
        last: search,
      },
    })
  })
  await page.goto('/historico?aluno=1')
  await page.getByRole('button', { name: 'Carregar mais atendimentos' }).click()
  await expect.poll(() => !!resolvePage).toBe(true)
  await page.getByLabel('Buscar no histórico').fill('nova')
  await expect(page.locator('.observations')).toHaveText('Busca nova')
  resolvePage!()
  await expect(page.locator('.timeline > li')).toHaveCount(1)
  await expect(page.getByText('Página antiga', { exact: true })).toHaveCount(0)
})

test('abre perfil com indicadores, documentos e atalhos vinculados ao aluno', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/documentos/aluno/1', (route) =>
    route.fulfill({
      json: {
        aluno,
        totalAtendimentos: 7,
        totalDocumentos: 2,
        documentos: [
          {
            id: 'relatorio-10',
            tipo: 'relatorio',
            nome: 'Relatório · Português',
            data: '2026-12-01',
            url: '/documentos/relatorio/10/pdf',
          },
          {
            id: 'anexo-1',
            tipo: 'anexo',
            nome: 'Assinatura.pdf',
            data: '2026-12-01',
            url: '/relatorios/10/documentos/1',
          },
        ],
      },
    }),
  )
  await page.goto('/alunos')
  await page.getByRole('link', { name: 'Ver perfil de Aluno da API' }).click()
  await expect(
    page.getByRole('heading', { name: 'Aluno da API', exact: true }),
  ).toBeVisible()
  await expect(page.getByLabel('Indicadores do aluno')).toContainText(
    '7Atendimentos',
  )
  await expect(
    page.getByRole('link', { name: 'Criar relatório' }),
  ).toHaveAttribute('href', '/relatorios?aluno=1')
  await expect(
    page.getByRole('link', { name: 'Criar PEI', exact: true }),
  ).toHaveAttribute('href', '/pei?matricula=API001')
  await expect(
    page.getByRole('link', { name: 'Baixar anexo' }),
  ).toHaveAttribute(
    'href',
    'http://127.0.0.1:5174/api/relatorios/10/documentos/1',
  )
  await page.getByLabel('Filtrar por tipo').selectOption('pei')
  await expect(page.getByText('Nenhum documento encontrado')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
})

test('mostra os quatro documentos no histórico e respeita o aluno selecionado', async ({
  page,
}) => {
  await session(page)
  const outroAluno = {
    ...aluno,
    idAluno: 2,
    matricula: 'API002',
    nome: 'Outro aluno',
  }
  await page.route('**/api/alunos', (route) =>
    route.fulfill({ json: [aluno, outroAluno] }),
  )
  await page.route('**/api/atendimentos/API00*', (route) =>
    route.fulfill({ json: [] }),
  )
  const documentos = [
    {
      id: 'relatorio-10',
      tipo: 'relatorio',
      nome: 'Relatório · Português',
      data: '2026-12-01',
      url: '/documentos/relatorio/10/pdf',
    },
    {
      id: 'pei-20',
      tipo: 'pei',
      nome: 'PEI · 2026.2',
      data: '2026-12-01',
      url: '/documentos/pei/20/pdf',
    },
    {
      id: 'pea-30',
      tipo: 'pea',
      nome: 'PEA · Português',
      data: '2026-12-01',
      url: '/documentos/pea/30/pdf',
    },
    {
      id: 'plano-40',
      tipo: 'plano',
      nome: 'Plano de ação',
      data: '2026-12-01',
      url: '/documentos/plano/40/pdf',
    },
  ]
  await page.route('**/api/documentos/aluno/1', (route) =>
    route.fulfill({
      json: { aluno, totalAtendimentos: 0, totalDocumentos: 4, documentos },
    }),
  )
  await page.goto('/historico?aluno=1')
  const registros = page.getByRole('region', {
    name: 'Documentos no histórico',
  })
  await expect(
    page.getByRole('heading', { name: 'Histórico do aluno', exact: true }),
  ).toBeVisible()
  await expect(registros.getByRole('listitem')).toHaveCount(4)
  for (const documento of documentos) {
    const item = registros
      .getByRole('listitem')
      .filter({ hasText: documento.nome })
    await expect(
      item.getByRole('link', { name: 'Abrir em PDF' }),
    ).toHaveAttribute('href', documento.url)
  }
  await page.reload()
  await expect(registros.getByRole('listitem')).toHaveCount(4)
  await page.getByLabel('Selecione um aluno').selectOption('2')
  await expect(
    registros.getByText('Nenhum documento registrado', { exact: true }),
  ).toBeVisible()
  await expect(registros.getByRole('listitem')).toHaveCount(0)
  await expect(
    registros.getByText('Relatório · Português', { exact: true }),
  ).toHaveCount(0)
})

test('anexa documentos ao relatório, mantém após recarregar e abre PDF em nova aba', async ({
  page,
}) => {
  await session(page)
  await page.addInitScript(() => {
    window.open = () => null
  })
  const relatorio = {
    id: 10,
    alunoId: 1,
    periodoLetivo: '2026.2',
    componenteCurricular: 'Português',
    docente: 'José',
    dataRelatorio: '2026-12-01',
    parecer: 'Evolução acadêmica',
    aspectos: [],
    habilidades: [],
    documentos: [] as { id: number; nome: string; url: string }[],
  }
  await page.route('**/api/relatorios', (route) =>
    route.fulfill({ json: [relatorio] }),
  )
  await page.route('**/api/relatorios/10/documentos', async (route) => {
    expect(route.request().headers()['x-csrf-token']).toBe('csrf-teste')
    expect(route.request().postData()).toContain('Assinatura.pdf')
    relatorio.documentos = [
      { id: 1, nome: 'Assinatura.pdf', url: '/relatorios/10/documentos/1' },
    ]
    await route.fulfill({ status: 201, json: relatorio.documentos })
  })
  await page.context().route('**/api/documentos/relatorio/10/pdf', (route) =>
    route.fulfill({
      contentType: 'application/pdf',
      headers: {
        'Content-Disposition': 'inline; filename="clai-relatorio-10.pdf"',
      },
      body: pdfFixture,
    }),
  )
  await page.goto('/relatorios?aluno=1')
  await page.getByRole('button', { name: 'Ver detalhes' }).click()
  const anexos = page.getByRole('region', {
    name: 'Documentos para assinatura do relatório 10',
  })
  await anexos.getByLabel('Anexar documentos', { exact: false }).setInputFiles({
    name: 'Assinatura.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\nAssinado'),
  })
  await anexos.getByRole('button', { name: 'Enviar documentos' }).click()
  await expect(
    anexos.getByRole('link', { name: 'Assinatura.pdf' }),
  ).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Ver detalhes' }).click()
  await expect(
    anexos.getByRole('link', { name: 'Assinatura.pdf' }),
  ).toHaveAttribute(
    'href',
    'http://127.0.0.1:5174/api/relatorios/10/documentos/1',
  )
  const pdfLink = page.getByRole('link', { name: 'Abrir em PDF' })
  await expect(pdfLink).toHaveAttribute('href', '/documentos/relatorio/10/pdf')
  await expect(pdfLink).toHaveAttribute('target', '_blank')
  expect(await pdfLink.getAttribute('download')).toBeNull()
  const popup = page.context().waitForEvent('page')
  const pdfNavigation = page
    .context()
    .waitForEvent(
      'request',
      (request) =>
        request.isNavigationRequest() &&
        request.url() === 'http://127.0.0.1:5174/documentos/relatorio/10/pdf',
    )
  await pdfLink.click()
  const pdfTab = await popup
  expect((await pdfNavigation).frame().page()).toBe(pdfTab)
  await expect(
    pdfTab.getByRole('heading', {
      name: 'Relatório de acompanhamento individualizado',
      exact: true,
    }),
  ).toBeVisible()
  await expect(pdfTab.locator('figure[aria-busy="false"]')).toHaveCount(1)
  await expect(pdfTab.getByRole('button', { name: 'Imprimir' })).toBeEnabled()
  await pdfTab.setViewportSize({ width: 390, height: 844 })
  expect(
    await pdfTab.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  const downloadEvent = pdfTab.waitForEvent('download')
  await pdfTab.getByRole('link', { name: 'Baixar PDF', exact: true }).click()
  const download = await downloadEvent
  expect(download.suggestedFilename()).toBe('clai-relatorio-10.pdf')
  const downloadPath = await download.path()
  expect(downloadPath).not.toBeNull()
  if (downloadPath) expect(readFileSync(downloadPath)).toEqual(pdfFixture)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await pdfTab.close()
})

test('visualizador de PDF respeita as permissões sem consultar documentos proibidos', async ({
  page,
}) => {
  await session(page, ['alunos:consultar'])
  let consultouPdf = false
  await page.route('**/api/documentos/*/*/pdf', (route) => {
    consultouPdf = true
    return route.fulfill({ contentType: 'application/pdf', body: pdfFixture })
  })
  await page.goto('/documentos/relatorio/10/pdf')
  await expect(
    page.getByRole('heading', {
      name: 'Você não tem permissão para acessar este documento',
    }),
  ).toBeVisible()
  expect(consultouPdf).toBe(false)
  await session(page, ['alunos:consultar', 'atendimentos:consultar'])
  await page.goto('/documentos/plano/10/pdf')
  await expect(
    page.getByRole('heading', {
      name: 'Você não tem permissão para acessar este documento',
    }),
  ).toBeVisible()
  expect(consultouPdf).toBe(false)
})

test('visualizador de PDF informa documento ausente e permite tentar novamente', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/documentos/relatorio/999/pdf', (route) =>
    route.fulfill({
      status: 404,
      json: { detail: 'Documento não encontrado.' },
    }),
  )
  await page.goto('/documentos/relatorio/999/pdf')
  await expect(page.getByRole('alert')).toContainText(
    'Documento não encontrado.',
  )
  await expect(page.locator('canvas')).toHaveCount(0)
  await page.route('**/api/documentos/relatorio/999/pdf', (route) =>
    route.fulfill({
      contentType: 'application/pdf',
      body: pdfFixture,
    }),
  )
  await page.getByRole('button', { name: 'Tentar novamente' }).click()
  await expect(page.locator('figure[aria-busy="false"]')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Imprimir' })).toBeEnabled()
})

for (const action of ['remover anexo', 'excluir atendimento'] as const) {
  test(`atualiza os documentos do histórico ao ${action} sem recarregar`, async ({ page }) => {
    await session(page)
    let changed = false
    const atendimento = historicoAsc[1]
    await page.route('**/api/atendimentos/API001*', route => route.fulfill({
      json: changed && action === 'excluir atendimento' ? [] : [{
        ...atendimento,
        documentoUrl: changed ? null : atendimento.documentoUrl,
      }],
    }))
    await page.route('**/api/documentos/aluno/1', route => {
      return route.fulfill({ json: {
        aluno,
        totalAtendimentos: changed && action === 'excluir atendimento' ? 0 : 1,
        totalDocumentos: changed ? 0 : 1,
        documentos: changed ? [] : [{
          id: 'anexo-atendimento-12',
          tipo: 'anexo',
          tipoPdf: 'anexo-atendimento',
          idPdf: 12,
          nome: 'plano.pdf',
          data: '2026-10-15',
          url: '/documentos/anexo-atendimento/12/pdf',
        }],
      } })
    })
    await page.route('**/api/atendimentos/12', route => {
      expect(route.request().method()).toBe(action === 'remover anexo' ? 'PUT' : 'DELETE')
      expect(route.request().headers()['x-csrf-token']).toBe('csrf-teste')
      changed = true
      return action === 'remover anexo'
        ? route.fulfill({ json: { ...atendimento, documentoUrl: null } })
        : route.fulfill({ status: 204 })
    })
    await page.goto('/historico?aluno=1')
    const documents = page.getByRole('region', { name: 'Documentos no histórico' })
    await expect(documents.getByRole('listitem')).toHaveCount(1)
    if (action === 'remover anexo') {
      await page.getByRole('button', { name: 'Editar atendimento', exact: true }).click()
      const form = page.getByRole('dialog', { name: 'Editar atendimento' })
      await form.getByRole('button', { name: 'Remover anexo', exact: true }).click()
      await form.getByRole('button', { name: 'Salvar alterações', exact: true }).click()
      await expect(form).toHaveCount(0)
    } else {
      page.once('dialog', dialog => dialog.accept())
      await page.getByRole('button', { name: 'Excluir atendimento', exact: true }).click()
      await expect(page.getByText('Ainda não há atendimentos para este aluno', { exact: true })).toBeVisible()
    }
    await expect(documents.getByText('Nenhum documento registrado', { exact: true })).toBeVisible()
    await expect(page.locator('.timeline > li')).toHaveCount(action === 'remover anexo' ? 1 : 0)
  })
}

test('visualizador de PDF exige login quando a sessão expira', async ({
  page,
}) => {
  await session(page)
  await page.route('**/api/documentos/relatorio/10/pdf', (route) =>
    route.fulfill({ status: 401, json: {} }),
  )
  await page.goto('/documentos/relatorio/10/pdf')
  await expect(
    page.getByRole('heading', { name: 'Bem-vindo à CLAI' }),
  ).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Sua sessão expirou')
  await expect(page.locator('canvas')).toHaveCount(0)
})
