import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import type { App } from "obsidian";
import {
  joinMarkdownBlocks,
  splitMarkdownBlocks,
} from "../../utils/markdown-blocks";
import { t } from "../../i18n";
import { MarkdownPreview } from "./MarkdownPreview";

interface LiveEditorProps {
  app: App;
  draft: string;
  sourcePath: string;
  /** Called with the joined note text after every block edit. */
  onDraftChange: (next: string) => void;
  placeholder: string;
}

/**
 * Obsidian-style live preview without CodeMirror: the note is split into
 * blocks (blank-line separated, heading starts a block, code fences stay
 * intact). The focused block shows raw Markdown in an auto-sized textarea;
 * every other block renders through the standard Obsidian renderer. Leaving
 * a block re-renders it — styles appear "as soon as you finish the
 * fragment". The draft string stays the single source of truth: block
 * splicing is byte-exact (join(split(x)) === x), so autosave/flush behave
 * exactly like the plain-text editor.
 */
export function LiveEditor({
  app,
  draft,
  sourcePath,
  onDraftChange,
  placeholder,
}: LiveEditorProps): ReactNode {
  const [blocks, setBlocks] = useState<string[]>(() =>
    splitMarkdownBlocks(draft),
  );
  const [active, setActive] = useState<number | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const activeRef = useRef<number | null>(null);
  const lastLocal = useRef<string>(draft);
  const blocksRef = useRef(blocks);

  activeRef.current = active;
  blocksRef.current = blocks;

  // External draft changes (day switch, external file edit) re-split blocks.
  useEffect(() => {
    if (draft !== lastLocal.current) {
      lastLocal.current = draft;
      setBlocks(splitMarkdownBlocks(draft));
      setActive(null);
    }
  }, [draft]);

  const commit = (next: string[], joined: string): void => {
    lastLocal.current = joined;
    setBlocks(next);
    onDraftChange(joined);
  };

  /** Switch the active block, re-splitting the block we leave so freshly
   * typed paragraphs become separate blocks. */
  const switchActive = (index: number | null, caret?: number): void => {
    const current = activeRef.current;
    const source = blocksRef.current;

    if (current === index) {
      if (caret !== undefined) {
        pendingCaret.current = caret;
      }
      return;
    }

    let next = source;
    let target = index;

    if (current !== null) {
      const leaving = source[current];
      if (leaving !== undefined) {
        const parts = splitMarkdownBlocks(leaving);
        if (parts.length > 1) {
          next = [
            ...source.slice(0, current),
            ...parts,
            ...source.slice(current + 1),
          ];
          if (target !== null && target > current) {
            target += parts.length - 1;
          }
        }
      }
    }

    pendingCaret.current = caret ?? null;
    if (next !== source) {
      // join(split(x)) === x, so the note text is unchanged here.
      lastLocal.current = joinMarkdownBlocks(next);
      setBlocks(next);
    }
    setActive(target);
  };

  const mergeWithPrev = (): void => {
    const current = activeRef.current;
    const source = blocksRef.current;
    if (current === null || current <= 0) {
      return;
    }

    const prev = source[current - 1] ?? "";
    const value = source[current] ?? "";
    const caret = prev.length + 1;
    const next = [
      ...source.slice(0, current - 1),
      `${prev}\n${value}`,
      ...source.slice(current + 1),
    ];
    pendingCaret.current = caret;
    commit(next, joinMarkdownBlocks(next));
    setActive(current - 1);
  };

  const mergeWithNext = (): void => {
    const current = activeRef.current;
    const source = blocksRef.current;
    if (current === null || current >= source.length - 1) {
      return;
    }

    const value = source[current] ?? "";
    const nextBlock = source[current + 1] ?? "";
    const next = [
      ...source.slice(0, current),
      `${value}\n${nextBlock}`,
      ...source.slice(current + 2),
    ];
    pendingCaret.current = value.length;
    commit(next, joinMarkdownBlocks(next));
    // Same block index: it just grew downwards.
    setActive(current);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    const ta = event.currentTarget;
    const { selectionStart, selectionEnd, value } = ta;
    const current = activeRef.current;
    const count = blocksRef.current.length;

    if (event.key === "ArrowUp" && selectionStart === 0 && selectionEnd === 0) {
      if (current !== null && current > 0) {
        event.preventDefault();
        switchActive(current - 1);
      }
      return;
    }

    if (
      event.key === "ArrowDown" &&
      selectionStart === value.length &&
      selectionEnd === value.length
    ) {
      if (current !== null && current < count - 1) {
        event.preventDefault();
        switchActive(current + 1, 0);
      }
      return;
    }

    if (
      event.key === "Backspace" &&
      selectionStart === 0 &&
      selectionEnd === 0
    ) {
      if (current !== null && current > 0) {
        event.preventDefault();
        mergeWithPrev();
      }
      return;
    }

    if (
      event.key === "Delete" &&
      selectionStart === value.length &&
      selectionEnd === value.length
    ) {
      if (current !== null && current < count - 1) {
        event.preventDefault();
        mergeWithNext();
      }
    }
  };

  // Focus and restore the caret when the active block changes; plain typing
  // only re-sizes the textarea so the caret stays where the user is typing.
  const focusedIndexRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (ta === null) {
      return;
    }

    const caretPending = pendingCaret.current;
    pendingCaret.current = null;

    if (focusedIndexRef.current !== active || caretPending !== null) {
      const pos = Math.min(
        Math.max(0, caretPending ?? ta.value.length),
        ta.value.length,
      );
      ta.focus();
      ta.setSelectionRange(pos, pos);
    }

    // Clearing the inline height resets to the CSS value, then the dynamic
    // scroll height re-applies (the rule allows both patterns).
    ta.setCssProps({ height: "" });
    ta.setCssProps({ height: `${ta.scrollHeight}px` });
    focusedIndexRef.current = active;
  }, [active, blocks]);

  const isEmptyDraft = blocks.length === 1 && blocks[0] === "";

  return (
    <div className="djp-live-editor">
      {blocks.map((block, index) =>
        index === active ? (
          <textarea
            key={index}
            ref={taRef}
            className="djp-live-block-input"
            value={block}
            rows={1}
            spellCheck
            aria-label={t("liveEditor.blockAria")}
            placeholder={isEmptyDraft ? placeholder : undefined}
            onChange={(event) => {
              const value = event.currentTarget.value;
              const next = [...blocksRef.current];
              next[index] = value;
              commit(next, joinMarkdownBlocks(next));
              // Auto-size while typing: clear, then measure.
              const ta = event.currentTarget;
              ta.setCssProps({ height: "" });
              ta.setCssProps({ height: `${ta.scrollHeight}px` });
            }}
            onKeyDown={handleKeyDown}
            onBlur={() => switchActive(null)}
          />
        ) : (
          <div
            key={index}
            className={`djp-live-block${block.trim() === "" ? " is-empty" : ""}`}
            role="button"
            tabIndex={0}
            aria-label={t("liveEditor.editAria")}
            onClick={() => switchActive(index)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                switchActive(index);
              }
            }}
          >
            <MarkdownPreview app={app} markdown={block} sourcePath={sourcePath} />
          </div>
        ),
      )}
    </div>
  );
}
