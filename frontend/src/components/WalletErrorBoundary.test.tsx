import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { WalletErrorBoundary } from './WalletErrorBoundary'

const ThrowingWalletComponent = ({ shouldThrow }: { shouldThrow: boolean }) => {
  if (shouldThrow) {
    throw new Error('Freighter extension unresponsive')
  }
  return <div>Wallet connected</div>
}

describe('<WalletErrorBoundary />', () => {
  it('renders children when there is no error', () => {
    render(
      <WalletErrorBoundary>
        <ThrowingWalletComponent shouldThrow={false} />
      </WalletErrorBoundary>
    )

    expect(screen.getByText('Wallet connected')).toBeInTheDocument()
  })

  it('renders wallet error fallback when child throws', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <WalletErrorBoundary>
        <ThrowingWalletComponent shouldThrow={true} />
      </WalletErrorBoundary>
    )

    expect(screen.getByText('Wallet connection failed unexpectedly.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
    expect(consoleSpy).toHaveBeenCalled()

    consoleSpy.mockRestore()
  })

  it('resets error state when Retry button is clicked', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    
    // Start with error state
    const { rerender } = render(
      <WalletErrorBoundary>
        <ThrowingWalletComponent shouldThrow={true} />
      </WalletErrorBoundary>
    )

    expect(screen.getByText('Wallet connection failed unexpectedly.')).toBeInTheDocument()

    const retryButton = screen.getByRole('button', { name: 'Retry' })
    fireEvent.click(retryButton)

    // After retry, error boundary resets and re-renders children
    // Re-render with non-throwing component to simulate successful retry
    rerender(
      <WalletErrorBoundary>
        <ThrowingWalletComponent shouldThrow={false} />
      </WalletErrorBoundary>
    )

    expect(screen.getByText('Wallet connected')).toBeInTheDocument()
    expect(screen.queryByText('Wallet connection failed unexpectedly.')).not.toBeInTheDocument()

    consoleSpy.mockRestore()
  })

  it('logs wallet error to console', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <WalletErrorBoundary>
        <ThrowingWalletComponent shouldThrow={true} />
      </WalletErrorBoundary>
    )

    expect(consoleSpy).toHaveBeenCalledWith(
      'WalletErrorBoundary caught a wallet error:',
      expect.any(Error),
      expect.anything()
    )

    consoleSpy.mockRestore()
  })
})
