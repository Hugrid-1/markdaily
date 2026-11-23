import { useEffect, useRef, useState } from "react";
import type { MutableRefObject, PointerEvent as ReactPointerEvent } from "react";

interface SortState {
  sourceIndex: number;
  currentIndex: number;
  pointerId: number;
}

export interface SortableResult<T> {
  items: T[];
  containerRef: MutableRefObject<HTMLDivElement | null>;
  draggingIndex: number | null;
  beginDrag: (event: ReactPointerEvent<Element>, index: number) => void;
}

export function useSortable<T>(
  sourceItems: T[],
  sourceKey: string,
  onCommit: (from: number, to: number) => Promise<void> | void,
  enabled = true,
): SortableResult<T> {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<SortState | null>(null);
  const sourceItemsRef = useRef(sourceItems);
  const commitRef = useRef(onCommit);
  const [items, setItems] = useState<T[]>(sourceItems);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);

  sourceItemsRef.current = sourceItems;
  commitRef.current = onCommit;

  useEffect(() => {
    if (!stateRef.current) {
      setItems([...sourceItems]);
    }
  }, [sourceKey, sourceItems]);

  useEffect(() => {
    if (draggingIndex === null) {
      return;
    }

    const finishDrag = (commit: boolean): void => {
      const state = stateRef.current;
      stateRef.current = null;
      setDraggingIndex(null);

      if (!state) {
        return;
      }

      if (!commit || state.sourceIndex === state.currentIndex) {
        setItems([...sourceItemsRef.current]);
        return;
      }

      void (async () => {
        try {
          await commitRef.current(state.sourceIndex, state.currentIndex);
        } catch (error) {
          console.error("Sortable update failed", error);
          setItems([...sourceItemsRef.current]);
        }
      })();
    };

    const handleMove = (event: PointerEvent): void => {
      const state = stateRef.current;
      const container = containerRef.current;

      if (!state || !container || event.pointerId !== state.pointerId) {
        return;
      }

      event.preventDefault();
      const element = container.ownerDocument.elementFromPoint(
        event.clientX,
        event.clientY,
      );
      const candidate = element?.closest<HTMLElement>("[data-sort-index]");
      const targetText = candidate?.dataset.sortIndex;

      if (!targetText) {
        return;
      }

      const targetIndex = Number(targetText);
      if (
        !Number.isInteger(targetIndex) ||
        targetIndex < 0 ||
        targetIndex >= sourceItemsRef.current.length ||
        targetIndex === state.currentIndex
      ) {
        return;
      }

      const currentIndex = state.currentIndex;
      state.currentIndex = targetIndex;

      setItems((current) => {
        const next = [...current];
        const [moved] = next.splice(currentIndex, 1);

        if (moved === undefined) {
          return current;
        }

        next.splice(targetIndex, 0, moved);
        return next;
      });

      setDraggingIndex(targetIndex);
    };

    const handleEnd = (event: PointerEvent): void => {
      if (event.pointerId === stateRef.current?.pointerId) {
        finishDrag(true);
      }
    };

    const handleCancel = (event: PointerEvent): void => {
      if (event.pointerId === stateRef.current?.pointerId) {
        finishDrag(false);
      }
    };

    const documentObject = containerRef.current?.ownerDocument ?? globalThis.document;
    documentObject.addEventListener("pointermove", handleMove, {
      passive: false,
    });
    documentObject.addEventListener("pointerup", handleEnd);
    documentObject.addEventListener("pointercancel", handleCancel);

    return () => {
      documentObject.removeEventListener("pointermove", handleMove);
      documentObject.removeEventListener("pointerup", handleEnd);
      documentObject.removeEventListener("pointercancel", handleCancel);
    };
  }, [draggingIndex]);

  const beginDrag = (
    event: ReactPointerEvent<Element>,
    index: number,
  ): void => {
    if (!enabled || stateRef.current) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    stateRef.current = {
      sourceIndex: index,
      currentIndex: index,
      pointerId: event.pointerId,
    };
    setDraggingIndex(index);
  };

  return { items, containerRef, draggingIndex, beginDrag };
}
