"""Atlas: sirve la pagina unica de mapas y guarda los cambios en disco. Solo escucha en esta PC.
Uso: doble clic en "Abrir mapas.cmd". Se apaga solo despues de 3 horas sin uso. Para pruebas: servidor.py --puerto N --mapas <copia de la carpeta mapas> --sin-abrir"""
import socket, argparse, hashlib, io, json, mimetypes, os, re, shutil, subprocess, sys, threading, time, urllib.request, webbrowser, zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from PIL import Image
A = argparse.ArgumentParser(); A.add_argument('--puerto', type=int, default=8791); A.add_argument('--mapas', default='mapas'); A.add_argument('--sin-abrir', action='store_true'); A = A.parse_args()
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(RAIZ); MAPAS = os.path.abspath(A.mapas); URL = f'http://127.0.0.1:{A.puerto}/'
HOSTS = {f'127.0.0.1:{A.puerto}', f'localhost:{A.puerto}'}; LISTAS = ('lugares', 'zonas', 'relieve', 'caminos'); llave = threading.Lock(); uso = [time.time()]; pinturas = {}
mimetypes.add_type('image/webp', '.webp'); mimetypes.add_type('text/javascript', '.js')
leer = lambda f: open(f, 'rb').read(); ver = lambda b: hashlib.sha1(b).hexdigest()[:12]
def carpeta(m):
    d = os.path.join(MAPAS, m)
    if not re.fullmatch(r'[a-z0-9-]+', m or '') or not os.path.isfile(f'{d}/receta.json'): raise ValueError('No existe ese mapa')
    return d
def todo():
    k = json.load(open('kit/piezas.json', encoding='utf-8')); mapas = {}
    for n in k: k[n]['archivos'] = [{'f': f, 'w': s[0], 'h': s[1]} for f in k[n]['archivos'] for s in [Image.open(f'kit/piezas/{f}').size]]
    for m in sorted(os.listdir(MAPAS)):
        d = f'{MAPAS}/{m}'
        if not os.path.isfile(f'{d}/receta.json'): continue
        b = leer(f'{d}/receta.json'); i = f'{d}/islas.json'
        mapas[m] = {'receta': json.loads(b), 'version': ver(b), 'islas': json.load(open(i)) if os.path.exists(i) else {}, 'suelo': int(os.path.getmtime(f'{d}/suelo.webp'))}
    return {'atlas': json.load(open(f'{MAPAS}/atlas.json', encoding='utf-8')), 'piezas': k, 'mapas': mapas}
def guardar(q):
    d = carpeta(q.get('mapa')); r = q.get('receta'); f = f'{d}/receta.json'
    if not isinstance(r, dict) or any(not isinstance(r.get(k), list) for k in LISTAS): raise ValueError('Eso no es una receta de mapa')
    with llave:
        antes = leer(f)
        if q.get('version') != ver(antes) and not q.get('forzar'): return 409, {'error': 'El archivo cambió por otro lado'}
        a = f'{d}/anteriores'; os.makedirs(a, exist_ok=True); viejas = sorted(x for x in os.listdir(a) if re.fullmatch(r'atlas-\d{8}-\d{6}\.json', x))
        if q.get('forzar') or not viejas or time.time() - os.path.getmtime(f'{a}/{viejas[-1]}') > 600:  # una copia cada 10 minutos de trabajo
            open(f'{a}/atlas-{time.strftime("%Y%m%d-%H%M%S")}.json', 'wb').write(antes)
        b = json.dumps(r, ensure_ascii=False).encode(); open(f + '.tmp', 'wb').write(b); os.replace(f + '.tmp', f); return 200, {'version': ver(b)}
def para_la_wiki():  # el archivo que lee «Importar atlas» en la wiki (src/lib/atlas/import.ts)
    t = todo(); z = io.BytesIO()
    with llave, zipfile.ZipFile(z, 'w') as f:  # las imagenes ya vienen comprimidas
        f.writestr('atlas.json', json.dumps({'version': 1, 'atlas': {'mapas': t['atlas']['mapas']}, 'mapas': {m: {'receta': q['receta'], 'islas': q['islas']} for m, q in t['mapas'].items()}}, ensure_ascii=False), zipfile.ZIP_DEFLATED)
        for m, q in t['mapas'].items():
            f.write(f'{MAPAS}/{m}/suelo.webp', f'suelos/{m}.webp')
            for i in q['islas']:
                if os.path.exists(f'{MAPAS}/{m}/isla-{i}.webp'): f.write(f'{MAPAS}/{m}/isla-{i}.webp', f'islas/{m}-{i}.webp')
    return z.getvalue()
def pintar(m):
    d = carpeta(m)
    def corre():
        q = subprocess.run([sys.executable.replace('pythonw', 'python'), 'kit/terreno.py', d, '2'], capture_output=True, text=True, encoding='utf-8', errors='replace', creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        pinturas[m] = {'listo': True, 'suelo': int(os.path.getmtime(f'{d}/suelo.webp'))} if not q.returncode else {'error': q.stderr[-400:]}
    with llave:
        if any('va' in p for p in pinturas.values()): return 409, {'error': 'Ya se está pintando un mapa'}
        pinturas[m] = {'va': True}
    threading.Thread(target=corre, daemon=True).start(); return 200, pinturas[m]
class Servidor(ThreadingHTTPServer): allow_reuse_address = False; request_queue_size = 128
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def da(self, c, b, t='application/json; charset=utf-8', cache='no-store'):
        if not isinstance(b, bytes): b = json.dumps(b, ensure_ascii=False).encode()
        self.send_response(c); [self.send_header(*h) for h in (('Content-Type', t), ('Content-Length', str(len(b))), ('Cache-Control', cache), ('X-Content-Type-Options', 'nosniff'))]; self.end_headers(); self.wfile.write(b)
    def mia(self):  # ninguna otra pagina web puede usar esto
        uso[0] = time.time()
        if self.headers.get('Host') in HOSTS: return True
        self.da(403, {'error': 'No'}); return False
    def do_GET(self):
        if not self.mia(): return
        p = self.path.split('?')[0]
        try:
            if p == '/api/hola': return self.da(200, {'atlas': 1})
            if p == '/api/todo': return self.da(200, todo())
            if p == '/api/wiki': return self.da(200, para_la_wiki(), 'application/zip')
            if p.startswith('/api/pintura/'): return self.da(200, pinturas.get(p[13:], {}))
            if p == '/': p = '/kit/atlas/index.html'
            if q := re.fullmatch(r'/kit/atlas/([\w-]+\.(?:html|js|css))', p): f = f'kit/atlas/{q[1]}'
            elif q := re.fullmatch(r'/kit/piezas/([\w-]+\.webp)', p): f = f'kit/piezas/{q[1]}'
            elif q := re.fullmatch(r'/mapas/([a-z0-9-]+)/((?:suelo|isla-\w+)\.webp)', p): f = f'{carpeta(q[1])}/{q[2]}'
            else: return self.da(404, {'error': 'No existe'})
            self.da(200, leer(f), mimetypes.guess_type(f)[0] or 'application/octet-stream', 'no-cache' if 'atlas' in p else 'max-age=3600')
        except (ValueError, FileNotFoundError) as e: self.da(404, {'error': str(e)})
    def do_POST(self):
        if not self.mia(): return
        if self.headers.get('X-Atlas') != '1': return self.da(403, {'error': 'No'})
        try:
            n = int(self.headers.get('Content-Length', 0))
            if n > 20_000_000: raise ValueError('Demasiado grande')
            q = json.loads(self.rfile.read(n)); c = {'/api/guardar': guardar, '/api/pintar': lambda q: pintar(q.get('mapa'))}.get(self.path); self.da(*(c(q) if c else (404, {'error': 'No existe'})))
        except (ValueError, KeyError) as e: self.da(400, {'error': str(e)})
def dormir():
    while time.time() - uso[0] < 3 * 3600: time.sleep(60)
    os._exit(0)
S = None
def libre(n):  # en Windows, dos programas pueden compartir un puerto y taparse; asi se ve si esta libre del todo
    with socket.socket() as s:
        if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'): s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        try: s.bind(('0.0.0.0', n)); return True
        except OSError: return False
for n in range(A.puerto, A.puerto + 10):  # si otro programa usa ese puerto, prueba el siguiente
    URL = f'http://127.0.0.1:{n}/'; HOSTS = {f'127.0.0.1:{n}', f'localhost:{n}'}
    if libre(n):
        try: S = Servidor(('127.0.0.1', n), H); break
        except OSError: pass
    try: abierto = json.load(urllib.request.urlopen(URL + 'api/hola', timeout=3)) == {'atlas': 1}
    except Exception: abierto = False
    if abierto:
        if not A.sin_abrir: webbrowser.open(URL)
        sys.exit()
if not S: sys.exit('No hay un puerto libre')
threading.Thread(target=dormir, daemon=True).start()
if not A.sin_abrir: threading.Timer(.4, lambda: webbrowser.open(URL)).start()
S.serve_forever()
