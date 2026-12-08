"use strict";
/*
 * Mapa de calor de ruido percibido y concentración en la ESCOM.
 * Todas las cifras vienen de datos_zonas.json (generado por analisis_estadistico.py).
 */

// ---------------------------------------------------------------------------
// Zonas del mapa (píxeles de mapa_escom.webp, 1295 x 524)
// ---------------------------------------------------------------------------
const ZONAS_MAPA = [
  { id: "gobierno", nombre: "Biblioteca", detalle: "Edificio de Gobierno", datos: "biblioteca", tipo: "directo", forma: "rect", r: [222, 144, 186, 156] },
  { id: "ed1", nombre: "Edificio 1", datos: "salones", tipo: "agregado", forma: "rect", r: [438, 318, 290, 102] },
  { id: "ed2", nombre: "Edificio 2", datos: "salones", tipo: "agregado", forma: "rect", r: [438, 47, 290, 103] },
  { id: "ed3", nombre: "Edificio 3", datos: "salones", tipo: "agregado", forma: "rect", r: [737, 318, 291, 102] },
  { id: "ed4", nombre: "Edificio 4", datos: "salones", tipo: "agregado", forma: "rect", r: [737, 47, 291, 103] },
  { id: "ed5", nombre: "Edificio 5", datos: "salones", tipo: "agregado", forma: "rect", r: [956, 144, 300, 158] },
  { id: "lab", nombre: "Laboratorios", datos: "salones", tipo: "agregado", forma: "rect", r: [652, 164, 300, 115] },
  { id: "cafeteria", nombre: "Cafetería", datos: "cafeteria", tipo: "directo", forma: "rect", r: [1149, 416, 107, 80] },
  { id: "estudio", nombre: "Área de estudio", datos: "cafeteria", tipo: "extrapolado", forma: "rect", r: [82, 318, 291, 80] },
  { id: "comun4", nombre: "Zona común (Ed. 4)", datos: "cafeteria", tipo: "extrapolado", forma: "elipse", r: [1140, 92, 100, 42] },
  { id: "auditorio", nombre: "Auditorio", datos: null, tipo: "sin-datos", forma: "rect", r: [103, 172, 119, 102] },
  { id: "explanada", nombre: "Explanada", datos: null, tipo: "sin-datos", forma: "rect", r: [430, 160, 205, 140] },
  { id: "dep-izq", nombre: "Área Deportiva", datos: null, tipo: "sin-datos", forma: "rect", r: [43, 417, 277, 80] },
  { id: "dep-der", nombre: "Área Deportiva", datos: null, tipo: "sin-datos", forma: "rect", r: [1068, 316, 140, 84] },
  { id: "barra", nombre: "Barra de Café", datos: null, tipo: "sin-datos", forma: "rect", r: [336, 417, 42, 72] },
];
const ZONAS_ENCUESTA = [
  { clave: "biblioteca", titulo: "Biblioteca", mapa: "gobierno" },
  { clave: "salones", titulo: "Salones", mapa: null },
  { clave: "cafeteria", titulo: "Cafetería", mapa: "cafeteria" },
];

const ESTADO = {
  verde: { icono: "✓", etiqueta: "Recomendable para estudiar" },
  amarillo: { icono: "!", etiqueta: "Con precaución" },
  rojo: { icono: "✕", etiqueta: "No recomendable para estudiar" },
  "sin-datos": { icono: "?", etiqueta: "Sin datos" },
};
// Paletas de 5 colores (4 -> 20), una distinta por variable.
// Ruido: azul (silencio) -> verde -> amarillo -> naranja -> rojo (mucho ruido).
// Concentración: rosa claro (poca) -> morado profundo (mucha).
const RAMPAS = {
  ruido: ["#2166ac", "#1fa774", "#f2d50f", "#f47c20", "#c8102e"],
  concentracion: ["#fbd3e9", "#e08fd0", "#b05bc8", "#7232b0", "#3d0f7a"],
};
// Cada color se ancla a un punto de la escala 4-20 (los cortes 9.5 y 14.5 son los del estudio),
// para que la diferencia entre zonas se vea con claridad.
const PARADAS = [7.5, 9.5, 12, 14.5, 16.5];
const PUNTO_NIVEL = { Bajo: 6.5, Medio: 12, Alto: 17.5 }; // centro de cada nivel, para colorear categorías
// Niveles del estudio (Bajo 4-9, Medio 10-14, Alto 15-20); a la media se le aplican los cortes 9.5 y 14.5.
const NIVELES = [["Bajo", "4–9", 4, 9.5], ["Medio", "10–14", 9.5, 14.5], ["Alto", "15–20", 14.5, 20]];
const VAR_TXT = {
  ruido: { titulo: "Ruido percibido", sentido: "más alto = más ruido", corto: "Ruido" },
  concentracion: { titulo: "Concentración", sentido: "más alto = mejor", corto: "Concentración" },
};
const C_TURNO = { matutino: "#257de0", vespertino: "#00b894" };
const SVG_NS = "http://www.w3.org/2000/svg";
const estado = { datos: null, variable: "ruido", turno: "todos", seleccion: null };

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
const fmt = (v, d = 1) => Number(v).toFixed(d);
const pct = (p, d = 0) => `${(p * 100).toFixed(d)} %`;
const firmado = (v, d = 3) => (v < 0 ? "−" : "") + fmt(Math.abs(v), d);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function colorEn(rampa, v) {
  const t = Math.max(0, Math.min(1, (v - 4) / 16)) * (rampa.length - 1);
  const i = Math.min(Math.floor(t), rampa.length - 2), f = t - i;
  const a = hexRgb(rampa[i]), b = hexRgb(rampa[i + 1]);
  return `rgb(${a.map((c, k) => Math.round(c + (b[k] - c) * f)).join(",")})`;
}
function colorVar(v, variable = estado.variable) {
  const r = RAMPAS[variable], P = PARADAS;
  if (v <= P[0]) return colorEn([r[0], r[0]], 4);
  if (v >= P[4]) return colorEn([r[4], r[4]], 4);
  const i = P.findIndex((p, k) => v >= p && v <= P[k + 1]);
  return colorEn([r[i], r[i + 1]], 4 + ((v - P[i]) / (P[i + 1] - P[i])) * 16);
}
const gradienteCss = (variable) =>
  `linear-gradient(90deg,${RAMPAS[variable].map((c, i) => `${c} ${(((PARADAS[i] - 4) / 16) * 100).toFixed(1)}%`).join(",")})`;
const colorNivel = (n, variable = estado.variable) => colorEn(RAMPAS[variable], PUNTO_NIVEL[n]);
function tinta(rgb) { // texto legible sobre un color "rgb(r,g,b)"
  const [r, g, b] = rgb.match(/\d+/g).map(Number);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#191919" : "#ffffff";
}
function el(tag, attrs = {}, padre) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (padre) padre.appendChild(n);
  return n;
}
const grupo = (clave, turno = estado.turno) => estado.datos.zonas[clave].grupos[turno];
const semaforoDe = (z) => (z.datos ? grupo(z.datos).semaforo : "sin-datos");

// ---------------------------------------------------------------------------
// Tooltip compartido (mapa y gráficas: cualquier elemento con data-tip)
// ---------------------------------------------------------------------------
const tip = () => document.getElementById("tooltip");
function moverTip(e) {
  const t = tip();
  const x = Math.min(e.clientX + 14, window.innerWidth - t.offsetWidth - 8);
  const y = e.clientY + 18 + t.offsetHeight > window.innerHeight ? e.clientY - t.offsetHeight - 12 : e.clientY + 18;
  t.style.left = `${Math.max(8, x)}px`;
  t.style.top = `${y}px`;
}
function iniciarTooltips() {
  document.addEventListener("pointerover", (e) => {
    const n = e.target.closest("[data-tip]");
    if (!n) return;
    tip().innerHTML = n.getAttribute("data-tip");
    tip().hidden = false;
    moverTip(e);
  });
  document.addEventListener("pointermove", (e) => { if (!tip().hidden) moverTip(e); });
  document.addEventListener("pointerout", (e) => {
    const n = e.target.closest("[data-tip]");
    if (n && !n.contains(e.relatedTarget)) tip().hidden = true;
  });
  window.addEventListener("scroll", () => (tip().hidden = true), { passive: true });
}

// ---------------------------------------------------------------------------
// Mapa de calor
// ---------------------------------------------------------------------------
function construirMapa() {
  const svg = document.getElementById("capa");
  prepararCalor();
  const capaZonas = el("g", {}, svg);
  for (const z of ZONAS_MAPA) {
    const g = el("g", { class: "zona", tabindex: 0, role: "button", "data-id": z.id }, capaZonas);
    if (z.forma === "rect") {
      el("rect", { class: "borde", x: z.r[0], y: z.r[1], width: z.r[2], height: z.r[3], rx: 5 }, g);
      z.pos = [z.r[0] + z.r[2] - 18, z.r[1] + 18];
    } else {
      el("ellipse", { class: "borde", cx: z.r[0], cy: z.r[1], rx: z.r[2], ry: z.r[3] }, g);
      z.pos = [z.r[0] + z.r[2] - 26, z.r[1]];
    }
    if (z.datos) {
      const ins = el("g", { class: "insignia", "aria-hidden": "true" }, g);
      el("circle", { cx: z.pos[0], cy: z.pos[1], r: 14 }, ins);
      el("text", { x: z.pos[0], y: z.pos[1] + 1 }, ins);
    }
    z.g = g;
    g.addEventListener("click", () => seleccionar({ tipo: "mapa", id: z.id }));
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); seleccionar({ tipo: "mapa", id: z.id }); }
    });
  }
}

// Campo de calor: cada píxel toma el valor de las zonas con datos, ponderado por
// la inversa de la distancia al edificio (dentro de una zona = su valor exacto).
// Entre zonas el color es solo una transición visual, no una medición.
const CALOR = { esc: 5, ancho: 0, alto: 0, claves: [], pesos: null, actual: null, anim: 0 };
function distanciaA(z, x, y) {
  if (z.forma === "rect") {
    const dx = Math.max(z.r[0] - x, 0, x - (z.r[0] + z.r[2]));
    const dy = Math.max(z.r[1] - y, 0, y - (z.r[1] + z.r[3]));
    return Math.hypot(dx, dy);
  }
  const [cx, cy, rx, ry] = z.r;
  return Math.max(0, Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);
}
function prepararCalor() {
  const cv = document.getElementById("capa-calor");
  CALOR.ancho = cv.width = Math.ceil(1295 / CALOR.esc);
  CALOR.alto = cv.height = Math.ceil(524 / CALOR.esc);
  CALOR.claves = [...new Set(ZONAS_MAPA.filter((z) => z.datos).map((z) => z.datos))];
  const k = CALOR.claves.length, n = CALOR.ancho * CALOR.alto;
  CALOR.pesos = new Float32Array(n * k);
  for (let j = 0; j < CALOR.alto; j++) for (let i = 0; i < CALOR.ancho; i++) {
    const x = (i + 0.5) * CALOR.esc, y = (j + 0.5) * CALOR.esc, p = j * CALOR.ancho + i;
    let suma = 0;
    CALOR.claves.forEach((clave, c) => {
      const d = Math.min(...ZONAS_MAPA.filter((z) => z.datos === clave).map((z) => distanciaA(z, x, y)));
      const w = 1 / Math.pow(d + 2, 3.2);
      CALOR.pesos[p * k + c] = w; suma += w;
    });
    for (let c = 0; c < k; c++) CALOR.pesos[p * k + c] /= suma;
  }
}
function pintarCalor(vals) {
  const cv = document.getElementById("capa-calor"), ctx = cv.getContext("2d");
  const img = ctx.createImageData(CALOR.ancho, CALOR.alto), k = CALOR.claves.length;
  const lut = [];
  for (let t = 0; t <= 160; t++) lut.push(colorVar(4 + t / 10).match(/\d+/g).map(Number));
  for (let p = 0; p < CALOR.ancho * CALOR.alto; p++) {
    let v = 0;
    for (let c = 0; c < k; c++) v += CALOR.pesos[p * k + c] * vals[c];
    const col = lut[Math.max(0, Math.min(160, Math.round((v - 4) * 10)))];
    img.data[p * 4] = col[0]; img.data[p * 4 + 1] = col[1]; img.data[p * 4 + 2] = col[2]; img.data[p * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
function animarCalor() {
  const destino = CALOR.claves.map((c) => grupo(c)[estado.variable].media);
  const desde = CALOR.actual || destino.map(() => 12);
  const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t0 = performance.now(), dur = reducido ? 0 : 650;
  cancelAnimationFrame(CALOR.anim);
  const paso = (t) => {
    const u = dur ? Math.min(1, (t - t0) / dur) : 1, e = 1 - Math.pow(1 - u, 3);
    CALOR.actual = desde.map((a, i) => a + (destino[i] - a) * e);
    pintarCalor(CALOR.actual);
    if (u < 1) CALOR.anim = requestAnimationFrame(paso);
  };
  CALOR.anim = requestAnimationFrame(paso);
}

function seleccionada(z) {
  const s = estado.seleccion;
  if (!s) return false;
  return s.tipo === "mapa" ? s.id === z.id : (z.datos === s.clave && z.tipo !== "extrapolado");
}

function actualizarMapa() {
  const v = estado.variable;
  for (const z of ZONAS_MAPA) {
    const s = semaforoDe(z);
    const clases = ["zona", s];
    if (z.tipo === "extrapolado") clases.push("extrapolada");
    if (seleccionada(z)) clases.push("seleccionada");
    z.g.setAttribute("class", clases.join(" "));
    let tipTxt = `<b>${esc(z.nombre)}</b>`;
    if (z.datos) {
      const g = grupo(z.datos);
      const val = g[v].media;
      const ins = z.g.querySelector(".insignia");
      ins.setAttribute("class", `insignia ${s}`);
      ins.querySelector("text").textContent = ESTADO[s].icono;
      tipTxt += `<br>${VAR_TXT[v].corto}: ${fmt(val)} / 20<br>${ESTADO[s].icono} ${ESTADO[s].etiqueta}`;
      if (z.tipo === "extrapolado") tipTxt += "<br><i>Dato de la Cafetería (no encuestada)</i>";
      if (z.tipo === "agregado") tipTxt += "<br><i>Dato general de salones</i>";
    } else {
      tipTxt += "<br>Sin datos de la encuesta";
    }
    z.g.setAttribute("data-tip", tipTxt);
    z.g.setAttribute("aria-label", `${z.nombre}: ${ESTADO[s].etiqueta}`);
    z.g.setAttribute("aria-pressed", String(seleccionada(z)));
  }
  animarCalor();
  // Barra de color
  document.getElementById("barra-color").innerHTML =
    `<div class="titulo-barra">${VAR_TXT[v].titulo} <span>(${VAR_TXT[v].sentido} · percepción, no decibeles)</span></div>
     <div class="gradiente" style="background:${gradienteCss(v)}"></div>
     <div class="marcas"><span>4</span><span>Bajo</span><span>9</span><span>Medio</span><span>14</span><span>Alto</span><span>20</span></div>
     <p class="nota-calor">Los datos están en las zonas con insignia; entre ellas el color es solo una transición visual.</p>`;
}

// ---------------------------------------------------------------------------
// Panel (compacto)
// ---------------------------------------------------------------------------
function medidor(v, variable) {
  // Barra 4-20 dividida en los niveles del estudio, IC 95 % y marcador de la media.
  const W = 140, x = (u) => 4 + ((u - 4) / 16) * (W - 8);
  return `<svg viewBox="0 0 ${W} 22" aria-hidden="true">
    <defs><linearGradient id="gr-${variable}">${RAMPAS[variable].map((c, i) => `<stop offset="${(PARADAS[i] - 4) / 16}" stop-color="${c}"/>`).join("")}</linearGradient></defs>
    <rect x="${x(4)}" y="8" width="${x(20) - x(4)}" height="6" rx="3" fill="url(#gr-${variable})"/>
    <rect x="${x(v.ic95[0])}" y="4" width="${Math.max(2, x(v.ic95[1]) - x(v.ic95[0]))}" height="14" rx="3" fill="none" stroke="#191919" stroke-width="1.2"/>
    <circle cx="${x(v.media)}" cy="11" r="5" fill="#191919" stroke="#fff" stroke-width="1.5"/>
  </svg>`;
}

function barraNiveles(dist, variable, W = 290) {
  const cols = ["Bajo", "Medio", "Alto"].map((n) => colorNivel(n, variable));
  let x = 0, s = `<svg viewBox="0 0 ${W} 30" role="img" aria-label="Distribución por nivel">`;
  ["Bajo", "Medio", "Alto"].forEach((n, i) => {
    const w = dist[n] * W;
    if (w > 0) {
      s += `<rect class="marca" x="${x}" y="0" width="${Math.max(0, w - 2)}" height="30" rx="4" fill="${cols[i]}" data-tip="<b>${n}</b>: ${pct(dist[n], 1)}"/>`;
      if (dist[n] >= 0.12) s += `<text x="${x + w / 2}" y="19.5" text-anchor="middle" style="fill:${tinta(cols[i])};font-size:11.5px;font-weight:600;pointer-events:none">${pct(dist[n])}</text>`;
    }
    x += w;
  });
  return s + "</svg>";
}

function renderPanel() {
  const panel = document.getElementById("panel");
  const sel = estado.seleccion;
  const v = estado.variable;
  if (!sel) {
    const orden = ZONAS_ENCUESTA.map((z) => ({ ...z, g: grupo(z.clave) }))
      .sort((a, b) => b.g.concentracion.media - a.g.concentracion.media);
    panel.innerHTML = `<div class="vacio"><h2 style="color:var(--texto)">Toca una zona</h2>
      <p style="margin:.3rem 0 0">Mejores lugares para concentrarse:</p>
      <ol class="ranking">${orden.map((z) => `<li><button type="button" data-clave="${z.clave}">
        <span class="ins ${z.g.semaforo}" aria-hidden="true">${ESTADO[z.g.semaforo].icono}</span>${z.titulo}
        <span class="val">${fmt(z.g[v].media)}</span></button></li>`).join("")}</ol>
      <p class="nota">Valor = ${VAR_TXT[v].titulo.toLowerCase()} medio (4–20).</p></div>`;
    panel.querySelectorAll("[data-clave]").forEach((b) => b.addEventListener("click", () => seleccionar({ tipo: "encuesta", clave: b.dataset.clave })));
    return;
  }
  let zona;
  if (sel.tipo === "mapa") zona = ZONAS_MAPA.find((z) => z.id === sel.id);
  else { const ze = ZONAS_ENCUESTA.find((z) => z.clave === sel.clave); zona = { nombre: ze.titulo, datos: ze.clave, tipo: "directo" }; }

  const cerrar = `<button type="button" class="cerrar" aria-label="Cerrar" style="float:right;border:0;background:none;font-size:1.2rem;cursor:pointer;color:var(--texto-2)">×</button>`;
  if (!zona.datos) {
    panel.innerHTML = `${cerrar}<h2>${esc(zona.nombre)}</h2>
      <div class="chip sin-datos"><span class="ic" aria-hidden="true">?</span>No evaluada en la encuesta</div>`;
  } else {
    const g = grupo(zona.datos), s = g.semaforo;
    let tag = "";
    if (zona.detalle) tag = `<span class="etiqueta-dato">${esc(zona.detalle)}</span>`;
    if (zona.tipo === "agregado") tag = `<span class="etiqueta-dato">Dato general de salones</span>`;
    if (zona.tipo === "extrapolado") tag = `<span class="etiqueta-dato extra">Dato de la Cafetería · zona no encuestada</span>`;
    const resumen = `${pct(g.ruido_alto.p)} percibe ruido alto`;
    panel.innerHTML = `${cerrar}<h2>${esc(zona.nombre)}</h2>${tag}
      <div class="chip ${s}"><span class="ic" aria-hidden="true">${ESTADO[s].icono}</span><span>${ESTADO[s].etiqueta}<small>${resumen}</small></span></div>
      <div class="kpi-par">
        ${["ruido", "concentracion"].map((k) => `<div class="kpi" data-tip="<b>${VAR_TXT[k].titulo}</b><br>Media ${fmt(g[k].media, 2)}<br>IC 95 %: [${fmt(g[k].ic95[0], 2)}, ${fmt(g[k].ic95[1], 2)}]">
          <div class="etq">${VAR_TXT[k].corto}</div>
          <div class="num">${fmt(g[k].media)}<small> / 20</small></div>${medidor(g[k], k)}</div>`).join("")}
      </div>
      <div class="sub">${v === "ruido" ? "Cómo perciben el ruido" : "Cómo se concentran"}</div>
      ${barraNiveles(v === "ruido" ? g.niveles_ruido : g.niveles_concentracion, v)}
      <p class="nota">n = ${g.n} · ${estado.turno === "todos" ? "todos los turnos" : "turno " + estado.turno} · recuadro = IC 95 %</p>`;
  }
  panel.querySelector(".cerrar").addEventListener("click", () => seleccionar(null));
}

// ---------------------------------------------------------------------------
// Gráficas
// ---------------------------------------------------------------------------
function graficaMedias(variable) {
  const W = 460, izq = 86, der = 44, fila = 40, arriba = 26;
  const x = (u) => izq + ((u - 4) / 16) * (W - izq - der);
  const H = arriba + fila * 3 + 22;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${VAR_TXT[variable].titulo}: media e IC 95 % por zona">`;
  s += `<text class="sub-titulo" x="0" y="12">${VAR_TXT[variable].titulo} <tspan style="font-weight:400;fill:#62666c">(${VAR_TXT[variable].sentido})</tspan></text>`;
  for (const u of [4, 8, 12, 16, 20]) {
    s += `<line class="rejilla" x1="${x(u)}" x2="${x(u)}" y1="${arriba}" y2="${arriba + fila * 3}"/><text x="${x(u)}" y="${H - 4}" text-anchor="middle">${u}</text>`;
  }
  ZONAS_ENCUESTA.forEach((z, i) => {
    const g = grupo(z.clave), v = g[variable], y = arriba + fila * i + fila / 2;
    const c = colorVar(v.media, variable);
    s += `<text class="etq-fila" x="${izq - 10}" y="${y + 4}" text-anchor="end">${z.titulo}</text>`;
    s += `<g class="marca" data-tip="<b>${z.titulo}</b><br>Media ${fmt(v.media, 2)}<br>IC 95 %: [${fmt(v.ic95[0], 2)}, ${fmt(v.ic95[1], 2)}]<br>n = ${g.n}">
      <rect x="${x(4)}" y="${y - 14}" width="${x(20) - x(4)}" height="28" fill="transparent"/>
      <line x1="${x(v.ic95[0])}" x2="${x(v.ic95[1])}" y1="${y}" y2="${y}" stroke="#191919" stroke-width="2"/>
      <circle cx="${x(v.media)}" cy="${y}" r="9" fill="${c}" stroke="#191919" stroke-width="1.5"/></g>`;
    s += `<text class="valor" x="${x(20) + 8}" y="${y + 4}">${fmt(v.media)}</text>`;
  });
  return s + "</svg>";
}

function graficaNiveles() {
  const v = estado.variable, cols = ["Bajo", "Medio", "Alto"].map((n) => colorNivel(n, v));
  const W = 460, izq = 86, fila = 38, H = fila * 3;
  const ancho = W - izq;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Distribución de niveles por zona">`;
  ZONAS_ENCUESTA.forEach((z, i) => {
    const g = grupo(z.clave), dist = v === "ruido" ? g.niveles_ruido : g.niveles_concentracion, y = i * fila + 5;
    s += `<text class="etq-fila" x="${izq - 10}" y="${y + 18}" text-anchor="end">${z.titulo}</text>`;
    let x = izq;
    ["Bajo", "Medio", "Alto"].forEach((n, k) => {
      const w = dist[n] * ancho;
      if (w > 0) {
        s += `<rect class="marca" x="${x}" y="${y}" width="${Math.max(0, w - 2)}" height="26" rx="4" fill="${cols[k]}"
          data-tip="<b>${z.titulo} · ${n}</b><br>${pct(dist[n], 1)} de ${g.n} respuestas"/>`;
        if (dist[n] >= 0.1) s += `<text x="${x + w / 2}" y="${y + 17.5}" text-anchor="middle" style="fill:${tinta(cols[k])};font-weight:600;pointer-events:none">${pct(dist[n])}</text>`;
      }
      x += w;
    });
  });
  s += "</svg>";
  s += `<div class="leyenda-g">${["Bajo (4–9)", "Medio (10–14)", "Alto (15–20)"].map((n, k) => `<span><i style="background:${cols[k]}"></i>${n}</span>`).join("")}</div>`;
  return s;
}

function graficaTurnos() {
  const v = estado.variable;
  const W = 460, izq = 86, der = 40, fila = 40, arriba = 6;
  const x = (u) => izq + ((u - 4) / 16) * (W - izq - der);
  const H = arriba + fila * 3 + 22;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${VAR_TXT[v].titulo} por turno y zona">`;
  for (const u of [4, 8, 12, 16, 20]) s += `<line class="rejilla" x1="${x(u)}" x2="${x(u)}" y1="${arriba}" y2="${arriba + fila * 3}"/><text x="${x(u)}" y="${H - 4}" text-anchor="middle">${u}</text>`;
  ZONAS_ENCUESTA.forEach((z, i) => {
    const m = grupo(z.clave, "matutino")[v], ve = grupo(z.clave, "vespertino")[v], y = arriba + fila * i + fila / 2;
    s += `<text class="etq-fila" x="${izq - 10}" y="${y + 4}" text-anchor="end">${z.titulo}</text>`;
    s += `<line x1="${x(m.media)}" x2="${x(ve.media)}" y1="${y}" y2="${y}" stroke="#c2c2c2" stroke-width="3"/>`;
    for (const [t, d] of [["matutino", m], ["vespertino", ve]]) {
      s += `<circle class="marca" cx="${x(d.media)}" cy="${y}" r="8" fill="${C_TURNO[t]}" stroke="#fff" stroke-width="2"
        data-tip="<b>${z.titulo} · ${t}</b><br>Media ${fmt(d.media, 2)}<br>IC 95 %: [${fmt(d.ic95[0], 2)}, ${fmt(d.ic95[1], 2)}]<br>n = ${grupo(z.clave, t).n}"/>`;
    }
  });
  s += "</svg>";
  s += `<div class="leyenda-g"><span><i style="background:${C_TURNO.matutino};border-radius:50%"></i>Matutino</span><span><i style="background:${C_TURNO.vespertino};border-radius:50%"></i>Vespertino</span></div>`;
  return s;
}

function graficaConjunta() {
  const c = estado.datos.global.conjunta, n = estado.datos.meta.n_total;
  const azul = ["#eff3ff", "#bdd7e7", "#6baed6", "#3182bd", "#08519c"];
  const W = 460, izq = 92, arriba = 22, cw = (W - izq - 10) / 3, ch = 44;
  const fmax = Math.max(...c.f.flat());
  let s = `<svg viewBox="0 0 ${W} ${arriba + ch * 3 + 40}" role="img" aria-label="Distribución conjunta de niveles de ruido y concentración">`;
  s += `<text x="${izq + cw * 1.5}" y="12" text-anchor="middle" class="sub-titulo">Concentración →</text>`;
  c.niveles.forEach((ny, j) => (s += `<text x="${izq + cw * j + cw / 2}" y="${arriba + ch * 3 + 16}" text-anchor="middle">${ny}</text>`));
  c.niveles.forEach((nx, i) => {
    s += `<text class="etq-fila" x="${izq - 10}" y="${arriba + ch * i + ch / 2 + 4}" text-anchor="end">Ruido ${nx}</text>`;
    c.niveles.forEach((ny, j) => {
      const f = c.f[i][j];
      const col = colorEn(azul, 4 + (f / fmax) * 16);
      s += `<rect class="marca" x="${izq + cw * j + 1}" y="${arriba + ch * i + 1}" width="${cw - 2}" height="${ch - 2}" rx="4" fill="${col}"
        data-tip="<b>Ruido ${nx}, concentración ${ny}</b><br>f(x,y) = ${fmt(f, 3)}<br>${c.conteos[i][j]} de ${n} estudiantes"/>`;
      s += `<text x="${izq + cw * j + cw / 2}" y="${arriba + ch * i + ch / 2 + 5}" text-anchor="middle" style="fill:${f / fmax > .55 ? "#fff" : "#191919"};font-weight:600;font-size:13px;pointer-events:none">${pct(f)}</text>`;
    });
  });
  s += `<text x="${izq + cw * 1.5}" y="${arriba + ch * 3 + 34}" text-anchor="middle">Nivel de concentración</text>`;
  return s + "</svg>";
}

function renderKpis() {
  const gl = estado.datos.global, m = estado.datos.meta;
  const tiles = [
    [firmado(gl.pearson.r), "Correlación ruido–concentración (r)", `R² = ${fmt(gl.pearson.r2, 3)}`],
    [pct(gl.p_conc_baja_dado_ruido_alto), "Con ruido alto, se concentran poco", "P(conc. baja | ruido alto)"],
    [pct(gl.p_conc_alta_dado_ruido_bajo), "Con ruido bajo, se concentran bien", "P(conc. alta | ruido bajo)"],
    [m.n_total, "Estudiantes encuestados", `${fechaCorta(m.fecha_inicio)} – ${fechaCorta(m.fecha_fin)}`],
  ];
  document.getElementById("g-kpis").innerHTML = `<h3>Datos clave</h3>` + tiles.map(([num, etq, det]) =>
    `<div class="tile" data-tip="${esc(det)}"><div class="num">${num}</div><div class="etq">${etq}</div></div>`).join("");
}
function fechaCorta(iso) {
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z"));
}

function renderGraficas() {
  document.getElementById("g-medias").innerHTML = `<div>${graficaMedias("ruido")}</div><div>${graficaMedias("concentracion")}</div>`;
  document.getElementById("cap-niveles").textContent = estado.variable === "ruido" ? "Cómo perciben el ruido en cada zona" : "Cómo se concentran en cada zona";
  document.getElementById("g-niveles").innerHTML = graficaNiveles();
  document.getElementById("cap-turnos").textContent = `${VAR_TXT[estado.variable].titulo}: matutino vs. vespertino`;
  document.getElementById("g-turnos").innerHTML = graficaTurnos();
  document.getElementById("g-conjunta").innerHTML = graficaConjunta() +
    `<p class="nota-g">r = ${firmado(estado.datos.global.pearson.r)}: a más ruido percibido, menos concentración.</p>`;
}

function renderMetodo() {
  const m = estado.datos.meta;
  document.querySelectorAll('[data-campo="n_total"]').forEach((n) => (n.textContent = m.n_total));
  document.getElementById("metodo-lista").innerHTML = [
    `Encuesta en Google Forms a ${m.n_total} estudiantes (${fechaCorta(m.fecha_inicio)} – ${fechaCorta(m.fecha_fin)}).`,
    "Ruido y concentración = suma de 4 preguntas de 1 a 5 cada una (escala 4–20). Son percepciones, no decibeles.",
    `Semáforo: ✕ si el ruido medio es Alto (15–20) o la concentración media es Baja (4–9); ✓ si el ruido es Bajo y la concentración Alta; ! en otro caso.`,
    "Los edificios de salones comparten el dato general de «Salón de clases». El Área de estudio y la zona común junto al Edificio 4 no se encuestaron y muestran los datos de la Cafetería.",
    "Intervalos de confianza del 95 % con t de Student.",
  ].map((t) => `<li>${esc(t)}</li>`).join("");
}

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------
function seleccionar(sel) {
  estado.seleccion = sel;
  history.replaceState(null, "", sel ? `#${sel.tipo === "mapa" ? "zona=" + sel.id : "encuesta=" + sel.clave}` : location.pathname);
  actualizarMapa();
  renderPanel();
  if (sel && window.matchMedia("(max-width: 980px)").matches) {
    document.getElementById("panel").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}
function renderTodo() { actualizarMapa(); renderPanel(); renderGraficas(); }
function leerHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (ZONAS_MAPA.some((z) => z.id === h.get("zona"))) return { tipo: "mapa", id: h.get("zona") };
  if (ZONAS_ENCUESTA.some((z) => z.clave === h.get("encuesta"))) return { tipo: "encuesta", clave: h.get("encuesta") };
  return null;
}

async function iniciar() {
  try {
    const r = await fetch("datos_zonas.json", { cache: "no-cache" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    estado.datos = await r.json();
  } catch (err) {
    document.getElementById("panel").innerHTML = `<h2>No se pudieron cargar los datos</h2><p>${esc(err.message)}. Sirve la carpeta con un servidor local (python -m http.server).</p>`;
    return;
  }
  iniciarTooltips();
  construirMapa();
  renderMetodo();
  renderKpis();
  for (const nombre of ["variable", "turno"]) {
    document.querySelectorAll(`input[name="${nombre}"]`).forEach((i) =>
      i.addEventListener("change", () => { estado[nombre] = i.value; renderTodo(); }));
  }
  const q = new URLSearchParams(location.search);
  for (const nombre of ["variable", "turno"]) {
    const val = q.get(nombre === "variable" ? "var" : "turno");
    const input = document.querySelector(`input[name="${nombre}"][value="${val}"]`);
    if (input) { input.checked = true; estado[nombre] = val; }
  }
  estado.seleccion = leerHash();
  renderTodo();
}
document.addEventListener("DOMContentLoaded", iniciar);
