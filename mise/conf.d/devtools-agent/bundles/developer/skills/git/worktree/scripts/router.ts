#!/usr/bin/env -S mise x -- bun --install=fallback

import { Crust } from "@crustjs/core@^0.0.19";
import { helpPlugin } from "@crustjs/plugins@^0.1.2";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInspectCommand } from "./inspect";
import { runPolicyCommand } from "./inspect-policy";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const skillDir = resolve(scriptDir, "..");
const referencesDir = join(skillDir, "references");

const SUBCOMMANDS = ["start", "submit", "fix", "finish", "review", "continue", "tasks", "goal", "retro"];

function playbookPath(name: string): string | null {
  const path = join(referencesDir, "playbooks", `${name}.md`);
  return existsSync(path) ? path : null;
}

const app = new Crust("worktree").meta({
  description: "Resolve a worktree subcommand to its playbook.",
});

const routeCmd = app
  .sub("route")
  .meta({
    description:
      "Resolve UserRequest's first token to a playbook, or print NO_MATCH for NLP fallthrough.",
  })
  .args([
    {
      name: "request",
      type: "string",
      description: "The raw UserRequest text.",
      required: true,
    },
  ])
  .run(({ args }) => {
    const trimmed = args.request.trim();
    const [first, ...rest] = trimmed.split(/\s+/);
    const subcommand = (first ?? "").toLowerCase();

    if (!SUBCOMMANDS.includes(subcommand)) {
      console.log(JSON.stringify({ match: false, request: trimmed }));
      process.exitCode = 1;
      return;
    }

    const playbook = playbookPath(subcommand);
    if (!playbook) {
      console.error(`Missing playbook for subcommand: ${subcommand}`);
      process.exitCode = 1;
      return;
    }

    console.log(
      JSON.stringify(
        {
          match: true,
          subcommand,
          remainder: subcommand === "retro" ? trimmed.slice(first!.length).trim() : rest.join(" "),
          playbook,
        },
        null,
        2,
      ),
    );
  });

const doctorCmd = app
  .sub("doctor")
  .meta({ description: "Report Bun, mise, and worktree runtime prerequisites." })
  .run(() => {
    console.log(JSON.stringify({
      bun: typeof Bun !== "undefined",
      mise: Boolean(process.env.MISE_VERSION),
      referencesDir,
      playbooks: SUBCOMMANDS.filter((name) => playbookPath(name) !== null),
    }, null, 2));
  });

const inspectCmd = app
  .sub("inspect")
  .meta({ description: "Inspect a canonical ticket reference without changing source or workflow state." })
  .args([{ name: "ticket-ref", type: "string", required: true, description: "Exact canonical ticket reference from the configured adapter." }])
  .flags({ json: { type: "boolean", description: "Print inspection facts and the shared recovery decision as JSON." } })
  .run(async ({ args, flags }) => {
    await runInspectCommand(args["ticket-ref"], Boolean(flags.json));
  });

const policyCmd = app
  .sub("inspect-policy")
  .meta({ description: "Inspect phase policy from the designated context checkout without launching workers." })
  .flags({
    repository: { type: "string", required: true, description: "Absolute designated context checkout." },
    agent: { type: "string", required: true, description: "Selected worker agent." },
    "caller-model": { type: "string", description: "Explicit caller active selector, not a startup default." },
    "caller-provider": { type: "string", description: "Explicit caller provider." },
  })
  .run(async ({ flags }) => {
    const argv = ["--repository", flags.repository, "--agent", flags.agent];
    if (flags["caller-model"] !== undefined) argv.push("--caller-model", flags["caller-model"]);
    if (flags["caller-provider"] !== undefined) argv.push("--caller-provider", flags["caller-provider"]);
    await runPolicyCommand(argv);
  });

app.use(helpPlugin()).command(routeCmd).command(doctorCmd).command(inspectCmd).command(policyCmd).execute();
