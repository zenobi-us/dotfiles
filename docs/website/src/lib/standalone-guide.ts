// Bundled into the standalone document; it never fetches a CDN or executes copied prompts.
import { mountGuide } from "./guide-browser";
import { mountOfflineCopy } from "./offline-copy";
const root = document.getElementById("main")!;
mountGuide(root);
mountOfflineCopy(root);
const details = [...root.querySelectorAll("details")];
document.getElementById("expand")!.addEventListener("click", () =>
  details.forEach((detail) => {
    detail.open = true;
  }),
);
document.getElementById("collapse")!.addEventListener("click", () =>
  details.forEach((detail) => {
    detail.open = false;
  }),
);
document.getElementById("print")!.addEventListener("click", () => window.print());
let printState: boolean[] = [];
window.addEventListener("beforeprint", () => {
  printState = details.map((detail) => detail.open);
  details.forEach((detail) => {
    detail.open = true;
  });
});
window.addEventListener("afterprint", () =>
  details.forEach((detail, index) => {
    detail.open = printState[index] ?? false;
  }),
);
