// Coverage is planned scope. Only current meanings and confirmed persisted proof count.
import { fileURLToPath } from "node:url";
import { safeUpgrade } from "../../../../agent-core/skills/skill-contracts/scripts/upgrades.ts";
import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { parseDocument } from "yaml@^2.8.1";
import { validCoverage, type Coverage, type Mapping, type Proof, type Proposal } from "./coverage-schema.ts";
import { conceptMeaning } from "./grilling.ts";
import { destinationContent, destinationOperation, digest, markdown, matchesDestinationProof, object, publication, publishedIdeaSource, readDestination, recordTarget, type Destination } from "./destinations.ts";
import { isDeepStrictEqual } from "node:util";
import { validateStorePath } from "../../../../agent-core/skills/shared-context/scripts/shared-context/layout.ts";
import type { Options } from "./record-migration.ts";
import { ideaOperation } from "./ideas.ts";
import { explorationOperation } from "./explorations.ts";
import { artifactUpgradeLock, withRecordLocks } from "./record-locks.ts";

type Concept = Record<string, unknown> & { id: string; text: string };
type Idea = { id: string; ref: string; path: string; sha256: string; source: string; coverage?: Record<string, unknown>; record: Record<string, unknown> & { repository: string; concepts: Concept[] } };

function coverageQuestion(proposal: Proposal): string {
  return `Approve coverage proposal ${proposal.id}: ${JSON.stringify(proposal.mappings)}?`;
}

export async function coverageView(options: Options, idea: Idea): Promise<Record<string, unknown>> {
  const conversion = idea.record.conversion;
  const coverage: Coverage = conversion === undefined ? { schemaVersion: "tracker-coverage/v3", proposals: [] } : conversion as Coverage;
  if (!validCoverage(coverage)) throw new Error("Invalid versioned coverage metadata");
  const covered = new Set<string>();
  const destinations = new Map<string, Proof[]>();
  const savedDestinations = new Map<string, Promise<Destination>>();
  let published: Coverage | undefined;
  if (coverage.proposals.some(proposal => proposal.confirmation)) {
    const target = await recordTarget(options, "idea", idea.id);
    const source = publishedIdeaSource(target.root!, idea.path, idea.source);
    if (source) {
      const fields = JSON.parse(markdown(["-I", "raw", "-F", "json", 'import "github.com/harehare/okf.mq" | okf::okf_parse(.)["frontmatter"]'], source));
      if (fields.conversion !== undefined && !validCoverage(fields.conversion)) throw new Error("Invalid published coverage metadata");
      published = fields.conversion as Coverage | undefined;
    }
  }
  for (const proposal of coverage.proposals) {
    if (!proposal.confirmation || !published?.proposals.some(saved => isDeepStrictEqual(saved, proposal))) continue;
    for (const mapping of proposal.mappings) {
      const concept = idea.record.concepts.find(item => item.id === mapping.concept_id);
      if (!concept || conceptMeaning(idea.record.repository, idea.id, concept, idea.record.corrections) !== mapping.meaning) continue;
      let valid = true;
      for (const proof of mapping.destinations) {
        // Missing or edited destinations invalidate coverage without hiding the rest of the idea.
        try {
          const key = `${proof.kind}:${proof.id}`;
          let pending = savedDestinations.get(key);
          if (!pending) {
            pending = readDestination(options, proof.kind, proof.id);
            savedDestinations.set(key, pending);
          }
          const saved = await pending;
          if (!matchesDestinationProof(saved, proof, coverage.schemaVersion) || !["published", "local-only"].includes(saved.publication.status)) valid = false;
        } catch (error) {
          if (error instanceof Error && error.message.startsWith("Publication observation failed")) throw error;
          valid = false;
        }
      }
      if (valid) {
        covered.add(concept.id);
        destinations.set(concept.id, [...destinations.get(concept.id) ?? [], ...mapping.destinations]);
      }
    }
  }
  const counts = { covered: covered.size, total: idea.record.concepts.length };
  return {
    status: idea.record.status === "archived" ? "archived" : covered.size === counts.total ? "done" : "open",
    counts,
    concepts: idea.record.concepts.map(concept => ({ id: concept.id, checked: covered.has(concept.id), destinations: destinations.get(concept.id) ?? [] })),
  };
}

export async function coverageOperation(options: Options, operation: string, request: unknown): Promise<Record<string, unknown>> {
  const input = object(request);
  if (typeof input.idea_ref !== "string" || !input.idea_ref.endsWith(".md")) throw new Error("Supply the canonical idea_ref");
  const id = input.idea_ref.slice(input.idea_ref.lastIndexOf("/") + 1, -3);
  const target = await recordTarget(options, "idea", id);
  if (input.idea_ref !== target.ref) throw new Error("Select the canonical idea in this repository");
  const read = async () => (await ideaOperation(options, "read", id)).ideas as Idea[];
  if (operation === "status") {
    const current = (await read())[0]!;
    return { ok: true, coverage: current.coverage, ideas: [current], changes: null };
  }
  if (input.invocation !== "/to-spec" && input.invocation !== "/to-tickets") throw new Error("Conversion requires the user's explicit /to-spec or /to-tickets invocation");
  if (!["write", "propose", "confirm"].includes(operation)) throw new Error("Unsupported coverage operation");
  return withRecordLocks(async acquire => {
    await acquire(`${target.path}.lock`);
    const fresh = (await read())[0]!;
    if (input.expected_sha256 !== fresh.sha256) throw new Error("Idea changed; read current meanings before conversion");
    if (fresh.record.status === "archived") throw new Error("Archived ideas cannot enter conversion");
    const gate = await explorationOperation(options, "status", { idea_ref: fresh.ref });
    if (!gate.grilling_ready) {
      const affected = (gate.concepts as { id: string; grilling_ready: boolean }[]).filter(concept => !concept.grilling_ready).map(concept => concept.id);
      return { ok: false, affected_concepts: affected, persisted: false, changes: null, validation: { status: "blocked", details: [`Complete grilling and confirm all clarification resolutions for: ${affected.join(", ")}. Destinations remain unchanged. Do not start grilling automatically.`] } };
    }
    if (operation === "write") {
      if (input.invocation === "/to-tickets") {
        const breakdown = object(input.breakdown);
        const confirmation = object(breakdown.confirmation);
        const answer = object(confirmation.answer);
        if (confirmation.approved !== true || [confirmation.question, answer.text, answer.source].some(value => typeof value !== "string" || !value.trim())) throw new Error("Ticket publication requires genuine approval of the complete disclosed breakdown, separate from coverage confirmation");
        if (!Array.isArray(breakdown.destinations) || !breakdown.destinations.length || breakdown.destinations.some(value => object(value).kind !== "ticket")) throw new Error("/to-tickets writes the complete approved ticket breakdown, with optional existing initiative membership");
        return await destinationOperation(options, "batch", { destinations: breakdown.destinations });
      }
      const destination = object(input.destination);
      if (input.invocation === "/to-spec" && destination.kind !== "initiative") throw new Error("/to-spec writes an initiative");
      if (!["create", "update"].includes(String(destination.operation))) throw new Error("Select a normal destination create or update operation");
      return await destinationOperation(options, String(destination.operation), destination);
    }
    const previous = fresh.record.conversion as Coverage | undefined;
    const conversion: Coverage = previous ? { ...structuredClone(previous), schemaVersion: "tracker-coverage/v3" } : { schemaVersion: "tracker-coverage/v3", proposals: [] };
    if (!validCoverage(conversion)) throw new Error("Invalid saved coverage metadata");
    if (operation === "propose") {
      if (!Array.isArray(input.mappings) || !input.mappings.length) throw new Error("Propose a nonempty concept-to-destination mapping");
      const mappings: Mapping[] = [];
      const selected = new Set<string>();
      for (const value of input.mappings) {
        const mapping = object(value);
        const concept = fresh.record.concepts.find(item => item.id === mapping.concept_id);
        if (!concept || selected.has(concept.id)) throw new Error("Select unique current concept identities");
        selected.add(concept.id);
        if (typeof mapping.explanation !== "string" || !mapping.explanation.trim() || !Array.isArray(mapping.destinations) || !mapping.destinations.length) throw new Error("Explain how persisted destinations cover each concept");
        const destinations: Proof[] = [];
        for (const item of mapping.destinations) {
          const selector = object(item);
          if (!["initiative", "ticket"].includes(String(selector.kind)) || typeof selector.id !== "string") throw new Error("Select canonical destination kind and id");
          const saved = await readDestination(options, selector.kind as Proof["kind"], selector.id);
          if (saved.ref !== selector.ref) throw new Error("Use the discovered canonical destination ref");
          if (!["published", "local-only"].includes(saved.publication.status)) return { ok: false, persisted: false, changes: null, publication: saved.publication, validation: { status: "blocked", details: [`Publish destination ${saved.ref} before proposing coverage. Existing coverage is unchanged.`] } };
          destinations.push({ kind: saved.kind, id: saved.id, ref: saved.ref, sha256: saved.sha256, content_sha256: destinationContent(saved.source) });
        }
        mappings.push({ concept_id: concept.id, meaning: conceptMeaning(fresh.record.repository, fresh.id, concept, fresh.record.corrections), destinations, explanation: mapping.explanation });
      }
      const proposal: Proposal = { id: randomUUID(), mappings };
      proposal.question = coverageQuestion(proposal);
      conversion.proposals.push(proposal);
    } else {
      const proposal = conversion.proposals.find(item => item.id === input.proposal_id);
      if (!proposal || proposal.confirmation) throw new Error("Confirm one exact persisted, unconfirmed proposal");
      const confirmation = object(input.confirmation);
      proposal.confirmation = confirmation as Proposal["confirmation"];
      if (!validCoverage(conversion)) throw new Error("Coverage requires an explicit positive user answer, question, and genuine answer provenance");
      if (!proposal.question || proposal.question !== coverageQuestion(proposal) || confirmation.question !== proposal.question) throw new Error("Coverage consent must answer this exact current proposal question; propose again for historical pending proposals");
      const answer = object(confirmation.answer);
      if (previous?.proposals.some(saved => saved.confirmation?.answer.source === answer.source)) throw new Error("Coverage cannot reuse prior coverage answer provenance; obtain a new proposal-scoped user answer");
      for (const mapping of proposal.mappings) {
        const concept = fresh.record.concepts.find(item => item.id === mapping.concept_id);
        if (!concept || conceptMeaning(fresh.record.repository, fresh.id, concept, fresh.record.corrections) !== mapping.meaning) throw new Error("Proposal is stale for the current concept meaning; propose coverage again");
        for (const proof of mapping.destinations) {
          const saved = await readDestination(options, proof.kind, proof.id);
          if (!matchesDestinationProof(saved, proof, conversion.schemaVersion)) throw new Error("Destination changed since the coverage proposal; propose again before asking for confirmation");
          if (!["published", "local-only"].includes(saved.publication.status)) return { ok: false, persisted: false, changes: null, publication: saved.publication, validation: { status: "blocked", details: [`Required publication failed for ${saved.ref}. Coverage is unchanged.`] } };
        }
      }
    }
    if (previous) {
      const upgraded = await safeUpgrade({
        skill: fileURLToPath(new URL("..", import.meta.url)), owner: "file:scripts/coverage-upgrade.ts",
        artifact: fresh.path, operation: "coverage", request: conversion,
      });
      if (upgraded.status !== "completed") return { ok: false, persisted: upgraded.changed, changes: upgraded.changed ? { fields: { conversion }, dependency_edges_added: [], dependency_edges_removed: [] } : null, upgrade: upgraded, validation: { status: "failed", details: ["Coverage was saved but upgrade cleanup failed. Inspect the selected record and lock."] } };
    } else {
      await acquire(await artifactUpgradeLock(fresh.path));
      const match = fresh.source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)!;
      const document = parseDocument(match[1]);
      document.set("conversion", conversion);
      // These are projections. Public reads derive them again; unchecked source edits grant nothing.
      document.set("status", "open");
      const temporary = `${fresh.path}.${randomUUID()}.tmp`;
      try {
        markdown(["-I", "raw", "-F", "raw", "--no-clobber", "-o", temporary, 'import "github.com/harehare/okf.mq" | .'], `---\n${document.toString()}---\n${fresh.source.slice(match[0].length)}`);
        await validateStorePath(target.root!, path.relative(target.root!, fresh.path));
        if (digest(await fs.readFile(fresh.path, "utf8")) !== fresh.sha256) throw new Error("Idea changed during coverage write");
        await fs.rename(temporary, fresh.path);
      } finally { await fs.rm(temporary, { force: true }); }
    }
    try {
      const idea = (await read())[0]!;
      const observed = publication(target.root!, idea.path, idea.source);
      return { ok: true, persisted: true, proposal: operation === "confirm" ? conversion.proposals.find(item => item.id === input.proposal_id) : conversion.proposals.at(-1), ideas: [idea], coverage: idea.coverage, publication: observed, changes: { fields: { conversion }, dependency_edges_added: [], dependency_edges_removed: [] }, validation: { status: "passed", details: ["Persisted coverage proposal and current destination proof checked. Required idea publication remains separate from successful coverage."] } };
    } catch (error) {
      return { ok: false, persisted: true, references: [fresh.ref], changes: { fields: { conversion }, dependency_edges_added: [], dependency_edges_removed: [] }, error: error instanceof Error ? error.message : String(error), validation: { status: "failed", details: ["Coverage metadata remains persisted. Readback or publication failed; do not report completion."] } };
    }
  });
}
