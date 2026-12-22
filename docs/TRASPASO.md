# Traspaso: por dónde seguir (2026-12-22)

Para Tamara y su Claude. Antes: [COLABORAR.md](COLABORAR.md) (instalar y publicar) y [AGENTS.md](../AGENTS.md) (reglas).

## Cómo está todo
- La web tiene todo hasta el PR 125, y la base real, las migraciones hasta `20261226120000`. No quedan PR de código abiertos.
- Los jugadores entran el 2027-01-01.

## Qué hacer, en orden

### 1. Hecho: el Bestiario, primera parte
Publicado el 2026-12-22 ([PR 123](https://github.com/alewar2783-cell/Wiki_Rol/pull/123)); su descripción explica cómo está armado y cómo probarlo. Falta que el dueño lo use y diga qué cambiar.

### 2. La ficha
La lleva Tamara; desde esta PC no se tocó, para no pisarla. El dueño pidió sumar:
- Para armas, herramientas y armaduras, las **categorías y tipos de objeto** de su mundo. Las listas del molde que viene con la app no coinciden: pedírselas a él.
- Para reliquias, una **categoría numérica del 1 al 10 con intermedios** (3,5), aparte de la rareza.
- Que se vean los **usos** de cada objeto (revisar primero qué hay ya).

También quedó anotado: notas en capas dentro de objetos y habilidades (hoy solo en páginas de la wiki).

### 3. Bestiario, segundo PR: «Poner en la partida»
Después de la ficha, porque crea mini-fichas. [Plan](superpowers/plans/2026-12-21-bestiario-por-piezas.md).

### 4. Combate en vivo
Publicado el 2026-12-22 ([PR 125](https://github.com/alewar2783-cell/Wiki_Rol/pull/125)), con su migración ya aplicada. Una migración nueva tiene que llevar fecha posterior a `20261226120000`. Falta que el dueño lo use y diga qué cambiar. No toca el código de la ficha; le escribe la vida y el maná con `change_sheet_field`. Dónde está cada cosa: [STRUCTURE §3.4](STRUCTURE.md). [Plan y decisiones](superpowers/plans/2026-12-21-combate-en-vivo.md).

### 5. Otras mejoras, sin decidir
Mazmorra a combate, simulador más rápido y mapas: [propuesta](superpowers/plans/2026-12-21-propuesta-combate.md). `maps` y `map_fog` no se tocan sin permiso expreso del dueño.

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
- El respaldo diario (`respaldo.yml`) falló el 20 y el 21 de diciembre: GitHub no lo arrancó por el límite de gasto de Actions. Falta confirmar que volvió a salir bien.
- `e2e/combat.spec.ts` da 2 rojos que parecen anteriores al PR 123; no se confirmó en `main`. CI no lo corre.
- Los calendarios no se pueden ocultar: los ve cualquier miembro del mundo. Las líneas de tiempo sí.
