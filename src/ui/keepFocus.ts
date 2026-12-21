/**
 * The room screen is rebuilt on every snapshot, but a focused text field must not be torn out of the DOM:
 * that closes the keyboard on iOS and breaks IME composition. So when the new screen contains the same field
 * (same `data-keep` key), everything *around* the focused element is replaced while the element itself
 * (and its ancestors) stay attached. Listeners on kept ancestors are the old ones, so handlers on these
 * screens must not depend on per-render values.
 *
 * Returns false when there is nothing to keep; the caller then does a normal replaceChildren.
 */
export function replaceKeepingFocus(root: HTMLElement, nodes: HTMLElement[]): boolean {
  const active = document.activeElement;
  if (!(active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement)) return false;
  const key = active.dataset.keep;
  if (!key || !root.contains(active)) return false;
  const selector = `[data-keep="${CSS.escape(key)}"]`;
  let next: Element | null = null;
  for (const n of nodes) next ??= n.matches(selector) ? n : n.querySelector(selector);
  if (!next) return false;

  // Ancestor chains from just below the root down to the field; they must have the same shape.
  const oldPath: Element[] = [];
  for (let el: Element | null = active; el && el !== root; el = el.parentElement) oldPath.unshift(el);
  const newPath: Element[] = [];
  for (let el: Element | null = next; el; el = el.parentElement) newPath.unshift(el);
  if (oldPath.length !== newPath.length || oldPath.some((el, i) => el.tagName !== newPath[i].tagName)) return false;

  let parent: Element = root;
  let fresh: ChildNode[] = nodes;
  oldPath.forEach((kept, i) => {
    const twin = newPath[i];
    for (const c of [...parent.childNodes]) if (c !== kept) c.remove();
    const at = fresh.indexOf(twin as ChildNode);
    for (const c of fresh.slice(0, at)) parent.insertBefore(c, kept);
    for (const c of fresh.slice(at + 1)) parent.append(c);
    if (kept !== active) {
      for (const a of [...kept.attributes]) if (!twin.hasAttribute(a.name)) kept.removeAttribute(a.name);
      for (const a of [...twin.attributes]) kept.setAttribute(a.name, a.value);
      fresh = [...twin.childNodes];
      parent = kept;
    }
  });
  return true;
}
