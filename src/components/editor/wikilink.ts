import { mergeAttributes, Node } from "@tiptap/core";

/**
 * Inline, atomic wiki-link node.
 * Stored HTML: <span data-wiki-link="{targetId}" data-kind="{note|task|project}" data-label="{label}" class="wiki-link">[[label]]</span>
 */
export const WikiLinkNode = Node.create({
  name: "wikiLink",
  inline: true,
  group: "inline",
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      targetId: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute("data-wiki-link"),
        renderHTML: (attributes) =>
          attributes.targetId ? { "data-wiki-link": attributes.targetId } : {},
      },
      label: {
        default: "",
        parseHTML: (element: HTMLElement) =>
          (element.textContent || "").replace(/^\[\[|\]\]$/g, ""),
        renderHTML: (attributes) =>
          attributes.label ? { "data-label": attributes.label } : {},
      },
      kind: {
        default: "note",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-kind") || "note",
        renderHTML: (attributes) => ({ "data-kind": attributes.kind || "note" }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-wiki-link]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const label = String(node.attrs.label || "Untitled");
    const kind = String(node.attrs.kind || "note");
    const targetId = String(node.attrs.targetId || "");
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-wiki-link": targetId,
        "data-kind": kind,
        "data-label": label,
        class: "wiki-link",
        title: `${kind.charAt(0).toUpperCase()}${kind.slice(1)}: ${label}`,
      }),
      `[[${label}]]`,
    ];
  },
});
