// Shared clipboard states and feedback keep React controls and offline guides consistent.
export type CopyState = "idle" | "pending" | "success" | "error";

export const copyLabels = {
  idle: "Copy",
  pending: "Copying…",
  success: "Copied",
  error: "Copy again",
} as const satisfies Record<CopyState, string>;

export const copyMessages = {
  idle: "",
  pending: "Copying to clipboard.",
  success: "Copied to clipboard. Nothing was executed.",
  error: "Clipboard unavailable. Select and copy the text manually.",
} as const satisfies Record<CopyState, string>;

/** Rejects when the Clipboard API is unavailable or the browser refuses the write. */
export async function copyText(value: string): Promise<void> {
  if (typeof navigator === "undefined" || typeof navigator.clipboard?.writeText !== "function") {
    throw new Error("Clipboard API is unavailable.");
  }

  await navigator.clipboard.writeText(value);
}
