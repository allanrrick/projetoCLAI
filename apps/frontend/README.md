# Frontend CLAI

Interface em React + TypeScript + Vite para o acompanhamento de alunos da CLAI do IFPB Campus Cajazeiras. Código em `apps/frontend`, integrado ao backend Spring Boot em `apps/backend`.

## Executar

Requer Node.js 20.19+ ou 22.12+ e npm.

Para executar com o backend (`apps/backend` na porta 8080):

```bash
cd apps/frontend
cp .env.example .env
npm ci
npm run dev
```

Para executar apenas a demonstração em memória (sem backend):

```bash
cd apps/frontend
npm ci
npm run dev:demo
```

Abra http://127.0.0.1:5173. No modo normal (`npm run dev`), o frontend utiliza os endpoints reais do backend (`/auth`, `/alunos` e `/atendimentos`).

## Telas e issues atendidas

| Issue                                                      | Funcionalidade implementada e integrada                                                                                   |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [#8](https://github.com/allanrrick/projetoCLAI/issues/8)   | Formulário de cadastro de alunos com matrícula, nome, e-mail opcional e curso, integrado a `POST /alunos` e `GET /alunos` |
| [#14](https://github.com/allanrrick/projetoCLAI/issues/14) | Formulário de registro de atendimentos com aluno, data, hora, observações e anexo, integrado a `POST /atendimentos`       |
| [#15](https://github.com/allanrrick/projetoCLAI/issues/15) | Validação de campos obrigatórios, associação com aluno e anexos no registro de atendimentos                               |
| [#17](https://github.com/allanrrick/projetoCLAI/issues/17) | Consulta do histórico de atendimentos por aluno integrada a `GET /atendimentos/{matricula}`                               |
| [#18](https://github.com/allanrrick/projetoCLAI/issues/18) | Exibição do histórico de atendimentos em ordem cronológica e tratamento de estado vazio                                   |
| [#19](https://github.com/allanrrick/projetoCLAI/issues/19) | Busca textual (observações, profissional e anexos) e filtros por período no histórico                                     |
| [#20](https://github.com/allanrrick/projetoCLAI/issues/20) | Testes de consulta, ordenação, busca, filtros e estado vazio do histórico                                                 |
| [#21](https://github.com/allanrrick/projetoCLAI/issues/21) | Fluxo de autenticação (`POST /auth/login`, `GET /auth/sessao`, `POST /auth/logout`)                                       |
| [#22](https://github.com/allanrrick/projetoCLAI/issues/22) | Fluxo e formulário de cadastro de usuários (`POST /auth/cadastro`) com validação e perfis de acesso                       |
| [#23](https://github.com/allanrrick/projetoCLAI/issues/23) | Definição e verificação de permissões por perfil (`PROFISSIONAL_CLAI` e `ASSISTENTE`)                                     |
| [#24](https://github.com/allanrrick/projetoCLAI/issues/24) | Controle de exibição de menus, rotas e ações conforme permissões da sessão e tratamento de 401/403                        |
| [#25](https://github.com/allanrrick/projetoCLAI/issues/25) | Restrição do registro e consulta de atendimentos a usuários autorizados                                                   |
| [#26](https://github.com/allanrrick/projetoCLAI/issues/26) | Suíte de testes cobrindo autenticação, cadastro de usuários, permissões e proteção dos atendimentos                       |

## Contratos da API Integrados

Todas as chamadas partem de `VITE_API_BASE_URL` (padrão `/api`), usam cookies de sessão (`credentials: include`), enviam `X-CSRF-TOKEN` em operações de escrita e têm timeout de 15 segundos. Em desenvolvimento, o Vite encaminha `/api/*` para `API_TARGET` (padrão `http://localhost:8080`).

### Autenticação e Usuários (`/auth`)

- `POST /auth/cadastro`: recebe `{ nome, email, senha, perfil }`, cria o usuário com senha protegida por hash PBKDF2 (`PBKDF2WithHmacSHA256`), inicia a sessão e retorna `SessaoDTO` (`201 Created`).
- `POST /auth/login`: recebe `{ email, senha }`, valida credenciais e estabelece sessão (`200 OK`).
- `GET /auth/sessao`: retorna a sessão ativa com `nome`, `email`, `perfil`, `permissoes`, `csrfToken` e `csrfHeaderName` (`200 OK` ou `401 Unauthorized`).
- `POST /auth/logout`: encerra a sessão (`204 No Content`).

### Alunos (`/alunos`)

- `GET /alunos`: lista alunos cadastrados (requer `alunos:consultar`).
- `GET /alunos/{id}`: consulta aluno por ID (requer `alunos:consultar`).
- `POST /alunos`: cadastra aluno com `matricula`, `nome`, `email` e `curso` (requer `alunos:cadastrar`).

### Atendimentos (`/atendimentos`)

- `POST /atendimentos`: recebe `multipart/form-data` com `matricula`, `data`, `hora`, `observacoes` e `documento` opcional (requer `atendimentos:cadastrar`).
- `GET /atendimentos/{matricula}`: retorna páginas do histórico quando `page` é informado (ou a lista legada sem esse parâmetro) (requer `atendimentos:consultar`).
- `GET /atendimentos/documentos/{nomeFicheiro}`: realiza o download do documento anexado (requer `atendimentos:consultar`).

#### Consulta paginada do histórico

A interface usa `GET /atendimentos/{matricula}?page=0&size=20`. `page` começa em zero; `size` aceita de 1 a 100. A filtragem, ordenação e paginação acontecem no banco, antes de devolver os registros.

| Parâmetro       | Comportamento                                                                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `q`             | Busca em observações, profissional e nome do anexo, sem diferenciar maiúsculas ou acentos. Diretório e prefixo UUID não entram na busca. |
| `inicio`, `fim` | Datas ISO `yyyy-MM-dd`, inclusivas; podem ser combinadas ou usadas isoladamente.                                                         |
| `ordem`         | `asc` ou `desc` (padrão), por data, hora e ID como desempate estável.                                                                    |
| `page`, `size`  | Página e tamanho da consulta limitada no servidor.                                                                                       |

```http
GET /atendimentos/API001?page=0&size=20&q=orientacao&inicio=2026-10-01&fim=2026-10-31&ordem=asc
```

```json
{
  "content": [
    {
      "id": 42,
      "data": "2026-10-15",
      "hora": "09:30",
      "observacoes": "Orientação sobre recursos de acessibilidade.",
      "profissional": "Profissional CLAI",
      "documentoUrl": null
    }
  ],
  "number": 0,
  "size": 20,
  "totalElements": 1,
  "last": true
}
```

Histórico vazio: `content: []`, `totalElements: 0`, `last: true`. Matrícula inexistente retorna `404`; parâmetros inválidos retornam `400`; ausência de sessão retorna `401`; perfil sem permissão retorna `403`. Para compatibilidade com clientes antigos, omitir `page` ainda devolve a lista anterior. A interface sempre solicita páginas.

A timeline exibe as observações desde o primeiro atendimento. “Carregar mais atendimentos” acrescenta páginas sem duplicação; erros preservam os registros já exibidos e permitem repetir a página. A busca aguarda 300 ms após a digitação. Trocar aluno, filtros ou ordenação reinicia na primeira página e cancela requisições antigas.

### Perfil, relatórios e PDF

- `/alunos/:id`: perfil com dados cadastrais, indicadores, documentos e atalhos para atendimento, relatório, PEI, PEA e plano de ação, já vinculados ao aluno.
- `GET /documentos/aluno/{id}`: dados do perfil, total de atendimentos, total de documentos e links dos documentos/anexos. Requer `atendimentos:consultar`.
- `POST /relatorios/{id}/documentos`: envio multipart no campo `documentos`; até 5 PDF, PNG ou JPEG de 10 MB cada por envio. Requer sessão, `atendimentos:cadastrar` e CSRF. O servidor valida extensão, assinatura e tamanho.
- `GET /relatorios/{id}/documentos/{documentoId}`: download; verifica se o documento pertence ao relatório solicitado.
- `GET /documentos/{tipo}/{id}/pdf`: exporta relatório (`relatorio`), PEI (`pei`), PEA (`pea`), plano (`plano`) e atendimento (`atendimento`). Também converte anexos de imagem (`anexo-relatorio`, `anexo-atendimento`) para PDF; anexos PDF são preservados. Requer permissão de consulta correspondente.

Os PDFs incluem identificação e conteúdo do documento, texto em português, quebra de linhas e múltiplas páginas. Os downloads usam a sessão atual. Anexos permanecem associados ao relatório e aparecem novamente após recarregar. A demonstração guarda anexos somente em memória; exportação PDF requer conexão ao backend.

Para executar em outra origem, configure `ALLOWED_ORIGINS` no backend com os endereços da interface, separados por vírgula. No compose, a lista acompanha automaticamente `FRONTEND_PORT`.

## Validação

Na primeira execução dos testes de navegador, instale o Chromium com `npx playwright install chromium`.

```bash
npm run build
npm run lint
npm run format:check
npm run test:e2e
```

Os testes de demonstração usam a porta 5175 e os testes com respostas simuladas usam 5174. Ambos iniciam seus próprios servidores; a aplicação normal da porta 5173 permanece disponível. A execução padrão usa um worker para evitar disputa de recursos durante carregamentos e conversões de PDF.

Os testes de integração do backend usam H2 em memória com Flyway ativo. Para repetir a suíte em PostgreSQL 17, use `-Ppostgres-tests` e as variáveis descritas no [README principal](../../README.md). Desenvolvimento e produção continuam usando PostgreSQL.

### Fluxo com backend e PostgreSQL reais

Crie um banco fictício separado, como `clai_e2e`, na instância PostgreSQL de testes da porta 55432. Inicie uma segunda instância do backend na porta 8081 com o perfil `dev`, `DB_HOST=127.0.0.1`, `DB_PORT=55432`, `DB_NAME=clai_e2e` e as credenciais dessa instância local. Use `--spring.flyway.locations=classpath:db/migration` para aplicar somente as migrações comuns, sem usuários de demonstração. Mantenha `ddl-auto=validate` e o Flyway ativo. Configure também `LIBREOFFICE_PATH` quando o conversor não estiver no PATH.

Em outro terminal PowerShell, na pasta `apps/frontend`:

```powershell
$env:CLAI_E2E_API_TARGET = 'http://127.0.0.1:8081'
npm run test:e2e:real
```

Esse teste não simula a API. Cria contas e alunos fictícios com identificadores únicos, registra atendimento e anexo, cria/edita/exclui os quatro documentos, verifica histórico e isolamento entre alunos, renderiza e baixa os PDFs, gera arquivos de impressão e testa layout móvel, edição de matrícula com PEI/PEA, desativação, reativação e logout. Não use o banco compartilhado da equipe. A configuração aceita somente um backend local na porta 8081; os arquivos gerados ficam em `test-results`, fora do Git.
