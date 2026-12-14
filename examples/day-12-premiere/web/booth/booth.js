import { boothAvailability, countdownText } from "./availability.js";
import { PROMPTS, findPrompt } from "./prompts.js";
import { getDraft, saveDraft, clearDraft } from "./draft.js";
const $ = (id) => document.getElementById(id);
const api = "/day/12/api/booth/";
let state,
  stream,
  recorder,
  chunks = [],
  blob,
  previewURL,
  timer,
  recordingAt,
  countdownTimer,
  recording = false;
const message = (text) => ($("message").textContent = text);
const show = (id, visible) => ($(id).hidden = !visible);
const expiry = (ms) =>
  new Date(ms).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
let selectedPrompt =
  findPrompt(new URLSearchParams(location.search).get("prompt")) || PROMPTS[0];
let recordedPrompt = selectedPrompt;
for (const prompt of PROMPTS) {
  const option = document.createElement("option");
  option.value = prompt.id;
  option.textContent = prompt.category + " · " + prompt.text;
  $("prompt-choice").append(option);
}
function renderPrompt() {
  $("prompt-choice").value = selectedPrompt.id;
  $("prompt-category").textContent = selectedPrompt.category.toUpperCase();
  $("prompt-text").textContent = selectedPrompt.text;
}
function lockPrompt(locked) {
  $("prompt-choice").disabled = locked;
  $("shuffle").disabled = locked;
}
$("prompt-choice").onchange = () => {
  selectedPrompt = findPrompt($("prompt-choice").value);
  renderPrompt();
};
$("shuffle").onclick = () => {
  const others = PROMPTS.filter((p) => p.id !== selectedPrompt.id);
  selectedPrompt = others[Math.floor(Math.random() * others.length)];
  renderPrompt();
};
renderPrompt();
$("my-clips-nav").onclick = async () => {
  if (location.hash) {
    history.replaceState(null, "", location.pathname + location.search);
    await showRoute();
  }
  $("library").scrollIntoView({ behavior: "smooth", block: "start" });
};
async function playVideo(video, feedback) {
  document.querySelectorAll("video").forEach((other) => {
    if (other !== video) other.pause();
  });
  try {
    await video.play();
    feedback.textContent = "";
  } catch {
    feedback.textContent =
      "Tap the video’s play control to start. If it still won’t play, download the clip below.";
  }
}
function previewTake(take, prompt, restored = false) {
  blob = take;
  recordedPrompt = prompt;
  selectedPrompt = prompt;
  renderPrompt();
  lockPrompt(true);
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = URL.createObjectURL(blob);
  const video = $("camera");
  video.srcObject = null;
  video.src = previewURL;
  video.muted = false;
  video.controls = true;
  video.load();
  document.querySelector(".booth").classList.add("open", "preview");
  show("welcome", false);
  show("open", false);
  show("record", false);
  show("close", false);
  show("audio-option", false);
  show("upload-option", false);
  show("preview-play", true);
  show("retake", true);
  show("publish", blob.size <= 4000000 && blob.size > 0);
  $("onair").textContent = "UNSAVED TAKE";
  message(
    restored
      ? "Your unsaved take is back. Play it, then choose “Save clip” to add it to My clips."
      : "Take recorded. Play it back, then choose “Save clip.” It isn’t shared yet.",
  );
}
$("preview-play").onclick = () => playVideo($("camera"), $("message"));
async function request(path, body) {
  const response = await fetch(
    api + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const data = await response.json();
  if (!response.ok)
    throw Error(data.title || "The booth could not finish that request.");
  return data;
}
function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
function mayRecord() {
  return (
    state &&
    state.slotsRemaining > 0 &&
    (state.seat ? true : state.seats < state.capacity)
  );
}
function render() {
  $("seats-left").textContent = state.capacity - state.seats;
  $("seat-map").replaceChildren(
    ...Array.from({ length: 20 }, (_, i) => {
      const dot = document.createElement("span");
      dot.className = "seat-dot" + (i < state.seats ? " taken" : "");
      return dot;
    }),
  );
  $("seat-status").textContent = state.seat
    ? `Your seat is yours until ${expiry(state.seat.expiresAt)}. ${state.seat.remaining} of 3 clips left. Delete a saved clip whenever you want to make room for another.`
    : state.seats === 20
      ? `The room is full. Next seat opens ${expiry(state.nextSeatAt)}.`
      : "Your first published clip claims a seat for 24 hours. Previewing is free.";
  const waiting = boothAvailability(state) === "waiting";
  const full = boothAvailability(state) === "clips-full";
  $("room-full").hidden = !waiting;
  $("next-seat-clock").textContent = state.nextSeatAt
    ? new Date(state.nextSeatAt).toLocaleString([], {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        timeZoneName: "short",
      })
    : "Checking the next opening…";
  $("next-seat-countdown").dataset.expires = state.nextSeatAt || "";
  $("next-seat-countdown").textContent = state.nextSeatAt
    ? countdownText(state.nextSeatAt).replace("left", "until a seat opens")
    : "";
  $("check-seats").disabled = false;
  $("quota-notice").hidden = !full;
  document.querySelector(".booth").hidden = full || waiting;
  $("quota-seat-time").textContent = state.seat
    ? `Your recording seat stays open until ${expiry(state.seat.expiresAt)}.`
    : "Your recording window has ended. Delete a clip and claim an available seat to record again.";
  $("open").disabled = !mayRecord();
  $("clip-count").textContent = state.clips.length;
  if (!state.clips.length) {
    $("clips").innerHTML =
      '<p class="empty">No saved clips yet. After recording, choose “Save clip.” Your unsaved take stays on this device for 24 hours.</p>';
    return;
  }
  $("clips").replaceChildren(
    ...state.clips.map((clip, i) => {
      const card = document.createElement("div");
      card.className = "clip";
      card.dataset.expires = clip.expiresAt;
      const category = document.createElement("p");
      category.className = "clip-category";
      category.textContent = clip.prompt?.category || "YOUR TAKE";
      const title = document.createElement("strong");
      title.textContent = clip.prompt?.text || `Your ten-second take ${i + 1}`;
      const video = document.createElement("video");
      video.controls = true;
      video.playsInline = true;
      video.preload = "none";
      video.poster = api + "thumbnail/" + clip.id;
      video.src = api + "media/" + clip.id;
      video.setAttribute("aria-label", `Saved clip ${i + 1}`);
      const feedback = document.createElement("p");
      feedback.className = "play-status";
      feedback.setAttribute("role", "status");
      const play = document.createElement("button");
      play.className = "clip-play";
      play.textContent = "▶ Play clip";
      play.onclick = () => {
        if (!video.getAttribute("src")) video.src = api + "media/" + clip.id;
        playVideo(video, feedback);
      };
      video.addEventListener("error", () => {
        feedback.textContent =
          "This clip could not load. It may have expired or reached today’s playback allowance.";
      });
      const info = document.createElement("p");
      info.textContent = `Available until ${expiry(clip.expiresAt)}`;
      const countdown = document.createElement("time");
      countdown.className = "clip-countdown";
      countdown.dataset.expires = clip.expiresAt;
      countdown.dateTime = new Date(clip.expiresAt).toISOString();
      countdown.textContent = countdownText(clip.expiresAt);
      const actions = document.createElement("div");
      actions.className = "actions";
      const url = new URL("/day/12/", location.origin);
      url.hash = clip.id;
      const watch = document.createElement("a");
      watch.href = url;
      watch.textContent = "Open clip ↗";
      const download = document.createElement("a");
      download.href = api + "media/" + clip.id;
      download.download = `ten-seconds-${clip.prompt?.id || "take"}.mp4`;
      download.textContent = "Download video";
      const copy = document.createElement("button");
      copy.textContent = "Copy share link";
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(url.href);
          feedback.textContent =
            "Preview link copied. It works on this computer; download the video to share elsewhere.";
        } catch {
          const field = document.createElement("input");
          field.className = "copy-address";
          field.value = url.href;
          field.readOnly = true;
          field.setAttribute("aria-label", "Clip share link");
          card.append(field);
          field.focus();
          field.select();
          feedback.textContent =
            "Copy this address to share your clip.";
        }
      };
      const remove = document.createElement("button");
      remove.textContent = "Delete";
      remove.onclick = async () => {
        if (
          !confirm(
            "Delete this video and its thumbnail? Its link will stop working, and you’ll have room for a replacement clip.",
          )
        )
          return;
        try {
          remove.disabled = true;
          remove.textContent = "Deleting…";
          await request("delete", { id: clip.id });
          await refresh();
          message("Clip deleted. You have room for another take.");
          $("library-status").textContent =
            "Clip deleted. Its link is closed and a spot is open for your next take.";
        } catch (e) {
          message(e.message);
          $("library-status").textContent = e.message;
          remove.disabled = false;
          remove.textContent = "Delete";
        }
      };
      actions.append(watch, copy, download, remove);
      card.append(
        category,
        title,
        video,
        play,
        feedback,
        countdown,
        info,
        actions,
      );
      return card;
    }),
  );
}
async function refresh() {
  state = await request("state");
  render();
}
function releasePreview() {
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = null;
  blob = null;
}
async function openCamera() {
  if (!mayRecord()) {
    render();
    return;
  }
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      throw Error("Use a recent browser with camera recording support.");
    $("open").disabled = true;
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 360, max: 1280 },
        height: { ideal: 360, max: 720 },
        frameRate: { ideal: 24, max: 24 },
      },
      audio: $("sound").checked,
    });
    await clearDraft().catch(() => {});
    releasePreview();
    lockPrompt(false);
    show("preview-play", false);
    document.querySelector(".booth").classList.remove("preview");
    $("camera").srcObject = stream;
    $("camera").controls = false;
    $("camera").muted = true;
    await $("camera").play();
    document.querySelector(".booth").classList.add("open");
    show("welcome", false);
    show("open", false);
    show("audio-option", false);
    show("upload-option", false);
    show("record", true);
    show("close", true);
    show("retake", false);
    show("publish", false);
    $("onair").textContent = "PREVIEW ONLY";
    message("Find your frame. We’ll count you in from three.");
  } catch (e) {
    stopCamera();
    $("open").disabled = false;
    message(
      e.name === "NotAllowedError"
        ? "Camera or microphone permission was declined. You can turn off audio and try again."
        : e.message,
    );
  }
}
$("clip-file").onchange = async () => {
  const file = $("clip-file").files[0];
  if (!file) return;
  if (!["video/webm", "video/mp4"].includes(file.type) || file.size > 4000000) {
    message("Choose an MP4 or WebM video under 4 MB and ten seconds.");
    $("clip-file").value = "";
    return;
  }
  stopCamera();
  previewTake(file, selectedPrompt);
  await saveDraft(file, selectedPrompt.id).catch(() => {});
  $("clip-file").value = "";
};
$("open").onclick = openCamera;
$("retake").onclick = openCamera;
function finish() {
  clearInterval(timer);
  clearInterval(countdownTimer);
  show("clock", false);
  show("countdown", false);
  show("stop", false);
  if (recorder?.state === "recording") recorder.stop();
  else if (recording) closeCurtain();
  recording = false;
}
$("record").onclick = () => {
  if (!stream || recording) return;
  recording = true;
  recordedPrompt = selectedPrompt;
  lockPrompt(true);
  show("record", false);
  show("close", false);
  show("countdown", true);
  let count = 3;
  $("countdown").textContent = count;
  $("onair").textContent = "READY?";
  countdownTimer = setInterval(() => {
    count--;
    if (count > 0) {
      $("countdown").textContent = count;
      return;
    }
    clearInterval(countdownTimer);
    show("countdown", false);
    startRecording();
  }, 1000);
};
function startRecording() {
  try {
    const type = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find(
      (t) => MediaRecorder.isTypeSupported(t),
    );
    if (!type)
      throw Error("This browser cannot record a supported video format.");
    chunks = [];
    recorder = new MediaRecorder(stream, {
      mimeType: type,
      videoBitsPerSecond: 550000,
      audioBitsPerSecond: 48000,
    });
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
      if (chunks.reduce((n, c) => n + c.size, 0) > 4000000) finish();
    };
    recorder.onerror = () => {
      finish();
      stopCamera();
      message("Recording was interrupted. Open the camera and try again.");
      show("open", true);
    };
    recorder.onstop = async () => {
      stopCamera();
      const take = new Blob(chunks, { type: recorder.mimeType.split(";")[0] });
      chunks = [];
      if (!take.size || take.size > 4000000) {
        message("This take could not be saved. Try a shorter recording.");
        closeCurtain();
        return;
      }
      previewTake(take, recordedPrompt);
      try {
        await saveDraft(take, recordedPrompt.id);
      } catch {
        message(
          "Play this take and save it before leaving. This browser could not keep a local draft.",
        );
      }
    };
    recorder.start(200);
    recordingAt = performance.now();
    show("clock", true);
    show("stop", true);
    $("onair").textContent = "● RECORDING";
    message("Ten seconds. All yours.");
    timer = setInterval(() => {
      const left = Math.max(0, 10 - (performance.now() - recordingAt) / 1000);
      $("clock").textContent = left.toFixed(1);
      if (left <= 0) finish();
    }, 50);
  } catch (e) {
    finish();
    stopCamera();
    message(e.message);
    show("open", true);
  }
}
$("stop").onclick = finish;
function closeCurtain() {
  stopCamera();
  lockPrompt(false);
  $("camera").srcObject = null;
  document.querySelector(".booth").classList.remove("open");
  show("welcome", true);
  show("record", false);
  show("close", false);
  show("open", true);
  show("audio-option", true);
  show("upload-option", true);
  $("open").disabled = !mayRecord();
  $("onair").textContent = "CURTAIN CLOSED";
  message("Camera off. Come back whenever you’re ready.");
}
$("close").onclick = closeCurtain;
$("shared-video").addEventListener("error", () => {
  $("watch-expiry").textContent =
    "Playback is unavailable right now. The clip may have expired, been deleted, or reached the booth’s daily playback allowance.";
});
$("publish").onclick = async () => {
  if (!blob) return;
  $("publish").disabled = true;
  $("retake").disabled = true;
  $("camera").pause();
  message(
    "Developing your little film… Uploading, resizing, and storing it in Harper.",
  );
  $("onair").textContent = "DEVELOPING";
  try {
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    const saved = await request("publish", {
      type: blob.type,
      data,
      promptId: recordedPrompt.id,
    });
    await clearDraft().catch(() => {});
    releasePreview();
    $("camera").removeAttribute("src");
    $("camera").load();
    document.querySelector(".booth").classList.remove("open", "preview");
    lockPrompt(false);
    show("preview-play", false);
    show("welcome", true);
    show("retake", false);
    show("publish", false);
    show("open", true);
    show("audio-option", true);
    show("upload-option", true);
    await refresh();
    $("onair").textContent = "CLIP SAVED";
    $("library-status").textContent =
      "Saved! Press Play clip below to watch, or download it to share with someone.";
    $("library").scrollIntoView({ behavior: "smooth", block: "start" });
    message("Your clip is saved in My clips for 48 hours.");
  } catch (e) {
    message(e.message);
    $("onair").textContent = "TRY AGAIN";
  } finally {
    $("publish").disabled = false;
    $("retake").disabled = false;
  }
};
async function showRoute() {
  const id = location.hash.slice(1);
  if (!id || id === "code-walkthrough") {
    show("studio", true);
    show("watch", false);
    show("library", true);
    $("shared-video").pause();
    await refresh();
    if (!blob && !stream) {
      const draft = await getDraft().catch(() => null);
      if (draft)
        previewTake(draft.blob, findPrompt(draft.promptId) || PROMPTS[0], true);
    }
    if (new URLSearchParams(location.search).get("view") === "clips")
      $("library").scrollIntoView({ block: "start" });
    return;
  }
  document.querySelectorAll("video").forEach((video) => video.pause());
  stopCamera();
  show("studio", false);
  show("watch", true);
  show("library", false);
  $("watch").scrollIntoView({ block: "start" });
  try {
    if (!/^[a-f0-9]{48}$/.test(id)) throw Error("This isn’t a booth link.");
    const clip = await request("info/" + id);
    $("watch-category").textContent =
      clip.prompt?.category || "A TEN-SECOND TAKE";
    $("watch-prompt").textContent =
      clip.prompt?.text || "Here for a little while.";
    $("answer-prompt").href =
      "/day/12/" +
      (clip.prompt ? "?prompt=" + encodeURIComponent(clip.prompt.id) : "");
    $("shared-video").src = api + "media/" + id;
    $("shared-video").poster = api + "thumbnail/" + id;
    $("watch-countdown").dataset.expires = clip.expiresAt;
    $("watch-countdown").dateTime = new Date(clip.expiresAt).toISOString();
    $("watch-countdown").hidden = false;
    $("watch-countdown").textContent = countdownText(clip.expiresAt);
    $("shared-video").load();
    show("shared-video", true);
    show("shared-play", true);
    $("watch-expiry").textContent =
      "The curtain closes " + expiry(clip.expiresAt) + ".";
  } catch (e) {
    $("shared-video").removeAttribute("src");
    show("shared-video", false);
    show("shared-play", false);
    $("watch-expiry").textContent = e.message;
  }
}
$("shared-play").onclick = () =>
  playVideo($("shared-video"), $("watch-expiry"));
window.addEventListener("hashchange", () =>
  showRoute().catch((e) => message(e.message)),
);
for (const link of document.querySelectorAll(".day-tabs a"))
  link.addEventListener("click", (event) => {
    if (recording) {
      event.preventDefault();
      finish();
      message(
        "Take stopped. Play or save it, then switch tabs when you’re ready.",
      );
    }
  });
window.addEventListener("pagehide", () => {
  finish();
  stopCamera();
  releasePreview();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && recording) finish();
});
showRoute().catch((e) => {
  message(e.message);
  $("open").disabled = true;
});

$("manage-clips").onclick = () =>
  $("library").scrollIntoView({ behavior: "smooth", block: "start" });
$("check-seats").onclick = async () => {
  $("check-seats").disabled = true;
  try {
    await refresh();
  } catch {
    $("next-seat-clock").textContent =
      "Could not check availability. Please try again.";
    $("check-seats").disabled = false;
  }
};
let refreshingExpiry = false;
let lastSeatCheck = 0;
setInterval(() => {
  const now = Date.now();
  document.querySelectorAll("time[data-expires]").forEach((el) => {
    el.textContent = countdownText(el.dataset.expires, now);
    if (el.id === "next-seat-countdown")
      el.textContent =
        Number(el.dataset.expires) <= now
          ? "Checking for an open seat…"
          : countdownText(el.dataset.expires, now).replace(
              "left",
              "until a seat opens",
            );
    el.classList.toggle("ending", Number(el.dataset.expires) - now < 3600000);
  });
  document.querySelectorAll(".clip[data-expires]").forEach((card) => {
    if (Number(card.dataset.expires) <= now) {
      const video = card.querySelector("video");
      video.pause();
      video.removeAttribute("src");
      video.removeAttribute("poster");
      video.load();
      card.remove();
    }
  });
  if (
    !$("room-full").hidden &&
    now - lastSeatCheck >= (state.nextSeatAt <= now ? 1000 : 15000)
  ) {
    lastSeatCheck = now;
    refresh().catch(() => {});
  }
  const watch = $("watch-countdown");
  if (!watch.hidden && Number(watch.dataset.expires) <= now) {
    const video = $("shared-video");
    video.pause();
    video.removeAttribute("src");
    video.removeAttribute("poster");
    video.load();
    show("shared-video", false);
    show("shared-play", false);
    $("watch-expiry").textContent =
      "This clip has expired. Its curtain has closed.";
    watch.hidden = true;
  }
  if (state?.clips.some((c) => c.expiresAt <= now) && !refreshingExpiry) {
    refreshingExpiry = true;
    refresh()
      .catch(() => {})
      .finally(() => (refreshingExpiry = false));
  }
}, 1000);
window.addEventListener("focus", () => {
  if (!recording) refresh().catch(() => {});
});
