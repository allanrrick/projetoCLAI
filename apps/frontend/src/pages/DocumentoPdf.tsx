import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Download, Printer } from 'lucide-react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { api, ApiError, isDemo } from '../lib/api'
import { useAuth } from '../context'
import { Empty, Loading, Notice } from '../components/common'
import './DocumentoPdf.css'

GlobalWorkerOptions.workerSrc = workerUrl

const titles: Record<string, string> = {
  relatorio: 'Relatório de acompanhamento individualizado',
  pei: 'Plano Educacional Individualizado (PEI)',
  pea: 'Plano de Ensino Adaptado (PEA)',
  plano: 'Plano de ação da CLAI',
  atendimento: 'Registro de atendimento',
  'anexo-relatorio': 'Anexo do relatório',
  'anexo-atendimento': 'Anexo do atendimento',
}

function PdfPage({
  pdf,
  number,
  onReady,
}: {
  pdf: PDFDocumentProxy
  number: number
  onReady: (number: number) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [text, setText] = useState('')
  const [rendered, setRendered] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    let disposed = false
    let rendering: { cancel: () => void } | undefined
    async function render() {
      const page = await pdf.getPage(number)
      const canvas = canvasRef.current
      if (disposed || !canvas) return
      const context = canvas.getContext('2d', { alpha: false })
      if (!context) throw new Error('Canvas indisponível')
      const viewport = page.getViewport({ scale: 1.5 })
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.ceil(viewport.width * ratio)
      canvas.height = Math.ceil(viewport.height * ratio)
      const options = {
        canvas,
        canvasContext: context,
        viewport,
        transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
      }
      const task = page.render(options)
      rendering = task
      await task.promise
      const content = await page.getTextContent()
      if (disposed) return
      setText(
        content.items.map((item) => ('str' in item ? item.str : '')).join(' '),
      )
      setRendered(true)
      onReady(number)
    }
    render().catch(() => {
      if (!disposed) setError(true)
    })
    return () => {
      disposed = true
      rendering?.cancel()
    }
  }, [pdf, number, onReady])

  return (
    <figure
      className="pdf-sheet"
      aria-label={`Página ${number} de ${pdf.numPages}`}
      aria-busy={!rendered && !error}
    >
      {error ? (
        <Notice>
          Não foi possível exibir esta página. Você pode baixar o PDF original.
        </Notice>
      ) : (
        <>
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`Página ${number} do documento`}
          />
          <p className="sr-only">{text}</p>
        </>
      )}
      <figcaption>
        Página {number} de {pdf.numPages}
      </figcaption>
    </figure>
  )
}

export default function DocumentoPdf() {
  const params = useParams()
  const tipo = params.tipo ?? ''
  const id = Number(params.id)
  const valid =
    Object.hasOwn(titles, tipo) &&
    /^\d+$/.test(params.id ?? '') &&
    Number.isSafeInteger(id) &&
    id > 0
  const { can } = useAuth()
  const allowed = can(
    tipo === 'plano' ? 'planos:consultar' : 'atendimentos:consultar',
  )
  const [revision, setRevision] = useState(0)
  return (
    <DocumentoPdfViewer
      key={`${tipo}:${params.id}:${allowed}:${revision}`}
      tipo={tipo}
      id={id}
      valid={valid}
      allowed={allowed}
      onRetry={() => setRevision((current) => current + 1)}
    />
  )
}

function DocumentoPdfViewer({ tipo, id, valid, allowed, onRetry }: {
  tipo: string
  id: number
  valid: boolean
  allowed: boolean
  onRetry: () => void
}) {
  const title = titles[tipo] ?? 'Documento em PDF'
  const [viewer, setViewer] = useState<{
    pdf: PDFDocumentProxy
    url: string
  } | null>(null)
  const [error, setError] = useState('')
  const [readyPages, setReadyPages] = useState<number[]>([])
  const onPageReady = useCallback((number: number) => {
    setReadyPages((current) =>
      current.includes(number) ? current : [...current, number],
    )
  }, [])

  useEffect(() => {
    document.title = `${title} · CLAI`
  }, [title])

  useEffect(() => {
    if (!valid || !allowed || isDemo) return
    const controller = new AbortController()
    let disposed = false
    let task: ReturnType<typeof getDocument> | undefined
    let url = ''
    async function load() {
      const blob = await api.exportarPdf(tipo, id, controller.signal)
      const data = new Uint8Array(await blob.arrayBuffer())
      if (disposed) return
      url = URL.createObjectURL(blob)
      task = getDocument({ data, isEvalSupported: false })
      const pdf = await task.promise
      if (!disposed) setViewer({ pdf, url })
    }
    load().catch((reason) => {
      if (!disposed)
        setError(
          reason instanceof ApiError
            ? reason.message
            : 'Não foi possível visualizar este PDF. Tente novamente.',
        )
    })
    return () => {
      disposed = true
      controller.abort()
      if (task) void task.destroy().catch(() => undefined)
      if (url) URL.revokeObjectURL(url)
    }
  }, [tipo, id, valid, allowed])

  if (!valid)
    return (
      <main className="pdf-message">
        <Empty title="Documento não encontrado" />
      </main>
    )
  if (!allowed)
    return (
      <main className="pdf-message">
        <Empty title="Você não tem permissão para acessar este documento" />
      </main>
    )
  if (isDemo)
    return (
      <main className="pdf-message">
        <Empty title="Exportação indisponível na demonstração" />
      </main>
    )

  return (
    <main className="pdf-viewer">
      <header className="pdf-toolbar">
        <div>
          <h1>{title}</h1>
          <p aria-live="polite">
            {viewer
              ? `${viewer.pdf.numPages} ${viewer.pdf.numPages === 1 ? 'página' : 'páginas'}`
              : 'Carregando documento…'}
          </p>
        </div>
        <div className="pdf-toolbar-actions">
          {viewer && (
            <>
              <a
                className="button secondary"
                href={viewer.url}
                download={`clai-${tipo}-${id}.pdf`}
              >
                <Download size={16} />
                Baixar PDF
              </a>
              <button
                className="button primary"
                type="button"
                onClick={() => window.print()}
                disabled={readyPages.length !== viewer.pdf.numPages}
              >
                <Printer size={16} />
                Imprimir
              </button>
            </>
          )}
        </div>
      </header>
      {error ? (
        <div className="pdf-message">
          <Notice>{error}</Notice>
          <button
            className="button secondary"
            onClick={onRetry}
          >
            Tentar novamente
          </button>
        </div>
      ) : !viewer ? (
        <div className="pdf-message">
          <Loading />
        </div>
      ) : (
        <div className="pdf-pages" aria-label="Páginas do documento">
          {Array.from({ length: viewer.pdf.numPages }, (_, index) => (
            <PdfPage
              key={index + 1}
              pdf={viewer.pdf}
              number={index + 1}
              onReady={onPageReady}
            />
          ))}
        </div>
      )}
    </main>
  )
}
