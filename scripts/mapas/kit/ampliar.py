"""Amplia una zona del mapa del mundo: base para su propio mapa.
Mismos ids que en el mapa del mundo. Devuelve costa, terrenos, lugares, caminos, salidas (carteles) y zonas, en 2000x1500."""
import json, math
import numpy as np, cv2
W, H = 2000, 1500
def suave(p, n=2, cerrado=True):  # Chaikin
    p = np.array(p, 'float64')
    for _ in range(n):
        q = np.roll(p, -1, 0) if cerrado else p[1:]; a = p if cerrado else p[:-1]; r = np.stack([a * .75 + q * .25, a * .25 + q * .75], 1).reshape(-1, 2); p = r if cerrado else np.vstack([p[:1], r, p[-1:]])
    return p
def recorta(formas, m=60):  # cada forma dentro del lienzo mas un margen, para que el corte no se vea
    im = np.zeros((H + 2*m, W + 2*m), 'uint8')
    for p in formas: cv2.fillPoly(im, [np.round((np.array(p) + m) * 16).astype('int32')], 255, cv2.LINE_8, 4)
    return [cv2.approxPolyDP(c, 1.2, True)[:, 0] - m for c in cv2.findContours(im, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0] if cv2.contourArea(c) > 900]
L2 = lambda p: [[round(float(x), 1), round(float(y), 1)] for x, y in p]
pie = lambda l: (l['x'], l['y'] - l['ancho'] * .3)
def ampliar(mundo, reino, escala=9, casas=4, borde=48):
    M = json.load(open(mundo, encoding='utf-8')); z = next(z for z in M['zonas'] if z['nombre'] == reino); a = np.array(z['puntos']); c = (a.min(0) + a.max(0)) / 2
    T = lambda p: (np.array(p, 'float64') - c) * escala + (W/2, H/2); ml = {l['id']: l for l in M['lugares']}
    R = {'nombre': reino, 'tamano': [W, H], 'semilla': 11, 'costa': [L2(p) for p in recorta([suave(T(p)) for p in M['costa']], 200)], 'terrenos': [], 'agua': [], 'relieve': [], 'lugares': [], 'caminos': [], 'zonas': []}
    for t in M['terrenos']:
        q = {'tipo': t['tipo'], 'difuso': 24}
        if 'puntos' in t:
            for p in recorta([suave(T(t['puntos']))], 200): R['terrenos'].append({**q, 'puntos': L2(p)})
        elif all(-600 < v < 2600 for v in T(t['circulo'][:2])): R['terrenos'].append({**q, 'circulo': [*map(float, T(t['circulo'][:2])), t['circulo'][2] * escala]})
    poly = np.array(z['puntos'], 'float32'); den = {i for i, l in ml.items() if cv2.pointPolygonTest(poly, (l['x'], l['y']), True) > -6}; P = {}
    for i in ml:
        l = ml[i]; x, y = T((l['x'], l['y'])); P[i] = {**l, 'x': round(x, 1), 'y': round(y, 1), 'ancho': round(l['ancho'] * (3.3 if l['tipo'] == 'capital' else casas))}
        if i in den: P[i]['enlace'] = ''; R['lugares'].append(P[i])
    zona = lambda l: next((q for q in M['zonas'] if cv2.pointPolygonTest(np.array(q['puntos'], 'float32'), (l['x'], l['y']), False) >= 0), None); sal = []
    for k in M['caminos']:
        d, h = k['de'], k['a']; por = [tuple(T(p)) for p in k['por']]
        if d not in den and h not in den: continue
        if d not in den: d, h, por = h, d, por[::-1]
        for e, inv in ((d, 0), (h, 1)):  # nada de rulos pegados a un lugar
            q = por[::-1] if inv else por
            while q and math.dist(pie(P[e]), q[0]) < P[e]['ancho'] * .75: q = q[1:]
            por = q[::-1] if inv else q
        if h not in den:
            cam = [pie(P[d]), *por, pie(P[h])]; dentro = lambda p: borde < p[0] < W - borde and borde + 40 < p[1] < H - borde; n = next(i for i, p in enumerate(cam) if not dentro(p)); u, v = np.array(cam[n-1]), np.array(cam[n]); lo, hi = 0, 1
            for _ in range(24): m = (lo + hi) / 2; lo, hi = (m, hi) if dentro(u + (v - u) * m) else (lo, m)
            x = u + (v - u) * lo; por = [tuple(p) for p in cam[1:n]]; s = next((s for s in sal if math.dist(s['_p'], x) < 150), None)
            if not s:
                q = zona(ml[h]); s = {'id': f's{len(sal)+1}', 'nombre': ('A ' + (q['nombre'] if q else ml[h]['nombre']).replace('La ', 'la ')).replace('A Reino', 'Al Reino'), 'tipo': 'salida', 'pieza': 'cartel', 'x': round(x[0], 1), 'y': round(x[1] + 14, 1), 'ancho': 44, 'enlace': '', 'visto': False, '_p': x}; sal.append(s)
            if por and math.dist(por[-1], s['_p']) < 40: por = por[:-1]
            h = s['id']
        if not any({c['de'], c['a']} == {d, h} for c in R['caminos']): R['caminos'].append({'de': d, 'a': h, 'por': L2(por), 'visto': False})
    for s in sal: s.pop('_p')
    R['lugares'] += sal
    for q in M['zonas']:
        for p in recorta([suave(T(q['puntos']))]): R['zonas'].append({**{k: v for k, v in q.items() if k != 'puntos'}, 'enlace': '', 'puntos': L2(p)})
    R['zonas'].sort(key=lambda q: q['nombre'] != reino); return R
