import { useRef } from "react";
import type { guideOf } from "../../guide-content";
import { navigation } from "../../content";
import { mountGuide } from "../../lib/guide-browser";
import { renderCopyableHtml } from "../../lib/copyable-prose";
import { guideSectionId } from "../../lib/guide-links";
import { siteHref } from "../../lib/siteHref";
import { Heading } from "../Heading";
import { Page } from "../Page";
import { Prose } from "../Prose";
import { SiteFooter } from "../SiteFooter";
import { SiteHeader } from "../SiteHeader";
import { SkipLink } from "../SkipLink";

type GuideData = NonNullable<Awaited<ReturnType<typeof guideOf>>>;

export function GuideDocumentation(props: { data: GuideData }) {
  const article = useRef<HTMLElement>(null);
  return (
    <>
      <SkipLink href="#main">Skip to engineering skills guide</SkipLink>
      <SiteHeader>
        <SiteHeader.Brand href={siteHref("/")} {...navigation.brand} />
        <SiteHeader.Nav label="Guide navigation">
          <SiteHeader.NavLink href={siteHref("/#guides")}>Workstation guides</SiteHeader.NavLink>
          <SiteHeader.NavLink href={siteHref("/guides/engineering-skills/")} current>
            Engineering skills
          </SiteHeader.NavLink>
          <SiteHeader.NavLink href={siteHref("/bundles/")}>Agent bundles</SiteHeader.NavLink>
        </SiteHeader.Nav>
        <SiteHeader.Repository href={navigation.repository.href}>{navigation.repository.label}</SiteHeader.Repository>
      </SiteHeader>
      <Page.Main id="main">
        <nav aria-label="Breadcrumb" className="mb-4 text-[11px]">
          <a href={siteHref("/#guides")}>Guides</a> /{" "}
          <a href={siteHref("/guides/" + props.data.page.guide + "/")}>Engineering skills</a>
        </nav>
        <Page.Header>
          <Page.Eyebrow>{"Engineering skills / " + props.data.page.kind}</Page.Eyebrow>
          <Page.Title>{props.data.page.title}</Page.Title>
          <p>{props.data.page.description}</p>
          <Page.Details items={["For contributors using OMP", "Updated " + props.data.page.updated]} />
        </Page.Header>
        <div className="mt-6 grid grid-cols-[230px_minmax(0,1fr)] gap-8 narrow:grid-cols-1">
          <nav
            aria-label="Engineering skills sections"
            className="sticky top-[calc(var(--header-height)+16px)] min-w-0 self-start text-[12px] narrow:static"
          >
            {props.data.chapters.map((chapter) => (
              <a
                key={chapter.page.key}
                href={"#" + guideSectionId(chapter.page.key)}
                className="block border-b border-border py-3"
              >
                {chapter.page.key === "index" ? "Overview" : chapter.page.title}
              </a>
            ))}
            <p className="mt-3">
              <a href={siteHref("/downloads/engineering-skills.html")}>Download the complete offline guide</a>
            </p>
          </nav>
          <article
            ref={(node) => {
              article.current = node;
              if (!node) return;
              const release = mountGuide(node);
              return () => {
                release();
                article.current = null;
              };
            }}
            className="min-w-0"
          >
            <div className="mb-4 flex gap-3">
              <button
                type="button"
                className="guide-control"
                onClick={() =>
                  article.current?.querySelectorAll("details").forEach((detail) => {
                    detail.open = true;
                  })
                }
              >
                Expand all details
              </button>
              <button
                type="button"
                className="guide-control"
                onClick={() =>
                  article.current?.querySelectorAll("details").forEach((detail) => {
                    detail.open = false;
                  })
                }
              >
                Collapse all details
              </button>
            </div>
            {props.data.chapters.map((chapter) => (
              <section
                key={chapter.page.key}
                id={guideSectionId(chapter.page.key)}
                className="mb-10 scroll-mt-20 border-b border-border pb-8"
              >
                <Page.Eyebrow>{chapter.page.kind}</Page.Eyebrow>
                <Heading
                  as="h2"
                  id={guideSectionId(chapter.page.key) + "-title"}
                  title={chapter.page.key === "index" ? "Overview" : chapter.page.title}
                  className="my-4 text-[20px]"
                />
                <Prose html={chapter.document.html} className="skill-prose guide-prose" render={renderCopyableHtml} />
                <p className="mt-5 text-[11px]">
                  <a href={chapter.document.source}>View this section’s Markdown source ↗</a>
                </p>
              </section>
            ))}
          </article>
        </div>
        <SiteFooter />
      </Page.Main>
    </>
  );
}
