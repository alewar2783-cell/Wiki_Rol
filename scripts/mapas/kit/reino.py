"""Hace la receta de un reino a partir del mapa de mas arriba («raiz» en mapas/atlas.json) y de mapas/<reino>/ficha.json. Ver README.md.
Uso: python kit/reino.py mapas/<reino> [--pisar]
Con --pisar guarda la receta anterior en mapas/<reino>/anteriores/ y conserva lo cambiado a mano: nombres, enlaces, descubierto y lugares agregados."""
import copy, json, math, os, shutil, sys, time
import numpy as np, cv2
sys.path.insert(0, 'kit'); from ampliar import suave, recorta, L2, pie, W, H
D = sys.argv[1]; F = f'{D}/receta.json'; vieja = None
if os.path.exists(F):
    if '--pisar' not in sys.argv: sys.exit('Ya hay receta. No la piso (--pisar para rehacerla).')
    vieja = json.load(open(F, encoding='utf-8')); os.makedirs(f'{D}/anteriores', exist_ok=True); shutil.copy2(F, f'{D}/anteriores/receta-{time.strftime("%Y%m%d-%H%M%S")}.json')
K = json.load(open(f'{D}/ficha.json', encoding='utf-8')); AT = json.load(open('mapas/atlas.json', encoding='utf-8')); CL = AT.get('climas', {}); M = json.load(open(f"mapas/{AT['raiz']}/receta.json", encoding='utf-8')); r = np.random.default_rng(K.get('semilla', 5))
I = lambda p: [np.round(np.array(p)).astype('int32')]; yo = next(z for z in M['zonas'] if z['nombre'] == K['reino']); a = np.array(yo['puntos']); mn, mx = a.min(0), a.max(0)
e = K.get('escala') or min(1760 / (mx - mn)[0], 1290 / (mx - mn)[1]); c = np.array(K.get('centro') or (mn + mx) / 2); T = lambda p: (np.array(p, 'float64') - c) * e + (W/2, H/2)
R = {'nombre': K['reino'], 'tamano': [W, H], 'semilla': K.get('semilla', 5), 'vista': [-60, -20, 2120], 'letra': 25, 'detalle': 2600, 'trazo': 2.2, 'escala': 3.4, 'relleno': .05, 'costa': [L2(p) for p in recorta([suave(T(p)) for p in M['costa']], 200)], 'terrenos': [], 'agua': [], 'rios': [], 'relieve': [], 'lugares': [], 'caminos': [], 'zonas': []}
# --- terreno, agua y zonas
for t in M['terrenos'] + K.get('terrenos', []):
    q = {'tipo': t['tipo'], 'difuso': round(e * 2.6)}; mio = t in K.get('terrenos', [])
    if 'puntos' in t: R['terrenos'] += [{**q, 'puntos': L2(p)} for p in recorta([suave(np.array(t['puntos']) if mio else T(t['puntos']))], 200)]
    else: p = np.array(t['circulo'][:2]) if mio else T(t['circulo'][:2]); R['terrenos'].append({**q, 'circulo': [*map(float, p), t['circulo'][2] * (1 if mio else e)]})
for g in M['agua']:
    p = suave(T(g['puntos']), 2)
    if (p.max(0) > 0).all() and p[:, 0].min() < W and p[:, 1].min() < H: R['agua'].append({**g, 'puntos': L2(p)})
for g in K.get('lagos', []): R['agua'].append({'puntos': L2(suave(g['puntos'], 2)), 'hielo': g.get('hielo', False)})
for g in K.get('arroyos', []): R['rios'].append({'puntos': L2(suave(g['puntos'], 3, False)), 'ancho': g.get('ancho', 14)})
for z in M['zonas']:
    for p in recorta([suave(T(z['puntos']))]):
        q = {k: v for k, v in z.items() if k not in ('puntos', 'rotulo')}; q.update(enlace='', puntos=L2(p))
        if z['nombre'] != K['reino'] and not z.get('libre'): q['relleno'] = .17
        R['zonas'].append(q)
R['zonas'].sort(key=lambda q: q['nombre'] != K['reino'])
TIPOS = ['mar'] + sorted({t['tipo'] for t in R['terrenos']}); suelo = np.zeros((H, W), 'uint8')  # que terreno hay en cada punto
for t in R['terrenos']:
    if 'puntos' in t: cv2.fillPoly(suelo, I(t['puntos']), TIPOS.index(t['tipo']))
    else: cv2.circle(suelo, tuple(int(v) for v in t['circulo'][:2]), int(t['circulo'][2]), TIPOS.index(t['tipo']), -1)
seco = np.zeros((H, W), 'uint8')
for p in R['costa']: cv2.fillPoly(seco, I(p), 1)
for g in R['agua']: cv2.fillPoly(seco, I(g['puntos']), 0)
for g in R['rios']: cv2.polylines(seco, I(g['puntos']), False, 0, g['ancho'])
suelo[seco == 0] = 0; zona = np.zeros((H, W), 'uint8'); ZN = ['nadie'] + [z['nombre'] for z in R['zonas']]
for i, z in enumerate(R['zonas']): cv2.fillPoly(zona, I(z['puntos']), i + 1)
# --- lugares y caminos: todo lo que entra en el recorte, tambien los pueblos vecinos; donde el camino sale, un cartel
casas = K.get('casas', 3.1); ml = {l['id']: l for l in M['lugares']}; P = {}; en = set()
for i, l in ml.items():
    x, y = T((l['x'], l['y'])) + np.array(K.get('mover', {}).get(i, (0, 0))); P[i] = q = {**l, 'x': round(x, 1), 'y': round(y, 1), 'ancho': round(l['ancho'] * (K.get('capital', 3) if l['tipo'] == 'capital' else casas)), 'enlace': ''}
    if 125 < x < W - 125 and 90 < y < H - 95:  # los que quedan muy al filo se reemplazan por un cartel
        en.add(i); R['lugares'].append(q); xi, yi = int(x), int(y); q['v'] = len(R['lugares']); n = zona[yi, xi] or zona[max(0, yi-70):yi+70, max(0, xi-70):xi+70].max(); z = ZN[n] if n else ''
        cl = CL.get(z) if CL.get(z) in ('desierto', 'pantano', 'nieve') else None  # el dibujo sigue al clima del reino
        if cl == 'nieve' and TIPOS[suelo[yi, xi]] not in ('nieve', 'mar'): cl = None
        if cl and l['pieza'] in ('aldea', 'pueblo'): q['pieza'] = f"{l['pieza']}_{cl}"
zm = lambda l: next((q['nombre'] for q in M['zonas'] if cv2.pointPolygonTest(np.array(q['puntos'], 'float32'), (l['x'], l['y']), False) >= 0), l['nombre']); sal = []; bx, by = 48, 88
dentro = lambda p: bx < p[0] < W - bx and by < p[1] < H - bx
for k in M['caminos']:
    d, h = k['de'], k['a']; por = [tuple(T(p)) for p in k['por']]
    if d not in en and h not in en: continue
    if d not in en: d, h, por = h, d, por[::-1]
    for x, inv in ((d, 0), (h, 1)):
        q = por[::-1] if inv else por
        while q and math.dist(pie(P[x]), q[0]) < P[x]['ancho'] * .75: q = q[1:]
        por = q[::-1] if inv else q
    if h not in en:
        cam = [pie(P[d]), *por, pie(P[h])]; n = next((i for i, p in enumerate(cam) if i and not dentro(p)), None)
        if n is None: continue
        u, v = np.array(cam[n-1]), np.array(cam[n]); lo, hi = 0, 1
        for _ in range(24): m = (lo + hi) / 2; lo, hi = (m, hi) if dentro(u + (v - u) * m) else (lo, m)
        x = u + (v - u) * lo; por = [tuple(p) for p in cam[1:n]]; s = next((s for s in sal if math.dist(s['_p'], x) < 75), None)
        if not s: s = {'id': f's{len(sal)+1}', 'nombre': ('A ' + zm(ml[h]).replace('La ', 'la ')).replace('A Reino', 'Al Reino'), 'tipo': 'salida', 'pieza': 'cartel', 'x': round(x[0], 1), 'y': round(x[1] + 14, 1), 'ancho': 44, 'enlace': '', 'visto': False, '_p': x}; sal.append(s)
        while por and math.dist(por[-1], s['_p']) < 40: por = por[:-1]
        h = s['id']
    R['caminos'].append({'de': d, 'a': h, 'por': L2(por), 'visto': False})
for s in sal: s.pop('_p')
R['lugares'] += sal; L = {l['id']: l for l in R['lugares']}
densa = lambda q: np.array([u + (v - u) * k for u, v in zip(q[:-1], q[1:]) for k in np.linspace(0, 1, max(2, int(np.hypot(*(v - u)) / 4)), endpoint=False)])
C = [densa(suave([pie(L[k['de']]), *k['por'], pie(L[k['a']])], 2, False)) for k in R['caminos']]
# --- ocupacion
O = 1 - seco; O = cv2.dilate(O, np.ones((13, 13), 'uint8'))
for q in C: cv2.polylines(O, I(q), False, 1, 26)
ALTO = {'castillo': .92, 'fortaleza': .85, 'ciudad_hielo': 1.0, 'torre': 2.6, 'cartel': 1.0, 'faro': 2.0}
def tapa(l): w = l['ancho']; cv2.rectangle(O, (int(l['x'] - w*.56), int(l['y'] - w * ALTO.get(l['pieza'], .78))), (int(l['x'] + w*.56), int(l['y'] + 36)), 1, -1)
for l in R['lugares']: tapa(l)
def libre(x, y, w, h, tol=0):
    x0, x1, y0, y1 = int(x - w/2), int(x + w/2), int(y - h), int(y); return x0 > 4 and y0 > 4 and x1 < W - 4 and y1 < H - 4 and O[y0:y1, x0:x1].mean() <= tol
def pon(p, x, y, w, h, v=None): R['relieve'].append({'pieza': p, 'x': round(float(x), 1), 'y': round(float(y), 1), 'ancho': round(float(w)), 'v': int(r.integers(60)) if v is None else v}); O[max(0, int(y - h)):int(y), max(0, int(x - w/2)):int(x + w/2)] = 1
# lugares propios de la ficha: van al punto libre mas cercano al pedido
for n, s in enumerate(K.get('especiales', [])):
    w = s.get('ancho', 90); h = w * ALTO.get(s['pieza'], .78); mejor = None
    for d in range(0, 420, 14):
        for g in np.linspace(0, 6.28, max(1, d // 8), endpoint=False):
            x, y = s['x'] + d * math.cos(g), s['y'] + d * math.sin(g)
            if libre(x, y + 30, w * 1.1, h + 30) and seco[int(y), int(x)]: mejor = (x, y); break
        if mejor: break
    if not mejor: print('SIN LUGAR para', s['nombre']); continue
    l = {'id': f'e{n+1}', 'nombre': s['nombre'], 'tipo': 'especial', 'pieza': s['pieza'], 'x': round(mejor[0], 1), 'y': round(mejor[1], 1), 'ancho': w, 'enlace': '', 'visto': s.get('visto', False)}; R['lugares'].append(l); tapa(l)
# relieve del mundo: las montanas chicas se multiplican para que la cordillera siga siendo cordillera
PROP = {'monte': .8, 'monte_nevado': .8, 'monte_arido': .7, 'colina': .34, 'duna': .3}; f = min(e, K.get('montes', 2.7)); cop = []
for o in M['relieve']:
    p, (x, y), mt = o['pieza'], T((o['x'], o['y'])), o['pieza'] in PROP
    if not (0 < x < W and 30 < y < H + 60): continue
    w = o['ancho'] * (min(e * .9, 3.4) if mt and o['ancho'] >= 60 else f if mt else 3 if not p.startswith('bosque') else 2.4); h = w * PROP.get(p, .72 if p.startswith('bosque') else 1.3)
    if not mt or o['ancho'] < 20: libre(x, y, w, h, .05) and pon(p, x, y, w, h, o['v']); continue
    cop.append((x, y, w, h, p, o['v'], 1))
    if o['ancho'] < 60 and p.startswith('monte'):
        for _ in range(round((e / f) ** 2 * 1.3) - 1 if e / f > 1.15 else 0): g, d = r.uniform(0, 6.28), r.uniform(.35, 1) * e * o['ancho'] * .48; k = r.uniform(.7, 1.05); cop.append((x + d * math.cos(g), y + d * math.sin(g) * .8, w * k, h * k, p, int(r.integers(60)), 0))
pies = []; antes = O.copy()  # las montanas se tapan entre ellas, pero no tapan caminos ni lugares
for x, y, w, h, p, v, orig in sorted(cop, key=lambda q: -q[6]):
    B = antes[max(0, int(y - h*.75)):max(0, int(y)), max(0, int(x - w*.42)):max(0, int(x + w*.42))]
    if not B.size or B.mean() > (.16 if orig else .05) or any(math.hypot(x - u, (y - s) * 1.5) < (.25 if orig else .5) * w for u, s in pies): continue
    pies.append((x, y)); pon(p, x, y, w, h * .8, v)
# --- siembra segun el terreno: [cuantos cada 100.000 px2, ancho minimo, maximo, alto/ancho]
S = {'nieve': {'bosque_nevado': [.5, 95, 140, .72], 'roca_nevada': [.8, 26, 42, .6], 'pino_nevado': [6, 24, 34, 1.6], 'arbol_seco': [.5, 24, 30, 1.2]},
 'pradera': {'bosque_robles': [.4, 100, 140, .72], 'colina': [.25, 90, 130, .34], 'roble': [3, 24, 32, 1.1], 'pino': [1.2, 24, 30, 1.6], 'flores': [1.2, 24, 32, .6]},
 'estepa': {'bosque_pinos': [.3, 95, 130, .72], 'colina': [.25, 90, 130, .34], 'roca': [.6, 26, 40, .6], 'pino': [2.6, 24, 30, 1.6], 'roble': [1, 24, 30, 1.1], 'pasto': [1.2, 24, 32, .6]},
 'pantano': {'charco': [.9, 60, 105, .5], 'sauce': [4.5, 38, 54, 1], 'junco': [3, 22, 30, .8], 'arbol_seco': [.6, 26, 32, 1.2]},
 'arena': {'roca': [.5, 24, 34, .6], 'pasto': [1, 22, 28, .6]}, 'llano': {'roble': [1.8, 24, 30, 1.1], 'pasto': [1.2, 24, 30, .6]}}
# lo propio de cada clima; que clima tiene cada zona se dice en mapas/atlas.json, en «climas»
CLIMAS = {'desierto': {'arena': {'duna': [1.1, 80, 130, .3], 'roca_arida': [.9, 30, 48, .6], 'cactus': [2.6, 16, 23, 1.9], 'palma': [.7, 30, 38, 1.2], 'arbol_seco': [.5, 24, 30, 1.2]}},
 'cultivos': {'pradera': {'campos': [.9, 110, 155, .56], 'huerta': [.2, 80, 95, .56], 'granja': [.35, 50, 58, .7], 'molino': [.18, 44, 52, 1.2]}},
 'llanura': {'llano': {'campos': [1.6, 90, 120, .56], 'granja': [.4, 44, 50, .7]}}}
Z = {z: copy.deepcopy(CLIMAS[c]) for z, c in CL.items() if c in CLIMAS}
for z, q in K.get('siembra', {}).items():
    for t, v in q.items(): (S if z == 'todo' else Z.setdefault(z, {})).setdefault(t, {}).update(v)
def siembra(tab, cond):
    for t, q in tab.items():
        if t not in TIPOS: continue
        m = (suelo == TIPOS.index(t)) & cond; ys, xs = np.where(m); chico = cv2.erode(m.astype('uint8'), np.ones((9, 9), 'uint8'))
        for p, (den, a0, a1, prop) in sorted(q.items(), key=lambda v: -v[1][2]):
            quiero = round(den * len(xs) / 1e5); k = 0
            for _ in range(quiero * 40):
                if k >= quiero: break
                j = r.integers(len(xs)); w = r.uniform(a0, a1); x, y = xs[j], ys[j]; h = w * prop; x0, x1 = int(x - w*.45), int(x + w*.45)
                if libre(x, y, w, h) and chico[max(0, int(y - h * .5)):y, max(0, x0):x1].mean() > .9: pon(p, x, y, w, h); k += 1
de = lambda n: zona == ZN.index(n) if n in ZN else np.zeros((H, W), bool)
for n, tab in Z.items(): siembra(tab, de(n))
siembra({t: {p: v for p, v in q.items()} for t, q in S.items() if t != 'arena'}, np.ones((H, W), bool)); siembra({'arena': S['arena']}, ~np.any([de(z) for z, c in CL.items() if c == 'desierto'] or [np.zeros((H, W), bool)], 0))
# --- donde va escrito cada nombre: el hueco mas comodo de cada zona
N = np.zeros((H, W), 'float32')
for l in R['lugares']: w = max(l['ancho'], len(l['nombre']) * (15 if l['tipo'] == 'capital' else 11) * (l['tipo'] != 'salida')); cv2.rectangle(N, (int(l['x'] - w*.55), int(l['y'] - l['ancho'] * .95)), (int(l['x'] + w*.55), int(l['y'] + 40)), 1, -1)
for i, z in enumerate(R['zonas']):
    w, m = len(z['nombre']) * 21, np.zeros((H + 2, W + 2), 'uint8'); m[1:-1, 1:-1] = zona == i + 1
    if z['nombre'] in K.get('rotulos', {}): z['rotulo'] = K['rotulos'][z['nombre']]; continue
    if m.sum() < 9000: z['rotulo'] = [-900, -900]; continue
    dz = cv2.distanceTransform(m, cv2.DIST_L2, 5)[1:-1, 1:-1]; mejor = (-1e9,)
    for y in range(50, H - 24, 14):
        for x in range(int(w/2) + 10, W - int(w/2) - 10, 18):
            if not m[y, x]: continue
            g = np.s_[max(0, y - 36):y + 10, x - w//2:x + w//2]; pt = min(dz[y, x], 130) - 420 * N[g].mean() - 170 * (1 - m[1:-1, 1:-1][g].mean()) - 40 * (1 - seco[g].mean())
            if pt > mejor[0]: mejor = (pt, x, y)
    z['rotulo'] = [mejor[1], mejor[2]] if len(mejor) > 1 else [-900, -900]; len(mejor) > 1 and cv2.rectangle(N, (mejor[1] - w//2, mejor[2] - 40), (mejor[1] + w//2, mejor[2] + 14), 1, -1)
# --- lo cambiado a mano manda
if vieja and '--limpio' not in sys.argv:
    vl = {l['id']: l for l in vieja['lugares']}
    for l in R['lugares']:
        if l['id'] in vl and l['tipo'] != 'salida': l.update({k: vl[l['id']][k] for k in ('nombre', 'enlace', 'visto')})
    R['lugares'] += [l for l in vieja['lugares'] if l['id'].startswith('n')]; ids = {l['id'] for l in R['lugares']}
    R['caminos'] += [k for k in vieja['caminos'] if (k['de'].startswith('n') or k['a'].startswith('n')) and {k['de'], k['a']} <= ids]; R['calles'] = vieja.get('calles', []); R['muros'] = vieja.get('muros', [])
    for q in ('terrenos', 'agua', 'rios'): R[q] += [t for t in vieja.get(q, []) if t.get('mio')]  # lo pintado a mano en el atlas
    vz = {z['nombre']: z for z in vieja['zonas']}
    for z in R['zonas']: z.update({k: vz[z['nombre']][k] for k in ('enlace', 'visto', 'color') if z['nombre'] in vz})
json.dump(R, open(F, 'w', encoding='utf-8'), ensure_ascii=False); import collections
print(K['reino'], 'escala', round(float(e), 2), {k: len(R[k]) for k in ('lugares', 'caminos', 'zonas', 'agua', 'relieve')}, dict(collections.Counter(o['pieza'] for o in R['relieve'])))
