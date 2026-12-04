import { useEffect, useRef, useState } from 'react'
import type { Atendimento, PaginaHistorico } from '../types'

type State = {
  items: Atendimento[]
  total: number
  page: number
  last: boolean
  loading: boolean
  loadingMore: boolean
  error: string
  moreError: string
}
const initial: State = {
  items: [],
  total: 0,
  page: -1,
  last: true,
  loading: true,
  loadingMore: false,
  error: '',
  moreError: '',
}

export function useHistoricoPaginado(
  load: (page: number, signal: AbortSignal) => Promise<PaginaHistorico>,
) {
  const [result, setResult] = useState<
    (State & { loader: typeof load; revision: number }) | null
  >(null)
  const [revision, setRevision] = useState(0)
  const state: State =
    result?.loader === load && result.revision === revision ? result : initial
  const moreController = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    moreController.current?.abort()
    moreController.current = null
    load(0, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted)
          setResult({
            ...initial,
            loader: load,
            revision,
            loading: false,
            items: result.content,
            total: result.totalElements,
            page: result.number,
            last: result.last,
          })
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setResult({
            ...initial,
            loader: load,
            revision,
            loading: false,
            error:
              reason instanceof Error
                ? reason.message
                : 'Não foi possível carregar o histórico.',
          })
      })
    return () => {
      controller.abort()
      moreController.current?.abort()
      moreController.current = null
    }
  }, [load, revision])

  async function loadMore() {
    if (state.loading || state.last || moreController.current) return
    const controller = new AbortController()
    moreController.current = controller
    setResult(
      (current) => current && { ...current, loadingMore: true, moreError: '' },
    )
    try {
      const result = await load(state.page + 1, controller.signal)
      if (controller.signal.aborted) return
      setResult((current) => {
        if (
          !current ||
          current.loader !== load ||
          current.revision !== revision
        )
          return current
        const seen = new Set(current.items.map((item) => item.idAtendimento))
        return {
          ...current,
          loadingMore: false,
          page: result.number,
          last: result.last,
          total: result.totalElements,
          items: [
            ...current.items,
            ...result.content.filter((item) => !seen.has(item.idAtendimento)),
          ],
        }
      })
    } catch (reason) {
      if (!controller.signal.aborted)
        setResult(
          (current) =>
            current && {
              ...current,
              loadingMore: false,
              moreError:
                reason instanceof Error
                  ? reason.message
                  : 'Não foi possível carregar mais atendimentos.',
            },
        )
    } finally {
      if (moreController.current === controller) moreController.current = null
    }
  }
  return { ...state, loadMore, retry: () => setRevision((value) => value + 1) }
}
