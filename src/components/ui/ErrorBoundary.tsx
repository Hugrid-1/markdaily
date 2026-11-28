import { Component } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { errorMessage } from "../../utils/errors";
import { Button } from "./Primitives";
import { t } from "../../i18n";

interface ErrorBoundaryProps {
  children: ReactNode;
  title?: string;
}

interface ErrorBoundaryState {
  error: unknown;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    const message =
      error instanceof Error ? `${error.message}\n${error.stack ?? ""}` : String(error);
    console.error("Markdaily view error", message, info);
    this.setState({ error });
  }

  override render(): ReactNode {
    if (this.state.error === null) {
      return this.props.children;
    }

    return (
      <div className="djp-error-boundary">
        <div className="djp-error-boundary__title">
          {this.props.title ?? t("common.errorTitle")}
        </div>
        <div className="djp-error-boundary__description">
          {errorMessage(this.state.error)}
        </div>
        <Button tone="primary" onClick={() => this.setState({ error: null })}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }
}
