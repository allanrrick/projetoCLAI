import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import {
  ArrowRight,
  BookOpenCheck,
  ChevronDown,
  ClipboardCheck,
  ClipboardPlus,
  FileCheck2,
  FileSpreadsheet,
  FolderOpen,
  GraduationCap,
  HeartHandshake,
  History,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import { api, ApiError, isDemo } from './lib/api'
import { initials } from './lib/format'
import type { Permission, Session } from './types'
import { Auth, useAuth } from './context'
import { Empty, Loading, Notice, PageTitle } from './components/common'
import { PerfilAluno } from './pages/PerfilAluno'
import { Alunos } from './pages/Alunos'
import { CadastroAluno } from './pages/CadastroAluno'
import { CadastrosAcademicos } from './pages/CadastrosAcademicos'
import { AtendimentoForm } from './pages/AtendimentoForm'
import { Historico } from './pages/Historico'
import { PeaPage } from './pages/PeaPage'
import { PeiPage } from './pages/PeiPage'
import { PlanosAcaoPage } from './pages/PlanosAcaoPage'
import { Relatorios } from './pages/Relatorios'
import './App.css'

const DocumentoPdf = lazy(() => import('./pages/DocumentoPdf.tsx'))

function Logo() {
  return (
      <span className="logo">
      <span className="logo-symbol">
        <HeartHandshake size={25} strokeWidth={1.8} />
      </span>
      <span>
        CLAI<span className="logo-caption">CUIDADO QUE CONECTA</span>
      </span>
    </span>
  )
}

function Guard({
                 permission,
                 children,
               }: {
  permission: Permission
  children: ReactNode
}) {
  const { can } = useAuth()
  return can(permission) ? (
      children
  ) : (
      <>
        <PageTitle
            eyebrow="Acesso"
            title="Acesso restrito"
            description="Esta funcionalidade não está disponível para o seu perfil."
        />
        <Empty title="Você não tem permissão para acessar esta página">
          Entre em contato com a coordenação caso precise deste acesso.
        </Empty>
      </>
  )
}

function Acesso() {
  const { session } = useAuth()
  const labels: Record<Permission, string> = {
    'alunos:consultar': 'Consultar alunos',
    'alunos:cadastrar': 'Cadastrar alunos',
    'alunos:editar': 'Editar dados dos alunos',
    'alunos:desativar': 'Desativar alunos',
    'atendimentos:consultar': 'Consultar o histórico de atendimentos',
    'atendimentos:cadastrar': 'Registrar atendimentos',
    'planos:consultar': 'Consultar planos de ação da CLAI',
    'planos:cadastrar': 'Registrar planos de ação da CLAI',
  }
  return (
      <>
        <PageTitle
            eyebrow="Minha conta"
            title="Seu acesso"
            description="Confira as funcionalidades disponíveis para a sua conta."
        />
        <section className="panel account-panel">
          <span className="avatar large">{initials(session.nome)}</span>
          <h2>{session.nome}</h2>
          <p className="muted">{session.email}</p>
          <hr />
          <h3>Permissões da conta</h3>
          <ul className="permission-list">
            {session.permissoes
                .filter((p) => Object.hasOwn(labels, p))
                .map((p) => (
                    <li key={p}>
                      <ShieldCheck size={18} />
                      {labels[p]}
                    </li>
                ))}
          </ul>
          {session.permissoes.length === 0 && (
              <p>Nenhuma funcionalidade foi liberada para esta conta.</p>
          )}
        </section>
      </>
  )
}

function Layout() {
  const { session, can, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [docsOpen, setDocsOpen] = useState(false)
  const [compact, setCompact] = useState(
      () => window.matchMedia('(max-width: 800px)').matches,
  )
  const [error, setError] = useState('')
  const [leaving, setLeaving] = useState(false)
  const location = useLocation()

  useEffect(() => {
    const media = window.matchMedia('(max-width: 800px)')
    const update = (event: MediaQueryListEvent) => setCompact(event.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const primaryLinks = [
    {
      to: '/cadastros-academicos',
      label: 'Cadastros acadêmicos',
      icon: GraduationCap,
      permission: 'alunos:consultar',
    },
    {
      to: '/alunos',
      label: 'Alunos',
      icon: Users,
      permission: 'alunos:consultar',
    },
  ] as const

  const secondaryLinks = [
    {
      to: '/atendimentos/novo',
      label: 'Novo atendimento',
      icon: ClipboardPlus,
      permission: 'atendimentos:cadastrar',
    },
    {
      to: '/historico',
      label: 'Histórico',
      icon: History,
      permission: 'atendimentos:consultar',
    },
    {
      to: '/relatorios',
      label: 'Relatórios',
      icon: FileCheck2,
      permission: 'atendimentos:cadastrar',
    },
    {
      to: '/pei',
      label: 'PEI',
      icon: BookOpenCheck,
      permission: 'atendimentos:cadastrar',
    },
    {
      to: '/pea',
      label: 'PEA',
      icon: FileSpreadsheet,
      permission: 'atendimentos:cadastrar',
    },
    {
      to: '/planos-acao',
      label: 'Planos de ação',
      icon: ClipboardCheck,
      permission: 'planos:consultar',
    },
  ] as const

  const visibleSecondaryLinks = secondaryLinks.filter(
      (link) =>
          can(link.permission) &&
          (link.permission.startsWith('alunos:') || can('alunos:consultar')),
  )

  const isSecondaryActive = visibleSecondaryLinks.some((link) =>
      location.pathname.startsWith(link.to),
  )

  const section = location.pathname.startsWith('/cadastros-academicos')
      ? 'Cadastros acadêmicos'
      : location.pathname.startsWith('/historico')
          ? 'Histórico'
          : location.pathname.startsWith('/planos-acao')
              ? 'Planos de ação'
              : location.pathname.startsWith('/relatorios')
                  ? 'Relatórios'
                  : location.pathname.startsWith('/pei')
                      ? 'PEI'
                      : location.pathname.startsWith('/pea')
                          ? 'PEA'
                          : location.pathname.startsWith('/atendimentos')
                              ? 'Atendimentos'
                              : location.pathname.startsWith('/acesso')
                                  ? 'Minha conta'
                                  : 'Alunos'

  useEffect(() => {
    document.title = `${section} · CLAI`
    document.getElementById('main-content')?.focus()
  }, [location.pathname, section])

  async function leave() {
    setLeaving(true)
    setError('')
    try {
      await logout()
    } catch (reason) {
      setError(
          reason instanceof Error ? reason.message : 'Não foi possível sair.',
      )
    } finally {
      setLeaving(false)
    }
  }

  return (
      <div className="app-shell">
        <a className="skip-link" href="#main-content">
          Pular para o conteúdo
        </a>
        {menuOpen && (
            <button
                className="nav-backdrop"
                aria-label="Fechar navegação"
                onClick={() => setMenuOpen(false)}
            />
        )}
        <aside
            id="main-navigation"
            inert={compact && !menuOpen}
            className={`sidebar ${menuOpen ? 'open' : ''}`}
            aria-label="Navegação principal"
            onClickCapture={(event) => {
              if ((event.target as Element).closest('a')) setMenuOpen(false)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setMenuOpen(false)
            }}
        >
          <Link to="/" className="brand-link" aria-label="CLAI — início">
            <Logo />
          </Link>
          <div className="workspace-label">
          <span className="campus-mark">
            <GraduationCap size={18} />
          </span>
            <div>
              Campus Cajazeiras<small>Coordenação de Acessibilidade</small>
            </div>
          </div>
          <p className="nav-label">ACOMPANHAMENTO</p>
          <nav>
            {primaryLinks
                .filter((link) => can(link.permission))
                .map(({ to, label, icon: Icon }) => (
                    <NavLink to={to} key={to}>
                      <Icon size={19} />
                      {label}
                      <span className="nav-dot" />
                    </NavLink>
                ))}

            {visibleSecondaryLinks.length > 0 && (
                <div style={{ marginTop: '0.25rem' }}>
                  <button
                      type="button"
                      className={`account-link${isSecondaryActive ? ' active' : ''}`}
                      aria-expanded={docsOpen || isSecondaryActive}
                      onClick={() => setDocsOpen((prev) => !prev)}
                      style={{
                        width: '100%',
                        justifyContent: 'space-between',
                        background: isSecondaryActive ? 'rgba(22, 101, 52, 0.08)' : 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        font: 'inherit',
                        padding: '0.7rem 0.9rem',
                        borderRadius: '12px',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                  >
                <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.75rem',
                    }}
                >
                  <FolderOpen size={19} />
                  Registros
                </span>
                    <ChevronDown
                        size={16}
                        style={{
                          transform:
                              docsOpen || isSecondaryActive ? 'rotate(180deg)' : 'none',
                          transition: 'transform 0.15s ease',
                        }}
                    />
                  </button>

                  {(docsOpen || isSecondaryActive) && (
                      <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.15rem',
                            paddingLeft: '0.75rem',
                            marginTop: '0.25rem',
                            borderLeft: '1px solid rgba(15, 23, 42, 0.08)',
                            marginLeft: '1.1rem',
                          }}
                      >
                        {visibleSecondaryLinks.map(({ to, label, icon: Icon }) => (
                            <NavLink to={to} key={to}>
                              <Icon size={17} />
                              {label}
                              <span className="nav-dot" />
                            </NavLink>
                        ))}
                      </div>
                  )}
                </div>
            )}
          </nav>
          <div className="sidebar-bottom">
            <NavLink className="account-link" to="/acesso">
              <ShieldCheck size={19} />
              Meu acesso
            </NavLink>
            <button className="logout" onClick={leave} disabled={leaving}>
              <LogOut size={18} />
              {leaving ? 'Saindo…' : 'Sair da conta'}
            </button>
          </div>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <div className="breadcrumb">
              <button
                  className="icon-button mobile-menu"
                  onClick={() => setMenuOpen(!menuOpen)}
                  aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
                  aria-expanded={menuOpen}
                  aria-controls="main-navigation"
              >
                {menuOpen ? <X size={21} /> : <Menu size={21} />}
              </button>
              <span>Espaço de acompanhamento</span>
              <span className="crumb-slash">/</span>
              <strong>{section}</strong>
            </div>
            <Link to="/acesso" className="user-profile">
            <span className="user-name">
              {session.nome}
              <small>{isDemo ? 'Conta de demonstração' : 'Minha conta'}</small>
            </span>
              <span className="avatar">{initials(session.nome)}</span>
            </Link>
          </header>
          {isDemo && (
              <div className="demo-banner">
                Demonstração com dados fictícios. As alterações duram até recarregar
                a página. Não insira dados reais.
              </div>
          )}
          <main id="main-content" tabIndex={-1}>
            {error && <Notice>{error}</Notice>}
            <Routes>
              <Route
                  path="/"
                  element={
                    <Navigate
                        to={can('alunos:consultar') ? '/alunos' : '/acesso'}
                        replace
                    />
                  }
              />
              <Route
                  path="/alunos"
                  element={
                    <Guard permission="alunos:consultar">
                      <Alunos />
                    </Guard>
                  }
              />
              <Route
                  path="/alunos/:id"
                  element={
                    <Guard permission="atendimentos:consultar">
                      <Guard permission="alunos:consultar">
                        <PerfilAluno />
                      </Guard>
                    </Guard>
                  }
              />
              <Route
                  path="/alunos/novo"
                  element={
                    <Guard permission="alunos:cadastrar">
                      <CadastroAluno />
                    </Guard>
                  }
              />
              <Route
                  path="/atendimentos/novo"
                  element={
                    <Guard permission="atendimentos:cadastrar">
                      <Guard permission="alunos:consultar">
                        <AtendimentoForm />
                      </Guard>
                    </Guard>
                  }
              />
              <Route
                  path="/historico"
                  element={
                    <Guard permission="atendimentos:consultar">
                      <Guard permission="alunos:consultar">
                        <Historico />
                      </Guard>
                    </Guard>
                  }
              />
              <Route
                  path="/relatorios"
                  element={
                    <Guard permission="atendimentos:cadastrar">
                      <Guard permission="alunos:consultar">
                        <Relatorios />
                      </Guard>
                    </Guard>
                  }
              />
              <Route
                  path="/pei"
                  element={
                    <Guard permission="atendimentos:cadastrar">
                      <Guard permission="alunos:consultar">
                        <PeiPage />
                      </Guard>
                    </Guard>
                  }
              />
              <Route
                  path="/pea"
                  element={
                    <Guard permission="atendimentos:cadastrar">
                      <Guard permission="alunos:consultar">
                        <PeaPage />
                      </Guard>
                    </Guard>
                  }
              />
              <Route
                  path="/planos-acao"
                  element={
                    <Guard permission="planos:consultar">
                      <Guard permission="alunos:consultar">
                        <PlanosAcaoPage />
                      </Guard>
                    </Guard>
                  }
              />
              <Route
                  path="/cadastros-academicos"
                  element={
                    <Guard permission="alunos:consultar">
                      <CadastrosAcademicos />
                    </Guard>
                  }
              />
              <Route path="/acesso" element={<Acesso />} />
              <Route
                  path="*"
                  element={
                    <>
                      <PageTitle
                          eyebrow="Navegação"
                          title="Página não encontrada"
                          description="O endereço acessado não está disponível."
                      />
                      <Link to="/" className="button primary">
                        Voltar ao início
                      </Link>
                    </>
                  }
              />
            </Routes>
            <footer className="page-footer">
              <span>CLAI · Coordenação Local de Acessibilidade e Inclusão</span>
              <span>IFPB · Campus Cajazeiras</span>
            </footer>
          </main>
        </div>
      </div>
  )
}

function Login({
                 onLogin,
                 initialError,
                 retry,
               }: {
  onLogin: (session: Session) => void
  initialError: string
  retry: () => void
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') || '').trim()
    const senha = String(form.get('senha') || '')
    if (mode === 'register') {
      const nome = String(form.get('nome') || '').trim()
      const confirmarSenha = String(form.get('confirmarSenha') || '')
      const perfil =
          form.get('perfil') === 'ASSISTENTE' ? 'ASSISTENTE' : 'PROFISSIONAL_CLAI'
      if (!nome || !email || !senha) {
        setError(
            'Preencha nome, e-mail e senha. Campos com apenas espaços não são válidos.',
        )
        return
      }
      if (senha.length < 6) {
        setError('A senha deve ter pelo menos 6 caracteres.')
        return
      }
      if (senha !== confirmarSenha) {
        setError('A confirmação de senha não confere.')
        return
      }
      setPending(true)
      setError('')
      try {
        onLogin(await api.cadastrarUsuario({ nome, email, senha, perfil }))
      } catch (reason) {
        setError(
            reason instanceof Error
                ? reason.message
                : 'Não foi possível cadastrar o usuário.',
        )
      } finally {
        setPending(false)
      }
      return
    }
    setPending(true)
    setError('')
    try {
      onLogin(await api.login(email, senha))
    } catch (reason) {
      setError(
          reason instanceof Error ? reason.message : 'Não foi possível entrar.',
      )
    } finally {
      setPending(false)
    }
  }
  return (
      <div className="login-screen">
        <section className="login-intro">
          <Logo />
          <div>
            <span className="eyebrow">ACESSIBILIDADE E INCLUSÃO</span>
            <h1>
              Um olhar atento.
              <br />
              Mais possibilidades.
            </h1>
            <p>
              Um espaço para acompanhar cada trajetória e fortalecer o cuidado com
              nossos alunos.
            </p>
          </div>
          <span>IFPB · Campus Cajazeiras</span>
        </section>
        <main className="login-content">
          <div className="login-form">
          <span className="section-icon">
            <ShieldCheck size={24} />
          </span>
            <h2>
              {mode === 'login' ? 'Bem-vindo à CLAI' : 'Criar conta na CLAI'}
            </h2>
            <p className="subtitle">
              {mode === 'login'
                  ? 'Entre com sua conta para acessar o acompanhamento.'
                  : 'Cadastre suas credenciais para acessar o acompanhamento.'}
            </p>
            {initialError && (
                <>
                  <Notice>{initialError}</Notice>
                  <button className="text-button" onClick={retry}>
                    Verificar sessão novamente
                  </button>
                </>
            )}
            {error && <Notice>{error}</Notice>}
            <form onSubmit={submit}>
              {mode === 'register' && (
                  <>
                    <label htmlFor="nome-usuario">Nome completo</label>
                    <input
                        id="nome-usuario"
                        name="nome"
                        autoComplete="name"
                        placeholder="Nome completo do profissional"
                        maxLength={150}
                        required
                    />
                  </>
              )}
              <label htmlFor="email">E-mail</label>
              <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="seu.email@instituicao.edu.br"
                  maxLength={150}
                  required
              />
              {mode === 'register' && (
                  <>
                    <label htmlFor="perfil">Perfil de acesso</label>
                    <select
                        id="perfil"
                        name="perfil"
                        defaultValue="PROFISSIONAL_CLAI"
                    >
                      <option value="PROFISSIONAL_CLAI">
                        Profissional da CLAI (acesso completo)
                      </option>
                      <option value="ASSISTENTE">
                        Consulta (apenas visualização de alunos)
                      </option>
                    </select>
                  </>
              )}
              <label htmlFor="senha">Senha</label>
              <input
                  id="senha"
                  name="senha"
                  type="password"
                  autoComplete={
                    mode === 'login' ? 'current-password' : 'new-password'
                  }
                  minLength={mode === 'register' ? 6 : undefined}
                  required
              />
              {mode === 'register' && (
                  <>
                    <label htmlFor="confirmar-senha">Confirmar senha</label>
                    <input
                        id="confirmar-senha"
                        name="confirmarSenha"
                        type="password"
                        autoComplete="new-password"
                        minLength={6}
                        required
                    />
                  </>
              )}
              <button
                  type="submit"
                  className="button primary full"
                  disabled={pending}
              >
                {pending
                    ? mode === 'login'
                        ? 'Entrando…'
                        : 'Cadastrando…'
                    : mode === 'login'
                        ? 'Entrar'
                        : 'Cadastrar conta'}
                <ArrowRight size={18} />
              </button>
            </form>
            <p className="login-help">
              {mode === 'login' ? (
                  <>
                    Precisa de acesso?{' '}
                    <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          setError('')
                          setMode('register')
                        }}
                    >
                      Criar conta
                    </button>
                  </>
              ) : (
                  <>
                    Já possui uma conta?{' '}
                    <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          setError('')
                          setMode('login')
                        }}
                    >
                      Entrar
                    </button>
                  </>
              )}
            </p>
          </div>
        </main>
      </div>
  )
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    api
        .session()
        .then((value) => {
          if (active) setSession(value)
        })
        .catch((reason: unknown) => {
          if (active && !(reason instanceof ApiError && reason.status === 401))
            setError(
                reason instanceof Error
                    ? reason.message
                    : 'Não foi possível verificar sua sessão.',
            )
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    return () => {
      active = false
    }
  }, [revision])
  useEffect(() => {
    const reset = () => {
      setSession(null)
      setError('Sua sessão expirou. Entre novamente para continuar.')
    }
    window.addEventListener('clai:unauthorized', reset)
    return () => window.removeEventListener('clai:unauthorized', reset)
  }, [])
  const logout = useCallback(async () => {
    await api.logout()
    setSession(null)
    setError('')
  }, [])
  if (loading)
    return (
        <div className="boot-screen">
          <Logo />
          <Loading />
        </div>
    )
  if (!session)
    return (
        <Login
            key={revision}
            onLogin={setSession}
            initialError={error}
            retry={() => {
              setLoading(true)
              setError('')
              setRevision((value) => value + 1)
            }}
        />
    )
  return (
      <Auth.Provider
          value={{
            session,
            can: (permission) => session.permissoes.includes(permission),
            logout,
          }}
      >
        <BrowserRouter>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/documentos/:tipo/:id/pdf" element={<DocumentoPdf />} />
              <Route path="*" element={<Layout />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </Auth.Provider>
  )
}
