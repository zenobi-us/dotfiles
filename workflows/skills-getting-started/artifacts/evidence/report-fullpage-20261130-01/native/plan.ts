import type { Plan } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/mise/conf.d/devtools-agent/bundles/developer/skills/browsers/collect-evidence/scripts/browser-evidence/plan.ts";

export const plan: Plan = {
  schemaVersion: "collect-evidence/v2", kind: "plan",
  workId: "skills-getting-started", driver: "playwright",
  base: "http://127.0.0.1:4187", fullPage: true,
  approval: { origins: ["http://127.0.0.1:4187"], confirmations: ["expanded-report.2"] },
  environment: { account: "None; local standalone report", notes: "User requested one large scrollable screenshot with all sections expanded for zoomable annotation. One original full-page PNG, no stitching, no video, no source edits or publication. Internal horizontal diagram scroll regions retain their rendered state." },
  tests: [{
    id: "expanded-report",
    claim: "Review the entire report as one full-page image with every disclosure expanded.",
    pass: "Every disclosure is open and one original full-page screenshot contains the report from heading to footer.",
    fail: "A disclosure remains closed, the report footer is absent, or full-page capture fails.",
    steps: [
      { do: "navigate", says: "Open the local skills report.", to: "/" },
      { do: "click", says: "Select Expand all details.", locator: "#expand" },
      { do: "expect", says: "Check that no disclosure remains closed.", locator: "details:not([open])", visible: false },
      { do: "expect", says: "Check that the report footer is present.", locator: "footer", text: "Resolve → clarify → record → inspect → deliver." },
      { do: "scroll", says: "Return to the report heading and capture the complete expanded page.", locator: "header", shot: "entire-expanded-report" },
    ],
  }],
};
