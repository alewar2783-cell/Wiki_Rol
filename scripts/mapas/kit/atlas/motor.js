// Motor del atlas: junta todos los mapas en uno solo y dibuja, segun el zoom, el nivel de detalle que toca.
// No sabe nada de botones ni de donde se guarda: sirve igual en esta PC o adentro de la wiki.
// Coordenadas: todo mapa se ubica en las del mapa raíz. A[m] = {x, y, s}: punto del mapa m -> mundo = x + s * px.
export const W = 2000,
  H = 1500,
  TIN = "#261e18";
const DESDE = [1.12, 1.42]; // zoom del mapa de arriba (px por unidad) en que empieza y termina de aparecer el de adentro
const LEJOS = 42; // cuanto se extiende un reino mas alla de su borde (costa, playas), en unidades del mapa de arriba
export const suave = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const comparte = (id) => /^[vmc]\d+$|^n[a-z0-9]{6,}$/.test(id); // el mismo lugar visto en varios mapas
export const claveZ = (z) => z.clave || z.nombre; // un reino se puede renombrar sin perder su mapa
export const pie = (l) => [l.x, l.y - l.ancho * 0.3];
const PLANAS = /^(campos|huerta|plaza|jardin|charco|practica)$/,
  plano = (o) => (PLANAS.test(o.pieza) ? -1e6 : 0);
const lienzo = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

// curva suave que pasa por todos los puntos, como lista de puntos seguidos
export function curva(p, n = 14) {
  const r = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i],
      b = p[i],
      c = p[i + 1],
      e = p[i + 2] || c,
      u = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6],
      v = [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6];
    for (let j = 1; j <= n; j++) {
      const t = j / n,
        q = 1 - t;
      r.push(
        [0, 1].map(
          (k) => q * q * q * b[k] + 3 * q * q * t * u[k] + 3 * q * t * t * v[k] + t * t * t * c[k],
        ),
      );
    }
  }
  return r;
}
export function distancia(p, x, y) {
  // a un poligono: negativa adentro
  let d = Infinity,
    c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const ax = p[j][0],
      ay = p[j][1],
      bx = p[i][0],
      by = p[i][1],
      dx = bx - ax,
      dy = by - ay,
      t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))),
      ex = x - ax - t * dx,
      ey = y - ay - t * dy;
    d = Math.min(d, ex * ex + ey * ey);
    if (by > y !== ay > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx) c = !c;
  }
  return (c ? -1 : 1) * Math.sqrt(d);
}
export function aTrazo(p, x, y) {
  let d = Infinity;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1],
      dx = p[i][0] - ax,
      dy = p[i][1] - ay,
      t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return d;
}

export class Motor {
  constructor(datos, ruta = "") {
    this.R = {};
    this.info = {};
    this.kit = datos.piezas;
    this.ruta = ruta;
    this.arbol = datos.atlas.mapas;
    this.principal = datos.atlas.raiz;
    this.raiz = this.principal;
    for (const m in datos.mapas) {
      const { receta, ...i } = datos.mapas[m];
      this.info[m] = i;
      this.R[m] = this.completa(receta);
    }
    for (const m in this.R) this.arbol[m] ||= { suelto: true };
    this.A = {};
    for (const m in this.R) this.ubica(m);
    this.hijos = {};
    for (const m in this.R)
      this.hijos[m] = Object.keys(this.R).filter((h) => this.arbol[h].en === m);
    this.img = {};
    this.suelos = {};
    this.masc = {};
    this.llego = {};
    this.vers = 1;
    this.memo = new WeakMap();
    this.fijo = false; // nada se edita: caminos y calles se calculan una sola vez
    this.vistos = [];
    this.alCargar = () => {};
    this.ver = { relieve: true, zonas: true, caminos: true, lugares: true, nombres: true };
  }
  completa(r) {
    for (const k of ["islas", "calles", "muros", "terrenos", "agua", "rios"]) r[k] ||= [];
    return r;
  }
  ubica(m) {
    if (this.A[m]) return this.A[m];
    const t = this.arbol[m];
    if (!t.en) return (this.A[m] = { x: 0, y: 0, s: 1 });
    const p = this.ubica(t.en);
    return (this.A[m] = {
      s: p.s / t.escala,
      x: p.x + p.s * (t.centro[0] - W / 2 / t.escala),
      y: p.y + p.s * (t.centro[1] - H / 2 / t.escala),
    });
  }
  aMundo(m, p) {
    const a = this.A[m];
    return [a.x + a.s * p[0], a.y + a.s * p[1]];
  }
  aMapa(m, q) {
    const a = this.A[m];
    return [(q[0] - a.x) / a.s, (q[1] - a.y) / a.s];
  }
  marco(m) {
    const a = this.A[m];
    return { x: a.x, y: a.y, w: W * a.s, h: H * a.s };
  }
  lugar(m, id) {
    return this.R[m].lugares.find((l) => l.id === id);
  }
  cambio() {
    this.vers++;
  } // se llama despues de editar: rehace mascaras y duenos

  hereda(o) {
    // los mismos mapas con datos nuevos: se queda con las imagenes que el otro ya bajo
    for (const m in o.R) if (o.info[m].suelo !== this.info[m]?.suelo) o.tira(m);
    for (const k of ["img", "suelos", "masc", "llego"]) this[k] = o[k];
    this.vers = o.vers + 1;
  }

  // --- quien manda en cada punto de un mapa: el submapa que lo cubre, o null
  zonaDe(h) {
    return this.R[this.arbol[h].en].zonas.find((z) => claveZ(z) === this.arbol[h].zona)?.puntos;
  }
  dueno(m, x, y) {
    let mejor = null,
      d = LEJOS;
    for (const h of this.hijos[m]) {
      const t = this.arbol[h],
        hw = W / 2 / t.escala,
        hh = H / 2 / t.escala,
        u = (x - t.centro[0]) / hw,
        v = (y - t.centro[1]) / hh;
      if (Math.abs(u) > 0.97 || Math.abs(v) > 0.97) continue;
      if (t.lugar) {
        if (u ** 4 + v ** 4 < 0.75) return h;
        continue;
      }
      const z = this.zonaDe(h);
      if (!z) continue;
      const q = distancia(z, x, y);
      if (q < d) {
        d = q;
        mejor = h;
      }
    }
    return mejor;
  }
  duenoDe(m, o, x = o.x, y = o.y) {
    const g = this.memo.get(o);
    if (g && g.v === this.vers && g.x === x && g.y === y && g.m === m) return g.d;
    let d = this.hijos[m].length ? this.dueno(m, x, y) : null;
    if (!d && !o.id)
      for (const h of this.hijos[m])
        if (
          this.arbol[h].lugar &&
          [-0.4, 0, 0.4].some((f) => this.dueno(m, x + o.ancho * f, y - o.ancho * 0.5) === h)
        )
          d = h;
    this.memo.set(o, { v: this.vers, x, y, m, d });
    return d;
  }
  propio(m, o) {
    // este objeto lo dibuja este mapa, o cae en terreno de un vecino?
    if (m === this.raiz) return true;
    const e = this.arbol[m].en;
    if (!e) return false;
    const g = (this.memo2 ||= new WeakMap()),
      c = g.get(o);
    if (c && c.v === this.vers && c.x === o.x && c.y === o.y) return c.p;
    const [x, y] = this.aMapa(e, this.aMundo(m, [o.x, o.y])),
      p = this.dueno(e, x, y) === m;
    g.set(o, { v: this.vers, x: o.x, y: o.y, p });
    return p;
  }
  recuerda(o, firma, calcula) {
    // con `fijo`, lo que ya se calculo para este objeto; `firma` dice de que mas depende
    if (!this.fijo) return calcula();
    const g = (this.memo4 ||= new WeakMap()),
      c = g.get(o);
    if (c && c.v === this.vers && c.firma === firma) return c.r;
    const r = calcula();
    g.set(o, { v: this.vers, firma, r });
    return r;
  }
  niveles(k, jugador = false) {
    // cuanto se ve cada mapa con este zoom (0 a 1). Un jugador no entra a un lugar que no descubrio
    const a = {};
    const baja = (m, v) => {
      a[m] = v;
      for (const h of this.hijos[m])
        baja(
          h,
          jugador && this.arbol[h].lugar && !this.lugar(m, this.arbol[h].lugar)?.visto
            ? 0
            : Math.min(v, suave(...DESDE, k * this.A[m].s)) * (this.llego[h] ?? 0),
        );
    };
    baja(this.raiz, 1);
    return a;
  }

  // --- de donde sale cada imagen: la wiki cambia estas tres
  urlPieza(f) {
    return `${this.ruta}kit/piezas/${f}`;
  }
  urlSuelo(m) {
    return `${this.ruta}mapas/${m}/suelo.webp?v=${this.info[m].suelo}`;
  }
  urlIsla(m, id) {
    return `${this.ruta}mapas/${m}/isla-${id}.webp?v=${this.info[m].suelo}`;
  }

  // --- imagenes, que se piden recien cuando hacen falta
  sprite(pieza, v = 0) {
    const t = this.kit[pieza];
    if (!t) return null;
    const a = t.archivos[Math.abs(v || 0) % t.archivos.length],
      i = (this.img[a.f] ||= this.pide(this.urlPieza(a.f)));
    return { a, i };
  }
  pide(u) {
    const i = new Image();
    let n = 0;
    i.onload = () => {
      i.lista = true;
      this.alCargar();
    };
    i.onerror = () => {
      if (n++ < 6)
        setTimeout(() => {
          i.src = u + (u.includes("?") ? "&" : "?") + "r=" + n;
        }, 600 * n);
    };
    i.src = u;
    return i;
  }
  mascara(m) {
    // hasta donde llega el dibujo de un submapa, con el borde esfumado
    const c = this.masc[m];
    if (c?.v === this.vers) return c.c;
    const t = this.arbol[m],
      w = 200,
      h = 150,
      l = lienzo(w, h),
      x = l.getContext("2d"),
      d = x.createImageData(w, h),
      hermanos = this.hijos[t.en]
        .filter((q) => this.arbol[q].zona)
        .map((q) => [q === m, this.zonaDe(q)])
        .filter((q) => q[1]);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const u = ((i + 0.5) / w) * 2 - 1,
          v = ((j + 0.5) / h) * 2 - 1;
        let a;
        if (t.lugar) a = 1 - suave(0.5, 0.85, u ** 4 + v ** 4);
        else {
          const px = t.centro[0] + (u * W) / 2 / t.escala,
            py = t.centro[1] + (v * H) / 2 / t.escala;
          let yo = 1e9,
            otro = 1e9;
          for (const [es, z] of hermanos) {
            const q = distancia(z, px, py);
            if (es) yo = q;
            else otro = Math.min(otro, q);
          }
          a =
            suave(-3.5, 3.5, otro - yo) *
            (1 - suave(LEJOS - 14, LEJOS, yo)) *
            (1 - suave(0.93, 0.995, Math.max(Math.abs(u), Math.abs(v))));
        }
        d.data[(j * w + i) * 4 + 3] = a * 255;
      }
    x.putImageData(d, 0, 0);
    this.masc[m] = { v: this.vers, c: l };
    return l;
  }
  suelo(m, fino) {
    // el piso pintado del mapa, ya recortado; en dos tamanos
    const solo = m === this.raiz,
      n = fino ? 2 : 1,
      clave = `${m}:${n}`,
      s = this.suelos[clave];
    if (s?.c && (solo || !this.hermano(m) || s.v === this.vers || s.ocupado)) return s;
    if (!s) {
      const q = (this.suelos[clave] = { uso: 0 });
      fetch(this.urlSuelo(m))
        .then((r) => (r.ok ? r.blob() : Promise.reject(r.status)))
        .then((b) =>
          createImageBitmap(b, { resizeWidth: W * n, resizeHeight: H * n, resizeQuality: "high" }),
        )
        .then((b) => {
          q.b = b;
          q.c = b;
          this.recorta(m, q, n);
          this.aparece(m);
          this.libera(clave);
          this.alCargar();
        })
        .catch(() => {
          q.error = true;
          this.falla?.();
          setTimeout(() => {
            delete this.suelos[clave];
            this.alCargar();
          }, 3000);
        });
      return null;
    }
    if (s.b) this.recorta(m, s, n);
    return s.c ? s : null;
  }
  hermano(m) {
    return this.arbol[m].en;
  }
  recorta(m, q, n) {
    q.v = this.vers;
    if (!this.arbol[m].en) return;
    const l = q.m || lienzo(W * n, H * n),
      x = l.getContext("2d");
    x.globalCompositeOperation = "copy";
    x.drawImage(q.b, 0, 0);
    x.globalCompositeOperation = "destination-in";
    x.imageSmoothingQuality = "high";
    x.drawImage(this.mascara(m), 0, 0, W * n, H * n);
    q.m = l;
  }
  aparece(m) {
    if (this.llego[m] != null) return;
    const t0 = performance.now(),
      f = () => {
        this.llego[m] = Math.min(1, (performance.now() - t0) / 350);
        this.alCargar();
        if (this.llego[m] < 1) requestAnimationFrame(f);
      };
    this.llego[m] = 0;
    f();
  }
  libera(menos) {
    const g = Object.entries(this.suelos)
      .filter(([k, s]) => k.endsWith(":2") && s.c && k !== menos)
      .sort((a, b) => a[1].uso - b[1].uso);
    while (g.length > (this.tope || 3)) {
      const [k, s] = g.shift();
      s.b.close();
      delete this.suelos[k];
    }
  }
  tira(m) {
    for (const n of [1, 2]) {
      this.suelos[`${m}:${n}`]?.b?.close();
      delete this.suelos[`${m}:${n}`];
    }
    for (const k in this.img) if (k.startsWith(m + "/")) delete this.img[k];
  }

  // --- caminos: los que cruzan de un reino a otro se dibujan desde el mapa de arriba, asi no se cortan en la frontera
  punta(m, id, a, ref) {
    // donde esta hoy un lugar, segun que version se ve
    const l = this.lugar(m, id);
    if (!l) return null;
    let p = this.aMundo(m, pie(l));
    const h = this.duenoDe(m, l);
    if (h && a[h] > 0) {
      const q = this.lugar(h, id),
        f = a[h];
      const s =
        this.arbol[h].lugar === id && ref
          ? this.salidas(h)
              .map((p) => this.aMundo(h, p))
              .sort(
                (u, v) =>
                  Math.hypot(u[0] - ref[0], u[1] - ref[1]) -
                  Math.hypot(v[0] - ref[0], v[1] - ref[1]),
              )[0]
          : null;
      if (q || s) {
        const r = s || this.punta(h, id, a, ref);
        p = [p[0] + (r[0] - p[0]) * f, p[1] + (r[1] - p[1]) * f];
      }
    }
    return p;
  }
  camino(m, c, a) {
    // si llega a una ciudad que ya se ve por dentro, termina en la salida que le queda mas cerca
    const d = this.punta(m, c.de, a),
      h = this.punta(m, c.a, a);
    if (!d || !h) return null;
    const por = c.por.map((p) => this.aMundo(m, p)),
      u = this.punta(m, c.de, a, por.find((p) => !this.enCiudad(p, a)) || h),
      v = this.punta(m, c.a, a, por.findLast((p) => !this.enCiudad(p, a)) || d);
    return curva([u, ...por.filter((p) => !(this.enCiudad(p, a) > 0.5)), v]);
  }
  salidas(h) {
    const c = this.R[h].calles
      .flatMap((c) => [c.puntos[0], c.puntos.at(-1)])
      .filter((p) => Math.abs((p[0] / W) * 2 - 1) > 0.88 || Math.abs((p[1] / H) * 2 - 1) > 0.88);
    return c.length
      ? c
      : this.R[h].lugares.filter((l) => l.tipo === "salida").map((l) => [l.x, l.y]);
  }
  enCiudad(q, a) {
    for (const h in this.arbol)
      if (this.arbol[h].lugar && a[h] > 0) {
        const p = this.aMapa(this.arbol[h].en, q);
        if (this.dueno(this.arbol[h].en, ...p) === h) return a[h];
      }
    return 0;
  }

  corridas(m, c, a) {
    // un camino, partido donde entra o sale de una ciudad que ya se ve por dentro: ese pedazo se desvanece
    const linea = this.camino(m, c, a);
    if (!linea) return null;
    if (!this.hijos[m].some((q) => this.arbol[q].lugar && a[q] > 0))
      return { linea, partes: [{ en: null, p: linea }] };
    const partes = [];
    let parte = null;
    for (const q of linea) {
      const d = this.dueno(m, ...this.aMapa(m, q)),
        en = d && this.arbol[d].lugar ? d : null;
      if (parte && en !== parte.en) {
        parte.p.push(q);
        parte = null;
      }
      if (!parte) partes.push((parte = { en, p: [] }));
      parte.p.push(q);
    }
    return { linea, partes };
  }

  // --- dibujo. cam = {x, y, k}: centro en el mundo y px por unidad. Devuelve si falta cargar algo
  pinta(
    x,
    w,
    h,
    cam,
    {
      jugador = false,
      sel = null,
      dpr = 1,
      nombres = this.ver.nombres,
      guarda = true,
      detalle = 0,
      apuro = false, // en pleno gesto: usa los suelos grandes que ya estan, sin pedir otros
    } = {},
  ) {
    const a = this.niveles(detalle || cam.k, jugador),
      k = cam.k;
    if (guarda) this.k0 = k;
    const X = (q) => (q - cam.x) * k + w / 2,
      Y = (q) => (q - cam.y) * k + h / 2,
      mapas = Object.keys(a).filter((m) => a[m] > 0 && this.asoma(m, cam, w, h)),
      vistos = [],
      oculto = (o) => jugador && !o.visto,
      ver = this.ver;
    let falta = false;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.globalAlpha = 1;
    x.fillStyle = "#3a5058";
    x.fillRect(0, 0, w, h);
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = "high";
    const base = (m) => {
        const s = this.A[m].s * k;
        x.setTransform(dpr * s, 0, 0, dpr * s, dpr * X(this.A[m].x), dpr * Y(this.A[m].y));
        return s;
      },
      pantalla = () => x.setTransform(dpr, 0, 0, dpr, 0, 0);
    // pedir lo que esta por aparecer
    const pide = (m) => {
      for (const c of this.hijos[m])
        if ((detalle || k) * this.A[m].s > DESDE[0] * 0.8 && this.asoma(c, cam, w, h)) {
          if (!this.suelo(c, false)) falta = true;
          if (a[m] > 0 || this.llego[m] == null) pide(c);
        }
    };
    pide(this.raiz);
    // 1. pisos. En detalle, solo los que entran en memoria: primero el mapa mas de adentro, despues el mas al medio
    const lejos = (m) => {
        const q = this.marco(m);
        return Math.hypot(q.x + q.w / 2 - cam.x, q.y + q.h / 2 - cam.y);
      },
      finos = mapas
        .filter((m) => this.A[m].s * k * dpr > 1.05)
        .sort((p, q) => this.A[p].s - this.A[q].s || lejos(p) - lejos(q))
        .slice(0, (this.tope || 3) + 1);
    for (const m of mapas) {
      const fino = finos.includes(m);
      let q = fino && !(apuro && !this.suelos[`${m}:2`]?.c) ? this.suelo(m, true) : null;
      if (!q) {
        if (fino) falta = true;
        q = this.suelo(m, false);
      }
      if (!q) {
        falta = true;
        continue;
      }
      q.uso = performance.now();
      base(m);
      x.globalAlpha = a[m];
      x.drawImage(m === this.raiz ? q.b : q.m || q.b, 0, 0, W, H);
      for (const o of this.R[m].islas) {
        const c = this.info[m].islas[o.id];
        if (!c || oculto(o)) continue;
        const i = (this.img[`${m}/${o.id}`] ||= this.pide(this.urlIsla(m, o.id)));
        if (!i.lista) {
          falta = true;
          continue;
        }
        x.globalAlpha = a[m] * (o.visto ? 1 : 0.75);
        x.drawImage(i, ...c);
        if (guarda) vistos.push({ t: "islas", m, k: "islas", o, costa: o.costa });
      }
    }
    if (this.raiz === this.principal) {
      pantalla();
      const q = this.marco(this.raiz),
        l = X(q.x),
        r = X(q.x + q.w),
        t = Y(q.y),
        b = Y(q.y + q.h),
        f = 90 * k;
      x.globalAlpha = 1; // el mar se pierde hacia afuera
      for (const [x0, y0, x1, y1, ...caja] of [
        [l, 0, l + f, 0, l - 2, t - 2, f, b - t + 4],
        [r, 0, r - f, 0, r - f + 2, t - 2, f, b - t + 4],
        [0, t, 0, t + f, l - 2, t - 2, r - l + 4, f],
        [0, b, 0, b - f, l - 2, b - f + 2, r - l + 4, f],
      ]) {
        const g = x.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, "#3a5058");
        g.addColorStop(1, "#3a505800");
        x.fillStyle = g;
        x.fillRect(...caja);
      }
    }
    // 2. calles, 3. paisaje
    const cosas = [];
    for (const m of mapas) {
      const R = this.R[m],
        s = this.A[m].s * k,
        ax = X(this.A[m].x),
        ay = Y(this.A[m].y);
      if (!ver.relieve) continue;
      if (R.calles.length) {
        base(m);
        x.lineJoin = "round";
        x.lineCap = "butt";
        x.globalAlpha = a[m];
        const L = R.calles.map((c) =>
          this.recuerda(c, "", () => {
            const l = curva(c.puntos);
            return { t: trazo(l), linea: l.map((p) => this.aMundo(m, p)) };
          }),
        );
        for (const [dw, f, col] of [
          [3.4, 1, "#4a3a28"],
          [0, 1, "#cdb68a"],
          [0, 0.6, "#c1a97c"],
          [0, 0.3, "#d2bd94"],
        ])
          R.calles.forEach((c, i) => {
            x.strokeStyle = col;
            x.lineWidth = c.ancho * f + dw;
            x.stroke(L[i].t);
          });
        if (guarda)
          R.calles.forEach((c, i) =>
            vistos.push({
              t: "calles",
              m,
              k: "calles",
              o: c,
              linea: L[i].linea,
              ancho: c.ancho * s,
            }),
          );
      }
      for (const o of R.relieve) {
        const sx = ax + o.x * s,
          sy = ay + o.y * s,
          sw = o.ancho * s;
        if (sw < 2.2 || sx + sw < 0 || sx - sw > w || sy < 0 || sy - sw * 3 > h) continue;
        if (!this.propio(m, o)) continue;
        const d = this.duenoDe(m, o),
          v = a[m] * (d ? 1 - (a[d] || 0) : 1);
        if (v > 0.01) cosas.push({ y: sy + plano(o), m, k: "relieve", o, sx, sy, sw, v });
      }
      for (const o of R.muros)
        this.tramos(o).forEach((q) => {
          const sy = ay + q.y * s;
          if (q.torre)
            cosas.push({
              y: sy,
              m,
              k: "muros",
              o,
              d: q.torre,
              sx: ax + q.torre.x * s,
              sy: ay + q.torre.y * s,
              sw: q.torre.ancho * s,
              v: a[m],
            });
          else cosas.push({ y: sy, m, k: "muros", o, tramo: q.t, v: a[m] });
        });
    }
    const estampa = (q) => {
      const g = this.sprite((q.d || q.o).pieza, (q.d || q.o).v);
      if (!g) return;
      q.sh = (q.sw * g.a.h) / g.a.w;
      if (!g.i.lista) {
        falta = true;
        return;
      }
      x.globalAlpha = q.v;
      x.drawImage(g.i, q.sx - q.sw / 2, q.sy - q.sh, q.sw, q.sh);
      if (guarda && q.v > 0.5) {
        q.g = g;
        vistos.push(q);
      }
    };
    cosas.sort((p, q) => p.y - q.y);
    pantalla();
    for (const q of cosas) {
      if (!q.tramo) {
        estampa(q);
        continue;
      }
      base(q.m);
      x.globalAlpha = q.v;
      for (const t of q.tramo) {
        if (t.f) {
          x.fillStyle = t.f;
          x.fill(t.d);
        }
        x.strokeStyle = t.s;
        x.lineWidth = t.w;
        x.setLineDash(t.da || []);
        x.stroke(t.d);
      }
      x.setLineDash([]);
      pantalla();
      if (guarda) vistos.push(q);
    }
    // 4. fronteras: cada reino dibuja la suya, con el detalle del nivel que se ve
    const fino = Math.max(0.8, Math.min(2.4, 0.9 + k * 0.5)) * Math.max(1, w / 1800);
    x.lineJoin = "round";
    x.save();
    if (this.raiz !== this.principal) {
      const q = this.marco(this.raiz);
      x.beginPath();
      x.rect(X(q.x), Y(q.y), q.w * k, q.h * k);
      x.clip();
    } // un mapa solo: nada se sale de su borde
    if (ver.zonas)
      for (const m of mapas)
        for (const z of this.R[m].zonas) {
          const t = this.arbol[m];
          if (oculto(z) || (m !== this.raiz && t.zona && claveZ(z) !== t.zona)) continue;
          const h2 = this.hijos[m].find((c) => this.arbol[c].zona === claveZ(z)),
            v = a[m] * (h2 ? 1 - (a[h2] || 0) : 1),
            el = sel?.some((q) => q.o === z);
          if (v < 0.01) continue;
          const p = z.puntos.map((q) => this.aMundo(m, q));
          x.beginPath();
          p.forEach((q, i) => x[i ? "lineTo" : "moveTo"](X(q[0]), Y(q[1])));
          x.closePath();
          if (!z.libre || el) {
            x.fillStyle = x.strokeStyle = z.color;
            x.globalAlpha = v * (el ? 0.2 : (z.relleno ?? this.R[m].relleno ?? 0.15));
            x.fill();
            x.globalAlpha = v * (z.visto || el ? 1 : 0.8);
            x.lineWidth = fino * (el ? 1.8 : 1);
            x.stroke();
          }
          if (guarda && v > 0.5) vistos.push({ t: "zonas", m, k: "zonas", o: z, pol: p });
        }
    x.restore();
    // 5. caminos
    if (ver.caminos) {
      x.lineCap = "round";
      x.strokeStyle = "#7a1f16";
      const firma = Object.values(a).join();
      for (const m of mapas)
        for (const c of this.R[m].caminos) {
          const u = this.lugar(m, c.de),
            t = this.lugar(m, c.a);
          if (!u || !t || oculto(u) || oculto(t)) continue;
          let v = a[m];
          if (
            m !== this.raiz &&
            (u.tipo === "salida" || t.tipo === "salida" || !this.propio(m, u) || !this.propio(m, t))
          )
            continue;
          const du = this.duenoDe(m, u),
            dt = this.duenoDe(m, t);
          if (du && du === dt && this.arbol[du].zona) {
            const R = this.R[du];
            if (
              R.caminos.some(
                (q) => (q.de === c.de && q.a === c.a) || (q.de === c.a && q.a === c.de),
              )
            )
              v *= 1 - (a[du] || 0);
          }
          if (v < 0.01) continue;
          const l = this.recuerda(c, firma, () => this.corridas(m, c, a));
          if (!l) continue;
          const el = sel?.some((q) => q.o === c),
            g = Math.max(0.9, Math.min(2.6, 1 + k * 0.35)) * Math.max(1, w / 1800);
          x.lineWidth = g * (el ? 1.6 : 1);
          x.strokeStyle = el ? "#ffd75e" : "#7a1f16";
          x.setLineDash([g * 3.2, g * 2.6]);
          for (const { en, p } of l.partes) {
            if (p.length < 2) continue;
            x.globalAlpha = en ? v * (1 - a[en]) : v;
            x.beginPath();
            p.forEach((q, i) => x[i ? "lineTo" : "moveTo"](X(q[0]), Y(q[1])));
            x.stroke();
          }
          if (guarda)
            vistos.push({ t: "caminos", m, k: "caminos", o: c, linea: l.linea, ancho: 10 });
        }
      x.setLineDash([]);
    }
    // 6. lugares
    const lug = [],
      rot = [];
    for (const m of mapas) {
      const s = this.A[m].s * k,
        ax = X(this.A[m].x),
        ay = Y(this.A[m].y);
      for (const o of this.R[m].lugares) {
        if (oculto(o) || (m !== this.raiz && (o.tipo === "salida" || !this.propio(m, o)))) continue;
        const sx = ax + o.x * s,
          sy = ay + o.y * s,
          sw = o.ancho * s;
        if (sx + sw < -80 || sx - sw > w + 80 || sy < -60 || sy - sw * 2 > h + 60) continue;
        const d = this.duenoDe(m, o),
          en = d && (this.arbol[d].lugar === o.id || this.lugar(d, o.id)),
          v = a[m] * (en ? 1 - (a[d] || 0) : 1);
        if (v < 0.01) continue;
        const el = sel?.some((q) => q.o === o);
        if (sw > 3)
          lug.push({
            y: sy,
            m,
            k: "lugares",
            o,
            sx,
            sy,
            sw,
            v: v * (o.visto || jugador ? 1 : 0.92),
          });
        rot.push({
          id: comparte(o.id) ? o.id : `${m}/${o.id}`,
          n: o.nombre,
          x: sx,
          y: sy + 4,
          v,
          p: el ? -1 : ({ capital: 1, pueblo: 2, especial: 3, aldea: 4, salida: 5 }[o.tipo] ?? 4),
          t: { capital: 16, pueblo: 13.5 }[o.tipo] || 12.5,
          min: { capital: 0, pueblo: 11, especial: 13 }[o.tipo] ?? 13,
          sw,
          orden: o.y * this.A[m].s,
          caja: o.tipo === "capital" ? [sx - sw * 0.45, sy - sw * 0.7, sx + sw * 0.45, sy] : null,
          m,
          o,
          k: "lugares",
        });
      }
    }
    if (ver.lugares) {
      lug.sort((p, q) => p.y - q.y);
      lug.forEach(estampa);
    }
    // 7. nombres: primero los importantes; el que no entra espera a que acerques mas
    if (nombres) {
      const Z = Math.max(1, w / 1700);
      if (ver.zonas)
        for (const m of mapas)
          for (const z of this.R[m].zonas) {
            const t = this.arbol[m];
            if (oculto(z) || (m !== this.raiz && t.zona && claveZ(z) !== t.zona)) continue;
            const h2 = this.hijos[m].find((c) => this.arbol[c].zona === claveZ(z)),
              v = a[m] * (h2 ? 1 - (a[h2] || 0) : 1);
            if (v < 0.01) continue;
            const c = this.centro(z),
              s = this.A[m].s * k,
              p = this.aMundo(m, z.rotulo && z.rotulo[0] > 0 ? z.rotulo : c);
            if (c[2] * s < 60 || c[2] * s > w * 1.5) continue;
            rot.push({
              id: "z:" + claveZ(z),
              n: z.nombre,
              x: X(p[0]),
              y: Y(p[1]) - 14,
              v: v * 0.92,
              p: 0,
              t: this.arbol[m].zona || m === this.principal ? 19 : 15,
              min: 0,
              sw: 99,
              zona: 1,
              orden: 0,
              m,
              o: z,
              k: "zonas",
            });
          }
      for (const m of mapas)
        for (const o of this.R[m].islas)
          if (!oculto(o) && this.info[m].islas[o.id]) {
            const q = this.info[m].islas[o.id],
              p = this.aMundo(m, [q[0] + q[2] / 2, q[1] + q[3] * 0.62]);
            rot.push({
              id: "i:" + o.id,
              n: o.nombre,
              x: X(p[0]),
              y: Y(p[1]),
              v: a[m],
              p: 2,
              t: 15,
              min: 0,
              sw: 99,
              orden: 0,
              zona: 1,
              m,
              o,
              k: "islas",
            });
          }
      const mejor = {};
      for (const r of rot) if (!mejor[r.id] || r.v > mejor[r.id].v) mejor[r.id] = r;
      const puesto = Object.values(mejor)
        .filter((r) => r.caja && r.v > 0.5)
        .map((r) => ({ c: r.caja, id: r.id }));
      x.textAlign = "center";
      x.textBaseline = "top";
      x.lineJoin = "round";
      x.fillStyle = "#fdf6e3";
      x.strokeStyle = "#241a12";
      for (const r of Object.values(mejor).sort((p, q) => p.p - q.p || p.orden - q.orden)) {
        if (r.p >= 0 && r.sw < r.min * Z * 0.9) continue;
        const t = r.t * Z;
        x.font = `700 ${t}px Georgia, serif`;
        x.letterSpacing = r.zona ? `${t * 0.06}px` : "0px";
        const an = x.measureText(r.n).width;
        let y = r.y;
        const c = [r.x - an / 2 - 4, y - 1, r.x + an / 2 + 4, y + t * 1.2],
          choca = () =>
            puesto.some(
              (q) =>
                q.id !== r.id && c[0] < q.c[2] && c[2] > q.c[0] && c[1] < q.c[3] && c[3] > q.c[1],
            );
        if (choca()) {
          if (!r.zona) {
            if (r.p >= 0) continue;
          } else {
            let ok = false;
            for (const dy of [-30, 30, -60, 60, -95, 95]) {
              c[1] = r.y + dy * Z;
              c[3] = c[1] + t * 1.2;
              if (!choca()) {
                y = c[1];
                ok = true;
                break;
              }
            }
            if (!ok) continue;
          }
        }
        puesto.push({ c, id: r.id });
        x.globalAlpha = Math.min(1, r.v * 1.6);
        x.lineWidth = t * 0.26;
        x.strokeText(r.n, r.x, y);
        x.fillText(r.n, r.x, y);
        if (guarda) vistos.push({ t: "nombre", m: r.m, k: r.k, o: r.o, c });
      }
      x.letterSpacing = "0px";
    }
    x.globalAlpha = 1;
    if (guarda) {
      this.vistos = vistos;
      this.a = a;
    }
    return falta;
  }
  centro(z) {
    const xs = z.puntos.map((p) => p[0]),
      ys = z.puntos.map((p) => p[1]),
      a = Math.min(...xs),
      b = Math.max(...xs);
    return [(a + b) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, b - a];
  }
  asoma(m, cam, w, h) {
    const q = this.marco(m),
      dx = w / 2 / cam.k,
      dy = h / 2 / cam.k;
    return q.x < cam.x + dx && q.x + q.w > cam.x - dx && q.y < cam.y + dy && q.y + q.h > cam.y - dy;
  }
  // una muralla se parte en tramos: asi cada uno tapa o queda tapado por las casas segun su altura en el mapa
  tramos(m) {
    const clave = JSON.stringify(m),
      g = (this.memo3 ||= new WeakMap()),
      c = g.get(m);
    if (c?.k === clave) return c.t;
    const p = m.puntos,
      h = m.alto || 36,
      g1 = Math.max(1, h / 36),
      [frente, lado, raya, borde, piedra] =
        m.estilo === "castillo"
          ? ["#c0a26e", "#a3885c", "#83693f", "#d8bd88", "#927749"]
          : ["#a8a297", "#8d877e", "#6f695f", "#c4bdb0", "#7d776d"],
      o = [],
      n = p.length - (m.cerrado ? 0 : 1);
    for (let i = 0; i < n; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length],
        A = [a[0], a[1] - h],
        B = [b[0], b[1] - h],
        l = (k) =>
          trazo([
            [a[0], a[1] - h * k],
            [b[0], b[1] - h * k],
          ]),
        cara = trazo([a, b, B, A]);
      cara.closePath();
      o.push({
        y: Math.max(a[1], b[1]) - 1,
        t: [
          {
            d: cara,
            f: Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? frente : lado,
            s: TIN,
            w: 2 * g1,
          },
          { d: l(0.33), s: raya, w: g1, da: [9 * g1, 5 * g1] },
          { d: l(0.64), s: raya, w: g1, da: [7 * g1, 6 * g1] },
          { d: trazo([A, B]), s: TIN, w: 14 * g1 },
          { d: trazo([A, B]), s: borde, w: 10.5 * g1 },
          { d: trazo([A, B]), s: piedra, w: 10.5 * g1, da: [2 * g1, 9 * g1] },
        ],
      });
    }
    p.forEach((q, i) =>
      o.push({
        y: Math.max(
          q[1] + 7,
          ...o
            .slice(0, n)
            .filter((_, j) => j === i || j === (i + p.length - 1) % p.length)
            .map((s) => s.y + 0.5),
        ),
        torre: {
          pieza: m.estilo === "castillo" ? "torre_castillo" : "torreon",
          x: q[0],
          y: q[1] + 7 * g1,
          ancho: m.torre || 38,
        },
      }),
    );
    g.set(m, { k: clave, t: o });
    return o;
  }

  // --- que hay debajo del puntero (en px de pantalla)
  tinta(g) {
    if (g.i.tinta) return g.i.tinta;
    const n = 48,
      l = lienzo(n, n),
      x = l.getContext("2d", { willReadFrequently: true });
    x.drawImage(g.i, 0, 0, n, n);
    return (g.i.tinta = x.getImageData(0, 0, n, n).data);
  }
  golpe(px, py, q, { solo = null, margen = 0 } = {}) {
    // q = el mismo punto en el mundo
    const toca = (v) => {
      if (solo && !solo.includes(v.k)) return false;
      if (v.t === "nombre")
        return v.k === "lugares" && px > v.c[0] && px < v.c[2] && py > v.c[1] && py < v.c[3];
      if (v.g) {
        const u = (px - v.sx + v.sw / 2) / v.sw,
          t = (py - v.sy + v.sh) / v.sh;
        if (
          v.k === "lugares" &&
          Math.abs(px - v.sx) < Math.max(v.sw / 2, 11) + margen &&
          py < v.sy + 5 + margen &&
          py > v.sy - Math.max(v.sh, 18) - margen
        )
          return true;
        return (
          u >= 0 &&
          u < 1 &&
          t >= 0 &&
          t < 1 &&
          this.tinta(v.g)[(((t * 48) | 0) * 48 + ((u * 48) | 0)) * 4 + 3] > 60
        );
      }
      if (v.tramo) {
        const [x, y] = this.aMapa(v.m, q);
        return v.o.puntos.some((a, i, p) => {
          const b = p[(i + 1) % p.length];
          return (
            (i < p.length - 1 || v.o.cerrado) &&
            y < Math.max(a[1], b[1]) + 4 &&
            y > Math.min(a[1], b[1]) - (v.o.alto || 36) - 8 &&
            aTrazo([a, b], x, y) < (v.o.alto || 36) + 6
          );
        });
      }
      if (v.t === "caminos" || v.t === "calles")
        return aTrazo(v.linea, ...q) * this.k0 < Math.max(7, v.ancho / 2);
      if (v.t === "zonas") return distancia(v.pol, ...q) < 0;
      if (v.t === "islas") {
        const p = this.aMapa(v.m, q);
        return v.costa.some((c) => distancia(c, ...p) < 0);
      }
      return false;
    };
    const L = this.vistos,
      nivel = (v) =>
        v.k === "lugares"
          ? 0
          : v.k === "caminos"
            ? 1
            : v.k === "relieve" || v.k === "muros"
              ? 2
              : v.k === "calles"
                ? 3
                : v.k === "islas"
                  ? 4
                  : 5;
    let r = null,
      n = 9;
    for (let i = L.length - 1; i >= 0; i--) {
      const e = nivel(L[i]);
      if (e < n && toca(L[i])) {
        r = L[i];
        n = e;
        if (!n) break;
      }
    }
    return r;
  }
  mapaEn(q, a = this.a) {
    let m = this.raiz;
    for (;;) {
      const p = this.aMapa(m, q),
        d = this.dueno(m, ...p);
      if (!d || !(a?.[d] > 0.5)) return m;
      m = d;
    }
  } // el mapa mas detallado que se ve en ese punto
}
export const trazo = (p) => {
  const d = new Path2D();
  p.forEach((q, i) => d[i ? "lineTo" : "moveTo"](q[0], q[1]));
  return d;
};
