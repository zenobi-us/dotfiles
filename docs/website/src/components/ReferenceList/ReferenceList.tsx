import type { ReactNode } from "react";
import { cx } from "../../lib/cx";
import { Glyph } from "../Glyph";

function Root(props: { children: ReactNode; dividers?: boolean }) {
  return (
    <div className={cx("grid gap-0", props.dividers !== false && "[&>a+a]:border-t [&>a+a]:border-border")}>
      {props.children}
    </div>
  );
}

function Item(props: { href: string; title: string; description?: string }) {
  return (
    <a className="group block py-4 no-underline" href={props.href}>
      <strong className="flex justify-between gap-4 group-hover:underline">
        {props.title} <Glyph>{/^(?:https?:)?\/\//.test(props.href) ? "↗" : "→"}</Glyph>
      </strong>
      {props.description && <span className="mt-2 block text-[11px] text-muted">{props.description}</span>}
    </a>
  );
}

export const ReferenceList = Object.assign(Root, { Root, Item });
