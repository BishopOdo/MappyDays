import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="ocean-canvas flex h-screen w-screen flex-col items-center justify-center gap-4 p-6 text-center">
          <h1 className="font-display text-2xl font-semibold text-[#2B3544]">
            Something went wrong
          </h1>
          <p className="max-w-sm text-sm text-[#64788E]">
            The game hit an unexpected hiccup. Click below to reload cleanly.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="cursor-pointer rounded-2xl bg-[#3D5268] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#314356]"
          >
            Reload game
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
