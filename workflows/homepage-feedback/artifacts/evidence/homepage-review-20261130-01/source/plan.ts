import type { Plan } from "/home/zenobius/.omp/agent/bundles/developer/skills/browsers/collect-evidence/scripts/browser-evidence/plan.ts";
export const plan: Plan = {
  schemaVersion: "collect-evidence/v2",
  kind: "plan",
  workId: "homepage-feedback",
  driver: "playwright",
  base: "https://zenobi-us.github.io/dotfiles/",
  approval: { origins: ["https://zenobi-us.github.io"], confirmations: [] },
  fullPage: true,
  video: false,
  environment: { notes: "Public homepage, anonymous isolated browser. Read-only navigation and one full-page image. No links, forms, credentials, disclosure expansion, mobile checks or video. Assertions establish homepage URL and visible main content only, not full functional correctness." },
  tests: [{
    id: "homepage",
    claim: "Review the public Dotfiles homepage in its initial state",
    pass: "The requested homepage URL remains loaded and main content is visible, with a full-page image for human feedback.",
    fail: "The requested homepage does not load or main content is not visible.",
    steps: [
      { do: "navigate", says: "Open the public Dotfiles homepage without signing in.", to: "https://zenobi-us.github.io/dotfiles/" },
      { do: "expect", says: "Confirm the browser remains on the requested homepage.", url: "^https://zenobi-us\\.github\\.io/dotfiles/?$" },
      { do: "expect", says: "Confirm the homepage main content is visible.", locator: "main", visible: true },
      { do: "wait", says: "Capture the complete homepage for feedback without activating any controls.", locator: "main", shot: "homepage-initial" }
    ]
  }]
};
export default plan;
