import { Component, ErrorInfo, ReactNode } from "react";
import { t } from "@/lib/i18n";
import { isChunkError } from "@/lib/load-problem";
import { reportError } from "@/lib/track";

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
    reportError("screen", error);
  }

  render() {
    if (this.state.hasError) {
      // A screen that could not be downloaded: try the same screen again. Anything else: go home.
      const chunk = isChunkError(this.state.error);
      return (
        <div className="min-h-screen flex items-center justify-center bg-background px-6">
          <div className="text-center max-w-sm">
            <p className="text-5xl mb-4">😵</p>
            <h2 className="text-xl font-black text-foreground mb-2">{t(chunk ? "err.chunkTitle" : "err.title")}</h2>
            <p className="text-sm text-muted-foreground mb-4">
              {t(chunk ? "err.chunkBody" : "err.body")}
            </p>
            <button
              onClick={() => { if (chunk) window.location.reload(); else window.location.href = '/'; }}
              className="min-h-11 px-6 py-3 rounded-2xl gradient-primary text-primary-foreground font-bold text-sm shadow-glow"
            >
              {t(chunk ? "load.retry" : "err.home")}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
