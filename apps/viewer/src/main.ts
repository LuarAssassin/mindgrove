import type { MindMapDocument } from "@every-mind/contracts";

export function describeCanvasState(map: MindMapDocument | null): string {
  if (!map) return "empty";
  const count = Object.keys(map.nodes).length;
  return `${map.title} (${count})`;
}

if (typeof document !== "undefined") {
  const root = document.getElementById("app");
  if (root) {
    root.textContent = "Every Mind Canvas";
  }
}
