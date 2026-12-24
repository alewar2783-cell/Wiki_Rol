# Mapas que se acercan: la herramienta

Una página para dibujar mapas de rol encajados uno dentro de otro, como Google Maps: al acercarse al mundo aparece la región, después la ciudad y después un edificio. Corre en la PC de quien la usa, no en la web. Es la base del [plan de mapas de la wiki](../../docs/PLAN-MAPAS.md).

**Este repositorio es público: acá no va ningún mapa de una campaña.** El mundo que viene en `mapas/` es inventado. Para hacer mapas propios, copiá esta carpeta entera fuera del repositorio y trabajá ahí. El `.gitignore` de esta carpeta frena cualquier mapa que no sea el de ejemplo.

## Abrirla

Hace falta Python 3.10 o más nuevo. Una sola vez:

```
pip install -r requirements.txt
```

Después, doble clic en `Abrir mapas.cmd` (Windows) o `python kit/servidor.py`. Solo escucha en esa PC y se apaga sola a las 3 horas sin uso.

- Lugares, nombres, enlaces, «Descubierto», árboles, casas, caminos, calles, murallas, fronteras y terreno se cambian ahí. Cada cambio va al mapa que corresponde según dónde se hizo.
- **Se guarda solo** en `mapas/<mapa>/receta.json`, con copias de lo anterior en `mapas/<mapa>/anteriores/`.
- «Llevar a la wiki» guarda `atlas.zip`. En la wiki, quien es GM lo sube en Mapas, «Importar atlas». Todo entra oculto. Importarlo de nuevo actualiza los dibujos y conserva lo descubierto.
- «Ver como jugador» muestra solo lo descubierto. «Guardar imagen» saca una lámina, con o sin lo oculto.

## Qué hay

| Parte                            | Qué hace                                                                                                                            |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `kit/piezas/`, `kit/piezas.json` | 161 dibujos de 75 piezas (árboles, montañas, casas, castillos), hechos por código, sin nada de terceros. Muestra: `kit/muestra.jpg` |
| `kit/piezas.py`                  | Los dibuja. Pieza nueva: una función, agregarla a `KIT` y correr `python kit/piezas.py <nombre>`                                    |
| `kit/atlas/motor.js`             | Dibuja el mapa por niveles, sin depender del editor. La wiki usa este mismo archivo                                                 |
| `kit/atlas/editor.js`            | Las herramientas de edición                                                                                                         |
| `kit/servidor.py`                | Sirve la página, guarda y manda a pintar el suelo                                                                                   |
| `kit/terreno.py`, `kit/suelo.py` | Pintan el suelo: mar, costa, terrenos, lagos y ríos                                                                                 |
| `kit/reino.py`, `kit/ampliar.py` | Arman una región sola a partir del mundo y de una ficha corta                                                                       |
| `kit/ejemplo.py`                 | Arma el mundo de ejemplo desde cero                                                                                                 |

## Los datos

Cada mapa es una carpeta con `receta.json`: `costa`, `terrenos`, `agua`, `rios`, `relieve` (los dibujos sueltos), `lugares`, `caminos`, `zonas`, `calles`, `muros` e `islas`. Las coordenadas van de 0 a 2000 y de 0 a 1500.

Un lugar que se ve en varios mapas tiene el mismo `id` en todos: nombre, enlace, «descubierto» y posición cambian juntos.

`mapas/atlas.json` dice cómo encajan:

```json
{
  "raiz": "mundo",
  "climas": { "Reino de las Dunas": "desierto" },
  "mapas": {
    "mundo": {},
    "bosque": {
      "en": "mundo",
      "centro": [675, 617.8],
      "escala": 2.1943,
      "zona": "Reino del Bosque"
    },
    "ciudad": { "en": "bosque", "centro": [923.2, 737.8], "escala": 3.8, "lugar": "c1" }
  }
}
```

- `en`: dentro de qué mapa va. `centro`: qué punto de ese mapa queda en el medio. `escala`: cuántas veces más grande está dibujado.
- Lo recorta una `zona` (una región, por su frontera) o un `lugar` (una ciudad, en óvalo).
- Un mapa que cuelga de un `lugar` no lo ven los jugadores hasta que ese lugar esté descubierto.
- `climas` cambia el dibujo de los pueblos y lo que se siembra: `desierto`, `nieve`, `pantano`, `cultivos` o `llanura`.

## Un mapa nuevo

**Región:** se escribe `mapas/<region>/ficha.json`, se agrega a `atlas.json` y se corre:

```
python kit/reino.py mapas/<region> --pisar
python kit/hacer.py mapas/<region>
```

`--pisar` guarda la receta anterior y conserva nombres, enlaces, «descubierto», colores, lugares agregados, calles y murallas. No conserva posiciones movidas ni árboles cambiados a mano. Con `--limpio` no conserva nada.

| Campo de la ficha              | Qué hace                                                                                            |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| `reino`                        | Nombre de la zona en el mapa del mundo. De ahí salen costa, terreno, lugares, caminos y fronteras   |
| `semilla`                      | Otro número, otra distribución de árboles                                                           |
| `escala`, `centro`             | Los mismos que en `atlas.json`. Sin esto, encuadra la zona sola                                     |
| `casas`, `capital`, `montes`   | Tamaño de pueblos, capitales y montañas                                                             |
| `especiales`                   | Lugares propios: `nombre`, `pieza`, `x`, `y`, `ancho`                                               |
| `mover`                        | Correr un lugar del mundo en este mapa: `{"v13": [20, 60]}`                                         |
| `lagos`, `arroyos`, `terrenos` | Agua y manchas extra                                                                                |
| `siembra`                      | Por zona (o `todo`) y terreno: pieza → [cuántas cada 100.000 px², ancho mínimo, máximo, alto/ancho] |
| `rotulos`                      | Dónde va escrito el nombre de una zona                                                              |

Terrenos: `pradera`, `estepa`, `nieve`, `arena`, `pantano`, `llano`, `vega`, `bosque`, `arcilla`, `volcan`, `empedrado`.

**Ciudad o edificio:** se arma con un script corto, como la última parte de `kit/ejemplo.py`, y se termina a mano en el atlas.

**Cambiar la costa:** se edita `receta.json` y se repinta con `python kit/hacer.py mapas/<mapa>` (medio minuto; `--rapido` lo hace en chico).

## Reglas

- Nada secreto en el suelo ni en los dibujos sueltos: los jugadores los ven siempre. Lo que se oculta son lugares, zonas, caminos e islas.
- La página, las recetas y las imágenes sin `-jugador` muestran todos los secretos: son solo para el GM.
- Antes de editar una receta a mano, cerrar la página. Si no, avisa que el archivo cambió y pregunta cuál queda.

## Probar

Desde esta carpeta, con las dependencias de la wiki instaladas:

```
node kit/probar.mjs
```

Trabaja sobre una copia en `.prueba/`: no toca `mapas/`. Recorre los niveles, la vista de jugador, las herramientas, el guardado y el pintado.
