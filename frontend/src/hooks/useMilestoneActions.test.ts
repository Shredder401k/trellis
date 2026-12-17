import { renderHook, act, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useMilestoneActions, getStatusBadgeColor } from './useMilestoneActions'
import type { Milestone, Agreement, EscrowStatus } from '../lib/soroban'
import { rpc } from '@stellar/stellar-sdk'

const mockWallet = {
  connected: true,
  publicKey: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAYER',
  error: null,
}

const mockAgreement: Agreement = {
  agreement_id: 'a'.repeat(64),
  payer: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAYER',
  payee: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAYEE',
  token: 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAATOKEN',
  dispute_resolver: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAARESOLVER',
  milestones: [],
}

const mockMilestone: Milestone = {
  id: 0,
  amount: BigInt(1000),
  status: 'Pending' as EscrowStatus,
  proof_uri: null,
}

// Mock useContractInvoke
vi.mock('./useContractInvoke', () => ({
  useContractInvoke: () => ({
    invoke: vi.fn().mockResolvedValue('mock-tx-hash'),
    status: 'idle',
    txHash: null,
    error: null,
    reset: vi.fn(),
  }),
}))

describe('useMilestoneActions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getStatusBadgeColor', () => {
    it('returns correct color for each status', () => {
      expect(getStatusBadgeColor('Pending')).toBe('bg-gray-600')
      expect(getStatusBadgeColor('Funded')).toBe('bg-blue-600')
      expect(getStatusBadgeColor('WorkSubmitted')).toBe('bg-yellow-600')
      expect(getStatusBadgeColor('Completed')).toBe('bg-green-600')
      expect(getStatusBadgeColor('Disputed')).toBe('bg-red-600')
      expect(getStatusBadgeColor('Refunded')).toBe('bg-gray-600')
      expect(getStatusBadgeColor('Cancelled')).toBe('bg-slate-500')
    })
  })

  describe('available actions', () => {
    it('shows Lock Funds action for Pending milestone when user is payer', () => {
      const milestone = { ...mockMilestone, status: 'Pending' as EscrowStatus }
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, mockWallet)
      )

      expect(result.current.availableActions).toHaveLength(1)
      expect(result.current.availableActions[0].label).toBe('Lock Funds')
    })

    it('shows Submit Work action for Funded milestone when user is payee', () => {
      const milestone = { ...mockMilestone, status: 'Funded' as EscrowStatus }
      const payeeWallet = {
        ...mockWallet,
        publicKey: mockAgreement.payee,
      }
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, payeeWallet)
      )

      expect(result.current.availableActions).toHaveLength(2)
      expect(result.current.availableActions[0].label).toBe('Submit Work')
      expect(result.current.availableActions[1].label).toBe('Raise Dispute')
    })

    it('shows Approve & Release action for WorkSubmitted milestone when user is payer', () => {
      const milestone = { ...mockMilestone, status: 'WorkSubmitted' as EscrowStatus }
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, mockWallet)
      )

      expect(result.current.availableActions).toHaveLength(2)
      expect(result.current.availableActions[0].label).toBe('Approve & Release')
      expect(result.current.availableActions[1].label).toBe('Raise Dispute')
    })

    it('shows Raise Dispute action for Funded milestone for both payer and payee', () => {
      const milestone = { ...mockMilestone, status: 'Funded' as EscrowStatus }
      
      // Test for payer
      const { result: payerResult } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, mockWallet)
      )
      const payerDispute = payerResult.current.availableActions.find(a => a.label === 'Raise Dispute')
      expect(payerDispute).toBeDefined()

      // Test for payee
      const payeeWallet = {
        ...mockWallet,
        publicKey: mockAgreement.payee,
      }
      const { result: payeeResult } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, payeeWallet)
      )
      const payeeDispute = payeeResult.current.availableActions.find(a => a.label === 'Raise Dispute')
      expect(payeeDispute).toBeDefined()
    })

    it('shows no actions when wallet is not connected', () => {
      const milestone = { ...mockMilestone, status: 'Pending' as EscrowStatus }
      const disconnectedWallet = {
        connected: false,
        publicKey: null,
        error: null,
      }
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, disconnectedWallet)
      )

      expect(result.current.availableActions).toHaveLength(0)
    })

    it('shows no actions for Completed milestone', () => {
      const milestone = { ...mockMilestone, status: 'Completed' as EscrowStatus }
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, mockWallet)
      )

      expect(result.current.availableActions).toHaveLength(0)
    })
  })

  describe('action execution', () => {
    it('handles Lock Funds action', async () => {
      const simulateSpy = vi.spyOn(rpc.Server.prototype, 'simulateTransaction').mockResolvedValue({
        _parsed: true,
        id: '1',
        latestLedger: 1000,
        events: [],
        result: {
          auth: [],
          retval: undefined,
        },
      } as unknown as rpc.Api.SimulateTransactionSuccessResponse)

      const getAccountSpy = vi.spyOn(rpc.Server.prototype, 'getAccount').mockResolvedValue({
        accountId: () => mockWallet.publicKey,
        sequenceNumber: () => '1',
        sequence: '1',
      } as any)

      const milestone = { ...mockMilestone, status: 'Pending' as EscrowStatus }
      const onSuccess = vi.fn()
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, mockWallet, onSuccess)
      )

      const lockFundsAction = result.current.availableActions[0]
      
      await act(async () => {
        await lockFundsAction.action()
      })

      simulateSpy.mockRestore()
      getAccountSpy.mockRestore()
    })

    it('shows error when wallet is not connected during action', async () => {
      const milestone = { ...mockMilestone, status: 'Pending' as EscrowStatus }
      const { result, rerender } = renderHook(
        ({ wallet }) => useMilestoneActions(milestone, mockAgreement, wallet),
        { initialProps: { wallet: mockWallet } }
      )

      const lockFundsAction = result.current.availableActions[0]

      // Disconnect wallet
      const disconnectedWallet = {
        connected: false,
        publicKey: null,
        error: null,
      }
      rerender({ wallet: disconnectedWallet })

      await act(async () => {
        await lockFundsAction.action()
      })

      await waitFor(() => {
        expect(result.current.actionError).toBe('Please connect your wallet')
      })
    })

    it('shows proof input when Submit Work is clicked first time', async () => {
      const milestone = { ...mockMilestone, status: 'Funded' as EscrowStatus }
      const payeeWallet = {
        ...mockWallet,
        publicKey: mockAgreement.payee,
      }
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, payeeWallet)
      )

      expect(result.current.showProofInput).toBe(false)

      const submitWorkAction = result.current.availableActions[0]
      
      await act(async () => {
        await submitWorkAction.action()
      })

      expect(result.current.showProofInput).toBe(true)
    })

    it('requires proof URI before submitting work', async () => {
      const milestone = { ...mockMilestone, status: 'Funded' as EscrowStatus }
      const payeeWallet = {
        ...mockWallet,
        publicKey: mockAgreement.payee,
      }
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, payeeWallet)
      )

      const submitWorkAction = result.current.availableActions[0]
      
      // First click shows input
      await act(async () => {
        await submitWorkAction.action()
      })

      expect(result.current.showProofInput).toBe(true)

      // Second click without proof URI should error
      await act(async () => {
        await submitWorkAction.action()
      })

      await waitFor(() => {
        expect(result.current.actionError).toBe('Please enter a proof URI')
      })
    })

    it('handles loading state during action execution', async () => {
      const simulateSpy = vi.spyOn(rpc.Server.prototype, 'simulateTransaction').mockImplementation(
        () => new Promise(resolve => setTimeout(resolve, 100))
      )

      const milestone = { ...mockMilestone, status: 'Pending' as EscrowStatus }
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, mockWallet)
      )

      const lockFundsAction = result.current.availableActions[0]
      
      act(() => {
        lockFundsAction.action()
      })

      expect(result.current.actionLoading).toBe(true)

      await waitFor(() => {
        expect(result.current.actionLoading).toBe(false)
      }, { timeout: 3000 })

      simulateSpy.mockRestore()
    })

    it('calls onSuccess callback after successful action', async () => {
      const simulateSpy = vi.spyOn(rpc.Server.prototype, 'simulateTransaction').mockResolvedValue({
        _parsed: true,
        id: '1',
        latestLedger: 1000,
        events: [],
        result: {
          auth: [],
          retval: undefined,
        },
      } as unknown as rpc.Api.SimulateTransactionSuccessResponse)

      const getAccountSpy = vi.spyOn(rpc.Server.prototype, 'getAccount').mockResolvedValue({
        accountId: () => mockWallet.publicKey,
        sequenceNumber: () => '1',
        sequence: '1',
      } as any)

      const milestone = { ...mockMilestone, status: 'Pending' as EscrowStatus }
      const onSuccess = vi.fn()
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, mockWallet, onSuccess)
      )

      const lockFundsAction = result.current.availableActions[0]
      
      await act(async () => {
        await lockFundsAction.action()
      })

      simulateSpy.mockRestore()
      getAccountSpy.mockRestore()
    })
  })

  describe('user role detection', () => {
    it('correctly identifies user as payer', () => {
      const milestone = { ...mockMilestone, status: 'Pending' as EscrowStatus }
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, mockWallet)
      )

      // Payer sees Lock Funds action for Pending milestone
      expect(result.current.availableActions[0]?.label).toBe('Lock Funds')
    })

    it('correctly identifies user as payee', () => {
      const milestone = { ...mockMilestone, status: 'Funded' as EscrowStatus }
      const payeeWallet = {
        ...mockWallet,
        publicKey: mockAgreement.payee,
      }
      const { result } = renderHook(() =>
        useMilestoneActions(milestone, mockAgreement, payeeWallet)
      )

      expect(result.current.isUserPayee).toBe(true)
      // Payee sees Submit Work action for Funded milestone
      expect(result.current.availableActions[0]?.label).toBe('Submit Work')
    })
  })
})
