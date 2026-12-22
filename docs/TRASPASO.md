# Traspaso: por dónde seguir (2026-12-22, tarde)

Para Tamara y su Claude. Antes: [COLABORAR.md](COLABORAR.md) (instalar y publicar) y [AGENTS.md](../AGENTS.md) (reglas). Lo último de Tamara, para retomar: [HANDOFF.md](HANDOFF.md).

## Cómo está todo
- `main` tiene todo hasta el PR 141 (migración `20261229130000`). No quedan PR de código abiertos; las plantillas están en marcha.
- Ya se publicó, a partir de `tamara/v4-todo`: el rediseño v3 ([128](https://github.com/alewar2783-cell/Wiki_Rol/pull/128)), la ficha ([129](https://github.com/alewar2783-cell/Wiki_Rol/pull/129)), las categorías y usos de los objetos ([130](https://github.com/alewar2783-cell/Wiki_Rol/pull/130)) y «Agregar dato» con los datos faltantes en 0 ([131](https://github.com/alewar2783-cell/Wiki_Rol/pull/131)).
- Los jugadores entran el 2027-01-01.

## Tamara: en marcha

Actualizado el 2026-12-22 a la noche.

| Qué | Estado | Migración |
|---|---|---|
| Páginas ([136](https://github.com/alewar2783-cell/Wiki_Rol/pull/136)), Lienzo ([137](https://github.com/alewar2783-cell/Wiki_Rol/pull/137)) y Ajustes ([138](https://github.com/alewar2783-cell/Wiki_Rol/pull/138)) | Publicado | No |
| Al guardar una plantilla de ficha a veces no se ve el aviso «Guardado» | Corregido; sale con Plantillas 1. No pierde datos | No |
| **Plantillas de ficha:** pantalla nueva, dónde aplicar los cambios, copiar módulos, exportar e importar | Terminado, rama `claude/plantillas-fichas`, con PR. **Se mergea primero** | No |
| **Plantillas de página:** editarlas, tipo y dónde aplicar los cambios | Terminado, rama `claude/plantillas-paginas`, con PR. Se mergea segundo; **espera el OK del dueño a sus migraciones** | **Sí, dos:** `20261230120000` y `20261230130000` |
| Mapas: error al borrar una partida | [Diagnóstico y propuesta](superpowers/plans/2026-12-22-mapas-borrar-partida.md) listos, sin ejecutar. **Autorizado por el dueño (22/12): opción A**, lo hace Tamara | Sí, una: `20261231120000` |

- **Cuándo mergear:** cuando el PR lo diga y sus controles estén en verde. Las ramas de plantillas pueden tener trabajo a medias. Vercel publica solo con cada merge.
- **Plantillas:** Tamara aprobó el [plan](PLAN-PLANTILLAS.md) y pidió que entre todo antes del 2027-01-01. Al guardar una plantilla se va a preguntar si el cambio va solo a las tarjetas nuevas o también a las que ya existen.
- **Las migraciones de plantillas** adelantan la decisión 9 del plan, que las dejaba para después del 1/1. Si el dueño prefiere esperar, que lo diga: las demás partes salen igual.

### Lo que puede ir haciendo Alejo
1. **Hecho:** limitar quién puede crear mundos ([PR 141](https://github.com/alewar2783-cell/Wiki_Rol/pull/141), [guía](guias/crear-mundos.md)). Solo crea quien el administrador habilite en su panel.
2. **En curso:** preparar la entrada del 2027-01-01. El recorrido de un jugador nuevo, en tamaño celular, pasó en local. Las primeras fichas reales ya están cargadas y asignadas. Falta probar el ingreso con Google de un jugador y la app instalada en un Android.
3. **Sin contestar:** las decisiones 5, 6 y 7 del plan de plantillas, y si sus dos migraciones entran antes del 2027-01-01.
4. **Contestado, mapas:** sí a la opción A, el arreglo y la limpieza única. El conteo de restos en la base real dio 0. Aplicarla ahí sigue pidiendo el OK del dueño, un respaldo y `--dry-run`.

Mejor no tocar por ahora Ajustes, las plantillas ni el menú que crea tarjetas.

## Alejo y su Claude: publicado hoy

Los tres puntos que estaban en marcha ya están en `main`: Ruleta ([133](https://github.com/alewar2783-cell/Wiki_Rol/pull/133)), el aviso de cambios de la ficha ([134](https://github.com/alewar2783-cell/Wiki_Rol/pull/134)) y «Poner en la partida» del Bestiario ([135](https://github.com/alewar2783-cell/Wiki_Rol/pull/135)). Después salió Mazmorras con criaturas del Bestiario ([139](https://github.com/alewar2783-cell/Wiki_Rol/pull/139)).

**Migraciones:** de Tamara, las dos de plantillas de página y, si hay permiso, la de mapas. La próxima tiene que ser posterior a `20261229130000`.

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
