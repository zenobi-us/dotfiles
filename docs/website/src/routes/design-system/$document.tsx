import { createFileRoute, notFound } from "@tanstack/react-router";
import { allDesignDocuments } from "../../../.content-collections/generated";
import { Page } from "../../components/Page";
import { Prose } from "../../components/Prose";
import { SiteFooter } from "../../components/SiteFooter";
import { SiteHeader } from "../../components/SiteHeader";
import { SkipLink } from "../../components/SkipLink";
import { siteHref } from "../../lib/siteHref";

export const Route = createFileRoute("/design-system/$document")({
  loader: (context) => {
    const document = allDesignDocuments.find((page) => page.slug === context.params.document);
    if (!document) throw notFound();
    return document;
  },
  head: (context) => ({
    meta: [
      { title: `${context.loaderData?.title ?? "Design document"} — dotfiles` },
      { name: "description", content: context.loaderData?.description ?? "" },
    ],
  }),
  component: DesignDocumentPage,
});

function DesignDocumentPage() {
  const document = Route.useLoaderData();
  return (
    <>
      <SkipLink href="#main">Skip to design document</SkipLink>
      <SiteHeader />
      <Page.Main id="main">
        <nav aria-label="Breadcrumb" className="mb-4 text-[11px]">
          <a href={siteHref("/design-system/")}>Design system</a> / <span aria-current="page">{document.title}</span>
        </nav>
        <Page.Header>
          <Page.Eyebrow>Design system / Reference</Page.Eyebrow>
          <Page.Title>{document.title}</Page.Title>
          <p>{document.description}</p>
          <Page.Details items={[document.file, "Repository-backed documentation"]} />
        </Page.Header>
        <article className="mt-6 min-w-0">
          <Prose html={document.html} className="skill-prose" />
          <p className="mt-5 text-[11px]">
            <a href={document.source}>View {document.file} source ↗</a>
          </p>
        </article>
        <SiteFooter />
      </Page.Main>
    </>
  );
}
