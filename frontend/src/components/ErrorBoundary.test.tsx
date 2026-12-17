import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'

const ThrowingComponent = ({ shouldThrow }: { shouldThrow: boolean }) => {
  if (shouldThrow) {
    throw new Error('Test error')
  }
  return <div>Normal content</div>
}

describe('<ErrorBoundary />', () => {
  it('renders children when there is no error', () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent shouldThrow={false} />
      </ErrorBoundary>
    )

    expect(screen.getByText('Normal content')).toBeInTheDocument()
  })

  it('renders error fallback when child throws', () => {
    // Suppress console.error for this test to keep output clean
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <ThrowingComponent shouldThrow={true} />
      </ErrorBoundary>
    )

    expect(screen.getByText('Something Went Wrong')).toBeInTheDocument()
    expect(screen.getByText('An unexpected error occurred. Our team has been notified.')).toBeInTheDocument()
    expect(consoleSpy).toHaveBeenCalled()

    consoleSpy.mockRestore()
  })

  it('displays error message in development mode', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const originalEnv = import.meta.env.DEV

    // Force DEV mode
    Object.defineProperty(import.meta.env, 'DEV', {
      value: true,
      writable: true,
      configurable: true,
    })

    render(
      <ErrorBoundary>
        <ThrowingComponent shouldThrow={true} />
      </ErrorBoundary>
    )

    expect(screen.getByText(/Test error/)).toBeInTheDocument()

    // Restore
    Object.defineProperty(import.meta.env, 'DEV', {
      value: originalEnv,
      writable: true,
      configurable: true,
    })
    consoleSpy.mockRestore()
  })

  it('renders Try Again button that reloads the page', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const reloadMock = vi.fn()
    
    // Mock window.location.reload
    Object.defineProperty(window, 'location', {
      value: { reload: reloadMock },
      writable: true,
    })

    render(
      <ErrorBoundary>
        <ThrowingComponent shouldThrow={true} />
      </ErrorBoundary>
    )

    const retryButton = screen.getByRole('button', { name: 'Try Again' })
    expect(retryButton).toBeInTheDocument()

    fireEvent.click(retryButton)
    expect(reloadMock).toHaveBeenCalled()

    consoleSpy.mockRestore()
  })

  it('renders Report Issue link', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <ThrowingComponent shouldThrow={true} />
      </ErrorBoundary>
    )

    const reportLink = screen.getByRole('link', { name: 'Report Issue' })
    expect(reportLink).toBeInTheDocument()
    expect(reportLink).toHaveAttribute('href', 'https://github.com/Trellis-Ecosystem/trellis/issues')
    expect(reportLink).toHaveAttribute('target', '_blank')
    expect(reportLink).toHaveAttribute('rel', 'noopener noreferrer')

    consoleSpy.mockRestore()
  })
})
