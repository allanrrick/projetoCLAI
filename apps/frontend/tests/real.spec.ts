import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'

test('site conectado: cadastros, quatro documentos, PDFs, histórico, edição e exclusão', async ({ page, context }, testInfo) => {
  const problems: string[] = []
  page.on('pageerror', error => problems.push(error.message))
  const suffix = randomUUID().slice(0, 8)
  const studentName = `Estudante QA ${suffix}`
  const matricula = `QA${suffix}`
  const otherMatricula = `QB${suffix}`
  const course = `Curso QA ${suffix}`
  const password = randomUUID()
  const email = `qa-${randomUUID()}@example.com`
  let aluno: { idAluno: number; matricula: string }
  let csrf = ''
  const docs: { tipo: string; id: number; route: string; field: string; value: string; deleteName: string }[] = []
  const fill = async (values: Record<string, string>) => {
    for (const [name, value] of Object.entries(values)) await page.getByLabel(name, { exact: true }).fill(value)
  }
  const send = async (path: string, method: string, data?: unknown) => {
    const response = await context.request.fetch(`/api${path}`, { method, data, headers: { 'X-CSRF-TOKEN': csrf } })
    expect(response.ok(), `${method} ${path}: ${response.status()} ${await response.text()}`).toBeTruthy()
    return response
  }

  await test.step('cria conta e cadastros pela interface', async () => {
    await page.goto('/alunos')
    await page.getByRole('button', { name: 'Criar conta', exact: true }).click()
    await fill({ 'Nome completo': 'Profissional QA fictício', 'E-mail': email, 'Senha': password, 'Confirmar senha': password })
    await page.getByRole('button', { name: 'Cadastrar conta' }).click()
    await expect(page.getByRole('heading', { name: 'Alunos', exact: true })).toBeVisible()
    csrf = (await (await context.request.get('/api/auth/sessao')).json()).csrfToken
    await send('/academico/cursos', 'POST', { nome: course })
    await send('/academico/disciplinas', 'POST', { nome: `Disciplina QA ${suffix}` })
    await page.goto('/alunos/novo')
    await fill({ 'Nome completo *': studentName, 'Matrícula *': matricula })
    await page.getByLabel('Curso *', { exact: true }).selectOption(course)
    await page.getByRole('button', { name: 'Cadastrar aluno', exact: true }).click()
    await expect(page.locator('tbody')).toContainText(studentName)
    aluno = (await (await context.request.get('/api/alunos')).json()).find((a: { matricula: string }) => a.matricula === matricula)
    await send('/alunos', 'POST', { matricula: otherMatricula, nome: `Outro estudante QA ${suffix}`, curso: course, email: null })
  })

  await test.step('registra atendimento e anexo real', async () => {
    await page.goto(`/atendimentos/novo?aluno=${aluno.idAluno}`)
    await fill({ 'Data *': '2026-12-04', 'Hora *': '10:30', 'Observações *': 'Acompanhamento QA integrado.' })
    await page.getByLabel('Documentos', { exact: true }).setInputFiles('tests/fixtures/documento.pdf')
    await page.getByRole('button', { name: 'Registrar atendimento', exact: true }).click()
    await expect(page.locator('.timeline')).toContainText('Acompanhamento QA integrado.')
    const link = page.getByRole('link', { name: 'documento.pdf', exact: true })
    const response = await context.request.get((await link.getAttribute('href'))!)
    expect(response.ok()).toBeTruthy()
    expect((await response.body()).equals(await readFile('tests/fixtures/documento.pdf'))).toBeTruthy()
  })

  await test.step('cria relatório de acompanhamento', async () => {
    await page.goto('/relatorios')
    await page.getByLabel('Aluno *', { exact: true }).selectOption(String(aluno.idAluno))
    await fill({ 'Período letivo *': '2026.2', 'Componente curricular *': 'Disciplina QA', 'Docente *': 'Docente QA', 'Habilidade 1': 'Leitura orientada', 'Parecer conclusivo *': 'Parecer QA integrado.' })
    const saved = page.waitForResponse(r => r.url().endsWith('/api/relatorios') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Salvar relatório', exact: true }).click()
    const response = await saved
    expect(response.status()).toBe(201)
    const id = (await response.json()).id
    docs.push({ tipo: 'relatorio', id, route: '/relatorios', field: 'Parecer conclusivo *', value: 'Parecer QA integrado.', deleteName: 'Excluir relatório' })
    await expect(page.locator('.timeline > li').filter({ hasText: studentName })).toHaveCount(1)
  })

  await test.step('cria PEI', async () => {
    await page.goto(`/pei?matricula=${aluno.matricula}`)
    await fill({ 'Período letivo *': '2026.2', 'Histórico do aluno *': 'Histórico QA integrado.', 'Necessidades educacionais específicas *': 'Apoio visual QA.', 'Afinidade 1': 'Leitura QA.', 'Dificuldades identificadas *': 'Leitura extensa QA.', 'Propostas de adaptação *': 'Materiais acessíveis QA.' })
    await page.getByRole('button', { name: 'Registrar PEI', exact: true }).click()
    await expect(page.locator('.timeline > li')).toHaveCount(1)
    const id = (await (await context.request.get(`/api/aluno/${aluno.matricula}/pei`)).json())[0].id
    docs.push({ tipo: 'pei', id, route: `/pei?matricula=${aluno.matricula}`, field: 'Histórico do aluno *', value: 'Histórico QA integrado.', deleteName: 'Excluir PEI' })
  })

  await test.step('cria PEA', async () => {
    await page.goto(`/pea?matricula=${aluno.matricula}`)
    await fill({ 'Período letivo *': '2026.2', 'Disciplina *': 'Disciplina QA', 'Docente *': 'Docente QA', 'Objetivos adaptados *': 'Objetivos QA.', 'Conteúdos programáticos *': 'Conteúdos QA.', 'Estratégias de ensino *': 'Estratégias QA.', 'Avaliação adaptada *': 'Avaliação QA integrada.' })
    await page.getByRole('button', { name: 'Registrar PEA', exact: true }).click()
    await expect(page.locator('.timeline > li')).toHaveCount(1)
    const id = (await (await context.request.get(`/api/aluno/${aluno.matricula}/pea`)).json())[0].id
    docs.push({ tipo: 'pea', id, route: `/pea?matricula=${aluno.matricula}`, field: 'Avaliação adaptada *', value: 'Avaliação QA integrada.', deleteName: 'Excluir PEA' })
  })

  await test.step('cria plano de ação', async () => {
    await page.goto(`/planos-acao?aluno=${aluno.idAluno}`)
    await fill({ 'Necessidades específicas *': 'Apoio QA.', 'Avanços, dificuldades e potencialidades no percurso educacional *': 'Percurso QA.', 'Principais demandas *': 'Demandas QA.', 'Propostas iniciais de intervenção *': 'Intervenção QA integrada.' })
    await page.getByRole('button', { name: 'Registrar plano de ação', exact: true }).click()
    await expect(page.locator('.timeline > li')).toHaveCount(1)
    const id = (await (await context.request.get(`/api/planos-acao/aluno/${aluno.idAluno}`)).json())[0].idPlano
    docs.push({ tipo: 'plano', id, route: `/planos-acao?aluno=${aluno.idAluno}`, field: 'Propostas iniciais de intervenção *', value: 'Intervenção QA integrada.', deleteName: 'Excluir plano de ação' })
  })

  await test.step('confirma persistência e isolamento no histórico e perfil', async () => {
    await page.goto(`/historico?aluno=${aluno.idAluno}`)
    const documentos = page.getByRole('region', { name: 'Documentos no histórico' })
    await expect(documentos.getByRole('link', { name: 'Abrir em PDF' })).toHaveCount(5)
    await page.reload()
    await expect(documentos.getByRole('link', { name: 'Abrir em PDF' })).toHaveCount(5)
    await page.getByLabel('Selecione um aluno').selectOption({ label: `Outro estudante QA ${suffix} · ${otherMatricula}` })
    await expect(documentos.getByText('Nenhum documento registrado', { exact: true })).toBeVisible()
    await page.goto(`/alunos/${aluno.idAluno}`)
    await expect(page.getByRole('heading', { name: studentName, exact: true })).toBeVisible()
    await expect(page.getByRole('article')).toHaveCount(5)
  })

  for (const tipo of ['relatorio', 'pei', 'pea', 'plano']) {
    await test.step(`renderiza, baixa e habilita impressão do PDF ${tipo}`, async () => {
      const doc = docs.find(d => d.tipo === tipo)!
      const pdfPage = await context.newPage()
      pdfPage.on('pageerror', error => problems.push(error.message))
      await pdfPage.goto(`/documentos/${tipo}/${doc.id}/pdf`)
      await expect(pdfPage.getByRole('button', { name: 'Imprimir', exact: true })).toBeEnabled({ timeout: 95000 })
      const count = await pdfPage.locator('.pdf-sheet').count()
      expect(count).toBeGreaterThan(0)
      await expect(pdfPage.locator('.pdf-sheet[aria-busy="true"]')).toHaveCount(0)
      expect(await pdfPage.locator('.pdf-sheet .sr-only').allTextContents()).toEqual(expect.arrayContaining([expect.stringContaining(studentName)]))
      const download = pdfPage.waitForEvent('download')
      await pdfPage.getByRole('link', { name: 'Baixar PDF', exact: true }).click()
      const downloaded = await download
      const path = await downloaded.path()
      const bytes = await readFile(path!)
      expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
      expect(bytes.length).toBeGreaterThan(10000)
      await downloaded.saveAs(testInfo.outputPath(`${tipo}.pdf`))
      await pdfPage.pdf({ path: testInfo.outputPath(`${tipo}-impressao.pdf`), format: 'A4', printBackground: true, preferCSSPageSize: true })
      await pdfPage.locator('.pdf-sheet').first().screenshot({ path: testInfo.outputPath(`${tipo}.png`) })
      await pdfPage.setViewportSize({ width: 390, height: 844 })
      expect(await pdfPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
      await pdfPage.close()
    })
  }

  await test.step('edita os quatro documentos pela interface e confere na API', async () => {
    for (const doc of docs) {
      await page.goto(`${doc.route}${doc.route.includes('?') ? '&' : '?'}editar=${doc.id}`)
      await expect(page.getByLabel(doc.field, { exact: true })).toHaveValue(doc.value)
      await page.getByLabel(doc.field, { exact: true }).fill(`${doc.value} Atualizado.`)
      const updated = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().includes('/api/'))
      await page.getByRole('button', { name: 'Salvar alterações', exact: true }).click()
      expect((await updated).ok()).toBeTruthy()
      await page.reload()
      const rows = doc.tipo === 'relatorio' ? page.locator('.timeline > li').filter({ hasText: studentName }) : page.locator('.timeline > li')
      await rows.getByRole('button', { name: 'Ver detalhes', exact: true }).click()
      await expect(rows).toContainText(`${doc.value} Atualizado.`)
    }
  })

  await test.step('edita atendimento e aluno, desativa e reativa o cadastro', async () => {
    await page.goto(`/historico?aluno=${aluno.idAluno}`)
    await page.getByRole('button', { name: 'Editar atendimento', exact: true }).click()
    const form = page.getByRole('dialog', { name: 'Editar atendimento' })
    await form.getByLabel('Observações *', { exact: true }).fill('Atendimento QA atualizado.')
    await form.getByRole('button', { name: 'Salvar alterações', exact: true }).click()
    await expect(page.locator('.timeline .observations')).toHaveText('Atendimento QA atualizado.')
    await page.reload()
    await expect(page.locator('.timeline .observations')).toHaveText('Atendimento QA atualizado.')
    await page.goto('/alunos')
    await page.getByRole('button', { name: `Editar ${studentName}`, exact: true }).click()
    const studentForm = page.getByRole('dialog', { name: 'Editar aluno' })
    const novaMatricula = `QR${suffix}`
    await studentForm.getByLabel('Matrícula', { exact: true }).fill(novaMatricula)
    await studentForm.getByLabel('E-mail', { exact: true }).fill(`aluno-${suffix}@example.com`)
    await studentForm.getByRole('button', { name: 'Salvar alterações', exact: true }).click()
    await expect(studentForm).toHaveCount(0)
    expect((await (await context.request.get(`/api/aluno/${novaMatricula}/pei`)).json())).toHaveLength(1)
    expect((await (await context.request.get(`/api/aluno/${novaMatricula}/pea`)).json())).toHaveLength(1)
    for (const doc of docs) doc.route = doc.route.replace(aluno.matricula, novaMatricula)
    aluno.matricula = novaMatricula
    page.on('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: `Desativar ${studentName}`, exact: true }).click()
    await expect(page.getByRole('button', { name: `Reativar ${studentName}`, exact: true })).toBeVisible()
    await page.getByRole('button', { name: `Reativar ${studentName}`, exact: true }).click()
    await expect(page.getByRole('button', { name: `Desativar ${studentName}`, exact: true })).toBeVisible()
  })

  await test.step('verifica layout das páginas no celular e desktop', async () => {
    for (const width of [390, 1366]) {
      await page.setViewportSize({ width, height: 900 })
      for (const route of ['/alunos', `/alunos/${aluno.idAluno}`, `/historico?aluno=${aluno.idAluno}`, ...docs.map(d => d.route), '/cadastros-academicos', '/acesso']) {
        await page.goto(route)
        await expect(page.locator('main')).toBeVisible()
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), { message: `${route} em ${width}px` }).toBeTruthy()
      }
    }
  })

  await test.step('exclui os documentos fictícios e verifica histórico', async () => {
    for (const doc of docs) {
      await page.goto(doc.route)
      const rows = doc.tipo === 'relatorio' ? page.locator('.timeline > li').filter({ hasText: studentName }) : page.locator('.timeline > li')
      await rows.getByRole('button', { name: 'Ver detalhes', exact: true }).click()
      const deleted = page.waitForResponse(r => r.request().method() === 'DELETE' && r.url().includes('/api/'))
      await rows.getByRole('button', { name: doc.deleteName, exact: true }).click()
      expect((await deleted).ok()).toBeTruthy()
      await expect(rows).toHaveCount(0)
    }
    await page.goto(`/historico?aluno=${aluno.idAluno}`)
    await expect(page.getByRole('region', { name: 'Documentos no histórico' }).getByRole('listitem')).toHaveCount(1)
    await page.getByRole('button', { name: 'Excluir atendimento', exact: true }).click()
    await expect(page.getByText('Ainda não há atendimentos para este aluno', { exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Documentos no histórico' }).getByText('Nenhum documento registrado', { exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('region', { name: 'Documentos no histórico' }).getByText('Nenhum documento registrado', { exact: true })).toBeVisible()
  })

  await test.step('logout invalida a sessão real', async () => {
    await page.getByRole('button', { name: 'Sair da conta', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible()
    expect((await context.request.get('/api/alunos')).status()).toBe(401)
    expect(problems).toEqual([])
  })
})
