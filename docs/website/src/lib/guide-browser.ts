// Website and offline export share disclosure and Mermaid behavior; copy controls own their state.
export function mountGuide(root: HTMLElement): () => void {
  let cancelled = false;
  const status = document.createElement("p");
  status.className = "guide-feedback";
  status.setAttribute("role", "status");
  root.append(status);
  function reveal(): void {
    let id: string;
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      return;
    }
    const target = document.getElementById(id);
    if (!target || !root.contains(target)) return;
    for (let node: HTMLElement | null = target; node && root.contains(node); node = node.parentElement) {
      if (node instanceof HTMLDetailsElement) node.open = true;
    }
    target.scrollIntoView();
  }
  window.addEventListener("hashchange", reveal);
  reveal();
  const diagrams = [...root.querySelectorAll<HTMLElement>("code.language-mermaid")];
  if (diagrams.length) void renderDiagrams();
  async function renderDiagrams(): Promise<void> {
    const mermaid = (await import("mermaid")).default;
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "base",
      htmlLabels: false,
      flowchart: { htmlLabels: false, curve: "linear" },
      themeVariables: {
        fontFamily: "monospace",
        fontSize: "14px",
        primaryColor: "#241d33",
        primaryTextColor: "#e6e1f2",
        primaryBorderColor: "#82758f",
        lineColor: "#c9a6ff",
        secondaryColor: "#241d33",
        tertiaryColor: "#191521",
        edgeLabelBackground: "#191521",
      },
    });
    await Promise.all(
      diagrams.map(async (code) => {
        if (cancelled) return;
        const pre = code.parentElement;
        if (!pre) return;
        try {
          const id = "guide-diagram-" + crypto.randomUUID();
          const result = await mermaid.render(id, code.textContent ?? "");
          if (cancelled) return;
          const figure = document.createElement("figure");
          const frame = document.createElement("div");
          frame.className = "guide-diagram";
          frame.tabIndex = 0;
          frame.setAttribute("role", "region");
          frame.setAttribute("aria-label", "Workflow diagram; scroll horizontally when needed");
          frame.innerHTML = result.svg;
          const svg = frame.querySelector("svg")!;
          svg.setAttribute("aria-hidden", "true");
          svg.style.minWidth = Math.ceil(svg.viewBox.baseVal.width) + "px";
          figure.append(frame);
          const description = pre.nextElementSibling;
          if (description?.tagName === "P") {
            const caption = document.createElement("figcaption");
            caption.innerHTML = description.innerHTML;
            figure.append(caption);
            description.remove();
          }
          pre.replaceWith(figure);
        } catch (error) {
          if (!cancelled)
            status.textContent = "Diagram could not render: " + String(error) + ". Its Mermaid source remains visible.";
        }
      }),
    );
  }
  return () => {
    cancelled = true;
    window.removeEventListener("hashchange", reveal);
    status.remove();
  };
}
