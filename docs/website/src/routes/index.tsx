import { createFileRoute } from "@tanstack/react-router";
import { Button } from "../components/Button";
import { DocSection } from "../components/DocSection";
import { Glyph } from "../components/Glyph";
import { Heading } from "../components/Heading";
import { Landing } from "../components/Landing";
import { Page } from "../components/Page";
import { Prose } from "../components/Prose";
import { ReferenceList } from "../components/ReferenceList";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { SkipLink } from "../components/SkipLink";
import { entriesOf, landing, sections, type Section } from "../content";
import { siteHref } from "../lib/siteHref";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ title: landing.meta.title }, { name: "description", content: landing.meta.description }],
  }),
  component: HomePage,
});

function HomePage() {
  return (
    <>
      <SkipLink href="#main">{landing.skipLabel}</SkipLink>
      <SiteHeader current="intro" />
      <Page.Main id="main">
        <div className="[--section-nav-height:80px]">
          <Landing labelledBy="title">
            <Landing.Bar>
              <span>{landing.barLabel}</span>
              <Landing.Badge>{landing.badge}</Landing.Badge>
            </Landing.Bar>
            <Landing.Body>
              <Landing.Introduction>
                <Landing.Eyebrow>{landing.eyebrow}</Landing.Eyebrow>
                <Landing.Title id="title">{landing.title}</Landing.Title>
                <Landing.Lead>{landing.lead}</Landing.Lead>
                <Prose html={landing.html} />
                <Landing.Actions>
                  {landing.actions.map((action) => (
                    <Button key={action.href} href={siteHref(action.href)} variant={action.variant}>
                      {action.label} <Glyph>{action.icon}</Glyph>
                    </Button>
                  ))}
                </Landing.Actions>
                <Landing.Note>{landing.note}</Landing.Note>
              </Landing.Introduction>
            </Landing.Body>
          </Landing>
          <Landing.Index label={landing.indexLabel}>
            {sections.map((section) => (
              <Landing.IndexItem
                key={section.id}
                href={`#${section.id}`}
                number={section.number}
                title={section.title}
                summary={section.indexSummary}
              />
            ))}
          </Landing.Index>

          {sections.map((section) => (
            <DocSection key={section.id} id={section.id}>
              <DocSection.Heading
                number={section.number}
                eyebrow={section.eyebrow}
                title={section.title}
                summary={section.summary}
              />
              <SectionContent section={section} />
            </DocSection>
          ))}

          <SiteFooter />
        </div>
      </Page.Main>
    </>
  );
}

/** Renders a section's entries in the layout its `_section.md` names. */
function SectionContent(props: { section: Section }) {
  const entries = entriesOf(props.section);
  switch (props.section.layout) {
    case "articles":
      return (
        <DocSection.Content>
          {entries.map((entry) => (
            <DocSection.Article key={entry._meta.path} title={entry.title}>
              <Prose html={entry.html} />
            </DocSection.Article>
          ))}
        </DocSection.Content>
      );
    case "references":
      return (
        <DocSection.Content>
          {[
            {
              id: "reference-website-pages",
              title: "Website pages",
              entries: entries.filter((entry) => entry.href?.startsWith("/")),
            },
            {
              id: "reference-github-sources",
              title: "GitHub sources",
              entries: entries.filter((entry) => !entry.href?.startsWith("/")),
            },
          ].map((group) => (
            <section
              key={group.id}
              aria-labelledby={group.id}
              className="[section+&]:mt-6 [section+&]:border-t [section+&]:border-border [section+&]:pt-6"
            >
              <Heading
                as="h3"
                id={group.id}
                title={group.title}
                className="mb-3 text-[12px] font-medium tracking-[.1em] text-primary uppercase"
              />
              <ReferenceList dividers={false}>
                {group.entries
                  .toSorted((a, b) => a.title.localeCompare(b.title))
                  .map((entry) => (
                    <ReferenceList.Item
                      key={entry._meta.path}
                      href={siteHref(entry.href ?? "#")}
                      title={entry.title}
                      description={entry.description}
                    />
                  ))}
              </ReferenceList>
            </section>
          ))}
        </DocSection.Content>
      );
  }
}
