/**
 * True when keyboard focus is inside the given element, or inside the overlay
 * pane (dialog) that hosts it. Screens use this to claim a global function-key
 * shortcut only while the user is actually working in them.
 */
export function hasFocusWithin(host: HTMLElement): boolean {
  const active = host.ownerDocument.activeElement;

  if (!active || active === host.ownerDocument.body) {
    return false;
  }

  const scope = host.closest('.cdk-overlay-pane') ?? host;
  return scope.contains(active);
}
