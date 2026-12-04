/** Kleine DOM-Helfer für die Benutzeroberfläche. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  parent?: HTMLElement,
  html?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}

/** Setzt Text nur, wenn er sich geändert hat (vermeidet unnötige Layouts). */
export function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Klick + Touch zuverlässig (ohne 300ms-Verzögerung). */
export function onTap(e: HTMLElement, fn: (ev: Event) => void): void {
  e.addEventListener('click', (ev) => {
    ev.stopPropagation();
    fn(ev);
  });
}

const lastHtml = new WeakMap<HTMLElement, string>();

/** Setzt innerHTML nur bei Änderung (verhindert Neuaufbau und Flackern jedes Frame). */
export function setHtml(e: HTMLElement, html: string): void {
  if (lastHtml.get(e) === html) return;
  lastHtml.set(e, html);
  e.innerHTML = html;
}
