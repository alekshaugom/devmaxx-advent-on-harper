import { choices, safeURL } from "./lib/format.js";
import { DOMSerializer } from "@tiptap/pm/model";
export function workbench(ed, { compose, switchTo, move, draw, rich }) {
  const $ = (s) => document.querySelector(s),
    root = $("#folio"),
    tools = $("#tools"),
    paper = $("#paper");
  const el = (p, tag, text, cls) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    p.append(n);
    return n;
  };
  const btn = (p, label, run) => {
    const b = el(p, "button", label);
    b.type = "button";
    b.onclick = run;
    return b;
  };
  const bar = el(root, "div", null, "doc-menu"),
    popup = el(root, "div", null, "doc-popup"),
    toast = el(root, "div", null, "doc-toast");
  if (!rich) {
    const banner = el(
      root,
      "div",
      "You’re sharing this document over HTTP. Restart the local Advent hub to enable WebSockets, the 10-seat limit and advanced formatting. ",
      "doc-notice",
    );
    tools.after(banner);
  }
  tools.before(bar);
  popup.hidden = toast.hidden = true;
  popup.setAttribute("role", "menu");
  toast.setAttribute("role", "status");
  let timeout, trigger;
  function notify(t) {
    toast.textContent = t;
    toast.hidden = false;
    clearTimeout(timeout);
    timeout = setTimeout(() => (toast.hidden = true), 3500);
  }
  const chain = () => ed.chain().focus(),
    run =
      (cmd, ...args) =>
      () =>
        chain()
          [cmd](...args)
          .run();
  const sel = () => ed.state.selection;
  const text = () => ed.state.doc.textBetween(sel().from, sel().to, "\n");
  const mac = /Mac|iPhone|iPad/.test(navigator.platform),
    mod = mac ? "⌘" : "Ctrl+";
  const selected = () => !sel().empty;
  const focus = () => ed.commands.focus();
  const command = (name, fn, key = "", ok = true) => ({ name, fn, key, ok });
  const c = command;
  function dialog(title) {
    const d = el(root, "dialog", null, "doc-dialog");
    const h = el(d, "h2", title);
    d.setAttribute("aria-label", title);
    const close = btn(d, "×", () => d.close());
    close.setAttribute("aria-label", "Close");
    d.onclose = () => {
      d.remove();
      focus();
    };
    const input = (label, value = "") => {
      const l = el(d, "label", label),
        i = el(l, "input");
      i.value = value;
      return i;
    };
    const show = () => {
      d.showModal();
      d.querySelector("input")?.focus();
    };
    return { d, input, show };
  }
  function link() {
    const { d, input, show } = dialog("Insert or edit link");
    const label = selected()
      ? null
      : !ed.isActive("webLink")
        ? input("Display text")
        : null;
    const url = input("Web address", ed.getAttributes("webLink").href || "");
    url.placeholder = "https://";
    function apply() {
      const href = safeURL(url.value.trim());
      if (!href) {
        url.setCustomValidity("Enter an http or https address");
        url.reportValidity();
        return;
      }
      if (label)
        ed.commands.insertContent({
          type: "text",
          text: label.value || href,
          marks: [{ type: "webLink", attrs: { href } }],
        });
      else
        ed.chain()
          .extendMarkRange("webLink")
          .setMark("webLink", { href })
          .run();
      d.close();
    }
    url.oninput = () => url.setCustomValidity("");
    btn(d, "Apply link", apply).className = "accent";
    d.onkeydown = (e) => {
      if (e.key === "Enter") apply();
    };
    show();
  }
  function find() {
    const { d, input, show } = dialog("Find and replace");
    const q = input("Find", text()),
      r = input("Replace with"),
      out = el(d, "p", "");
    let index = 0;
    function matches() {
      const hits = [];
      if (q.value) {
        const re = new RegExp(
          q.value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          "giu",
        );
        ed.state.doc.descendants((n, pos) => {
          if (!n.isTextblock) return;
          let value = "";
          n.forEach(
            (child) =>
              (value += child.isText
                ? child.text
                : "\0".repeat(child.nodeSize)),
          );
          for (const m of value.matchAll(re))
            hits.push({
              from: pos + 1 + m.index,
              to: pos + 1 + m.index + m[0].length,
            });
          return false;
        });
      }
      return hits;
    }
    function locate(step = 0) {
      const hits = matches();
      index = hits.length ? (index + step + hits.length) % hits.length : 0;
      out.textContent = hits.length
        ? index + 1 + " of " + hits.length
        : "No matches";
      if (hits.length)
        ed.chain().setTextSelection(hits[index]).scrollIntoView().run();
    }
    function replace(all) {
      const hits = matches();
      if (!hits.length) return;
      const tr = ed.state.tr;
      for (const hit of all ? hits.reverse() : [hits[index % hits.length]])
        tr.insertText(r.value, hit.from, hit.to);
      if (tr.doc.textContent.length > 12000) {
        out.textContent = "Page limit is 12,000 characters";
        return;
      }
      ed.view.dispatch(tr);
      locate();
    }
    q.oninput = () => {
      index = 0;
      locate();
    };
    d.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        locate(e.shiftKey ? -1 : 1);
      }
    };
    btn(d, "Previous", () => locate(-1));
    btn(d, "Next", () => locate(1));
    btn(d, "Replace", () => replace(false));
    btn(d, "Replace all", () => replace(true)).className = "accent";
    show();
    locate();
  }
  function stats() {
    const { d, show } = dialog("Word count");
    for (const [name, t] of [
      ["Document", ed.getText()],
      ["Selection", text()],
    ])
      if (t)
        el(
          d,
          "p",
          name +
            " · " +
            (t.match(/\S+/g) || []).length +
            " words · " +
            t.length +
            " characters",
        );
    show();
  }
  $("#words").replaceWith(document.createElement("button"));
  const word = $("article footer button");
  word.id = "words";
  word.onclick = stats;
  word.title = "Word count";
  $("article footer").prepend(word);
  function save(html) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          html
            ? '<!doctype html><meta charset="utf-8"><title>Folio</title><style>body{max-width:720px;margin:4em auto;font:18px/1.6 Georgia}td{border:1px solid;padding:8px}table{border-collapse:collapse}</style>' +
              ed.getHTML()
            : ed.getText(),
        ],
        { type: html ? "text/html" : "text/plain" },
      ),
    );
    a.download = "Folio." + (html ? "html" : "txt");
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function clipboard(mode) {
    const initial = ed.state.doc,
      range = sel();
    try {
      if (mode === "Paste") {
        const value = await navigator.clipboard.readText();
        if (initial !== ed.state.doc || !range.eq(sel()))
          return notify("Selection changed. Paste again.");
        ed.view.pasteText(value);
        focus();
        return;
      }
      const box = document.createElement("div");
      box.append(
        DOMSerializer.fromSchema(ed.schema).serializeFragment(
          range.content().content,
        ),
      );
      if (window.ClipboardItem)
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": new Blob([text()], { type: "text/plain" }),
            "text/html": new Blob([box.innerHTML], { type: "text/html" }),
          }),
        ]);
      else await navigator.clipboard.writeText(text());
      if (mode === "Cut" && initial === ed.state.doc && range.eq(sel()))
        ed.commands.deleteSelection();
      focus();
    } catch {
      notify(
        "Use " +
          mod +
          { Paste: "V", Cut: "X", Copy: "C" }[mode] +
          " for clipboard access",
      );
      focus();
    }
  }
  function table() {
    const { d, input, show } = dialog("Insert table");
    const rows = input("Rows", "3"),
      cols = input("Columns", "3");
    for (const i of [rows, cols]) {
      i.type = "number";
      i.min = 1;
      i.max = i === rows ? 30 : 10;
      i.required = true;
    }
    btn(d, "Insert table", () => {
      if (!rows.reportValidity() || !cols.reportValidity()) return;
      ed.commands.insertContent({
        type: "grid",
        content: Array.from({ length: +rows.value }, () => ({
          type: "gridRow",
          content: Array.from({ length: +cols.value }, () => ({
            type: "gridCell",
            content: [{ type: "paragraph" }],
          })),
        })),
      });
      d.close();
    }).className = "accent";
    show();
  }
  function cellInfo() {
    const p = sel().$from;
    for (let i = p.depth; i > 0; i--)
      if (p.node(i).type.name === "grid")
        return {
          grid: p.node(i),
          start: p.before(i),
          row: p.index(i),
          col: p.index(i + 1),
        };
  }
  function changeTable(kind) {
    const { grid, start, row, col } = cellInfo(),
      tr = ed.state.tr;
    const rows = grid.content.content;
    if (kind === "delete") tr.delete(start, start + grid.nodeSize);
    else if (kind === "row" || kind === "removeRow") {
      const at =
        start + 1 + rows.slice(0, row).reduce((a, n) => a + n.nodeSize, 0);
      if (kind === "row")
        tr.insert(
          at + rows[row].nodeSize,
          ed.schema.nodes.gridRow.create(
            null,
            Array.from({ length: rows[row].childCount }, () =>
              ed.schema.nodes.gridCell.createAndFill(),
            ),
          ),
        );
      else tr.delete(at, at + rows[row].nodeSize);
    } else {
      let end = start + grid.nodeSize - 1;
      for (const r of [...rows].reverse()) {
        end -= r.nodeSize;
        const at =
          end +
          1 +
          r.content.content.slice(0, col).reduce((a, n) => a + n.nodeSize, 0);
        if (kind === "column")
          tr.insert(
            at + r.child(col).nodeSize,
            ed.schema.nodes.gridCell.createAndFill(),
          );
        else tr.delete(at, at + r.child(col).nodeSize);
      }
    }
    ed.view.dispatch(tr);
    focus();
  }
  function tableItems() {
    const cell = cellInfo();
    if (!cell) return [];
    const g = cell.grid;
    return [
      c("Add row below", () => changeTable("row"), "", g.childCount < 30),
      c(
        "Add column after",
        () => changeTable("column"),
        "",
        g.firstChild.childCount < 10,
      ),
      c("Delete row", () => changeTable("removeRow"), "", g.childCount > 1),
      c(
        "Delete column",
        () => changeTable("removeColumn"),
        "",
        g.firstChild.childCount > 1,
      ),
      c("Delete table", () => changeTable("delete")),
    ];
  }
  const comment = c("Add comment", () => compose("comment"), mod + "Alt+M");
  const clear = c(
    "Clear formatting",
    () => chain().unsetAllMarks().clearNodes().run(),
    mod + "\\",
  );
  const links = () =>
    rich
      ? [
          c(
            ed.isActive("webLink") ? "Edit link" : "Insert link",
            link,
            mod + "K",
          ),
          ...(ed.isActive("webLink")
            ? [
                c("Open link", () =>
                  window.open(
                    safeURL(ed.getAttributes("webLink").href),
                    "_blank",
                    "noopener",
                  ),
                ),
                c("Remove link", () =>
                  chain().extendMarkRange("webLink").unsetMark("webLink").run(),
                ),
              ]
            : []),
        ]
      : [];
  const clips = () => [
    c("Cut", () => clipboard("Cut"), mod + "X", selected()),
    c("Copy", () => clipboard("Copy"), mod + "C", selected()),
    c("Paste plain text", () => clipboard("Paste"), mod + "Shift+V"),
  ];
  const formats = () =>
    ["Bold", "Italic", "Underline", "Strike", "Code"].map((label, i) =>
      c(
        (ed.isActive(label.toLowerCase()) ? "✓  " : "") + label,
        run("toggle" + label),
        [mod + "B", mod + "I", mod + "U", "", ""][i],
      ),
    );
  const insertTable = () => (rich ? [c("Table…", table, "", !cellInfo())] : []);
  const menus = {
    File: () => [
      c("Save named draft", () => compose("draft"), mod + "S"),
      c("Version history", () => switchTo("History")),
      null,
      c("Download formatted HTML", () => save(true)),
      c("Download plain text", () => save(false)),
      c("Print / Save PDF", () => window.print(), mod + "P"),
    ],
    Edit: () => [
      c("Undo", run("undo"), mod + "Z", ed.can().undo()),
      c("Redo", run("redo"), mod + "Shift+Z", ed.can().redo()),
      null,
      ...clips(),
      c("Select all", run("selectAll"), mod + "A"),
      null,
      c("Find and replace", find, mod + "F"),
    ],
    View: () => [
      c(
        root.classList.contains("wide") ? "Show sidebar" : "Hide sidebar",
        () => {
          root.classList.toggle("wide");
          draw();
        },
      ),
      c("Document outline", outline),
      ...["Comments", "Drafts", "History", "People"].map((t) =>
        c(t, () => switchTo(t)),
      ),
    ],
    Insert: () => [
      comment,
      ...links(),
      ...insertTable(),
      c("Divider", run("setHorizontalRule")),
      c("Quote", run("toggleBlockquote")),
      c("Code block", run("toggleCodeBlock")),
      c("Today’s date", () =>
        chain()
          .insertContent(
            new Date().toLocaleDateString(undefined, { dateStyle: "long" }),
          )
          .run(),
      ),
    ],
    Format: () => [
      ...formats(),
      null,
      c("Bulleted list", run("toggleBulletList")),
      c("Numbered list", run("toggleOrderedList")),
      c(
        "Indent list item",
        run("sinkListItem", "listItem"),
        "",
        ed.can().sinkListItem("listItem"),
      ),
      c(
        "Outdent list item",
        run("liftListItem", "listItem"),
        "",
        ed.can().liftListItem("listItem"),
      ),
      null,
      clear,
    ],
    Tools: () => [
      c("Word count", stats),
      c("Find and replace", find),
      c("Move block up", () => move(-1)),
      c("Move block down", () => move(1)),
      c("Keyboard shortcuts", shortcuts),
    ],
  };
  function outline() {
    const { d, show } = dialog("Document outline");
    let count = 0;
    ed.state.doc.descendants((n, pos) => {
      if (n.type.name === "heading") {
        count++;
        const b = btn(d, n.textContent || "Untitled", () => {
          d.close();
          chain()
            .setTextSelection(pos + 1)
            .scrollIntoView()
            .run();
        });
        b.style.cssText =
          "display:block;text-align:left;margin-left:" +
          (n.attrs.level - 1) * 14 +
          "px";
      }
    });
    if (!count) el(d, "p", "Use Title or Heading to add a section.");
    show();
  }
  function shortcuts() {
    const { d, show } = dialog("Keyboard shortcuts");
    for (const key of ["File", "Edit", "Insert", "Format"])
      for (const item of menus[key]())
        if (item?.key) el(d, "p", item.name + "　 " + item.key);
    el(d, "p", "Context menu　 Shift+F10");
    show();
  }
  function hide(restore = false) {
    popup.hidden = true;
    trigger?.setAttribute("aria-expanded", "false");
    if (restore) {
      if (trigger) trigger.focus();
      else focus();
    }
    trigger = null;
  }
  function open(items, x, y, b, keys = false) {
    hide();
    trigger = b;
    b?.setAttribute("aria-expanded", "true");
    popup.replaceChildren();
    for (const item of items) {
      if (!item) {
        el(popup, "hr");
        continue;
      }
      const opt = btn(popup, item.name, () => {
        hide();
        item.fn();
      });
      opt.setAttribute("role", "menuitem");
      opt.disabled = !item.ok;
      if (item.key) el(opt, "kbd", item.key);
    }
    popup.hidden = false;
    popup.style.left =
      Math.max(8, Math.min(x, innerWidth - popup.offsetWidth - 8)) + "px";
    popup.style.top =
      Math.max(8, Math.min(y, innerHeight - popup.offsetHeight - 8)) + "px";
    popup.scrollTop = 0;
    if (keys)
      popup.querySelector("button:enabled")?.focus({ preventScroll: true });
  }
  for (const [label, items] of Object.entries(menus)) {
    const b = btn(bar, label, (e) => {
      if (trigger === b) return hide();
      const box = b.getBoundingClientRect();
      open(items(), box.left, box.bottom + 3, b, e.detail === 0);
    });
    b.setAttribute("aria-haspopup", "menu");
    b.setAttribute("aria-expanded", "false");
    b.onpointerenter = () => {
      if (trigger && trigger !== b) b.click();
    };
    b.onkeydown = (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        b.click();
      }
    };
  }
  const context = (x, y, keys = false) => {
    const items = [
      ...clips(),
      null,
      ...links(),
      comment,
      null,
      ...tableItems(),
      ...(selected()
        ? [...formats().slice(0, 3), clear]
        : [...insertTable(), c("Select all", run("selectAll"))]),
    ];
    open(items, x, y, null, keys);
  };
  paper.addEventListener("contextmenu", (e) => {
    if (e.shiftKey) return;
    e.preventDefault();
    const hit = ed.view.posAtCoords({ left: e.clientX, top: e.clientY });
    if (hit && (hit.pos < sel().from || hit.pos > sel().to || sel().empty))
      ed.commands.setTextSelection(hit.pos);
    context(e.clientX, e.clientY);
  });
  for (const target of [bar, popup])
    target.onmousedown = (e) => e.preventDefault();
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!popup.contains(e.target) && !bar.contains(e.target)) hide();
    },
    true,
  );
  window.addEventListener("resize", () => hide());
  window.addEventListener(
    "scroll",
    (e) => {
      if (!popup.contains(e.target instanceof Node ? e.target : null)) hide();
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (!popup.hidden) {
        if (e.key === "Escape" || e.key === "Tab") {
          hide(true);
          e.preventDefault();
          return;
        }
        const options = [...popup.querySelectorAll("button:enabled")];
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          const i = options.indexOf(document.activeElement);
          options[
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? options.length - 1
                : (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) %
                  options.length
          ].focus();
          return;
        }
        if (trigger && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
          e.preventDefault();
          const buttons = [...bar.children];
          buttons[
            (buttons.indexOf(trigger) +
              (e.key === "ArrowLeft" ? -1 : 1) +
              buttons.length) %
              buttons.length
          ].click();
          return;
        }
      }
      if (!paper.contains(e.target)) return;
      if (e.shiftKey && e.key === "F10") {
        e.preventDefault();
        const p = ed.view.coordsAtPos(sel().from);
        context(p.left, p.bottom, true);
        return;
      }
      if (e.key === "Tab" && cellInfo()) {
        e.preventDefault();
        const { grid, start } = cellInfo(),
          cells = [];
        grid.descendants((n, pos) => {
          if (n.type.name === "gridCell") cells.push(start + pos + 3);
        });
        const i = cells.findLastIndex((p) => p <= sel().from);
        const pos = cells[i + (e.shiftKey ? -1 : 1)];
        if (pos) chain().setTextSelection(pos).run();
        return;
      }
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const fn = {
        k: rich ? link : null,
        f: find,
        s: () => compose("draft"),
        "\\": clear.fn,
      }[e.key.toLowerCase()];
      if (fn) {
        e.preventDefault();
        hide();
        fn();
      }
    },
    true,
  );
  if (rich) {
    const holder = el(tools, "div", null, "type-tools");
    $("#style").after(holder);
    const controls = [];
    for (const [key, label] of Object.entries({
      family: "Font",
      size: "Size",
      ink: "Text color",
      tint: "Highlight",
      align: "Align",
      leading: "Spacing",
    })) {
      const s = el(holder, "select");
      s.setAttribute("aria-label", label);
      s.title = label;
      s.add(new Option(label, ""));
      const colors = key === "ink" || key === "tint";
      for (const [i, value] of choices[key].entries()) {
        const name = colors
          ? (key === "ink"
              ? ["Pine", "Blue", "Berry", "Purple", "Rust", "Black"]
              : ["Gold", "Mint", "Sky", "Rose", "Lilac"])[i]
          : value.replace("px", "");
        const opt = new Option(name, value);
        if (colors) opt.style.backgroundColor = value;
        if (key === "ink") opt.style.color = "white";
        s.add(opt);
      }
      const paragraph = ["align", "leading"].includes(key);
      s.onchange = () => {
        const attrs = { [key]: s.value || null };
        if (paragraph)
          chain()
            .updateAttributes("paragraph", attrs)
            .updateAttributes("heading", attrs)
            .run();
        else chain().setMark("lettering", attrs).run();
      };
      controls.push(() => {
        s.value =
          ed.getAttributes(
            paragraph
              ? ed.isActive("heading")
                ? "heading"
                : "paragraph"
              : "lettering",
          )[key] || "";
      });
    }
    ed.on("transaction", () => controls.forEach((fn) => fn()));
    const addLink = btn(tools, "", link);
    addLink.title = "Insert link";
    addLink.setAttribute("aria-label", "Insert link");
    addLink.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 7l2-2a5 5 0 0 1 7 7l-2 2M14 17l-2 2a5 5 0 0 1-7-7l2-2M8 16l8-8"/></svg>';
    $("#comment").before(addLink);
  }
}
