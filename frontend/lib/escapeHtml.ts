/**
 * Escape text before placing it inside an HTML string.
 * React does this automatically, but Leaflet popups and icons take raw HTML,
 * so any user-supplied value used there must go through this function.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
