import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import TransactionStatus from './TransactionStatus'
import type { InvokeStatus } from '../hooks/useContractInvoke'

describe('<TransactionStatus />', () => {
  const defaultProps = {
    txHash: null,
    error: null,
    onRetry: () => {},
    method: 'test_method',
    retrying: false,
  }

  it('renders nothing when status is idle', () => {
    const { container } = render(<TransactionStatus {...defaultProps} status="idle" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders pending state with building phase', () => {
    render(<TransactionStatus {...defaultProps} status="building" />)
    expect(screen.getByText('Building transaction')).toBeInTheDocument()
  })

  it('renders pending state with signing phase', () => {
    render(<TransactionStatus {...defaultProps} status="signing" />)
    expect(screen.getByText('Awaiting signature in Freighter')).toBeInTheDocument()
  })

  it('renders pending state with submitting phase', () => {
    render(<TransactionStatus {...defaultProps} status="submitting" />)
    expect(screen.getByText('Broadcasting to network')).toBeInTheDocument()
  })

  it('renders success state with transaction hash', () => {
    const txHash = 'abc123def456'
    render(<TransactionStatus {...defaultProps} status="success" txHash={txHash} />)
    
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'View transaction' })
    expect(link).toBeInTheDocument()
    expect(link).toHaveAttribute('href', expect.stringContaining(txHash))
  })

  it('renders success state without transaction hash', () => {
    render(<TransactionStatus {...defaultProps} status="success" />)
    
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('renders error state with custom error message', () => {
    const error = 'Insufficient balance'
    render(<TransactionStatus {...defaultProps} status="error" error={error} />)
    
    expect(screen.getByText('Failed')).toBeInTheDocument()
    expect(screen.getByText(`— ${error}`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry with adjusted gas' })).toBeInTheDocument()
  })

  it('renders error state with default error message', () => {
    render(<TransactionStatus {...defaultProps} status="error" />)
    
    expect(screen.getByText('Failed')).toBeInTheDocument()
    expect(screen.getByText('— Transaction failed')).toBeInTheDocument()
  })

  it('renders error state with transaction hash link', () => {
    const txHash = 'failed123'
    render(<TransactionStatus {...defaultProps} status="error" txHash={txHash} />)
    
    const link = screen.getByRole('link', { name: 'View failed transaction' })
    expect(link).toBeInTheDocument()
    expect(link).toHaveAttribute('href', expect.stringContaining(txHash))
  })

  it('shows retry button in disabled state when retrying', () => {
    render(<TransactionStatus {...defaultProps} status="error" retrying={true} />)
    
    const retryButton = screen.getByRole('button', { name: 'Retrying…' })
    expect(retryButton).toBeDisabled()
  })

  it('shows enabled retry button when not retrying', () => {
    render(<TransactionStatus {...defaultProps} status="error" retrying={false} />)
    
    const retryButton = screen.getByRole('button', { name: 'Retry with adjusted gas' })
    expect(retryButton).not.toBeDisabled()
  })
})
