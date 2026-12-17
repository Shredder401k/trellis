import { renderHook, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useStellarStatus } from './useStellarStatus'

describe('useStellarStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('starts with checking status', () => {
    const { result } = renderHook(() => useStellarStatus(1000))
    
    expect(result.current.status).toBe('checking')
    expect(result.current.latency).toBeNull()
    expect(result.current.lastChecked).toBeNull()
  })

  it('updates to online status when health check succeeds quickly', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      json: async () => ({
        jsonrpc: '2.0',
        id: 1,
        result: { status: 'healthy' },
      }),
    })

    const { result } = renderHook(() => useStellarStatus(5000))

    await waitFor(() => {
      expect(result.current.status).toBe('online')
    }, { timeout: 3000 })

    expect(result.current.latency).toBeGreaterThan(0)
    expect(result.current.latency).toBeLessThan(2000)
    expect(result.current.lastChecked).toBeInstanceOf(Date)
  })

  it('updates to degraded status when health check succeeds slowly', async () => {
    global.fetch = vi.fn().mockImplementation(() => 
      new Promise((resolve) => {
        setTimeout(() => {
          resolve({
            json: async () => ({
              jsonrpc: '2.0',
              id: 1,
              result: { status: 'healthy' },
            }),
          })
        }, 2500)
      })
    )

    const { result } = renderHook(() => useStellarStatus(10000))

    await waitFor(() => {
      expect(result.current.status).toBe('degraded')
    }, { timeout: 5000 })

    expect(result.current.latency).toBeGreaterThan(2000)
    expect(result.current.lastChecked).toBeInstanceOf(Date)
  })

  it('updates to degraded status when health check returns non-healthy status', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      json: async () => ({
        jsonrpc: '2.0',
        id: 1,
        result: { status: 'unhealthy' },
      }),
    })

    const { result } = renderHook(() => useStellarStatus(5000))

    await waitFor(() => {
      expect(result.current.status).toBe('degraded')
    }, { timeout: 3000 })

    expect(result.current.latency).toBeGreaterThan(0)
    expect(result.current.lastChecked).toBeInstanceOf(Date)
  })

  it('updates to offline status when health check fails', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'))

    const { result } = renderHook(() => useStellarStatus(5000))

    await waitFor(() => {
      expect(result.current.status).toBe('offline')
    }, { timeout: 3000 })

    expect(result.current.latency).toBeNull()
    expect(result.current.lastChecked).toBeInstanceOf(Date)
  })

  it('updates to offline status when request times out', async () => {
    global.fetch = vi.fn().mockImplementation(() =>
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Timeout')), 100)
      })
    )

    const { result } = renderHook(() => useStellarStatus(5000))

    await waitFor(() => {
      expect(result.current.status).toBe('offline')
    }, { timeout: 3000 })

    expect(result.current.latency).toBeNull()
  })

  it('polls at the specified interval', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({
        jsonrpc: '2.0',
        id: 1,
        result: { status: 'healthy' },
      }),
    })
    global.fetch = fetchMock

    const { result, unmount } = renderHook(() => useStellarStatus(500))

    await waitFor(() => {
      expect(result.current.status).toBe('online')
    }, { timeout: 2000 })

    const initialCalls = fetchMock.mock.calls.length

    // Wait for another interval
    await new Promise(resolve => setTimeout(resolve, 600))

    expect(fetchMock.mock.calls.length).toBeGreaterThan(initialCalls)

    unmount()
  })

  it('cleans up interval on unmount', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({
        jsonrpc: '2.0',
        id: 1,
        result: { status: 'healthy' },
      }),
    })
    global.fetch = fetchMock

    const { unmount } = renderHook(() => useStellarStatus(500))

    await new Promise(resolve => setTimeout(resolve, 100))
    const callsBeforeUnmount = fetchMock.mock.calls.length

    unmount()

    // Wait longer than the interval
    await new Promise(resolve => setTimeout(resolve, 700))

    // Should not have made additional calls after unmount
    expect(fetchMock.mock.calls.length).toBe(callsBeforeUnmount)
  })
})
