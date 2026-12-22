# Traspaso: por dónde seguir (2026-12-22, mediodía)

Para Tamara y su Claude. Antes: [COLABORAR.md](COLABORAR.md) (instalar y publicar) y [AGENTS.md](../AGENTS.md) (reglas).

## Cómo está todo
- La web tiene todo hasta el PR 131, y la base real, las migraciones hasta `20261226130000`. No quedan PR de código abiertos.
- Ya se publicó, a partir de `tamara/v4-todo`: el rediseño v3 ([128](https://github.com/alewar2783-cell/Wiki_Rol/pull/128)), la ficha ([129](https://github.com/alewar2783-cell/Wiki_Rol/pull/129)), las categorías y usos de los objetos ([130](https://github.com/alewar2783-cell/Wiki_Rol/pull/130)) y «Agregar dato» con los datos faltantes en 0 ([131](https://github.com/alewar2783-cell/Wiki_Rol/pull/131)).
- Los jugadores entran el 2027-01-01.

## Tamara: lo que falta de su rediseño

**Seguir desde `claude/fichas-v4`, no desde `tamara/v4-todo`.** Es la misma rama con los arreglos posteriores de la ficha. Su [traspaso](https://github.com/alewar2783-cell/Wiki_Rol/blob/claude/fichas-v4/docs/TRASPASO-TAMARA.md) y su [plan de plantillas](https://github.com/alewar2783-cell/Wiki_Rol/blob/claude/fichas-v4/docs/PLAN-PLANTILLAS.md) están ahí; de ese traspaso, lo de la ficha ya está hecho.

```bash
git fetch
git switch -c tamara/v5 origin/claude/fichas-v4
git merge origin/main
```

El 22 al mediodía ese merge no daba conflictos. Trae los PR 130 y 131, que esa rama todavía no tiene.

En orden, **un PR por punto**, cada uno en su rama desde `main` y solo con lo suyo:

1. **Páginas** (galería o tabla, «Sin agrupar», lectura). Lo más cerca de terminar: falta actualizar los e2e de «Herramientas del GM» y «Más ajustes».
2. **Lienzo** (arrastrar tarjetas desde el panel). Falta comprobar que una tarjeta repetida se mueva en vez de duplicarse, el celular, «Ver como…» y sumar un e2e de arrastre.
3. **Ventana de Ajustes**, con campañas y partidas. Falla un e2e, el de la ventana que tiene que tomar la forma del tema. Falta terminar de mirarla en pantalla.
4. **Plantillas:** solo está el plan. Antes de programarlo, mostrárselo al dueño.

Al terminar cada uno, mirarlo también con un tema claro: nadie revisó el rediseño en temas claros.

Hay tres ramas con un borrador que no está en `claude/fichas-v4`: `tamara/wip-ficha` (sus tres detalles ya se rehicieron), `tamara/wip-ajustes` y `tamara/e2e-al-dia`. Mirar las dos últimas antes de empezar los puntos 3 y 1.

## Alejo y su Claude: en marcha hoy

Para no pisarse, Tamara no toca esto:

1. **Ruleta** (pantalla nueva).
2. **Ficha** (`src/components/character-sheet/**`, `src/lib/sheets/**`): un cambio hecho mientras otro abre la ficha no se ve hasta recargar.
3. **Bestiario, «Poner en la partida»**. [Plan](superpowers/plans/2026-12-21-bestiario-por-piezas.md).

**Migraciones:** el Bestiario puede necesitar una. Los puntos de Tamara no llevan ninguna; si aparece la necesidad, avisar antes de escribirla. La fecha tiene que ser posterior a `20261226130000`.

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
- Con el rediseño no se corrieron los e2e de Bestiario, tableros, calendario, barra de crear y app instalable. CI solo corre el canario.
- Los calendarios no se pueden ocultar: los ve cualquier miembro del mundo. Las líneas de tiempo sí.
