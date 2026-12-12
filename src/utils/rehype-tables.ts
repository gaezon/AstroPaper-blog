import type { Root } from "hast";
import { SKIP, visit } from "unist-util-visit";

// Scroll the wrapper, keeping the native table layout and header associations.
export default function rehypeTables() {
  return (tree: Root) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "table" || !parent || index === undefined) return;
      parent.children[index] = {
        type: "element",
        tagName: "div",
        properties: { className: ["table-scroll"], tabIndex: 0 },
        children: [node],
      };
      return SKIP;
    });
  };
}
