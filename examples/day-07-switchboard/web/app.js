(async () => {
  const $ = (id) => document.getElementById(id);
  const role =
    new URLSearchParams(location.search).get("side") === "support"
      ? "support"
      : "customer";
  // Fragments are not sent with HTTP requests. Remove the bearer link before
  // connecting so reload uses the HttpOnly cookie rather than the address bar.
  const linkToken =
    role === "support"
      ? new URLSearchParams(location.hash.slice(1)).get("support")
      : null;
  if (linkToken)
    history.replaceState(null, "", location.pathname + location.search);
  let room = null,
    stream = null,
    paused = false,
    opened = false,
    pending = null,
    sending = false,
    refreshing = null,
    lastRendered = "",
    lastCount = 0;
  const notice = (text) => ($("notice").textContent = text);
  async function api(path, body) {
    const unavailableMessage =
      "Chat is temporarily unavailable. Please try again in a moment.";
    const response = await fetch(`/day/7/api/${path}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    }).catch(() => {
      throw Error(unavailableMessage);
    });
    if (response.status >= 500 || response.status === 423)
      throw Object.assign(Error(unavailableMessage), {
        status: response.status,
      });
    const data = await response.json().catch(() => {
      throw Error("Chat could not load. Please try again.");
    });
    if (!response.ok)
      throw Object.assign(
        new Error(data.title || data.message || "Please try again."),
        { status: response.status },
      );
    return data;
  }
  const action = (name, extra = {}) =>
    api("action", { role, action: name, ...extra });
  function stop() {
    stream?.close();
    stream = null;
  }
  function unavailable(text) {
    stop();
    paused = false;
    $("pause").textContent = "Pause connection";
    $("message").disabled = false;
    $("send").disabled = false;
    room = null;
    lastRendered = "";
    lastCount = 0;
    $("conversation").hidden = true;
    $("chat-intro").hidden = role === "support";
    $("start").textContent = "Start a new conversation";
    $("pending").hidden = true;
    pending = null;
    notice(text);
    if (role === "support") $("support-help").hidden = false;
  }
  function render() {
    if (!room) return;
    $("chat-intro").hidden = true;
    $("conversation").hidden = false;
    $("invite").hidden = role === "support";
    $("end").disabled = room.ended;
    $("ended").hidden = !room.ended;
    $("send-form").hidden = room.ended;
    $("invite").disabled = room.ended;
    $("presence").textContent = paused
      ? "Connection paused"
      : room.ended
        ? "Conversation ended"
        : room.peerOnline
          ? role === "customer"
            ? "Support browser connected"
            : "Customer browser connected"
          : role === "customer"
            ? "No support person connected"
            : "Customer is away";
    $("expiry").textContent =
      `Expires ${new Date(room.expiresAt).toLocaleString()} unless you send a message or reopen the chat.`;
    const signature = JSON.stringify(room.messages);
    if (signature !== lastRendered) {
      const box = $("messages"),
        nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 70;
      box.replaceChildren();
      if (!room.messages.length) {
        const p = document.createElement("p");
        p.className = "empty";
        p.textContent =
          role === "customer"
            ? "Your conversation starts here. Send a question, then open your private support link in another browser."
            : "You’re connected. Send a reply to the customer.";
        box.append(p);
      }
      for (const message of room.messages) {
        const el = document.createElement("article");
        el.className = `bubble${message.role === role ? " mine" : ""}`;
        const p = document.createElement("p");
        p.textContent = message.text;
        const meta = document.createElement("small");
        meta.textContent = `${message.role === "customer" ? "Customer" : "Support"} · ${new Date(message.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}${message.role === role ? " · Sent" : ""} · #${message.seq}`;
        el.append(p, meta);
        box.append(el);
      }
      if (nearBottom || lastCount === 0) box.scrollTop = box.scrollHeight;
      if (!opened && room.messages.length > lastCount)
        $("unread").hidden = false;
      lastCount = room.messages.length;
      lastRendered = signature;
    }
    // A response may have been lost after commit. Reconciliation confirms the send.
    if (
      pending &&
      room.messages.some((m) => m.role === role && m.id === pending.id)
    ) {
      pending = null;
      $("pending").hidden = true;
      $("message").disabled = false;
      $("send").disabled = false;
    }
  }
  async function refresh() {
    if (paused || !room) return;
    if (refreshing) return refreshing;
    refreshing = (async () => {
      try {
        room = await api(`state/${role}`);
        render();
      } catch (e) {
        if ([401, 403, 410].includes(e.status)) unavailable(e.message);
        else notice(e.message);
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }
  function connect() {
    stop();
    if (paused || !room) return;
    stream = new EventSource(`/day/7/api/events/${role}`);
    stream.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.unavailable) {
        void refresh();
        return;
      }
      $("connection-state").textContent =
        "Live updates connected · messages stored in Harper";
      void refresh();
    };
    stream.onerror = () => {
      $("connection-state").textContent =
        "Reconnecting live updates… Stored messages are safe.";
    };
  }
  async function openChat() {
    opened = true;
    $("chat").hidden = false;
    $("launcher").setAttribute("aria-expanded", "true");
    $("unread").hidden = true;
    if (room && !paused) {
      try {
        await action("resume");
        await refresh();
        connect();
      } catch (e) {
        notice(e.message);
      }
    }
    if (room && !room.ended) $("message").focus();
    else if (role === "customer") $("start").focus();
  }
  $("launcher").addEventListener("click", () => {
    if (opened) $("minimize").click();
    else void openChat();
  });
  $("open-inline").addEventListener("click", () => void openChat());
  $("minimize").addEventListener("click", () => {
    opened = false;
    $("chat").hidden = true;
    $("launcher").setAttribute("aria-expanded", "false");
    $("launcher").focus();
  });
  $("start").addEventListener("click", async () => {
    try {
      $("start").disabled = true;
      room = await api("start", {});
      notice("");
      render();
      connect();
      $("message").focus();
    } catch (e) {
      notice(e.message);
    } finally {
      $("start").disabled = false;
    }
  });
  async function sendPending() {
    if (sending || !pending) return;
    if (paused) {
      notice("Reconnect before sending your message.");
      return;
    }
    sending = true;
    $("send").disabled = true;
    $("retry").disabled = true;
    $("message").disabled = true;
    $("pending").hidden = false;
    $("pending-text").textContent = "Sending…";
    try {
      await action("send", pending);
      pending = null;
      $("pending").hidden = true;
      notice("");
      await refresh();
    } catch (e) {
      if ([401, 403, 410].includes(e.status)) unavailable(e.message);
      else if (e.status >= 400 && e.status < 500) {
        $("message").value = pending?.text || "";
        pending = null;
        $("pending").hidden = true;
        notice(e.message);
      } else {
        $("pending-text").textContent = `Not confirmed: ${pending?.text || ""}`;
        notice(
          "The send could not be confirmed. Retry uses the same message ID.",
        );
      }
    } finally {
      sending = false;
      $("retry").disabled = false;
      $("send").disabled = !!pending;
      $("message").disabled = !!pending;
      if (!pending) $("message").focus();
    }
  }
  $("send-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (paused) {
      notice("Reconnect before sending your message.");
      return;
    }
    if (pending || sending) return;
    const text = $("message").value.trim();
    if (!text) return;
    pending = { id: crypto.randomUUID(), text };
    $("message").value = "";
    void sendPending();
  });
  $("retry").addEventListener("click", () => void sendPending());
  $("message").addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      $("send-form").requestSubmit();
    }
  });
  $("invite").addEventListener("click", async () => {
    try {
      const data = await action("invite");
      $("support-url").value =
        `${location.origin}/day/7/?side=support#support=${data.pairing}`;
      $("open-desk").href = $("support-url").value;
      $("copy-status").textContent = "";
      $("pair-dialog").showModal();
    } catch (e) {
      notice(e.message);
    }
  });
  $("close-pair").addEventListener("click", () => $("pair-dialog").close());
  $("copy-code").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("support-url").value);
      $("copy-status").textContent =
        "Link copied. Paste it into another browser’s address bar.";
    } catch {
      $("support-url").select();
      $("copy-status").textContent = "Select and copy the link above.";
    }
  });
  $("end").addEventListener("click", async () => {
    if (
      !confirm(
        "End this conversation? Its transcript stays available until it expires.",
      )
    )
      return;
    try {
      await action("end");
      await refresh();
    } catch (e) {
      notice(e.message);
    }
  });
  $("delete").addEventListener("click", async () => {
    if (
      !confirm(
        "Delete this conversation for both participants? This cannot be undone.",
      )
    )
      return;
    try {
      await action("delete");
      unavailable("Conversation deleted. Both sides have lost access.");
    } catch (e) {
      notice(e.message);
    }
  });
  $("pause").addEventListener("click", async () => {
    paused = !paused;
    $("pause").textContent = paused ? "Reconnect" : "Pause connection";
    $("connection-state").textContent = paused
      ? "Paused: live updates, refreshes, and heartbeats stopped."
      : "Reconnecting…";
    if (paused) stop();
    else {
      await refresh();
      connect();
    }
    render();
  });
  if (role === "support") {
    document.body.classList.add("support-mode");
    $("storefront").hidden = true;
    $("support-home").hidden = false;
    $("demo-heading").textContent = "Take the other side";
    $("chat-title").textContent = "Support desk";
    $("chat-intro").hidden = true;
    $("chat").hidden = false;
    $("playground").append($("chat"));
    opened = true;
  }
  try {
    room = linkToken
      ? await api("pair", { pairing: linkToken })
      : await api(`state/${role}`);
    render();
    connect();
    if (role === "support") {
      $("support-help").hidden = true;
      await openChat();
    }
  } catch (e) {
    if (linkToken || ![401, 403, 410].includes(e.status)) notice(e.message);
  }
  setInterval(async () => {
    if (!room || paused || document.visibilityState !== "visible") return;
    try {
      if (opened) await action("heartbeat");
      await refresh();
    } catch (e) {
      if ([401, 403, 410].includes(e.status)) unavailable(e.message);
      else notice(e.message);
    }
  }, 15000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && !paused) void refresh();
  });
})().catch((error) => {
  document.getElementById("notice").textContent =
    "Chat could not start. Please reload the page.";
  console.error(error);
});
