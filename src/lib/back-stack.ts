import { useEffect, useRef } from "react";

// Android back button: open popups register here so "back" closes the top popup
// instead of leaving the page. See initNative() in native.ts.
type Handler = () => void;
const stack: Handler[] = [];

/** Close the most recently opened popup. Returns false when none is open. */
export function closeTopPopup(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top();
  return true;
}

/** While `open` is true, the Android back button calls `onClose` instead of navigating. */
export function useCloseOnBack(open: boolean, onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!open) return;
    const h: Handler = () => ref.current();
    stack.push(h);
    return () => {
      const i = stack.lastIndexOf(h);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [open]);
}
