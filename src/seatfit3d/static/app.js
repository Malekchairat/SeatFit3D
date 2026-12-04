"use strict";

const element = id => document.getElementById(id);
const numeric = id => Number(element(id).value);
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });
const fmt = value => value == null ? "—" : nf.format(value);
const noiseUnit = { surface: "cm", joints: "cm", scale: "%", occlusion: "%" };
const measureNames = {
  knee_left: "Comment le genou gauche se plie", knee_right: "Comment le genou droit se plie",
  hip_left: "Comment la hanche gauche se plie", hip_right: "Comment la hanche droite se plie",
  trunk_forward: "Le buste penche vers l’écran", trunk_lateral: "Le buste penche sur le côté",
  knee_asymmetry: "Écart entre les deux genoux", hip_asymmetry: "Écart entre les deux hanches",
  shoulder_asymmetry: "Différence de hauteur des épaules", pelvis_asymmetry: "Différence de hauteur des hanches",
  thigh_left: "Longueur de la cuisse gauche", thigh_right: "Longueur de la cuisse droite",
  shin_left: "Longueur de la jambe gauche", shin_right: "Longueur de la jambe droite",
  stature: "Taille du modèle debout", waist: "Tour de taille", hips: "Tour de hanches", volume: "Volume approximatif du corps",
};
const plotOptions = { responsive: true, displaylogo: false, displayModeBar: false, scrollZoom: true };
const plotColors = { paper_bgcolor: "rgba(0,0,0,0)", plot_bgcolor: "rgba(0,0,0,0)", font: { color: "#d8d1df" } };
const state = { simulation: null, benchmark: null, imported: null, config: null };
let simulationTimer;
let simulationGeneration = 0;

async function request(path, data) {
  const response = await fetch(path, data === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const payload = await response.json();
  if (!response.ok) {
    const details = Array.isArray(payload.detail) ? payload.detail.map(item => item.msg).join(" ") : payload.detail;
    throw new Error(details || "Le calcul a échoué.");
  }
  return payload;
}

function inputs(container, labels, min, max, step, unit = "°") {
  return labels.map((text, index) => {
    const wrapper = document.createElement("div");
    wrapper.className = "range-control";
    const label = document.createElement("label");
    const id = `${container}-${index}`;
    label.htmlFor = id;
    label.textContent = text;
    const output = document.createElement("output");
    output.textContent = `0${unit}`;
    const input = document.createElement("input");
    Object.assign(input, { id, type: "range", min, max, step, value: "0", required: true });
    input.addEventListener("input", () => {
      output.textContent = `${fmt(numeric(id))}${unit}`;
      if (container === "pose-inputs") markCustomPose();
      scheduleSimulation();
    });
    wrapper.append(label, output, input);
    element(container).append(wrapper);
    return input;
  });
}

const poseInputs = inputs("pose-inputs", ["Hanche gauche", "Hanche droite", "Genou gauche", "Genou droit", "Buste vers l’avant", "Buste de côté", "Inclinaison de la tête"], -135, 135, 1);
poseInputs[6].min = "-45";
poseInputs[6].max = "45";
const shapeInputs = inputs("shape-inputs", ["Forme 1", "Forme 2", "Forme 3"], -3, 3, 0.1, "");

function markCustomPose() {
  document.querySelectorAll(".pose-chip").forEach(button => {
    button.classList.remove("is-selected");
    button.setAttribute("aria-pressed", "false");
  });
}

function scheduleSimulation() {
  if (!state.config) return;
  const generation = ++simulationGeneration;
  clearTimeout(simulationTimer);
  element("simulation-status").textContent = state.config.model
    ? "La scène se prépare…" : "Le personnage ajuste sa pose…";
  if (state.config.model) document.querySelector(".scene-card")?.classList.add("is-updating");
  simulationTimer = setTimeout(() => {
    if (generation !== simulationGeneration) return;
    if (state.config.model) {
      element("simulation-form").requestSubmit();
      return;
    }
    renderPreview().then(() => {
      if (generation === simulationGeneration) {
        element("simulation-status").textContent = "Aperçu actualisé. Les mesures réelles nécessitent un modèle.";
      }
    }).catch(error => {
      if (generation === simulationGeneration) element("simulation-status").textContent = error.message;
    });
  }, 280);
}

function table(id, headings, rows) {
  const result = document.createElement("table");
  const header = result.createTHead().insertRow();
  headings.forEach(label => {
    const cell = document.createElement("th");
    cell.textContent = label;
    cell.scope = "col";
    header.append(cell);
  });
  const tbody = result.createTBody();
  rows.forEach(fields => {
    const row = tbody.insertRow();
    fields.forEach(field => { row.insertCell().textContent = field; });
  });
  element(id).replaceChildren(result);
}

function meshTrace(mesh, reference = false) {
  return {
    type: "mesh3d", name: reference ? "Référence" : "Maillage", hoverinfo: "skip",
    x: mesh.vertices.map(v => v[0]), y: mesh.vertices.map(v => -v[2]), z: mesh.vertices.map(v => v[1]),
    i: mesh.faces.map(v => v[0]), j: mesh.faces.map(v => v[1]), k: mesh.faces.map(v => v[2]),
    color: reference ? "#f1be8c" : "#6ccfb3", opacity: reference ? 0.26 : 0.88,
    lighting: { ambient: 0.52, diffuse: 0.7, specular: 0.22, roughness: 0.45 },
    lightposition: { x: 3, y: -4, z: 5 },
  };
}

const avatarGeometry = window.SeatFitAvatarGeometry;

async function renderPreview() {
  const pose = poseInputs.map(input => numeric(input.id));
  const shape = shapeInputs.map(input => numeric(input.id));
  const avatar = avatarGeometry(pose, shape);
  const traces = [];
  if (element("reference").checked) {
    const reference = avatarGeometry(state.config.poses.upright, [0, 0, 0], true);
    traces.push(...reference.traces);
  }
  traces.push(...avatar.traces);
  if (element("skeleton").checked) {
    const edges = [[0, 1], [1, 2], [2, 3], [0, 4], [0, 5], [4, 6], [5, 7]];
    const lines = edges.flatMap(([start, end]) => [avatar.landmarks[start], avatar.landmarks[end], null]);
    traces.push({
      type: "scatter3d", mode: "lines+markers", name: "Repères du corps",
      x: lines.map(point => point?.[0] ?? null),
      y: lines.map(point => point?.[1] ?? null),
      z: lines.map(point => point?.[2] ?? null),
      marker: { color: "#facb9d", size: 3.2 },
      line: { color: "#facb9d", width: 4 },
      hoverinfo: "skip",
    });
  }
  const axis = {
    showbackground: true, backgroundcolor: "#192222", gridcolor: "#354643",
    showticklabels: false, zeroline: false, title: "",
  };
  await Plotly.react("sim-plot", traces, {
    ...plotColors,
    margin: { l: 0, r: 0, b: 0, t: 0 },
    showlegend: false,
    uirevision: "demonstration-camera",
    scene: {
      aspectmode: "data",
      dragmode: "orbit",
      xaxis: { ...axis, range: [-0.82, 0.4] },
      yaxis: { ...axis, range: [-0.42, 0.42] },
      zaxis: { ...axis, range: [0, 1.95] },
      camera: { eye: { x: 1.25, y: -1.95, z: 1 } },
    },
  }, plotOptions);
  const head = fmt(pose[6]);
  element("insight-copy").textContent = `Le personnage incline la tête de ${head}°. Fais glisser la caméra pour l’observer sous tous les angles.`;
}

function drawMesh(target, mesh, reference = null, showJoints = true) {
  const traces = [meshTrace(mesh)];
  if (reference) traces.unshift(meshTrace(reference, true));
  if (showJoints && mesh.joints) {
    const lines = mesh.edges.flatMap(([a, b]) => [mesh.joints[a], mesh.joints[b], null]);
    traces.push({
      type: "scatter3d", mode: "lines+markers", name: "Squelette",
      x: lines.map(v => v?.[0] ?? null), y: lines.map(v => v ? -v[2] : null), z: lines.map(v => v?.[1] ?? null),
      marker: { color: "#facb9d", size: 3.2 }, line: { color: "#facb9d", width: 4 }, hoverinfo: "name",
    });
  }
  const axis = { showbackground: true, backgroundcolor: "#192222", gridcolor: "#354643",
    showticklabels: false, zeroline: false, title: "" };
  return Plotly.react(target, traces, {
    ...plotColors, margin: { l: 0, r: 0, b: 0, t: 0 }, showlegend: false, uirevision: `${target}-camera`,
    transition: { duration: 360, easing: "cubic-in-out" },
    scene: { aspectmode: "data", dragmode: "orbit", xaxis: axis, yaxis: axis, zaxis: axis,
      camera: { eye: { x: 1.65, y: -2.2, z: 0.8 } } },
  }, plotOptions);
}

function download(name, rows) {
  if (!rows?.length) return;
  const headings = Object.keys(rows[0]);
  const cell = value => '"' + String(value ?? "").replaceAll('"', '""') + '"';
  const csv = [headings, ...rows.map(row => headings.map(key => row[key]))]
    .map(row => row.map(cell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function resetPose() {
  if (!state.config) return;
  state.config.poses[element("pose").value].forEach((value, index) => {
    poseInputs[index].value = value;
    poseInputs[index].parentElement.querySelector("output").textContent = `${fmt(value)}°`;
  });
  document.querySelectorAll(".pose-chip").forEach(button => {
    const selected = button.dataset.pose === element("pose").value;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

function updateLevel() {
  const kind = element("noise").value;
  element("level").max = state.config.limits[kind];
  element("level-value").textContent = fmt(numeric("level")) + " " + noiseUnit[kind];
}

function renderSimulation() {
  const data = state.simulation;
  if (!data) return state.config && !state.config.model ? renderPreview() : undefined;
  return drawMesh("sim-plot", data.geometry, element("reference").checked ? data.reference : null, element("skeleton").checked);
}

function showHighlights(rows) {
  const highlights = ["knee_left", "trunk_forward", "stature"].map(key => {
    const row = rows.find(item => item.id === key);
    const block = document.createElement("div");
    block.className = "panel highlight";
    const title = document.createElement("span");
    title.textContent = measureNames[key] || row.label;
    const value = document.createElement("strong");
    value.textContent = fmt(row.observed) + (row.observed === null ? "" : " " + row.unit);
    block.append(title, value);
    return block;
  });
  element("highlights").replaceChildren(...highlights);
  const knee = rows.find(row => row.id === "knee_left")?.observed;
  const trunk = rows.find(row => row.id === "trunk_forward")?.observed;
  const detail = [];
  if (knee != null) detail.push(`le genou gauche est à ${fmt(knee)}°`);
  if (trunk != null) detail.push(`le buste s’incline de ${fmt(trunk)}° vers l’avant`);
  const head = poseInputs[6] ? numeric(poseInputs[6].id) : null;
  if (head != null) detail.push(`la tête s’incline de ${fmt(head)}°`);
  element("insight-copy").textContent = detail.length
    ? `Dans cette pose, ${detail.join(" et ")}. Fais glisser les curseurs : le modèle suit ton geste.`
    : "La pose est affichée. Ajoute des articulations ou choisis un modèle complet pour voir les mesures.";
}

function bindForm(formId, statusId, action) {
  element(formId).addEventListener("submit", async event => {
    event.preventDefault();
    const status = element(statusId);
    const button = event.currentTarget.querySelector('button[type="submit"]');
    const generation = formId === "simulation-form" ? ++simulationGeneration : null;
    button.disabled = true;
    status.textContent = formId === "simulation-form" ? "Le mouvement prend vie…" : "On prépare l’expérience…";
    try {
      const message = await action(generation);
      if (generation === null || generation === simulationGeneration) status.textContent = message;
    } catch (error) {
      if (generation === null || generation === simulationGeneration) status.textContent = error.message;
    } finally {
      if (generation === null || generation === simulationGeneration) button.disabled = false;
      if (formId === "simulation-form" && generation === simulationGeneration) {
        document.querySelector(".scene-card")?.classList.remove("is-updating");
      }
    }
  });
}

bindForm("simulation-form", "simulation-status", async generation => {
  if (!state.config.model) {
    await renderPreview();
    return "Aperçu 3D actualisé. Ajoute un modèle SMPL pour calculer des mesures.";
  }
  const result = await request("/api/simulate", {
    pose: element("pose").value,
    custom: poseInputs.map(input => Number(input.value)),
    shape: shapeInputs.map(input => Number(input.value)),
    kind: element("noise").value, level: numeric("level"), seed: numeric("seed"),
  });
  if (generation !== simulationGeneration) return "";
  state.simulation = result;
  const rows = state.simulation.measures;
  table("sim-results", ["Ce qu’on observe", "Référence", "Maintenant", "Différence", "Unité"],
    rows.map(row => [measureNames[row.id] || row.label, fmt(row.reference), fmt(row.observed), fmt(row.delta), row.unit]));
  showHighlights(rows);
  element("sim-export").disabled = false;
  await renderSimulation();
  return "";
});

function drawBenchmark() {
  const data = state.benchmark;
  if (!data) return;
  const rows = data.rows.filter(row => row.id === element("metric").value);
  const unit = rows[0].unit;
  const names = ["Écart moyen", "Tendance de l’écart"];
  const errors = ["mae", "bias"].map((key, i) => ({
    type: "scatter", mode: "lines+markers", name: names[i], x: rows.map(row => row.level),
    y: rows.map(row => row[key]), line: { color: i === 0 ? "#8edcc2" : "#facb9d" },
  }));
  const availability = {
    type: "scatter", mode: "lines+markers", name: "Disponibilité", yaxis: "y2",
    x: rows.map(row => row.level),
    y: rows.map(row => row.references ? 100 * row.available / row.references : null),
    line: { color: "#b8abec", dash: "dot" },
  };
  return Plotly.react("bench-chart", [...errors, availability], {
    ...plotColors, margin: { l: 65, r: 72, b: 65, t: 20 }, legend: { orientation: "h", y: 1.12 },
    xaxis: { title: { text: "Intensité (" + noiseUnit[data.kind] + ")" }, gridcolor: "#354643" },
    yaxis: { title: { text: "Erreur (" + unit + ")" }, gridcolor: "#354643" },
    yaxis2: { title: { text: "Disponibilité (%)" }, overlaying: "y", side: "right", range: [-3, 103], showgrid: false },
  }, plotOptions);
}

bindForm("bench-form", "bench-status", async () => {
  const kind = element("bench-noise").value;
  state.benchmark = await request("/api/benchmark", { kind, trials: numeric("trials"), seed: numeric("bench-seed") });
  state.benchmark.kind = kind;
  const rows = state.benchmark.rows;
  const select = element("metric");
  const previous = select.value;
  select.replaceChildren(...[...new Map(rows.map(row => [row.id, measureNames[row.id] || row.label]))].map(([id, label]) => new Option(label, id)));
  select.value = previous || (kind === "joints" ? "knee_left" : "stature");
  select.disabled = false;
  element("bench-export").disabled = false;
  table("bench-results", ["Intensité", "Ce qu’on observe", "Écart moyen", "Tendance", "Calculable / références", "Unité"],
    rows.map(row => {
      const bias = row.bias == null ? "Non calculable" :
        `${row.bias > 0 ? "+" : ""}${fmt(row.bias)} ${row.unit}${row.bias > 0 ? " au-dessus" : row.bias < 0 ? " en dessous" : ""}`;
      return [fmt(row.level) + " " + noiseUnit[kind], measureNames[row.id] || row.label,
        fmt(row.mae), bias, row.available + " / " + row.references, row.unit];
    }));
  await drawBenchmark();
  return "";
});

function readMesh(file) {
  if (file.size > 10_000_000) throw new Error("Le fichier doit peser moins de 10 Mo.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(new Error("Impossible de lire le maillage."));
    reader.readAsDataURL(file);
  });
}

bindForm("import-form", "import-status", async () => {
  const file = element("mesh-file").files[0];
  const jointFile = element("joint-file").files[0];
  const joints = jointFile ? JSON.parse(await jointFile.text()) : null;
  state.imported = await request("/api/import", {
    file_type: file.name.split(".").pop().toLowerCase(), content: await readMesh(file),
    unit: element("mesh-unit").value, joints, canonical: element("canonical").checked,
  });
  const rows = state.imported.measures;
  table("import-results", ["Ce qu’on regarde", "Valeur", "Unité"],
    rows.map(row => [measureNames[row.id] || row.label, fmt(row.observed), row.unit]));
  element("import-export").disabled = false;
  await drawMesh("import-plot", state.imported.geometry);
  return rows.some(row => row.observed !== null) ? "" : "Modèle affiché. Ajoute ses repères ou précise qu’il est debout pour obtenir des mesures.";
});

function showView(viewName) {
  document.querySelectorAll("nav [data-view]").forEach(other => {
    const active = viewName === other.dataset.view;
    other.setAttribute("aria-pressed", String(active));
    const section = element(other.dataset.view);
    section.hidden = !active;
    if (active) {
      section.classList.remove("view-enter");
      requestAnimationFrame(() => section.classList.add("view-enter"));
    }
  });
  for (const graph of element(viewName).querySelectorAll(".js-plotly-plot")) Plotly.Plots.resize(graph);
}

document.querySelectorAll("nav [data-view]").forEach(button => button.addEventListener("click", () => showView(button.dataset.view)));
document.querySelectorAll("[data-open-view]").forEach(button => button.addEventListener("click", () => {
  showView(button.dataset.openView);
  element(button.dataset.openView).scrollIntoView({ behavior: "smooth", block: "start" });
}));

document.querySelectorAll(".pose-chip").forEach(button => button.addEventListener("click", () => {
  element("pose").value = button.dataset.pose;
  resetPose();
  scheduleSimulation();
}));
element("pose").addEventListener("change", () => {
  resetPose();
  scheduleSimulation();
});
document.querySelectorAll("[data-scroll]").forEach(button => button.addEventListener("click", () => {
  element(button.dataset.scroll).scrollIntoView({ behavior: "smooth", block: "start" });
}));
element("noise").addEventListener("change", updateLevel);
element("noise").addEventListener("change", scheduleSimulation);
element("level").addEventListener("input", () => { updateLevel(); scheduleSimulation(); });
element("seed").addEventListener("input", scheduleSimulation);
element("reference").addEventListener("change", renderSimulation);
element("skeleton").addEventListener("change", renderSimulation);
element("metric").addEventListener("change", drawBenchmark);
element("reset-camera").addEventListener("click", () => {
  if (state.simulation) Plotly.relayout("sim-plot", { "scene.camera": { eye: { x: 1.65, y: -2.2, z: 0.8 } } });
  else if (!state.config?.model) Plotly.relayout("sim-plot", { "scene.camera": { eye: { x: 1.25, y: -1.95, z: 1 } } });
});
element("sim-export").addEventListener("click", () => download("seatfit3d-mesures.csv", state.simulation?.measures));
element("bench-export").addEventListener("click", () => download("seatfit3d-robustesse.csv", state.benchmark?.rows));
element("import-export").addEventListener("click", () => download("seatfit3d-import.csv", state.imported?.measures));

request("/api/status").then(config => {
  state.config = config;
  const hasModel = Boolean(config.model);
  element("model-status").innerHTML = `<span class="status-orb"></span>${hasModel ? " MODÈLE PRÊT" : " APERÇU 3D"}`;
  element("model-empty-state").hidden = true;
  [element("pose"), ...poseInputs, ...shapeInputs, element("skeleton"), element("reference"),
    element("reset-camera"), element("simulation-form").querySelector('button[type="submit"]')]
    .forEach(control => { control.disabled = false; });
  [element("noise"), element("level"), element("seed")].forEach(control => {
    control.disabled = !hasModel;
  });
  document.querySelector(".scene-kicker").textContent = hasModel ? "ESPACE DE SIMULATION" : "PERSONNAGE 3D DE DÉMONSTRATION";
  element("scene-state").textContent = hasModel ? "SIMULATION EN DIRECT" : "APERÇU INTERACTIF";
  element("seed-hint").hidden = hasModel;
  element("bench-form").querySelector('button[type="submit"]').disabled = !hasModel;
  element("bench-status").textContent = hasModel ? "" : "L’expérience de fiabilité attend un modèle de référence.";
  resetPose();
  updateLevel();
  if (hasModel) {
    element("simulation-form").requestSubmit();
  } else {
    element("simulation-status").textContent = "Explore la figurine 3D et incline sa tête avec les curseurs.";
    element("insight-copy").textContent = "Un personnage de démonstration est prêt. Essaie les poses, incline sa tête et tourne la caméra.";
    renderPreview();
  }
}).catch(error => { element("model-status").textContent = error.message; });
