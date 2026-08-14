/**
 * Shell auth gate: while the connection is 'unauthorized' (the server refused
 * the API with HTTP 401) this replaces the assembled UI with an access-key
 * prompt. Submitting a key re-authenticates via /api/auth.login and reloads
 * the page, re-running boot with the session cookie set.
 */
import { useState } from 'react'
import { useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import css from './AuthGate.module.css'

/** Observable connection-state source the gate subscribes to (string face — no connection-package dependency). */
export interface AuthGateProps {
  /** Connection-state source; undefined = always pass through. */
  connectionState: {
    getSnapshot(): string | undefined
    subscribe(listener: () => void): () => void
  } | undefined
  children: ReactNode
}

/** Stable stand-ins so useSyncExternalStore is legal when connectionState is absent. */
const NOOP_SUBSCRIBE = (): (() => void) => () => {}
const NO_STATE = (): string | undefined => undefined

/** Connection-state-driven gate: pass the assembled UI through unless 'unauthorized'. */
export function AuthGate({ connectionState, children }: AuthGateProps): ReactNode {
  const state = useSyncExternalStore(
    connectionState?.subscribe ?? NOOP_SUBSCRIBE,
    connectionState?.getSnapshot ?? NO_STATE,
  )
  const [key, setKey] = useState('')
  const [error, setError] = useState<string | undefined>(undefined)
  const [submitting, setSubmitting] = useState(false)

  if (state !== 'unauthorized') return <>{children}</>

  const submit = async (): Promise<void> => {
    setSubmitting(true)
    setError(undefined)
    try {
      const response = await fetch('/api/auth.login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key }),
      })
      if (response.ok) location.reload()
      else setError('访问密钥不正确，请重试')
    } catch {
      setError('网络错误，请重试')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={css.gate}>
      <div className={css.card}>
        <div className={css.wordmark}>HARNESS</div>
        <div className={css.title}>需要访问密钥</div>
        <div className={css.hint}>请输入本实例配置的访问密钥</div>
        <input
          className={css.input}
          type="password"
          autoFocus
          value={key}
          placeholder="Access Key"
          onChange={(event) => { setKey(event.target.value) }}
          onKeyDown={(event) => { if (event.key === 'Enter' && key !== '' && !submitting) void submit() }}
        />
        {error !== undefined && <div className={css.error}>{error}</div>}
        <button
          className={css.button}
          type="button"
          disabled={submitting || key === ''}
          onClick={() => { void submit() }}
        >
          {submitting ? '验证中…' : '进入'}
        </button>
      </div>
    </div>
  )
}
