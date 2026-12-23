# Traspaso: por dónde seguir (2026-12-22, noche)

Para Tamara y su Claude. Antes: [COLABORAR.md](COLABORAR.md) (instalar y publicar) y [AGENTS.md](../AGENTS.md) (reglas). Lo último de Tamara, para retomar: [HANDOFF.md](HANDOFF.md).

## Cómo está todo
- `main` tiene todo hasta el PR 148, con las migraciones aplicadas en la base real hasta `20261231120000`. No quedan PR de código abiertos.
- **Qué sigue y quién lo hace:** [ROADMAP.md](ROADMAP.md#pendientes). Es el único lugar donde se reparte el trabajo; si algo cambia, se cambia ahí.
- Los jugadores entran el 2027-01-01. Desde el 30 de diciembre solo se publican arreglos.
- `src/i18n/es.ts` y `e2e/helpers.ts` los tocan los dos: unir `main` antes de abrir cada PR.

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
