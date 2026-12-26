"use strict";
const $ = (sel) => document.querySelector(sel);
const paths = {
  expand: "M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5",
  board: "M3 21V11h4v10zM10 21V3h4v18zM17 21V7h4v14z",
  chart: "M3 3v18h18M6 15l5-6 4 3 6-7",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  list: "M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1",
  down: "M6 9l6 6 6-6",
  left: "M15 6l-6 6 6 6",
  right: "M9 6l6 6-6 6",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  check: "M4 12l5 5L20 6",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  up: "M12 20V4m-6 6 6-6 6 6",
  desc: "M12 4v16m-6-6 6 6 6-6",
  stack: "M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  short: "M4 4h16v13H9l-5 4zM8 9h8m-8 4h5",
  text: "M4 8V4h16v4m-8-4v16m-4 0h8",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  target:
    "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-4 0a5 5 0 1 1-10 0 5 5 0 1 1 10 0Zm-5 0h.1",
  copy: "M8 8h13v13H8zM16 5V3H3v13h2",
  star: "M10 3q1 7 8 9-7 1-8 9-1-8-8-9 7-2 8-9ZM19 2v6m-3-3h6",
  move: "M12 2v20m-4-4 4 4 4-4m-8-12 4-4 4 4M2 12h20M6 8l-4 4 4 4m12-8 4 4-4 4",
  grid: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",
  image: "M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 6M10 9a1 1 0 1 0-2 0 1 1 0 1 0 2 0",
  repeat:
    "M4 11V9a3 3 0 0 1 3-3h13l-3-3m3 3-3 3m3 4v2a3 3 0 0 1-3 3H4l3-3m-3 3 3 3",
  box: "M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10",
  cross: "M5 5l14 14M19 5 5 19",
  menu: "M3 6h18M3 12h18M3 18h18",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.5",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  swap: "M3 7h17l-4-4m5 14H4l4 4",
};
const icon = (k, w = 17) =>
  `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
const esc = (t) =>
  String(t)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const metrics = [
  [
    "IF",
    "Instruction following",
    "target",
    "Does the output carry out the current instruction? The judge scores each edit from 0 to 10. Higher is better.",
  ],
  [
    "CC",
    "Content consistency",
    "copy",
    "Does the edited image preserve unrelated content and earlier changes? The judge considers the original and the accumulated instructions. Higher is better (0–10).",
  ],
  [
    "DRS",
    "Image quality",
    "star",
    "Mean of the RALI and VisualQuality-R1 scores for the current image. Higher indicates better visual quality.",
  ],
  [
    "Pixel",
    "Pixel",
    "move",
    "Mean displacement of matched points between adjacent images in pixels. Only valid pairs contribute. Smaller displacements rank higher for spatial stability. Some edits require motion, so consider IF alongside Pixel.",
  ],
  [
    "MAE",
    "Pixel change",
    "grid",
    "Mean absolute RGB difference on the least changed 80% of pixels, on a 0–255 scale. Lower means less change. Copying the input also scores zero, so check IF alongside this value.",
  ],
];
const OVERALL = -1;
const overallNote = "Each of the five metric ranks counts for 20%. Lower average rank is better.";
const lowerFirst = (k) => k === OVERALL || k === 3 || k === 4;
const tabs = {
  leaderboard: ["Leaderboard", "board"],
  analysis: ["Turn analysis", "chart"],
  compare: ["Case compare", "image"],
  prompts: ["Prompt chains", "list"],
};
let d,
  metric = 0,
  turn = 0,
  boardSort = OVERALL,
  asc = true,
  selected = new Set(),
  selectionQuery = "",
  chainQuery = "",
  page;
const fmt = (v, k = metric) => (v == null ? "—" : v.toFixed(k === 3 ? 2 : 3));
const idText = (i) => "Case " + String(i).padStart(3, "0");
const getModel = (id) => d.models.find((x) => x.id === id);
const selection = () =>
  d.models.filter(
    (m) =>
      selected.has(m.id) &&
      m.name.toLowerCase().includes(selectionQuery.toLowerCase()),
  );
// Calculate positions within the full comparison set before any display filters.
function withRanks(models) {
  const ranked = models.map((m) => ({ ...m, ranks: [] }));
  for (let t = 0; t < models[0].values.length; t++) {
    for (const m of ranked) {
      const positions = m.values[t].map((v, k) => {
        if (!Number.isFinite(v)) return null;
        let better = 0, tied = 0;
        for (const peer of ranked) {
          const x = peer.values[t][k];
          if (!Number.isFinite(x)) continue;
          if (x === v) tied++;
          else if (lowerFirst(k) ? x < v : x > v) better++;
        }
        return better + (tied + 1) / 2;
      });
      const average = positions.every(Number.isFinite)
        ? positions.reduce((sum, n) => sum + n, 0) / metrics.length
        : null;
      m.ranks.push({ positions, average });
    }
    for (const m of ranked) {
      const r = m.ranks[t];
      r.overall = r.average == null ? null : 1 + ranked.filter((peer) => {
        const value = peer.ranks[t].average;
        return value != null && value < r.average;
      }).length;
    }
  }
  return ranked;
}
const activeColumn = () => page === "leaderboard" ? boardSort : metric;
const avgText = (value) => value == null ? "—" : value.toFixed(1);
function rank(models, column = activeColumn()) {
  const ascending = page === "leaderboard" ? asc : lowerFirst(column);
  const value = (m) => column === OVERALL ? m.ranks[turn].average : m.values[turn][column];
  return [...models].sort((a, b) => {
    const x = value(a), y = value(b);
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return ascending ? x - y : y - x;
  });
}
function brand(m) {
  const file = m.startsWith("nano")
    ? "gemini-color"
    : m.startsWith("flux")
      ? "flux"
      : m.startsWith("sensenova") || m === "forceedit_u15"
        ? "sensenova-color"
        : m.startsWith("gpt")
          ? "openai"
          : m.startsWith("seedream") || m === "bagel"
            ? "bytedance-color"
            : m.startsWith("qwen") || m === "ours"
              ? "qwen-color"
              : null;
  return file
    ? `<img class="brand" src="assets/icons/${file}.svg" alt="">`
    : `<b class="brand">${getModel(m).name[0]}</b>`;
}
function select(id, name, items, v, lead = "") {
  return `<label class="select">${lead}<select id="${id}" aria-label="${name}">${items.map(([key, t]) => `<option value="${key}" ${key == v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>${icon("down", 15)}</label>`;
}
function displayName(name) {
  const [base, version] = name.split(" + ");
  return version
    ? `<span class="version-suffix">${esc(base)}</span> <span class="version-suffix">+ ${esc(version)}</span>`
    : esc(name);
}
function modelLink(m) {
  const destination = m.id === "sensenova_u1_mt_forcing_v00"
    ? "MT-Forcing project · U1 checkpoint not listed"
    : m.url.includes("/blob/") ? "Model weights on Hugging Face" : m.id === "ours" ? "MTEdit project" : "Model page";
  return `<a class="model-link" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer"
    title="${destination} · Opens in a new tab">${displayName(m.name)}</a>`;
}
function modelCell(m) {
  const note = m.cases < d.count ? `<small class="case-note">${m.cases} cases</small>` : "";
  return `<div class="model"><button class="score-trigger" aria-haspopup="dialog" aria-label="Show scores for ${esc(m.name)}" title="Show scores by turn">${brand(m.id)}</button><div class="model-name">${modelLink(m)}${note}</div></div>`;
}
function sidebar() {
  const option = (a, key, name, symbol, active) =>
    `<button class="option ${active ? "active" : ""}" aria-pressed="${active}" data-${a}="${key}">${icon(symbol, 17)}${name}${active ? icon("check", 15) : ""}</button>`;
  $("#side").innerHTML =
    `<div class="mobile row"><h2>Filters</h2><button class="icon" data-action="closemenu" aria-label="Close filters">${icon("cross")}</button></div>
 <section><div class="sidehead">${page === "leaderboard" ? "Rank by" : "Metrics"}</div>${page === "leaderboard" ? option("metric", OVERALL, "Overall rank", "board", boardSort === OVERALL) : ""}${metrics.map(([code, s, i], k) => option("metric", k, s, i, k === activeColumn())).join("")}</section>
 <section><div class="sidehead">Models<button data-action="reset">Reset</button></div>
 <label class="search">${icon("search", 16)}<input type="search" id="find" placeholder="Search models" aria-label="Search models" value="${esc(selectionQuery)}"></label>
 <div id="checks"></div></section>`;
  $("#side section:last-child").hidden = !["leaderboard", "analysis"].includes(
    page,
  );
  checks();
}
function checks() {
  const matches = d.models.filter((m) =>
    m.name.toLowerCase().includes(selectionQuery.toLowerCase()),
  );
  const on = matches.filter((m) => selected.has(m.id)).length;
  const check = (id, name, checked) =>
    `<label class="check"><input type="checkbox" value="${id}" ${checked ? "checked" : ""}>${name}</label>`;
  $("#checks").innerHTML = matches.length
    ? check(
        "all",
        (selectionQuery ? "All matches" : "All models") +
          `<span>${matches.length}</span>`,
        on === matches.length,
      ) +
      rank(matches)
        .map((m) => check(m.id, m.name, selected.has(m.id)))
        .join("")
    : "<p>No matching models</p>";
  if (matches.length)
    $("#checks input").indeterminate = on > 0 && on < matches.length;
}
const title = () => `Step-wise · ${d.variant}`;
const variantKey = () => new URL(location).searchParams.get("variant") === "short" ? "short" : "detailed";
const variants = new Map();
const dataFile = (type, key) => `${type}${key === "short" ? "_short" : ""}.json?v=vincie-tf444-1226`;
async function dataset(key) {
  if (!variants.has(key)) {
    const res = await fetch(dataFile("benchmark", key));
    if (!res.ok) throw Error("Could not load " + key);
    const { step_wise: source } = await res.json();
    if (source.variant.toLowerCase() !== key) throw Error("Unexpected prompt version");
    variants.set(key, { ...source, models: withRanks(source.models) });
  }
  return variants.get(key);
}
function reflectVariant() {
  for (const button of $("#variants").children) {
    button.disabled = false;
    button.setAttribute("aria-pressed", button.dataset.variant === d.variant.toLowerCase());
  }
}
async function changeVariant(key) {
  if (key === d.variant.toLowerCase()) return;
  for (const button of $("#variants").children) button.disabled = true;
  try {
    const next = await dataset(key);
    const url = new URL(location);
    if (key === "short") url.searchParams.set("variant", key);
    else url.searchParams.delete("variant");
    history.pushState(null, "", url);
    d = next;
    chartIds = new Set(rank(selection()).slice(0, 5).map(m => m.id));
    render();
  } catch (err) {
    console.error(err);
    show("Unable to switch prompts", "<p>Please reload the page and try again.</p>");
  } finally {
    reflectVariant();
    $(`[data-variant="${d.variant.toLowerCase()}"]`).focus({ preventScroll: true });
  }
}
const scopeNote = () => "Each model is scored on its own completed eight-turn cases. Missing cases are excluded from its averages and may differ across models. Detailed uses expanded instructions for generation. Short uses the original instructions. The judge scores both versions against the original instructions.";
function render() {
  page = location.hash.slice(1);
  if (!Object.hasOwn(tabs, page) && page !== "methodology")
    page = "leaderboard";
  $("#nav").innerHTML = Object.entries(tabs)
    .map(
      ([k, [title, symbol]]) =>
        `<a class="${k === page ? "active" : ""}" href="#${k}">${icon(symbol, 17)}<span>${title}</span><span class="compact">${{ leaderboard: "Leaderboard", analysis: "Analysis", compare: "Compare", prompts: "Prompts" }[k]}</span></a>`,
    )
    .join("");
  $("#method").classList.toggle("active", page === "methodology");
  document.body.classList.toggle("comparing", page === "compare");
  if (page !== "compare") sidebar();
  content();
}
let unmountCompare;
function content() {
  unmountCompare?.();
  unmountCompare = null;
  document.title = `${title()} · ${tabs[page]?.[0] || "Methodology"} | MTEdit`;
  if (page === "compare") {
    const root = document.createElement("div");
    root.id = "compare-view";
    $("#view").replaceChildren(root);
    root.textContent = "Loading comparison…";
    import("./compare.js?v=2").then(({mount}) => {
      if (root.isConnected) unmountCompare = mount(root, {data: d, icon, esc, brand, show, fmt, metrics});
    }).catch(err => {
      console.error(err);
      root.textContent = "Could not load the comparison. Please reload the page.";
    });
    return;
  }
  $("#view").innerHTML =
    {
      leaderboard,
      analysis,
      prompts,
      methodology,
    }[page]();
  if (
    page === "leaderboard" &&
    boardSort !== OVERALL &&
    $(".wrap")?.scrollWidth > $(".wrap")?.clientWidth
  ) {
    const cell = $("th.sorted"),
      wrap = $(".wrap");
    if (cell.getBoundingClientRect().right > wrap.getBoundingClientRect().right)
      wrap.scrollLeft =
        cell.offsetLeft -
        wrap.querySelector("th:nth-child(2)").offsetWidth -
        10;
  }
}
function spark(m) {
  const overall = boardSort === OVERALL;
  const scores = overall ? m.ranks.slice(1).map((r) => r.average)
    : m.values.slice(1).map((row) => row[boardSort]);
  if (scores.some((v) => v == null)) return "—";
  const [lo, top] = overall ? [1, Math.max(2, d.models.length)] : limits(d.models, boardSort);
  const label = (s) => overall ? avgText(s) : fmt(s, boardSort);
  const xy = scores.map((y, i) => [
    3 + (i * 99) / (d.turns - 1),
    26 - (22 * (overall ? top - y : y - lo)) / (top - lo),
  ]);
  const [x, y] = xy[(turn || d.turns) - 1];
  const path = xy.map(([x, y], i) => (i ? "L" : "M") + x + "," + y).join("");
  return `<svg class="spark" width="106" height="30" viewBox="0 0 106 30" aria-label="${scores.map(label).join(", ")}"><title>${scores.map((s, i) => "Turn " + (i + 1) + " · " + label(s)).join(" / ")}</title><path d="${path}L102 29H3Z" fill="#edf3ff"/><path d="${path}" fill="none" stroke="#497df2" stroke-width="1.8" stroke-linejoin="round"/><circle cx="${x}" cy="${y}" r="2.5" fill="#3467ec"/></svg>`;
}
function limits(models = d.models, key = metric) {
  const vals = models
    .flatMap((m) => m.values.slice(1).map((v) => v[key]))
    .filter((v) => v != null);
  return [Math.min(...vals) - 0.1, Math.max(...vals) + 0.1];
}
const empty = () =>
  '<div class="empty">No models match your filters. <button data-action="reset">Show all models</button></div>';
function leaderboard() {
  const models = rank(selection());
  const overall = boardSort === OVERALL;
  const header = (k, text, hint) => {
    const active = boardSort === k;
    const direction = active ? asc : lowerFirst(k);
    return `<th class="${active ? "sorted" : ""}" aria-sort="${!active ? "none" : asc ? "ascending" : "descending"}"><button data-sort="${k}" title="${hint}">${text}${icon(direction ? "desc" : "up", 13)}</button></th>`;
  };
  const heads = header(OVERALL, "Avg. rank", overallNote) + metrics
    .map(([code, name, , desc], k) => header(k, code, name + " · " + desc))
    .join("");
  const rows = models.map((m) => {
    const r = m.ranks[turn];
    const place = overall ? r.overall : r.positions[boardSort];
    const medal = Number.isInteger(place) && place <= 3;
    const cells = m.values[turn].map((v, k) => {
      const pos = r.positions[k];
      return `<td class="${boardSort === k ? "sorted" : ""}" title="${metrics[k][1]} · ${m.counts[turn][k]} observations">${fmt(v, k)}<small class="position">${pos == null ? "—" : "#" + pos}</small></td>`;
    }).join("");
    return `<tr data-row="${m.id}"><td>${medal ? `<span class="medal m${place}">${place}</span>` : place ?? "—"}</td><td>${modelCell(m)}</td><td class="average${overall ? " sorted" : ""}" title="Overall rank #${r.overall ?? "—"} · ${overallNote}">${avgText(r.average)}</td>${cells}<td>${spark(m)}</td></tr>`;
  }).join("");
  return `<div class="row intro"><div>
 <h1>MTEdit-Bench</h1><div class="meta"><span>${icon("image",16)}${d.count} test cases</span><span>${icon("repeat",16)}${d.turns} turns</span><span>${icon("box",16)}${d.models.length} models</span></div></div></div>
 <div class="row heading"><div><h2>Leaderboard</h2><div class="rank-note">Five metrics · 20% each · Lower average rank wins</div></div><div class="tools">${select(
   "turn",
   "Scoring turn",
   Array.from({ length: d.turns + 1 }, (_, i) => [
     i,
     i ? "Turn " + i : "All turns",
   ]),
   turn,
   icon("repeat", 16),
 )}<button class="outline" data-action="csv" ${models.length ? "" : "disabled"}>${icon("download", 16)}Export CSV</button></div></div>
 ${models.length ? `<div class="wrap"><table class="standings"><thead><tr><th>Rank</th><th>Model</th>${heads}<th>${overall ? "Avg. rank" : metrics[boardSort][0]} by turn</th></tr></thead><tbody>${rows}</tbody></table></div>` : empty()}
 <p class="footnote">${icon("info", 16)}<span>${overall ? "Each model uses its own completed cases. Counts appear below the name when fewer than 100 cases were scored." : metrics[boardSort][3]} Model names open in a new tab. Click elsewhere in a row for scores by turn. <a href="#methodology">Scoring details</a></span></p>`;
}
const metricLabel = (code, name) => code === name ? code : `${name} (${code})`;
const metricSelect = () =>
  select(
    "metric",
    "Metric",
    metrics.map(([c, n], i) => [i, metricLabel(c, n)]),
    metric,
  );
const palette = [
  "#2c63ee",
  "#10a085",
  "#9557d4",
  "#e87c24",
  "#e04b74",
  "#0884ad",
  "#82a141",
  "#b67c4e",
  "#b34bb6",
  "#5e7da0",
  "#c79806",
  "#26876c",
  "#4642ae",
  "#b03643",
  "#445167",
  "#a93672", "#497400", "#006892", "#b14120", "#534491", "#127766",
];
function analysis() {
  const models = rank(selection()),
    shown = models.filter((m) => chartIds.has(m.id));
  const head = `<div class="row"><h1>Turn analysis</h1><div class="tools">${metricSelect()}</div></div><p class="info">${title()} · ${metrics[metric][3]}</p>`;
  if (!models.length) return head + empty();
  const [low, high] = limits(shown.length ? shown : models);
  const min = Math.max(0, Math.floor(low)),
    max = Math.ceil(high);
  const pos = (t, v) => [
    56 + ((t - 1) * 730) / (d.turns - 1),
    280 - ((v - min) * 246) / (max - min),
  ];
  let lines = "";
  for (let j = 0; j <= 4; j++) {
    const v = min + (j * (max - min)) / 4,
      y = pos(1, v)[1];
    lines += `<path d="M56 ${y}H786" stroke="#e4e9f2"/><text x="42" y="${y + 5}" text-anchor="end">${+v.toFixed(2)}</text>`;
  }
  for (let t = 1; t <= d.turns; t++)
    lines += `<text x="${pos(t, 0)[0]}" y="308" text-anchor="middle">Turn ${t}</text>`;
  const color = (m) => palette[models.indexOf(m) % palette.length];
  for (const m of shown) {
    let points = m.values.slice(1).map((r, i) => pos(i + 1, r[metric]));
    lines +=
      `<polyline points="${points.join(" ")}" fill="none" stroke="${color(m)}" stroke-width="2.4"/>` +
      points
        .map(
          ([x, y], i) =>
            `<circle cx="${x}" cy="${y}" r="4.5" stroke="white" fill="${color(m)}"><title>${m.name}, turn ${i + 1} · ${fmt(m.values[i + 1][metric])}</title></circle>`,
        )
        .join("");
  }
  return (
    head +
    `<div class="wrap chart"><svg viewBox="0 0 840 332">${lines}</svg></div><div class="legend">${models.map((m) => `<button data-line="${m.id}" aria-pressed="${shown.includes(m)}"><i style="background:${color(m)}"></i>${m.name}</button>`).join("")}</div>
 <div class="row heading"><h2>${metrics[metric][1]} by turn</h2><button data-action="chartall">${shown.length === models.length ? "Show top 5" : "Show all"}</button></div>
 ${shown.length ? roundTable(shown) : "<p>Select a model above to draw its curve.</p>"}`
  );
}
function roundTable(models) {
  return `<div class="wrap"><table class="detail"><thead><tr><th>Model</th>${Array.from({ length: d.turns }, (_, i) => "<th>T" + (i + 1) + "</th>").join("")}</tr></thead><tbody>${models
    .map(
      (m) =>
        `<tr data-row="${m.id}"><td>${modelCell(m)}</td>${m.values
          .slice(1)
          .map(
            (r, i) =>
              `<td title="n = ${m.counts[i + 1][metric]}">${fmt(r[metric])}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("")}</tbody></table></div>`;
}
function chains() {
  return (
    d.prompts
      .map((ps, i) => [ps, i])
      .filter(([ps, i]) =>
        (idText(i) + " " + ps.join(" "))
          .toLowerCase()
          .includes(chainQuery.toLowerCase()),
      )
      .map(
        ([ps, i]) =>
          `<details><summary><b>${idText(i)}</b><span>${esc(ps[0])}</span>${icon("down")}</summary><ol>${ps.map((p) => `<li class="promptText">${esc(p)}</li>`).join("")}</ol></details>`,
      )
      .join("") || "<p>No matching instructions.</p>"
  );
}
function prompts() {
  return `<h1>Prompt chains</h1><p class="info">${title()} · ${d.prompts.length} cases with ${d.turns} instructions each. Expand a case to read the full sequence.</p>
 <label class="search wide">${icon("search")}<input type="search" id="chain" value="${esc(chainQuery)}" placeholder="Search by case number or instruction" aria-label="Search prompt chains"></label><div id="chains">${chains()}</div>`;
}
function methodology() {
  return `<article><h1>Scoring methodology</h1><p>MTEdit tests how well an image editor handles successive requests. For each case the model starts with a source image, then edits its own previous output. Each session starts with a fresh history.</p>
 <h2>${title()} × ${d.turns} turns</h2><p>${scopeNote()} Each trajectory uses a common 1 MP canvas that follows the original aspect ratio, with dimensions rounded to multiples of 16.</p>
 <h2>Five metrics</h2>${metrics.map(([code, name, k, s]) => `<h3>${icon(k)}${metricLabel(code, name)}</h3><p>${s}</p>`).join("")}
 <h2>How scores are counted</h2><p>When either raw IF or CC falls below 6, both scores count for that turn. For every subsequent turn of the case both count as zero. DRS, Pixel and MAE are unaffected. Each valid observation has equal weight. Pixel uses only pairs with confident matches. Raw IF and CC may be unavailable after a cutoff without changing the counted scores. The CSV includes the number of observations for each mean.</p>
 <p>For MAE, consecutive RGB images are resized to a fixed grid per case using Lanczos filtering. The grid follows the published dimensions for each case. The lowest 80% of per-pixel errors are retained.</p>
 <h2>Overall ranking</h2><p>${overallNote} IF, CC and DRS rank from highest to lowest. Pixel and MAE rank from lowest to highest.</p>
 <p>We rank unrounded means for the selected turn or for all turns together. Models tied for second and third on one metric both receive 2.5. Identical averages share the same overall place. Models need all five means to qualify. Search and model filters only hide rows.</p>
 <p>Choose any metric to sort by its score. Select Avg. rank to return to the overall order. Model details show all turn means and sample counts. Model names open model pages. Click elsewhere in a row for the score breakdown.</p></article>`;
}
const modal = $("#modal");
modal.addEventListener("close", () => {
  if (!modal.open) modal.replaceChildren();
});
function show(title, html) {
  modal.innerHTML = `<div class="row"><h2 id="modalTitle">${title}</h2><button class="icon" aria-label="Close" data-action="close">${icon("cross")}</button></div>${html}`;
  modal.setAttribute("aria-labelledby", "modalTitle");
  if (!modal.open) modal.showModal();
}
let chartIds;
function details(m) {
  show(
    modelLink(m),
    `<p>${title()} · ${m.cases} of ${d.count} cases scored · ${m.cases * d.turns} turns</p>${m.missingCases.length ? `<p>Excluded cases · ${m.missingCases.map(id => id.slice(5)).join(", ")}</p>` : ""}<p>Each metric shows its rank and observation count.</p><div class="wrap"><table class="scores"><thead><tr><th>Turn</th><th>Avg. rank</th>${metrics.map(([c]) => "<th>" + c + "</th>").join("")}</tr></thead><tbody>${m.values.map((row, t) => `<tr><td>${t || "All"}</td><td>${avgText(m.ranks[t].average)}<small>#${m.ranks[t].overall ?? "—"}</small></td>${row.map((v, k) => `<td class="${activeColumn() === k ? "sorted" : ""}">${fmt(v, k)}<small>#${m.ranks[t].positions[k] ?? "—"} · n=${m.counts[t][k]}</small></td>`).join("")}</tr>`).join("")}</tbody></table></div>`,
  );
}
function csv() {
  const rows = [
    ["Benchmark", "Model", "Cases", "Turn", "Overall rank", "Average rank", ...metrics.flatMap(([k]) => [k, k + " n", k + " rank"])],
  ];
  for (const m of rank(selection()))
    for (const [i, row] of m.values.entries()) {
      if (!turn || i === turn)
        rows.push([
          title(),
          m.name,
          m.cases,
          i || "All",
          m.ranks[i].overall, m.ranks[i].average,
          ...row.flatMap((v, k) => [v, m.counts[i][k], m.ranks[i].positions[k]]),
        ]);
    }
  const url = URL.createObjectURL(
    new Blob([rows.map((r) => r.join(",")).join("\r\n")], { type: "text/csv" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download =
    "MTEdit-" +
    `step-wise-${d.variant.toLowerCase()}-available` +
    (turn ? "-T" + turn : "") +
    ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function downloads() {
  show(
    "Download results",
    `<p>${title()} · ${d.models.length} models</p>
 <button class="download" data-action="csv" ${selection().length ? "" : "disabled"}>${icon("board", 22)}<span>Leaderboard CSV<small>Current filters · ${selection().length} models · ${turn ? "Turn " + turn : "All turns and averages"}</small></span>${icon("download")}</button>
 <a class="download" href="${dataFile("step_wise", d.variant.toLowerCase())}" download>${icon("list", 22)}<span>Case scores and prompts<small>Raw scores before failure propagation · JSON</small></span>${icon("download")}</a>
 <a class="download" href="${dataFile("benchmark", d.variant.toLowerCase())}" download>${icon("stack", 22)}<span>${title()}<small>Aggregates, sample counts and prompts · JSON</small></span>${icon("download")}</a>`,
  );
}
function goto(k) {
  document.body.classList.remove("menu");
  if (location.hash === "#" + k) {
    render();
    scrollTo(0, 0);
  } else location.hash = k;
}
function setMetric(k, reverse = false) {
  if (k !== OVERALL) metric = k;
  if (page === "leaderboard" || !page || page === "methodology" || page === "prompts") {
    asc = reverse && boardSort === k ? !asc : lowerFirst(k);
    boardSort = k;
  }
  chartIds = new Set(
    rank(selection())
      .slice(0, 5)
      .map((m) => m.id),
  );
}
function init() {
  $("#method").innerHTML = icon("book") + "Methodology";
  $("#download").innerHTML = icon("download") + "<span>Download</span>";
  $("#menu").innerHTML = icon("menu", 22);
  $("#method").onclick = () => goto("methodology");
  $("#download").onclick = downloads;
  $("#menu").onclick = () => document.body.classList.add("menu");
  $("#shade").onclick = () => document.body.classList.remove("menu");
  addEventListener("popstate", () => {
    const target = variants.get(variantKey());
    if (target && target !== d) {
      if (modal.open) modal.close();
      d = target;
      chartIds = new Set(rank(selection()).slice(0, 5).map(m => m.id));
      reflectVariant();
      render();
    }
  });
  addEventListener("hashchange", () => {
    render();
    scrollTo(0, 0);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") document.body.classList.remove("menu");
  });
  document.addEventListener("click", (e) => {
    if (e.target === modal) {
      const box = modal.getBoundingClientRect();
      if (
        e.clientX < box.left ||
        e.clientX > box.right ||
        e.clientY < box.top ||
        e.clientY > box.bottom
      )
        modal.close();
      return;
    }
    // Only a click on the model name navigates. The surrounding cell opens scores.
    if (e.target.closest("a")) return;
    const node = e.target.closest(
      "[data-row],button:not(#method,#download,#menu)",
    );
    if (!node) return;
    const a = node.dataset;
    if (a.variant) return changeVariant(a.variant);
    const tr = node.closest("[data-row]");
    if (tr) return details(getModel(tr.dataset.row));
    if (a.metric != null) {
      setMetric(+a.metric);
      goto(page === "analysis" ? page : "leaderboard");
      return;
    }
    if (a.sort != null) {
      const scroller = $(".wrap");
      const x = scroller.scrollLeft;
      setMetric(+a.sort, true);
      sidebar();
      content();
      $(".wrap").scrollLeft = x;
      return;
    }
    if (a.line) {
      if (chartIds.has(a.line)) chartIds.delete(a.line);
      else chartIds.add(a.line);
    }
    switch (a.action) {
      case "closemenu":
        document.body.classList.remove("menu");
        return;
      case "close":
        modal.close();
        return;
      case "reset":
        selectionQuery = "";
        selected = new Set(d.models.map((m) => m.id));
        sidebar();
        chartIds = new Set(
          rank(selection())
            .slice(0, 5)
            .map((m) => m.id),
        );
        break;
      case "chartall":
        chartIds = new Set(
          rank(selection())
            .slice(
              0,
              selection().every((m) => chartIds.has(m.id)) ? 5 : undefined,
            )
            .map((m) => m.id),
        );
        break;
      case "csv":
        if (selection().length) csv();
        return;
    }
    content();
  });
  document.addEventListener("input", (e) => {
    const v = e.target.value;
    if (e.target.id === "find") {
      selectionQuery = v;
      checks();
      chartIds = new Set(
        rank(selection())
          .slice(0, 5)
          .map((m) => m.id),
      );
      content();
    }
    if (e.target.id === "chain") {
      chainQuery = v;
      $("#chains").innerHTML = chains();
    }
  });
  document.addEventListener("change", (e) => {
    const v = e.target.value;
    if (e.target.type === "checkbox") {
      for (const m of d.models)
        if (
          m.id === v ||
          (v === "all" &&
            m.name.toLowerCase().includes(selectionQuery.toLowerCase()))
        )
          e.target.checked ? selected.add(m.id) : selected.delete(m.id);
      chartIds = new Set(
        rank(selection())
          .slice(0, 5)
          .map((m) => m.id),
      );
      checks();
      content();
      return;
    }
    switch (e.target.id) {
      case "metric":
        setMetric(+v);
        sidebar();
        break;
      case "turn":
        turn = +v;
        checks();
        chartIds = new Set(
          rank(selection())
            .slice(0, 5)
            .map((m) => m.id),
        );
        break;
      default:
        return;
    }
    content();
  });
  // Ignore obsolete track and coverage parameters on shared links.
  const u = new URL(location);
  u.searchParams.delete("cases");
  u.searchParams.delete("bench");
  if (variantKey() === "detailed") u.searchParams.delete("variant");
  reflectVariant();
  history.replaceState(null, "", u);
  selected = new Set(d.models.map((m) => m.id));
  setMetric(OVERALL);
  render();
}
dataset(variantKey())
  .then((initial) => {
    d = initial;
    init();
  })
  .catch((err) => {
    $("#view").textContent =
      "Unable to load benchmark data. Please reload the page.";
    console.error(err);
  });
