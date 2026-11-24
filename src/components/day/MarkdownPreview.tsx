import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Component, MarkdownRenderer } from "obsidian";
import type { App } from "obsidian";

interface MarkdownPreviewProps {
  app: App;
  markdown: string;
  sourcePath: string;
}

/**
 * Rendered Markdown via the standard Obsidian renderer. Each render owns a
 * fresh `Component`; it is unloaded on cleanup so listeners never leak.
 * The preview is strictly read-only: checkboxes are disabled so they can
 * never flip markdown behind the store's back.
 */
export function MarkdownPreview({
  app,
  markdown,
  sourcePath,
}: MarkdownPreviewProps): ReactNode {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) {
      return;
    }

    el.textContent = "";
    const component = new Component();
    component.load();
    let cancelled = false;

    MarkdownRenderer.render(app, markdown, el, sourcePath, component)
      .then(() => {
        if (cancelled) {
          return;
        }
        el
          .querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
          .forEach((checkbox) => {
            checkbox.disabled = true;
          });
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }
        console.error("Markdown preview failed", error);
        const fallback = document.createElement("div");
        fallback.className = "djp-markdown-preview__fallback";
        fallback.textContent = "Не удалось отобразить запись";
        el.textContent = "";
        el.appendChild(fallback);
      });

    return () => {
      cancelled = true;
      component.unload();
      el.textContent = "";
    };
  }, [app, markdown, sourcePath]);

  return <div className="djp-markdown-preview" ref={containerRef} />;
}
