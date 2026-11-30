import type { Plan } from "/run/media/zenobius/Store/Projects/Mine/Github/Dotfiles/mise/conf.d/devtools-agent/bundles/developer/skills/browsers/collect-evidence/scripts/browser-evidence/plan.ts";

export const plan: Plan = {
  schemaVersion: "collect-evidence/v2", kind: "plan",
  workId: "skills-getting-started", driver: "playwright",
  base: "http://127.0.0.1:4187",
  approval: { origins: ["http://127.0.0.1:4187"], confirmations: ["planning.3"] },
  environment: { notes: "User approved three fresh desktop views and the planning-guide disclosure click. No video, mobile viewport, clipboard operation, external navigation, source edits, or publication." },
  preconditions: [
    { id: "report-ready", desc: "The local engineering skills report is available.", check: { goto: "http://127.0.0.1:4187/", locator: "h1", text: "verified delivery" } },
  ],
  tests: [
    {
      id: "overview",
      claim: "Review the report title, overview, and documentation routes.",
      pass: "The report overview identifies the entry path and the four documentation routes.",
      fail: "The overview or its documentation routes are absent.",
      requires: ["report-ready"],
      steps: [
        { do: "navigate", says: "Open the local report.", to: "/" },
        { do: "scroll", says: "Scroll to the overview.", locator: "#overview" },
        { do: "expect", says: "Check that the overview offers the first-ticket tutorial.", locator: "#overview", text: "Inspect your first ticket", shot: "overview-routes" },
      ],
    },
    {
      id: "tutorial",
      claim: "Review the first read-only tutorial step and its prompt.",
      pass: "The tutorial explains how to locate context and identifies what to look for.",
      fail: "The context prompt or expected observation is absent.",
      requires: ["report-ready"],
      steps: [
        { do: "navigate", says: "Open the report at the first-ticket tutorial.", to: "/#tutorial" },
        { do: "scroll", says: "Scroll to the first tutorial step.", locator: "#tutorial .lesson > li:first-child" },
        { do: "expect", says: "Check that the first step provides a read-only context prompt.", locator: "#tutorial .lesson > li:first-child", text: "Do not initialize or migrate storage.", shot: "tutorial-context-step" },
      ],
    },
    {
      id: "planning",
      claim: "Review the expanded planning guide and its idea-to-ticket flowchart.",
      pass: "Opening the planning guide exposes the workflow diagram and ordered planning steps.",
      fail: "The guide does not open or its workflow diagram is absent.",
      requires: ["report-ready"],
      steps: [
        { do: "navigate", says: "Open the report at the task guides.", to: "/#howto" },
        { do: "scroll", says: "Scroll to Plan a new piece of work.", locator: "#plan-guide > summary" },
        { do: "click", says: "Expand Plan a new piece of work.", locator: "#plan-guide > summary" },
        { do: "scroll", says: "Scroll to the planning workflow diagram.", locator: "#plan-guide .diagram" },
        { do: "expect", says: "Check that the planning workflow diagram is visible.", locator: "#plan-guide svg", visible: true, shot: "planning-flowchart" },
      ],
    },
  ],
};
