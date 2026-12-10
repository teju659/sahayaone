import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string; path?: string };
        if (parsed.error) {
          friendly = `${parsed.error} (${parsed.operationType ?? 'operation'} on ${parsed.path ?? 'record'})`;
        }
      } catch {
        // Non-JSON error message
      }

      return (
        <div className="min-h-screen bg-[#faf1e8] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#fffbf7] border border-[#e4d3c2] rounded-xl p-8 space-y-4">
            <p className="text-xs font-medium text-red-700">Application Recovery</p>
            <h1 className="text-xl font-semibold text-[#232b21]">
              Something interrupted this view
            </h1>
            <p className="text-sm text-[#4f5b4b] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="px-4 py-2 text-sm font-medium text-white bg-[#4e7a45] rounded-lg hover:bg-[#3e6436] transition-colors"
            >
              Reload SAHAYA ONE
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
