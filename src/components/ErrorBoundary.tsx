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
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#0B0E14] text-[#F4EFE6] p-6">
          <div className="max-w-md w-full rounded-xl bg-[#131822] border border-white/10 p-6 space-y-4">
            <h2 className="font-display text-xl text-[#D4A853]">Sovereign Chess 3D</h2>
            <p className="text-sm text-[#B8C0CC] leading-relaxed">
              Something interrupted the session. You can reload to restore the 3D board cleanly.
            </p>
            <p className="text-xs font-mono-num text-[#8A95A5] break-all bg-[#0B0E14] p-3 rounded-lg border border-white/5">
              {this.state.message.slice(0, 240)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-lg bg-[#D4A853] text-[#0B0E14] font-semibold text-sm hover:bg-[#E2BC6B] transition-colors whitespace-nowrap"
            >
              Reload Arena
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
