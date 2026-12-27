// This module is loaded only on the comparison tab.
const cases = [
  ["case-011", "Kitten"],
  ["case-020", "City buses"],
  ["case-023", "Boathouse"],
];
const initialModel = new URLSearchParams(location.search).get("model");
const state = {
  index: 0, step: 1,
  models: ["sensenova_u15_mt_forcing_v01", "sensenova_u1_5"],
};
const tables = new Map();
const asset = (id) => "assets/compare/" + id;

export function mount(root, { data, icon, esc, brand, show, fmt, metrics }) {
  if (!state.initialized) {
    if (data.models.some(m => m.id === initialModel) && initialModel !== state.models[0])
      state.models[1] = initialModel;
    state.initialized = true;
  }
  const variant = data.variant.toLowerCase();
  const models = [...data.models].sort((a, b) => a.name.localeCompare(b.name));
  const name = (id) => models.find(m => m.id === id).name;
  const original = () => cases[state.index][0];
  const current = () => asset(original()) + "/" + variant;
  const local = (q) => root.querySelector(q);
  const badge = (n) => String(n).padStart(2, "0");
  const panel = (slot) => `
    <div class="compare-panel" data-slot="${slot}">
      <div class="compare-label">${slot < 0
        ? `${icon("image",18)} Starting image`
        : `<label class="model-picker">
            <span></span>${icon("down",16)}
            <select aria-label="Model ${slot+1}">
              ${models.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}
            </select></label>`}
      </div>
      <button class="compare-image" disabled></button>
      ${slot < 0 ? '<div class="seed-caption">Select an image to enlarge it.</div>' :
        '<div class="compare-scores"></div>'}
    </div>`;
  root.innerHTML = `
    <div class="compare-heading">
      <h1>Case compare</h1>
      <div class="case-list" role="group" aria-label="Example">
        ${cases.map(([key, label], i) => `<button data-case="${i}">
          <img src="${asset(key)}/thumb.webp" width="46" height="40" alt="">
          <span><small>Case ${key.slice(-3)}</small>${label}</span>
        </button>`).join("")}
      </div>
    </div>
    <div class="turn-strip" role="group" aria-label="Edit turn">
      <strong>Turn</strong>
      <button data-move="-1" aria-label="Previous turn">${icon("left")}</button>
      ${Array.from({length:8},(_,i) => `<button data-step="${i+1}" aria-label="Turn ${i+1}">${badge(i+1)}</button>`).join("")}
      <button data-move="1" aria-label="Next turn">${icon("right")}</button>
    </div>
    <div class="compare-prompt">
      ${icon("text",20)}<span aria-live="polite"></span>
      <button data-prompt></button>
    </div>
    <div class="compare-grid">${[-1,0,1].map(panel).join("")}</div>
    <p class="compare-hint">Scores for the selected turn · WebP previews ·
      <a href="#methodology">Scoring rules</a></p>`;

  let table, timer, pending;
  function photo(slot, url, label) {
    const button = local(`[data-slot="${slot}"] .compare-image`);
    if (button.dataset.url === url) return;
    button.dataset.url = url;
    button.disabled = true;
    button.setAttribute("aria-label", "Enlarge " + label);
    const image = new Image();
    image.alt = label;
    image.decoding = "async";
    image.onload = () => {
      if (button.dataset.url === url) button.disabled = false;
    };
    image.onerror = () => {
      if (button.dataset.url !== url) return;
      button.textContent = "Retry image";
      button.setAttribute("aria-label", "Retry " + label);
      button.disabled = false;
      delete button.dataset.url;
    };
    button.innerHTML = `<i>${icon("expand",16)}</i>`;
    button.prepend(image);
    image.src = url;
  }

  function score(slot) {
    const id = state.models[slot];
    const row = table?.scores[id][state.step-1];
    const el = local(`[data-slot="${slot}"] .compare-scores`);
    el.innerHTML = row ? metrics.map(([code,label], k) =>
      `<div title="${esc(label)}"><small>${code}</small>${fmt(row[k], k)}</div>`
    ).join("") + (row[5] ? '<span>IF and CC set to zero after an earlier failure.</span>' : "") : "";
  }
  function picker(slot) {
    const card = local(`[data-slot="${slot}"]`);
    const id = state.models[slot];
    const input = card.querySelector("select");
    input.value = id;
    for (const option of input.options) option.disabled = option.value === state.models[1-slot];
    card.querySelector(".model-picker > span").innerHTML = brand(id) + esc(name(id));
    score(slot);
  }
  function prompt() {
    const i = data.caseIds.indexOf(original());
    local(".compare-prompt span").textContent = table?.short[state.step-1] || data.prompts[i][state.step-1].split("\n")[0];
    local("[data-prompt]").innerHTML = (variant === "detailed" ? "Detailed prompt" : "Short prompt") + icon("arrow", 14);
  }
  const photoUrl = slot => slot < 0 ? asset(original()) + "/input.webp"
    : current() + "/" + state.models[slot] + "/" + state.step + ".webp";
  function renderPhotos() {
    photo(-1, photoUrl(-1), cases[state.index][1] + " · Starting image");
    state.models.forEach((id, slot) => photo(slot, photoUrl(slot),
      name(id) + " · Turn " + state.step));
  }
  function update(delay = 0) {
    const step = state.step;
    root.dataset.shape = state.index ? "portrait" : "landscape";
    root.querySelectorAll("[data-case]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.case === state.index));
    root.querySelectorAll("[data-step]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.step === step));
    local('[data-move="-1"]').disabled = step === 1;
    local('[data-move="1"]').disabled = step === 8;
    prompt();
    picker(0); picker(1);
    // Keep the original and any unchanged model in place. Coalesce fast scrubbing.
    for (const el of root.querySelectorAll(".compare-image")) {
      const slot = +el.parentElement.dataset.slot;
      if (el.dataset.url !== photoUrl(slot)) {
        el.querySelector("img")?.removeAttribute("src");
        el.replaceChildren();
        delete el.dataset.url;
        el.disabled = true;
      }
    }
    clearTimeout(timer);
    if (delay) timer = setTimeout(renderPhotos, delay);
    else renderPhotos();
  }

  async function openCase() {
    pending?.abort();
    const url = current() + "/scores.json?v=ig46-1227";
    table = tables.get(url);
    local(".score-retry")?.remove();
    update();
    if (table) return;
    const controller = pending = new AbortController();
    try {
      const res = await fetch(url, {signal: controller.signal});
      if (!res.ok) throw new Error("Scores unavailable");
      const payload = await res.json();
      if (controller.signal.aborted) return;
      tables.set(url, payload);
      table = payload;
      prompt(); score(0); score(1);
    } catch (err) {
      if (!controller.signal.aborted) local(".compare-hint").insertAdjacentHTML("beforebegin",
        '<button class="score-retry">Scores unavailable · Retry</button>');
    }
  }
  function jump(n) {
    if (n < 1 || n > 8 || n === state.step) return;
    state.step = n;
    update(95);
  }
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("select,dialog,input") || document.querySelector("dialog[open]")) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      jump(state.step + (e.key === "ArrowLeft" ? -1 : 1));
    }
  }
  root.onchange = (e) => {
    if (e.target.tagName !== "SELECT") return;
    state.models[+e.target.closest("[data-slot]").dataset.slot] = e.target.value;
    update();
  };
  root.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    e.stopPropagation();
    const a = button.dataset;
    if (a.case != null) {
      if (+a.case === state.index) return;
      state.index = +a.case;
      state.step = 1;
      openCase();
    } else if (a.step) jump(+a.step);
    else if (a.move) jump(state.step + Number(a.move));
    else if (a.prompt != null) {
      const text = data.prompts[data.caseIds.indexOf(original())][state.step-1];
      show(data.variant + " prompt · Turn " + state.step, `<p class="promptText">${esc(text)}</p>`);
    } else if (button.matches(".score-retry")) openCase();
    else if (button.matches(".compare-image")) {
      if (!a.url) return renderPhotos();
      const image = button.querySelector("img");
      show(esc(image.alt), `<img class="enlarged-case" alt="${esc(image.alt)}" src="${a.url}">`);
    }
  };
  document.addEventListener("keydown", onKey);
  openCase();
  return () => {
    pending?.abort();
    clearTimeout(timer);
    document.removeEventListener("keydown", onKey);
  };
}
