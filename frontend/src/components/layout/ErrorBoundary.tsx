import React from "react";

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
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Unexpected rendering error",
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error("[ToolLens] UI ErrorBoundary caught:", error, info.componentStack);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isTr =
      typeof navigator !== "undefined" &&
      navigator.language.toLowerCase().startsWith("tr");

    return (
      <div
        role="alert"
        className="h-screen w-screen flex items-center justify-center p-6"
        style={{
          background: "var(--color-background-body, #000000)",
          color: "var(--color-text-primary, #f4f4f5)",
        }}
      >
        <div
          className="max-w-md w-full rounded-2xl border p-6 space-y-4"
          style={{
            background: "var(--color-background-surface, #111113)",
            borderColor: "var(--border, rgba(255,255,255,0.12))",
          }}
        >
          <h1 className="text-lg font-semibold m-0">
            {isTr ? "Arayüzde beklenmeyen bir hata oluştu" : "Something went wrong in the UI"}
          </h1>
          <p
            className="text-sm m-0"
            style={{ color: "var(--color-text-secondary, #a1a1aa)" }}
          >
            {isTr
              ? "Sayfayı yeniden yükleyerek devam edebilirsiniz. Hata sürerse geliştirici konsolunu kontrol edin."
              : "Reload the page to continue. If the problem persists, check the developer console."}
          </p>
          <pre
            className="text-xs rounded-lg p-3 overflow-auto max-h-28 m-0"
            style={{
              background: "var(--color-background-body, #09090b)",
              color: "var(--color-text-secondary, #d4d4d8)",
            }}
          >
            {this.state.message}
          </pre>
          <button
            type="button"
            onClick={this.handleReload}
            className="px-4 py-2 rounded-lg text-sm font-medium cursor-pointer"
            style={{
              background: "var(--accent, #2563eb)",
              color: "var(--accent-fg, #ffffff)",
            }}
          >
            {isTr ? "Yeniden Yükle" : "Reload"}
          </button>
        </div>
      </div>
    );
  }
}
