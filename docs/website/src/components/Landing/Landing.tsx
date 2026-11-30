// The hero introduces the site; its sibling index stays visible while the supporting chapters scroll.
import type { ReactNode } from "react";
import { Glyph } from "../Glyph";
import { Heading } from "../Heading";

const eyebrow = "text-[10px] uppercase tracking-[.1em] text-muted";

function Root(props: { labelledBy: string; children: ReactNode }) {
  return (
    <section
      className="flex min-h-[min(560px,calc(100svh-var(--header-height)-112px))] flex-col border border-border bg-card narrow:min-h-0"
      aria-labelledby={props.labelledBy}
    >
      {props.children}
    </section>
  );
}

function Bar(props: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-3 text-[11px] text-muted">
      {props.children}
    </div>
  );
}

function Badge(props: { children: string }) {
  return <span className="border border-border px-2 py-[3px] text-foreground">{props.children}</span>;
}

function Body(props: { children: ReactNode }) {
  return <div className="flex flex-1 items-center">{props.children}</div>;
}

function Introduction(props: { children: ReactNode }) {
  return <div className="w-full max-w-[88ch] p-[clamp(24px,4vw,56px)] narrow:px-5 narrow:py-8">{props.children}</div>;
}

function Eyebrow(props: { children: string }) {
  return <p className={eyebrow}>{props.children}</p>;
}

function Title(props: { id: string; children: string }) {
  return (
    <Heading
      as="h1"
      id={props.id}
      title={props.children}
      className="my-5 text-[clamp(28px,4vw,48px)] leading-[1.2] tracking-[-.04em]"
    />
  );
}

function Lead(props: { children: string }) {
  return <p className="mb-4 text-[15px] text-primary">{props.children}</p>;
}

function Actions(props: { children: ReactNode }) {
  return <div className="my-6 flex flex-wrap gap-2">{props.children}</div>;
}

function Note(props: { children: string }) {
  return <p className="text-[11px] text-muted">{props.children}</p>;
}

function Index(props: { label: string; children: ReactNode }) {
  return (
    <nav
      className="sticky top-(--header-height) z-10 grid h-20 auto-cols-fr grid-flow-col border border-t-0 border-border bg-card"
      aria-label={props.label}
    >
      {props.children}
    </nav>
  );
}

function IndexItem(props: { href: string; number: string; title: string; summary: string }) {
  return (
    <a
      className="grid min-w-0 grid-cols-[24px_minmax(0,1fr)_16px] items-center gap-3 border-r border-border px-4 py-2 no-underline last:border-r-0 hover:bg-background focus-visible:outline-offset-[-4px] narrow:grid-cols-1 narrow:content-center narrow:gap-1 narrow:px-3"
      href={props.href}
    >
      <span className="text-[11px] text-primary">{props.number}</span>
      <span>
        <strong className="block text-foreground narrow:text-[11px]">{props.title}</strong>
        <span className="sr-only text-[11px] text-muted min-[1024px]:not-sr-only min-[1024px]:block">
          {props.summary}
        </span>
      </span>
      <span className="narrow:hidden">
        <Glyph>↓</Glyph>
      </span>
    </a>
  );
}

export const Landing = Object.assign(Root, {
  Root,
  Bar,
  Badge,
  Body,
  Introduction,
  Eyebrow,
  Title,
  Lead,
  Actions,
  Note,
  Index,
  IndexItem,
});
