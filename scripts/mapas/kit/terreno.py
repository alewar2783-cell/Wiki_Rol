"""Pinta el fondo (mar, costa, terrenos, rios) de una receta, y cada isla aparte. Uso: python kit/terreno.py mapas/<mapa> [escala]"""
import json, sys, time
import numpy as np, cv2
from PIL import Image
from piezas import ruido
D = sys.argv[1]; E = float(sys.argv[2]) if len(sys.argv) > 2 else 2
rec = json.load(open(f'{D}/receta.json', encoding='utf-8')); W, H = [int(v * E) for v in rec['tamano']]; rng = np.random.default_rng(rec.get('semilla', 7))
N = lambda celda, oct=4: ruido(H, W, celda * E, rng, oct)
def norm(a): a = a - a.mean(); return a / (a.std() + 1e-6)
def masc(formas, llenar=1):
    m = np.zeros((H, W), 'uint8')
    for p in formas: cv2.fillPoly(m, [np.round(np.array(p) * E * 16).astype('int32')], llenar, cv2.LINE_8, 4)
    return m
def mover(m, dx, dy): X, Y = np.meshgrid(np.arange(W, dtype='float32'), np.arange(H, dtype='float32')); return cv2.remap(m, X + dx, Y + dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
dist = lambda m: cv2.distanceTransform(m, cv2.DIST_L2, 5) / E
s = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))

def difumina(m, g):  # los difuminados grandes se hacen en chico: mismo resultado, mucho mas rapido
    if g < 16: return cv2.GaussianBlur(m, (0, 0), g)
    return cv2.resize(cv2.GaussianBlur(cv2.resize(m, (W // 8, H // 8), interpolation=cv2.INTER_AREA), (0, 0), g / 8), (W, H), interpolation=cv2.INTER_LINEAR)

COL = {'pradera': ((150,170,72),(112,138,54)), 'estepa': ((142,130,66),(108,94,44)), 'pantano': ((104,94,50),(74,66,36)), 'nieve': ((226,232,238),(182,194,210)), 'arena': ((214,194,136),(188,164,104)),
       'llano': ((180,152,84),(148,120,60)), 'volcan': ((78,74,76),(48,46,50)), 'arcilla': ((202,130,62),(166,94,40)), 'bosque': ((96,122,58),(66,92,44)), 'vega': ((178,170,82),(140,136,60)), 'empedrado': ((184,164,122),(158,138,100))}
fino, medio, grande = norm(N(5, 3)), norm(N(38)), norm(N(170))
wx, wy = norm(N(9, 3)) * .9 * E, norm(N(9, 3)) * .9 * E
# terrenos: cada mancha entra con borde irregular y difuso
tono = np.clip(.5 + .26 * medio + .2 * grande + .1 * fino, 0, 1)[..., None]; pinta = lambda t: np.array(COL[t][1], 'float32') + (np.array(COL[t][0], 'float32') - np.array(COL[t][1], 'float32')) * tono
suelo = None; vx, vy = medio * 5 * E, norm(N(30)) * 5 * E
for t in rec['terrenos']:
    m = masc([t['puntos']]) if 'puntos' in t else cv2.circle(np.zeros((H, W), 'uint8'), tuple(int(v * E) for v in t['circulo'][:2]), int(t['circulo'][2] * E), 1, -1)
    m = difumina(mover(m.astype('float32'), vx, vy), t.get('difuso', 2.4 if t.get('neto') else 5) * E); c = pinta(t['tipo'])
    suelo = c.copy() if suelo is None else suelo + (c - suelo) * m[..., None]
g = cv2.GaussianBlur(medio + .45 * fino, (0, 0), 1.2 * E); luz = norm(-cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3) - cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)); suelo *= (1 + .014 * luz + .03 * fino)[..., None]
manchas = s(1.1, 2.4, norm(N(14, 3)))[..., None]; suelo *= 1 - .1 * manchas; base = suelo; grano = norm(rng.random((H, W)).astype('float32'))

def pintar(costa):
    tierra = masc(costa)
    tierra = (mover(tierra.astype('float32'), wx, wy) > .5).astype('uint8')
    rio = np.zeros((H, W), 'uint8')
    for r in rec.get('rios', []): cv2.polylines(rio, [np.round(np.array(r['puntos']) * E * 16).astype('int32')], False, 1, int(r['ancho'] * E), cv2.LINE_8, 4)
    lago = masc([p['puntos'] for p in rec.get('agua', [])]); dentro = (mover(((rio | lago) > 0).astype('float32'), wx * 1.5, wy * 1.5) > .5).astype('uint8') & tierra
    seco = tierra & (1 - dentro); dt, dm = dist(seco), dist(1 - seco); dmar = dist(1 - tierra)

    # mar
    h = norm(grande + .5 * medio); prof = s(0, 190, dmar + 26 * h); som = np.array((98, 128, 134), 'float32'); hondo = np.array((56, 76, 84), 'float32')
    img = som + (hondo - som) * prof[..., None]; img *= (1 + .05 * h + .03 * fino)[..., None]
    img += np.array((58, 66, 60), 'float32') * (np.exp(-np.maximum(dm, 0) / 9) * .8)[..., None]
    for q, a in ((4.5, .55), (9, .4), (14, .26)):  # olas a tinta clara
        l = np.exp(-((dm - q - .7 * medio * .6) / .55) ** 2) * a; img += (np.array((208, 226, 220)) - img) * l[..., None]
    borde = np.exp(-dt / 5.5)[..., None]; suelo = base * (1 - .34 * borde) + np.array((92, 72, 40)) * .2 * borde
    al = cv2.GaussianBlur(seco.astype('float32'), (0, 0), .35 * E)[..., None]; img = img * (1 - al) + suelo * al
    # agua interior y contorno
    agua = np.array((112, 158, 164), 'float32') * (1 + .05 * medio + .03 * fino)[..., None]
    for p in rec.get('agua', []):
        if p.get('hielo'): z = masc([p['puntos']])[..., None]; agua = agua * (1 - z) + np.array((176, 212, 226)) * (1 + .06 * fino)[..., None] * z
    am = cv2.GaussianBlur(dentro.astype('float32'), (0, 0), .3 * E)[..., None]; di = dist(dentro); agua = agua * (1 - .22 * np.exp(-di / 2.2)[..., None])
    for q, a in ((3, .4), (6, .25)): agua = agua + (np.array((214, 232, 228)) - agua) * (np.exp(-((di - q) / .45) ** 2) * a)[..., None]
    img = img * (1 - am) + agua * am
    tinta = np.exp(-((np.where(seco > 0, dt, dm) - .1) / .62) ** 2)[..., None] * (.62 + .2 * np.clip(medio, -1, 1))[..., None]; img = img * (1 - tinta) + np.array((40, 32, 26)) * tinta
    y, x = np.mgrid[0:H, 0:W].astype('float32'); v = np.hypot((x / W - .5) * 1.1, y / H - .5); img *= (1 - .34 * s(.38, .78, v))[..., None]; img *= (1 + .022 * grano)[..., None]
    return img.clip(0, 255).astype('uint8')

todas = rec['costa'] + [p for i in rec.get('islas', []) for p in i['costa']]; fondo = pintar(rec['costa'])
Image.fromarray(fondo).save(f'{D}/fondo.webp', quality=88, method=4); print('fondo', W, H); cajas = {}
# cada isla sale aparte, con su orilla difuminada: el fondo no muestra ni el halo del agua
if rec.get('islas'):
    lleno = pintar(todas)
    for i in rec['islas']:
        d = dist(1 - masc(i['costa'])); a = ((1 - s(70, 200, d)) * 255).astype('uint8'); ys, xs = np.where(a > 0); x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
        Image.fromarray(np.dstack([lleno, a])[y0:y1, x0:x1]).save(f"{D}/isla-{i['id']}.webp", quality=88, method=4); cajas[i['id']] = [round(float(v) / E, 2) for v in (x0, y0, x1 - x0, y1 - y0)]
json.dump(cajas, open(f'{D}/islas.json', 'w')); print('islas', cajas)
from suelo import suelo; suelo(D)  # la misma pintura sin las esquinas oscuras, para el atlas
