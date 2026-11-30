import { createFileRoute } from "@tanstack/react-router";
import { DocSection } from "../../components/DocSection";
import { Page } from "../../components/Page";
import { ReferenceList } from "../../components/ReferenceList";
import { SiteFooter } from "../../components/SiteFooter";
import { SiteHeader } from "../../components/SiteHeader";
import { SkipLink } from "../../components/SkipLink";
import { guidePages } from "../../guide-content";
import { siteHref } from "../../lib/siteHref";

export const Route = createFileRoute("/guides/")({
  head: () => ({
    meta: [
      { title: "Guides — dotfiles" },
      { name: "description", content: "Find workstation setup tasks and complete engineering guides." },
    ],
  }),
  component: GuidesPage,
});

function GuidesPage() {
  return (
    <>
      <SkipLink href="#main">Skip to guides</SkipLink>
      <SiteHeader current="guides" />
      <Page.Main id="main">
        <Page.Header>
          <Page.Eyebrow>Workstation / Guides</Page.Eyebrow>
          <Page.Title>Guides</Page.Title>
          <p>Choose a setup task or a complete guide.</p>
        </Page.Header>
        <DocSection id="setup">
          <DocSection.Heading
            number="01"
            eyebrow="Workstation"
            title="Setup tasks"
            summary="Start with the bootstrap plan or change selected parts of your setup."
          />
          <DocSection.Content>
            <ReferenceList>
              <ReferenceList.Item
                href={siteHref("/#start")}
                title="Get started"
                description="Install mise, inspect the bootstrap plan, and apply the reviewed configuration."
              />
              <ReferenceList.Item
                href={siteHref("/#guides")}
                title="How-to guides"
                description="Refresh configuration links, install tools, check setup status, and view local Markdown."
              />
            </ReferenceList>
          </DocSection.Content>
        </DocSection>
        <DocSection id="complete-guides">
          <DocSection.Heading
            number="02"
            eyebrow="Contributors"
            title="Complete guides"
            summary="Read a guide from start to finish or use its section links for one task."
          />
          <DocSection.Content>
            <ReferenceList>
              {guidePages
                .filter((page) => page.key === "index")
                .map((page) => (
                  <ReferenceList.Item
                    key={page.guide}
                    href={siteHref(page.href)}
                    title={page.title}
                    description={page.description}
                  />
                ))}
            </ReferenceList>
          </DocSection.Content>
        </DocSection>
        <SiteFooter />
      </Page.Main>
    </>
  );
}
