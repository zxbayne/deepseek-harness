// @vitest-environment jsdom
/**
 * AuthGate: pass-through when not 'unauthorized', key prompt while
 * 'unauthorized', and the login submission (fetch + reload) on the gate path.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { AuthGate } from '../src/AuthGate.tsx'

/** Programmable connection-state source matching the gate's subscribe face. */
function source(initial: string | undefined) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } },
    set: (next: string | undefined) => { value = next; for (const fn of [...listeners]) fn() },
  }
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('AuthGate', () => {
  it('passes children through when the state is not unauthorized', () => {
    const view = render(<AuthGate connectionState={source(undefined)}><div data-testid="app" /></AuthGate>)
    expect(view.getByTestId('app')).toBeTruthy()
  })

  it('replaces children with the key prompt when unauthorized', () => {
    const view = render(<AuthGate connectionState={source('unauthorized')}><div data-testid="app" /></AuthGate>)
    expect(view.queryByTestId('app')).toBeNull()
    expect(view.getByText('需要访问密钥')).toBeTruthy()
    expect(view.getByPlaceholderText('Access Key')).toBeTruthy()
  })

  it('passes through when the connection-state source is absent', () => {
    const view = render(<AuthGate connectionState={undefined}><div data-testid="app" /></AuthGate>)
    expect(view.getByTestId('app')).toBeTruthy()
  })

  it('submits the key and reloads on success', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })
    const view = render(<AuthGate connectionState={source('unauthorized')}><div /></AuthGate>)
    fireEvent.change(view.getByPlaceholderText('Access Key'), { target: { value: 'secret' } })
    fireEvent.click(view.getByText('进入'))
    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/auth.login', expect.objectContaining({ method: 'POST' }))
    })
    await vi.waitFor(() => { expect(reload).toHaveBeenCalled() })
  })

  it('shows an error and does not reload when the key is rejected', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 401 })
    vi.stubGlobal('fetch', fetchMock)
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })
    const view = render(<AuthGate connectionState={source('unauthorized')}><div /></AuthGate>)
    fireEvent.change(view.getByPlaceholderText('Access Key'), { target: { value: 'wrong' } })
    fireEvent.click(view.getByText('进入'))
    await vi.waitFor(() => { expect(view.getByText('访问密钥不正确，请重试')).toBeTruthy() })
    expect(reload).not.toHaveBeenCalled()
  })
})
