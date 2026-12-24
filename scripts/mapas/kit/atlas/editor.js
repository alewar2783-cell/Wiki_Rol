// La pagina del atlas: herramientas, panel, deshacer y guardado. El dibujo lo hace motor.js.
import { Motor, W, H, comparte, pie, claveZ, curva, distancia, aTrazo, suave } from "./motor.js";
const $ = (i) => document.getElementById(i),
  h = (t, a = {}, ...n) => {
    const e = Object.assign(document.createElement(t), a);
    e.append(...n);
    return e;
  },
  UN = (v) => Math.round(v * 10) / 10,
  lindo = (n) => n.replaceAll("_", " "),
  azar = (a, b) => a + Math.random() * (b - a),
  quieto = matchMedia("(prefers-reduced-motion: reduce)");
const datos = await fetch("/api/todo")
  .then((r) => r.json())
  .catch(() => null);
if (!datos) {
  document.body.textContent =
    "No pude leer los mapas. Cerrá esta pestaña y abrí de nuevo «Abrir mapas».";
  throw 0;
}
const M = new Motor(datos, "/"),
  c = $("c"),
  x = c.getContext("2d");
let ancho = 0,
  alto = 0,
  dpr = 1;
const cam = { x: W / 2, y: H / 2, k: 0.5 };
let meta = null,
  vuelo = null,
  util = "mover",
  sel = [],
  jug = false,
  borr = [],
  desde = null,
  ar = null,
  mouse = null;
const op = {
  cat: "lugares",
  catP: "arboles",
  pieza: "aldea",
  tam: 1,
  mezcla: "Bosque",
  radio: 60,
  denso: 0.5,
  goma: 40,
  ancho: 1,
  tierra: "pradera",
  busca: "",
};

// ---------- vista
const mundoDe = (px, py) => [cam.x + (px - ancho / 2) / cam.k, cam.y + (py - alto / 2) / cam.k],
  pantalla = (q) => [(q[0] - cam.x) * cam.k + ancho / 2, (q[1] - cam.y) * cam.k + alto / 2];
const KMAX = 3 / Math.min(...Object.values(M.A).map((a) => a.s)),
  KMIN = () => Math.min(ancho / W, alto / H) * 0.8,
  tope = (k) => Math.max(KMIN(), Math.min(KMAX, k));
let pedido = false;
const redibuja = () => {
  if (!pedido) {
    pedido = true;
    requestAnimationFrame(cuadro);
  }
};
M.alCargar = redibuja;
function cuadro(t) {
  pedido = false;
  let sigue = false;
  if (vuelo) {
    const u = Math.max(0, Math.min(1, (t - vuelo.t) / vuelo.d)),
      e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2,
      lk =
        Math.log(vuelo.a.k) * (1 - e) +
        Math.log(vuelo.b.k) * e -
        vuelo.salto * Math.sin(Math.PI * e);
    cam.k = Math.exp(lk);
    const f = vuelo.b.k > vuelo.a.k ? 1 - (1 - e) ** 1.8 : e ** 1.8;
    cam.x = vuelo.a.x + (vuelo.b.x - vuelo.a.x) * f;
    cam.y = vuelo.a.y + (vuelo.b.y - vuelo.a.y) * f;
    if (u >= 1) {
      Object.assign(cam, vuelo.b);
      vuelo = null;
    }
    sigue = true;
  } else if (meta) {
    const q = mundoDe(meta.px, meta.py),
      l = Math.log(meta.k / cam.k),
      f = quieto.matches || Math.abs(l) < 0.004;
    cam.k = f ? meta.k : cam.k * Math.exp(l * 0.28);
    const r = mundoDe(meta.px, meta.py);
    cam.x += q[0] - r[0];
    cam.y += q[1] - r[1];
    if (f) meta = null;
    sigue = true;
  }
  M.pinta(x, ancho, alto, cam, { jugador: jug, sel, dpr });
  encima();
  migas();
  if (sigue) redibuja();
  else recuerda();
}
const mide = () => {
  dpr = Math.min(2, devicePixelRatio || 1);
  ancho = innerWidth;
  alto = innerHeight;
  c.width = ancho * dpr;
  c.height = alto * dpr;
  redibuja();
};
let tr;
const recuerda = () => {
  clearTimeout(tr);
  tr = setTimeout(() => {
    try {
      localStorage.setItem("atlas:vista", JSON.stringify([cam.x, cam.y, cam.k]));
    } catch {}
  }, 400);
};
const vuela = (b) => {
  meta = null;
  b.k = tope(b.k);
  if (quieto.matches) {
    Object.assign(cam, b);
    return redibuja();
  }
  const lejos = (Math.hypot(b.x - cam.x, b.y - cam.y) * Math.min(b.k, cam.k)) / ancho;
  vuelo = {
    a: { ...cam },
    b,
    t: performance.now(),
    d: 700 + Math.min(700, lejos * 250),
    salto: Math.min(1.4, Math.max(0, lejos - 0.6) * 0.5),
  };
  redibuja();
};
const tierra = () => {
  const p = M.R[M.principal].zonas.flatMap((z) => z.puntos),
    X = p.map((q) => q[0]),
    Y = p.map((q) => q[1]),
    a = Math.min(...X) - 40,
    b = Math.min(...Y) - 50;
  return { x: a, y: b, w: Math.max(...X) + 40 - a, h: Math.max(...Y) + 40 - b };
};
const vistaDe = (m) => {
  const q = m === M.principal ? tierra() : M.marco(m),
    aw = ancho - 420,
    k = Math.min(aw / q.w, (alto - 40) / q.h);
  return { x: q.x + q.w / 2 + (320 - 90) / 2 / k, y: q.y + q.h / 2, k };
};
const entra = (m) => {
  if (M.arbol[m].suelto || M.raiz !== M.principal) solo(M.arbol[m].suelto ? m : M.principal);
  vuela(vistaDe(m));
};
const solo = (m) => {
  M.raiz = m;
  sel = [];
  util = "mover";
  todo();
  vuela(vistaDe(m));
};
const acerca = (f, px = (ancho - 300) / 2, py = alto / 2) => {
  vuelo = null;
  meta = { k: tope((meta?.k || cam.k) * f), px, py };
  redibuja();
};
function irA(m, l) {
  let n = m;
  for (let d; (d = M.dueno(n, l.x, l.y)) && M.lugar(d, l.id);) {
    l = M.lugar(d, l.id);
    n = d;
  }
  const p = M.aMundo(n, pie(l)),
    k = Math.max(0.9, (ancho - 400) / (850 * M.A[n].s));
  vuela({ x: p[0] + 110 / k, y: p[1], k });
  sel = [{ m: n, k: "lugares", o: l }];
  util = "mover";
  todo();
}
let migaT = "";
function migas() {
  const q = mundoDe((ancho - 220) / 2, alto / 2),
    f = M.mapaEn(q),
    r = [];
  for (let m = f; m; m = m === M.raiz ? null : M.arbol[m].en) r.unshift(m);
  const t = r.join("/") + M.raiz;
  if (t === migaT) return;
  migaT = t;
  const n = $("migas");
  n.replaceChildren();
  r.forEach((m, i) => {
    if (i) n.append(h("span", { textContent: "›" }));
    n.append(
      h("button", {
        textContent: M.R[m].nombre,
        onclick: () => (m === M.raiz ? vuela(vistaDe(m)) : entra(m)),
      }),
    );
  });
  document
    .querySelectorAll(".mapas button")
    .forEach((b) => b.classList.toggle("aqui", b.dataset.m === f));
}

// ---------- deshacer y guardar. Cada cambio se detecta comparando: nadie tiene que acordarse de avisar
const S = {},
  vers = {};
let hist = [],
  futuro = [],
  sucio = new Set(),
  guardando = false,
  plazo,
  choque = null;
for (const m in M.R) {
  S[m] = JSON.stringify(M.R[m]);
  vers[m] = M.info[m].version;
}
const zonasDe = (t) => {
  const i = t.indexOf('"zonas":');
  return i < 0 ? "" : JSON.stringify(JSON.parse(t).zonas);
};
function fija() {
  const antes = {};
  let z = false;
  for (const m in M.R) {
    const t = JSON.stringify(M.R[m]);
    if (t !== S[m]) {
      antes[m] = S[m];
      z ||= zonasDe(S[m]) !== zonasDe(t);
      S[m] = t;
      sucio.add(m);
    }
  }
  if (!Object.keys(antes).length) return redibuja();
  hist.push(antes);
  if (hist.length > 80) hist.shift();
  futuro = [];
  if (z) M.cambio();
  agenda();
  botones();
  redibuja();
}
function vuelve(de, a) {
  const e = de.pop();
  if (!e) return;
  const r = {},
    el = sel.map((s) => [s.m, s.k, s.o.id || s.o.nombre]);
  for (const m in e) {
    r[m] = S[m];
    S[m] = e[m];
    M.R[m] = JSON.parse(e[m]);
    sucio.add(m);
  }
  a.push(r);
  M.cambio();
  sel = el
    .map(([m, k, i]) => ({ m, k, o: i && M.R[m][k].find((o) => (o.id || o.nombre) === i) }))
    .filter((s) => s.o);
  agenda();
  todo();
}
const botones = () => {
    $("deshacer").disabled = !hist.length;
    $("rehacer").disabled = !futuro.length;
  },
  estado = (t, mal) => {
    $("estado").textContent = t;
    $("estado").classList.toggle("mal", !!mal);
  };
const agenda = () => {
  estado("Guardando…");
  for (const m of sucio)
    try {
      localStorage.setItem("atlas:pend:" + m, JSON.stringify([vers[m], S[m]]));
    } catch {}
  clearTimeout(plazo);
  plazo = setTimeout(guarda, 500);
};
const envia = (u, q) =>
  fetch(u, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Atlas": "1" },
    body: JSON.stringify(q),
  });
async function guarda(forzar) {
  if (guardando || (choque && !forzar)) return;
  guardando = true;
  try {
    for (const m of [...sucio]) {
      const t = S[m],
        r = await envia("/api/guardar", {
          mapa: m,
          receta: JSON.parse(t),
          version: vers[m],
          forzar: forzar === m,
        }),
        j = await r.json();
      if (r.status === 409) {
        choca(m);
        return;
      }
      if (!r.ok) throw new Error(j.error);
      vers[m] = j.version;
      if (S[m] === t) {
        sucio.delete(m);
        localStorage.removeItem("atlas:pend:" + m);
      }
    }
    estado(sucio.size ? "Guardando…" : "Todo guardado");
    if (sucio.size) plazo = setTimeout(guarda, 300);
  } catch {
    estado("Sin guardar: abrí de nuevo «Abrir mapas». No cierres esta pestaña.", true);
    clearTimeout(plazo);
    plazo = setTimeout(guarda, 4000);
  } finally {
    guardando = false;
  }
}
function choca(m) {
  choque = m;
  estado("Falta decidir una versión", true);
  const k = $("cartel");
  k.replaceChildren(
    h("div", {
      textContent: `«${M.R[m].nombre}» cambió por otro lado mientras lo editabas (por ejemplo, lo rehizo Claude).`,
    }),
    h(
      "div",
      { className: "f" },
      h("button", {
        textContent: "Traer esa versión",
        onclick: async () => {
          const n = (await fetch("/api/todo").then((r) => r.json())).mapas[m];
          M.R[m] = M.completa(n.receta);
          S[m] = JSON.stringify(M.R[m]);
          vers[m] = n.version;
          M.info[m] = n;
          M.tira(m);
          sucio.delete(m);
          localStorage.removeItem("atlas:pend:" + m);
          hist = [];
          futuro = [];
          sel = [];
          M.cambio();
          choque = null;
          k.hidden = true;
          agenda();
          todo();
        },
      }),
      h("button", {
        textContent: "Quedarme con la mía",
        onclick: () => {
          choque = null;
          k.hidden = true;
          guarda(m);
        },
      }),
    ),
  );
  k.hidden = false;
}
onbeforeunload = (e) => {
  if (sucio.size) e.preventDefault();
};
async function espera() {
  clearTimeout(plazo);
  await guarda();
  while (sucio.size && !choque) await new Promise((s) => setTimeout(s, 200));
}

// ---------- el mismo lugar o reino en varios mapas: un cambio va a todos
const gemelos = (s) => {
  if (s.k === "lugares" && comparte(s.o.id))
    return Object.keys(M.R).flatMap((m) => {
      const o = M.lugar(m, s.o.id);
      return o && !M.arbol[m].suelto ? [{ m, k: s.k, o }] : [];
    });
  if (s.k === "zonas")
    return Object.keys(M.R).flatMap((m) =>
      M.R[m].zonas
        .filter(
          (z) =>
            z === s.o ||
            (claveZ(z) === claveZ(s.o) && Object.values(M.arbol).some((t) => t.zona === claveZ(z))),
        )
        .map((o) => ({ m, k: s.k, o })),
    );
  return [s];
};
const pone = (s, k, v) => {
  for (const g of gemelos(s)) {
    if (
      s.k === "zonas" &&
      k === "nombre" &&
      !g.o.clave &&
      Object.values(M.arbol).some((t) => t.zona === g.o.nombre)
    )
      g.o.clave = g.o.nombre;
    g.o[k] = v;
  }
};
function corre(s, dx, dy) {
  // en unidades del mundo
  for (const g of gemelos(s)) {
    const e = M.A[g.m].s,
      u = dx / e,
      v = dy / e,
      o = g.o;
    if (o.puntos) {
      o.puntos = o.puntos.map((p) => [p[0] + u, p[1] + v]);
      continue;
    }
    o.x += u;
    o.y += v;
    if (g.k === "lugares")
      for (const k of M.R[g.m].caminos)
        if (k.de === o.id || k.a === o.id) {
          const n = k.por.length;
          k.por = k.por.map((p, i) => {
            const w = k.de === o.id ? 1 - (i + 1) / (n + 1) : (i + 1) / (n + 1);
            return [p[0] + u * w, p[1] + v * w];
          });
        }
  }
}
const redondea = (s) =>
  gemelos(s).forEach(({ o }) => {
    if (o.puntos) o.puntos = o.puntos.map((p) => p.map(UN));
    else {
      o.x = UN(o.x);
      o.y = UN(o.y);
    }
  });
function quita() {
  if (!sel.length || jug) return;
  const q = sel.filter(
    (s) =>
      s.k !== "islas" &&
      !(s.k === "zonas" && Object.values(M.arbol).some((t) => t.zona === claveZ(s.o))),
  );
  if (!q.length)
    return avisa("Esto forma parte del mundo: no se puede quitar, pero sí ocultar o renombrar.");
  for (const s of q)
    for (const g of gemelos(s)) {
      const R = M.R[g.m];
      R[g.k] = R[g.k].filter((o) => o !== g.o);
      if (g.k === "lugares") R.caminos = R.caminos.filter((k) => k.de !== g.o.id && k.a !== g.o.id);
    }
  sel = [];
  fija();
  todo();
  avisa("Quitado. Ctrl+Z lo trae de vuelta.");
}
const nuevoId = () => "n" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
// un lugar que hace falta en el mapa de arriba (para unirlo con otro reino, o para verlo de lejos) se copia alla con el mismo id
const cadena = (m) => {
    const r = [m];
    while (m !== M.raiz && M.arbol[m].en) r.push((m = M.arbol[m].en));
    return r;
  },
  comun = (a, b) => {
    const q = cadena(b);
    return cadena(a).find((m) => q.includes(m)) || a;
  };
function asegura(m, o, hasta) {
  while (m !== hasta) {
    const e = M.arbol[m].en;
    if (!comparte(o.id)) {
      const n = nuevoId();
      for (const c of M.R[m].caminos) {
        if (c.de === o.id) c.de = n;
        if (c.a === o.id) c.a = n;
      }
      o.id = n;
    }
    let q = M.lugar(e, o.id);
    if (!q) {
      const p = M.aMapa(e, M.aMundo(m, [o.x, o.y])).map(UN);
      q = { ...o, x: p[0], y: p[1], ancho: UN(medida(o.pieza, e)) };
      M.R[e].lugares.push(q);
    }
    m = e;
    o = q;
  }
  return o;
}
function duplica() {
  const n = sel
    .filter((s) => s.k === "lugares" || s.k === "relieve")
    .map((s) => {
      const d = 26 / cam.k / M.A[s.m].s,
        o = { ...s.o, x: UN(s.o.x + d), y: UN(s.o.y + d) };
      if (s.k === "lugares") o.id = nuevoId();
      M.R[s.m][s.k].push(o);
      return { m: s.m, k: s.k, o };
    });
  if (n.length) {
    sel = n;
    fija();
    todo();
  }
}

// ---------- piezas
const ES = (m) => M.R[m].escala || 1,
  BASE = {
    campos: 40,
    huerta: 25,
    molino: 13,
    granja: 15,
    puente: 14,
    casa: 12,
    manzana: 34,
    caseron: 22,
    torreon: 11,
    plaza: 50,
    jardin: 27,
    practica: 30,
    carro: 14,
    barriles: 8,
    estandarte: 7,
    torre_castillo: 14,
    cipres: 6,
    roca: 11,
    roca_nevada: 11,
    roca_arida: 12,
    charco: 25,
    colina: 34,
    duna: 32,
    pasto: 9,
    flores: 9,
    junco: 8,
    cactus: 6,
    palma: 11,
    sauce: 13,
  };
const GRANDE = /^(ciudad|castillo|fortaleza|alcazar)/,
  medida = (p, m) => {
    const k = M.kit[p].categoria,
      e = Math.min(ES(m), 3.3);
    return k === "lugares"
      ? GRANDE.test(p)
        ? 60 * e
        : /^(torre|faro|cartel)$/.test(p)
          ? 11 * e
          : 22 * ES(m)
      : (BASE[p] || (k === "arboles" ? (/^bosque/.test(p) ? 38 : 9) : 40)) * e;
  };
function coloca(q) {
  const m = M.mapaEn(q),
    p = M.aMapa(m, q).map(UN),
    k = M.kit[op.pieza].categoria,
    w = UN(medida(op.pieza, m) * op.tam),
    v = Math.floor(Math.random() * 60);
  if (k === "lugares") {
    const o = {
      id: nuevoId(),
      nombre: "Lugar nuevo",
      tipo: GRANDE.test(op.pieza)
        ? "capital"
        : /^pueblo/.test(op.pieza)
          ? "pueblo"
          : /^aldea/.test(op.pieza)
            ? "aldea"
            : "especial",
      pieza: op.pieza,
      x: p[0],
      y: p[1],
      ancho: w,
      enlace: "",
      visto: false,
      v,
    };
    M.R[m].lugares.push(o);
    sel = [{ m, k: "lugares", o }];
    util = "mover";
    fija();
    todo();
    const n = $("panel").querySelector("input[type=text]");
    n?.focus();
    n?.select();
  } else {
    M.R[m].relieve.push({ pieza: op.pieza, x: p[0], y: p[1], ancho: w, v });
    fija();
  }
}
const MEZCLAS = {
  Bosque: { roble: 6, pino: 2, bosque_robles: 1 },
  Pinar: { pino: 7, bosque_pinos: 1 },
  Nevado: { pino_nevado: 8, bosque_nevado: 1, roca_nevada: 1 },
  Desierto: { cactus: 4, roca_arida: 2, palma: 2, duna: 2, arbol_seco: 1 },
  Pantano: { sauce: 5, junco: 4, charco: 1 },
  "Árboles secos": { arbol_seco: 6, bosque_seco: 1 },
  Montañas: { monte: 6, roca: 2 },
  "Montes nevados": { monte_nevado: 6, roca_nevada: 1 },
  "Montes áridos": { monte_arido: 6, roca_arida: 2 },
  "Flores y pasto": { flores: 4, pasto: 5 },
  Cultivos: { campos: 5, huerta: 1, granja: 1 },
  Casas: { casa: 6, caseron: 1, manzana: 2 },
};
const enTierra = (m, x, y) =>
  [...M.R[m].costa, ...M.R[m].islas.filter((i) => i.visto).flatMap((i) => i.costa)].some(
    (p) => distancia(p, x, y) < 0,
  ) && !M.R[m].agua.some((g) => distancia(g.puntos, x, y) < 0);
function pincel(q) {
  const z = MEZCLAS[op.mezcla] || { [op.pieza]: 1 },
    total = Object.values(z).reduce((a, b) => a + b, 0),
    r = op.radio / cam.k,
    sep = 1.25 - op.denso * 0.85;
  ar.rutas ||= {};
  for (let i = 0; i < 6 + op.denso * 22; i++) {
    const g = azar(0, 6.283),
      d = r * Math.sqrt(Math.random()),
      p = [q[0] + Math.cos(g) * d, q[1] + Math.sin(g) * d],
      m = M.mapaEn(p),
      [px, py] = M.aMapa(m, p),
      R = M.R[m];
    let n = azar(0, total),
      pz;
    for (const k in z)
      if ((n -= z[k]) <= 0) {
        pz = k;
        break;
      }
    const w = medida(pz, m) * op.tam * azar(0.85, 1.18),
      choca = (o, f) =>
        Math.abs(o.x - px) < ((o.ancho + w) / 2) * f &&
        Math.abs(o.y - py) < ((o.ancho + w) / 2) * f * 0.62;
    if (px < 0 || py < 0 || px > W || py > H || !enTierra(m, px, py)) continue;
    const L = (ar.rutas[m] ||= [
      ...R.caminos
        .map((k) => M.camino(m, k, M.a))
        .filter(Boolean)
        .map((l) => [l.map((t) => M.aMapa(m, t)), 5]),
      ...R.calles.map((k) => [curva(k.puntos), k.ancho / 2]),
    ]);
    if (
      R.relieve.some((o) => choca(o, sep)) ||
      R.lugares.some(
        (o) =>
          Math.abs(o.x - px) < (o.ancho + w) * 0.52 &&
          py > o.y - o.ancho * 0.85 &&
          py < o.y + w * 0.9 + 8,
      ) ||
      L.some(([l, a]) => aTrazo(l, px, py) < a + w * 0.3)
    )
      continue;
    R.relieve.push({
      pieza: pz,
      x: UN(px),
      y: UN(py),
      ancho: UN(w),
      v: Math.floor(Math.random() * 60),
    });
  }
  redibuja();
}
function goma(px, py) {
  const r = op.goma,
    f = new Set(
      M.vistos
        .filter(
          (v) =>
            v.k === "relieve" &&
            Math.hypot(v.sx - px, v.sy - (v.sh || 0) * 0.3 - py) < r + Math.min(v.sw, 40) * 0.2,
        )
        .map((v) => v.o),
    );
  if (f.size) {
    for (const m in M.R)
      if (M.R[m].relieve.some((o) => f.has(o)))
        M.R[m].relieve = M.R[m].relieve.filter((o) => !f.has(o));
    redibuja();
  }
}

// ---------- trazos: zona, calle, muralla, terreno
const TIERRAS = {
    pradera: "#8fa84c",
    estepa: "#8a7a3c",
    llano: "#a8a05a",
    vega: "#6f9a4a",
    bosque: "#4f6b3a",
    nieve: "#dfe9f3",
    arena: "#dcc48a",
    pantano: "#4d5530",
    arcilla: "#b0764a",
    volcan: "#4a3c3a",
    empedrado: "#9a948a",
    lago: "#6f9ea4",
    "lago helado": "#b0d4e2",
    río: "#5f8e98",
  },
  abierto = () =>
    util === "calle" || util === "muralla" || (util === "terreno" && op.tierra === "río");
function cierra(anillo) {
  const p = borr;
  borr = [];
  if (p.length < (abierto() ? 2 : 3)) return redibuja();
  const m = M.mapaEn(p[0]),
    pts = p.map((q) => M.aMapa(m, q).map(UN)),
    R = M.R[m];
  if (util === "zona") {
    const o = { nombre: "Zona nueva", color: "#9a5fd0", enlace: "", visto: false, puntos: pts };
    R.zonas.push(o);
    sel = [{ m, k: "zonas", o }];
    util = "mover";
  } else if (util === "calle") {
    const o = { ancho: UN(7 * ES(m) * op.ancho), puntos: pts };
    R.calles.push(o);
    sel = [{ m, k: "calles", o }];
  } else if (util === "muralla") {
    const o = {
      alto: UN(9 * ES(m) * op.ancho),
      torre: UN(9.5 * ES(m) * op.ancho),
      cerrado: !!anillo && pts.length > 2,
      puntos: pts,
    };
    R.muros.push(o);
    sel = [{ m, k: "muros", o }];
    util = "mover";
  } else if (util === "terreno") {
    const o = { puntos: pts, mio: 1, pend: 1 };
    if (op.tierra === "río") R.rios.push({ ...o, ancho: Math.round(5 * ES(m) * op.ancho) });
    else if (/lago/.test(op.tierra)) R.agua.push({ ...o, hielo: op.tierra !== "lago" });
    else R.terrenos.push({ tipo: op.tierra, ...o, ...(ES(m) > 1 ? { difuso: 16 } : {}) });
  }
  fija();
  todo();
}
const sueltos = (m) =>
    ["terrenos", "agua", "rios"].flatMap((k) =>
      M.R[m][k]
        .filter((o) => o.mio)
        .map((o) => ({
          m,
          k,
          o,
          n: k === "rios" ? "río" : k === "agua" ? (o.hielo ? "lago helado" : "lago") : o.tipo,
        })),
    ),
  pendientes = () =>
    Object.keys(M.R).filter((m) => M.R[m].repintar || sueltos(m).some((s) => s.o.pend));
let pintando = "";
async function repinta() {
  for (const m of pendientes()) {
    pintando = m;
    panel();
    await espera();
    if (choque) break;
    const enviado = new Set(
        sueltos(m)
          .filter((s) => s.o.pend)
          .map((s) => JSON.stringify(s.o.puntos)),
      ),
      r = await envia("/api/pintar", { mapa: m }).catch(() => null);
    if (!r?.ok) {
      avisa("No pude empezar a pintar. Probá de nuevo en un rato.");
      break;
    }
    let j;
    do {
      await new Promise((s) => setTimeout(s, 1500));
      j = await fetch("/api/pintura/" + m)
        .then((r) => r.json())
        .catch(() => ({ va: 1 }));
    } while (j.va);
    if (!j.listo) {
      avisa("El suelo no se pudo pintar. Tu dibujo sigue guardado: avisale a Claude.");
      break;
    }
    M.info[m].suelo = j.suelo;
    M.tira(m);
    for (const s of sueltos(m)) if (enviado.has(JSON.stringify(s.o.puntos))) delete s.o.pend;
    delete M.R[m].repintar;
    S[m] = JSON.stringify(M.R[m]);
    sucio.add(m);
    agenda();
  }
  pintando = "";
  panel();
  redibuja();
}

// ---------- lo que va encima del mapa: seleccion, puntos, pincel
let manos = [];
function encima() {
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  manos = [];
  const linea = (p, z) => {
      x.beginPath();
      p.forEach((q, i) => {
        const s = pantalla(q);
        x[i ? "lineTo" : "moveTo"](...s);
      });
      if (z) x.closePath();
    },
    bola = (s, r, f, b) => {
      x.beginPath();
      x.arc(...s, r, 0, 7);
      x.fillStyle = f;
      x.fill();
      if (b) {
        x.strokeStyle = b;
        x.lineWidth = 2;
        x.stroke();
      }
    };
  if (!jug)
    for (const s of sel)
      if (s.k === "lugares" || s.k === "relieve") {
        const p = pantalla(M.aMundo(s.m, [s.o.x, s.o.y])),
          w = s.o.ancho * M.A[s.m].s * cam.k;
        x.beginPath();
        x.ellipse(p[0], p[1] - 1, Math.max(9, w * 0.6), Math.max(4, w * 0.2), 0, 0, 7);
        x.strokeStyle = "#1b140c";
        x.lineWidth = 4;
        x.stroke();
        x.strokeStyle = "#ffd75e";
        x.lineWidth = 2;
        x.stroke();
      }
  if (!jug && sel.length === 1 && util === "mover") {
    const s = sel[0],
      P = s.o.puntos || s.o.por;
    if (P && s.k !== "islas") {
      let u = null;
      const z = s.k === "zonas";
      P.forEach((p, i) => {
        const q = pantalla(M.aMundo(s.m, p));
        if (z && u && Math.hypot(q[0] - u[0], q[1] - u[1]) < 26) return;
        u = q;
        manos.push({ i, q });
        bola(q, 5.5, "#fff", s.o.color || "#c9922e");
      });
      if (!z) {
        const T =
          s.k === "caminos" ? [pie(M.lugar(s.m, s.o.de)), ...P, pie(M.lugar(s.m, s.o.a))] : P;
        for (let i = 0; i < T.length - (s.o.cerrado ? 0 : 1); i++) {
          const a = pantalla(M.aMundo(s.m, T[i])),
            b = pantalla(M.aMundo(s.m, T[(i + 1) % T.length]));
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 44) continue;
          const q = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          manos.push({ i: s.k === "caminos" ? i : i + 1, q, nuevo: true });
          bola(q, 3.8, "#ffffffb0");
        }
      }
    }
  }
  if (util === "terreno")
    for (const m in M.R)
      for (const s of sueltos(m))
        if (s.o.pend) {
          linea(
            (s.k === "rios" ? curva(s.o.puntos) : s.o.puntos).map((p) => M.aMundo(m, p)),
            s.k !== "rios",
          );
          x.globalAlpha = 0.6;
          if (s.k === "rios") {
            x.strokeStyle = TIERRAS.río;
            x.lineWidth = s.o.ancho * M.A[m].s * cam.k;
            x.stroke();
          } else {
            x.fillStyle = TIERRAS[s.n];
            x.fill();
          }
          x.globalAlpha = 1;
        }
  if (borr.length) {
    linea(mouse && !ar?.lazo ? [...borr, mundoDe(...mouse)] : borr);
    x.setLineDash([7, 5]);
    x.strokeStyle = "#1b140c";
    x.lineWidth = 4.5;
    x.stroke();
    x.strokeStyle = "#fff";
    x.lineWidth = 2.2;
    x.stroke();
    x.setLineDash([]);
    if (borr.length < 60)
      borr.forEach((q, i) =>
        bola(pantalla(q), fin(i) ? 7 : 3.5, fin(i) ? "#ffd75e" : "#fff", "#1b140c"),
      );
  }
  if (ar?.t === "caja" && mouse) {
    x.fillStyle = "#ffd75e22";
    x.strokeStyle = "#ffd75e";
    x.lineWidth = 1.5;
    const r = [ar.px, ar.py, mouse[0] - ar.px, mouse[1] - ar.py];
    x.fillRect(...r);
    x.strokeRect(...r);
  }
  if (mouse && (util === "pincel" || util === "goma")) {
    x.beginPath();
    x.arc(...mouse, util === "goma" ? op.goma : op.radio, 0, 7);
    x.strokeStyle = "#1b140c";
    x.lineWidth = 4;
    x.stroke();
    x.strokeStyle = util === "goma" ? "#ff9d86" : "#fff";
    x.lineWidth = 2;
    x.stroke();
  }
  if (mouse && util === "pieza" && !ar) {
    const q = mundoDe(...mouse),
      m = M.mapaEn(q),
      g = M.sprite(op.pieza, 0),
      w = medida(op.pieza, m) * op.tam * M.A[m].s * cam.k;
    if (g?.i.lista) {
      x.globalAlpha = 0.65;
      const hh = (w * g.a.h) / g.a.w;
      x.drawImage(g.i, mouse[0] - w / 2, mouse[1] - hh, w, hh);
      x.globalAlpha = 1;
    }
  }
  if (desde && mouse) {
    linea([M.aMundo(desde.m, pie(desde.o)), ...desde.por, mundoDe(...mouse)]);
    x.setLineDash([6, 5]);
    x.strokeStyle = "#ffd75e";
    x.lineWidth = 2.5;
    x.stroke();
    x.setLineDash([]);
  }
}
const fin = (i) =>
  util === "calle" || (util === "terreno" && op.tierra === "río")
    ? i > 0 && i === borr.length - 1
    : i === 0 && borr.length > 2;

// ---------- puntero
const dedos = new Map(),
  mano = (px, py) => manos.findLast((v) => Math.hypot(v.q[0] - px, v.q[1] - py) < 10);
let espacio = false;
c.oncontextmenu = (e) => e.preventDefault();
c.onpointerdown = (e) => {
  c.focus({ preventScroll: true });
  c.setPointerCapture(e.pointerId);
  const px = e.clientX,
    py = e.clientY,
    q = mundoDe(px, py);
  dedos.set(e.pointerId, [px, py]);
  vuelo = meta = null;
  mouse = [px, py];
  if (dedos.size === 2) {
    const [a, b] = [...dedos.values()];
    if (ar?.t === "pincel" || ar?.t === "goma") fija();
    ar = { t: "pinza", d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: cam.k };
    return;
  }
  ar = { t: "vista", px, py, q, x: cam.x, y: cam.y, mov: 0, b: e.button, shift: e.shiftKey };
  if (e.button || espacio || jug) return;
  if (util === "mover") {
    const v = mano(px, py);
    if (v) {
      Object.assign(ar, { t: "vert", v });
      prepara();
      return;
    }
    if (e.shiftKey) {
      ar.t = "caja";
      ar.hit = M.golpe(px, py, q);
      return;
    }
    const g = M.golpe(px, py, q);
    ar.hit = g;
    const ya = g && sel.some((s) => s.o === g.o);
    if (g && (g.k === "lugares" || (ya && g.k === "relieve"))) {
      ar.t = "obj";
      ar.ya = ya;
    }
  } else if (util === "pincel") {
    ar.t = "pincel";
    ar.u = [px, py];
    pincel(q);
  } else if (util === "goma") {
    ar.t = "goma";
    goma(px, py);
  } else if (["zona", "terreno"].includes(util) && !borr.length) ar.t = "lazo";
};
function prepara() {
  // lo que se va a estirar al tirar de un punto
  const s = sel[0],
    v = ar.v;
  if (s.k !== "zonas") {
    const P = s.o.puntos || s.o.por;
    if (v.nuevo) P.splice(v.i, 0, M.aMapa(s.m, ar.q).map(UN));
    return;
  }
  const c0 = M.aMundo(s.m, s.o.puntos[v.i]),
    r = 95 / cam.k,
    reino = Object.values(M.arbol).some((t) => t.zona === claveZ(s.o));
  ar.c = c0;
  ar.r = r;
  ar.base = [];
  for (const m in M.R)
    for (const z of M.R[m].zonas) {
      if (
        z !== s.o &&
        !(reino && !M.arbol[m].suelto && Object.values(M.arbol).some((t) => t.zona === claveZ(z)))
      )
        continue;
      const P = z.puntos.map((p) => M.aMundo(m, p)),
        D = [];
      P.forEach((p, i) => {
        const n = P[(i + 1) % P.length],
          l = Math.hypot(n[0] - p[0], n[1] - p[1]),
          t = aTrazo([p, n], ...c0) < r ? Math.min(60, Math.ceil(l / (r / 4))) : 1;
        for (let j = 0; j < t; j++)
          D.push([p[0] + ((n[0] - p[0]) * j) / t, p[1] + ((n[1] - p[1]) * j) / t]);
      });
      if (D.some((p) => Math.hypot(p[0] - c0[0], p[1] - c0[1]) < r)) ar.base.push({ m, z, D });
    }
}
c.onpointermove = (e) => {
  const px = e.clientX,
    py = e.clientY;
  mouse = [px, py];
  if (dedos.has(e.pointerId)) dedos.set(e.pointerId, [px, py]);
  if (!ar) {
    if (util === "mover") {
      const g =
        !jug && mano(px, py)
          ? "move"
          : (() => {
              const v = M.golpe(px, py, mundoDe(px, py));
              return v && v.k !== "zonas" && v.k !== "islas" && (!jug || v.o.enlace || submapa(v))
                ? "pointer"
                : "grab";
            })();
      c.style.cursor = g;
    } else redibuja();
    return;
  }
  if (ar.t === "pinza") {
    if (dedos.size === 2) {
      const [a, b] = [...dedos.values()],
        X = (a[0] + b[0]) / 2,
        Y = (a[1] + b[1]) / 2,
        q = mundoDe(X, Y);
      cam.k = tope((ar.k * Math.hypot(a[0] - b[0], a[1] - b[1])) / ar.d);
      const r = mundoDe(X, Y);
      cam.x += q[0] - r[0];
      cam.y += q[1] - r[1];
      redibuja();
    }
    return;
  }
  if (!ar.mov && Math.hypot(px - ar.px, py - ar.py) < 4) return;
  ar.mov = 1;
  const q = mundoDe(px, py);
  if (ar.t === "vista") {
    cam.x = ar.x - (px - ar.px) / cam.k;
    cam.y = ar.y - (py - ar.py) / cam.k;
    c.style.cursor = "grabbing";
  } else if (ar.t === "obj") {
    if (!ar.ya) {
      sel = [{ m: ar.hit.m, k: ar.hit.k, o: ar.hit.o }];
      ar.ya = true;
    }
    const ids = new Set();
    for (const s of sel) {
      if (s.o.id && comparte(s.o.id)) {
        if (ids.has(s.o.id)) continue;
        ids.add(s.o.id);
      }
      corre(s, q[0] - ar.q[0], q[1] - ar.q[1]);
    }
    ar.q = q;
  } else if (ar.t === "vert") {
    const s = sel[0];
    if (s.k === "zonas") {
      const d = [q[0] - ar.q[0], q[1] - ar.q[1]];
      for (const b of ar.base)
        b.z.puntos = b.D.map((p) => {
          const f = 1 - suave(0, ar.r, Math.hypot(p[0] - ar.c[0], p[1] - ar.c[1]));
          return M.aMapa(b.m, [p[0] + d[0] * f, p[1] + d[1] * f]).map(UN);
        });
    } else (s.o.puntos || s.o.por)[ar.v.i] = M.aMapa(s.m, q).map(UN);
  } else if (ar.t === "pincel") {
    if (Math.hypot(px - ar.u[0], py - ar.u[1]) > op.radio * 0.35) {
      ar.u = [px, py];
      pincel(q);
    }
  } else if (ar.t === "goma") goma(px, py);
  else if (ar.t === "lazo") {
    ar.lazo = true;
    const u = borr.at(-1);
    if (!u) borr.push(ar.q);
    else if (Math.hypot(u[0] - q[0], u[1] - q[1]) * cam.k > 9) borr.push(q);
  }
  redibuja();
};
c.onpointerup = c.onpointercancel = (e) => {
  dedos.delete(e.pointerId);
  const a = ar;
  ar = null;
  if (!a || a.t === "pinza") return redibuja();
  c.style.cursor = "";
  const px = e.clientX,
    py = e.clientY,
    q = mundoDe(px, py);
  if (a.t === "pincel" || a.t === "goma") return fija();
  if (a.t === "vert") {
    fija();
    return todo();
  }
  if (a.t === "caja" && a.mov) {
    const [l, r] = [a.px, px].sort((u, v) => u - v),
      [t, b] = [a.py, py].sort((u, v) => u - v);
    for (const v of M.vistos)
      if (
        (v.k === "lugares" || v.k === "relieve") &&
        v.sx > l &&
        v.sx < r &&
        v.sy > t &&
        v.sy < b &&
        !sel.some((s) => s.o === v.o)
      )
        sel.push({ m: v.m, k: v.k, o: v.o });
    sel = sel.filter((s) => s.k === "lugares" || s.k === "relieve");
    return todo();
  }
  if (a.t === "lazo" && a.lazo) return cierra(true);
  if (a.mov) {
    if (a.t === "obj") {
      sel.forEach(redondea);
      fija();
    }
    return todo();
  }
  if (a.b || espacio) return;
  const g = a.hit ?? M.golpe(px, py, q);
  if (jug) {
    if (!g) return;
    if (/^https?:/.test(g.o.enlace || "")) open(g.o.enlace, "_blank", "noopener");
    else if (submapa(g) && g.k === "lugares") entra(submapa(g));
    return;
  }
  if (util === "pieza") return coloca(q);
  if (["zona", "calle", "muralla", "terreno"].includes(util)) {
    const i = borr.findIndex(
      (p, i) => fin(i) && Math.hypot(...pantalla(p).map((v, j) => v - [px, py][j])) < 12,
    );
    if (i >= 0) return cierra(!i);
    borr.push(q);
    avisos();
    return redibuja();
  }
  if (util === "camino") {
    const l = M.golpe(px, py, q, { solo: ["lugares"], margen: 8 });
    if (!l) {
      if (desde) {
        desde.por.push(q);
        redibuja();
      }
      return;
    }
    if (!desde) desde = { m: l.m, o: l.o, por: [] };
    else if (l.o !== desde.o) {
      const m = comun(l.m, desde.m),
        u = asegura(desde.m, desde.o, m),
        v = asegura(l.m, l.o, m),
        o = { de: u.id, a: v.id, por: desde.por.map((p) => M.aMapa(m, p).map(UN)), visto: false };
      M.R[m].caminos.push(o);
      sel = [{ m, k: "caminos", o }];
      fija();
      desde = null;
    }
    return todo();
  }
  const s = g && { m: g.m, k: g.k, o: g.o };
  if (a.shift) {
    if (s && (s.k === "lugares" || s.k === "relieve"))
      sel = sel.some((v) => v.o === s.o) ? sel.filter((v) => v.o !== s.o) : [...sel, s];
  } else sel = s ? [s] : [];
  todo();
};
c.onpointerleave = () => {
  if (!ar) {
    mouse = null;
    redibuja();
  }
};
const submapa = (s) =>
  M.hijos[s.m]?.find((m) =>
    s.k === "lugares"
      ? M.arbol[m].lugar === s.o.id
      : s.k === "zonas" && M.arbol[m].zona === claveZ(s.o),
  ) ||
  (s.k === "lugares" && comparte(s.o.id)
    ? Object.keys(M.arbol).find((m) => M.arbol[m].lugar === s.o.id && M.R[m])
    : null);
c.ondblclick = (e) => {
  const q = mundoDe(e.clientX, e.clientY);
  if (util !== "mover") return;
  const v = !jug && mano(e.clientX, e.clientY);
  if (v) {
    const P = sel[0].o.puntos || sel[0].o.por;
    if (!v.nuevo && sel[0].k !== "zonas" && P.length > (sel[0].k === "caminos" ? 0 : 2)) {
      P.splice(v.i, 1);
      fija();
      todo();
    }
    return;
  }
  const g = M.golpe(e.clientX, e.clientY, q),
    m = g?.k === "lugares" && submapa(g);
  if (m) entra(m);
  else if (!g || g.k === "zonas" || g.k === "islas") acerca(1.9, e.clientX, e.clientY);
};
c.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const d = e.deltaMode ? e.deltaY * 32 : e.deltaY;
    acerca(
      Math.exp(-Math.max(-240, Math.min(240, d)) * (e.ctrlKey ? 0.01 : 0.0021)),
      e.clientX,
      e.clientY,
    );
  },
  { passive: false },
);

// ---------- teclado
const TECLAS = {
  v: "mover",
  p: "pieza",
  b: "pincel",
  e: "goma",
  c: "camino",
  z: "zona",
  t: "terreno",
};
const cancela = () => {
  borr = [];
  desde = null;
};
onkeydown = (e) => {
  const ctrl = e.ctrlKey || e.metaKey,
    k = e.key.toLowerCase(),
    escribe =
      /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !/checkbox|range|color/.test(e.target.type);
  if ((ctrl && k === "k") || (k === "/" && !escribe)) {
    e.preventDefault();
    $("q").focus();
    $("q").select();
    return;
  }
  if ($("dlg").open) return;
  if (escribe) {
    if (k === "escape" || (k === "enter" && e.target.id !== "q")) {
      e.target.blur();
      c.focus();
    }
    return;
  }
  if (ctrl) {
    if (k === "z") {
      e.preventDefault();
      if (e.shiftKey) vuelve(futuro, hist);
      else vuelve(hist, futuro);
    } else if (k === "y") {
      e.preventDefault();
      vuelve(futuro, hist);
    } else if (k === "d") {
      e.preventDefault();
      duplica();
    } else if (k === "s") {
      e.preventDefault();
      guarda();
    }
    return;
  }
  if (k === " " && e.target === c) {
    e.preventDefault();
    espacio = true;
    return;
  }
  if (k === "escape") {
    if (borr.length || desde) cancela();
    else if (util !== "mover") util = "mover";
    else sel = [];
    return todo();
  }
  if (k === "enter" && borr.length && e.target === c) return cierra();
  if (k === "backspace" && borr.length) {
    borr.pop();
    return redibuja();
  }
  if (k === "delete" || k === "backspace") return quita();
  if (k === "+" || k === "=") return acerca(1.4);
  if (k === "-") return acerca(1 / 1.4);
  if (k === "0") return vuela(vistaDe(M.raiz));
  if ((k === "[" || k === "]") && !jug) {
    const f = k === "]" ? 1.12 : 1 / 1.12;
    if (util === "pincel") op.radio = Math.max(12, Math.min(260, op.radio * f));
    else if (util === "goma") op.goma = Math.max(8, Math.min(200, op.goma * f));
    else if (util === "pieza") op.tam = Math.max(0.3, Math.min(4, op.tam * f));
    else {
      sel.forEach((s) => {
        if (s.o.ancho) s.o.ancho = UN(s.o.ancho * f);
      });
      fija();
    }
    return todo();
  }
  if (k.startsWith("arrow") && e.target === c) {
    e.preventDefault();
    const d = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k],
      n = (e.shiftKey ? 10 : 1) / cam.k;
    if (sel.length && !jug && sel.every((s) => s.k === "lugares" || s.k === "relieve")) {
      sel.forEach((s) => {
        corre(s, d[0] * n, d[1] * n);
        redondea(s);
      });
      fija();
    } else {
      cam.x += (d[0] * 60) / cam.k;
      cam.y += (d[1] * 60) / cam.k;
      redibuja();
    }
    return;
  }
  if (TECLAS[k] && !jug) elige(TECLAS[k]);
};
onkeyup = (e) => {
  if (e.key === " ") espacio = false;
};

// ---------- panel
let tAviso;
const avisa = (t) => {
  $("aviso").textContent = t;
  $("aviso").hidden = false;
  clearTimeout(tAviso);
  tAviso = setTimeout(() => {
    tAviso = 0;
    avisos();
  }, 4500);
};
function avisos() {
  if (tAviso) return;
  const n = borr.length,
    t = jug
      ? "Así lo ve un jugador: solo lo que marcaste como descubierto."
      : {
          zona: n
            ? "Seguí marcando. Clic en el punto dorado o Enter para cerrar."
            : "Dibujá el borde de un trazo, o marcá los puntos de a uno.",
          terreno: n
            ? "Seguí marcando. Clic en el punto dorado o Enter para terminar."
            : "Dibujá la mancha de un trazo, o marcá los puntos de a uno.",
          calle: "Marcá la calle punto por punto. Clic en el punto dorado o Enter para terminar.",
          muralla: "Marcá la muralla. El punto dorado la cierra; Enter la deja abierta.",
          camino: desde
            ? `Desde ${desde.o.nombre}: elegí el otro lugar. Un clic en el medio agrega una curva.`
            : "Elegí el lugar de donde sale el camino.",
          pieza: "Clic para ponerla. Esc para terminar.",
        }[util];
  $("aviso").hidden = !t;
  $("aviso").textContent = t || "";
}
const TOOLS = [
  ["mover", "Mover", "V", '<path d="M5 3l6 16 2.4-6.6L20 10z"/>'],
  [
    "pieza",
    "Pieza",
    "P",
    '<path d="M12 21s-6-6-6-11a6 6 0 0112 0c0 5-6 11-6 11z"/><path d="M12 7.500v5M9.500 10h5"/>',
  ],
  [
    "pincel",
    "Pincel",
    "B",
    '<path d="M20 4L10 14M10 14c-3-1-5 1-5 3 0 2-1 3-2 3 4 1 8 0 8-3 0-1 0-2-1-3z"/>',
  ],
  ["goma", "Goma", "E", '<path d="M8 20l-5-5L14 4l7 7-9 9zM8.500 9.500l7 7M8 20h12"/>'],
  ["camino", "Camino", "C", '<path d="M5 20c0-6 14-4 14-10 0-3-3-5-6-6" stroke-dasharray="3 3"/>'],
  ["calle", "Calle", "", '<path d="M8 21L10 3M16 21L14 3M12 5v2M12 11v2M12 17v2"/>'],
  ["muralla", "Muralla", "", '<path d="M3 20V8h3v3h3V8h6v3h3V8h3v12zM3 15h18"/>'],
  ["zona", "Zona", "Z", '<path d="M5 6l8-2 7 6-3 9-10 1-4-7z"/>'],
  [
    "terreno",
    "Terreno",
    "T",
    '<path d="M3 17c3-3 5 0 8-2s5-3 10-1M3 12c4-4 6 0 9-3s6-1 9-2M3 21h18"/>',
  ],
];
for (const [k, n, t, s] of TOOLS) {
  const b = h("button", { title: n + (t ? ` (${t})` : ""), onclick: () => elige(k) });
  b.dataset.k = k;
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${s}</svg>`;
  b.append(n);
  $("tools").append(b);
}
const elige = (k) => {
  cancela();
  util = k;
  if (k !== "mover") sel = [];
  c.style.cursor = k === "mover" ? "" : "crosshair";
  todo();
};
function campo(p, t, v, al, tipo = "text", ex = {}) {
  const i =
    tipo === "select"
      ? h("select", {}, ...ex.op.map(([a, b]) => new Option(b, a)))
      : h("input", { type: tipo });
  for (const k of ["min", "max", "step", "placeholder"]) if (ex[k] != null) i[k] = ex[k];
  i.value = v;
  i.oninput = () => {
    al(tipo === "range" ? +i.value : i.value);
    redibuja();
  };
  i.onchange = () => {
    al(tipo === "range" ? +i.value : i.value);
    fija();
  };
  p.append(h("label", { className: "k" }, t, i));
  return i;
}
const tilde = (p, t, v, al) => {
    const i = h("input", { type: "checkbox", checked: v, onchange: () => al(i.checked) });
    p.append(h("label", { className: "c" }, i, t));
    return i;
  },
  boton = (t, al, ex = {}) => h("button", { textContent: t, onclick: al, ...ex }),
  h2 = (t) => h("h2", { textContent: t }),
  h3 = (t) => h("h3", { textContent: t }),
  par = (t) => h("p", { textContent: t });
function paleta(p, cats, nota, cual = "cat") {
  const g = h("div", { className: "pz" }),
    llena = () => {
      const t = op.busca.toLowerCase();
      g.replaceChildren(
        ...Object.keys(M.kit)
          .filter(
            (n) =>
              (t ? lindo(n).includes(t) : M.kit[n].categoria === op[cual]) &&
              cats.includes(M.kit[n].categoria),
          )
          .map((n) => {
            const b = boton(
              "",
              () => {
                op.pieza = n;
                g.querySelectorAll("button").forEach((q) =>
                  q.setAttribute("aria-pressed", q === b),
                );
                nota?.(n);
                redibuja();
              },
              { title: lindo(n) },
            );
            b.setAttribute("aria-label", lindo(n));
            b.setAttribute("aria-pressed", n === op.pieza);
            b.append(
              h("img", { src: `/kit/piezas/${M.kit[n].archivos[0].f}`, alt: "", loading: "lazy" }),
            );
            return b;
          }),
      );
      if (!g.children.length) g.append(par("Ninguna pieza se llama así."));
    };
  const b = h("input", {
    type: "search",
    placeholder: "Buscar una pieza",
    value: op.busca,
    oninput: () => {
      op.busca = b.value;
      llena();
    },
  });
  b.style.cssText = "width:100%;margin-bottom:6px";
  b.setAttribute("aria-label", "Buscar una pieza");
  const f = h("div", { className: "f" });
  for (const [k, n] of [
    ["lugares", "Lugares"],
    ["arboles", "Plantas"],
    ["relieve", "Relieve"],
    ["campo", "Campo"],
    ["ciudad", "Ciudad"],
  ])
    if (cats.includes(k)) {
      const q = boton(n, () => {
        op[cual] = k;
        op.busca = b.value = "";
        f.querySelectorAll("button").forEach((z) => z.setAttribute("aria-pressed", z === q));
        llena();
      });
      q.setAttribute("aria-pressed", op[cual] === k);
      f.append(q);
    }
  p.append(b, f, g);
  llena();
}
function panel() {
  const p = $("panel"),
    sc = p.scrollTop;
  p.replaceChildren();
  p.hidden = false;
  if (jug) {
    p.append(
      h2("Vista de jugador"),
      par(
        "Clic en un lugar con enlace abre su página. Para seguir editando, apretá de nuevo «Ver como jugador».",
      ),
    );
    return;
  }
  if (util === "pieza") {
    p.append(h2("Poner una pieza"));
    campo(p, "Tamaño", op.tam, (v) => (op.tam = v), "range", { min: 0.3, max: 3, step: 0.05 });
    paleta(p, ["lugares", "arboles", "relieve", "campo", "ciudad"]);
    return;
  }
  if (util === "pincel") {
    p.append(
      h2("Pincel de paisaje"),
      par("Arrastrá para llenar de a muchas. Esquiva lugares, caminos y agua."),
    );
    const g = h("div", { className: "f" }),
      pon = (n) => {
        op.mezcla = n;
        panel();
      };
    for (const n in MEZCLAS) {
      const b = boton(n, () => pon(n));
      b.setAttribute("aria-pressed", op.mezcla === n);
      g.append(b);
    }
    p.append(g, h("div", { style: "height:12px" }));
    campo(p, "Ancho del pincel", op.radio, (v) => (op.radio = v), "range", {
      min: 12,
      max: 260,
      step: 1,
    });
    campo(p, "Cuántas", op.denso, (v) => (op.denso = v), "range", { min: 0, max: 1, step: 0.05 });
    campo(p, "Tamaño", op.tam, (v) => (op.tam = v), "range", { min: 0.3, max: 3, step: 0.05 });
    const d = h(
        "details",
        { open: !MEZCLAS[op.mezcla] },
        h("summary", { textContent: "Pintar con una sola pieza" }),
      ),
      q = h("div");
    d.append(q);
    paleta(
      q,
      ["arboles", "relieve", "campo", "ciudad"],
      () => {
        op.mezcla = "";
        g.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", false));
      },
      "catP",
    );
    p.append(d);
    return;
  }
  if (util === "goma") {
    p.append(
      h2("Goma"),
      par("Borra árboles, montañas y casas. No toca lugares, caminos ni zonas."),
    );
    campo(p, "Ancho", op.goma, (v) => (op.goma = v), "range", { min: 8, max: 200, step: 1 });
    return;
  }
  if (util === "camino") {
    p.append(
      h2("Camino"),
      par("Une dos lugares. Los jugadores lo ven cuando los dos están descubiertos."),
    );
    return;
  }
  if (util === "zona") {
    p.append(h2("Zona"), par("Un barrio, un bosque con nombre, un territorio."));
    return;
  }
  if (util === "calle" || util === "muralla") {
    p.append(h2(util === "calle" ? "Calle" : "Muralla"));
    campo(p, util === "calle" ? "Ancho" : "Altura", op.ancho, (v) => (op.ancho = v), "range", {
      min: 0.3,
      max: 3,
      step: 0.1,
    });
    return;
  }
  if (util === "terreno") {
    p.append(
      h2("Terreno y agua"),
      par("Dibujá las manchas que quieras y después pintalas todas juntas."),
    );
    const g = h("div", { className: "tr" });
    for (const n in TIERRAS) {
      const b = h(
        "button",
        {
          onclick: () => {
            op.tierra = n;
            cancela();
            panel();
            avisos();
            redibuja();
          },
        },
        h("i", { style: `background:${TIERRAS[n]}` }),
        n === "volcan" ? "Volcán" : n[0].toUpperCase() + n.slice(1),
      );
      b.setAttribute("aria-pressed", op.tierra === n);
      g.append(b);
    }
    p.append(g);
    if (op.tierra === "río")
      campo(p, "Ancho del río", op.ancho, (v) => (op.ancho = v), "range", {
        min: 0.3,
        max: 3,
        step: 0.1,
      });
    const n = pendientes(),
      b = boton(pintando ? `Pintando ${M.R[pintando].nombre}…` : "Pintar el suelo", repinta, {
        disabled: !!pintando || !n.length,
      });
    b.style.width = "100%";
    p.append(
      b,
      h("p", {
        textContent:
          n.length || pintando
            ? "Tarda alrededor de medio minuto por mapa. Mientras tanto podés seguir."
            : "No hay nada nuevo para pintar.",
        style: "margin-top:6px",
      }),
    );
    const L = Object.keys(M.R).flatMap(sueltos);
    if (L.length) {
      p.append(h3("Lo que dibujaste"));
      for (const s of L)
        p.append(
          h(
            "div",
            { className: "li" },
            h("span", {
              textContent: `${s.n[0].toUpperCase() + s.n.slice(1)} (${M.R[s.m].nombre})`,
            }),
            boton("Quitar", () => {
              M.R[s.m][s.k] = M.R[s.m][s.k].filter((o) => o !== s.o);
              if (!s.o.pend) M.R[s.m].repintar = 1;
              fija();
              panel();
            }),
          ),
        );
    }
    p.scrollTop = sc;
    return;
  }
  if (!sel.length) {
    p.append(h2("Mapas"));
    const g = h("div", { className: "mapas" }),
      rama = (m, n) => {
        const b = boton(M.R[m].nombre, () => entra(m));
        b.dataset.m = m;
        b.style.paddingLeft = 10 + n * 16 + "px";
        g.append(b);
        M.hijos[m].forEach((q) => rama(q, n + 1));
      };
    Object.keys(M.R)
      .filter((m) => !M.arbol[m].en)
      .sort((a) => (a === M.principal ? -1 : 1))
      .forEach((m) => rama(m, 0));
    p.append(g);
    migaT = "";
    p.append(h3("Mostrar"));
    for (const [k, t] of [
      ["relieve", "Paisaje, casas y murallas"],
      ["zonas", "Fronteras y zonas"],
      ["caminos", "Caminos"],
      ["lugares", "Lugares"],
      ["nombres", "Nombres"],
    ])
      tilde(p, t, M.ver[k], (v) => {
        M.ver[k] = v;
        redibuja();
      });
    const act = () => M.mapaEn(mundoDe((ancho - 220) / 2, alto / 2)),
      aislado = M.raiz !== M.principal;
    p.append(
      h("div", { style: "height:8px" }),
      h(
        "div",
        { className: "f" },
        boton(aislado ? "Volver al mundo entero" : "Ver solo este mapa", () => {
          const m = aislado ? M.principal : act(),
            v = vistaDe(aislado && !M.arbol[M.raiz].suelto ? M.raiz : m);
          M.raiz = m;
          sel = [];
          todo();
          vuela(v);
        }),
      ),
    );
    const d = h("details", {}, h("summary", { textContent: "Atajos" })),
      l = h("dl");
    for (const [a, b] of [
      ["Rueda", "Acercar y alejar"],
      ["Shift + arrastrar", "Elegir varias cosas"],
      ["Ctrl + D", "Duplicar"],
      ["[ y ]", "Achicar y agrandar"],
      ["Flechas", "Mover de a poquito"],
      ["Supr", "Quitar"],
      ["Ctrl + Z", "Deshacer"],
      ["Doble clic", "Entrar a una ciudad"],
      ["0", "Ver todo"],
      ["/", "Buscar"],
    ])
      l.append(h("dt", {}, h("kbd", { textContent: a })), h("dd", { textContent: b }));
    d.append(l);
    p.append(d);
    const e = h("details", {}, h("summary", { textContent: "Traer cambios del editor viejo" })),
      z = par(
        "Si habías editado en las páginas de antes: abrí esa página, apretá «Guardar receta» y arrastrá el archivo acá.",
      );
    e.append(
      z,
      boton("Elegir archivo", () => $("archivo").click()),
    );
    p.append(e);
    return;
  }
  if (sel.length > 1) {
    p.append(h2(`${sel.length} cosas elegidas`), par("Arrastrá una para mover todas juntas."));
    const b = sel.map((s) => s.o.ancho);
    campo(p, "Tamaño", 1, (v) => sel.forEach((s, i) => (s.o.ancho = UN(b[i] * v))), "range", {
      min: 0.3,
      max: 3,
      step: 0.05,
    });
    if (sel.some((s) => s.k === "lugares"))
      p.append(
        h(
          "div",
          { className: "f" },
          boton("Marcar descubiertos", () => {
            sel.forEach((s) => s.k === "lugares" && pone(s, "visto", true));
            fija();
            todo();
          }),
          boton("Ocultar", () => {
            sel.forEach((s) => s.k === "lugares" && pone(s, "visto", false));
            fija();
            todo();
          }),
        ),
      );
    p.append(
      h(
        "div",
        { className: "f", style: "margin-top:8px" },
        boton("Duplicar", duplica),
        boton("Quitar", quita),
      ),
    );
    return;
  }
  const s = sel[0],
    { k, o, m } = s,
    T = M.R[m],
    dentro = submapa(s),
    conNombre = ["lugares", "zonas", "islas"].includes(k);
  p.append(
    h2(
      conNombre
        ? o.nombre
        : {
            caminos: "Camino",
            relieve: lindo(o.pieza || "")[0]?.toUpperCase() + lindo(o.pieza || "").slice(1),
            calles: "Calle",
            muros: "Muralla",
          }[k],
    ),
    par(
      k === "caminos"
        ? `${M.lugar(m, o.de)?.nombre} a ${M.lugar(m, o.a)?.nombre}. Se ve cuando los dos lugares están descubiertos.`
        : `En ${T.nombre}`,
    ),
  );
  if (dentro) {
    const b = boton("Entrar a su mapa", () => entra(dentro));
    b.style.cssText = "width:100%;margin-bottom:12px";
    p.append(b);
  }
  if (conNombre) {
    const i = campo(p, "Nombre", o.nombre, (v) => {
      pone(s, "nombre", v);
      p.querySelector("h2").textContent = v;
    });
    i.maxLength = 120;
    campo(p, "Enlace a su página", o.enlace || "", (v) => pone(s, "enlace", v.trim()), "text", {
      placeholder: "Pegá acá la dirección de la página",
    });
    tilde(p, "Descubierto por los jugadores", !!o.visto, (v) => {
      pone(s, "visto", v);
      fija();
    });
  }
  if (k === "zonas") {
    tilde(p, "Tierra libre (sin borde ni color)", !!o.libre, (v) => {
      pone(s, "libre", v);
      fija();
      panel();
    });
    if (!o.libre) campo(p, "Color", o.color, (v) => pone(s, "color", v), "color");
    p.append(
      par(
        "Tirá de los puntos blancos para correr el borde: se estira parejo, y entre dos reinos se mueven los dos.",
      ),
    );
  }
  if (k === "lugares" || k === "relieve") {
    p.append(h("div", { style: "height:8px" }));
    campo(p, "Tamaño", o.ancho, (v) => (o.ancho = v), "range", {
      min: 5 * ES(m),
      max: 140 * Math.max(1, ES(m) * 0.75),
      step: 1,
    });
    const g = M.kit[o.pieza].categoria;
    campo(p, "Dibujo", o.pieza, (v) => (o.pieza = v), "select", {
      op: Object.keys(M.kit)
        .filter((n) => M.kit[n].categoria === g)
        .map((n) => [n, lindo(n)]),
    });
  }
  if (k === "calles")
    campo(p, "Ancho", o.ancho, (v) => (o.ancho = v), "range", { min: 6, max: 70, step: 1 });
  if (k === "muros") {
    campo(p, "Altura", o.alto || 36, (v) => (o.alto = v), "range", {
      min: 14,
      max: Math.max(90, 14 * ES(m)),
      step: 1,
    });
    campo(p, "Torres", o.torre || 38, (v) => (o.torre = v), "range", {
      min: 14,
      max: Math.max(100, 18 * ES(m)),
      step: 1,
    });
    campo(
      p,
      "Estilo",
      o.estilo || "piedra",
      (v) => {
        o.estilo = v;
        fija();
      },
      "select",
      {
        op: [
          ["piedra", "Piedra gris"],
          ["castillo", "Como el castillo"],
        ],
      },
    );
  }
  if (["calles", "muros", "caminos"].includes(k))
    p.append(par("Arrastrá los puntos blancos para darle forma. Doble clic en uno lo quita."));
  const f = h("div", { className: "f", style: "margin-top:10px" });
  if (/^https?:/.test(o.enlace || ""))
    f.append(boton("Abrir enlace", () => open(o.enlace, "_blank", "noopener")));
  if (k === "relieve")
    f.append(
      boton("Otra forma", () => {
        o.v = (o.v || 0) + 1;
        fija();
      }),
    );
  if (k === "lugares" || k === "relieve") f.append(boton("Duplicar", duplica));
  if (k !== "islas" && !(k === "zonas" && Object.values(M.arbol).some((t) => t.zona === claveZ(o))))
    f.append(boton("Quitar", quita));
  p.append(f);
  const e = M.arbol[m].en;
  if (
    k === "lugares" &&
    e &&
    o.tipo !== "salida" &&
    m !== M.raiz &&
    !(comparte(o.id) && M.lugar(e, o.id))
  ) {
    const b = boton("Que se vea también de más lejos", () => {
      asegura(m, o, e);
      fija();
      todo();
      avisa(`Ahora también está en ${M.R[e].nombre}.`);
    });
    b.style.cssText = "width:100%;margin-top:6px";
    p.append(b);
  }
}
function todo() {
  document.querySelectorAll("#tools button").forEach((b) => {
    b.setAttribute("aria-pressed", b.dataset.k === util && !jug);
    b.disabled = jug;
  });
  $("jugador").setAttribute("aria-pressed", jug);
  botones();
  panel();
  avisos();
  redibuja();
}

// ---------- buscador
const lista = () => {
  const v = new Map();
  for (const m in M.R) {
    v.set("m:" + m, { n: M.R[m].nombre, d: "Mapa", f: () => entra(m) });
    if (M.arbol[m].suelto) continue;
    for (const l of M.R[m].lugares)
      if (l.tipo !== "salida" && !(jug && !l.visto)) {
        const k = comparte(l.id) ? l.id : `${m}/${l.id}`;
        if (!v.has(k) || m === M.principal)
          v.set(k, {
            n: l.nombre,
            d: M.R[m === M.principal ? M.dueno(m, l.x, l.y) || m : m].nombre,
            f: () => {
              if (M.raiz !== M.principal) M.raiz = M.principal;
              irA(m, l);
            },
          });
      }
  }
  return [...v.values()];
};
const llano = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
let hall = [],
  hi = 0;
function busca() {
  const t = llano($("q").value.trim()),
    c0 = $("hallado");
  hall = t
    ? lista()
        .filter((l) => llano(l.n).includes(t))
        .sort(
          (a, b) =>
            llano(a.n).indexOf(t) - llano(b.n).indexOf(t) ||
            a.n.localeCompare(b.n, "es", { numeric: true }),
        )
        .slice(0, 12)
    : [];
  hi = 0;
  c0.hidden = !t;
  c0.replaceChildren(
    ...hall.map((l, i) => {
      const b = h("button", { onclick: () => va(i) }, l.n, h("small", { textContent: l.d }));
      b.setAttribute("role", "option");
      b.setAttribute("aria-selected", i === hi);
      return b;
    }),
  );
  if (t && !hall.length) c0.append(par("No hay ningún lugar con ese nombre."));
}
const va = (i) => {
  const l = hall[i];
  if (!l) return;
  $("q").value = "";
  busca();
  $("q").blur();
  l.f();
};
$("q").oninput = $("q").onfocus = busca;
$("q").onblur = () =>
  setTimeout(() => {
    if (document.activeElement?.parentElement !== $("hallado")) $("hallado").hidden = true;
  }, 150);
$("q").onkeydown = (e) => {
  if (e.key === "Enter") va(hi);
  else if (e.key.startsWith("Arrow") && hall.length && /Up|Down/.test(e.key)) {
    e.preventDefault();
    hi = (hi + (e.key === "ArrowDown" ? 1 : -1) + hall.length) % hall.length;
    [...$("hallado").children].forEach((b, i) => b.setAttribute("aria-selected", i === hi));
  }
};

// ---------- imagen y archivos
const baja = (b, n) => {
  const a = h("a", { href: URL.createObjectURL(b), download: n });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
async function imagen({ m, vista, nombres, jugador, simple }) {
  const w = 4000,
    q = m && M.marco(m),
    al = m ? 3000 : Math.round((w * alto) / ancho),
    v = m
      ? { x: q.x + q.w / 2, y: q.y + q.h / 2, k: w / q.w }
      : { ...vista, k: (vista.k * w) / ancho },
    l = h("canvas", { width: w, height: al }),
    g = l.getContext("2d"),
    fin = performance.now() + 60000,
    o = { jugador, nombres, guarda: false, detalle: m ? (simple ? 0.01 : 0) : vista.k };
  M.tope = 9;
  while (M.pinta(g, w, al, v, o)) {
    if (performance.now() > fin) throw new Error("tarda");
    await new Promise((s) => setTimeout(s, 200));
  }
  await new Promise((s) => setTimeout(s, 400));
  M.pinta(g, w, al, v, o);
  M.tope = 3;
  return new Promise((s) => l.toBlob(s, "image/webp", 0.92));
}
$("wiki").onclick = async () => {
  const b = $("wiki");
  b.disabled = true;
  try {
    // Primero termina de guardarse lo último
    for (let i = 0; sucio.size && !choque && i < 50; i++)
      await new Promise((s) => setTimeout(s, 200));
    if (sucio.size) throw 0;
    const r = await fetch("/api/wiki");
    if (!r.ok) throw 0;
    baja(await r.blob(), "atlas.zip");
    avisa("Listo. En la wiki: Mapas, «Importar atlas», y elegí atlas.zip.");
  } catch {
    avisa("No pude armar el archivo. Fijate que diga «Todo guardado» y probá de nuevo.");
  }
  b.disabled = false;
};
$("imagen").onclick = () => {
  const d = $("dlg"),
    a = M.mapaEn(mundoDe((ancho - 220) / 2, alto / 2)),
    o = { que: "mapa", nombres: true, jugador: true, simple: false },
    f = h("div");
  d.replaceChildren(h2("Guardar imagen"), f);
  campo(f, "Qué guardar", "mapa", (v) => (o.que = v), "select", {
    op: [
      ["mapa", M.R[a].nombre],
      ["vista", "Lo que se ve ahora en pantalla"],
    ],
  });
  tilde(f, "Con nombres", true, (v) => (o.nombres = v));
  tilde(f, "Versión para jugadores (sin lo oculto)", true, (v) => (o.jugador = v));
  if (M.hijos[a].length)
    tilde(f, "Dibujo simple, sin el detalle de los mapas de adentro", false, (v) => (o.simple = v));
  const b = boton("Guardar", async () => {
    b.disabled = true;
    b.textContent = "Preparando…";
    const n = llano(o.que === "mapa" ? M.R[a].nombre : "vista-" + M.R[a].nombre).replaceAll(
      " ",
      "-",
    );
    try {
      baja(
        await imagen({ m: o.que === "mapa" ? a : null, vista: { ...cam }, ...o }),
        `${n}${o.jugador ? "-jugador" : ""}.webp`,
      );
      d.close();
    } catch {
      b.textContent = "No se pudo. Probar de nuevo";
      b.disabled = false;
    }
  });
  d.append(
    h(
      "div",
      { className: "f", style: "margin-top:16px" },
      boton("Cancelar", () => d.close()),
      b,
    ),
  );
  d.showModal();
};
async function trae(f) {
  try {
    const r = JSON.parse(await f.text());
    if (!["lugares", "zonas", "relieve", "caminos"].every((k) => Array.isArray(r[k]))) throw 0;
    const m = Object.keys(M.R).find((m) => M.R[m].nombre === r.nombre);
    if (!m) return avisa(`No encuentro ningún mapa que se llame «${r.nombre}».`);
    const v = M.R[m];
    for (const k of ["islas", "calles", "muros", "terrenos", "agua", "rios", "costa"])
      if (!r[k]) r[k] = v[k];
    M.R[m] = M.completa(r);
    sel = [];
    M.cambio();
    fija();
    entra(m);
    todo();
    avisa(`Listo: traje tus cambios de «${r.nombre}». Ctrl+Z los saca.`);
  } catch {
    avisa("Ese archivo no es una receta de mapa. No cambié nada.");
  }
}
$("archivo").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (f) trae(f);
};
ondragover = (e) => e.preventDefault();
ondrop = (e) => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (f) trae(f);
};

$("deshacer").onclick = () => vuelve(hist, futuro);
$("rehacer").onclick = () => vuelve(futuro, hist);
$("mas").onclick = () => acerca(1.5);
$("menos").onclick = () => acerca(1 / 1.5);
$("mundo").onclick = () => vuela(vistaDe(M.raiz));
$("jugador").onclick = () => {
  jug = !jug;
  cancela();
  sel = [];
  util = "mover";
  c.style.cursor = "";
  todo();
};
// arranque: lo que quedo sin guardar la vez pasada, y la ultima vista
let rescate = 0;
for (const m in M.R)
  try {
    const g = JSON.parse(localStorage.getItem("atlas:pend:" + m));
    if (g && g[0] === vers[m] && g[1] !== S[m]) {
      M.R[m] = M.completa(JSON.parse(g[1]));
      rescate++;
    }
  } catch {}
mide();
addEventListener("resize", mide);
Object.assign(cam, vistaDe(M.principal));
try {
  const v = JSON.parse(localStorage.getItem("atlas:vista"));
  if (v?.every(Number.isFinite)) {
    [cam.x, cam.y] = v;
    cam.k = tope(v[2]);
  }
} catch {}
estado("Todo guardado");
if (rescate) {
  M.cambio();
  fija();
}
todo();
setInterval(
  () =>
    fetch("/api/hola").catch(() =>
      estado("El programa se cerró: abrí de nuevo «Abrir mapas». No cierres esta pestaña.", true),
    ),
  60000,
);
window.atlas = {
  M,
  cam,
  op,
  vuela,
  vistaDe,
  entra,
  guarda,
  imagen,
  get sel() {
    return sel;
  },
  get util() {
    return util;
  },
  get sucio() {
    return sucio.size;
  },
};
