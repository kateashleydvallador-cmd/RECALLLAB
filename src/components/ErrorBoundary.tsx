import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Something went wrong while rendering the page.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught application error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen flex items-center justify-center p-6"
          style={{ backgroundColor: 'var(--bg-canvas, #0d0720)', color: 'var(--text-primary, #f8fafc)' }}
        >
          <div
            className="w-full max-w-md rounded-xl border p-6 space-y-4 shadow-xl"
            style={{
              backgroundColor: 'var(--bg-surface, #160c35)',
              borderColor: 'var(--border-hairline, rgba(255,255,255,0.14))',
            }}
          >
            <h1 className="font-display text-lg font-bold">Something went wrong</h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary, #cbd5e1)' }}>
              An unexpected error occurred. Please reload the page to continue studying.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-primary, #ec4899)',
                color: 'var(--accent-text, #ffffff)',
              }}
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
