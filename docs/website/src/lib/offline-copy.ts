// Activate the server-rendered CopyButton markup without shipping React in the offline document.
import { copyLabels, copyMessages, copyText, type CopyState } from "./clipboard";

export function mountOfflineCopy(root: HTMLElement): () => void {
  const pending = new WeakSet<HTMLButtonElement>();
  let cancelled = false;
  async function copy(event: MouseEvent): Promise<void> {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>("button[data-copy-value]");
    if (
      !button ||
      !root.contains(button) ||
      button.disabled ||
      button.getAttribute("aria-disabled") === "true" ||
      pending.has(button)
    )
      return;
    pending.add(button);
    updateCopyState(button, "pending");
    try {
      await copyText(button.dataset.copyValue ?? "");
      if (!cancelled) updateCopyState(button, "success");
    } catch {
      if (!cancelled) updateCopyState(button, "error");
    } finally {
      pending.delete(button);
    }
  }
  root.addEventListener("click", copy);
  return () => {
    cancelled = true;
    root.removeEventListener("click", copy);
  };
}

function updateCopyState(button: HTMLButtonElement, state: CopyState): void {
  button.dataset.copyState = state;
  button.setAttribute("aria-busy", String(state === "pending"));
  if (state === "pending") button.setAttribute("aria-disabled", "true");
  else button.removeAttribute("aria-disabled");
  if (button.dataset.copyDefaultLabel === "true") button.textContent = copyLabels[state];
  const status = button.nextElementSibling;
  if (status instanceof HTMLElement && status.hasAttribute("data-copy-status")) {
    status.dataset.copyState = state;
    status.textContent = copyMessages[state];
  }
}
