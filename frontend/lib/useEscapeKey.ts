import { useEffect, useRef } from "react";

// Open popups, oldest first. Escape closes only the one on top.
const openPopups: (() => void)[] = [];

function handleKeyDown(event: KeyboardEvent) {
  if (event.key !== "Escape") return;
  // Ignore a held-down key, or Escape that only ends text composition
  if (event.repeat || event.isComposing || event.defaultPrevented) return;
  openPopups[openPopups.length - 1]?.();
}

/**
 * Call onEscape when Escape is pressed while `active` is true and no newer
 * popup is open on top of this one.
 */
export function useEscapeKey(active: boolean, onEscape: () => void) {
  const latest = useRef(onEscape);

  useEffect(() => {
    latest.current = onEscape;
  });

  useEffect(() => {
    if (!active) return;
    const close = () => latest.current();
    if (openPopups.length === 0) {
      document.addEventListener("keydown", handleKeyDown);
    }
    openPopups.push(close);
    return () => {
      openPopups.splice(openPopups.indexOf(close), 1);
      if (openPopups.length === 0) {
        document.removeEventListener("keydown", handleKeyDown);
      }
    };
  }, [active]);
}
