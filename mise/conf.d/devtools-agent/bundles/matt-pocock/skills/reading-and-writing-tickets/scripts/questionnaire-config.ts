// The questionnaires block of docs/agents/issue-tracker.md. questionnaire.ts reads it; setup.ts validates and renders it.
import { nonEmptyString, record } from "./dep-tree-shared.ts";

export const TRACKER_DEFINITION = "docs/agents/issue-tracker.md";

/** The block as it is written in YAML frontmatter and in setup answers. */
export interface QuestionnairesSetting {
  channel: "confluence";
  confluence: { site: string; space: string; parent: string };
  "link-base": string;
}

/** The block after validation, with the site resolved and the link base ending in "/". */
export interface QuestionnaireConfig {
  channel: "confluence";
  site: string;
  space: string;
  parent: string;
  /** URL of the alignment root. Relative links in the questionnaire resolve against it. */
  linkBase: string;
}

/** Reads the questionnaires block from tracker definition frontmatter. confluence.site falls back to the top-level site. */
export function parseQuestionnaireConfig(fields: Record<string, unknown>): QuestionnaireConfig {
  const label = `${TRACKER_DEFINITION} questionnaires`;
  if (fields.questionnaires === undefined || fields.questionnaires === null) {
    throw new Error(`${TRACKER_DEFINITION} has no questionnaires block; add questionnaires.channel, questionnaires.confluence and questionnaires.link-base`);
  }
  const block = record(fields.questionnaires, label);
  if (block.channel !== "confluence") throw new Error(`${label}.channel must be confluence; found ${JSON.stringify(block.channel ?? null)}`);
  const confluence = record(block.confluence, `${label}.confluence`);
  const site = nonEmptyString(confluence.site ?? fields.site, `${label}.confluence.site or the top-level site`);
  const linkBase = nonEmptyString(block["link-base"], `${label}.link-base`);
  if (!/^https?:\/\//.test(site)) throw new Error(`${label}.confluence.site must be an http(s) URL`);
  if (!/^https?:\/\//.test(linkBase)) throw new Error(`${label}.link-base must be an http(s) URL`);
  return {
    channel: "confluence",
    site: site.replace(/\/+$/, ""),
    space: nonEmptyString(String(confluence.space ?? ""), `${label}.confluence.space`),
    parent: nonEmptyString(String(confluence.parent ?? ""), `${label}.confluence.parent`),
    linkBase: linkBase.endsWith("/") ? linkBase : `${linkBase}/`,
  };
}

/**
 * Validates a block that must stand alone, as in setup answers. Setup templates write no top-level site, so the
 * block must name confluence.site itself. Returns the block in its written form, with every value normalised.
 */
export function parseQuestionnairesSetting(value: unknown): QuestionnairesSetting {
  const config = parseQuestionnaireConfig({ questionnaires: value });
  return {
    channel: config.channel,
    confluence: { site: config.site, space: config.space, parent: config.parent },
    "link-base": config.linkBase,
  };
}
