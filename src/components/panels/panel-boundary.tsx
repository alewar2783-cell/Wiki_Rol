"use client";

import { Component, type ReactNode } from "react";
import { es } from "@/i18n/es";

type Props = {
  children: ReactNode;
  /** Una pantalla puede mandar a otra dirección (p. ej. «Mi diario» a su página). */
  onRedirect: (href: string) => void;
  onRetry: () => void;
};
type State = { failed: "missing" | "error" | null };

const digestOf = (error: unknown) =>
  typeof error === "object" && error && "digest" in error ? String(error.digest) : "";

/**
 * Lo que falla en un panel lateral queda en ese panel. Una pantalla que no existe y una que no se puede ver dan el mismo
 * mensaje (PERMISSIONS F-20).
 */
export class PanelBoundary extends Component<Props, State> {
  override state: State = { failed: null };

  static getDerivedStateFromError(error: unknown): State {
    const digest = digestOf(error);
    if (digest.startsWith("NEXT_REDIRECT")) return { failed: "missing" };
    return { failed: digest.startsWith("NEXT_HTTP_ERROR") ? "missing" : "error" };
  }

  override componentDidCatch(error: unknown) {
    // "NEXT_REDIRECT;replace;/w/eldoria/linea?linea=…;307;"
    const parts = digestOf(error).split(";");
    if (parts[0] === "NEXT_REDIRECT") this.props.onRedirect(parts.slice(2, -2).join(";"));
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    const missing = this.state.failed === "missing";
    return (
      <div className="text-wiki-muted flex flex-col items-start gap-3 py-6">
        <p role="alert">{missing ? es.panels.missing : es.panels.failed}</p>
        {!missing && (
          <button
            type="button"
            className="bg-wiki-hover text-wiki-text rounded-wiki min-h-9 px-3 font-semibold"
            onClick={() => {
              this.setState({ failed: null });
              this.props.onRetry();
            }}
          >
            {es.panels.retry}
          </button>
        )}
      </div>
    );
  }
}
