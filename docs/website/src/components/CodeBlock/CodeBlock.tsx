// Provides the layout boundary for code and independently composed copy controls.
import type { ComponentPropsWithRef, ReactElement } from "react";
import { cx } from "../../lib/cx";

export type CodeBlockProps = ComponentPropsWithRef<"div">;

export function CodeBlock(props: CodeBlockProps): ReactElement {
  return <div {...props} className={cx("code-block", props.className)} />;
}
