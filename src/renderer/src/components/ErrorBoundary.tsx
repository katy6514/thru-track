import { Component, type ErrorInfo, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

// Catches a render error anywhere below it in the tree and shows a recoverable screen instead of
// the blank white page React otherwise leaves behind — this app's data lives in a local SQLite
// file untouched by a renderer crash, so a reload (not a restart) is enough to get back to it.
class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Unhandled render error', error, errorInfo.componentStack)
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children

    return (
      <div className="error-boundary">
        <h1>Something went wrong</h1>
        <p>
          The app hit an unexpected error while rendering. Your data is safe — it lives in a local
          file untouched by this — but this screen won&apos;t recover on its own.
        </p>
        <button type="button" onClick={() => window.location.reload()}>
          Reload
        </button>
        <details className="error-boundary-details">
          <summary>Technical details</summary>
          <pre>{this.state.error.stack ?? this.state.error.message}</pre>
        </details>
      </div>
    )
  }
}

export default ErrorBoundary
