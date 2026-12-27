import { AlertTriangle, RotateCcw } from 'lucide-react';
import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong.' };
  }

  componentDidCatch(error: Error) {
    console.error('EVIL discord ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          friendly = parsed.error.includes('Quota exceeded')
            ? 'Firestore daily free quota exceeded. Quota resets at midnight Pacific.'
            : `${parsed.operationType || 'Operation'} failed: ${parsed.error}`;
        }
      } catch {
        // Keep raw message
      }

      return (
        <div className="flex h-[100dvh] w-full items-center justify-center bg-[#100e11] p-6 text-[#f4f1f4]">
          <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#181519] p-6 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-600/20 text-red-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-lg font-bold text-white">EVIL discord ran into an error</h1>
            <p className="mt-2 text-sm text-[#b9b0bc] break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#dc2626] px-4 py-2 text-sm font-semibold text-white hover:bg-[#ef4444] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
