import Ajv from "ajv@^8.17.1";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMap, isSeq, parseDocument, stringify, YAMLSeq } from "yaml@^2.8.1";
import { resolveSharedContext, resolveContextRecord, type ResolvedRecord } from "../../../../agent-core/skills/shared-context/scripts/shared-context/lib.ts";
import { validateStorePath } from "../../../../agent-core/skills/shared-context/scripts/shared-context/layout.ts";
import { ideaOperation } from "./ideas.ts";
import { artifactUpgradeLock, withRecordLocks } from "./record-locks.ts";
import selectionSchema from "../references/contracts/exploration-selection-v1.json";
import recordSchema from "../references/contracts/exploration-v1.json";
import { assertGrillingTransition, conceptMeaning, validateGrilling, type Grilling, type MeaningConcept } from "./grilling.ts";

const ajv = new Ajv({ allErrors: true, ownProperties: true });
const selectionValidator = ajv.compile(selectionSchema);
const recordValidator = ajv.compile(recordSchema);
const lockfile = fileURLToPath(new URL("../mq.lock", import.meta.url));
type Options = { repository: string; sharedContextBase?: string };
type Concept = MeaningConcept & { evidence_links?: { label: string; ref: string; exploration_id?: string }[]; grilling_confirmations?: { ref: string; exploration_id: string; sha256: string; meaning: string }[] };
export type Selection = { schemaVersion: "tracker-exploration-selection/v1"; repository: string; idea_id: string; idea_ref: string; idea_sha256: string; scope: "whole" | "selected"; concepts: Concept[] };
export type Exploration = { schemaVersion: "tracker-exploration/v1"; id: string; kind: "research" | "grilling"; title: string; selection: Selection; status: "completed" | "failed"; failure_reason?: string; findings: { concept_id: string; summary: string; citations: { title: string; url: string }[] }[]; questions: { concept_id: string; question: string }[] };
type IdeaRead = { id: string; ref: string; path: string; sha256: string; source: string; record: { repository: string; concepts: Concept[]; corrections?: unknown } };
type SavedExploration = { id: string; ref: string; path: string; sha256: string; record: Exploration | Grilling };

export async function explorationOperation(options: Options, operation: string, request: unknown): Promise<Record<string, unknown>> {
  if (!["prepare", "persist", "read", "attach", "resolve", "status"].includes(operation)) throw new Error("Unsupported exploration operation");
  if (!path.isAbsolute(options.repository)) throw new Error("Repository path must be absolute");
  const input = object(request);
  const context = await resolveSharedContext(async (command, args, cwd) => {
    const result = spawnSync(command, args, { cwd: cwd ?? options.repository, encoding: "utf8" });
    if (result.error) throw result.error;
    return { stdout: result.stdout, code: result.status ?? 1 };
  }, options.repository, options.sharedContextBase);
  if (!context || context.error) throw new Error(context?.error ?? "No repository identity is available");
  const ideaRef = operation === "persist" ? object(input.selection).idea_ref : input.idea_ref;
  if (typeof ideaRef !== "string") throw new Error("Supply a canonical idea_ref");
  if (!ideaRef.endsWith(".md")) throw new Error("Supply a canonical idea_ref");
  const ideaId = ideaRef.slice(ideaRef.lastIndexOf("/") + 1, -3);
  const ideaTarget = await resolveContextRecord(context, { kind: "idea", id: ideaId });
  if (ideaTarget.ref !== ideaRef) throw new Error("idea_ref must be the canonical idea reference in this repository");
  const currentIdea = async (): Promise<IdeaRead> => {
    const result = await ideaOperation(options, "read", ideaId);
    return (result.ideas as IdeaRead[])[0]!;
  };
  const owner = { id: ideaId, ref: ideaRef, repository: context.canonicalOrigin };
  const load = async (id: string): Promise<SavedExploration> => readExploration(await resolveContextRecord(context, { kind: "exploration", idea: ideaId, id }), id, owner);
  const history = (id: string): Promise<SavedExploration> => readHistory(load, id);
  if (operation === "status") {
    keys(input, ["idea_ref"]);
    return grillingStatus(await currentIdea(), history);
  }
  if (operation === "prepare") {
    const idea = await currentIdea();
    keys(input, ["idea_ref", "concept_ids", "expected_sha256"]);
    if (input.expected_sha256 !== undefined && input.expected_sha256 !== idea.sha256) throw new Error("Idea changed; reload its current reference");
    const scope = input.concept_ids === undefined ? "whole" : "selected";
    const ids = input.concept_ids === undefined ? idea.record.concepts.map(item => item.id) : input.concept_ids;
    if (!Array.isArray(ids) || !ids.length || ids.some(value => typeof value !== "string") || new Set(ids).size !== ids.length) throw new Error("Select a nonempty list of unique stable concept IDs");
    const concepts = ids.map(id => {
      const concept = idea.record.concepts.find(item => item.id === id);
      if (!concept) throw new Error(`Missing concept ${id}; reload the idea`);
      return { id: concept.id, text: concept.text };
    });
    const selection: Selection = { schemaVersion: "tracker-exploration-selection/v1", repository: context.canonicalOrigin, idea_id: ideaId, idea_ref: idea.ref, idea_sha256: idea.sha256, scope, concepts };
    return { ok: true, selection, idea: idea.record, meanings: Object.fromEntries(concepts.map(concept => {
      const current = idea.record.concepts.find(item => item.id === concept.id)!;
      return [concept.id, conceptMeaning(context.canonicalOrigin, ideaId, current, idea.record.corrections)];
    })), references: [idea.ref], publication: null, validation: { status: "passed", details: ["Current idea and concept identities loaded"] } };
  }
  if (operation === "persist") {
    validateExploration(input);
    const record = input as Exploration | Grilling;
    if (record.schemaVersion === "tracker-exploration/v1" && record.kind === "grilling") throw new Error("New grilling requires tracker-exploration/v2; historical v1 records are read-only");
    const idea = await currentIdea();
    assertCurrent(record.selection, idea);
    if (record.schemaVersion === "tracker-exploration/v2") {
      assertMeanings(record, idea);
      const previous = record.previous ? await history(record.previous.id) : undefined;
      if (previous && (previous.sha256 !== record.previous!.sha256 || previous.record.schemaVersion !== "tracker-exploration/v2")) throw new Error("Previous grilling snapshot changed or has another contract");
      assertGrillingTransition(record, previous?.record as Grilling | undefined);
    }
    const target = await resolveContextRecord(context, { kind: "exploration", idea: ideaId, id: record.id });
    await fs.mkdir(path.dirname(target.path!), { recursive: true });
    await validateStorePath(target.root!, path.relative(target.root!, target.path!));
    return withRecordLocks(async acquire => {
      await acquire(`${ideaTarget.path}.lock`);
      await acquire(await artifactUpgradeLock(ideaTarget.path!));
      assertCurrent(record.selection, await currentIdea());
      markdown(["-I", "raw", "-F", "raw", "--no-clobber", "-o", target.path!, 'import "github.com/harehare/okf.mq" | .'], `---\n${stringify(record)}---\n`);
      try { return await result(await history(record.id), target, true); }
      catch (error) {
        return { ok: false, persisted: true, attached: false, exploration: { id: record.id, ref: target.ref, path: target.path }, references: [target.ref], publication: null, error: error instanceof Error ? error.message : String(error), validation: { status: "failed", details: ["Exploration was persisted; readback or publication reporting failed"] } };
      }
    });
  }
  keys(input, ["attach", "resolve"].includes(operation) ? ["idea_ref", "id", "expected_sha256"] : ["idea_ref", "id"]);
  if (typeof input.id !== "string") throw new Error("Select an exploration id");
  const target = await resolveContextRecord(context, { kind: "exploration", idea: ideaId, id: input.id });
  const saved = await history(input.id);
  if (operation === "read") return result(saved, target, false);
  let attached = false;
  try {
    if (input.expected_sha256 !== saved.sha256) throw new Error("Exploration changed; read it again before attachment");
    if (operation === "attach" && (saved.record.schemaVersion !== "tracker-exploration/v1" || saved.record.kind !== "research" || saved.record.status !== "completed")) throw new Error("Only completed research can attach supporting links");
    if (operation === "resolve" && (saved.record.schemaVersion !== "tracker-exploration/v2" || saved.record.status !== "confirmed")) throw new Error("Only explicitly confirmed grilling can resolve concepts");
    return await withRecordLocks(async acquire => {
      await acquire(`${ideaTarget.path}.lock`);
      await acquire(await artifactUpgradeLock(ideaTarget.path!));
      try {
        const fresh = await currentIdea();
        if (saved.record.schemaVersion === "tracker-exploration/v2") assertMeanings(saved.record, fresh);
        else assertCurrent(saved.record.selection, fresh);
        const match = fresh.source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)!;
        const document = parseDocument(match[1]);
        const concepts = document.get("concepts", true);
        if (!isSeq(concepts)) throw new Error("Idea concepts must be a YAML sequence");
        for (const node of concepts.items) {
          if (!isMap(node)) throw new Error("Idea concept must be a YAML map");
          const conceptId = node.get("id") as string;
          if (saved.record.schemaVersion === "tracker-exploration/v2") {
            const conclusion = saved.record.conclusions.find(item => item.concept_id === conceptId);
            if (!conclusion) continue;
            const evidence = node.get("evidence_links", true);
            if (evidence !== undefined && !isSeq(evidence)) throw new Error("Existing evidence_links must be a sequence");
            for (const resolution of conclusion.resolves) {
              const research = await history(resolution.exploration_id);
              if (research.ref !== resolution.ref || research.record.schemaVersion !== "tracker-exploration/v1" || research.record.kind !== "research" || research.record.status !== "completed" || !research.record.questions.some(item => item.concept_id === conceptId)) throw new Error("Resolution must retain a real research clarification for this concept");
              const links = evidence?.items.filter(link => isMap(link) && link.get("ref") === resolution.ref && link.get("exploration_id") === resolution.exploration_id && ["NEEDS CLARIFICATION", "CLARIFIED"].includes(String(link.get("label")))) ?? [];
              if (!links.length) throw new Error("Resolution does not match a current research clarification link");
              for (const link of links) if (isMap(link)) {
                link.set("label", "CLARIFIED");
                const results = link.get("grilling_results", true) ?? new YAMLSeq<unknown>();
                if (!isSeq(results)) throw new Error("grilling_results must be a sequence");
                if (!results.items.some(item => isMap(item) && item.get("ref") === saved.ref)) results.add(document.createNode({ ref: saved.ref, exploration_id: saved.id }));
                link.set("grilling_results", results);
              }
            }
            const confirmations = node.get("grilling_confirmations", true) ?? new YAMLSeq<unknown>();
            if (!isSeq(confirmations)) throw new Error("grilling_confirmations must be a sequence");
            if (!confirmations.items.some(item => isMap(item) && item.get("ref") === saved.ref)) confirmations.add(document.createNode({ ref: saved.ref, exploration_id: saved.id, sha256: saved.sha256, meaning: saved.record.meanings[conceptId] }));
            node.set("grilling_confirmations", confirmations);
            continue;
          }
          const labels: string[] = [];
          if (saved.record.findings.some(item => item.concept_id === conceptId)) labels.push("CITATION");
          if (saved.record.questions.some(item => item.concept_id === conceptId)) labels.push("NEEDS CLARIFICATION");
          if (!labels.length) continue;
          const previous = node.get("evidence_links", true);
          if (previous !== undefined && !isSeq(previous)) throw new Error("Existing evidence_links must be a sequence");
          const links = previous ?? new YAMLSeq<unknown>();
          if (!isSeq(links)) throw new Error("evidence_links must be a sequence");
          for (const label of labels) links.add(document.createNode({ label, ref: saved.ref, exploration_id: saved.record.id }));
          node.set("evidence_links", links);
        }
        const temporary = `${ideaTarget.path}.${randomUUID()}.tmp`;
        try {
          markdown(["-I", "raw", "-F", "raw", "--no-clobber", "-o", temporary, 'import "github.com/harehare/okf.mq" | .'], `---\n${document.toString()}---\n${fresh.source.slice(match[0].length)}`);
          await validateStorePath(ideaTarget.root!, path.relative(ideaTarget.root!, ideaTarget.path!));
          if (digest(await fs.readFile(ideaTarget.path!, "utf8")) !== fresh.sha256) throw new Error("Idea changed during attachment");
          if (digest(await fs.readFile(target.path!, "utf8")) !== saved.sha256) throw new Error("Exploration changed during attachment");
          await fs.rename(temporary, ideaTarget.path!);
          attached = true;
        } finally { await fs.rm(temporary, { force: true }); }
        return { ...await result(saved, target, false), attached, publication: await publication(ideaTarget), references: [saved.ref, ideaRef] };
      } catch (error) {
        return { ok: false, exploration: saved, persisted: true, attached, references: attached ? [saved.ref, ideaRef] : [saved.ref], publication: null, error: error instanceof Error ? error.message : String(error), validation: { status: "failed", details: [attached ? "Exploration and links remain persisted; publication reporting failed" : "Exploration remains persisted; links were not attached"] } };
      }
    });
  } catch (error) {
    return { ok: false, exploration: saved, persisted: true, attached, references: attached ? [saved.ref, ideaRef] : [saved.ref], publication: null, error: error instanceof Error ? error.message : String(error), validation: { status: "failed", details: [attached ? "Exploration and links remain persisted; publication reporting failed" : "Exploration remains persisted; links were not attached"] } };
  }
}

function assertCurrent(selection: Selection, idea: IdeaRead): void {
  if (!selectionValidator(selection)) throw new Error(`Invalid exploration selection: ${ajv.errorsText(selectionValidator.errors)}`);
  if (selection.repository !== idea.record.repository || selection.idea_id !== idea.id || selection.idea_ref !== idea.ref) throw new Error("Exploration selection belongs to another idea or repository");
  if (selection.idea_sha256 !== idea.sha256) throw new Error("Idea changed since selection; prepare research again");
  const selected = new Set<string>();
  for (const concept of selection.concepts) {
    if (selected.has(concept.id) || !idea.record.concepts.some(item => item.id === concept.id && item.text === concept.text)) throw new Error("Missing, duplicate, or changed concept selection");
    selected.add(concept.id);
  }
  if (selection.scope === "whole" && selected.size !== idea.record.concepts.length) throw new Error("Whole-idea selection must include every current concept");
}

function validateExploration(value: unknown): asserts value is Exploration | Grilling {
  if (value && typeof value === "object" && "schemaVersion" in value && value.schemaVersion === "tracker-exploration/v2") {
    validateGrilling(value);
    return;
  }
  if (!recordValidator(value)) throw new Error(`Invalid exploration: ${ajv.errorsText(recordValidator.errors)}`);
  const record = value as Exploration;
  const ids = new Set(record.selection.concepts.map(item => item.id));
  if (ids.size !== record.selection.concepts.length) throw new Error("Duplicate exploration concept identities");
  const accounted = new Set<string>();
  for (const items of [record.findings, record.questions]) for (const item of items) {
    if (!ids.has(item.concept_id)) throw new Error("Findings and questions must target selected concepts");
    accounted.add(item.concept_id);
  }
  for (const finding of record.findings) for (const citation of finding.citations) {
    const url = new URL(citation.url);
    if (url.protocol !== "https:" || url.username || url.password) throw new Error("Citations require credential-free HTTPS primary-source URLs");
  }
  if (record.status === "completed" && accounted.size !== ids.size) throw new Error("Completed exploration must account for every selected concept");
}

async function readExploration(target: ResolvedRecord, id: string, owner: { id: string; ref: string; repository: string }): Promise<SavedExploration> {
  const source = await fs.readFile(target.path!, "utf8");
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error("Exploration requires leading YAML frontmatter");
  const yaml = parseDocument(match[1]);
  if (yaml.errors.length) throw new Error("Invalid exploration YAML");
  yaml.toJS({ maxAliasCount: 0 });
  const record: unknown = JSON.parse(markdown(["-I", "raw", "-F", "json", 'import "github.com/harehare/okf.mq" | okf::okf_parse(.)["frontmatter"]'], source));
  validateExploration(record);
  if (record.id !== id || record.selection.idea_id !== owner.id || record.selection.idea_ref !== owner.ref || record.selection.repository !== owner.repository) throw new Error("Exploration identity does not match its canonical owner or filename");
  return { id, ref: target.ref, path: target.path!, sha256: digest(source), record };
}

async function readHistory(load: (id: string) => Promise<SavedExploration>, id: string, seen = new Set<string>()): Promise<SavedExploration> {
  if (seen.has(id)) throw new Error("Grilling history contains a cycle");
  seen.add(id);
  const saved = await load(id);
  if (saved.record.schemaVersion === "tracker-exploration/v2") {
    const previous = saved.record.previous ? await readHistory(load, saved.record.previous.id, seen) : undefined;
    if (previous && (previous.sha256 !== saved.record.previous!.sha256 || previous.record.schemaVersion !== "tracker-exploration/v2")) throw new Error("Grilling history changed");
    assertGrillingTransition(saved.record, previous?.record as Grilling | undefined);
  }
  return saved;
}

function assertMeanings(record: Grilling, idea: IdeaRead): void {
  if (record.selection.repository !== idea.record.repository || record.selection.idea_id !== idea.id || record.selection.idea_ref !== idea.ref) throw new Error("Grilling belongs to another idea");
  for (const selected of record.selection.concepts) {
    const concept = idea.record.concepts.find(item => item.id === selected.id);
    if (!concept || record.meanings[selected.id] !== conceptMeaning(idea.record.repository, idea.id, concept, idea.record.corrections)) throw new Error("Concept meaning changed; grill the current concept again");
  }
}

async function grillingStatus(idea: IdeaRead, history: (id: string) => Promise<SavedExploration>): Promise<Record<string, unknown>> {
  const concepts = [];
  for (const concept of idea.record.concepts) {
    const meaning = conceptMeaning(idea.record.repository, idea.id, concept, idea.record.corrections);
    let completed = false;
    const confirmations = concept.grilling_confirmations ?? [];
    if (!Array.isArray(confirmations)) throw new Error("grilling_confirmations must be a sequence");
    for (const confirmation of confirmations) {
      if (confirmation.meaning !== meaning) continue;
      const saved = await history(confirmation.exploration_id);
      if (saved.ref !== confirmation.ref || saved.sha256 !== confirmation.sha256 || saved.record.schemaVersion !== "tracker-exploration/v2" || saved.record.status !== "confirmed" || saved.record.meanings[concept.id] !== meaning || !saved.record.conclusions.some(item => item.concept_id === concept.id && item.confirmation)) throw new Error("Concept confirmation does not match its saved grilling result");
      assertMeaningsForConcept(saved.record, idea, concept.id);
      completed = true;
    }
    const unresolved = (concept.evidence_links ?? []).filter(item => item.label === "NEEDS CLARIFICATION").map(item => item.ref);
    concepts.push({ id: concept.id, meaning, completed_grilling: completed, unresolved_clarifications: unresolved, grilling_ready: completed && unresolved.length === 0 });
  }
  return { ok: true, concepts, grilling_ready: concepts.every(item => item.grilling_ready), references: [idea.ref], publication: null, validation: { status: "passed", details: ["Current concept meanings and confirmed grilling results checked"] } };
}

function assertMeaningsForConcept(record: Grilling, idea: IdeaRead, id: string): void {
  const selected = record.selection.concepts.find(item => item.id === id);
  const concept = idea.record.concepts.find(item => item.id === id);
  if (!selected || !concept || record.meanings[id] !== conceptMeaning(idea.record.repository, idea.id, concept, idea.record.corrections) || record.selection.idea_id !== idea.id || record.selection.idea_ref !== idea.ref || record.selection.repository !== idea.record.repository) throw new Error("Confirmation belongs to another concept meaning");
}

async function result(saved: SavedExploration, target: ResolvedRecord, changed: boolean): Promise<Record<string, unknown>> {
  return { ok: true, exploration: saved, persisted: true, attached: false, references: [saved.ref], publication: changed ? await publication(target) : null, validation: { status: "passed", details: [`${saved.record.schemaVersion} validated`] } };
}

async function publication(target: ResolvedRecord): Promise<Record<string, unknown>> {
  const git = spawnSync("git", ["-C", target.root!, "rev-parse", "--show-toplevel"], { encoding: "utf8" });
  if (git.error) throw git.error;
  return { status: git.status === 0 ? "required" : "local-only", ref: target.ref, store: target.store, root: target.root, rule: target.publication };
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object");
  return value as Record<string, unknown>;
}
function keys(value: Record<string, unknown>, allowed: string[]): void {
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new Error("Unknown exploration request field");
}
function digest(source: string): string { return createHash("sha256").update(source).digest("hex"); }
function markdown(args: string[], input: string): string {
  const result = spawnSync("mq", ["--allow-http-import", "--lockfile", lockfile, ...args], { input, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Markdown operation failed: ${result.stderr}`);
  return result.stdout;
}
