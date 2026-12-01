/**
 * Returns true when keyboard focus is inside an editable form element or contenteditable node.
 * Global single-key / transport shortcuts MUST yield when this returns true.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof Element)) return false;
  const tagName = target.tagName.toUpperCase();
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }
  if ((target as HTMLElement).isContentEditable) {
    return true;
  }
  return Boolean(target.closest("[contenteditable='true'], input, textarea, select"));
}
