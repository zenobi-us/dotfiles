import type { ReactNode } from "react";
import { type BundleSkill } from "../../content";
import { siteHref } from "../../lib/siteHref";
import { Page } from "../Page";
import { SiteFooter } from "../SiteFooter";
import { SiteHeader } from "../SiteHeader";
import { SkipLink } from "../SkipLink";

export function SkillDocument(props: { skill: BundleSkill; children: ReactNode }) {
  const bundleHref = siteHref(`/bundles/${props.skill.bundle}/`);
  return (
    <>
      <SkipLink href="#skill">Skip to skill documentation</SkipLink>
      <SiteHeader current="bundles" className="print:hidden" />
      <Page.Main id="skill">
        <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap gap-2 text-[11px] text-muted">
          <a href={siteHref("/bundles/")}>Agent bundles</a>
          <span>/</span>
          <a href={bundleHref}>{props.skill.bundle}</a>
          <span>/</span>
          <a href={siteHref(`/bundles/${props.skill.bundle}/skill/${props.skill.name}/`)}>{props.skill.name}</a>
        </nav>
        {props.children}
        <SiteFooter />
      </Page.Main>
    </>
  );
}
