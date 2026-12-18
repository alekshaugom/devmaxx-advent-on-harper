import { Extension, Mark, Node } from "@tiptap/core";
export const choices = {
  family: ["Georgia", "Arial", "Verdana", "Times New Roman", "Courier New"],
  size: [
    "12px",
    "14px",
    "16px",
    "18px",
    "20px",
    "24px",
    "30px",
    "36px",
    "48px",
    "60px",
  ],
  ink: ["#193e37", "#244da0", "#9d3046", "#733bad", "#b55312", "#222222"],
  tint: ["#ffe492", "#b1f2cf", "#bddcff", "#ffd0df", "#e3ceff"],
  align: ["left", "center", "right", "justify"],
  leading: ["1", "1.15", "1.5", "2"],
};
const properties = {
  family: "font-family",
  size: "font-size",
  ink: "color",
  tint: "background-color",
  align: "text-align",
  leading: "line-height",
};
function attrs(keys) {
  return Object.fromEntries(
    keys.map((k) => [
      k,
      {
        default: null,
        parseHTML: (el) => {
          const value = el.style
            .getPropertyValue(properties[k])
            .replaceAll('"', "");
          return choices[k].includes(value) ? value : null;
        },
        renderHTML: (a) =>
          choices[k].includes(a[k])
            ? { style: properties[k] + ":" + a[k] }
            : {},
      },
    ]),
  );
}
export function safeURL(value) {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    !/^https?:\/\//i.test(value)
  )
    return "";
  try {
    return new URL(value).href;
  } catch {
    return "";
  }
}
export const formatting = Extension.create({
  name: "folioFormatting",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: attrs(["align", "leading"]),
      },
    ];
  },
  addExtensions() {
    return [
      Mark.create({
        name: "lettering",
        addAttributes: () => attrs(["family", "size", "ink", "tint"]),
        parseHTML: () => [{ tag: "span[style]" }],
        renderHTML: ({ HTMLAttributes }) => ["span", HTMLAttributes, 0],
      }),
      Mark.create({
        name: "webLink",
        inclusive: false,
        addAttributes: () => ({ href: { default: null } }),
        parseHTML: () => [
          {
            tag: "a[href]",
            getAttrs: (el) => (safeURL(el.href) ? { href: el.href } : false),
          },
        ],
        renderHTML: ({ HTMLAttributes: a }) => [
          "a",
          {
            href: safeURL(a.href) || null,
            target: "_blank",
            rel: "noopener noreferrer",
          },
          0,
        ],
      }),
      Node.create({
        name: "grid",
        group: "block",
        content: "gridRow+",
        isolating: true,
        parseHTML: () => [{ tag: "table" }],
        renderHTML: () => ["table", ["tbody", 0]],
      }),
      Node.create({
        name: "gridRow",
        content: "gridCell+",
        parseHTML: () => [{ tag: "tr" }],
        renderHTML: () => ["tr", 0],
      }),
      Node.create({
        name: "gridCell",
        content: "paragraph+",
        isolating: true,
        parseHTML: () => [{ tag: "td" }, { tag: "th" }],
        renderHTML: () => ["td", 0],
      }),
    ];
  },
});
export function validateFormat(doc) {
  doc.descendants((node) => {
    if (
      node.type.name === "grid" &&
      (node.childCount > 30 ||
        node.firstChild.childCount > 10 ||
        node.content.content.some(
          (r) => r.childCount !== node.firstChild.childCount,
        ))
    )
      throw Error("Use a rectangular table up to 30 rows by 10 columns");
    for (const item of [node, ...node.marks]) {
      if (item.type.name === "webLink" && !safeURL(item.attrs.href))
        throw Error("Use a valid web address");
      for (const [k, v] of Object.entries(item.attrs))
        if (v != null && Object.hasOwn(choices, k) && !choices[k].includes(v))
          throw Error("Unsupported format");
    }
  });
}
