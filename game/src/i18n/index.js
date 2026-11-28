import { hu } from "./hu.js";

// The game ships in Hungarian. Add another language module with the same shape and switch it here.
export const TEXT = hu;

/** Escapes text before it is placed into an HTML template string. */
export const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
  );
