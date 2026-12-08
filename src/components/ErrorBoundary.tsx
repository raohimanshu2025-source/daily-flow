import { Component, ErrorInfo, ReactNode } from "react";
import { t } from "@/lib/i18n";

interface Props { children: ReactNode; }
interface State { hasError: boolean; error: Error | null; }

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary caught:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background px-6">
          <div className="text-center max-w-sm">
            <p className="text-5xl mb-4">😵</p>
            <h2 className="text-xl font-black text-foreground mb-2">{t("err.title")}</h2>
            <p className="text-sm text-muted-foreground mb-4">
              {this.state.error?.message || t("err.body")}
            </p>
            <button
              onClick={() => { this.setState({ hasError: false, error: null }); window.location.href = '/'; }}
              className="px-6 py-3 rounded-2xl gradient-primary text-primary-foreground font-bold text-sm shadow-glow"
            >
              Go Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
