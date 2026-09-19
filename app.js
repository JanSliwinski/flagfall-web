(() => {
  "use strict";

  const STORAGE_KEY = "flagfall.visited.v1";

  const JOURNEY_COLORS = {
    purple: "#a45ce0",
    pink: "#ff6ea8",
    lightblue: "#6fc8f5",
  };

  const svg = d3.select("#map");
  const tooltip = document.getElementById("tooltip");
  const mapWrap = document.getElementById("mapWrap");
  const statCount = document.getElementById("statCount");
  const statPct = document.getElementById("statPct");
  const visitedListEl = document.getElementById("visitedList");
  const emptyState = document.getElementById("emptyState");
  const replayBtn = document.getElementById("replayBtn");
  const resetBtn = document.getElementById("resetBtn");
  const searchInput = document.getElementById("searchInput");
  const searchAdd = document.getElementById("searchAdd");
  const countryList = document.getElementById("countryList");

  /** @type {Map<string, {id:string,name:string,ts:number}>} */
  let visited = loadVisited();
  let byId = new Map();      // feature id -> feature
  let byName = new Map();    // lowercased name -> feature id
  let pathGen = null;
  let journeyPlaying = false;

  function loadVisited() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return new Map();
      const arr = JSON.parse(raw);
      return new Map(arr.map((v) => [v.id, v]));
    } catch {
      return new Map();
    }
  }

  function saveVisited() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...visited.values()]));
    } catch {
      /* storage unavailable, ignore */
    }
  }

  function colorForStep(index, total) {
    if (total <= 1) return JOURNEY_COLORS.pink;
    if (index < total / 3) return JOURNEY_COLORS.purple;
    if (index < (2 * total) / 3) return JOURNEY_COLORS.pink;
    return JOURNEY_COLORS.lightblue;
  }

  function orderedVisited() {
    return [...visited.values()].sort((a, b) => a.ts - b.ts);
  }

  function colorFor(id) {
    const ordered = orderedVisited();
    const idx = ordered.findIndex((v) => v.id === id);
    if (idx === -1) return JOURNEY_COLORS.pink;
    return colorForStep(idx, ordered.length);
  }

  async function init() {
    let geo;
    try {
      const res = await fetch("data/countries.geo.json");
      geo = await res.json();
    } catch (err) {
      mapWrap.innerHTML =
        '<p style="padding:40px;color:#e05a5a">Could not load map data. Check your connection and reload.</p>';
      return;
    }

    geo.features.forEach((f) => {
      byId.set(f.id, f);
      byName.set(f.properties.name.toLowerCase(), f.id);
    });

    // populate search datalist
    const names = geo.features.map((f) => f.properties.name).sort((a, b) => a.localeCompare(b));
    countryList.innerHTML = names.map((n) => `<option value="${escapeHtml(n)}">`).join("");

    const width = 960;
    const height = 500;
    const projection = d3.geoNaturalEarth1().fitSize([width - 10, height - 10], geo);
    pathGen = d3.geoPath(projection);

    const countryLayer = svg.append("g").attr("class", "countries");
    const pinLayer = svg.append("g").attr("class", "pins");

    countryLayer
      .selectAll("path")
      .data(geo.features)
      .join("path")
      .attr("class", "country")
      .attr("d", pathGen)
      .attr("data-id", (d) => d.id)
      .on("click", (event, d) => toggleCountry(d))
      .on("mousemove", (event, d) => showTooltip(event, d))
      .on("mouseleave", hideTooltip);

    // pins for already-visited countries (persisted from previous session)
    pinLayer
      .selectAll("g.pin")
      .data(geo.features.filter((f) => visited.has(f.id)))
      .join((enter) => buildPin(enter, projection));

    renderAll();
  }

  function buildPin(enter, projection) {
    const g = enter
      .append("g")
      .attr("class", "pin")
      .attr("data-id", (d) => d.id)
      .attr("transform", (d) => {
        const c = projection(d3.geoCentroid(d));
        return c ? `translate(${c[0]},${c[1]})` : "translate(-9999,-9999)";
      });
    g.append("circle").attr("class", "pin-halo").attr("r", 6);
    g.append("circle").attr("class", "pin-dot").attr("r", 3);
    return g;
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function toggleCountry(feature, opts = {}) {
    if (journeyPlaying) return;
    const id = feature.id;
    if (visited.has(id)) {
      visited.delete(id);
    } else {
      visited.set(id, { id, name: feature.properties.name, ts: Date.now() });
      pulsePin(feature, true);
    }
    saveVisited();
    renderAll();
  }

  function pulsePin(feature, createIfMissing) {
    const pinLayer = svg.select("g.pins");
    let sel = pinLayer.select(`g.pin[data-id="${cssEscape(feature.id)}"]`);
    if (sel.empty() && createIfMissing) {
      const projection = pathGen.projection();
      sel = buildPin(pinLayer.selectAll(`g.pin[data-id="${cssEscape(feature.id)}"]`).data([feature]).enter(), projection);
    }
    const node = sel.node();
    if (!node) return;
    node.classList.remove("pulse");
    // eslint-disable-next-line no-unused-expressions
    node.offsetWidth; // restart animation
    node.classList.add("pulse");
  }

  function cssEscape(s) {
    return String(s).replace(/["\\]/g, "\\$&");
  }

  function renderAll() {
    renderMapState();
    renderStats();
    renderList();
    renderPins();
  }

  function renderMapState() {
    svg.selectAll("path.country").each(function (d) {
      const el = d3.select(this);
      const isVisited = visited.has(d.id);
      el.classed("visited", isVisited);
      if (isVisited) {
        this.style.setProperty("--pin-color", colorFor(d.id));
      } else {
        this.style.removeProperty("--pin-color");
      }
    });
  }

  function renderPins() {
    const pinLayer = svg.select("g.pins");
    const projection = pathGen.projection();
    const data = [...byId.values()].filter((f) => visited.has(f.id));

    pinLayer
      .selectAll("g.pin")
      .data(data, (d) => d.id)
      .join(
        (enter) => buildPin(enter, projection),
        (update) => update,
        (exit) => exit.remove()
      )
      .each(function (d) {
        this.style.setProperty("--pin-color", colorFor(d.id));
      });
  }

  function renderStats() {
    const total = byId.size || 1;
    const count = visited.size;
    statCount.textContent = String(count);
    statPct.textContent = `${Math.round((count / total) * 100)}%`;
    replayBtn.disabled = count === 0 || journeyPlaying;
    resetBtn.disabled = count === 0 || journeyPlaying;
  }

  function renderList() {
    const ordered = orderedVisited();
    visitedListEl.querySelectorAll(".visited-item").forEach((el) => el.remove());
    emptyState.hidden = ordered.length > 0;

    ordered.forEach((v, i) => {
      const li = document.createElement("li");
      li.className = "visited-item";
      li.dataset.id = v.id;
      const color = colorForStep(i, ordered.length);
      li.style.setProperty("--sw-color", color);
      li.innerHTML = `
        <span class="v-order">${i + 1}</span>
        <span class="swatch"></span>
        <span class="v-name">${escapeHtml(v.name)}</span>
        <button class="v-remove" type="button" aria-label="Remove ${escapeHtml(v.name)}">✕</button>
      `;
      li.querySelector(".v-remove").addEventListener("click", () => {
        if (journeyPlaying) return;
        const feature = byId.get(v.id);
        if (feature) toggleCountry(feature);
      });
      visitedListEl.appendChild(li);
    });
  }

  function showTooltip(event, d) {
    const rect = mapWrap.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const v = visited.get(d.id);
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
    tooltip.innerHTML = v
      ? `${escapeHtml(d.properties.name)}<br><span class="t-sub">planted ${new Date(v.ts).toLocaleDateString()}</span>`
      : `${escapeHtml(d.properties.name)}<br><span class="t-sub">not visited yet</span>`;
    tooltip.hidden = false;
  }

  function hideTooltip() {
    tooltip.hidden = true;
  }

  function findFeatureByQuery(query) {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    if (byName.has(q)) return byId.get(byName.get(q));
    for (const [name, id] of byName) {
      if (name.startsWith(q)) return byId.get(id);
    }
    return null;
  }

  searchAdd.addEventListener("click", () => {
    const feature = findFeatureByQuery(searchInput.value);
    if (!feature) return;
    if (!visited.has(feature.id)) toggleCountry(feature);
    searchInput.value = "";
    searchInput.blur();
  });

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      searchAdd.click();
    }
  });

  resetBtn.addEventListener("click", () => {
    if (visited.size === 0 || journeyPlaying) return;
    const ok = confirm("Clear every planted flag? This can't be undone.");
    if (!ok) return;
    visited.clear();
    saveVisited();
    renderAll();
  });

  replayBtn.addEventListener("click", () => {
    if (journeyPlaying) return;
    playJourney();
  });

  async function playJourney() {
    const ordered = orderedVisited();
    if (ordered.length === 0) return;
    journeyPlaying = true;
    replayBtn.disabled = true;
    resetBtn.disabled = true;
    replayBtn.textContent = "■ Playing…";

    for (let i = 0; i < ordered.length; i++) {
      const v = ordered[i];
      const feature = byId.get(v.id);
      const li = visitedListEl.querySelector(`.visited-item[data-id="${cssEscape(v.id)}"]`);
      const countryPath = svg.select(`path.country[data-id="${cssEscape(v.id)}"]`).node();
      const pin = svg.select(`g.pin[data-id="${cssEscape(v.id)}"]`).node();

      li?.classList.add("playing");
      li?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      countryPath?.classList.remove("pulse");
      pin?.classList.remove("pulse");
      // eslint-disable-next-line no-unused-expressions
      countryPath?.offsetWidth;
      countryPath?.classList.add("pulse");
      pin?.classList.add("pulse");

      await wait(1200);

      countryPath?.classList.remove("pulse");
      pin?.classList.remove("pulse");
      li?.classList.remove("playing");

      await wait(200);
    }

    journeyPlaying = false;
    replayBtn.textContent = "▶ Replay journey";
    renderStats();
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  init();
})();
