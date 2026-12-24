"""Arma el mundo inventado de ejemplo: mapas/mundo, mapas/bosque (region) y mapas/ciudad. Uso: python kit/ejemplo.py --pisar
No tiene nada de ninguna campaña. Sirve para probar la herramienta y como modelo para empezar un mundo propio."""
import json, math, os, subprocess, sys
import numpy as np
import cv2
sys.path.insert(0, 'kit')
from ampliar import suave, L2, W, H

if os.path.exists('mapas/atlas.json') and '--pisar' not in sys.argv:
    sys.exit('Ya hay mapas en esta carpeta. No los piso (--pisar para rehacer el ejemplo).')
r = np.random.default_rng(4)


def guarda(ruta, datos):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(datos, f, ensure_ascii=False)


def lugar(id, nombre, tipo, pieza, x, y, ancho, visto=False):
    return {'id': id, 'nombre': nombre, 'tipo': tipo, 'pieza': pieza, 'x': round(float(x), 1), 'y': round(float(y), 1), 'ancho': ancho, 'enlace': '', 'visto': visto}


def deco(pieza, x, y, ancho):
    return {'pieza': pieza, 'x': round(float(x), 1), 'y': round(float(y), 1), 'ancho': round(float(ancho)), 'v': int(r.integers(60))}


def siembra(relieve, ocupado, donde, pieza, cuantos, a0, a1, alto, pie=1.0):
    """Reparte dibujos al azar en los huecos. Con pie < 1 solo mira la base: el techo puede tapar lo de atras."""
    puestos = 0
    for _ in range(cuantos * 60):
        if puestos >= cuantos:
            break
        a = r.uniform(a0, a1)
        x, y, h = r.uniform(a, W - a), r.uniform(a * alto + 20, H - 20), a * alto * pie
        caja = np.s_[int(y - h):int(y), int(x - a / 2):int(x + a / 2)]
        if donde[caja].all() and not ocupado[caja].any():
            relieve.append(deco(pieza, x, y, a))
            ocupado[caja] = 1
            puestos += 1


mascara = lambda p: cv2.fillPoly(np.zeros((H, W), 'uint8'), [np.round(np.array(p)).astype('int32')], 1)

# --- el mundo: una isla grande partida en tres por fronteras que comparten sus puntos
N = 90
vuelta = np.linspace(0, 2 * math.pi, N, endpoint=False)
radio = 1 + .13 * np.sin(3 * vuelta + 1) + .08 * np.sin(5 * vuelta + 2.4) + .035 * np.sin(11 * vuelta) + r.normal(0, .012, N)
costa = np.stack([960 + 640 * radio * np.cos(vuelta), 760 + 470 * radio * np.sin(vuelta)], 1)
centro = np.array((985., 745.))


def frontera(i):
    t = np.linspace(0, 1, 9)[1:-1, None]
    p = centro + (costa[i] - centro) * t
    return p + r.normal(0, 15, p.shape)


cortes = [8, 40, 60]  # en que punto de la costa termina cada frontera
F = {i: frontera(i) for i in cortes}


def region(a, b):
    orilla = costa[a:b + 1] if a < b else np.vstack([costa[a:], costa[:b + 1]])
    return L2(np.vstack([[centro], F[a], orilla, F[b][::-1]]))


zonas = [
    {'nombre': 'Reino del Bosque', 'color': '#3f8a58', 'enlace': '', 'visto': True, 'puntos': region(40, 60)},
    {'nombre': 'Reino de las Dunas', 'color': '#e07a2c', 'enlace': '', 'visto': True, 'puntos': region(8, 40)},
    {'nombre': 'Tierras Libres', 'color': '#e8e2d2', 'enlace': '', 'visto': True, 'libre': True, 'puntos': region(60, 8)},
]
isla = L2(np.array([(1790 + 62 * math.cos(t) * (1 + .15 * math.sin(3 * t)), 1270 + 46 * math.sin(t) * (1 + .2 * math.cos(2 * t))) for t in np.linspace(0, 6.28, 26, endpoint=False)]))
lugares = [
    lugar('c1', 'Capital del Bosque', 'capital', 'castillo', 640, 640, 78, True),
    lugar('c2', 'Capital de las Dunas', 'capital', 'ciudad_desierto', 960, 1060, 70, True),
    lugar('v1', 'Aldea 1', 'aldea', 'aldea', 470, 760, 26),
    lugar('v2', 'Aldea 2', 'aldea', 'aldea', 700, 490, 26),
    lugar('v3', 'Pueblo 3', 'pueblo', 'pueblo', 780, 715, 32),
    lugar('v4', 'Aldea 4', 'aldea', 'aldea_desierto', 1190, 960, 26),
    lugar('v5', 'Pueblo 5', 'pueblo', 'pueblo_desierto', 740, 1040, 32),
    lugar('v6', 'Pueblo 6', 'pueblo', 'pueblo', 1210, 560, 32),
    lugar('v7', 'Aldea 7', 'aldea', 'aldea', 1390, 720, 26),
]
camino = lambda de, a, *por: {'de': de, 'a': a, 'por': [list(p) for p in por], 'visto': {de, a} <= {'c1', 'c2'}}
caminos = [camino('c1', 'v1', (560, 690)), camino('c1', 'v2', (655, 560)), camino('c1', 'v3', (710, 690)), camino('v3', 'c2', (850, 850), (930, 960)), camino('c2', 'v4', (1080, 1000)), camino('c2', 'v5', (850, 1060)), camino('v2', 'v6', (850, 440), (1020, 480)), camino('v6', 'v7', (1310, 620))]
mundo = {
    'nombre': 'Mundo de ejemplo', 'tamano': [W, H], 'semilla': 9, 'costa': [L2(costa)],
    'terrenos': [
        {'tipo': 'pradera', 'puntos': [[-100, -100], [2100, -100], [2100, 1600], [-100, 1600]]},
        {'tipo': 'arena', 'puntos': zonas[1]['puntos'], 'difuso': 14},
        {'tipo': 'bosque', 'circulo': [560, 560, 130], 'difuso': 26},
        {'tipo': 'estepa', 'circulo': [1290, 470, 150], 'difuso': 30},
    ],
    'agua': [{'puntos': L2(suave([(575, 752), (625, 736), (668, 756), (652, 792), (596, 796)], 2)), 'hielo': False}],
    'rios': [], 'relieve': [], 'lugares': lugares, 'caminos': caminos, 'zonas': zonas,
    'islas': [{'id': 'i1', 'nombre': 'Isla escondida', 'enlace': '', 'visto': False, 'costa': [isla]}],
}
ocupado = 1 - cv2.erode(mascara(costa), np.ones((41, 41), 'uint8'))
sitio = {l['id']: l for l in lugares}
for l in lugares:
    cv2.rectangle(ocupado, (int(l['x'] - l['ancho'] * .7), int(l['y'] - l['ancho'])), (int(l['x'] + l['ancho'] * .7), int(l['y'] + 26)), 1, -1)
for k in caminos:
    linea = [(sitio[k['de']]['x'], sitio[k['de']]['y']), *k['por'], (sitio[k['a']]['x'], sitio[k['a']]['y'])]
    cv2.polylines(ocupado, [np.round(np.array(linea)).astype('int32')], False, 1, 16)
cv2.fillPoly(ocupado, [np.round(np.array(mundo['agua'][0]['puntos'])).astype('int32')], 1)
bosque, dunas, libres = (mascara(z['puntos']) for z in zonas)
for donde, pieza, cuantos, a0, a1, alto in (
    (libres, 'monte', 16, 46, 66, .8), (bosque, 'monte', 7, 44, 60, .8), (dunas, 'monte_arido', 6, 44, 58, .7),
    (bosque, 'bosque_robles', 14, 40, 60, .72), (bosque, 'bosque_pinos', 10, 40, 56, .72), (bosque, 'pino', 30, 10, 14, 1.5),
    (dunas, 'duna', 16, 34, 52, .3), (dunas, 'cactus', 14, 8, 11, 1.8), (dunas, 'palma', 10, 12, 16, 1.2),
    (libres, 'colina', 10, 34, 50, .34), (libres, 'roble', 26, 11, 15, 1.1),
):
    siembra(mundo['relieve'], ocupado, donde, pieza, cuantos, a0, a1, alto)
guarda('mapas/mundo/receta.json', mundo)

# --- la region: sale sola del mundo y de su ficha
z = np.array(zonas[0]['puntos'])
escala = round(float(min(1760 / np.ptp(z[:, 0]), 1290 / np.ptp(z[:, 1]))), 4)
medio = [round(float(v), 1) for v in (z.min(0) + z.max(0)) / 2]
guarda('mapas/bosque/ficha.json', {
    'reino': 'Reino del Bosque', 'semilla': 21, 'casas': 2.8, 'capital': 2.6, 'escala': escala, 'centro': medio,
    'especiales': [{'nombre': 'Ruinas', 'pieza': 'ruinas', 'x': 700, 'y': 330, 'ancho': 84}, {'nombre': 'Torre de vigía', 'pieza': 'torre', 'x': 1480, 'y': 980, 'ancho': 33}],
})
atlas = {'raiz': 'mundo', 'climas': {'Reino del Bosque': 'cultivos', 'Reino de las Dunas': 'desierto'},
         'mapas': {'mundo': {}, 'bosque': {'en': 'mundo', 'centro': medio, 'escala': escala, 'zona': 'Reino del Bosque'}}}
guarda('mapas/atlas.json', atlas)
subprocess.run([sys.executable, '-B', 'kit/reino.py', 'mapas/bosque', '--pisar', '--limpio'], check=True)

# --- la ciudad: calles, muralla y barrios a mano; las casas, al azar en los huecos
C = np.array((1000., 760.))
punto = lambda grados, k=1.0: C + np.array((math.sin(math.radians(grados)) * 690 * k, -math.cos(math.radians(grados)) * 520 * k))
muro = np.array([punto(g, r.uniform(.96, 1.04)) for g in (0, 30, 60, 85, 110, 145, 170, 195, 230, 265, 290, 330)])
norte, este, sur, oeste = ((muro[i] + muro[i + 1]) / 2 for i in (0, 3, 6, 9))
plaza = np.array((1000., 960.))
ronda = np.array([punto(g, .62) for g in range(0, 361, 15)])
calles = [([norte, (1050, 480), (1000, 560)], 30), ([este, (1330, 830), plaza], 30), ([sur, (980, 1130), plaza], 30), ([oeste, (640, 850), plaza], 30), (ronda, 20), ([(1000, 720), plaza], 26),
          ([norte, (1190, 120), (1230, -30)], 24), ([este, (1840, 800), (2030, 770)], 24), ([sur, (960, 1400), (985, 1530)], 24), ([oeste, (150, 760), (-30, 800)], 24)]
capital = next(l for l in json.load(open('mapas/bosque/receta.json', encoding='utf-8'))['lugares'] if l['id'] == 'c1')
ciudad = {
    'nombre': 'Capital del Bosque', 'tamano': [W, H], 'semilla': 15, 'vista': [-60, -20, 2120], 'letra': 25, 'detalle': 2600, 'trazo': 2.2, 'escala': 4, 'relleno': .07,
    'costa': [[[-200, -200], [2200, -200], [2200, 1700], [-200, 1700]]], 'agua': [], 'rios': [],
    'terrenos': [{'tipo': 'pradera', 'puntos': [[-300, -300], [2300, -300], [2300, 1800], [-300, 1800]]}, {'tipo': 'vega', 'difuso': 40, 'circulo': [250, 1250, 230]}, {'tipo': 'empedrado', 'difuso': 7, 'puntos': L2(muro)}],
    'relieve': [deco('plaza', plaza[0], plaza[1] + 66, 230)], 'caminos': [],
    'lugares': [
        lugar('l1', 'Castillo', 'capital', 'castillo', 1000, 740, 300, True),
        *(lugar(f'l{n}', f'Puerta {nombre}', 'especial', 'puerta', p[0], p[1] + 14, 92) for n, nombre, p in ((2, 'norte', norte), (3, 'este', este), (4, 'sur', sur), (5, 'oeste', oeste))),
        lugar('l6', 'Plaza', 'especial', 'fuente', plaza[0], plaza[1] + 24, 58, True), lugar('l7', 'Mercado', 'especial', 'mercado', 1240, 1010, 124), lugar('l8', 'Taberna', 'especial', 'taberna', 760, 1010, 84),
    ],
    'zonas': [{'nombre': 'Barrio alto', 'color': '#3f6fd8', 'enlace': '', 'visto': False, 'rotulo': [1000, 420], 'puntos': L2(np.array([punto(g, k) for g, k in [(-55, .88), (-30, .88), (-8, .88), (32, .88), (55, .88), (55, .68), (30, .68), (0, .68), (-30, .68), (-55, .68)]]))}],
    'calles': [{'ancho': a, 'puntos': L2(np.array(p, float))} for p, a in calles],
    'muros': [{'alto': 36, 'torre': 40, 'cerrado': True, 'puntos': L2(muro)}],
}
adentro = mascara(muro)
ocupado = np.zeros((H, W), 'uint8')
for p, a in calles:
    cv2.polylines(ocupado, [np.round(suave(np.array(p, float), 3, False)).astype('int32')], False, 1, a + 6)
for d in (0, 30):
    cv2.polylines(ocupado, [np.round(muro - (0, d)).astype('int32')], True, 1, 34)
cv2.ellipse(ocupado, (int(plaza[0]), int(plaza[1])), (124, 80), 0, 0, 360, 1, -1)
for l in ciudad['lugares']:
    cv2.rectangle(ocupado, (int(l['x'] - l['ancho'] * .55), int(l['y'] - l['ancho'] * .95)), (int(l['x'] + l['ancho'] * .55), int(l['y'] + 30)), 1, -1)
afuera = 1 - cv2.dilate(adentro, np.ones((71, 71), 'uint8'))
for donde, pieza, cuantos, a0, a1, alto, pie in (
    (adentro, 'caseron', 5, 72, 82, .9, .8), (adentro, 'manzana', 32, 84, 130, .8, .85), (adentro, 'jardin', 3, 80, 95, .6, 1), (adentro, 'casa', 130, 38, 46, .9, .8), (adentro, 'roble', 24, 20, 26, 1.1, .6),
    (afuera, 'campos', 9, 150, 210, .56, 1), (afuera, 'granja', 5, 74, 86, .7, 1), (afuera, 'molino', 2, 66, 74, 1.2, 1), (afuera, 'bosque_robles', 6, 120, 160, .5, 1), (afuera, 'roble', 40, 26, 34, 1.1, 1),
):
    siembra(ciudad['relieve'], ocupado, donde, pieza, cuantos, a0, a1, alto, pie)
guarda('mapas/ciudad/receta.json', ciudad)
atlas['mapas']['ciudad'] = {'en': 'bosque', 'centro': [capital['x'], round(capital['y'] - capital['ancho'] * .3, 1)], 'escala': 3.8, 'lugar': 'c1'}
guarda('mapas/atlas.json', atlas)
subprocess.run([sys.executable, '-B', 'kit/hacer.py', 'mapas/mundo', 'mapas/bosque', 'mapas/ciudad', '--rapido'], check=True)
