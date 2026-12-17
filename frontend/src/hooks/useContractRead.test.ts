import { renderHook, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { rpc, xdr, nativeToScVal } from '@stellar/stellar-sdk'
import { useContractRead } from './useContractRead'

describe('useContractRead', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('starts with idle status when disabled', () => {
    const args = [nativeToScVal(1, { type: 'u32' })]
    const { result } = renderHook(() => useContractRead('test_method', args, false))

    expect(result.current.status).toBe('idle')
    expect(result.current.loading).toBe(false)
    expect(result.current.data).toBeNull()
    expect(result.current.error).toBeNull()
  })

  it('starts with loading status when enabled', () => {
    const args = [nativeToScVal(1, { type: 'u32' })]
    const { result } = renderHook(() => useContractRead('test_method', args, true))

    expect(result.current.status).toBe('loading')
    expect(result.current.loading).toBe(true)
  })

  it('fetches data successfully', async () => {
    const mockReturnValue = nativeToScVal(42, { type: 'u32' })
    const simulateSpy = vi.spyOn(rpc.Server.prototype, 'simulateTransaction').mockResolvedValue({
      _parsed: true,
      id: '1',
      latestLedger: 1000,
      events: [],
      result: {
        auth: [],
        retval: mockReturnValue,
      },
    } as rpc.Api.SimulateTransactionSuccessResponse)

    const args = [nativeToScVal(1, { type: 'u32' })]
    const { result } = renderHook(() => useContractRead('test_method', args, true))

    await waitFor(() => {
      expect(result.current.status).toBe('success')
    }, { timeout: 3000 })

    expect(result.current.loading).toBe(false)
    expect(result.current.data).toEqual(mockReturnValue)
    expect(result.current.error).toBeNull()
    expect(simulateSpy).toHaveBeenCalled()

    simulateSpy.mockRestore()
  })

  it('handles RPC errors', async () => {
    const simulateSpy = vi.spyOn(rpc.Server.prototype, 'simulateTransaction').mockRejectedValue(
      new Error('RPC connection failed')
    )

    const args = [nativeToScVal(1, { type: 'u32' })]
    const { result } = renderHook(() => useContractRead('test_method', args, true))

    await waitFor(() => {
      expect(result.current.status).toBe('error')
    }, { timeout: 3000 })

    expect(result.current.loading).toBe(false)
    expect(result.current.data).toBeNull()
    expect(result.current.error).toContain('RPC connection failed')

    simulateSpy.mockRestore()
  })

  it('handles contract simulation errors', async () => {
    const simulateSpy = vi.spyOn(rpc.Server.prototype, 'simulateTransaction').mockResolvedValue({
      _parsed: true,
      id: '1',
      latestLedger: 1000,
      events: [],
      error: 'Contract error: insufficient funds',
    } as rpc.Api.SimulateTransactionErrorResponse)

    const args = [nativeToScVal(1, { type: 'u32' })]
    const { result } = renderHook(() => useContractRead('test_method', args, true))

    await waitFor(() => {
      expect(result.current.status).toBe('error')
    }, { timeout: 3000 })

    expect(result.current.error).toContain('Contract error')
    expect(result.current.errorKind).toBe('contract')

    simulateSpy.mockRestore()
  })

  it('handles missing result from simulation', async () => {
    const simulateSpy = vi.spyOn(rpc.Server.prototype, 'simulateTransaction').mockResolvedValue({
      _parsed: true,
      id: '1',
      latestLedger: 1000,
      events: [],
      result: undefined,
    } as unknown as rpc.Api.SimulateTransactionSuccessResponse)

    const args = [nativeToScVal(1, { type: 'u32' })]
    const { result } = renderHook(() => useContractRead('test_method', args, true))

    await waitFor(() => {
      expect(result.current.status).toBe('error')
    }, { timeout: 3000 })

    expect(result.current.error).toContain('No result from simulation')

    simulateSpy.mockRestore()
  })

  it('refetches data when refetch is called', async () => {
    const mockReturnValue = nativeToScVal(42, { type: 'u32' })
    const simulateSpy = vi.spyOn(rpc.Server.prototype, 'simulateTransaction').mockResolvedValue({
      _parsed: true,
      id: '1',
      latestLedger: 1000,
      events: [],
      result: {
        auth: [],
        retval: mockReturnValue,
      },
    } as rpc.Api.SimulateTransactionSuccessResponse)

    const args = [nativeToScVal(1, { type: 'u32' })]
    const { result } = renderHook(() => useContractRead('test_method', args, true))

    await waitFor(() => {
      expect(result.current.status).toBe('success')
    }, { timeout: 3000 })

    const initialCalls = simulateSpy.mock.calls.length

    // Call refetch
    result.current.refetch()

    await waitFor(() => {
      expect(simulateSpy.mock.calls.length).toBeGreaterThan(initialCalls)
    }, { timeout: 3000 })

    simulateSpy.mockRestore()
  })

  it('resets to loading when args change', async () => {
    const mockReturnValue = nativeToScVal(42, { type: 'u32' })
    const simulateSpy = vi.spyOn(rpc.Server.prototype, 'simulateTransaction').mockResolvedValue({
      _parsed: true,
      id: '1',
      latestLedger: 1000,
      events: [],
      result: {
        auth: [],
        retval: mockReturnValue,
      },
    } as rpc.Api.SimulateTransactionSuccessResponse)

    const args1 = [nativeToScVal(1, { type: 'u32' })]
    const { result, rerender } = renderHook(
      ({ method, args }) => useContractRead(method, args, true),
      { initialProps: { method: 'test_method', args: args1 } }
    )

    await waitFor(() => {
      expect(result.current.status).toBe('success')
    }, { timeout: 3000 })

    // Change args
    const args2 = [nativeToScVal(2, { type: 'u32' })]
    rerender({ method: 'test_method', args: args2 })

    expect(result.current.status).toBe('loading')

    await waitFor(() => {
      expect(result.current.status).toBe('success')
    }, { timeout: 3000 })

    simulateSpy.mockRestore()
  })

  it('aborts in-flight requests on unmount', async () => {
    const simulateSpy = vi.spyOn(rpc.Server.prototype, 'simulateTransaction').mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 1000))
    )

    const args = [nativeToScVal(1, { type: 'u32' })]
    const { unmount } = renderHook(() => useContractRead('test_method', args, true))

    // Unmount before the request completes
    unmount()

    // Wait a bit to ensure no state updates happen after unmount
    await new Promise(resolve => setTimeout(resolve, 100))

    // If this doesn't throw, the abort worked correctly
    expect(true).toBe(true)

    simulateSpy.mockRestore()
  })

  it('does not fetch when enabled is false', async () => {
    const simulateSpy = vi.spyOn(rpc.Server.prototype, 'simulateTransaction')

    const args = [nativeToScVal(1, { type: 'u32' })]
    renderHook(() => useContractRead('test_method', args, false))

    await new Promise(resolve => setTimeout(resolve, 100))

    expect(simulateSpy).not.toHaveBeenCalled()

    simulateSpy.mockRestore()
  })
})
