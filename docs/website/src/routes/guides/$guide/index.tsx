import { createFileRoute, notFound } from "@tanstack/react-router";
import { GuideDocumentation } from "../../../components/GuideDocumentation/GuideDocumentation";
import { guideOf } from "../../../guide-content";

export const Route = createFileRoute("/guides/$guide/")({
  loader: async (context) => {
    const data = await guideOf(context.params.guide);
    if (!data) throw notFound();
    return data;
  },
  head: (context) => ({
    meta: [
      { title: (context.loaderData?.page.title ?? "Guide") + " — dotfiles" },
      { name: "description", content: context.loaderData?.page.description ?? "" },
    ],
  }),
  component: GuideIndexPage,
});
function GuideIndexPage() {
  return <GuideDocumentation data={Route.useLoaderData()} />;
}
