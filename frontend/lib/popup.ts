// Popups that are open now, the newest last. Only the newest one holds the keyboard.
const openPopups: HTMLElement[] = [];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keep the Tab key inside the newest popup, so nobody gets lost behind it. */
function handleTab(event: KeyboardEvent) {
  const popup = openPopups[openPopups.length - 1];
  if (event.key !== "Tab" || event.defaultPrevented || !popup) return;
  const controls = [...popup.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) => element.getClientRects().length > 0,
  );
  const first = controls[0] ?? popup;
  const last = controls[controls.length - 1] ?? popup;
  const current = document.activeElement;
  const leaving = event.shiftKey
    ? current === first || current === popup
    : current === last;
  if (leaving || !popup.contains(current)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

/** Use as the `ref` of a popup: moves the focus in, and back out when it closes. */
export function attachPopup(popup: HTMLElement | null) {
  if (!popup) return;
  const before = document.activeElement;
  if (openPopups.length === 0) document.addEventListener("keydown", handleTab);
  openPopups.push(popup);
  if (!popup.contains(before)) {
    (popup.querySelector<HTMLElement>("[data-autofocus]") ?? popup).focus({
      preventScroll: true,
    });
  }
  return () => {
    openPopups.splice(openPopups.indexOf(popup), 1);
    if (openPopups.length === 0) {
      document.removeEventListener("keydown", handleTab);
    }
    if (before instanceof HTMLElement && before.isConnected) {
      before.focus({ preventScroll: true });
    }
  };
}

/** Spread on the panel of a popup. `label` is its name for screen readers. */
export function popupProps(label: string) {
  return {
    ref: attachPopup,
    role: "dialog",
    "aria-modal": true,
    "aria-label": label,
    tabIndex: -1,
  } as const;
}
