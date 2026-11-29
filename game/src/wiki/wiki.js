import "../styles/wiki.css";
import { WIKI_CATEGORY_ORDER, WIKI_ENTRIES } from "./entries.js";
import { WikiViewer } from "./WikiViewer.js";

const $ = (id) => document.getElementById(id);

function formatMeters(value) {
  return value < 1 ? `${(value * 100).toFixed(1)} cm` : `${value.toFixed(2)} m`;
}

function buildList(onSelect) {
  const list = $("wiki-list");
  const buttons = new Map();
  for (const category of WIKI_CATEGORY_ORDER) {
    const entries = WIKI_ENTRIES.filter((entry) => entry.category === category.key);
    if (!entries.length) continue;
    const group = document.createElement("section");
    group.className = "wiki-group";
    const heading = document.createElement("h2");
    heading.textContent = `${category.label} · ${entries.length}`;
    group.append(heading);
    for (const entry of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "wiki-item";
      button.dataset.id = entry.id;
      button.innerHTML = `<strong></strong><small></small>`;
      button.querySelector("strong").textContent = entry.name;
      button.querySelector("small").textContent = formatMeters(entry.meters);
      button.addEventListener("click", () => onSelect(entry.id));
      group.append(button);
      buttons.set(entry.id, button);
    }
    list.append(group);
  }
  return buttons;
}

function toggleButton(id, apply) {
  const button = $(id);
  button.addEventListener("click", () => {
    const on = !button.classList.contains("is-on");
    button.classList.toggle("is-on", on);
    button.setAttribute("aria-pressed", String(on));
    apply(on);
  });
}

function start() {
  const canvas = $("wiki-canvas");
  let viewer;
  try {
    viewer = new WikiViewer(canvas);
  } catch (error) {
    console.error("A 3D nézet nem indítható.", error);
    $("wiki-status").textContent = "A 3D nézet nem érhető el ezen az eszközön.";
    return;
  }

  const status = $("wiki-status");
  const clipSelect = $("wiki-clip");
  const clipField = $("wiki-clip-field");
  let buttons;

  async function select(id, { updateHash = true } = {}) {
    const entry = WIKI_ENTRIES.find((candidate) => candidate.id === id) ?? WIKI_ENTRIES[0];
    buttons.forEach((button, key) => {
      button.classList.toggle("is-active", key === entry.id);
      button.setAttribute("aria-current", String(key === entry.id));
    });
    if (updateHash) history.replaceState(null, "", `#${entry.id}`);
    $("wiki-category").textContent = entry.categoryLabel.toUpperCase();
    $("wiki-name").textContent = entry.name;
    $("wiki-note").textContent = entry.note;
    $("wiki-value").textContent = entry.value !== undefined ? `${entry.value} coin` : entry.price !== undefined ? `${entry.price} coin (bolt)` : "—";
    $("wiki-size").textContent = `${formatMeters(entry.meters)} (leghosszabb oldal)`;
    $("wiki-scale").textContent = `${(entry.meters / 1.1).toFixed(2)}× macska`;
    status.textContent = "Betöltés…";
    try {
      const info = await viewer.show(entry);
      if (!info) return;
      $("wiki-tris").textContent = info.triangles.toLocaleString("hu-HU");
      $("wiki-dims").textContent = `${formatMeters(info.size.x)} × ${formatMeters(info.size.y)} × ${formatMeters(info.size.z)}`;
      clipSelect.replaceChildren(...info.clips.map((name) => new Option(name, name)));
      clipField.hidden = info.clips.length === 0;
      status.textContent = info.clips.length ? `Animáció: ${info.clips[0]}` : "Statikus modell";
    } catch (error) {
      console.error(`Nem sikerült betölteni: ${entry.name}`, error);
      status.textContent = `Nem sikerült betölteni: ${entry.name}`;
    }
  }

  buttons = buildList((id) => select(id));
  clipSelect.addEventListener("change", () => viewer.playClip(clipSelect.value));
  toggleButton("wiki-turntable", (on) => viewer.setTurntable(on));
  toggleButton("wiki-grid", (on) => viewer.setGrid(on));
  toggleButton("wiki-cat", (on) => viewer.setCatScale(on));
  toggleButton("wiki-wire", (on) => viewer.setWireframe(on));
  toggleButton("wiki-pause", (on) => viewer.setPaused(!on));
  $("wiki-reset").addEventListener("click", () => viewer.resetView());

  const fromHash = () => select(location.hash.slice(1), { updateHash: false });
  window.addEventListener("hashchange", fromHash);
  fromHash();

  // Warm the cache in the background so later clicks are instant; the visible model is already loading.
  const idle = window.requestIdleCallback ?? ((callback) => setTimeout(callback, 800));
  idle(() => WIKI_ENTRIES.forEach((entry) => viewer.load(entry).catch(() => {})));
}

start();
