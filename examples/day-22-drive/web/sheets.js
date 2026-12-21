import { replaceNumbers } from "./names.js";
import { refreshLegacy, nextReason } from "./reasons.js";
import { tabRoom } from "./discussion.js";
import { api, upload, download } from "./sync.js";
import {
  parseCSV,
  serialize,
  col,
  address,
  coordinates,
  calculate,
  patch,
} from "./csv.js";

export function startSheet(id, initial, drill) {
  const ledger = id === "list",
    viewer = crypto.randomUUID();
  const root = document.createElement("section");
  root.className = ledger ? "sheets ledger" : "sheets";
  document.querySelector(".hero").hidden = true;
  document.querySelector(".drive").style.display = "none";
  document.querySelector(".fine").hidden = true;
  document.querySelector(".drive").before(root);
  root.innerHTML = `
 <div class="sheetTop"><a href="?" title="Back to Drive">← Drive</a><div><small>❄ NORTH POLE SHEETS</small><h2 id="sheetName">Opening sheet…</h2></div>
 <span id="sync" role="status">Connecting</span><button id="comments">Comments</button><button id="history">History</button><button id="share">Copy link</button></div>
 <div class="toolbar"><div id="views"></div><input type="search" placeholder="Find in sheet" aria-label="Find in sheet" id="find"><button id="addCol">+ Column</button><button id="switch">Change verdict</button><button id="demo">Try Santa conflict</button><button id="offline">Work offline</button></div>
 <div class="fx"><b id="coord"></b><i>ƒx</i><input id="value" aria-label="Cell value" placeholder="Enter a value or =SUM(B2:B6)"><button id="commit">✓ Apply</button></div>
 <div id="decision" hidden></div>
 <div class="book"><div class="paper"><div class="viewport" tabindex="0" aria-label="Spreadsheet. Use arrows to navigate. Enter to edit."><table></table></div>
 <div class="bottom"><button id="prev">‹</button><span id="count"></span><button id="next">›</button><span id="traffic"></span></div></div>
 <section class="margin"><div id="localNotice" hidden>Comments and selections are local to this browser. Run Restart-Day-22.command to enable shared editing across browsers.</div><div id="presence"></div><div id="compose"><strong id="target"></strong><textarea id="note" placeholder="Leave a cell comment…" maxlength="500" aria-label="Comment"></textarea><button id="post">Post comment</button><button id="cancelReply" hidden>Cancel reply</button></div><div id="notes"></div></section></div>
 <div class="hint">Double-click to edit · Enter to save · Esc to cancel · Arrow keys to move · Public sample data only</div>`;
  const $ = (s) => root.querySelector(s),
    input = $("#value"),
    grid = $("table"),
    port = $(".viewport");
  const el = (p, tag, t) => {
    const x = document.createElement(tag);
    x.textContent = t;
    p.append(x);
    return x;
  };
  const btn = (p, t, fn) => {
    const b = el(p, "button", t);
    b.onclick = () => guard(fn);
    return b;
  };
  const status = (t) => ($("#sync").textContent = t);
  let file,
    rows = [],
    r = ledger ? 1 : 0,
    c = 0,
    page = 0,
    view = ledger && ["Naughty", "Nice"].includes(initial) ? initial : "All",
    visible = [],
    cols = 3,
    comments = [],
    peers = [],
    history = false,
    reply = null,
    adding = false,
    dirty = false,
    saving = false,
    offline = false,
    polling = false,
    preview = null,
    localRoom = null,
    editBase = "",
    version = 0,
    extra = 0;
  const cell = () => address(r, c),
    value = () => rows[r]?.[c] ?? "";
  const date = (t) =>
    new Date(t).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  const pageSize = 60;
  async function guard(fn) {
    try {
      await fn();
    } catch (e) {
      status(e.message);
    }
  }
  function blocked() {
    if (adding || saving || dirty || preview) {
      status("Finish editing or exit preview first.");
      return true;
    }
    return false;
  }
  function select(i, j, scroll = false) {
    if (i < 0 || j < 0 || j >= cols || i >= 100000 || blocked()) return;
    r = i;
    c = j;
    editBase = value();
    input.readOnly = ledger && i === 0;
    input.value = editBase;
    $("#coord").textContent = cell();
    grid.querySelector(".selected")?.classList.remove("selected");
    const td = grid.querySelector('[data-cell="' + cell() + '"]');
    td?.classList.add("selected");
    if (scroll) td?.scrollIntoView({ block: "nearest", inline: "nearest" });
    $("#target").textContent = reply
      ? "Reply to " + reply.cell
      : "Comment on " + cell();
    $("#switch").disabled = !r;
    $("#switch").textContent =
      rows[r]?.[1] === "Nice" ? "Move to Naughty" : "Move to Nice";
  }
  function markers() {
    const active = new Set(
      comments.filter((t) => !t.resolved).map((t) => t.cell),
    );
    const others = peers.filter((p) => p.viewer !== viewer);
    for (const td of grid.querySelectorAll("[data-cell]")) {
      const who = others
        .filter((p) => p.cell === td.dataset.cell)
        .map((p) => p.name)
        .join(", ");
      td.classList.toggle("marked", active.has(td.dataset.cell));
      td.classList.toggle("peer", !!who);
      td.title = who || td.textContent;
    }
    $("#presence").textContent = peers.length
      ? peers
          .map((p) =>
            p.viewer === viewer ? p.name + " (you)" : p.name + " · " + p.cell,
          )
          .join("  /  ")
      : "You · " + viewer.slice(0, 4);
  }
  function inlineEdit(first) {
    if (adding || saving || preview || input.readOnly) return;
    const td = grid.querySelector(".selected");
    if (!td) return;
    const editor = document.createElement("input");
    editor.className = "inlineEdit";
    editor.ariaLabel = "Edit " + cell();
    editor.value = first ?? input.value;
    editor.oninput = () => {
      input.value = editor.value;
      input.oninput();
    };
    editor.onkeydown = (e) => {
      e.stopPropagation();
      if (["Enter", "Escape", "Tab"].includes(e.key)) {
        editor.remove();
        input.onkeydown(e);
      }
    };
    editor.onblur = () => editor.remove();
    editor.onclick = (e) => e.stopPropagation();
    td.append(editor);
    editor.focus();
    if (first !== undefined) editor.oninput();
    else editor.select();
  }
  function render() {
    const q = $("#find").value.trim().toLowerCase();
    visible = [];
    cols = ledger
      ? 3
      : Math.min(
          512,
          Math.max(
            8,
            rows.reduce((n, row) => Math.max(n, row.length), 0),
          ) + extra,
        );
    const length = ledger ? rows.length : Math.max(rows.length, 25);
    for (let i = 0; i < length; i++) {
      if (
        i === 0 ||
        ((view === "All" || rows[i]?.[1] === view) &&
          (!q || rows[i]?.some((v) => v.toLowerCase().includes(q))))
      )
        visible.push(i);
    }
    page = Math.max(
      0,
      Math.min(page, Math.ceil((visible.length - 1) / pageSize) - 1),
    );
    const start = page * pageSize + 1,
      shown = [0, ...visible.slice(start, start + pageSize)];
    grid.replaceChildren();
    const head = grid.createTHead().insertRow();
    el(head, "th", "");
    for (let j = 0; j < cols; j++) el(head, "th", col(j));
    const body = grid.createTBody();
    let formulaBudget = 100;
    for (const i of shown) {
      const tr = body.insertRow();
      el(tr, "th", i + 1);
      for (let j = 0; j < cols; j++) {
        const td = tr.insertCell(),
          v = rows[i]?.[j] ?? "";
        td.dataset.cell = address(i, j);
        td.textContent =
          v.startsWith("=") && formulaBudget-- > 0 ? calculate(v, rows) : v;
        if (ledger && j === 1 && i)
          td.className = v === "Nice" ? "nice" : "naughty";
        if (i === r && j === c) td.classList.add("selected");
        td.onclick = () => {
          select(i, j);
          port.focus({ preventScroll: true });
        };
        td.ondblclick = () => {
          if (i === r && j === c) inlineEdit();
        };
      }
    }
    if (!preview) rowFooter();
    $("#count").textContent =
      (shown.length === 1 ? "0" : start + "–" + (start + shown.length - 2)) +
      " of " +
      (visible.length - 1) +
      " rows";
    $("#prev").disabled = !page;
    $("#next").disabled = start + pageSize >= visible.length;
    for (const b of $("#views").children)
      b.classList.toggle("chosen", b.textContent === view);
    if (!dirty && !saving && !preview) {
      if (!shown.includes(r)) r = shown[1] ?? 0;
      select(r, Math.min(c, cols - 1));
    }
    markers();
  }
  function jump(ref) {
    if (blocked()) return;
    const [i, j] = coordinates(ref);
    if (i >= 100000 || j >= 512) return;
    view = "All";
    $("#find").value = "";
    page = Math.floor(Math.max(0, i - 1) / pageSize);
    r = i;
    c = j;
    render();
    select(i, j, true);
  }
  function sidebar() {
    $("#compose").hidden = history || !!preview;
    $("#history").classList.toggle("chosen", history);
    $("#comments").classList.toggle("chosen", !history);
    $("#comments").textContent =
      "Comments · " + comments.filter((t) => !t.resolved).length;
    const box = $("#notes");
    box.replaceChildren();
    if (history) {
      el(box, "strong", "Version history");
      for (const v of file.versions) {
        const card = el(box, "article", "");
        el(card, "b", "v" + v.number + " · " + date(v.time));
        el(
          card,
          "p",
          [v.author, v.cell, Math.ceil(v.size / 1024) + " KiB"]
            .filter(Boolean)
            .join(" · "),
        );
        if (v.number === version) el(card, "small", "CURRENT");
        else
          btn(card, "Preview", async () => {
            if (adding || dirty || saving) return;
            saving = true;
            try {
              const data = await read(v);
              preview = v;
              input.disabled = true;
              rows = data;
              render();
              sidebar();
              status("Previewing v" + v.number);
            } finally {
              saving = false;
            }
          });
      }
      if (preview) {
        btn(box, "Return to current", async () => {
          await install(file);
          sidebar();
        });
        btn(box, "Restore v" + preview.number, async () => {
          if (box.querySelector(".restoreChoice")) return;
          const choice = el(box, "div", "Restore this version for everyone?");
          choice.className = "restoreChoice";
          btn(choice, "Cancel", () => choice.remove());
          btn(choice, "Yes, restore", async () => {
            if (preview !== snapshot) return;
            const result = await api("restore", {
              id,
              base: version,
              number: snapshot.number,
            });
            await install(result.file);
          });
          const snapshot = preview;
        });
      }
      return;
    }
    if (!comments.length)
      el(box, "p", "No comments yet. Select a cell to start a thread.");
    for (const t of comments) {
      const card = el(box, "article", "");
      btn(card, t.cell, () => jump(t.cell));
      if (t.resolved) el(card, "small", " Resolved");
      for (const note of t.notes) {
        el(card, "p", note.text);
        el(card, "small", note.author + " · " + date(note.time));
      }
      const a = el(card, "div", "");
      btn(a, "Reply", () => {
        reply = t;
        $("#target").textContent = "Reply to " + t.cell;
        $("#cancelReply").hidden = false;
        $("#note").focus();
      });
      btn(a, t.resolved ? "Reopen" : "Resolve", async () => {
        comments = (await discussion("resolve", { id, thread: t.id })).comments;
        sidebar();
        markers();
      });
    }
  }
  function discussion(action, q) {
    if (offline) throw Error("Reconnect to comment.");
    return localRoom ? localRoom.write(action, q) : api(action, q);
  }
  function cancel() {
    reply = null;
    $("#cancelReply").hidden = true;
    $("#target").textContent = "Comment on " + cell();
  }
  $("#cancelReply").onclick = cancel;
  $("#post").onclick = () =>
    guard(async () => {
      const text = $("#note").value.trim();
      if (!text) return;
      $("#post").disabled = true;
      try {
        comments = (
          await discussion("comment", {
            id,
            viewer,
            cell: cell(),
            text,
            thread: reply?.id,
          })
        ).comments;
        $("#note").value = "";
        cancel();
        sidebar();
        markers();
      } finally {
        $("#post").disabled = false;
      }
    });
  $("#comments").onclick = () => {
    if (preview) return;
    history = false;
    sidebar();
    $("#note").focus();
  };
  $("#history").onclick = () => {
    if (!file) return;
    history = true;
    sidebar();
    $(".margin").scrollTop = 0;
  };
  $("#share").onclick = () =>
    guard(async () => {
      await navigator.clipboard.writeText(location.href);
      status("Link copied");
    });
  async function read(v) {
    const { bytes, missing } = await download(v);
    $("#traffic").textContent =
      missing.length +
      " blocks fetched · " +
      (v.hashes.length - missing.length) +
      " reused";
    const parsed = parseCSV(new TextDecoder().decode(bytes));
    if (ledger) for (const line of parsed) line[2] = line[2].trimEnd();
    return parsed;
  }
  function display(f, data) {
    file = f;
    version = f.versions[0].number;
    rows = data;
    preview = null;
    dirty = false;
    $("#decision").hidden = true;
    input.disabled = false;
    document.title = f.name + " · North Pole Sheets";
    $("#sheetName").textContent = f.name;
    status("Saved · v" + version);
    render();
    sidebar();
  }
  async function install(f) {
    const data = await read(f.versions[0]);
    display(f, data);
  }
  async function poll() {
    if (adding || polling || saving || offline || preview || document.hidden)
      return;
    polling = true;
    try {
      const result = await api("list", { sheet: id, viewer, cell: cell() });
      if (adding || saving || offline || preview) return;
      const f = result.file || result.entries?.find((x) => x.id === id);
      if (!f) throw Error("Sheet unavailable");
      if (
        !result.sheetReady &&
        ["localhost", "127.0.0.1"].includes(location.hostname)
      ) {
        localRoom ??= tabRoom(id, viewer);
        Object.assign(result, localRoom.snapshot(cell()));
      } else localRoom = null;
      peers = result.peers || [];
      $("#localNotice").hidden = !localRoom;
      const changed =
        JSON.stringify(comments) !== JSON.stringify(result.comments || []);
      comments = result.comments || [];
      if (f.versions[0].number > version) {
        const data = await read(f.versions[0]);
        if (
          adding ||
          saving ||
          offline ||
          preview ||
          version >= f.versions[0].number
        )
          return;
        if (
          ledger &&
          !version &&
          !dirty &&
          ["localhost", "127.0.0.1", ""].includes(location.hostname) &&
          !localStorage.getItem("pole-roster-v3")
        ) {
          const refreshed = refreshLegacy(data);
          const updated = replaceNumbers(refreshed ?? data) ?? refreshed;
          if (updated) {
            status("Updating the list…");
            const result = await upload(
              new TextEncoder().encode(serialize(updated, true)),
              { id, base: f.versions[0].number },
              () => {},
            );
            if (result.conflict) return;
            localStorage.setItem("pole-roster-v3", "1");
            display(result.file, updated);
            return;
          }
        }
        if (dirty) {
          status("Shared sheet updated · draft kept");
        } else display(f, data);
      } else {
        if (changed) sidebar();
        markers();
        if (!dirty) status("Synced · v" + version);
      }
    } catch (e) {
      status(e.message + " · retrying");
    } finally {
      polling = false;
    }
  }
  async function save(edit, base = file, data = rows) {
    if (saving || preview || !file || (ledger && edit.r === 0)) return;
    if (offline) {
      status("Draft held in this tab · reconnect to save");
      return;
    }
    saving = true;
    input.disabled = true;
    try {
      for (let n = 0; n < 4; n++) {
        const next = patch(data, edit);
        if (!next) {
          const box = $("#decision");
          box.hidden = false;
          box.replaceChildren();
          el(
            box,
            "strong",
            address(edit.r, edit.c) +
              " changed elsewhere. Shared value “" +
              (data[edit.r]?.[edit.c] ?? "") +
              "” · Your edit “" +
              edit.after +
              "”",
          );
          btn(box, "Use shared", () => display(base, data));
          btn(box, "Keep mine", () =>
            save({ ...edit, before: data[edit.r]?.[edit.c] ?? "" }, base, data),
          );
          status("Resolve conflict");
          return;
        }
        if (ledger && edit.c === 1 && edit.after !== edit.before) {
          if (!["Nice", "Naughty"].includes(edit.after))
            throw Error("Use Nice or Naughty.");
          if (data[edit.r][2] === rows[edit.r][2])
            next[edit.r][2] = nextReason(data, edit.r, edit.after);
        }
        status("Saving…");
        const bytes = new TextEncoder().encode(serialize(next, ledger));
        const result = await upload(
          bytes,
          {
            id,
            base: base.versions[0].number,
            viewer,
            cell: address(edit.r, edit.c),
          },
          () => {},
        );
        if (result.conflict) {
          base = result.conflict;
          data = await read(base.versions[0]);
          continue;
        }
        saving = false;
        display(result.file, next);
        $("#traffic").textContent =
          result.sent.toLocaleString() +
          " bytes sent · " +
          (result.hashes.length - result.missing.length) +
          " blocks reused";
        return;
      }
      throw Error("Busy sheet. Try saving again.");
    } finally {
      saving = false;
      input.disabled = !$("#decision").hidden;
    }
  }
  function apply() {
    if (!dirty || input.disabled) return;
    return save({ r, c, before: editBase, after: input.value });
  }
  input.oninput = () => {
    dirty = true;
    status("Unsaved · Enter to apply");
  };
  input.onkeydown = (e) => {
    if (e.key === "Escape") {
      dirty = false;
      input.value = editBase;
      port.focus();
      poll();
    }
    if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      guard(async () => {
        await apply();
        if (!dirty) {
          port.focus();
          move(e.key === "Tab" ? 0 : 1, e.key === "Tab" ? 1 : 0);
        }
      });
    }
  };
  $("#commit").onclick = () => guard(apply);
  function move(dr, dc) {
    const pos = visible.indexOf(r) + dr;
    if (pos < 0 || pos >= visible.length || blocked()) return;
    const i = visible[pos];
    if (pos && Math.floor((pos - 1) / pageSize) !== page) {
      page = Math.floor((pos - 1) / pageSize);
      render();
    }
    select(i, c + dc, true);
  }
  port.onkeydown = (e) => {
    if (adding || e.target.closest("tfoot")) return;
    const step = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowDown: [1, 0],
      ArrowUp: [-1, 0],
      Tab: [0, e.shiftKey ? -1 : 1],
    }[e.key];
    if (step) {
      e.preventDefault();
      move(step[0], step[1] || 0);
    } else if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      inlineEdit();
    } else if (
      e.key.length === 1 &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !dirty
    ) {
      e.preventDefault();
      inlineEdit(e.key);
    }
  };
  for (const v of ledger ? ["All", "Naughty", "Nice"] : ["All"])
    btn($("#views"), v, () => {
      if (blocked()) return;
      view = v;
      page = 0;
      r = 1;
      render();
    });
  $("#find").oninput = () => {
    if (blocked()) return;
    page = 0;
    r = -1;
    render();
  };
  for (const [key, delta] of [
    ["prev", -1],
    ["next", 1],
  ])
    $("#" + key).onclick = () => {
      if (blocked()) return;
      page += delta;
      r = -1;
      render();
      port.scrollTop = 0;
    };
  $("#addCol").hidden = ledger;
  $("#addCol").onclick = () => {
    if (blocked() || cols >= 512) return;
    extra++;
    render();
    select(r, cols - 1, true);
  };
  function rowFooter() {
    const foot = grid.createTFoot();
    const strip = foot.insertRow().insertCell();
    strip.colSpan = cols + 1;
    const add = btn(strip, "＋ Add row", begin);
    add.id = "addRow";
    function begin() {
      if (blocked() || !file) return;
      if (offline) {
        status("Reconnect to add a row.");
        return;
      }
      adding = true;
      const locked = [
        input,
        $("#commit"),
        $("#find"),
        $("#prev"),
        $("#next"),
        $("#offline"),
        $("#history"),
        $("#addCol"),
        $("#demo"),
        $("#switch"),
        ...$("#views").children,
      ];
      const unlock = locked.filter((x) => !x.disabled);
      unlock.forEach((x) => (x.disabled = true));
      strip.parentElement.hidden = true;
      const tr = foot.insertRow();
      el(tr, "th", "+");
      const fields = [];
      const index = rows.length;
      const initial = view === "Naughty" ? "Naughty" : "Nice";
      const hint = () => nextReason(rows, index, fields[1].value);
      for (let j = 0; j < cols; j++) {
        const field = document.createElement(
          ledger && j === 1 ? "select" : "input",
        );
        const label = ledger
          ? ["Fictional name", "Status", "Reason"][j]
          : rows[0]?.[j] || col(j);
        field.setAttribute("aria-label", "New row " + label);
        if (ledger && j === 1) {
          for (const text of ["Naughty", "Nice"]) el(field, "option", text);
          field.value = initial;
          field.onchange = () => {
            fields[2].placeholder = hint();
          };
        } else {
          field.placeholder = ledger && j === 2 ? hint() : label;
          if (ledger) field.maxLength = j === 0 ? 36 : 79;
        }
        tr.insertCell().append(field);
        fields.push(field);
      }
      const actions = foot.insertRow().insertCell();
      actions.colSpan = cols + 1;
      const controls = el(actions, "div", "");
      const submit = btn(controls, "Save row", persist);
      const cancel = btn(controls, "Cancel", () => {
        if (!saving) {
          finish();
          render();
          $("#addRow").focus();
          status("Row discarded");
        }
      });
      const msg = el(controls, "span", "Appends to the end of the sheet.");
      msg.setAttribute("role", "status");
      function finish() {
        adding = false;
        unlock.forEach((x) => (x.disabled = false));
      }
      foot.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          cancel.click();
        }
        if (e.key === "Enter" && e.target.tagName === "INPUT") {
          e.preventDefault();
          submit.click();
        }
      };
      async function persist() {
        if (saving) return;
        const entry = fields.map((f) => f.value.trim());
        if (ledger) {
          if (!/^[\p{L}\d][\p{L}\d '_-]{0,35}$/u.test(entry[0])) {
            msg.textContent =
              "Enter a fictional name using letters, numbers, spaces, apostrophes or hyphens.";
            fields[0].focus();
            return;
          }
          entry[2] ||= hint();
          if (!/^[\p{L}\d][\p{L}\d '.!?_-]{0,78}$/u.test(entry[2])) {
            msg.textContent = "Use a short reason without commas or quotes.";
            fields[2].focus();
            return;
          }
        } else {
          while (entry.length && !entry.at(-1)) entry.pop();
          if (!entry.length) {
            msg.textContent = "Enter at least one value.";
            fields[0].focus();
            return;
          }
        }
        saving = true;
        const controlsToLock = [...fields, submit, cancel];
        controlsToLock.forEach((x) => (x.disabled = true));
        msg.textContent = "Saving…";
        try {
          let base = file,
            data = rows;
          for (let attempt = 0; attempt < 3; attempt++) {
            const fresh = [...data, entry];
            const result = await upload(
              new TextEncoder().encode(serialize(fresh, ledger)),
              {
                id,
                base: base.versions[0].number,
                viewer,
                cell: address(data.length, 0),
              },
              () => {},
            );
            if (result.conflict) {
              base = result.conflict;
              data = await read(base.versions[0]);
              continue;
            }
            saving = false;
            finish();
            $("#find").value = "";
            if (ledger && view !== "All") view = entry[1];
            page = Number.MAX_SAFE_INTEGER;
            r = data.length;
            c = 0;
            display(result.file, fresh);
            select(r, 0, true);
            port.focus({ preventScroll: true });
            status("Added row " + (r + 1) + " · v" + version);
            return;
          }
          throw Error("The sheet is busy. Try Save row again.");
        } catch (e) {
          msg.textContent = e.message;
        } finally {
          saving = false;
          controlsToLock.forEach((x) => (x.disabled = false));
        }
      }
      port.scrollLeft = 0;
      fields[0].focus({ preventScroll: true });
      controls.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }
  $("#switch").hidden = $("#demo").hidden = !ledger;
  $("#switch").onclick = () =>
    guard(async () => {
      if (!r || blocked() || offline) return;
      select(r, 1);
      input.value = value() === "Nice" ? "Naughty" : "Nice";
      input.oninput();
      await apply();
    });
  $("#demo").onclick = () =>
    guard(() => {
      if (file && !blocked() && !offline)
        return drill(file, view === "All" ? "Naughty" : view);
    });
  $("#offline").onclick = () =>
    guard(async () => {
      if (adding || saving || preview) return;
      offline = !offline;
      $("#offline").textContent = offline ? "Reconnect" : "Work offline";
      $("#post").disabled = offline;
      if (offline) status("Offline · one cell draft");
      else if (dirty) await apply();
      else await poll();
    });
  window.addEventListener("beforeunload", (e) => {
    if (adding || dirty || saving || $("#note").value) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  poll();
  setInterval(poll, 1800);
}
