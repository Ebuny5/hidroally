import React, { Component, ErrorInfo, ReactNode } from 'react';
import { RefreshCw, RotateCcw, Home, Copy, Check, Bug, Eye } from 'lucide-react';
import { errorReport, isDeveloperEmail } from '@/lib/developerAccess';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
  componentStack?: string;
  /** True for the developer account and inside the editor preview: shows what actually failed. */
  developer: boolean;
  /** Lets the developer look at the screen exactly as patients get it. */
  patientView: boolean;
  copied: boolean;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    developer: import.meta.env.DEV,
    patientView: false,
    copied: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error, patientView: false, copied: false };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Error boundary caught an error:', error, errorInfo);
    this.setState({ componentStack: errorInfo.componentStack ?? undefined });
    void this.checkDeveloper();
  }

  /** Reads the saved sign-in on this device; any failure simply keeps the patient screen. */
  private checkDeveloper = async () => {
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data } = await supabase.auth.getSession();
      if (await isDeveloperEmail(data.session?.user?.email)) this.setState({ developer: true });
    } catch {
      // Stay on the patient screen.
    }
  };

  private handleReload = () => {
    window.location.reload();
  };

  private handleReset = () => {
    this.setState({ hasError: false, error: undefined, componentStack: undefined });
  };

  private handleGoHome = () => {
    window.location.href = '/';
  };

  private handleCopy = async () => {
    const report = errorReport(this.state.error, this.state.componentStack, window.location.pathname + window.location.search);
    try {
      await navigator.clipboard.writeText(report);
      this.setState({ copied: true });
    } catch {
      this.setState({ copied: false });
    }
  };

  public render() {
    if (!this.state.hasError) return this.props.children;

    const showDiagnostics = this.state.developer && !this.state.patientView;

    return (
      <div className="breath-screen">
        <main className="breath-card">
          <div className="breath-logo-wrap">
            <img
              className="breath-logo"
              src="/sweatsmart-logo.png"
              alt="HidroAlly"
              width={112}
              height={112}
              onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
            />
          </div>
          <span className="breath-pill">A moment of rest</span>
          <h1 className="breath-title">HidroAlly is catching its breath...</h1>
          <p className="breath-text">
            This screen needs a moment. Your saved logs and your account are safe. Refresh the app and you will be right back in.
          </p>

          <div className="flex flex-col gap-3">
            <button type="button" onClick={this.handleReload} className="breath-primary">
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
              Refresh App
            </button>
            <button type="button" onClick={this.handleGoHome} className="breath-secondary">
              <Home className="h-5 w-5" aria-hidden="true" />
              Go to Home
            </button>
          </div>
          <p className="breath-note">Thank you for your patience, Warrior.</p>

          {showDiagnostics && (
            <section className="breath-panel" data-testid="developer-diagnostics" aria-label="Developer diagnostics">
              <p className="breath-panel-tag">
                <Bug className="h-3.5 w-3.5" aria-hidden="true" />
                Developer diagnostics · Something went wrong
              </p>
              <p className="breath-panel-hint">Only you see this part. Patients see the screen above without it.</p>
              <p className="breath-panel-error">
                {this.state.error?.name ?? 'Error'}: {this.state.error?.message || 'Unknown error'}
              </p>
              <p className="breath-panel-page">Page: {window.location.pathname}</p>
              {(this.state.error?.stack || this.state.componentStack) && (
                <details className="breath-panel-details">
                  <summary>Full technical details</summary>
                  <pre>{[this.state.error?.stack, this.state.componentStack].filter(Boolean).join('\n')}</pre>
                </details>
              )}
              <div className="flex flex-col gap-3 mt-4">
                <button type="button" onClick={this.handleCopy} className="breath-primary">
                  {this.state.copied ? <Check className="h-5 w-5" aria-hidden="true" /> : <Copy className="h-5 w-5" aria-hidden="true" />}
                  {this.state.copied ? 'Copied. Paste it to Lovable' : 'Copy Error for Lovable'}
                </button>
                <button type="button" onClick={this.handleReset} className="breath-secondary">
                  <RotateCcw className="h-5 w-5" aria-hidden="true" />
                  Try Again
                </button>
                <button type="button" onClick={() => this.setState({ patientView: true })} className="breath-secondary">
                  <Eye className="h-5 w-5" aria-hidden="true" />
                  See what patients see
                </button>
              </div>
            </section>
          )}
        </main>
      </div>
    );
  }
}

export default ErrorBoundary;
