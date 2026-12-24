"""Kit de piezas. Cada una se dibuja por codigo: misma luz (arriba a la izquierda), misma tinta, variantes por semilla.
Uso: python kit/piezas.py [nombres]  (con nombres, redibuja solo esas)"""
import json, os, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter

TINTA = (38, 30, 24)
def ruido(h, w, celda, rng, oct=4):
    t = np.zeros((h, w), 'float32'); amp = 1; s = 0
    for _ in range(oct):
        c = max(2, int(celda)); g = rng.random((h // c + 3, w // c + 3)).astype('float32')
        t += amp * cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC); s += amp; amp *= .5; celda /= 2
    return t / s
class Lienzo:
    def __init__(s, w, h, semilla): s.w, s.h = w, h; s.im = Image.new('RGBA', (w, h)); s.d = ImageDraw.Draw(s.im); s.r = np.random.default_rng(semilla)
    def pol(s, p, c, borde=0, tinta=TINTA):
        s.d.polygon([tuple(q) for q in p], fill=c)
        if borde: s.lin([*p, p[0]], borde, tinta)
    def lin(s, p, g, c=TINTA):
        p = [tuple(q) for q in p]; s.d.line(p, fill=c, width=int(g), joint='curve')
        for x, y in p: s.d.ellipse((x-g/2, y-g/2, x+g/2, y+g/2), fill=c)
    def elip(s, x, y, a, b, c, borde=0): s.d.ellipse((x-a, y-b, x+a, y+b), fill=c, outline=TINTA if borde else None, width=int(borde))
    def trazo(s, p, g0, g1, c=TINTA):  # tinta que se afina
        n = len(p)
        for i in range(n - 1): s.lin(p[i:i+2], max(1, g0 + (g1 - g0) * i / max(1, n - 2)), c)
    def textura(s, fuerza=.16, celda=60):
        a = np.asarray(s.im).astype('float32'); t = ruido(s.h, s.w, celda, s.r); t = (t - t.mean()) / (t.std() + 1e-6)
        a[..., :3] *= (1 + fuerza * .5 * t)[..., None]; s.im = Image.fromarray(a.clip(0, 255).astype('uint8'), 'RGBA'); s.d = ImageDraw.Draw(s.im)
    def fundir_base(s, desde):  # el pie se pierde en el terreno
        a = np.asarray(s.im).copy(); y = np.arange(s.h)[:, None] + 70 * (ruido(s.h, s.w, 90, s.r) - .5)
        a[..., 3] = (a[..., 3] * np.clip((s.h - 30 - y) / (s.h - 30 - desde), 0, 1)).astype('uint8'); s.im = Image.fromarray(a, 'RGBA'); s.d = ImageDraw.Draw(s.im)
    def fin(s, ancho):
        im = s.im.crop(s.im.getbbox()); return im.resize((ancho, max(1, round(im.height * ancho / im.width))), Image.LANCZOS)
mez = lambda a, b, t: tuple(int(x + (y - x) * t) for x, y in zip(a, b))

def monte(sem, luz, sombra, cima=None, alto=1.0, tinta=TINTA):
    L = Lienzo(1100, 900, sem); r = L.r; B = 850; px = 550 + r.integers(-70, 70); py = int(B - 700 * alto)
    def ladera(x1):
        n = 9; t = np.linspace(0, 1, n) ** .92; X = px + (x1 - px) * t; Y = py + (B - py) * t
        X[1:-1] += r.normal(0, 16, n-2); Y[1:-1] += r.normal(0, 22, n-2); return list(zip(X, np.maximum.accumulate(Y)))
    iz, de = ladera(50 + r.integers(0, 70)), ladera(1050 - r.integers(0, 70))
    n = 8; t = np.linspace(0, 1, n); fil = [(px + (60 + 40 * r.random()) * np.sin(k * 6.5 + sem) * k + 70 * k, py + (B - py) * k) for k in t]
    L.pol([*iz, (px, B), *de[::-1]], luz); L.pol([*fil, *de[::-1]], sombra)
    for lado, borde, ton in ((-1, iz, mez(luz, sombra, .55)), (1, de, mez(sombra, (15, 15, 20), .38))):  # contrafuertes
        for k in (1, 2, 3, 4, 5):
            a = fil[k]; q = borde[min(8, k + 2)]; dx = (q[0] - a[0]) * (.45 + .4 * r.random()); L.pol([a, (a[0] + dx, a[1] + 120 + 130 * k / 5), (a[0] + dx * .45, a[1] + 190 + 150 * k / 5), (a[0] + lado * 8, a[1] + 95)], ton)
    if cima:
        for lado, borde, c in ((-1, iz, cima), (1, de, mez(cima, sombra, .42))):
            q = [fil[0], borde[1], borde[2], borde[3]]; f = fil[3]; m = [((q[3][0]*(1-k)+f[0]*k), (q[3][1]*(1-k)+f[1]*k) + (55 if i % 2 else -45)) for i, k in enumerate((.2, .4, .6, .8))]
            L.pol([*q, *m, f, fil[2], fil[1]], c)
    L.textura(.2, 50)
    for lado, borde in ((-1, iz), (1, de)):  # rayado a tinta
        for _ in range(17 if lado > 0 else 8):
            k = r.uniform(.15, .95); y = py + (B - py) * k; i = int(k * 7); xa = fil[i][0]; xb = np.interp(y, [p[1] for p in borde], [p[0] for p in borde])
            x = xa + (xb - xa) * r.uniform(.12, .85); l = r.uniform(45, 120); L.trazo([(x, y), (x + lado * l * .3, y + l * .5), (x + lado * l * .7, y + l)], 7, 2, mez(sombra if lado > 0 else luz, tinta, .62))
    L.trazo(fil[:6], 13, 4, tinta); L.trazo(iz, 20, 9, tinta); L.trazo(de, 24, 11, tinta); L.fundir_base(700); return L.fin(300)
def loma(sem, luz, sombra, largo=1.0):
    L = Lienzo(1200, 560, sem); r = L.r; n = 40; t = np.linspace(0, 1, n); pk = .42 + .16 * r.random(); f = np.where(t < pk, t / pk, (1 - t) / (1 - pk)); h = np.sin(f * np.pi / 2) ** 1.25
    X = 50 + 1100 * t; Y = 500 - 370 * largo * h + r.normal(0, 3, n); top = list(zip(X, Y)); L.pol([*top, (1150, 510), (50, 510)], luz)
    k = int(pk * n); L.pol([*top[k:], (1150, 510), (X[k] + 130, 510), (X[k] + 60, 330)], sombra); L.textura(.16, 70)
    for _ in range(18):
        i = r.integers(4, n - 4); x, y = top[i]; y += r.uniform(30, 160) * largo; l = r.uniform(50, 110); s = -1 if i < k else 1; L.trazo([(x, y), (x + s*l*.5, y + l*.35), (x + s*l, y + l*.9)], 7, 2, mez(luz if s < 0 else sombra, TINTA, .5))
    L.trazo(top[2:k+1][::-1], 15, 6); L.trazo(top[k:-2], 17, 6); L.fundir_base(400); return L.fin(300)
def pino(sem, osc, cla, nieve=None):
    L = Lienzo(420, 680, sem); r = L.r; cx = 210; L.pol([(188, 560), (232, 560), (238, 655), (182, 655)], (74, 52, 36), 9)
    for i in range(4):
        y0 = 400 - i * 118; y1 = y0 + 200; w = 175 - i * 36; n = 7
        b = [(cx - w + 2 * w * k / (n - 1), y1 + (22 if k % 2 else -16) + r.normal(0, 6)) for k in range(n)]
        L.pol([(cx, y0 - 20), *b[::-1]], osc, 13); L.pol([(cx - 6, y0 + 14), b[1], b[2], (cx - 8, y1 - 34)], cla)
        if nieve: L.pol([(cx, y0 - 14), (cx - w * .62, y1 - 54), (cx - w * .25, y1 - 78), (cx + 6, y1 - 52), (cx + w * .42, y1 - 74)], nieve)
    L.textura(.2, 40); return L.fin(110)
def roble(sem, osc, cla):
    L = Lienzo(560, 620, sem); r = L.r; L.pol([(252, 400), (308, 400), (322, 600), (238, 600)], (76, 54, 36), 10); c = [(280 + 125 * np.cos(a) * q, 255 + 105 * np.sin(a) * q, r.uniform(92, 122)) for a, q in zip(np.linspace(0, 6.28, 8), (1, 1, 1, 1, 1, 1, 1, 0))]
    for x, y, q in c: L.elip(x, y, q + 13, q + 13, TINTA)
    for x, y, q in c: L.elip(x, y, q, q, osc)
    for x, y, q in c: L.elip(x - q * .28, y - q * .34, q * .52, q * .44, cla)
    L.textura(.24, 36); return L.fin(110)
def seco(sem):
    L = Lienzo(560, 680, sem); r = L.r; col = (112, 94, 72)
    def rama(x, y, a, l, g, n, c, ex):
        q = (x + l * np.cos(a), y + l * np.sin(a)); L.lin([(x, y), q], g + ex, c)
        if n:
            for s in (-1, 1): rama(*q, a + s * R[n][s] , l * .72, g * .62, n - 1, c, ex)
    R = {n: {-1: r.uniform(.25, .6), 1: r.uniform(.25, .6)} for n in (1, 2, 3, 4)}
    rama(280, 660, -1.57, 205, 46, 4, TINTA, 16); rama(280, 660, -1.57, 205, 46, 4, col, 0); return L.fin(110)
def grupo(sem, hacer, n, w=900, h=420, tam=150):
    r = np.random.default_rng(sem); im = Image.new('RGBA', (w + 200, h + 300)); V = [hacer(sem * 10 + k) for k in range(4)]; P = []
    for i in range(n): a = r.uniform(0, 6.28); q = np.sqrt(r.random()); P.append((w/2 + 100 + w/2*.86*q*np.cos(a), 250 + h/2 + h/2*.86*q*np.sin(a)))
    for x, y in sorted(P, key=lambda p: p[1]): s = V[r.integers(4)]; e = tam * r.uniform(.85, 1.15) / s.width; s = s.resize((int(s.width*e), int(s.height*e)), Image.LANCZOS); im.alpha_composite(s, (max(0, int(x - s.width/2)), max(0, int(y - s.height))))
    im = im.crop(im.getbbox()); return im.resize((340, round(im.height * 340 / im.width)), Image.LANCZOS)

# --- construcciones
def casa(L, x, y, w, h, techo, muro=(206, 184, 146), g=7):
    f = w * .46; t = h * .95; L.pol([(x, y), (x+f, y), (x+f, y-h), (x+f/2, y-h-t), (x, y-h)], muro, g); L.pol([(x+f, y), (x+w, y-h*.12), (x+w, y-h*1.05), (x+f, y-h)], mez(muro, (40, 30, 30), .32), g)
    L.pol([(x+f/2, y-h-t), (x+w-f/2, y-h-t-h*.08), (x+w+w*.05, y-h*.98), (x+f, y-h*.94)], techo, g); L.pol([(x+f/2, y-h-t), (x-w*.05, y-h*.9), (x+w*.02, y-h*.78), (x+f/2, y-h-t*.72)], mez(techo, (30, 20, 20), .3), g*.7)
    for k in (.33, .66): L.lin([(x+f/2+(w-f)*k, y-h-t+4), (x+f+(w-f)*k, y-h*1.02)], g*.35, mez(techo, TINTA, .6))
    L.pol([(x+f*.34, y), (x+f*.66, y), (x+f*.66, y-h*.52), (x+f*.34, y-h*.52)], (70, 46, 32), g*.5)
def torre(L, x, y, w, h, techo=None, muro=(176, 170, 160), g=8, punta=1.5):
    for k in range(12): L.d.rectangle((x+w*k/12, y-h, x+w*(k+1)/12, y), fill=mez(mez(muro, (255, 250, 235), .22), mez(muro, (30, 26, 34), .5), k/11))
    L.lin([(x, y-h), (x, y), (x+w, y), (x+w, y-h)], g); L.d.rectangle((x+w*.4, y-h*.62, x+w*.6, y-h*.42), fill=(40, 32, 34))
    if techo: L.pol([(x-w*.16, y-h), (x+w/2, y-h-w*punta), (x+w*1.16, y-h)], mez(techo, (25, 20, 30), .28), g); L.pol([(x-w*.08, y-h-g/2), (x+w/2-g*.2, y-h-w*punta+g*1.6), (x+w*.46, y-h-g/2)], mez(techo, (255, 240, 220), .16))
    else:
        L.pol([(x-w*.12, y-h), (x+w*1.12, y-h), (x+w*1.12, y-h-w*.25), (x-w*.12, y-h-w*.25)], muro, g)
        for k in range(3): L.pol([(x-w*.12+w*.46*k, y-h-w*.25), (x+w*.2+w*.46*k, y-h-w*.25), (x+w*.2+w*.46*k, y-h-w*.48), (x-w*.12+w*.46*k, y-h-w*.48)], muro, g)
def muralla(L, x0, y0, x1, y1, h, muro=(176, 170, 160), g=8):
    L.pol([(x0, y0), (x1, y1), (x1, y1-h), (x0, y0-h)], mez(muro, (30, 26, 34), .16 if y1 >= y0 else .34), g); n = max(3, int(abs(x1-x0) / 34))
    for k in range(n): a, b = (k+.15)/n, (k+.65)/n; q = lambda t: (x0+(x1-x0)*t, y0+(y1-y0)*t-h); L.pol([q(a), q(b), (q(b)[0], q(b)[1]-h*.24), (q(a)[0], q(a)[1]-h*.24)], muro, g*.6)
def pobl(f, ancho): 
    def h(sem): L = Lienzo(1200, 1100, sem); f(L, L.r); L.textura(.12, 40); return L.fin(ancho)
    return h
ROJO, TEJA, PAJA, AZUL, PIEDRA = (168, 62, 46), (186, 104, 58), (200, 160, 84), (66, 84, 128), (178, 172, 162)
def aldea(L, r, t=(TEJA, PAJA, ROJO)):
    for x, y, w in ((330, 560, 230), (620, 600, 250), (440, 780, 270)): casa(L, x + r.integers(-20, 20), y, w, w*.42, t[r.integers(len(t))], g=11)
def pueblo(L, r):
    T = (TEJA, ROJO, PAJA); casa(L, 180, 620, 200, 84, T[0], g=9); torre(L, 545, 640, 92, 270, AZUL, (196, 184, 160), 9); casa(L, 790, 620, 210, 88, T[1], g=9)
    for x, y, i in ((330, 700, 2), (650, 720, 0), (200, 830, 1), (470, 880, 0), (760, 850, 2)): casa(L, x + r.integers(-14, 14), y, 215, 90, T[i], g=9)
def castillo(L, r, techo=(74, 84, 134), muro=(196, 164, 112)):
    muralla(L, 170, 640, 600, 480, 120, muro); muralla(L, 600, 480, 1030, 640, 120, muro)
    for x, y, w, h in ((560, 560, 100, 230), (380, 600, 84, 250), (740, 600, 84, 250)): torre(L, x, y, w, h, techo, muro)
    torre(L, 525, 700, 150, 420, techo, muro, 9, 1.7); torre(L, 400, 740, 100, 230, techo, muro); torre(L, 700, 740, 100, 230, techo, muro)
    muralla(L, 170, 720, 480, 900, 140, muro); muralla(L, 720, 900, 1030, 720, 140, muro); muralla(L, 480, 900, 720, 900, 150, muro)
    for x, y in ((120, 730), (985, 730), (420, 915), (690, 915)): torre(L, x, y, 96, 240, techo, muro)
    L.pol([(555, 900), (645, 900), (645, 820), (600, 780), (555, 820)], (58, 40, 30), 8)
def fortaleza(L, r):
    m = (168, 166, 162); muralla(L, 200, 620, 600, 480, 170, m, 9); muralla(L, 600, 480, 1000, 620, 170, m, 9); torre(L, 510, 560, 180, 300, None, m, 10); torre(L, 640, 660, 110, 170, ROJO, (190, 170, 150), 9)
    casa(L, 430, 690, 200, 80, ROJO, g=9); muralla(L, 220, 720, 600, 880, 180, m, 9); muralla(L, 600, 880, 980, 720, 180, m, 9)
    for x, y in ((120, 740), (900, 740), (500, 930)): torre(L, x, y, 200, 300, None, m, 10)
def hielo(L, r):
    m = (188, 204, 222); t = (84, 128, 176)
    for x, y, w, h in ((560, 640, 130, 420), (400, 680, 100, 260), (740, 690, 96, 300)): torre(L, x, y, w, h, t, m, 10, 2.3)
    for x, y in ((230, 800), (470, 850), (740, 830)): casa(L, x, y, 240, 92, (222, 232, 242), (150, 164, 184), 10)
def palafitos(L, r):
    for x, y, w in ((200, 620, 260), (720, 600, 270), (460, 560, 230), (330, 840, 290), (690, 850, 270)):
        for k in (.08, .42, .92): L.lin([(x+w*k, y-10), (x+w*k, y+62)], 13, (72, 52, 36))
        casa(L, x, y, w, w*.36, (108, 112, 56) if r.random() < .6 else (134, 104, 58), (130, 100, 66), 10)
    L.pol([(140, 912), (1050, 912), (1030, 936), (160, 936)], (112, 84, 54), 8)
def oasis(L, r):
    m = (222, 188, 132)
    def cubo(x, y, w, h): L.pol([(x, y), (x+w*.6, y), (x+w*.6, y-h), (x, y-h)], m, 9); L.pol([(x+w*.6, y), (x+w, y-h*.16), (x+w, y-h*1.16), (x+w*.6, y-h)], mez(m, (70, 40, 30), .34), 9); L.pol([(x, y-h), (x+w*.6, y-h), (x+w, y-h*1.16), (x+w*.4, y-h*1.16)], mez(m, (255, 245, 220), .3), 9); L.d.rectangle((x+w*.22, y-h*.5, x+w*.38, y-4), fill=(80, 50, 36))
    cubo(220, 620, 220, 130); cubo(800, 630, 210, 120); L.elip(610, 470, 150, 140, (204, 126, 62), 10); L.elip(570, 425, 62, 46, (232, 166, 98)); cubo(440, 680, 370, 200)
    torre(L, 390, 640, 66, 300, (204, 126, 62), m, 9); torre(L, 810, 640, 66, 300, (204, 126, 62), m, 9)
    for x, y in ((170, 800), (420, 860), (690, 850), (900, 780)): cubo(x, y, 210, 120)
def templo(L, r):
    m = (212, 206, 192); L.pol([(260, 860), (940, 860), (900, 810), (300, 810)], m, 10); L.pol([(300, 520), (900, 520), (600, 340)], mez(m, ROJO, .25), 10); L.pol([(300, 560), (900, 560), (900, 520), (300, 520)], m, 9); L.d.rectangle((330, 565, 870, 806), fill=(84, 74, 70))
    for k in range(5): torre_x = 325 + k * 122; L.pol([(torre_x, 810), (torre_x+62, 810), (torre_x+56, 562), (torre_x+6, 562)], m, 8)
def ruinas(L, r):
    m = (160, 156, 142)
    for x, h, w in ((280, 300, 90), (470, 170, 84), (650, 360, 92), (840, 210, 86)): L.pol([(x, 820), (x+w, 820), (x+w, 820-h+r.integers(0, 60)), (x+w*.6, 820-h-20), (x+w*.35, 820-h+36), (x, 820-h)], m, 11)
    L.pol([(640, 470), (930, 610), (915, 650), (640, 520)], mez(m, TINTA, .2), 10); [L.elip(x, 836, 46, 28, m, 9) for x in (420, 610, 800, 230)]
def campamento(L, r):
    for x, y, w, c in ((230, 640, 300, (196, 170, 120)), (650, 620, 300, (170, 84, 60)), (420, 850, 350, (208, 186, 138))): L.pol([(x, y), (x+w/2, y-w*.72), (x+w, y)], c, 12); L.pol([(x+w/2, y-w*.72), (x+w, y), (x+w*.62, y)], mez(c, TINTA, .3), 8); L.pol([(x+w*.4, y), (x+w/2, y-w*.42), (x+w*.6, y)], (56, 40, 32), 6)
def faro(L, r): L.pol([(330, 900), (870, 900), (800, 800), (420, 790)], (128, 124, 118), 12); torre(L, 510, 830, 180, 460, ROJO, (226, 220, 206), 12, .9); L.elip(600, 420, 44, 44, (255, 214, 110), 9)
def torre_sola(L, r): torre(L, 490, 880, 220, 520, (74, 84, 134), PIEDRA, 13, 1.5)

# --- campo
TRIGO, VERDURA, ARADO, PASTO = (206, 172, 84), (124, 148, 66), (140, 104, 66), (164, 166, 84)
def parcela(L, p, c, r):  # cuadrilatero con surcos; p: arriba-izq, arriba-der, abajo-der, abajo-izq
    p = np.array(p, 'float64'); L.pol(p, c); n = int(np.hypot(*(p[3] - p[0])) / 17); o = mez(c, TINTA, .3); cl = mez(c, (255, 244, 200), .28)
    for k in range(1, n):
        a, b = p[0] + (p[3] - p[0]) * k / n, p[1] + (p[2] - p[1]) * k / n; q = [a + (b - a) * u + (0, r.normal(0, 1.6)) for u in np.linspace(.02, .98, 9)]; L.lin(q, 4, o); L.lin([(x, y + 5) for x, y in q], 3, cl)
    L.lin([*p, p[0]], 7, mez(c, TINTA, .62))
def campos(sem):  # manta de parcelas vistas en perspectiva
    L = Lienzo(1300, 760, sem); r = L.r; nx, ny = 4, 3; G = np.zeros((ny + 1, nx + 1, 2)); C = [TRIGO, VERDURA, ARADO, PASTO, TRIGO]
    for j in range(ny + 1):
        for i in range(nx + 1): G[j, i] = (150 + 255 * i + 34 * j + r.normal(0, 22), 90 + 180 * j - 14 * i + r.normal(0, 14))
    fuera = {(0, 0), (ny - 1, nx - 1)} if sem % 2 else {(0, nx - 1), (ny - 1, 0)}
    if sem % 3 == 0: fuera.add((0, 1))
    for j in range(ny):
        for i in range(nx):
            if (j, i) in fuera: continue
            q = [G[j, i], G[j, i+1], G[j+1, i+1], G[j+1, i]]; m = sum(q) / 4; parcela(L, [m + (v - m) * .955 for v in q], C[r.integers(5)], r)
            if r.random() < .5:  # seto en un borde
                for u in np.linspace(.05, .95, 9): x, y = q[3] + (q[2] - q[3]) * u; e = r.uniform(11, 18); L.elip(x, y - 5, e + 4, e + 3, TINTA); L.elip(x, y - 5, e, e - 1, (88, 106, 50)); L.elip(x - 4, y - 9, e * .5, e * .42, (128, 144, 72))
    L.textura(.14, 60); return L.fin(420)
def huerta(sem):
    L = Lienzo(900, 560, sem); r = L.r
    for j in range(4):
        for i in range(6):
            x, y = 110 + 125 * i + 26 * j + r.normal(0, 7), 110 + 115 * j + r.normal(0, 5); L.elip(x + 12, y + 34, 40, 13, (70, 60, 34, 90)); L.lin([(x, y + 8), (x, y + 34)], 11, (76, 54, 36)); L.elip(x, y - 10, 45, 41, TINTA); L.elip(x, y - 10, 37, 33, (92, 116, 52)); L.elip(x - 9, y - 20, 20, 15, (138, 158, 78))
            for _ in range(3): L.elip(x + r.uniform(-22, 22), y - 8 + r.uniform(-14, 16), 5, 5, (190, 66, 46))
    L.textura(.12, 40); return L.fin(280)
def molino(L, r):
    m = (214, 204, 182); x, y = 600, 940; L.pol([(x-130, y), (x+130, y), (x+88, y-400), (x-88, y-400)], m, 13); L.pol([(x+30, y-6), (x+123, y-6), (x+82, y-396), (x+24, y-396)], mez(m, (40, 30, 34), .28)); L.lin([(x+130, y), (x+88, y-400)], 13)
    L.pol([(x-112, y-396), (x, y-540), (x+112, y-396)], TEJA, 13); L.pol([(x+8, y-524), (x+100, y-402), (x+24, y-402)], mez(TEJA, (30, 20, 20), .32)); L.pol([(x-36, y), (x+30, y), (x+30, y-110), (x-3, y-136), (x-36, y-110)], (70, 46, 32), 9); L.d.rectangle((x-24, y-260, x+16, y-206), fill=(52, 40, 34))
    c = np.array((x - 6, y - 420.)); g = .5 + r.uniform(-.15, .15)
    for k in range(4):
        a = g + k * np.pi / 2; u = np.array((np.cos(a), np.sin(a))); v = np.array((-u[1], u[0])); q = [c + u * 70, c + u * 330, c + u * 330 + v * 84, c + u * 70 + v * 70]; L.pol(q, (232, 222, 196), 9)
        for s in (.25, .5, .75): L.lin([q[0] + (q[1] - q[0]) * s, q[3] + (q[2] - q[3]) * s], 5, (120, 98, 72))
        L.lin([c, c + u * 345], 15, (84, 60, 42))
    L.elip(*c, 24, 24, (120, 86, 56), 8)
def granja(L, r):
    casa(L, 380, 700, 330, 130, ROJO, g=11); casa(L, 720, 780, 230, 96, PAJA, g=11)
    for x, y in ((330, 830), (440, 860)): L.elip(x, y - 34, 56, 50, TINTA); L.elip(x, y - 34, 46, 40, (214, 176, 92)); L.elip(x - 12, y - 48, 20, 14, (238, 208, 130))
    for x0, x1, y in ((560, 1000, 890),):
        L.lin([(x0, y - 34), (x1, y - 34)], 9, (110, 82, 54)); L.lin([(x0, y - 14), (x1, y - 14)], 9, (110, 82, 54))
        for x in np.linspace(x0, x1, 7): L.lin([(x, y - 52), (x, y)], 13, (92, 66, 44))
def puente(L, r):
    m = (176, 166, 148); X = np.linspace(240, 960, 25); a = lambda y, h: [(x, y - h * np.sin((x - 240) / 720 * np.pi)) for x in X]
    L.pol([*a(560, 90), *a(700, 90)[::-1]], (166, 140, 100), 9); f = a(700, 90); L.pol([*f, (960, 800), (240, 800)], m, 11)
    for x in (410, 600, 790): L.pol([(x - 62, 802), *[(x + 62 * np.cos(t), 760 - 62 * np.sin(t) * 1.05) for t in np.linspace(np.pi, 0, 14)], (x + 62, 802)], (62, 88, 96), 9)
    for q in (a(560, 90), f): L.lin([(x, y - 22) for x, y in q], 20, TINTA); L.lin([(x, y - 22) for x, y in q], 10, mez(m, (255, 250, 235), .3))
def cartel(L, r):
    L.lin([(600, 940), (600, 430)], 44); L.lin([(600, 940), (600, 430)], 26, (122, 88, 58)); c = (188, 148, 96)
    L.pol([(470, 480), (800, 480), (890, 545), (800, 610), (470, 610)], c, 15); L.pol([(730, 650), (430, 650), (345, 710), (430, 770), (730, 770)], mez(c, TINTA, .14), 15)
    for x0, x1, y in ((530, 770, 545), (470, 690, 710)): L.lin([(x0, y), (x1, y)], 9, mez(c, TINTA, .6))

# --- ciudad
TECHOS = (TEJA, ROJO, PAJA, (150, 92, 62), (112, 104, 108), TEJA)
def chimenea(L, x, y, h=90, c=(150, 120, 104), g=9): L.pol([(x, y), (x + 44, y), (x + 44, y - h), (x, y - h)], c, g); L.pol([(x - 8, y - h), (x + 52, y - h), (x + 52, y - h - 18), (x - 8, y - h - 18)], mez(c, TINTA, .2), g * .8)
def casa_sola(L, r):
    t = TECHOS[r.integers(6)]; m = [(206, 184, 146), (220, 206, 178), (190, 162, 126)][r.integers(3)]; w = r.integers(520, 640); h = r.integers(200, 270); casa(L, 300, 860, w, h, t, m, 20)
    if r.random() < .6: chimenea(L, 300 + w * .66, 860 - h * 1.75, 90, g=16)
    x = 300 + w * .72; L.pol([(x, 860 - h * .42), (x + 60, 860 - h * .46), (x + 60, 860 - h * .76), (x, 860 - h * .72)], (72, 62, 60), 11)
def manzana(L, r):
    for j, (y, n) in enumerate(((430, 3), (620, 4), (820, 3))):
        for i in range(n):
            x = 170 + (0 if n == 4 else 110) + i * 215 + r.integers(-16, 16)
            if r.random() < .12: continue
            casa(L, x, y + r.integers(-24, 24), r.integers(196, 236), r.integers(80, 112), TECHOS[r.integers(6)], [(206, 184, 146), (220, 206, 178), (190, 162, 126)][r.integers(3)], 9)
            if r.random() < .3: chimenea(L, x + 130, y - 165, 40, g=6)
def caseron(L, r):
    m = (222, 210, 188); t = (AZUL, ROJO)[r.integers(2)]; casa(L, 540, 720, 400, 170, t, m, 12); torre(L, 440, 800, 120, 400, t, m, 11); casa(L, 250, 860, 300, 140, t, m, 12); casa(L, 620, 880, 330, 130, t, m, 12)
def puerta(L, r):
    m = PIEDRA; muralla(L, 430, 900, 770, 900, 330, m, 11); L.pol([(505, 900), (695, 900), (695, 740), *[(600 + 95 * np.cos(a), 740 - 95 * np.sin(a)) for a in np.linspace(0, np.pi, 12)], (505, 740)], (54, 40, 32), 12)
    for x in (540, 580, 620, 660): L.lin([(x, 660 if 560 < x < 640 else 690), (x, 800)], 8, (120, 112, 104))
    for y in (700, 750, 800): L.lin([(512, y), (688, y)], 7, (120, 112, 104))
    for x in (270, 740): torre(L, x, 930, 190, 480, AZUL, m, 12, 1.2)
def torreon(L, r): torre(L, 470, 900, 260, 430, None, PIEDRA, 17)
def plaza(sem):
    L = Lienzo(1200, 800, sem); r = L.r; c = (190, 180, 158); L.elip(600, 400, 540, 330, mez(c, TINTA, .55)); L.elip(600, 400, 526, 318, c)
    for q in np.linspace(.16, .96, 9):
        n = int(58 * q) + 8; f = r.random()
        for k in range(n): a = (k + f) / n * 2 * np.pi; L.elip(600 + 526 * q * np.cos(a), 400 + 318 * q * np.sin(a), 21, 12, mez(c, TINTA, r.uniform(.08, .26)))
    L.textura(.1, 60); return L.fin(420)
def fuente(L, r):
    m = (196, 190, 178); L.elip(600, 800, 300, 120, mez(m, TINTA, .2), 14); L.elip(600, 770, 300, 116, m, 14); L.elip(600, 770, 250, 90, (110, 162, 176), 10); L.pol([(560, 770), (640, 770), (625, 560), (575, 560)], m, 12); L.elip(600, 560, 130, 44, m, 12); L.elip(600, 552, 100, 28, (140, 190, 200)); L.pol([(580, 545), (620, 545), (600, 420)], m, 11)
    for s in (-1, 1): L.trazo([(600 + s * 108, 570), (600 + s * 128, 640), (600 + s * 132, 740)], 14, 9, (188, 218, 224))
def mercado(L, r):
    for x, y, c in ((250, 480, ROJO), (560, 450, AZUL), (820, 520, (188, 150, 62)), (180, 760, (96, 124, 70)), (500, 790, ROJO), (800, 830, (150, 96, 134))):
        w = 250; L.pol([(x + 14, y - 62), (x + w - 14, y - 62), (x + w - 14, y), (x + 14, y)], (146, 108, 70), 9)
        for k in range(5): L.elip(x + 40 + k * 42, y - 66, 19, 15, [(196, 78, 50), (214, 170, 78), (116, 142, 64)][r.integers(3)], 5)
        for q in (x + 16, x + w - 16): L.lin([(q, y - 60), (q, y - 160)], 12, (92, 66, 44))
        for k in range(6): a, b = x - 10 + (w + 20) * k / 6, x - 10 + (w + 20) * (k + 1) / 6; e = lambda q: x + 25 + (q - x + 10) * (w - 50) / (w + 20); L.pol([(a, y - 130), (b, y - 130), (e(b), y - 215), (e(a), y - 215)], c if k % 2 == 0 else (236, 226, 204))
        L.lin([(x - 10, y - 130), (x + w + 10, y - 130), (x + w - 25, y - 215), (x + 25, y - 215), (x - 10, y - 130)], 10)
def taberna(L, r):
    casa(L, 280, 860, 560, 230, (150, 92, 62), (220, 206, 178), 15); chimenea(L, 650, 450, 110, g=12); casa(L, 700, 880, 260, 130, (150, 92, 62), (206, 184, 146), 13)
    L.lin([(262, 610), (150, 610)], 15, (92, 66, 44)); L.pol([(140, 640), (236, 640), (236, 752), (140, 752)], (196, 152, 84), 12); L.pol([(164, 672), (206, 672), (202, 728), (168, 728)], (236, 220, 170), 7)
    for x in (560, 610, 660): L.pol([(x, 780), (x + 32, 777), (x + 32, 715), (x, 718)], (244, 200, 104), 7)
def herreria(L, r):
    casa(L, 300, 840, 480, 200, (104, 98, 102), (176, 164, 148), 15); chimenea(L, 590, 490, 190, (128, 116, 110), 13); L.pol([(560, 830), (720, 806), (720, 700), (560, 716)], (58, 40, 36), 11); L.elip(640, 786, 54, 32, (232, 128, 46)); L.elip(640, 794, 28, 18, (252, 212, 110))
    L.pol([(810, 900), (930, 900), (905, 860), (835, 860)], (96, 70, 48), 10); L.pol([(770, 822), (830, 800), (960, 800), (960, 836), (900, 862), (840, 862)], (118, 118, 126), 11)
def cuartel(L, r):
    casa(L, 330, 860, 620, 220, (92, 100, 122), (190, 184, 174), 14); torre(L, 220, 880, 170, 430, None, PIEDRA, 13); L.lin([(305, 370), (305, 190)], 13, (92, 66, 44)); L.pol([(312, 196), (450, 232), (312, 276)], ROJO, 11)
def jardin(sem):
    L = Lienzo(900, 600, sem); r = L.r; p = [(90, 130), (770, 90), (830, 480), (130, 520)]; L.pol(p, (128, 150, 74), 8); L.lin([(430, 112), (480, 500)], 34, (204, 184, 138)); L.lin([(112, 325), (800, 285)], 30, (204, 184, 138)); L.elip(455, 305, 66, 44, (204, 184, 138)); L.elip(455, 303, 34, 21, (110, 162, 176), 6)
    for a, b in zip(p, p[1:] + p[:1]):
        for u in np.linspace(0, 1, 17): x, y = a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u; L.elip(x, y, 25, 22, TINTA); L.elip(x, y, 19, 16, (88, 110, 52)); L.elip(x - 5, y - 6, 8, 6, (134, 154, 78))
    for x, y in ((250, 220), (630, 190), (270, 420), (660, 400)):
        L.elip(x, y, 62, 56, TINTA); L.elip(x, y, 53, 47, (92, 116, 54)); L.elip(x - 14, y - 16, 28, 22, (138, 158, 80))
        for _ in range(4): L.elip(x + r.uniform(-100, 100), y + r.uniform(50, 74), 8, 7, [(206, 84, 90), (232, 208, 106), (226, 222, 236)][r.integers(3)])
    L.textura(.1, 40); return L.fin(560)

# --- climas
def palma(sem):
    L = Lienzo(700, 800, sem); r = L.r; k = r.choice((-1, 1)); X = lambda u: 350 + k * 90 * u ** 1.7; tr = [(X(u), 770 - 480 * u) for u in np.linspace(0, 1, 14)]
    L.trazo(tr, 66, 46); L.trazo(tr, 46, 28, (158, 118, 76)); c = np.array(tr[-1])
    for x, y in tr[1:-1]: L.lin([(x - 17, y), (x + 17, y - 5)], 6, (104, 74, 48))
    H = [(a, r.uniform(210, 260)) for a in (-2.9, -2.35, -1.75, -1.2, -.65, -.1, .35, 2.8)]
    for paso in (0, 1):
        for a, l in H:
            u = np.linspace(0, 1, 12); m = np.stack([c[0] + np.cos(a) * l * u, c[1] + np.sin(a) * l * u * .8 + 190 * u ** 2.2], 1); g = np.sin(np.pi * np.clip(u * .92 + .08, 0, 1)) * 40 + (11 if not paso else 0); d = np.gradient(m, axis=0); nn = np.stack([-d[:, 1], d[:, 0]], 1) / (np.hypot(*d.T)[:, None] + 1e-6)
            L.pol([*(m + nn * g[:, None]), *(m - nn * g[:, None] * .55)[::-1]], TINTA if not paso else (92, 128, 58)); paso and L.trazo(m[:-1], 9, 4, (148, 172, 86))
    for q in (-20, 18): L.elip(c[0] + q, c[1] + 26, 20, 20, (128, 84, 50), 6)
    L.textura(.14, 40); return L.fin(130)
def cactus(sem):
    L = Lienzo(520, 700, sem); r = L.r; c = (98, 132, 74); B = [[(260, 670), (260, 130)]]
    for s in (-1, 1):
        if r.random() < .85: y = r.uniform(330, 450); B.append([(260, y), (260 + s * 120, y - 10), (260 + s * 126, y - r.uniform(110, 190))])
    for g, col in ((104, TINTA), (80, c)):
        for i, b in enumerate(B): L.lin(b, g * (1 if not i else .74), col)
    for i, b in enumerate(B):
        for o in (-17, 5): p = b if not i else b[1:]; L.lin([(x + o, y + 4) for x, y in p], 6, (150, 176, 104) if o < 0 else (64, 92, 52))
    L.textura(.14, 40); return L.fin(90)
def roca(sem, luz, sombra, nieve=None):
    L = Lienzo(900, 620, sem); r = L.r
    for x, y, w, h in ((560, 500, 270, 250), (300, 540, 330, 330), (610, 575, 200, 130)):
        w *= r.uniform(.85, 1.15); h *= r.uniform(.85, 1.1); a = (x + w * .5, y); p = [(x - w * .5, y), (x - w * .44, y - h * .5), (x - w * .16, y - h), (x + w * .2, y - h * .9), (x + w * .46, y - h * .42), a]; L.pol(p, luz); m = (x + w * .02, y - h * .5); L.pol([p[3], p[4], a, (x + w * .06, y), m], sombra); L.pol([p[2], p[3], m, (x - w * .3, y - h * .56)], mez(luz, (255, 250, 235), .25))
        if nieve: L.pol([p[1], p[2], p[3], p[4], (x + w * .3, y - h * .5), (x + w * .1, y - h * .62), (x - w * .14, y - h * .46)], nieve)
        L.lin([*p, p[0]], 15); L.lin([p[2], (x - w * .3, y - h * .56)], 6, mez(sombra, TINTA, .4))
    L.textura(.18, 50); return L.fin(150)
def sauce(sem):  # arbol de pantano, con musgo colgante
    L = Lienzo(760, 760, sem); r = L.r; tr = (84, 70, 50); L.pol([(330, 420), (430, 420), (440, 620), (520, 720), (420, 700), (380, 730), (340, 700), (240, 720), (322, 620)], tr, 12); osc, cla = (74, 86, 46), (118, 130, 66)
    c = [(380 + 210 * np.cos(a) * q, 290 + 105 * np.sin(a) * q, r.uniform(98, 128)) for a, q in zip(np.linspace(0, 6.28, 9), [1] * 8 + [0])]
    H = [(x, r.uniform(330, 380), r.uniform(100, 210)) for x in np.linspace(120, 640, 17)]
    for x, y, l in H: L.lin([(x, y), (x + r.uniform(-8, 8), y + l)], 27)
    for x, y, q in c: L.elip(x, y, q + 13, q + 11, TINTA)
    for x, y, l in H: L.lin([(x, y - 20), (x, y + l - 4)], 14, mez(osc, cla, r.uniform(0, .6)))
    for x, y, q in c: L.elip(x, y, q, q * .96, osc)
    for x, y, q in c: L.elip(x - q * .25, y - q * .34, q * .52, q * .4, cla)
    L.textura(.24, 36); return L.fin(140)
def junco(sem):
    L = Lienzo(600, 480, sem); r = L.r; P = [(x + r.normal(0, 8), 440 + r.uniform(-24, 10), r.uniform(190, 340), r.uniform(-60, 60)) for x in np.linspace(130, 470, 15)]
    for x, y, h, k in P: L.trazo([(x, y), (x + k * .3, y - h * .5), (x + k, y - h)], 21, 11)
    for x, y, h, k in P: L.trazo([(x, y), (x + k * .3, y - h * .5), (x + k, y - h)], 11, 4, mez((96, 116, 54), (160, 168, 84), r.random()))
    for x, y, h, k in P[::3]: L.lin([(x + k, y - h - 6), (x + k * .9, y - h + 52)], 31); L.lin([(x + k, y - h - 6), (x + k * .9, y - h + 52)], 19, (128, 80, 46))
    return L.fin(100)
def charco(sem):
    L = Lienzo(900, 460, sem); r = L.r; A = np.linspace(0, 6.28, 26)[:-1]; q = 1 + .13 * np.sin(A * 3 + sem) + r.normal(0, .035, 25); f = lambda k: [(450 + 390 * k * v * np.cos(a), 230 + 180 * k * v * np.sin(a)) for a, v in zip(A, q)]
    L.pol(f(1.06), (72, 70, 42)); L.pol(f(1), (96, 130, 112), 9); L.pol(f(.72), (112, 148, 128)); [L.lin([(x, y), (x + 90, y)], 6, (170, 196, 176)) for x, y in ((330, 180), (470, 270), (280, 260))]
    for _ in range(6): a = r.uniform(0, 6.28); L.elip(450 + 270 * np.cos(a), 230 + 116 * np.sin(a), 34, 17, (112, 140, 62), 5)
    L.textura(.12, 60); return L.fin(200)
def mata(sem, flor=None):
    L = Lienzo(620, 360, sem); r = L.r
    for _ in range(11):
        x, y = r.uniform(80, 540), r.uniform(150, 330); col = mez((110, 134, 56), (164, 172, 84), r.random())
        for k in (-30, -11, 11, 30): L.trazo([(x, y), (x + k * .5, y - 36), (x + k, y - 72)], 12, 5, mez(col, TINTA, .45)); L.trazo([(x, y), (x + k * .5, y - 34), (x + k, y - 68)], 6, 3, col)
        if flor: q = flor[r.integers(len(flor))]; L.elip(x + 6, y - 74, 14, 13, TINTA); L.elip(x + 6, y - 74, 10, 9, q)
    return L.fin(110)
def oasis_agua(L, r):
    L.elip(600, 740, 440, 190, (156, 158, 78), 10); L.elip(600, 745, 340, 136, (104, 160, 172), 9); L.elip(570, 725, 220, 74, (136, 188, 194))
    for x, y, s, a in ((230, 760, 3, 300), (420, 640, 5, 290), (800, 640, 8, 300), (960, 790, 9, 330), (330, 900, 12, 280)): p = palma(s); p = p.resize((a, int(p.height * a / p.width)), Image.LANCZOS); L.im.alpha_composite(p, (int(x - a / 2), int(max(0, y - p.height)))); L.d = ImageDraw.Draw(L.im)
def cabana(L, r):
    for x in (310, 520, 760, 880): L.lin([(x, 800), (x, 950)], 34); L.lin([(x, 800), (x, 950)], 18, (92, 68, 46))
    L.pol([(230, 800), (980, 800), (960, 840), (250, 840)], (120, 92, 60), 12); casa(L, 300, 800, 560, 230, (108, 112, 56), (134, 104, 70), 17); L.lin([(240, 850), (170, 960)], 14, (92, 68, 46))
NEV, TNEV = (206, 200, 190), ((226, 234, 242), (212, 224, 236), (234, 240, 246)); DES, PAN = (222, 188, 132), ((108, 112, 56), (134, 104, 58), (96, 98, 60))
def cubo(L, x, y, w, h, m=DES):
    L.pol([(x, y), (x+w*.6, y), (x+w*.6, y-h), (x, y-h)], m, 9); L.pol([(x+w*.6, y), (x+w, y-h*.16), (x+w, y-h*1.16), (x+w*.6, y-h)], mez(m, (70, 40, 30), .34), 9); L.pol([(x, y-h), (x+w*.6, y-h), (x+w, y-h*1.16), (x+w*.4, y-h*1.16)], mez(m, (255, 245, 220), .3), 9); L.d.rectangle((x+w*.22, y-h*.5, x+w*.38, y-4), fill=(80, 50, 36))
def aldea_nieve(L, r): aldea(L, r, TNEV)
def aldea_desierto(L, r):
    for x, y, w, h in ((300, 560, 250, 130), (610, 600, 270, 150), (420, 790, 300, 150)): cubo(L, x + r.integers(-20, 20), y, w, h)
def aldea_pantano(L, r):
    for x, y, w in ((290, 540, 250), (620, 590, 260), (430, 790, 280)):
        for k in (.1, .45, .9): L.lin([(x+w*k, y-8), (x+w*k, y+54)], 14, (72, 52, 36))
        casa(L, x, y, w, w*.4, PAN[r.integers(3)], (130, 100, 66), 11)
def poblado(casas, torre_):
    def f(L, r):
        casas(L, 180, 620, 200, r); torre_(L); casas(L, 790, 620, 210, r)
        for x, y in ((330, 700), (650, 720), (200, 830), (470, 880), (760, 850)): casas(L, x + r.integers(-14, 14), y, 215, r)
    return f
pueblo_nieve = poblado(lambda L, x, y, w, r: casa(L, x, y, w, w*.42, TNEV[r.integers(3)], NEV, 9), lambda L: torre(L, 545, 640, 92, 270, (84, 128, 176), (188, 204, 222), 9))
pueblo_desierto = poblado(lambda L, x, y, w, r: cubo(L, x, y, w, w*.52), lambda L: (torre(L, 545, 660, 80, 230, (204, 126, 62), DES, 9), L.elip(700, 600, 74, 70, (204, 126, 62), 9)))
def _pal(L, x, y, w, r):
    for k in (.1, .45, .9): L.lin([(x+w*k, y-8), (x+w*k, y+44)], 11, (72, 52, 36))
    casa(L, x, y, w, w*.4, PAN[r.integers(3)], (130, 100, 66), 9)
pueblo_pantano = poblado(_pal, lambda L: torre(L, 545, 640, 88, 250, (96, 98, 60), (138, 112, 78), 9))

# --- castillo por dentro: los mismos tonos que la pieza 'castillo'
ARENA, ALMENA = (196, 164, 112), (74, 84, 134)
def ventana(L, x, y, w=22, h=52, luz=True): L.pol([(x, y), (x + w, y), (x + w, y - h * .7), (x + w / 2, y - h), (x, y - h * .7)], (236, 196, 104) if luz else (52, 40, 40), 6)
def nave(L, x, y, w, h, techo=ALMENA, muro=(214, 190, 146), g=9, vent=3):  # edificio largo visto de frente
    L.pol([(x, y), (x + w, y), (x + w, y - h), (x, y - h)], muro, g); L.pol([(x + w * .72, y), (x + w, y), (x + w, y - h), (x + w * .72, y - h)], mez(muro, (40, 30, 30), .14)); L.lin([(x + w, y - h), (x + w, y), (x, y), (x, y - h)], g)
    a = h * .85; p = [(x - w * .03, y - h), (x + w * 1.03, y - h), (x + w * .95, y - h - a), (x + w * .05, y - h - a)]; L.pol(p, techo, g)
    for k in range(1, 9): q = k / 9; L.lin([(x - w * .03 + w * 1.06 * q, y - h - 4), (x + w * .05 + w * .9 * q, y - h - a + 4)], 3, mez(techo, TINTA, .45))
    for k in range(vent): ventana(L, x + w * (k + .5) / vent - 11, y - h * .28, 22, h * .5)
def alcazar(L, r):
    m, q = ARENA, ALMENA
    for x in (300, 800): torre(L, x, 640, 100, 330, q, m, 9, 1.6)
    torre(L, 505, 700, 190, 450, q, m, 11, 1.2)                                  # torre mayor
    for x in (548, 630): ventana(L, x, 330, 24, 60)
    nave(L, 130, 830, 330, 170, vent=4); nave(L, 740, 830, 330, 170, vent=4)         # alas
    for x in (90, 1000): torre(L, x, 860, 110, 300, q, m, 10, 1.5)
    nave(L, 400, 900, 400, 230, vent=0)                                             # cuerpo central con porton
    for x in (360, 744): torre(L, x, 930, 96, 380, q, m, 10, 1.6)
    L.pol([(530, 900), (670, 900), (670, 790), *[(600 + 70 * np.cos(a), 790 - 70 * np.sin(a)) for a in np.linspace(0, np.pi, 10)], (530, 790)], (58, 40, 30), 11); L.lin([(600, 722), (600, 900)], 7)
    for x in (478, 698): ventana(L, x, 830, 26, 74)
    for k in range(4): L.pol([(520 - k * 16, 918 + k * 17), (680 + k * 16, 918 + k * 17), (680 + k * 16, 901 + k * 17), (520 - k * 16, 901 + k * 17)], mez((206, 196, 174), TINTA, .05 * k), 6)
    for x in (456, 752): L.pol([(x - 14, 700), (x + 14, 700), (x + 14, 778), (x, 762), (x - 14, 778)], ROJO, 5)
def puerta_castillo(L, r):
    m = ARENA; muralla(L, 420, 900, 780, 900, 330, m, 11); L.pol([(500, 900), (700, 900), (700, 730), *[(600 + 100 * np.cos(a), 730 - 100 * np.sin(a)) for a in np.linspace(0, np.pi, 12)], (500, 730)], (54, 40, 32), 12)
    for x in (535, 578, 622, 665): L.lin([(x, 650 if 560 < x < 640 else 680), (x, 790)], 8, (120, 112, 104))
    for y in (690, 740, 790): L.lin([(508, y), (692, y)], 7, (120, 112, 104))
    for x in (250, 750): torre(L, x, 930, 200, 480, ALMENA, m, 12, 1.2)
    for x in (470, 730): L.pol([(x - 15, 600), (x + 15, 600), (x + 15, 690), (x, 672), (x - 15, 690)], ROJO, 6)
def torre_castillo(L, r): torre(L, 480, 920, 240, 440, ALMENA, ARENA, 16, 1.35)
def capilla(L, r):
    m = (224, 214, 192); torre(L, 300, 860, 150, 430, ALMENA, m, 12, 1.7); L.lin([(375, 176), (375, 110)], 11); L.elip(375, 100, 20, 20, (222, 184, 84), 9); casa(L, 430, 880, 480, 210, ALMENA, m, 13)
    L.elip(541, 610, 34, 34, (150, 186, 204), 9)
    for x in (700, 770, 840): ventana(L, x, 800, 32, 96)
def caballeriza(L, r):
    t = (150, 104, 66); nave(L, 150, 860, 900, 190, t, (190, 158, 112), 12, 0)
    for k in range(5): x = 185 + k * 172; L.pol([(x, 860), (x + 126, 860), (x + 126, 735), (x, 735)], (62, 46, 36), 10); L.pol([(x, 860), (x + 126, 860), (x + 126, 806), (x, 806)], (142, 104, 66), 9); L.lin([(x + 6, 810), (x + 120, 856)], 6)
    for x in (110, 1064): L.elip(x, 872, 52, 40, (212, 176, 88), 9); L.lin([(x - 26, 860), (x + 20, 890)], 5, (150, 116, 56))
def barraca(L, r):
    nave(L, 200, 860, 760, 200, (92, 100, 122), (196, 180, 150), 12, 0); [ventana(L, x, 805, 26, 90) for x in (330, 440, 720, 830)]; torre(L, 120, 890, 150, 380, None, ARENA, 12); L.lin([(195, 440), (195, 270)], 12, (92, 66, 44)); L.pol([(202, 276), (330, 312), (202, 356)], ROJO, 10)
    L.pol([(560, 860), (640, 860), (640, 745), (560, 745)], (70, 46, 32), 9)
def cocina(L, r):
    for x in (430, 760): chimenea(L, x, 560, 170, g=12); L.elip(x + 26, 350, 30, 20, (222, 218, 208)); L.elip(x + 52, 308, 40, 26, (230, 227, 219))
    casa(L, 260, 870, 640, 230, TEJA, (214, 196, 160), 14)
    for x in (650, 760): ventana(L, x, 790, 34, 80)
    for x, y in ((960, 880), (1020, 896)): L.elip(x, y - 60, 34, 14, (170, 122, 76), 8); L.pol([(x - 34, y - 58), (x + 34, y - 58), (x + 30, y), (x - 30, y)], (146, 100, 62), 9)
def pozo(L, r):
    m = (188, 180, 164); L.lin([(420, 800), (420, 430)], 30, (104, 74, 48)); L.lin([(780, 800), (780, 430)], 30, (104, 74, 48)); L.elip(600, 860, 270, 105, mez(m, TINTA, .25), 15); L.d.rectangle((330, 760, 870, 860), fill=mez(m, TINTA, .12)); L.lin([(330, 760), (330, 860)], 15); L.lin([(870, 760), (870, 860)], 15)
    L.elip(600, 760, 270, 100, m, 15); L.elip(600, 760, 205, 70, (58, 76, 88), 11); L.lin([(600, 470), (600, 730)], 8, (150, 120, 80)); L.pol([(340, 470), (860, 470), (760, 270), (440, 270)], TEJA, 15)
def practica(sem):  # patio de practica: arena, blancos y munecos
    L = Lienzo(1200, 760, sem); L.elip(600, 400, 540, 310, mez((206, 180, 128), TINTA, .5)); L.elip(600, 400, 526, 298, (206, 180, 128)); L.elip(600, 400, 380, 200, (214, 190, 140)); L.textura(.12, 60)
    for x, y in ((330, 360), (460, 270), (330, 540)): L.lin([(x, y), (x, y - 120)], 16, (112, 80, 50)); L.lin([(x - 46, y - 84), (x + 46, y - 84)], 14, (112, 80, 50)); L.elip(x, y - 66, 28, 36, (212, 176, 98), 7); L.elip(x, y - 128, 21, 21, (212, 176, 98), 7)
    for x, y in ((760, 260), (900, 340), (890, 520)):
        L.lin([(x - 34, y), (x, y - 100), (x + 34, y)], 13, (112, 80, 50))
        for q, k in ((58, (232, 222, 198)), (40, ROJO), (22, (232, 222, 198)), (9, ROJO)): L.elip(x, y - 80, q, q, k, 6 if q == 58 else 0)
    return L.fin(560)
def carro(L, r):
    m = (150, 106, 66); L.pol([(280, 700), (840, 700), (800, 560), (240, 560)], m, 13); L.lin([(840, 690), (1040, 760)], 18, (112, 80, 50))
    for k in (1, 2): L.lin([(250 + k * 6, 560 + 47 * k), (806 + k * 10, 560 + 47 * k)], 6, mez(m, TINTA, .5))
    for x, y in ((330, 545), (470, 525), (620, 540), (720, 550)): L.elip(x, y, 82, 54, (212, 180, 110), 10)
    for x in (380, 710): L.elip(x, 760, 92, 92, (112, 80, 50), 15); L.elip(x, 760, 62, 62, mez(m, (255, 240, 210), .3)); [L.lin([(x + 66 * np.cos(a), 760 + 66 * np.sin(a)), (x - 66 * np.cos(a), 760 - 66 * np.sin(a))], 9) for a in (0, 1.05, 2.1)]; L.elip(x, 760, 16, 16, m, 6)
def barriles(L, r):
    for x, y in ((470, 720), (700, 720), (585, 860)): L.pol([(x - 88, y - 150), (x + 88, y - 150), (x + 108, y - 75), (x + 88, y), (x - 88, y), (x - 108, y - 75)], (158, 110, 68), 14); L.elip(x, y - 152, 88, 32, (186, 138, 88), 13); [L.lin([(x - 100, y - q), (x + 100, y - q)], 12, (84, 80, 82)) for q in (38, 112)]
def estandarte(L, r): L.lin([(520, 900), (520, 250)], 26, (104, 74, 48)); L.elip(520, 236, 26, 26, (222, 184, 84), 9); L.pol([(536, 290), (800, 290), (800, 600), (668, 530), (536, 600)], ROJO, 15); L.pol([(536, 290), (800, 290), (800, 340), (536, 340)], (222, 184, 84), 11)
def cipres(sem):
    L = Lienzo(500, 900, sem); r = L.r; L.lin([(250, 860), (250, 740)], 34, (96, 68, 44)); n = 26; u = np.linspace(0, 1, n); an = 118 * np.sin(np.pi * u ** .72) ** .8 * (1 + r.normal(0, .05, n)); y = 60 + 730 * u
    iz, de = [(250 - a, b) for a, b in zip(an, y)], [(250 + a, b) for a, b in zip(an, y)]; L.pol([*iz, *de[::-1]], (70, 92, 48)); L.pol([*iz, *[(250 - a * .1, b) for a, b in zip(an, y)][::-1]], (106, 130, 68)); L.textura(.2, 30); L.lin([*iz, *de[::-1], iz[0]], 16); return L.fin(70)

GRISES = ((186, 184, 178), (96, 94, 98)); HIELO = ((206, 218, 234), (112, 134, 168)); ARIDO = ((212, 150, 92), (132, 80, 50)); VERDE = ((156, 160, 74), (96, 96, 44)); DUNA = ((222, 178, 108), (170, 118, 66))
KIT = {  # nombre: (categoria, variantes, como se dibuja)
 'monte': ('relieve', 5, lambda s: monte(s, *GRISES)), 'monte_nevado': ('relieve', 5, lambda s: monte(s+50, *HIELO, (244, 248, 252), tinta=(40, 56, 84))), 'monte_arido': ('relieve', 3, lambda s: monte(s+90, *ARIDO, alto=.86)),
 'volcan': ('relieve', 1, lambda s: monte(s+130, (112, 100, 98), (52, 46, 50), (214, 92, 40))), 'colina': ('relieve', 3, lambda s: loma(s, *VERDE)), 'duna': ('relieve', 3, lambda s: loma(s+20, *DUNA, .8)),
 'pino': ('arboles', 4, lambda s: pino(s, (62, 88, 48), (108, 138, 70))), 'pino_nevado': ('arboles', 4, lambda s: pino(s+20, (96, 122, 130), (150, 174, 184), (246, 249, 252))), 'roble': ('arboles', 4, lambda s: roble(s, (76, 92, 42), (124, 138, 66))), 'arbol_seco': ('arboles', 4, seco),
 'bosque_pinos': ('arboles', 2, lambda s: grupo(s+1, lambda k: pino(k, (54, 82, 44), (100, 132, 66)), 46)), 'bosque_nevado': ('arboles', 2, lambda s: grupo(s+1, lambda k: pino(k, (96, 122, 130), (150, 174, 184), (246, 249, 252)), 12, 480, 260)), 'bosque_seco': ('arboles', 2, lambda s: grupo(s+1, seco, 26, 900, 260)), 'bosque_robles': ('arboles', 2, lambda s: grupo(s+1, lambda k: roble(k, (76, 92, 42), (124, 138, 66)), 34)),
 'aldea': ('lugares', 3, pobl(aldea, 200)), 'pueblo': ('lugares', 2, pobl(pueblo, 260)), 'castillo': ('lugares', 1, pobl(castillo, 420)), 'fortaleza': ('lugares', 1, pobl(fortaleza, 420)), 'ciudad_hielo': ('lugares', 1, pobl(hielo, 360)), 'ciudad_pantano': ('lugares', 1, pobl(palafitos, 380)), 'ciudad_desierto': ('lugares', 1, pobl(oasis, 380)),
 'torre': ('lugares', 1, pobl(torre_sola, 110)), 'templo': ('lugares', 1, pobl(templo, 240)), 'ruinas': ('lugares', 1, pobl(ruinas, 240)), 'campamento': ('lugares', 1, pobl(campamento, 230)), 'faro': ('lugares', 1, pobl(faro, 190)), 'cartel': ('lugares', 1, pobl(cartel, 110)),
 'campos': ('campo', 5, campos), 'huerta': ('campo', 2, huerta), 'molino': ('campo', 2, pobl(molino, 170)), 'granja': ('campo', 1, pobl(granja, 220)), 'puente': ('campo', 1, pobl(puente, 220)),
 'puerta': ('lugares', 1, pobl(puerta, 460)), 'mercado': ('lugares', 1, pobl(mercado, 260)), 'fuente': ('lugares', 1, pobl(fuente, 130)), 'taberna': ('lugares', 1, pobl(taberna, 190)), 'herreria': ('lugares', 1, pobl(herreria, 180)), 'cuartel': ('lugares', 1, pobl(cuartel, 200)),
 'casa': ('ciudad', 6, pobl(casa_sola, 110)), 'manzana': ('ciudad', 5, pobl(manzana, 320)), 'caseron': ('ciudad', 3, pobl(caseron, 210)), 'torreon': ('ciudad', 1, pobl(torreon, 220)), 'plaza': ('ciudad', 1, plaza), 'jardin': ('ciudad', 2, jardin),
 'palma': ('arboles', 4, palma), 'cactus': ('arboles', 4, cactus), 'sauce': ('arboles', 4, sauce), 'junco': ('arboles', 3, junco), 'pasto': ('arboles', 3, mata), 'flores': ('arboles', 4, lambda s: mata(s+5, ((226, 196, 84), (206, 92, 96), (232, 228, 240), (150, 116, 188)))),
 'roca': ('relieve', 3, lambda s: roca(s, *GRISES)), 'roca_nevada': ('relieve', 3, lambda s: roca(s+9, (178, 190, 206), (112, 130, 158), (244, 248, 252))), 'roca_arida': ('relieve', 3, lambda s: roca(s+20, *ARIDO)), 'charco': ('relieve', 3, charco),
 'aldea_nieve': ('lugares', 3, pobl(aldea_nieve, 200)), 'aldea_desierto': ('lugares', 3, pobl(aldea_desierto, 200)), 'aldea_pantano': ('lugares', 3, pobl(aldea_pantano, 200)), 'pueblo_nieve': ('lugares', 2, pobl(pueblo_nieve, 260)), 'pueblo_desierto': ('lugares', 2, pobl(pueblo_desierto, 260)), 'pueblo_pantano': ('lugares', 2, pobl(pueblo_pantano, 260)),
 'oasis': ('lugares', 1, pobl(oasis_agua, 240)), 'cabana': ('lugares', 1, pobl(cabana, 150)),
 'alcazar': ('lugares', 1, pobl(alcazar, 1000)), 'puerta_castillo': ('lugares', 1, pobl(puerta_castillo, 460)), 'capilla': ('lugares', 1, pobl(capilla, 420)), 'caballeriza': ('lugares', 1, pobl(caballeriza, 520)), 'barraca': ('lugares', 1, pobl(barraca, 480)), 'cocina': ('lugares', 1, pobl(cocina, 400)), 'pozo': ('lugares', 1, pobl(pozo, 200)),
 'torre_castillo': ('ciudad', 1, pobl(torre_castillo, 240)), 'practica': ('ciudad', 1, practica), 'carro': ('ciudad', 1, pobl(carro, 200)), 'barriles': ('ciudad', 1, pobl(barriles, 130)), 'estandarte': ('ciudad', 1, pobl(estandarte, 100)), 'cipres': ('arboles', 3, cipres) }
if __name__ == '__main__':
    os.makedirs('kit/piezas', exist_ok=True); ind = {}; hojas = []
    for n, (cat, v, f) in KIT.items():
        ind[n] = {'categoria': cat, 'archivos': []}
        for k in range(v): a = f'{n}-{k+1}.webp'; ruta = f'kit/piezas/{a}'; usa = sys.argv[1:] and n not in sys.argv[1:] and os.path.exists(ruta); im = Image.open(ruta).convert('RGBA') if usa else f(k + 1); usa or im.save(ruta, quality=90, method=6); ind[n]['archivos'].append(a); hojas.append((n, im))
    json.dump(ind, open('kit/piezas.json', 'w'), indent=1)
    H = Image.new('RGB', (1800, 4000), (150, 160, 92)); d = ImageDraw.Draw(H); x = y = 14; alto = 0
    for n, im in hojas:
        e = min(1, 175 / im.width, 170 / im.height); im = im.resize((int(im.width*e), int(im.height*e)), Image.LANCZOS)
        if x + 180 > 1800: x = 14; y += alto + 26; alto = 0
        H.paste(im, (x, y), im); d.text((x, y + im.height + 2), n, fill=(20, 20, 10)); x += max(im.width, 80) + 14; alto = max(alto, im.height)
    H.crop((0, 0, 1800, min(4000, y + alto + 30))).save('kit/muestra.jpg', quality=72); print(len(ind), 'piezas', len(hojas), 'dibujos')
