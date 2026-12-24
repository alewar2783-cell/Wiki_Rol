"""Saca las esquinas oscuras de fondo.webp y guarda suelo.webp: en el atlas los mapas se pegan uno al lado del otro y ese borde se notaria.
Uso: python kit/suelo.py mapas/<mapa> ... (terreno.py ya lo hace solo)"""
import sys
import numpy as np
from PIL import Image
def suelo(d):
    im = np.asarray(Image.open(f'{d}/fondo.webp').convert('RGB')).astype('float32'); H, W = im.shape[:2]
    y, x = np.mgrid[0:H, 0:W].astype('float32'); v = np.hypot((x / W - .5) * 1.1, y / H - .5); u = ((v - .38) / .4).clip(0, 1); im /= (1 - .34 * u * u * (3 - 2 * u))[..., None]
    Image.fromarray(im.clip(0, 255).astype('uint8')).save(f'{d}/suelo.webp', quality=88, method=4)
if __name__ == '__main__':
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(3) as h: list(h.map(suelo, sys.argv[1:]))
