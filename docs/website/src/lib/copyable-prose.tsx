// Compose trusted compiled Markdown with React controls; the offline export renders the same markup.
import parse, {
  attributesToProps,
  domToReact,
  Element,
  type DOMNode,
  type HTMLReactParserOptions,
} from "html-react-parser";
import type { ReactNode } from "react";
import { CodeBlock } from "../components/CodeBlock";
import { CopyButton } from "../components/CopyButton";

export function renderCopyableHtml(html: string): ReactNode {
  return parse(html, copyableOptions);
}

const copyableOptions: HTMLReactParserOptions = {
  replace(node) {
    if (!(node instanceof Element)) return;
    if (node.name === "pre") {
      const code = node.children.find((child) => child instanceof Element && child.name === "code");
      if (code instanceof Element && code.attribs.class?.split(/\s+/).includes("language-mermaid")) return;
      return (
        <CodeBlock>
          <pre {...attributesToProps(node.attribs)}>{domToReact(node.children as DOMNode[], copyableOptions)}</pre>
          <CopyButton value={nodeText(node)} aria-label="Copy code block" />
        </CodeBlock>
      );
    }
    if (node.name !== "code" || hasInteractiveAncestor(node)) return;
    const value = nodeText(node);
    // Recognize OMP request forms, not arbitrary slash-prefixed filesystem paths.
    if (!/^\/(?:skill:[a-z0-9-]+|worktree|guided-goal)(?:\s|$)/.test(value)) return;
    return (
      <CopyButton value={value} asChild aria-label={"Copy " + value}>
        <button type="button" className="copy-inline">
          <code {...attributesToProps(node.attribs)}>{domToReact(node.children as DOMNode[])}</code>
        </button>
      </CopyButton>
    );
  },
};

function hasInteractiveAncestor(node: Element): boolean {
  for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
    if (!(ancestor instanceof Element)) continue;
    if (["pre", "a", "button", "summary", "input", "select", "textarea"].includes(ancestor.name)) return true;
    if (["button", "link"].includes(ancestor.attribs.role)) return true;
  }
  return false;
}

function nodeText(node: DOMNode): string {
  if (node.type === "text") return node.data;
  return "children" in node ? (node.children as DOMNode[]).map(nodeText).join("") : "";
}
