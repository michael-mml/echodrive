import { buildRadioQueue } from "./radio.js";
import { getGoogleClientId } from "./oauth.js";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const FOLDER_NAME = "EchoDrive Music";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const $ = (selector) => document.querySelector(selector);

const state = {
  accessToken: "",
  tokenClient: null,
  folderId: localStorage.getItem("echodrive.folderId") || "",
  tracks: [],
  feedback: JSON.parse(localStorage.getItem("echodrive.feedback") || "{}"),
  history: JSON.parse(localStorage.getItem("echodrive.history") || "[]"),
  queue: [],
  queueIndex: -1,
  currentTrack: null,
  objectUrl: "",
  page: "library"
};

const audio = $("#audio-player");
let noticeTimer = 0;

function showNotice(message, isError = false) {
  const notice = $("#notice");
  notice.textContent = message;
  notice.classList.toggle("is-error", isError);
  notice.hidden = false;
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => { notice.hidden = true; }, 6500);
}

function setConnected(connected) {
  $("#connection-state").classList.toggle("connected", connected);
  $("#connection-state").innerHTML = connected
    ? "<i></i> Drive connected"
    : "<i></i> Drive not connected";
  $("#connect-button").textContent = connected ? "Refresh library" : "Connect Drive ↗";
  $("#upload-button").disabled = !connected;
  $("#seed-select").disabled = !connected || state.tracks.length === 0;
}

function escapeQuery(value) {
  return value.replaceAll("\\", "\\\\").replaceAll("'", "\\'");
}

async function driveRequest(path, options = {}) {
  if (!state.accessToken) throw new Error("Connect to Google Drive to continue.");
  const response = await fetch(`${DRIVE_API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${state.accessToken}`,
      ...options.headers
    }
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    if (response.status === 401) {
      state.accessToken = "";
      setConnected(false);
      throw new Error("Your Google Drive session expired. Connect again to continue.");
    }
    throw new Error(detail.error?.message || `Google Drive request failed (${response.status}).`);
  }
  return response;
}

async function ensureMusicFolder() {
  if (state.folderId) {
    await driveRequest(`/files/${encodeURIComponent(state.folderId)}?fields=id,name,mimeType`);
    return state.folderId;
  }

  const query = `name='${escapeQuery(FOLDER_NAME)}' and mimeType='${FOLDER_MIME}' and trashed=false`;
  const search = await driveRequest(`/files?q=${encodeURIComponent(query)}&fields=files(id,name)&pageSize=100`);
  const result = await search.json();
  if (result.files?.length) {
    state.folderId = result.files[0].id;
  } else {
    const created = await driveRequest("/files?fields=id,name", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME })
    });
    state.folderId = (await created.json()).id;
  }
  localStorage.setItem("echodrive.folderId", state.folderId);
  return state.folderId;
}

function makeTrack(file) {
  const name = file.name.replace(/\.[^.]+$/, "");
  const split = name.split(/\s+[-–—]\s+/, 2);
  return {
    id: file.id,
    title: file.appProperties?.title || (split.length > 1 ? split[1] : name),
    artist: file.appProperties?.artist || (split.length > 1 ? split[0] : "Unknown artist"),
    genre: file.appProperties?.genre || "",
    mimeType: file.mimeType,
    size: Number(file.size || 0)
  };
}

async function loadTracks() {
  const folderId = await ensureMusicFolder();
  const query = `'${escapeQuery(folderId)}' in parents and trashed=false`;
  const files = [];
  let pageToken = "";
  do {
    const params = new URLSearchParams({
      q: query,
      fields: "nextPageToken,files(id,name,mimeType,size,appProperties)",
      pageSize: "100"
    });
    if (pageToken) params.set("pageToken", pageToken);
    const response = await driveRequest(`/files?${params}`);
    const page = await response.json();
    files.push(...(page.files || []));
    pageToken = page.nextPageToken || "";
  } while (pageToken);

  state.tracks = files
    .filter((file) => file.mimeType?.startsWith("audio/"))
    .map(makeTrack)
    .sort((a, b) => a.title.localeCompare(b.title));
  renderTracks();
  setConnected(true);
}

function connectDrive() {
  let clientId;
  try {
    clientId = getGoogleClientId(window.APP_CONFIG?.googleClientId);
  } catch (error) {
    showNotice(error.message, true);
    return;
  }
  if (!window.google?.accounts?.oauth2) {
    showNotice("Google sign-in is still loading. Try again in a moment.", true);
    return;
  }
  if (!state.tokenClient) {
    state.tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: async (tokenResponse) => {
        if (tokenResponse.error) {
          showNotice(`Google sign-in failed: ${tokenResponse.error}`, true);
          return;
        }
        state.accessToken = tokenResponse.access_token;
        try {
          await loadTracks();
          showNotice(`Drive connected. ${state.tracks.length} track${state.tracks.length === 1 ? "" : "s"} in your music folder.`);
        } catch (error) {
          showNotice(error.message, true);
        }
      },
      error_callback: (error) => showNotice(`Google sign-in failed: ${error.message || error.type}`, true)
    });
  }
  state.tokenClient.requestAccessToken({ prompt: state.accessToken ? "" : "consent" });
}

function createTrackRow(track, index, options = {}) {
  const row = document.createElement("article");
  row.className = "track-row";
  const number = document.createElement("span");
  number.className = "track-number";
  number.textContent = String(index + 1).padStart(2, "0");
  const art = document.createElement("div");
  art.className = `track-art tone-${index % 5}`;
  art.textContent = "♫";
  const copy = document.createElement("div");
  copy.className = "track-copy";
  const title = document.createElement("strong");
  title.textContent = track.title;
  const artist = document.createElement("span");
  artist.textContent = track.artist + (track.genre ? ` · ${track.genre}` : "");
  copy.append(title, artist);
  const size = document.createElement("span");
  size.className = "track-size";
  size.textContent = formatSize(track.size);
  const play = document.createElement("button");
  play.className = "row-play";
  play.type = "button";
  play.textContent = "▶";
  play.setAttribute("aria-label", `Play ${track.title}`);
  play.addEventListener("click", () => {
    const list = options.queue || state.tracks;
    playTrack(track, list);
  });
  const radio = document.createElement("button");
  radio.className = "row-radio";
  radio.type = "button";
  radio.textContent = "Start radio";
  radio.addEventListener("click", () => startRadio(track.id));
  row.append(number, art, copy, size, play, radio);
  return row;
}

function renderTracks() {
  const search = $("#search-input").value.trim().toLocaleLowerCase();
  const filtered = state.tracks.filter((track) =>
    `${track.title} ${track.artist} ${track.genre}`.toLocaleLowerCase().includes(search));
  const list = $("#track-list");
  list.replaceChildren();
  $("#track-count").textContent = `${state.tracks.length} track${state.tracks.length === 1 ? "" : "s"}`;
  if (!state.tracks.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state compact-empty";
    empty.innerHTML = '<div class="empty-disc" aria-hidden="true">♫</div><h3>Your music folder is ready.</h3><p>Add music from your device to start building your collection.</p>';
    list.append(empty);
  } else if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.textContent = "No tracks match that search.";
    list.append(empty);
  } else {
    filtered.forEach((track, index) => list.append(createTrackRow(track, index)));
  }
  renderSeedOptions();
  renderFeedback();
}

function renderSeedOptions() {
  const select = $("#seed-select");
  const previousValue = select.value;
  select.replaceChildren();
  if (!state.tracks.length) {
    select.add(new Option("Add music to choose a song", ""));
    select.disabled = true;
  } else {
    select.add(new Option("Choose a track…", ""));
    for (const track of state.tracks) {
      select.add(new Option(`${track.title} — ${track.artist}`, track.id));
    }
    select.value = state.tracks.some((track) => track.id === previousValue) ? previousValue : "";
    select.disabled = false;
  }
  $("#start-radio").disabled = !select.value;
}

function renderFeedback() {
  const currentId = state.currentTrack?.id;
  const feedback = currentId ? state.feedback[currentId] : "";
  $("#like-button").classList.toggle("selected", feedback === "like");
  $("#dislike-button").classList.toggle("selected", feedback === "dislike");
}

function formatSize(bytes) {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

async function playTrack(track, queue = state.tracks) {
  if (!state.accessToken) {
    showNotice("Connect Drive before playing music.", true);
    return;
  }
  $("#play-button").disabled = true;
  $("#player-source").textContent = "Loading from Drive…";
  try {
    const response = await driveRequest(`/files/${encodeURIComponent(track.id)}?alt=media`);
    const blob = await response.blob();
    if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
    state.objectUrl = URL.createObjectURL(blob);
    audio.src = state.objectUrl;
    state.currentTrack = track;
    state.queue = queue;
    state.queueIndex = Math.max(0, queue.findIndex((item) => item.id === track.id));
    $("#now-title").textContent = track.title;
    $("#now-artist").textContent = track.artist;
    $("#mini-art").className = `mini-art tone-${state.tracks.indexOf(track) % 5}`;
    $("#mini-art").textContent = "♫";
    $("#player-source").textContent = "From your Google Drive";
    $("#play-button").disabled = false;
    $("#next-button").disabled = queue.length < 2;
    $("#previous-button").disabled = queue.length < 2;
    $("#like-button").disabled = false;
    $("#dislike-button").disabled = false;
    renderFeedback();
    state.history = [track.id, ...state.history.filter((id) => id !== track.id)].slice(0, 30);
    localStorage.setItem("echodrive.history", JSON.stringify(state.history));
    await audio.play();
  } catch (error) {
    $("#player-source").textContent = "Ready when you are";
    showNotice(error.message || "Could not play this track.", true);
  }
}

function startRadio(seedId) {
  const queue = buildRadioQueue(seedId, state.tracks, state.feedback, state.history);
  const seed = state.tracks.find((track) => track.id === seedId);
  if (!seed) return;
  state.queue = [seed, ...queue];
  state.queueIndex = 0;
  $("#station-title").textContent = `${seed.title} Radio`;
  $("#station-count").textContent = `${queue.length + 1} tracks`;
  const list = $("#station-list");
  list.replaceChildren(...state.queue.map((track, index) => createTrackRow(track, index, { queue: state.queue })));
  $("#station-section").hidden = false;
  showView("radio");
  playTrack(seed, state.queue);
}

function playQueueOffset(offset) {
  const nextIndex = state.queueIndex + offset;
  if (nextIndex < 0 || nextIndex >= state.queue.length) return;
  state.queueIndex = nextIndex;
  playTrack(state.queue[nextIndex], state.queue);
}

function setFeedback(value) {
  if (!state.currentTrack) return;
  const id = state.currentTrack.id;
  if (state.feedback[id] === value) delete state.feedback[id];
  else state.feedback[id] = value;
  localStorage.setItem("echodrive.feedback", JSON.stringify(state.feedback));
  if (value === "dislike" && state.queue.length > 1) playQueueOffset(1);
  renderFeedback();
}

async function uploadFiles(files) {
  if (!files.length) return;
  if (!state.accessToken) {
    showNotice("Connect Drive before adding music.", true);
    return;
  }
  $("#upload-button").disabled = true;
  try {
    const folderId = await ensureMusicFolder();
    const artistOverride = $("#upload-artist").value.trim();
    const genre = $("#upload-genre").value.trim();
    for (const file of files) {
      if (!file.type.startsWith("audio/")) {
        showNotice(`Skipped ${file.name}: it is not recognized as an audio file.`, true);
        continue;
      }
      const baseName = file.name.replace(/\.[^.]+$/, "");
      const split = baseName.split(/\s+[-–—]\s+/, 2);
      const artist = split.length > 1 ? split[0].trim() : "";
      const title = split.length > 1 ? split[1].trim() : baseName;
      const metadata = {
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        parents: [folderId],
        appProperties: { title, artist: artistOverride || artist, genre }
      };
      const response = await driveRequest("/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,appProperties", {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": metadata.mimeType
        },
        body: JSON.stringify(metadata)
      });
      const uploadUrl = response.headers.get("Location");
      if (!uploadUrl) throw new Error("Google Drive did not return a resumable upload URL.");
      const uploadResponse = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${state.accessToken}`,
          "Content-Type": metadata.mimeType
        },
        body: file
      });
      if (!uploadResponse.ok) {
        const detail = await uploadResponse.json().catch(() => ({}));
        throw new Error(detail.error?.message || `Could not upload ${file.name} (${uploadResponse.status}).`);
      }
    }
    await loadTracks();
    showNotice(`Added ${files.length} file${files.length === 1 ? "" : "s"} to your Drive music folder.`);
    $("#upload-artist").value = "";
    $("#upload-genre").value = "";
  } catch (error) {
    showNotice(error.message || "Could not add music to Drive.", true);
  } finally {
    $("#upload-button").disabled = !state.accessToken;
    $("#file-input").value = "";
  }
}

function showView(page) {
  state.page = page;
  $("#library-view").hidden = page !== "library";
  $("#radio-view").hidden = page !== "radio";
  $("#library-nav").classList.toggle("active", page === "library");
  $("#radio-nav").classList.toggle("active", page === "radio");
  $("#page-label").textContent = page === "library" ? "LIBRARY" : "RADIO";
}

$("#connect-button").addEventListener("click", connectDrive);
$("#hero-connect").addEventListener("click", connectDrive);
$("#empty-connect").addEventListener("click", connectDrive);
$("#library-nav").addEventListener("click", () => showView("library"));
$("#radio-nav").addEventListener("click", () => showView("radio"));
$("#upload-button").addEventListener("click", () => $("#file-input").click());
$("#file-input").addEventListener("change", (event) => uploadFiles(Array.from(event.target.files || [])));
$("#search-input").addEventListener("input", renderTracks);
$("#seed-select").addEventListener("change", () => { $("#start-radio").disabled = !$("#seed-select").value; });
$("#start-radio").addEventListener("click", () => startRadio($("#seed-select").value));
$("#how-it-works").addEventListener("click", () => { $("#how-panel").hidden = !$("#how-panel").hidden; });
$("#play-button").addEventListener("click", async () => {
  if (audio.paused) await audio.play();
  else audio.pause();
});
$("#next-button").addEventListener("click", () => playQueueOffset(1));
$("#previous-button").addEventListener("click", () => playQueueOffset(-1));
$("#like-button").addEventListener("click", () => setFeedback("like"));
$("#dislike-button").addEventListener("click", () => setFeedback("dislike"));
$("#seek-bar").addEventListener("input", () => {
  if (Number.isFinite(audio.duration)) audio.currentTime = Number($("#seek-bar").value) / 1000 * audio.duration;
});
audio.addEventListener("play", () => { $("#play-button").textContent = "Ⅱ"; $("#play-button").setAttribute("aria-label", "Pause"); });
audio.addEventListener("pause", () => { $("#play-button").textContent = "▶"; $("#play-button").setAttribute("aria-label", "Play"); });
audio.addEventListener("loadedmetadata", () => {
  $("#duration").textContent = formatTime(audio.duration);
  $("#seek-bar").disabled = false;
});
audio.addEventListener("timeupdate", () => {
  $("#current-time").textContent = formatTime(audio.currentTime);
  if (Number.isFinite(audio.duration) && audio.duration > 0) {
    $("#seek-bar").value = String(Math.round(audio.currentTime / audio.duration * 1000));
  }
});
audio.addEventListener("ended", () => {
  if (state.queueIndex + 1 < state.queue.length) playQueueOffset(1);
});
audio.addEventListener("error", () => showNotice("This audio file could not be played by your browser.", true));
