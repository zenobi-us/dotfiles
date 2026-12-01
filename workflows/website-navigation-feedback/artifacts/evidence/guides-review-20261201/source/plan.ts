import type { Plan } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/mise/conf.d/devtools-agent/bundles/developer/skills/browsers/collect-evidence/scripts/browser-evidence/plan.ts";

export const plan: Plan = {
  schemaVersion: "collect-evidence/v2", kind: "plan",
  workId: "website-navigation-feedback", driver: "playwright",
  base: "https://zenobi-us.github.io",
  approval: { origins: ["https://zenobi-us.github.io"], confirmations: [] },
  fullPage: true,
  video: false,
  environment: { notes: "Read-only public homepage review requested by the user. Capture the full scrollable document at #guides. No clicks, credentials, publication or website edits. Internal scroll regions are not expanded." },
  tests: [{
    id: "homepage",
    claim: "Capture the homepage for Guides navigation and Reference feedback.",
    pass: "The requested homepage is visible and one full-page PNG is retained.",
    fail: "The homepage cannot be loaded or the requested capture is unavailable.",
    steps: [
      { do: "navigate", says: "Open the public Dotfiles homepage at the Guides anchor.", to: "/dotfiles/#guides" },
      { do: "expect", says: "Check that the homepage is visible.", locator: "body", visible: true },
      { do: "capture", says: "Record the loaded homepage and capture its complete scrolling content.", locator: "body", as: "homepage-content", shot: "homepage-fullpage" },
    ],
  }],
};
