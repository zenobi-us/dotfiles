import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { isMap, isScalar, isSeq, parseDocument, stringify, type Scalar } from "yaml@^2.8.1";
import { resolveContextRecord, resolveSharedContext, type ResolvedRecord } from "../../../../agent-core/skills/shared-context/scripts/shared-context/lib.ts";
import { validateStorePath } from "../../../../agent-core/skills/shared-context/scripts/shared-context/layout.ts";
import { assertRecord } from "./record-schema.ts";
import { coverageView } from "./coverage.ts";
import { applyCorrection, proposeCorrection } from "./corrections.ts";
import { explorationOperation } from "./explorations.ts";
import { artifactUpgradeLock, withRecordLocks } from "./record-locks.ts";

type IdeaConcept = Record<string, unknown> & { id: string; text: string };
type Idea = Record<string, unknown> & { concepts: IdeaConcept[] };
type IdeaResult = { id: string; ref: string; path: string; record: Idea; sha256: string; source: string };
type Options = { repository: string; sharedContextBase?: string };
const lockfile = fileURLToPath(new URL("../mq.lock", import.meta.url));

export async function ideaOperation(options: Options, operation: string, id?: string, request?: unknown): Promise<Record<string, unknown>> {
  if (!["create", "read", "list", "update", "check", "propose-correction", "correct"].includes(operation)) throw new Error("Unsupported idea operation");
  if (operation !== "list" && !id) throw new Error("Select an idea with --idea <id>");
  if (!path.isAbsolute(options.repository)) throw new Error("Repository path must be absolute");
  const context = await resolveSharedContext(async (command, args, cwd) => {
    const result = spawnSync(command, args, { cwd: cwd ?? options.repository, encoding: "utf8" });
    if (result.error) throw result.error;
    return { stdout: result.stdout, code: result.status ?? 1 };
  }, options.repository, options.sharedContextBase);
  if (!context || context.error) throw new Error(context?.error ?? "No repository identity is available");
  const collection = await resolveContextRecord(context, { kind: "ideas" });
  const target = id ? await resolveContextRecord(context, { kind: "idea", id }) : collection;
  return withRecordLocks(async acquire => {
    let ideas: Record<string, unknown>[];
    let changedFields: Record<string, unknown> | null = null;
    let correction: Record<string, unknown> = {};
    let persisted = false;
    try {
      if (operation === "list") {
        let names: string[];
        try { names = await fs.readdir(collection.path!); } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
          names = [];
        }
        ideas = [];
        for (const name of names.sort()) {
          if (!name.endsWith(".md")) continue;
          const record = await resolveContextRecord(context, { kind: "idea", id: name.slice(0, -3) });
          ideas.push(await readIdea(record, name.slice(0, -3), context.canonicalOrigin));
        }
      } else if (operation === "read" || operation === "check") {
        ideas = [await readIdea(target, id!, context.canonicalOrigin)];
      } else {
        await fs.mkdir(collection.path!, { recursive: true });
        await validateStorePath(target.root!, path.relative(target.root!, target.path!));
        await acquire(`${target.path}.lock`);
        await acquire(await artifactUpgradeLock(target.path!));
        if (operation === "create") {
          const fields = object(request);
          const next = { ...fields, repository: fields.repository ?? context.canonicalOrigin, status: fields.status ?? "open" };
          if (Object.hasOwn(fields, "conversion") || Object.hasOwn(fields, "corrections") || Array.isArray(fields.concepts) && fields.concepts.some(concept => Object.hasOwn(object(concept), "coverage"))) throw new Error("Capture cannot establish coverage or correction approval");
          assertRecord(next, "idea", { expectedId: id });
          if (next.repository !== context.canonicalOrigin || next.status !== "open") throw new Error("New ideas must belong to this repository and start open");
          writeMarkdown(target.path!, `---\n${stringify(next)}---\n`, true);
          persisted = true;
          changedFields = next;
        } else {
          const update = object(request);
          const current = await readIdea(target, id!, context.canonicalOrigin);
          if (update.expected_sha256 !== current.sha256) throw new Error("Idea changed since approval; read it again before updating");
          let fields: Record<string, unknown>;
          if (operation === "propose-correction") {
            const proposed = proposeCorrection(current, update);
            fields = proposed.fields ?? {};
            correction = { recommendation: proposed.recommendation, proposal: proposed.proposal ?? null, persisted: !!proposed.fields };
          } else if (operation === "correct") {
            const applied = applyCorrection(current, update);
            const answer = applied.proposal.confirmation!.answer;
            const seen = new Set<string>();
            for (const concept of current.record.concepts) {
              for (const value of (concept.grilling_confirmations ?? []) as Record<string, unknown>[]) {
                const explorationId = String(value.exploration_id);
                if (seen.has(explorationId)) continue;
                seen.add(explorationId);
                const result = await explorationOperation(options, "read", { idea_ref: current.ref, id: explorationId });
                const interview = object(object(result.exploration).record);
                if ((interview.conclusions as { confirmation?: { answer: { source: string } } }[]).some(item => item.confirmation?.answer.source === answer.source)) throw new Error("Correction requires a new user answer, not reused grilling consent");
              }
            }
            fields = applied.fields;
            correction = { recommendation: "correction", proposal: applied.proposal, persisted: true };
          } else {
          if (update.approved !== true || typeof update.expected_sha256 !== "string") throw new Error("Idea updates require explicit approval and the read result's expected_sha256");
          if (Object.keys(update).some(key => !["approved", "expected_sha256", "fields", "confirmation"].includes(key))) throw new Error("Unknown idea update option");
          fields = object(update.fields);
          if (!Object.keys(fields).length || Object.keys(fields).some(key => !["title", "expansion", "concepts", "concept_changes", "suggestions", "relationships", "status"].includes(key))) throw new Error("Update only approved idea content; identity and original text are immutable");
          if (fields.status !== undefined && !["open", "archived"].includes(String(fields.status))) throw new Error("Capture updates cannot establish conversion completion");
          if ((fields.concepts !== undefined || fields.concept_changes !== undefined) && (current.record.conversion || current.record.corrections || current.record.concepts.some(concept => concept.grilling_confirmations))) {
            const confirmation = object(update.confirmation);
            const answer = object(confirmation.answer);
            const question = `Approve checklist update at ${current.sha256}: ${JSON.stringify(fields)}?`;
            if (confirmation.approved !== true || confirmation.question !== question || [answer.text, answer.source].some(value => typeof value !== "string" || !value.trim())) throw new Error("Checklist changes require a new explicit user answer for the exact current update; use correction proposals for confirmed wording");
          }
          if (fields.concept_changes !== undefined) {
            if (fields.concepts !== undefined) throw new Error("Use either wording corrections or explicit concept add/remove operations");
            const changes = object(fields.concept_changes);
            if (!Object.keys(changes).length || Object.keys(changes).some(key => !["add", "remove"].includes(key))) throw new Error("Use explicit concept add or remove operations");
            const additions = changes.add ?? [];
            const removals = changes.remove ?? [];
            if (!Array.isArray(additions) || !Array.isArray(removals) || removals.some(id => typeof id !== "string") || new Set(removals).size !== removals.length || removals.some(id => !current.record.concepts.some(concept => concept.id === id))) throw new Error("Remove only unique current concept IDs");
            const existing = new Set(current.record.concepts.map(concept => concept.id));
            const added = additions.map(item => {
              const concept = object(item);
              if (Object.keys(concept).some(key => !["id", "text"].includes(key)) || typeof concept.id !== "string" || existing.has(concept.id)) throw new Error("Add a new concept identity with id and text only");
              existing.add(concept.id);
              return { id: concept.id, text: concept.text, meaning_revision: randomUUID() };
            });
            fields.concepts = [...current.record.concepts.filter(concept => !removals.includes(concept.id)), ...added];
            delete fields.concept_changes;
          } else if (fields.concepts !== undefined) {
            if (!Array.isArray(fields.concepts)) throw new Error("concepts must be a list");
            const existing = new Map(current.record.concepts.map(item => [item.id, item]));
            if (fields.concepts.length !== existing.size || fields.concepts.some(item => !existing.has(object(item).id as string))) throw new Error("Approved wording and order updates must retain every concept identity");
            fields.concepts = fields.concepts.map(item => {
              const concept = object(item);
              const saved = existing.get(concept.id as string)!;
              if (concept.text !== saved.text && (current.record.corrections || current.record.conversion || saved.grilling_confirmations)) throw new Error("Propose a correction and obtain current scoped user approval before changing confirmed concepts");
              return { ...saved, text: concept.text, ...(concept.text !== saved.text ? { meaning_revision: randomUUID() } : {}) };
            });
          }
          }
          const relationshipEdit = fields.relationships === undefined ? undefined : editRelationships(current.record.relationships as Record<string, unknown>[], fields.relationships);
          if (relationshipEdit) fields.relationships = relationshipEdit.records;
          const next = { ...object(current.record), ...fields };
          assertRecord(next, "idea", { expectedId: id });
          changedFields = Object.fromEntries(Object.entries(fields).filter(([key, value]) => !isDeepStrictEqual(current.record[key], value)));
          if (Object.keys(changedFields).length) {
            const source = current.source as string;
            const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
            if (!match) throw new Error("Idea requires leading YAML frontmatter");
            const document = parseDocument(match[1]);
            if (document.errors.length) throw new Error("Invalid idea YAML");
            for (const [key, value] of Object.entries(changedFields)) {
              if (key === "concepts") {
                const sequence = document.get(key, true);
                if (!isSeq(sequence)) throw new Error("concepts must be a YAML sequence");
                const nodes = new Map(sequence.items.map(node => {
                  if (!isMap(node)) throw new Error("Concept must be a YAML map");
                  return [node.get("id"), node] as const;
                }));
                sequence.items = (value as Idea["concepts"]).map(concept => {
                  const node = nodes.get(concept.id);
                  if (!node) return document.createNode(concept);
                  if (node.get("text") !== concept.text) node.set("text", concept.text);
                  if (node.get("meaning_revision") !== concept.meaning_revision) {
                    node.set("meaning_revision", concept.meaning_revision);
                    const evidence = node.get("evidence_links", true);
                    if (isSeq(evidence)) for (const link of evidence.items) {
                      if (isMap(link) && link.get("label") === "CLARIFIED") link.set("label", "NEEDS CLARIFICATION");
                    }
                  }
                  return node;
                });
              } else if (key === "relationships" && relationshipEdit) {
                const sequence = document.get(key, true);
                if (!isSeq(sequence)) throw new Error("relationships must be a YAML sequence");
                sequence.items = relationshipEdit.records.map((relationship, index) => {
                  const savedIndex = relationshipEdit.indices[index];
                  if (savedIndex === null) return document.createNode(relationship);
                  const node = sequence.items[savedIndex!];
                  if (!isMap(node)) throw new Error("Relationship must be a YAML map");
                  for (const field of ["kind", "name", "ref"]) {
                    if (Object.hasOwn(relationship, field) && !isDeepStrictEqual(node.get(field), relationship[field])) node.set(field, relationship[field]);
                  }
                  return node;
                });
              } else if (key === "suggestions") {
                const sequence = document.get(key, true);
                if (!isSeq(sequence)) throw new Error("suggestions must be a YAML sequence");
                const saved = new Map<string, { nodes: Scalar[]; next: number }>();
                for (const node of sequence.items) {
                  if (!isScalar(node)) throw new Error("Suggestion must be a YAML scalar");
                  const text = node.value as string;
                  const occurrences = saved.get(text);
                  if (occurrences) occurrences.nodes.push(node);
                  else saved.set(text, { nodes: [node], next: 0 });
                }
                sequence.items = (value as string[]).map(text => {
                  const occurrences = saved.get(text);
                  return occurrences && occurrences.next < occurrences.nodes.length
                    ? occurrences.nodes[occurrences.next++]
                    : document.createNode(text);
                });
              } else document.set(key, value);
            }
            const after = `---\n${document.toString()}---\n${source.slice(match[0].length)}`;
            const temporary = `${target.path}.${randomUUID()}.tmp`;
            try {
              writeMarkdown(temporary, after, true);
              await validateStorePath(target.root!, path.relative(target.root!, target.path!));
              if (hash(await fs.readFile(target.path!, "utf8")) !== current.sha256) throw new Error("Idea changed during update");
              await fs.rename(temporary, target.path!);
              persisted = true;
            } finally { await fs.rm(temporary, { force: true }); }
          } else changedFields = null;
        }
        ideas = [await readIdea(target, id!, context.canonicalOrigin)];
      }
      let publication = null;
      if (changedFields) {
        const git = spawnSync("git", ["-C", target.root!, "rev-parse", "--show-toplevel"], { encoding: "utf8" });
        if (git.error) throw git.error;
        publication = { status: git.status === 0 ? "required" : "local-only", ref: target.ref, store: target.store, root: target.root, rule: target.publication };
      }
      const projected = [];
      for (const value of ideas) {
        const idea = value as IdeaResult;
        const coverage = await coverageView(options, idea as IdeaResult & { record: Idea & { repository: string } });
        const concepts = coverage.concepts as { id: string; checked: boolean }[];
        projected.push({ ...idea, status: coverage.status, counts: coverage.counts, coverage,
          record: { ...idea.record, status: coverage.status, concepts: idea.record.concepts.map(concept =>
            Object.hasOwn(concept, "checked") || idea.record.conversion
              ? { ...concept, checked: concepts.find(item => item.id === concept.id)!.checked }
              : concept) } });
      }
      if (operation === "list") {
        const status = request === undefined ? "open" : object(request).status;
        if (!["open", "done", "archived", "all"].includes(String(status))) throw new Error("Select idea status open, done, archived, or all");
        ideas = status === "all" ? projected : projected.filter(idea => idea.status === status);
      } else ideas = projected;
      return {
        ok: true, ideas, references: ideas.map(idea => idea.ref), ...correction,
        changes: changedFields ? { fields: changedFields, dependency_edges_added: [], dependency_edges_removed: [] } : null,
        publication, validation: { status: "passed", details: ["tracker-idea/v1 validated"] },
      };
    } catch (error) {
      if (!persisted) throw error;
      return {
        ok: false, persisted: true, references: [target.ref], ...correction,
        changes: { fields: changedFields, dependency_edges_added: [], dependency_edges_removed: [] },
        publication: null, error: error instanceof Error ? error.message : String(error),
        validation: { status: "failed", details: ["Idea changes remain persisted. Readback or publication reporting failed."] },
      };
    }
  });
}

async function readIdea(target: ResolvedRecord, id: string, repository: string): Promise<IdeaResult> {
  const source = await fs.readFile(target.path!, "utf8");
  const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!frontmatter) throw new Error("Idea requires leading YAML frontmatter");
  const yaml = parseDocument(frontmatter[1]);
  if (yaml.errors.length) throw new Error("Invalid idea YAML");
  yaml.toJS({ maxAliasCount: 0 });
  const result = mq(["-I", "raw", "-F", "json", 'import "github.com/harehare/okf.mq" | okf::okf_parse(.)["frontmatter"]'], source);
  const fields = object(JSON.parse(result));
  assertRecord(fields, "idea", { expectedId: id });
  if (fields.repository !== repository) throw new Error("Idea belongs to another repository");
  // The canonical validator above checks the complete idea shape.
  const record = fields as Idea;
  return { id, ref: target.ref, path: target.path!, record, sha256: hash(source), source };
}

function editRelationships(current: Record<string, unknown>[], request: unknown): { records: Record<string, unknown>[]; indices: (number | null)[] } {
  const edits = object(request);
  if (!Object.keys(edits).length || Object.keys(edits).some(key => !["add", "update", "remove"].includes(key))) throw new Error("Use explicit relationship add, update, or remove operations");
  for (const value of Object.values(edits)) if (!Array.isArray(value)) throw new Error("Relationship operations must be lists");
  const touched = new Set<number>();
  const changes = new Map<number, Record<string, unknown>>();
  const removed = new Set<number>();
  const select = (value: unknown): number => {
    const match = object(value);
    const key = Object.hasOwn(match, "ref") ? "ref" : "name";
    if (Object.keys(match).length !== 2 || !["initiative", "ticket"].includes(String(match.kind)) || typeof match[key] !== "string" || !match[key]) throw new Error("Select a relationship by kind and ref, or kind and unresolved name");
    let index = -1;
    for (let candidate = 0; candidate < current.length; candidate++) {
      const item = current[candidate]!;
      if (item.kind !== match.kind || item[key] !== match[key] || (key === "name" && item.ref !== undefined)) continue;
      if (index !== -1) throw new Error("Relationship selector must match exactly one saved relationship");
      index = candidate;
    }
    if (index === -1) throw new Error("Relationship selector must match exactly one saved relationship");
    if (touched.has(index)) throw new Error("Select each relationship only once per update");
    touched.add(index);
    return index;
  };
  for (const value of (edits.update ?? []) as unknown[]) {
    const update = object(value);
    if (Object.keys(update).length !== 2 || !Object.hasOwn(update, "match") || !Object.hasOwn(update, "fields")) throw new Error("Relationship updates require match and fields");
    const fields = object(update.fields);
    if (!Object.keys(fields).length || Object.keys(fields).some(key => !["kind", "name", "ref"].includes(key))) throw new Error("Update only known relationship fields");
    const index = select(update.match);
    changes.set(index, { ...current[index], ...fields });
  }
  for (const match of (edits.remove ?? []) as unknown[]) removed.add(select(match));
  const next: Record<string, unknown>[] = [];
  const indices: (number | null)[] = [];
  for (let index = 0; index < current.length; index++) if (!removed.has(index)) {
    next.push(changes.get(index) ?? current[index]!);
    indices.push(index);
  }
  for (const value of (edits.add ?? []) as unknown[]) {
    next.push(object(value));
    indices.push(null);
  }
  return { records: next, indices };
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object");
  return value as Record<string, unknown>;
}

function hash(source: string): string { return createHash("sha256").update(source).digest("hex"); }

function writeMarkdown(file: string, source: string, exclusive: boolean): void {
  mq(["-I", "raw", "-F", "raw", ...(exclusive ? ["--no-clobber"] : []), "-o", file, 'import "github.com/harehare/okf.mq" | .'], source);
}

function mq(args: string[], source: string): string {
  const result = spawnSync("mq", ["--allow-http-import", "--lockfile", lockfile, ...args], { input: source, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Markdown operation failed: ${result.stderr}`);
  return result.stdout;
}
