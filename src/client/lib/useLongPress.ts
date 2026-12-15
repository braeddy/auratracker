import { useRef, type MouseEvent, type PointerEvent } from "react";

/**
 * Pressione lunga (dalla 2.30.0): dopo 500 ms senza spostarsi chiama `onLong` e il click che segue non conta.
 * Si apre anche col tasto destro (menu contestuale). Usata dal cuore dei commenti e dalle righe di «Chi ha dato aura».
 */
export function useLongPress(onLong: () => void, onTap?: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const cancel = () => {
    clearTimeout(timer.current);
    start.current = null;
  };
  return {
    handlers: {
      onClick: (e: MouseEvent) => {
        if (fired.current) {
          // il click dopo la pressione lunga non conta (né il «mi piace» né il link)
          e.preventDefault();
          fired.current = false;
          return;
        }
        onTap?.();
      },
      onPointerDown: (e: PointerEvent) => {
        fired.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          fired.current = true;
          navigator.vibrate?.(10);
          onLong();
        }, 500);
      },
      onPointerMove: (e: PointerEvent) => {
        if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel();
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
      onContextMenu: (e: MouseEvent) => {
        e.preventDefault();
        cancel();
        fired.current = true;
        onLong();
      },
    },
  };
}
