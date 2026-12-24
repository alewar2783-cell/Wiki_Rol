"""Pinta el suelo de uno o varios mapas. Uso: python kit/hacer.py mapas/<mapa> [mapas/<otro> ...] [--rapido]
--rapido pinta en chico, para probar; al final siempre hacerlo sin eso."""
import subprocess, sys
from concurrent.futures import ThreadPoolExecutor
E = '1' if '--rapido' in sys.argv else '2'; M = [a for a in sys.argv[1:] if a[0] != '-']
def uno(m):
    q = subprocess.run([sys.executable, 'kit/terreno.py', m, E], capture_output=True, text=True, encoding='utf-8', errors='replace')
    return f'MAL {m}\n{q.stderr[-900:]}' if q.returncode else f'ok  {m}'
with ThreadPoolExecutor(5 if E == '1' else 2) as h: print(*h.map(uno, M), sep='\n')
