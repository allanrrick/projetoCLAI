# Projeto CLAI

Sistema acadêmico da Coordenação Local de Acessibilidade e Inclusão do IFPB — Campus Cajazeiras.

A aplicação reúne alunos, atendimentos e histórico paginado, relatórios de acompanhamento com anexos para assinatura, PEI, PEA e planos de ação. O perfil do aluno centraliza documentos, indicadores e atalhos para criar novos registros. Os documentos estruturados e os atendimentos podem ser exportados em PDF.

## Execução local com Docker

Pré-requisitos: Git, Docker Engine/Desktop em execução e Docker Compose v2 (`docker compose version`). A stack usa PostgreSQL **17**, Java **21** e Node **22**; não é preciso instalá-los no computador quando se usa Docker.

```bash
git clone https://github.com/allanrrick/projetoCLAI.git
cd projetoCLAI/apps/backend
docker compose up --build -d
```

O compose local já define os valores de desenvolvimento. **Não é necessário criar `.env`**. O backend usa explicitamente o perfil `dev`, conecta ao serviço `postgres:5432` e espera o healthcheck do banco. O frontend usa o proxy `/api` para acessar o backend, inclusive dentro dos containers.

- Interface: **http://localhost:5173** (HTTP).
- API: http://localhost:8080.
- PostgreSQL local: `localhost:5433`, banco `claiDB`, usuário `clai`, senha `clai-dev-only`.
- Profissional de demonstração: `coordenacao@clai.ifpb.edu.br` / `clai123456`.
- Conta somente de consulta: `consulta@clai.ifpb.edu.br` / `clai123456`.

As credenciais acima são exclusivas de desenvolvimento. O seed SQL fica em `db/dev` e é carregado somente no perfil `dev`. Não há inicializador automático de usuários em produção.

```bash
docker compose logs -f backend
docker compose ps
docker compose down
```

`down` preserva banco e anexos. O volume `postgres17_data` armazena o banco; `uploads_data` armazena os arquivos. `UPLOAD_DIR` configura a pasta no backend. O limite é de 10 MB por arquivo; os anexos dos relatórios aceitam até 5 PDF/PNG/JPEG por envio, validados também no servidor.

Caso as portas estejam ocupadas, ajuste apenas para esse comando:

```bash
BACKEND_PORT=8081 FRONTEND_PORT=5175 DB_LOCAL_PORT=5434 docker compose up --build -d
```

Versões antigas do compose usavam PostgreSQL 16. O volume de 17 tem um nome diferente para não abrir arquivos de 16 com outra versão. Para aproveitar dados existentes, faça `pg_dump` no banco antigo e restaure em 17 antes de iniciar a aplicação. Não apague o volume antigo sem validar a cópia. Preserve também os anexos antigos antes de recriar containers. Com o novo backend criado, restaure os arquivos na pasta montada, mantendo seus nomes:

```bash
docker compose cp ./backup-uploads/. backend:/app/uploads/
```

## Execução local sem containers da aplicação

Instale Java 21, Node 22.12+ e PostgreSQL 17 (ou suba apenas o banco com o compose).

A exportação dos quatro modelos de documentos usa os DOCX originais e requer LibreOffice Writer. O Dockerfile já inclui o conversor. Na execução nativa, `LIBREOFFICE_PATH` pode apontar para um executável local, apenas no terminal que inicia o backend. No Windows, use `soffice.com`. Não é necessário alterar o PATH global. Veja [os modelos e a conversão](apps/backend/src/main/resources/docx-templates/README.md).

```bash
cd apps/backend
docker compose up -d postgres
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

Em outro terminal:

```bash
cd apps/frontend
npm ci
npm run dev
```

O Vite encaminha `/api` para `http://localhost:8080`. Para outro endereço de backend, use `API_TARGET=http://localhost:8081 npm run dev`. As variáveis do processo têm precedência sobre os valores do perfil; Maven/Java não carregam `.env` automaticamente.

## Banco, perfis e produção

Não há perfil padrão. Selecione **dev** ou **prd** explicitamente. Flyway aplica as migrações versionadas e o Hibernate apenas valida o schema (`ddl-auto=validate`). A sessão de persistência não permanece aberta durante a resposta HTTP (`open-in-view=false`). SQL de diagnóstico é exibido apenas em dev; SSL é exigido na URL de prd.

As migrações V1–V7 já publicadas foram preservadas. V7 converte datas/horas para `DATE`/`TIME`, uniformiza nomes de tabelas no plural, cria o índice para paginação, o campo de busca e a tabela de anexos. V8 permite editar a matrícula mantendo os vínculos do PEI, PEA e afinidades, sem recriar documentos ou alterar seus identificadores. Datas inválidas preexistentes devem ser corrigidas antes da atualização; a migração falha sem apagar registros. Não edite migrações já aplicadas nem use `flyway repair` para esconder diferenças. O script [verificar-atualizacao-postgres.sql](scripts/verificar-atualizacao-postgres.sql) oferece um diagnóstico somente de leitura para bancos com histórico do Flyway. Bancos antigos sem esse histórico precisam de uma avaliação específica; o projeto não habilita baseline automático.

Para produção, copie `apps/backend/.env.example` para um arquivo privado ou configure as mesmas variáveis no serviço de hospedagem. O exemplo contém as variáveis de **produção**, sem segredos reais. O `.env` não é versionado. No shell Bash, carregue apenas o arquivo criado e conferido por você:

```bash
cd apps/backend
set -a
source .env
set +a
./mvnw clean package
java -jar target/projetoCLAI-0.0.1-SNAPSHOT.jar
```

O banco de produção precisa aceitar SSL; configure HTTPS no proxy da aplicação, pois o cookie de sessão em prd exige conexão segura. Configure `ALLOWED_ORIGINS` com os endereços HTTPS da interface, separados por vírgula, e monte armazenamento persistente no caminho `UPLOAD_DIR`. O compose fornecido é destinado ao ambiente local.

### Primeiro usuário de produção

Depois de aplicar as migrações em prd, use Python 3 e o cliente `psql` com acesso ao banco. Informe conexão via `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGSSLMODE=require` e `.pgpass` (ou autenticação interativa do PostgreSQL). Na raiz do repositório:

```bash
python3 scripts/criar-primeiro-usuario.py --nome 'Coordenação CLAI' --email 'coordenacao@sua-instituicao.edu.br'
```

O script solicita a senha sem exibi-la, gera o hash compatível com a aplicação e só cria uma conta se a tabela estiver vazia. Não altera contas existentes. Também aceita `--container NOME` para executar `psql` em um container local; nesse caso configure `PGUSER` e `PGDATABASE`.

A restrição do cadastro público e a adoção do Spring Security permanecem para a etapa futura orientada pelo professor na [avaliação #52](https://github.com/allanrrick/projetoCLAI/issues/52). O planejamento está em [docs/planejamento-seguranca-usuarios.md](docs/planejamento-seguranca-usuarios.md).

## Demonstração e validação

```bash
cd apps/frontend
npm ci
npm run dev:demo
```

A demonstração usa dados fictícios em memória. Alterações e anexos desaparecem ao recarregar. Exportar PDF exige o backend conectado.

```bash
# Na raiz
./apps/backend/mvnw -f apps/backend/pom.xml test
cd apps/frontend
npm run build
npm run lint
npx playwright install chromium
npm run test:e2e
```

O comando de backend padrão mantém H2 em memória, agora com Flyway ativo e Hibernate em `validate`. A versão H2 2.5.252 corrige a falha de `CHECK` entre conexões presente em 2.4.240. H2 continua restrito ao escopo de testes; desenvolvimento e produção usam PostgreSQL.

Para executar a mesma suíte de integração no PostgreSQL 17, use uma instância local descartável, separada do banco da equipe. As três variáveis abaixo são obrigatórias. No PowerShell:

```powershell
$qaCredencial = Get-Credential -UserName clai_test -Message 'Credenciais do PostgreSQL isolado'
$env:CLAI_TEST_POSTGRES_URL = 'jdbc:postgresql://127.0.0.1:55432/postgres'
$env:CLAI_TEST_POSTGRES_USER = $qaCredencial.UserName
$env:CLAI_TEST_POSTGRES_PASSWORD = $qaCredencial.GetNetworkCredential().Password
cd apps/backend
.\mvnw.cmd -Ppostgres-tests test
```

Se Docker já estiver disponível, o arquivo `apps/backend/compose.test.yaml` cria somente o PostgreSQL de testes, sem reutilizar volumes do ambiente normal. Na raiz do repositório, após configurar as variáveis:

```powershell
docker compose -f apps/backend/compose.test.yaml -p clai-tests up -d --wait
# Execute os testes; ao terminar:
docker compose -f apps/backend/compose.test.yaml -p clai-tests down
```

O cluster desse compose é descartável e contém apenas dados fictícios. O perfil `postgres-tests` cria bancos `clai_test_<identificador>`, aplica as migrações reais, valida o schema com Hibernate e remove somente seus próprios bancos ao encerrar. A conexão administrativa deve apontar para `/postgres` em loopback e ter permissão `CREATEDB`; URLs remotas e o banco normal `claiDB` são recusados. O perfil executa os testes de cadastro, permissões, histórico, anexos e PDFs no PostgreSQL, além de validar banco vazio, atualização de V6 e V7, restrições, checksums, reaplicação e rollback sem perda de dados. Nenhuma credencial ou executável é versionado.

Os quatro modelos PDF precisam de LibreOffice, conforme a configuração de `LIBREOFFICE_PATH` acima. Sem ele, os testes de conversão falham; não são ignorados para produzir um resultado positivo. Detalhes do frontend estão em [apps/frontend/README.md](apps/frontend/README.md) e o fluxo de contribuição em [CONTRIBUTING.md](CONTRIBUTING.md).

## Equipe

Pedro Rennan, Allan Rick, Jhean Lucas, Rhamede Maciel e Nicolas Emídio.
