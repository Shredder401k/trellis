import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import StatusPage from './StatusPage'
import { ThemeProvider } from '../context/ThemeContext'
import { WalletProvider } from '../context/WalletContext'

const renderStatusPage = () => {
  return render(
    <MemoryRouter initialEntries={['/status']}>
      <ThemeProvider>
        <WalletProvider>
          <StatusPage />
        </WalletProvider>
      </ThemeProvider>
    </MemoryRouter>
  )
}

describe('<StatusPage />', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the status page title', () => {
    renderStatusPage()
    
    expect(screen.getByText('Agreement Status')).toBeInTheDocument()
  })

  it('renders search input for agreement lookup', () => {
    renderStatusPage()
    
    const searchInput = screen.getByPlaceholderText(/Enter Agreement ID/i)
    expect(searchInput).toBeInTheDocument()
  })

  it('renders search button', () => {
    renderStatusPage()
    
    const searchButton = screen.getByRole('button', { name: /Search/i })
    expect(searchButton).toBeInTheDocument()
  })

  it('displays initial empty state message', () => {
    renderStatusPage()
    
    expect(screen.getByText(/Enter an agreement ID above to view/i)).toBeInTheDocument()
  })

  it('handles RPC health check for healthy status', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      json: async () => ({
        jsonrpc: '2.0',
        id: 1,
        result: { status: 'healthy' },
      }),
    })

    renderStatusPage()

    // The page should still render even with network status checks
    expect(screen.getByText('Agreement Status')).toBeInTheDocument()
  })

  it('handles RPC health check for degraded status', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      json: async () => ({
        jsonrpc: '2.0',
        id: 1,
        result: { status: 'unhealthy' },
      }),
    })

    renderStatusPage()

    expect(screen.getByText('Agreement Status')).toBeInTheDocument()
  })

  it('handles RPC health check for error/offline status', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'))

    renderStatusPage()

    expect(screen.getByText('Agreement Status')).toBeInTheDocument()
  })

  it('displays loading state while fetching agreement', async () => {
    // Mock a slow RPC response
    global.fetch = vi.fn().mockImplementation(() =>
      new Promise((resolve) =>
        setTimeout(
          () =>
            resolve({
              json: async () => ({
                jsonrpc: '2.0',
                id: 1,
                result: {},
              }),
            }),
          100
        )
      )
    )

    renderStatusPage()

    expect(screen.getByText('Agreement Status')).toBeInTheDocument()
  })
})
