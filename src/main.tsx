import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

function renderFatalBootScreen(title: string, message: string): void {
  const rootEl = document.getElementById('root');
  if (!rootEl || rootEl.childElementCount > 0) return;
  const wrap = document.createElement('div');
  wrap.className = 'min-h-screen bg-[#f8fafc] flex items-center justify-center p-6';
  const card = document.createElement('div');
  card.className = 'max-w-md w-full bg-white border border-[#e5e7eb] rounded-xl p-6 shadow-sm text-center';
  const h1 = document.createElement('h1');
  h1.className = 'text-lg font-bold text-[#111827]';
  h1.textContent = title;
  const p = document.createElement('p');
  p.className = 'text-xs text-[#6b7280] mt-2 break-words';
  p.textContent = message;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'mt-4 px-4 py-2 rounded-lg bg-[#2563eb] text-white text-sm font-semibold';
  btn.textContent = 'Reload Application';
  btn.onclick = () => window.location.reload();
  card.append(h1, p, btn);
  wrap.appendChild(card);
  rootEl.replaceChildren(wrap);
}

if (typeof window !== 'undefined') {
  window.addEventListener('error', (ev) => {
    renderFatalBootScreen('Report-X startup error', ev.message || 'Unexpected script error');
  });
  window.addEventListener('unhandledrejection', (ev) => {
    const msg = ev.reason instanceof Error ? ev.reason.message : String(ev.reason || 'Unhandled promise rejection');
    renderFatalBootScreen('Report-X initialization error', msg);
  });
}

interface RootErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  RootErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): RootErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : String(error || 'Unexpected error'),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#e5e7eb] rounded-xl p-6 shadow-sm text-center">
            <div className="w-12 h-12 mx-auto rounded-lg bg-[#e11d48]/10 text-[#e11d48] flex items-center justify-center font-bold text-lg mb-3">
              !
            </div>
            <h1 className="text-lg font-bold text-[#111827]">Report-X encountered a display error</h1>
            <p className="text-xs text-[#6b7280] mt-2 break-words">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 px-4 py-2 rounded-lg bg-[#2563eb] text-white text-sm font-semibold hover:bg-[#1d4ed8]"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </React.StrictMode>,
);
