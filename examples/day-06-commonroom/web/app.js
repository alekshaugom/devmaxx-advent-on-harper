const $ = (s) => document.querySelector(s),
  el = (tag, className, text) => {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined) n.textContent = text;
    return n;
  };
let identity = null;
try {
  identity = JSON.parse(localStorage.getItem("commonroom-guest") || "null");
} catch {}
let refreshQueued = false,
  resetQueued = false;
let state = null,
  viewer = identity?.profile.id || "all",
  filter = "all",
  next = null,
  pending = null,
  stream = null,
  retry = null,
  refreshTimer = null,
  fetching = false,
  threadId = null,
  peoplePage = 0;
const rendered = new Map();
const date = (t) =>
  new Date(t).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const person = (id) =>
  state?.profiles.find((p) => p.id === id) || {
    id,
    name: "Former neighbor",
    bio: "",
    color: "#8b9a7f",
  };
const avatar = (p) => {
  const n = el(
    "span",
    "avatar",
    p.name
      .split(" ")
      .map((s) => s[0])
      .slice(0, 2)
      .join(""),
  );
  n.style.background = p.color || "#8b9a7f";
  return n;
};
async function api(action, data = {}) {
  const r = await fetch("/day/6/api/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  let value;
  try {
    value = await r.json();
  } catch {
    throw Error("The community is temporarily unavailable. Please retry.");
  }
  if (!r.ok)
    throw Error(value.title || value.message || "Please try again shortly.");
  return value;
}
function message(error) {
  $("#message").textContent = error.message || error;
}
function guest() {
  if (identity) return true;
  $("#join-dialog").showModal();
  return false;
}
function credentials(extra = {}) {
  return { actor: identity.profile.id, token: identity.token, ...extra };
}
function updateIdentity() {
  if (!identity) return;
  $("#join-top").textContent = identity.profile.name;
  const line = $("#identity-line");
  line.replaceChildren(avatar(identity.profile));
  const box = el("div");
  box.append(
    el("strong", "", identity.profile.name),
    el(
      "small",
      "",
      "Your browser remembers you. Your contributions live in Harper.",
    ),
  );
  line.append(box);
}
async function act(kind, data, button) {
  if (!guest()) return;
  if (button) button.disabled = true;
  try {
    await api(kind, credentials(data));
    await refresh(false);
    if (threadId) await openThread(threadId, false);
  } catch (e) {
    message(e);
    if ($("#thread-dialog").open) $("#thread-error").textContent = e.message;
  } finally {
    if (button) button.disabled = false;
  }
}
function linkCard(post) {
  if (!post.link) return null;
  let url;
  try {
    url = new URL(post.link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const card = el("a", "link-card");
  card.href = url.href;
  card.target = "_blank";
  card.rel = "noopener noreferrer nofollow";
  card.append(
    el("small", "", (post.card?.site || url.hostname) + " ↗"),
    el("strong", "", post.card?.title || url.hostname),
  );
  card.append(
    el(
      "p",
      "",
      post.card?.description ||
        "A link shared by a community member. Preview metadata is not fetched.",
    ),
  );
  return card;
}
function content(post, container) {
  container.append(el("p", "post-text", post.text));
  const card = linkCard(post);
  if (card) container.append(card);
  if (post.photo) {
    const figure = el("figure", "photo"),
      img = el("img");
    img.src = "/day/6/api/photo/" + post.photo;
    img.alt =
      {
        tree: "A family choosing an evergreen at a warmly lit tree lot",
        table: "A welcoming table with homemade food and autumn decorations",
        walk: "A quiet autumn path through golden trees",
      }[post.photo] || "Seasonal illustration";
    img.loading = "lazy";
    figure.append(
      img,
      el(
        "figcaption",
        "",
        "AI-generated illustration · stored as a Harper Blob",
      ),
    );
    container.append(figure);
  }
}
function postNode(post) {
  const card = el("article", "post");
  card.dataset.id = post.id;
  const p = person(post.author);
  if (post.kind === "reshare")
    card.append(el("div", "reshared", "↻ " + p.name + " shared a story"));
  const head = el("div", "post-head"),
    who = el("div", "post-who");
  who.append(el("strong", "", p.name), el("small", "", date(post.createdAt)));
  head.append(
    avatar(p),
    who,
    el(
      "span",
      "tag",
      post.liveDemo
        ? "GENERATED LIVE"
        : post.fictional
          ? "FICTIONAL NEIGHBOR"
          : "GUEST",
    ),
  );
  card.append(head);
  content(post, card);
  if (post.original) {
    const o = el("div", "original");
    o.append(el("strong", "", person(post.original.author).name));
    content(post.original, o);
    card.append(o);
  }
  const actions = el("div", "post-actions");
  for (const [kind, label] of [
    ["like", "♡"],
    ["comment", "↳"],
    ["reshare", "↻"],
  ]) {
    const b = el(
      "button",
      kind === "like" && post.liked ? "liked" : "",
      `${label} ${post[kind === "like" ? "likes" : kind === "comment" ? "comments" : "reshares"] || 0}`,
    );
    b.dataset.action = kind;
    b.setAttribute(
      "aria-label",
      `${kind === "like" ? "Like" : kind === "comment" ? "Comments on" : "Reshare"} ${p.name}’s post`,
    );
    b.onclick = () =>
      kind === "comment"
        ? openThread(post.id)
        : act(kind, { target: post.id }, b);
    actions.append(b);
  }
  if (identity?.profile.id === post.author) {
    const b = el("button", "delete", "Delete");
    b.onclick = () => act("delete", { target: post.id }, b);
    actions.append(b);
  }
  card.append(actions);
  return card;
}
function updateCounts(post) {
  const node = $("#feed").querySelector(`[data-id="${post.id}"]`);
  if (!node) return;
  for (const [kind, label, count] of [
    ["like", "♡", post.likes],
    ["comment", "↳", post.comments],
    ["reshare", "↻", post.reshares],
  ]) {
    const button = node.querySelector(`[data-action="${kind}"]`);
    button.textContent = `${label} ${count || 0}`;
    if (kind === "like") button.classList.toggle("liked", post.liked);
  }
  rendered.set(post.id, post);
}
function drawFeed(rows, { append = false } = {}) {
  if (!append) {
    $("#feed").replaceChildren();
    rendered.clear();
  }
  for (const post of rows) {
    if (rendered.has(post.id)) {
      updateCounts(post);
      continue;
    }
    rendered.set(post.id, post);
    $("#feed").append(postNode(post));
  }
  if (!rendered.size)
    $("#feed").append(
      el(
        "div",
        "loading",
        "Nothing here yet. Follow a neighbor or share the first story.",
      ),
    );
  $("#more").hidden = !next;
}
function personNode(p) {
  const row = el("div", "person"),
    info = el("div", "person-info");
  info.append(el("strong", "", p.name), el("small", "", p.bio));
  row.append(avatar(p), info);
  const ownFollowing =
    viewer === identity?.profile.id
      ? state.following
      : state.guestFollowing || [];
  const b = el(
    "button",
    "",
    ownFollowing.includes(p.id) ? "Following" : "+ Follow",
  );
  b.setAttribute(
    "aria-label",
    `${ownFollowing.includes(p.id) ? "Unfollow" : "Follow"} ${p.name}`,
  );
  b.onclick = () => act("follow", { target: p.id }, b);
  row.append(b);
  return row;
}
function drawSide() {
  const s = state.stats;
  $("#retained").textContent = s.entries;
  $("#retention-meter").style.width = `${Math.min(100, s.entries / 10)}%`;
  const live = s.live && s.live.remaining > 0 && s.live.until > Date.now();
  $("#live").disabled = Boolean(live);
  $("#live").textContent = live
    ? "Shared session running…"
    : "Start a shared 60-second session";
  $("#live-status").textContent = live
    ? `${s.live.completed} of 20 generated actions completed · everyone sees the same session.`
    : "20 generated actions maximum. Shared by every viewer.";
  $("#activity").replaceChildren();
  for (const event of s.events.slice(0, 4)) {
    const p = el("p", "", event.text);
    p.append(el("time", "", date(event.at)));
    $("#activity").append(p);
  }
  $("#people").replaceChildren(
    ...state.profiles
      .filter((p) => p.fictional)
      .slice(peoplePage, peoplePage + 5)
      .map(personNode),
  );
  $("#read-work").textContent =
    `This snapshot inspected ${s.candidateRecords} retained contributions and returned ${s.returned} posts. Actual domain work; not physical disk-read counts. ${s.pruned} contributions have been removed by retention.`;
  $("#sources").replaceChildren();
  for (const source of Object.values(state.sources)) {
    const a = el("a", "", `${source.site}: ${source.title} ↗`);
    a.href = source.url;
    a.target = "_blank";
    a.rel = "noreferrer";
    $("#sources").append(a);
  }
  const selected = $("#viewer").value;
  $("#viewer").replaceChildren(new Option("The whole community", "all"));
  if (identity)
    $("#viewer").append(
      new Option(
        "My following view · " + identity.profile.name,
        identity.profile.id,
      ),
    );
  for (const p of state.profiles.filter((p) => p.fictional))
    $("#viewer").append(new Option(p.name, p.id));
  $("#viewer").value = viewer;
  if ($("#people-dialog").open)
    $("#people-grid").replaceChildren(
      ...state.profiles.filter((p) => p.fictional).map(personNode),
    );
}
async function refresh(reset = false) {
  if (fetching) {
    refreshQueued = true;
    resetQueued ||= reset;
    return;
  }
  fetching = true;
  try {
    const fresh = await api("state", {
      viewer,
      actor: identity?.profile.id,
      filter,
    });
    const old = state;
    state = fresh;
    drawSide();
    if (reset || !old) {
      next = fresh.next;
      drawFeed(fresh.entries);
      pending = null;
      $("#new-posts").hidden = true;
    } else {
      for (const post of fresh.entries) updateCounts(post);
      const newRows = fresh.entries.filter((e) => !rendered.has(e.id));
      if (newRows.length) {
        pending = fresh;
        $("#new-posts").hidden = false;
        $("#new-posts").textContent =
          `${newRows.length} new ${newRows.length === 1 ? "story" : "stories"} · catch up ↑`;
      } else {
        pending = null;
        $("#new-posts").hidden = true;
      }
      // Deletions are reconciled against an explicit list of retained IDs, not just page membership.
      for (const [id] of rendered)
        if (!fresh.retainedIds.includes(id)) {
          const node = $("#feed").querySelector(`[data-id="${id}"]`);
          node?.remove();
          rendered.delete(id);
        }
    }
    $("#message").textContent = "";
    if (threadId && $("#thread-dialog").open) await openThread(threadId, false);
  } catch (e) {
    message(e);
  } finally {
    fetching = false;
    if (refreshQueued) {
      const resetNext = resetQueued;
      refreshQueued = false;
      resetQueued = false;
      queueMicrotask(() => refresh(resetNext));
    }
  }
}
function queueRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => refresh(false), 700);
}
function connect() {
  stream?.close();
  clearTimeout(retry);
  if (document.hidden) return;
  stream = new EventSource("/day/6/api/events");
  stream.onmessage = () => {
    $("#connection").textContent = "Live with Harper";
    queueRefresh();
  };
  stream.onerror = () => {
    stream.close();
    $("#connection").textContent = "Reconnecting · your feed is saved";
    retry = setTimeout(() => {
      refresh(false);
      connect();
    }, 10000);
  };
}
async function openThread(id, show = true) {
  threadId = id;
  try {
    const response = await fetch("/day/6/api/thread/" + encodeURIComponent(id));
    const data = await response.json();
    if (!response.ok) {
      $("#thread-root").replaceChildren(
        el("h2", "", "Conversation no longer retained"),
      );
      $("#comments").replaceChildren();
      $("#comment-form").hidden = true;
      throw Error(data.title || "Conversation no longer retained.");
    }
    $("#comment-form").hidden = false;
    $("#thread-root").replaceChildren(
      el("h2", "", person(data.entry.author).name),
      el("p", "", data.entry.text),
    );
    $("#comments").replaceChildren();
    for (const c of data.comments) {
      const row = el("div", "comment");
      row.append(
        el("strong", "", person(c.author).name),
        el(
          "small",
          "",
          date(c.createdAt) + (c.fictional ? " · fictional" : ""),
        ),
        el("p", "", c.text),
      );
      if (c.author === identity?.profile.id) {
        const b = el("button", "", "Delete my reply");
        b.onclick = () => act("delete", { target: c.id }, b);
        row.append(b);
      }
      $("#comments").append(row);
    }
    if (!data.comments.length)
      $("#comments").append(el("p", "", "Be the first to add a thought."));
    if (show && !$("#thread-dialog").open) $("#thread-dialog").showModal();
  } catch (e) {
    $("#thread-error").textContent = e.message;
  }
}
$("#join-top").onclick = () => {
  if (identity) {
    viewer = identity.profile.id;
    filter = "following";
    selectFilter();
    refresh(true);
  } else $("#join-dialog").showModal();
};
$("#join-form").onsubmit = async (e) => {
  e.preventDefault();
  const button = e.submitter;
  button.disabled = true;
  try {
    try {
      localStorage.setItem("commonroom-storage-check", "ok");
      localStorage.removeItem("commonroom-storage-check");
    } catch {
      throw Error("Enable browser storage before creating a guest profile.");
    }
    const result = await api("join", {
      name: $("#guest-name").value,
      bio: $("#guest-bio").value,
    });
    try {
      localStorage.setItem("commonroom-guest", JSON.stringify(result));
    } catch {
      throw Error(
        "This browser cannot save your guest key. Enable local storage before joining.",
      );
    }
    identity = result;
    viewer = result.profile.id;
    updateIdentity();
    $("#join-dialog").close();
    await refresh(true);
  } catch (error) {
    $("#join-error").textContent = error.message;
  } finally {
    button.disabled = false;
  }
};
$("#post-form").onsubmit = async (e) => {
  e.preventDefault();
  if (!guest()) return;
  const b = e.submitter;
  b.disabled = true;
  try {
    await api(
      "post",
      credentials({
        text: $("#post-text").value,
        link: $("#post-link").value,
        photo: $("#post-photo").value,
      }),
    );
    $("#post-form").reset();
    filter = "all";
    selectFilter();
    await refresh(true);
  } catch (error) {
    message(error);
  } finally {
    b.disabled = false;
  }
};
$("#comment-form").onsubmit = async (e) => {
  e.preventDefault();
  if (!guest()) return;
  const b = e.submitter;
  b.disabled = true;
  try {
    await api(
      "comment",
      credentials({ target: threadId, text: $("#comment-text").value }),
    );
    $("#comment-text").value = "";
    $("#thread-error").textContent = "";
    await openThread(threadId, false);
    await refresh(false);
  } catch (error) {
    $("#thread-error").textContent = error.message;
  } finally {
    b.disabled = false;
  }
};
function selectFilter() {
  document
    .querySelectorAll("[data-filter]")
    .forEach((b) =>
      b.classList.toggle("selected", b.dataset.filter === filter),
    );
  $("#feed-title").textContent = {
    all: "Around the commonroom",
    following: "From your corner",
    news: "Worth a closer look",
    photos: "The season, in pictures",
  }[filter];
}
document.querySelectorAll("[data-filter]").forEach(
  (b) =>
    (b.onclick = () => {
      filter = b.dataset.filter;
      if (filter === "following" && viewer === "all")
        viewer = identity?.profile.id || "person-1";
      selectFilter();
      refresh(true);
    }),
);
$("#viewer").onchange = () => {
  viewer = $("#viewer").value;
  if (viewer !== "all") filter = "following";
  else filter = "all";
  selectFilter();
  refresh(true);
};
$("#new-posts").onclick = () => {
  if (!pending) return;
  next = pending.next;
  drawFeed(pending.entries);
  pending = null;
  $("#new-posts").hidden = true;
};
$("#more").onclick = async () => {
  const b = $("#more");
  b.disabled = true;
  try {
    const result = await api("state", {
      viewer,
      actor: identity?.profile.id,
      filter,
      before: next,
    });
    next = result.next;
    drawFeed(result.entries, { append: true });
  } catch (e) {
    message(e);
  } finally {
    b.disabled = false;
  }
};
$("#live").onclick = async () => {
  const b = $("#live");
  b.disabled = true;
  try {
    await api("live");
    await refresh(false);
  } catch (e) {
    message(e);
    b.disabled = false;
  }
};
$("#design-open").onclick = () => $("#design-dialog").showModal();
$("#schedule-open").onclick = (e) => {
  e.preventDefault();
  $("#schedule-dialog").showModal();
};
$("#all-people").onclick = () => {
  $("#people-grid").replaceChildren(
    ...state.profiles.filter((p) => p.fictional).map(personNode),
  );
  $("#people-dialog").showModal();
};
document
  .querySelectorAll("[data-close]")
  .forEach((b) => (b.onclick = () => b.closest("dialog").close()));
$("#thread-dialog").addEventListener("close", () => {
  threadId = null;
  $("#thread-error").textContent = "";
});
$("#followers").oninput = () => {
  const n = Number($("#followers").value);
  $("#follower-value").textContent = n;
  $("#write-work").textContent =
    `With ${n.toLocaleString()} followers: 1 canonical post + ${n.toLocaleString()} feed-reference writes = ${(n + 1).toLocaleString()} writes at publication, before notifications. Fan-out on read stores the post once and spends work when feeds are read.`;
};
$("#followers").oninput();
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stream?.close();
    clearTimeout(retry);
  } else {
    refresh(false);
    connect();
  }
});
window.addEventListener("online", () => {
  refresh(false);
  connect();
});
window.addEventListener("storage", (e) => {
  if (e.key === "commonroom-guest") {
    try {
      identity = JSON.parse(e.newValue);
      updateIdentity();
      refresh(true);
    } catch {}
  }
});
setInterval(() => {
  if (!document.hidden) refresh(false);
}, 30000);
updateIdentity();
await refresh(true);
connect();
