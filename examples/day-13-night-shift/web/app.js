import * as maplibregl from "./vendor/maplibre-gl.mjs";
maplibregl.setWorkerUrl("/day/13/vendor/maplibre-gl-worker.mjs");
/* Night Shift: the server owns cars, matching, offers and earnings. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id),
    money = (n) => "$" + (n / 100).toFixed(2),
    km = (n) =>
      n < 1000 ? Math.round(n) + " m" : (n / 1000).toFixed(1) + " km";
  let session = null,
    state = null,
    selected = null,
    draft = null,
    picking = false,
    resolvingDestination = false,
    destinationIssue = "",
    draggingMap = false,
    busy = false,
    showCells = false,
    streamController = null,
    destinationVersion = 0,
    lastPhoneKey = "",
    lastMiniKey = "",
    network = null;
  const peopleMarkers = new Map(),
    carMarkers = new Map(),
    peerMarkers = new Map(),
    venueMarkers = new Map();
  let openVenue = null,
    venueIssue = null;
  let cursor = null,
    lastPresence = 0,
    presenceTimer = null;
  async function presence() {
    if (!session || !state?.shared) return;
    if (Date.now() - lastPresence < 350) {
      clearTimeout(presenceTimer);
      presenceTimer = setTimeout(() => void presence(), 360);
      return;
    }
    lastPresence = Date.now();
    try {
      await api("presence", {
        cursor,
        rider: selected,
        mode: picking ? "placing" : selected ? "viewing" : "browsing",
      });
    } catch (e) {
      if (e.status === 410) {
        session = null;
        void start();
      }
    }
  }
  setInterval(() => void presence(), 10000);
  let destinationMarker = null;
  const riderHeads = [
    "👩🏻‍🦰",
    "👨🏾‍🦱",
    "🧑🏽‍🦱",
    "👩🏿‍🦳",
    "👨🏻‍🦳",
    "👩🏽",
    "🧔🏿",
    "🧕🏽",
    "👨🏼‍🦰",
    "👩🏾‍🦱",
    "🧑🏻‍🦲",
    "👨🏿",
    "👩🏼‍🦳",
    "🧑🏾",
    "👨🏽‍🦲",
    "👩🏻",
    "🧓🏾",
    "🧑🏼‍🦰",
    "👩🏿",
    "👨🏻‍🦱",
  ];
  const empty = { type: "FeatureCollection", features: [] };
  let map,
    mini,
    framed = false;
  function error(message) {
    $("error").hidden = !message;
    $("error").textContent = message || "";
  }
  function warn(message) {
    $("map-warning").hidden = !message;
    $("map-warning").textContent = message || "";
  }
  async function api(path, body) {
    const response = await fetch("/day/13/api/" + path, {
      method: body ? "POST" : "GET",
      cache: "no-store",
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(session ? { "X-Night-Key": session.key } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(12000),
    });
    const data = await response.json();
    if (!response.ok)
      throw Object.assign(
        new Error(
          data.title || data.message || "The request could not be completed.",
        ),
        { status: response.status },
      );
    return data;
  }
  const feature = (geometry, properties = {}) => ({
    type: "Feature",
    geometry,
    properties,
  });
  function line(points) {
    return {
      type: "FeatureCollection",
      features:
        points?.length > 1
          ? [feature({ type: "LineString", coordinates: points })]
          : [],
    };
  }
  function source(m, id, data) {
    if (m?.getSource(id)) m.getSource(id).setData(data);
  }
  function setupMap(container, small) {
    const m = new maplibregl.Map({
      container,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: [-104.9937, 39.7515],
      zoom: small ? 12.6 : 14.2,
      minZoom: small ? 0 : 12,
      maxZoom: 18,
      attributionControl: !small,
      interactive: !small,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    if (!small) {
      m.addControl(
        new maplibregl.NavigationControl({ showCompass: false }),
        "top-right",
      );
      m.addControl(new maplibregl.ScaleControl(), "bottom-left");
    }
    m.on("load", () => {
      for (const id of ["area", "network", "cells", "route", "points"])
        m.addSource(id, { type: "geojson", data: empty });
      m.addLayer({
        id: "area",
        type: "fill",
        source: "area",
        paint: { "fill-color": "#30755a", "fill-opacity": 0.035 },
      });
      m.addLayer({
        id: "area-edge",
        type: "line",
        source: "area",
        paint: {
          "line-color": "#4d826d",
          "line-width": 1,
          "line-dasharray": [4, 4],
        },
      });
      m.addLayer({
        id: "network",
        type: "line",
        source: "network",
        paint: {
          "line-color": "#487f69",
          "line-width": small ? 1 : 2,
          "line-opacity": small ? 0.15 : 0.24,
        },
      });
      m.addLayer({
        id: "cells",
        type: "line",
        source: "cells",
        paint: {
          "line-color": "#814768",
          "line-width": 1.5,
          "line-opacity": 0.5,
        },
      });
      m.addLayer({
        id: "route",
        type: "line",
        source: "route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#206746",
          "line-width": small ? 3 : 5,
          "line-opacity": 0.85,
        },
      });
      m.addLayer({
        id: "points",
        type: "circle",
        source: "points",
        paint: {
          "circle-radius": 5,
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#fff",
          "circle-stroke-width": 2,
        },
      });
      if (!small) warn("");
      renderMaps();
    });
    m.on("error", () => {
      if (!small)
        warn(
          "The detailed map could not fully load. Check your connection and reload; your shift remains saved.",
        );
    });
    return m;
  }
  try {
    map = setupMap("map", false);
    mini = setupMap("mini", true);
  } catch (e) {
    warn("This map needs a browser with WebGL enabled.");
  }
  function selectedRider() {
    return state?.people.find((r) => r.id === selected);
  }
  function choose(id) {
    openVenue = null;
    selected = id;
    draft = null;
    picking = state.people.find((r) => r.id === id)?.state === "ready";
    destinationVersion++;
    resolvingDestination = false;
    destinationIssue = "";
    error("");
    render();
    void presence();
    if (innerWidth < 740)
      (picking ? $("map") : $("phone-title")).scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
  }
  const finePointer = matchMedia("(pointer: fine)");
  function hideCursorPin() {
    $("cursor-pin").hidden = true;
  }
  map?.on("mousemove", (e) => {
    cursor = [e.lngLat.lng, e.lngLat.lat];
    void presence();
    if (
      !picking ||
      resolvingDestination ||
      draggingMap ||
      busy ||
      selectedRider()?.state !== "ready" ||
      !finePointer.matches
    )
      return hideCursorPin();
    const pin = $("cursor-pin");
    pin.style.left = e.point.x + "px";
    pin.style.top = e.point.y + "px";
    pin.hidden = false;
  });
  map?.getCanvas().addEventListener("mouseleave", () => {
    hideCursorPin();
    cursor = null;
    void presence();
  });
  map?.on("dragstart", () => {
    draggingMap = true;
    hideCursorPin();
  });
  map?.on("dragend", () => {
    draggingMap = false;
  });
  $("destination-next").onclick = () => {
    $("phone-actions").scrollIntoView({ behavior: "smooth", block: "center" });
    $("request-ride")?.focus({ preventScroll: true });
  };
  map?.on("click", async (e) => {
    const r = selectedRider();
    if (!r || r.state !== "ready" || !picking || resolvingDestination || busy)
      return;
    const version = ++destinationVersion,
      id = r.id;
    error("");
    destinationIssue = "";
    resolvingDestination = true;
    hideCursorPin();
    render();
    try {
      const result = await api("destination", {
        id: session.id,
        rider: id,
        point: [e.lngLat.lng, e.lngLat.lat],
      });
      if (version !== destinationVersion || selected !== id) return;
      draft = result;
      picking = false;
      resolvingDestination = false;
      render();
      const pin = destinationMarker?.getElement().querySelector(".pin-mark");
      pin?.animate(
        [
          { transform: "translateY(-28px) rotate(-45deg)", opacity: 0.3 },
          { transform: "translateY(3px) rotate(-45deg)", opacity: 1 },
          { transform: "translateY(0) rotate(-45deg)", opacity: 1 },
        ],
        {
          duration: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? 0
            : 450,
          easing: "ease-out",
        },
      );
    } catch (e) {
      if (version === destinationVersion) {
        resolvingDestination = false;
        destinationIssue = e.message;
        error(e.message);
        render();
      }
    }
  });
  function apply(next) {
    if (state && next.revision < state.revision) return;
    const old = selectedRider(),
      fresh = next.people.find((r) => r.id === selected);
    if (
      old &&
      fresh &&
      (old.state !== fresh.state ||
        JSON.stringify(old.pos) !== JSON.stringify(fresh.pos))
    ) {
      draft = null;
      resolvingDestination = false;
      destinationVersion++;
      picking = fresh.state === "ready";
    }
    state = next;
    render();
  }
  async function command(action, extra = {}) {
    if (busy || !session) return;
    busy = true;
    if (action === "rush") venueIssue = null;
    error("");
    renderPhone();
    renderVenues();
    renderSupport();
    try {
      const next = await api("action", {
        id: session.id,
        action,
        command: crypto.randomUUID(),
        ...extra,
      });
      apply(next);
      if (action === "rush") focusVenue(extra.venue);
      if (action === "accept")
        $("handoff-note").textContent =
          "Accepted. You’re back on the rider’s phone to follow pickup and arrival.";
    } catch (e) {
      error(e.message);
      if (action === "rush")
        venueIssue = { id: extra.venue, message: e.message };
      try {
        apply(await api("state/" + session.id));
      } catch {}
    } finally {
      busy = false;
      render();
    }
  }
  async function stream() {
    streamController?.abort();
    const control = new AbortController();
    streamController = control;
    while (!control.signal.aborted && session) {
      try {
        const res = await fetch("/day/13/api/events/" + session.id, {
          headers: { Accept: "text/event-stream", "X-Night-Key": session.key },
          signal: control.signal,
        });
        if (!res.ok) throw new Error("Live connection interrupted");
        const reader = res.body.getReader(),
          decoder = new TextDecoder();
        let buffer = "";
        $("connection").textContent = "Live · Harper connected";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r/g, "");
          let cut;
          while ((cut = buffer.indexOf("\n\n")) >= 0) {
            const block = buffer.slice(0, cut);
            buffer = buffer.slice(cut + 2);
            const data = block
              .split("\n")
              .filter((l) => l.startsWith("data:"))
              .map((l) => l.slice(5).trim())
              .join("\n");
            if (data) {
              const next = JSON.parse(data);
              if (next.people) apply(next);
            }
          }
        }
      } catch (e) {
        if (control.signal.aborted) return;
        $("connection").textContent = "Reconnecting · saved state";
        try {
          apply(await api("state/" + session.id));
        } catch (e) {
          if (e.status === 410 || e.status === 403) {
            session = null;
            sessionStorage.removeItem("night-shift-city");
            error(e.message);
            $("phone-actions").replaceChildren(
              button("Join the shared city", start, true),
            );
            return;
          }
        }
      }
      await new Promise((r) => setTimeout(r, 900));
    }
  }
  function button(text, fn, primary = false) {
    const b = document.createElement("button");
    b.textContent = text;
    b.className = primary ? "primary" : "";
    b.disabled = busy;
    b.onclick = fn;
    return b;
  }
  function detail(label, value) {
    const d = document.createElement("div");
    d.className = "trip-row";
    const l = document.createElement("span");
    l.textContent = label;
    d.append(l, document.createTextNode(value));
    return d;
  }
  function renderPhone() {
    const r = selectedRider(),
      c = state?.cars.find((c) => c.id === r?.car),
      isDriver = r?.state === "offer",
      watching =
        state?.shared && r?.requestedBy && r.requestedBy !== state.viewer?.id;
    const key = JSON.stringify([
      selected,
      r?.state,
      r?.offer,
      r?.car,
      r?.name,
      c?.name,
      draft?.pos,
      picking,
      resolvingDestination,
      busy,
      state?.people.length,
    ]);
    if (key === lastPhoneKey) return;
    lastPhoneKey = key;
    document.querySelector(".phone").classList.toggle("driver-phone", isDriver);
    $("phone-role").textContent = isDriver ? "DRIVER’S PHONE" : "RIDER’S PHONE";
    if (!state) return;
    $("phone-name").textContent = isDriver
      ? c.name
      : r?.name || "YOUR SHIFT IS OPEN";
    $("phone-title").textContent = isDriver
      ? "Incoming ride"
      : !r
        ? "Choose a person"
        : {
            ready: "Where to?",
            waiting: "Finding another driver",
            pickup: "Your car is coming",
            boarding: "Hop in.",
            trip: "Enjoy the ride.",
            done: "You’ve arrived.",
          }[r.state] || "Your ride";
    $("phone-status").textContent = !r
      ? "Tap a person on the Denver map to open their phone."
      : isDriver
        ? `${r.name} is requesting a ride. ${watching ? "You’re watching the driver’s phone." : `You are now playing as ${c.name}.`}`
        : {
            ready: resolvingDestination
              ? "Placing your pin on a connected street…"
              : picking || !draft
                ? "Next: click anywhere on the map to set your destination. Then request your ride here."
                : "Destination placed. Now press Request a ride below.",
            waiting:
              "Your request is waiting for an available driver who has not declined.",
            pickup: `${c?.name} accepted your ride and is heading to you.`,
            boarding:
              "Your driver has arrived. Your emoji now rides on the car’s roof.",
            trip: `You’re riding with ${c?.name}. You can set up another person’s ride.`,
            done: `${money(r.fare)} fare + $2 tip added to fleet earnings.`,
          }[r.state];
    const rows = $("trip-details");
    rows.replaceChildren();
    if (r) {
      rows.append(
        detail(
          isDriver ? "RIDER" : "PICKUP",
          isDriver ? r.name : r.pickupName || "Current map location",
        ),
      );
      const dest = r.destination || draft;
      if (dest) {
        rows.append(detail("DESTINATION", dest.name));
        if (isDriver)
          rows.append(
            detail(
              "PICKUP",
              `${km(r.pickupMetres)} along streets · about ${Math.max(1, Math.ceil(r.pickupSeconds / 60))} min`,
            ),
          );
        rows.append(detail("FARE", money(r.fare || draft?.fare || 0)));
      }
    }
    if (watching)
      $("phone-status").textContent +=
        " Another visitor is handling this ride. You can follow along or help a different rider.";
    const actions = $("phone-actions");
    actions.replaceChildren();
    if (isDriver && !watching) {
      actions.append(
        button(
          "Accept ride",
          () => command("accept", { rider: r.id, offer: r.offer }),
          true,
        ),
        button("Decline ride", () =>
          command("decline", { rider: r.id, offer: r.offer }),
        ),
      );
      $("handoff-note").textContent =
        "Driver handoff: Accept starts pickup and returns to the rider. Decline offers the ride to another driver.";
    } else if (r?.state === "ready") {
      if (draft)
        actions.append(
          button("Change destination", () => {
            picking = true;
            destinationIssue = "";
            render();
            if (innerWidth < 740)
              $("map").scrollIntoView({ behavior: "smooth", block: "center" });
          }),
        );
      const b = button(
        "Request a ride",
        () => command("request", { rider: r.id, destination: draft.pos }),
        true,
      );
      b.id = "request-ride";
      b.disabled = !draft || picking || resolvingDestination || busy;
      b.classList.toggle("request-ready", !b.disabled);
      actions.append(b);
      $("handoff-note").textContent =
        "After you request, the matched driver’s phone opens here with Accept and Decline.";
    } else if (!r)
      actions.append(
        button("Find a rider", () =>
          map?.fitBounds(
            [
              [network.bounds[0], network.bounds[1]],
              [network.bounds[2], network.bounds[3]],
            ],
            { padding: 45, duration: 500 },
          ),
        ),
      );
  }
  function focusVenue(id) {
    const v = network?.venues.find((v) => v.id === id);
    if (!v) return;
    framed = true;
    map?.easeTo({
      center: v.point,
      zoom: v.id === "broncos" ? 15.3 : 15.7,
      duration: 650,
    });
    if (innerWidth < 740)
      $("map").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function renderVenues() {
    if (!network?.venues) return;
    for (const v of network.venues) {
      let obj = venueMarkers.get(v.id);
      if (!obj) {
        const el = document.createElement("div");
        el.className = "venue-anchor";
        const tag = button(v.icon + " " + v.name, () => {
          openVenue = openVenue === v.id ? null : v.id;
          renderVenues();
          if (openVenue) focusVenue(v.id);
        });
        tag.className = "venue-marker";
        tag.setAttribute("aria-label", "Open " + v.name + " rush controls");
        tag.title = v.subtitle;
        const panel = document.createElement("div");
        panel.className = "venue-popover";
        panel.setAttribute("role", "group");
        panel.setAttribute("aria-label", v.name + " rush");
        const close = button("×", () => {
          openVenue = null;
          renderVenues();
        });
        close.className = "venue-close";
        close.setAttribute("aria-label", "Close venue controls");
        const title = document.createElement("strong");
        title.textContent = v.name;
        const status = document.createElement("p");
        status.setAttribute("role", "status");
        status.setAttribute("aria-live", "polite");
        const progress = document.createElement("progress");
        progress.max = 20;
        progress.setAttribute("aria-label", v.name + " arrivals");
        const create = button(
          "Create a rush",
          () => command("rush", { venue: v.id }),
          true,
        );
        create.setAttribute("aria-label", "Create a rush at " + v.name);
        panel.append(close, title, status, progress, create);
        el.append(tag, panel);
        el.addEventListener("click", (e) => e.stopPropagation());
        obj = {
          el,
          tag,
          panel,
          status,
          progress,
          create,
          marker: new maplibregl.Marker({ element: el, anchor: "bottom" })
            .setLngLat(v.point)
            .addTo(map),
        };
        venueMarkers.set(v.id, obj);
      }
      const rush = state?.rushes?.find((r) => r.venue === v.id && r.target),
        running = rush && rush.emitted < rush.target;
      const since = state?.rushCooldowns?.[v.id],
        cooldown =
          since === undefined
            ? 0
            : Math.max(0, Math.ceil(60 - (state.time - since)));
      obj.panel.hidden = openVenue !== v.id;
      obj.el.classList.toggle("venue-open", openVenue === v.id);
      obj.tag.setAttribute("aria-expanded", String(openVenue === v.id));
      obj.tag.disabled = false;
      obj.tag.textContent =
        v.icon +
        " " +
        v.name +
        (running ? ` · ${rush.emitted}/${rush.target}` : "");
      obj.tag.classList.toggle("venue-active", !!running);
      obj.status.textContent = running
        ? `${rush.emitted} of ${rush.target} riders outside · ${Math.max(0, Math.ceil(rush.until - state.time))}s left. Watch the nearby street.`
        : rush && cooldown
          ? `${rush.emitted} riders came out. Click a head to help them home.`
          : "10–20 riders come out onto the adjacent street over 30 seconds.";
      if (venueIssue?.id === v.id) obj.status.textContent = venueIssue.message;
      obj.progress.hidden = !running;
      obj.progress.max = rush?.target || 20;
      obj.progress.value = rush?.emitted || 0;
      obj.create.textContent = running
        ? "Riders coming out…"
        : cooldown
          ? `Next rush in ${cooldown}s`
          : "Create a rush";
      obj.create.disabled = !state || busy || cooldown > 0 || !!running;
    }
  }
  function renderMaps() {
    if (!map || !mini || !network) return;
    const b = network.bounds,
      area = {
        type: "FeatureCollection",
        features: [
          feature({
            type: "Polygon",
            coordinates: [
              [
                [b[0], b[1]],
                [b[2], b[1]],
                [b[2], b[3]],
                [b[0], b[3]],
                [b[0], b[1]],
              ],
            ],
          }),
        ],
      };
    for (const m of [map, mini]) {
      source(m, "area", area);
      source(m, "network", network.network);
    }
    if (!framed && map.getSource("area")) {
      map.fitBounds(
        [
          [b[0], b[1]],
          [b[2], b[3]],
        ],
        { padding: 35, duration: 0 },
      );
      framed = true;
    }
    source(
      map,
      "cells",
      showCells
        ? {
            type: "FeatureCollection",
            features: network.cells.map((c) =>
              feature(
                {
                  type: "Polygon",
                  coordinates: [[...c.boundary, c.boundary[0]]],
                },
                { cell: c.cell },
              ),
            ),
          }
        : empty,
    );
    renderVenues();
    if (!state) return;
    const r = selectedRider(),
      c = state.cars.find((c) => c.id === r?.car),
      dest = r?.destination || draft;
    const isPicking = r?.state === "ready" && picking;
    $("map").classList.toggle(
      "destination-mode",
      isPicking && !resolvingDestination,
    );
    if (!isPicking || resolvingDestination) hideCursorPin();
    $("map-hint").classList.toggle("picking-hint", isPicking);
    $("map-hint").classList.toggle(
      "placed-hint",
      r?.state === "ready" && !!draft && !picking,
    );
    $("destination-next").hidden = !(
      r?.state === "ready" &&
      draft &&
      !picking &&
      !resolvingDestination
    );
    $("map-hint").textContent = !r
      ? "1. Choose a rider to open their phone"
      : r.state === "offer"
        ? `Driver handoff · ${c?.name} has a request`
        : r.state === "ready"
          ? resolvingDestination
            ? "Placing your destination on a connected street…"
            : destinationIssue ||
              (picking || !draft
                ? "2. Now click anywhere on the map to set the destination"
                : `3. Destination placed. Request a ride ${innerWidth < 740 ? "below" : "on the right"}.`)
          : r.state === "trip"
            ? "Passenger onboard · their emoji is on the car’s roof"
            : r.state === "done"
              ? "Trip complete · choose another rider"
              : "Your ride is in progress";
    const routePoints = c?.route?.points || draft?.route?.points;
    for (const m of [map, mini]) source(m, "route", line(routePoints));
    for (const [id, obj] of peopleMarkers)
      if (
        !state.people.some(
          (r) => r.id === id && !["trip", "done"].includes(r.state),
        )
      ) {
        obj.marker.remove();
        peopleMarkers.delete(id);
      }
    for (const p of state.people.filter(
      (r) => !["trip", "done"].includes(r.state),
    )) {
      let obj = peopleMarkers.get(p.id);
      if (!obj) {
        const el = document.createElement("button");
        el.className = "person";
        el.setAttribute("aria-label", `Open ${p.name}’s phone`);
        const person = document.createElement("span");
        person.className = "figure";
        person.textContent = riderHeads[(p.id - 1) % riderHeads.length];
        person.setAttribute("aria-hidden", "true");
        const label = document.createElement("span");
        label.className = "name";
        label.textContent = p.name;
        el.append(person, label);
        el.onclick = (e) => {
          e.stopPropagation();
          choose(p.id);
        };
        obj = {
          el,
          marker: new maplibregl.Marker({
            element: el,
            anchor: "bottom",
            offset: [0, 0],
          })
            .setLngLat(p.pos)
            .addTo(map),
        };
        peopleMarkers.set(p.id, obj);
        if (
          p.arrivedAt !== undefined &&
          state.time - p.arrivedAt < 3 &&
          !matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          person.animate(
            [
              { transform: "translateY(10px) scale(0)", opacity: 0 },
              { transform: "translateY(-4px) scale(.65)", opacity: 1 },
              { transform: "translateY(0) scale(.5)", opacity: 1 },
            ],
            { duration: 700, easing: "ease-out" },
          );
      }
      obj.marker.setLngLat(p.pos);
      obj.el.querySelector(".name").textContent = p.name;
      obj.el.setAttribute("aria-label", `Open ${p.name}’s phone`);
      obj.el.classList.toggle("selected", p.id === selected);
      obj.el.classList.toggle(
        "rush-rider",
        p.state === "ready" && p.rushUntil > state.time,
      );
      obj.el.setAttribute("aria-pressed", String(p.id === selected));
    }
    for (const [id, obj] of peerMarkers)
      if (!state.visitors?.some((v) => v.id === id && v.cursor)) {
        obj.marker.remove();
        peerMarkers.delete(id);
      }
    for (const v of state.visitors || []) {
      if (v.id === state.viewer?.id || !v.cursor) continue;
      let obj = peerMarkers.get(v.id);
      if (!obj) {
        const el = document.createElement("div");
        el.className = "peer-cursor";
        obj = {
          el,
          marker: new maplibregl.Marker({ element: el, anchor: "top-left" })
            .setLngLat(v.cursor)
            .addTo(map),
        };
        peerMarkers.set(v.id, obj);
      }
      obj.el.textContent =
        "↖ " +
        v.label +
        (v.mode === "placing" ? " · choosing a destination" : "");
      obj.marker.setLngLat(v.cursor);
    }
    for (const car of state.cars) {
      let obj = carMarkers.get(car.id);
      if (!obj) {
        const el = document.createElement("button");
        el.className = "vehicle";
        const body = document.createElement("span");
        body.className = "car-body";
        const dot = document.createElement("span");
        dot.className = "passenger-avatar";
        dot.setAttribute("aria-hidden", "true");
        const offer = document.createElement("span");
        offer.className = "offer-label";
        offer.textContent = "Open driver’s phone";
        body.append(dot);
        el.append(body, offer);
        el.onclick = (e) => {
          e.stopPropagation();
          const current = state.cars.find((c) => c.id === car.id);
          if (current.rider) choose(current.rider);
        };
        obj = {
          el,
          body,
          dot,
          offer,
          marker: new maplibregl.Marker({ element: el })
            .setLngLat(car.pos)
            .addTo(map),
        };
        carMarkers.set(car.id, obj);
      }
      obj.marker.setLngLat(car.pos);
      obj.body.style.transform = `rotate(${car.heading}deg) scale(0.5)`;
      obj.dot.textContent = car.rider
        ? riderHeads[(car.rider - 1) % riderHeads.length]
        : "";
      obj.dot.style.transform = `translate(-50%, -50%) rotate(${-car.heading}deg)`;
      obj.el.classList.toggle("busy", car.state !== "free");
      obj.el.classList.toggle(
        "just-joined",
        car.joinedAt !== undefined && state.time - car.joinedAt < 10,
      );
      obj.el.classList.toggle(
        "occupied",
        ["boarding", "trip"].includes(car.state),
      );
      obj.offer.hidden = car.state !== "offer";
      obj.el.setAttribute(
        "aria-label",
        car.state === "offer"
          ? `Open ${car.name}’s driver phone`
          : `${car.name} · ${car.state}`,
      );
    }
    if (dest) {
      if (!destinationMarker) {
        const el = document.createElement("div");
        el.className = "destination";
        const shape = document.createElement("span");
        shape.className = "pin-mark";
        const label = document.createElement("span");
        label.className = "pin-label";
        label.textContent = "Drop-off";
        el.append(shape, label);
        destinationMarker = new maplibregl.Marker({
          element: el,
          anchor: "center",
        })
          .setLngLat(dest.pos)
          .addTo(map);
      }
      destinationMarker.setLngLat(dest.pos);
    } else if (destinationMarker) {
      destinationMarker.remove();
      destinationMarker = null;
    }
    const pts = [
      ...(r
        ? [feature({ type: "Point", coordinates: r.pos }, { color: "#814768" })]
        : []),
      ...(dest
        ? [
            feature(
              { type: "Point", coordinates: dest.pos },
              { color: "#206746" },
            ),
          ]
        : []),
      ...(c
        ? [feature({ type: "Point", coordinates: c.pos }, { color: "#b98925" })]
        : []),
    ];
    source(mini, "points", { type: "FeatureCollection", features: pts });
    const fitKey = JSON.stringify([r?.id, r?.state, dest?.pos]);
    if (fitKey !== lastMiniKey && mini.getSource("area")) {
      lastMiniKey = fitKey;
      const coords = pts.map((p) => p.geometry.coordinates);
      if (coords.length > 1) {
        const box = new maplibregl.LngLatBounds(coords[0], coords[0]);
        coords.forEach((p) => box.extend(p));
        mini.fitBounds(box, { padding: 25, maxZoom: 15, duration: 0 });
      } else if (coords.length) mini.jumpTo({ center: coords[0], zoom: 14 });
    }
  }
  function renderSupport() {
    if (!state) return;
    const support = state.support,
      call = state.driverCall;
    if (!support) return;
    const reward = call?.rewarded && state.time - call.completedAt < 15;
    const panel = $("driver-support"),
      b = $("call-drivers");
    panel.hidden = !(support.highDemand || support.pending || reward);
    b.hidden = !!reward || support.pending || support.full;
    b.disabled = busy || !support.eligible;
    b.textContent = support.cooldown
      ? `Call again in ${support.cooldown}s`
      : "Call more drivers";
    b.classList.toggle("needs-drivers", support.eligible && !busy);
    const message = reward
      ? `Nice work! ${call.joined} drivers joined · +${money(call.bonus)}`
      : support.pending
        ? `Push sent · ${call.joined}/${call.target} drivers joining`
        : support.full
          ? "All drivers are on shift. Help riders get moving."
          : "Riders need more drivers.";
    if ($("driver-support-text").textContent !== message)
      $("driver-support-text").textContent = message;
    panel.classList.toggle("support-reward", !!reward);
  }
  $("call-drivers").onclick = () => command("recruit");
  function render() {
    if (!state) return;
    $("earnings").textContent = money(state.earnings);
    $("score-detail").textContent =
      `${state.completed} completed trips · ${state.dispatchBonus ? money(state.dispatchBonus) + " dispatch bonuses" : "fictional fares"}`;
    $("counts").textContent =
      `${state.people.filter((r) => !["trip", "done"].includes(r.state)).length} riders · ${state.cars.filter((c) => c.state === "free").length} free cars`;
    for (const id of ["pause", "speed", "share"]) $(id).disabled = busy;
    $("pause").textContent = state.paused ? "Resume" : "Pause";
    $("speed").textContent = state.speed + "× speed";
    $("metrics").textContent =
      `${state.metrics.pings.toLocaleString()} persisted simulated location reports · last match ${state.metrics.matchMs.toFixed(1)} ms · ${state.metrics.candidates} H3 candidates routed · revision ${state.revision}. Single-node demonstration · 35 regular riders, up to 115 during venue rushes, and up to 30 cars with off-shift support.`;
    $("recent").textContent = state.log[0]?.message || "";
    renderSupport();
    renderRides();
    renderPhone();
    renderMaps();
  }
  const rideButtons = new Map();
  function renderRides() {
    const active = state.people.filter((r) =>
      ["offer", "waiting", "pickup", "boarding", "trip"].includes(r.state),
    );
    $("ride-empty").hidden = !!active.length;
    for (const [id, b] of rideButtons)
      if (!active.some((r) => r.id === id)) {
        b.remove();
        rideButtons.delete(id);
      }
    for (const r of active) {
      let b = rideButtons.get(r.id);
      if (!b) {
        b = button("", () => {
          choose(r.id);
          const current = state.people.find((p) => p.id === r.id),
            car = state.cars.find((c) => c.id === current?.car);
          map?.easeTo({
            center: car?.pos || current.pos,
            zoom: 15,
            duration: 500,
          });
        });
        rideButtons.set(r.id, b);
        $("active-rides").append(b);
      }
      const label = {
        offer: "Offer",
        waiting: "Matching",
        pickup: "Pickup",
        boarding: "Boarding",
        trip: "On route",
      }[r.state];
      b.textContent =
        riderHeads[(r.id - 1) % riderHeads.length] +
        " " +
        r.name +
        " · " +
        label;
      b.setAttribute("aria-pressed", String(r.id === selected));
      b.disabled = false;
    }
    $("presence-count").textContent = state.shared
      ? `${state.visitors?.length || 1} in the city · you are ${state.viewer?.label || "joining"}`
      : "Private shift";
    $("pause").hidden = $("speed").hidden = !!state.shared;
  }
  async function start() {
    busy = true;
    error("");
    $("start")?.setAttribute("disabled", "");
    try {
      const result = await api("city/join", {});
      session = { id: result.id, key: result.key || session?.key };
      sessionStorage.setItem("night-shift-city", JSON.stringify(session));
      state = null;
      apply(result.state);
      void stream();
    } catch (e) {
      error(e.message);
    } finally {
      busy = false;
      $("start")?.removeAttribute("disabled");
      render();
    }
  }
  $("start").onclick = start;
  $("pause").onclick = () => command("pause", { value: !state.paused });
  $("speed").onclick = () =>
    command("speed", { value: state.speed === 1 ? 3 : 1 });
  $("whole-city").onclick = () => {
    if (network)
      map?.fitBounds(
        [
          [network.bounds[0], network.bounds[1]],
          [network.bounds[2], network.bounds[3]],
        ],
        { padding: 45, duration: 500 },
      );
  };
  $("cells").onclick = () => {
    showCells = !showCells;
    $("cells").setAttribute("aria-pressed", String(showCells));
    renderMaps();
  };
  $("share").onclick = async () => {
    try {
      await navigator.clipboard.writeText(
        location.origin +
          "/day/13/" +
          (state.shared ? "" : "#" + new URLSearchParams(session)),
      );
      $("share").textContent = "Copied · same shift";
      setTimeout(() => ($("share").textContent = "Copy shift link"), 2500);
    } catch {
      error(
        "Clipboard unavailable. Open this page in the same browser to resume.",
      );
    }
  };
  (async () => {
    try {
      network = await api("network");
      renderMaps();
      const fragment = new URLSearchParams(location.hash.slice(1));
      if (
        /^[a-f0-9]{24}$/.test(fragment.get("id") || "") &&
        /^[a-f0-9]{48}$/.test(fragment.get("key") || "")
      ) {
        session = { id: fragment.get("id"), key: fragment.get("key") };
        history.replaceState(null, "", location.pathname);
        sessionStorage.setItem("night-shift-city", JSON.stringify(session));
      } else {
        try {
          session = JSON.parse(sessionStorage.getItem("night-shift-city"));
        } catch {}
      }
      if (fragment.get("key") && session) {
        apply(await api("state/" + session.id));
        void stream();
      } else await start();
    } catch (e) {
      if ([403, 410].includes(e.status)) {
        session = null;
        sessionStorage.removeItem("night-shift-city");
        $("connection").textContent = "Ready for a new shift";
      } else {
        $("connection").textContent = "Connection unavailable";
        error(e.message);
      }
    }
  })();
})();
