# Traspaso: por dónde seguir (2026-12-22, tarde)

Para Tamara y su Claude. Antes: [COLABORAR.md](COLABORAR.md) (instalar y publicar) y [AGENTS.md](../AGENTS.md) (reglas).

## Cómo está todo
- La web tiene todo hasta el PR 135, y la base real, las migraciones hasta `20261228120000`. Quedan abiertos los PR 136 a 138, de Tamara.
- Ya se publicó, a partir de `tamara/v4-todo`: el rediseño v3 ([128](https://github.com/alewar2783-cell/Wiki_Rol/pull/128)), la ficha ([129](https://github.com/alewar2783-cell/Wiki_Rol/pull/129)), las categorías y usos de los objetos ([130](https://github.com/alewar2783-cell/Wiki_Rol/pull/130)) y «Agregar dato» con los datos faltantes en 0 ([131](https://github.com/alewar2783-cell/Wiki_Rol/pull/131)).
- Los jugadores entran el 2027-01-01.

## Tamara: en marcha

Actualizado el 2026-12-22 a la noche.

| Qué | Estado | Migración |
|---|---|---|
| Páginas ([136](https://github.com/alewar2783-cell/Wiki_Rol/pull/136)) | Listo para mergear | No |
| Lienzo ([137](https://github.com/alewar2783-cell/Wiki_Rol/pull/137)) | Listo para mergear, después del 136 | No |
| Ajustes ([138](https://github.com/alewar2783-cell/Wiki_Rol/pull/138)) | **Esperar:** falta subir un arreglo (al guardar una plantilla a veces no se veía el aviso «Guardado») | No |
| Plantillas 1: pantalla nueva y cartel al guardar | En curso | No |
| Plantillas 2: copiar módulos entre plantillas de ficha | En curso | No |
| Plantillas 3: exportar, importar y traer de otro mundo | En curso | No |
| Plantillas 4: plantillas de página y su cartel | En curso | **Sí, dos:** `20261230120000` y `20261230130000` |
| Mapas: error al borrar una partida | Solo diagnóstico; no se toca nada sin el permiso del dueño | A definir |

- **Cuándo mergear:** cuando el PR lo diga y sus controles estén en verde. Las ramas de plantillas pueden tener trabajo a medias. Vercel publica solo con cada merge.
- **Plantillas:** Tamara aprobó el [plan](PLAN-PLANTILLAS.md) y pidió que entre todo antes del 2027-01-01. Al guardar una plantilla se va a preguntar si el cambio va solo a las tarjetas nuevas o también a las que ya existen.
- **Las migraciones de plantillas** adelantan la decisión 9 del plan, que las dejaba para después del 1/1. Si el dueño prefiere esperar, que lo diga: las demás partes salen igual.

### Lo que puede ir haciendo Alejo
1. Limitar quién puede crear mundos (ROADMAP, pendiente 5), antes de que entren los jugadores. Si lleva migración, que sea **anterior** a `20261230120000`, y se publica antes que las de plantillas: nunca dos a la vez.
2. Preparar la entrada del 2027-01-01: el ingreso con Google, una primera ficha real y la app instalada en un Android.
3. Responder las decisiones 5, 6 y 7 del plan de plantillas, si no está de acuerdo con lo recomendado.

Mejor no tocar por ahora Ajustes, plantillas, Páginas, la lista lateral ni el lienzo.

## Alejo y su Claude: publicado hoy

Los tres puntos que estaban en marcha ya están en `main`: Ruleta ([133](https://github.com/alewar2783-cell/Wiki_Rol/pull/133)), el aviso de cambios de la ficha ([134](https://github.com/alewar2783-cell/Wiki_Rol/pull/134)) y «Poner en la partida» del Bestiario ([135](https://github.com/alewar2783-cell/Wiki_Rol/pull/135)). 

**Migraciones:** de Tamara, solo las dos de plantillas de página. La fecha tiene que ser posterior a `20261228120000`.

`src/i18n/es.ts` y `e2e/helpers.ts` los tocan los dos: unir `main` antes de abrir cada PR.

## Sin decidir
- Notas en capas dentro de objetos y habilidades (hoy solo en páginas de la wiki).
- Mostrar a los compañeros la portada que sube un jugador: hoy la ven él y el GM. Pide una migración.
- Mazmorra a combate, simulador más rápido y mapas: [propuesta](superpowers/plans/2026-12-21-propuesta-combate.md). `maps` y `map_fog` no se tocan sin permiso expreso del dueño.

## Mockups
Bestiario (aprobado) y Combate en vivo están en la rama `claude/mockups-bestiario-combate`, que **no se mergea**:

```bash
git fetch
git worktree add ../wiki-mockups origin/claude/mockups-bestiario-combate
```

Abrir `mockup-bestiario/index.html` o `mockup-combate/index.html` con doble clic. Cada carpeta tiene su `NOTAS.md`. Los datos son inventados.

El mockup general (`mockup-para-companera.zip`) tiene datos reales: lo pasa el dueño y nunca se sube al repositorio.

## Qué puede hacer cada uno

| Tamara, sola | Necesita al dueño |
|---|---|
| Programar, probar, abrir PR y dejarlos en verde | Mergear a `main` |
| Migraciones en su base local | Respaldo y migraciones en la base real |
| Mockups y documentos | Todo lo que toque datos de la web, `maps` o `map_fog` |

## Solo en la PC del dueño
- Los respaldos de la base y los textos de sus mundos. El repositorio es **público**: nada de eso se sube.
- El mundo de prueba «Ensayo». En otra PC se usa el mundo demo de `seed.sql`.

## Para mirar
- Con el rediseño no se corrieron los e2e de tableros, calendario, barra de crear y app instalable. CI solo corre el canario.
- Los calendarios no se pueden ocultar: los ve cualquier miembro del mundo. Las líneas de tiempo sí.
