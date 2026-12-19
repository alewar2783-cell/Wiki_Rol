# Colaborar en Wiki Rol

Guía para una segunda persona que programa, en otra computadora y con su propio Claude. «Dueño» es quien tiene las cuentas de GitHub, Vercel y Supabase.

## Primer día

**1. El dueño invita** (GitHub → repositorio → Settings → Collaborators → Add people). Es gratis y no hay que compartir ninguna clave.

**2. Instalar:** Git, [Node 24](https://nodejs.org), [Docker Desktop](https://www.docker.com/products/docker-desktop/) y pnpm (`npm install -g pnpm`; el proyecto elige solo la versión).

**3. Descargar y preparar** (con Docker Desktop abierto; la primera vez baja varias imágenes):

```bash
git clone https://github.com/alewar2783-cell/Wiki_Rol.git
cd Wiki_Rol
pnpm install
pnpm exec playwright install chromium
pnpm db:start
```

**4. Configurar:** copiar `.env.example` como `.env.local` y pegar la URL y la clave pública (`publishable`) que muestra `pnpm exec supabase status`. Son de la base local: no dan acceso a la real.

**5. Abrir:** `pnpm dev` y entrar en `http://localhost:3000` con una cuenta de prueba (`gm@wiki.local` es el GM del mundo demo; las demás y la contraseña están al principio de `supabase/seed.sql`).

**6. Comprobar:** `pnpm verificar --sin-e2e`. Si termina en verde, todo quedó bien instalado.

Claude lee solo las reglas de [`AGENTS.md`](../AGENTS.md). Para empezar alcanza con abrirlo en la carpeta y decirle qué tarea tomar.

## Trabajar de a dos

1. **Repartir.** Cada tarea sale del [ROADMAP](ROADMAP.md) y la toma una sola persona. Se avisa abriendo enseguida un PR en borrador con el nombre de la tarea.
2. **No pisarse.** Dos tareas a la vez solo si tocan partes distintas. Dos migraciones a la vez, nunca: se hacen de a una.
3. **Rama propia** desde `main` actualizado, `<nombre-corto>/<tema>` o `claude/<tema>`.
4. **Probar** con `pnpm verificar` y subir una sola vez.
5. **Revisar.** La otra persona, o su Claude, lee el cambio. El detalle según el riesgo está en [CODESTYLE §10](CODESTYLE.md#10-flujo-de-trabajo).

## Publicar

| Qué | Quién | Por qué |
|---|---|---|
| Programar, probar, revisar y dejar el PR en verde | Cualquiera | No hace falta ninguna clave |
| **Apretar «Merge»** (Create a merge commit) | **El dueño** | Vercel gratis solo publica un repo privado si el último cambio lo firma el dueño de la cuenta |
| Aplicar una migración a la base real | El dueño, antes del merge | Necesita acceso a Supabase y un respaldo |

- El merge se puede hacer desde el celular, en la app o la web de GitHub. Usar siempre **«Create a merge commit»**: con «Squash» o «Rebase» el cambio puede quedar firmado por quien lo escribió, y Vercel no lo publica.
- En los PR de otra persona la comprobación de **Vercel** puede salir en rojo por ese mismo motivo. No es un error del código: hay que mirar App, Base y e2e.
- Si el dueño no está, el PR espera. Si un merge quedó sin publicar, el siguiente merge del dueño publica todo lo acumulado.
- Pasar a un plan pago de Vercel quitaría este límite; hoy la regla es costo cero.

**Cada PR listo para publicar dice:** qué cambia para los usuarios, si tiene migración, qué se probó y cómo volver atrás.

## Accesos que no se comparten

- **Contraseñas, llave del respaldo y cuentas personales**, incluida la de Claude: cada persona usa la suya.
- **Supabase:** si algún día hace falta, el dueño invita a la organización con rol Developer, sin pasar contraseñas. En el plan gratis ese acceso vale para **todos** los proyectos de la organización y permite leer **toda** la base, también los secretos del GM. Si quien colabora además juega en una mesa, se entera de todo.
- Quien puede escribir en el repositorio puede subir a `main` y cambiar los robots de GitHub, que usan la clave de la base. GitHub no permite proteger `main` en un repo privado gratis: se invita solo a gente de confianza.
