import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { PASSWORD, person } from "./helpers";

// DM invitados (A8): el tope que pone el administrador se cumple, también con pedidos a la vez, y cada uno ve lo suyo.
// Al borrar un mundo del todo se van sus archivos, con el almacenamiento de verdad, y los de otro mundo quedan.
const GM = "gm@wiki.local";
const GUEST = "intruso@wiki.local";
const NAME = "Mundo del DM invitado";
const BUCKET = "world-assets";

/** La base con la sesión de una persona, sin pasar por la pantalla. */
async function api(email: string) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) process.loadEnvFile(".env.local");
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  expect(error).toBeNull();
  return { client, userId: data.user!.id };
}

/** Deja todo como estaba: sin sus mundos y fuera de la lista. */
async function cleanUp() {
  const guest = await api(GUEST);
  const { data } = await guest.client.rpc("my_world_usage");
  for (const { id, state } of data?.worlds ?? []) {
    if (state === "active") await guest.client.rpc("trash_world", { p_world_id: id });
    expect((await guest.client.rpc("purge_world", { p_world_id: id })).error).toBeNull();
  }
  const { data: files } = await guest.client.rpc("leftover_files");
  if (files?.length) await guest.client.storage.from(BUCKET).remove(files);
  const admin = await api(GM);
  expect((await admin.client.from("world_creators").delete().eq("email", GUEST)).error).toBeNull();
}
test.beforeEach(cleanUp);
test.afterEach(cleanUp);

test("un DM invitado llega a su tope, el administrador lo cambia y cada uno ve lo suyo", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const admin = await person(browser, GM);
  const guest = await person(browser, GUEST);

  // Quien no crea mundos no ve ningún número
  await expect(guest.getByRole("button", { name: "Unirme con un enlace" })).toBeVisible();
  await expect(guest.getByRole("region", { name: "Tu espacio" })).toHaveCount(0);

  await admin.getByText("Quién puede crear mundos").click();
  await admin.getByLabel("Email de Google de la persona").fill(GUEST);
  await admin.getByRole("button", { name: "Habilitar" }).click();
  const row = admin.getByRole("listitem").filter({ hasText: GUEST });
  await expect(row).toContainText("0 de 2 mundos · 0 B de 200 MB en archivos");

  // Cinco pedidos a la vez: entran dos, ni uno más
  const { client, userId } = await api(GUEST);
  const tries = await Promise.all(
    [1, 2, 3, 4, 5].map((n) =>
      client
        .from("worlds")
        .insert({ name: `${NAME} ${n}`, slug: `dm-invitado-${n}`, owner_id: userId }),
    ),
  );
  expect(tries.map(({ error }) => error?.code ?? "ok").sort()).toEqual([
    "WC001",
    "WC001",
    "WC001",
    "ok",
    "ok",
  ]);

  await guest.goto("/panel");
  const mine = guest.getByRole("region", { name: "Tu espacio" });
  await expect(mine).toContainText("2 de 2 mundos · 0 B de 200 MB en archivos");
  await expect(mine).toContainText(NAME);
  await expect(guest.getByText("Quién puede crear mundos")).toHaveCount(0);
  await guest.goto("/mundos/nuevo");
  await expect(guest.getByText(/Ya tienes 2 de 2 mundos/)).toBeVisible();
  await expect(guest.getByLabel("Nombre del mundo")).toHaveCount(0);
  await guest.goto("/mundos/restaurar");
  await expect(guest.getByText(/Ya tienes 2 de 2 mundos/)).toBeVisible();

  // El administrador ve cuánto usa, sin nombres, y le cambia el tope: un mundo más y nada de archivos
  await admin.reload();
  await admin.getByText("Quién puede crear mundos").click();
  await expect(row).toContainText("2 de 2 mundos");
  await expect(admin.getByText(NAME)).toHaveCount(0);
  await row.getByText("Cambiar el tope", { exact: true }).click();
  await row.getByLabel("Mundos").fill("3");
  await row.getByLabel("MB de archivos").fill("0");
  await row.getByRole("button", { name: "Guardar" }).click();
  await expect(row).toContainText("2 de 3 mundos · 0 B de 0 B en archivos");

  // Con el almacenamiento de verdad: sin lugar no hay permiso para subir; con lugar, sí
  await guest.goto("/panel");
  await expect(mine).toContainText("No te queda lugar para archivos");
  const { data: worlds } = await client.from("worlds").select("id").eq("owner_id", userId);
  const path = `${worlds![0]!.id}/${crypto.randomUUID()}.webp`;
  const bucket = client.storage.from(BUCKET);
  expect((await bucket.createSignedUploadUrl(path)).error).not.toBeNull();
  await row.getByLabel("MB de archivos").fill("200");
  await row.getByRole("button", { name: "Guardar" }).click();
  await expect(row).toContainText("de 200 MB en archivos");
  expect((await bucket.createSignedUploadUrl(path)).error).toBeNull();

  await guest.goto("/mundos/nuevo");
  await expect(guest.getByLabel("Nombre del mundo")).toBeVisible();
});

test("borrar un mundo del todo libera sus archivos y no toca los de otro", async ({ browser }) => {
  test.setTimeout(180_000);
  const admin = await api(GM);
  expect((await admin.client.from("world_creators").insert({ email: GUEST })).error).toBeNull();
  const { client, userId } = await api(GUEST);
  const bucket = client.storage.from(BUCKET);
  const [first, second] = [crypto.randomUUID(), crypto.randomUUID()];
  for (const [n, id] of [first, second].entries()) {
    const world = { id, name: `${NAME} ${n + 1}`, slug: `dm-borra-${n + 1}`, owner_id: userId };
    expect((await client.from("worlds").insert(world)).error).toBeNull();
    const file = new Blob([`archivo ${n}`], { type: "image/webp" });
    expect((await bucket.upload(`${id}/mapa.webp`, file)).error).toBeNull();
  }

  // En la papelera el mundo todavía existe: nadie puede limpiar sus archivos
  await client.rpc("trash_world", { p_world_id: first });
  for (const one of [client, admin.client]) {
    const { data } = await one.storage.from(BUCKET).remove([`${first}/mapa.webp`]);
    expect(data ?? []).toHaveLength(0);
  }

  // Antes de borrar, dice qué se va y ofrece el ZIP, que se baja con el mundo recuperado
  const guest = await person(browser, GUEST);
  await guest.getByRole("button", { name: "Borrar para siempre" }).click();
  const ask = guest.getByRole("group", { name: `Borrar «${NAME} 1» definitivamente` });
  await expect(ask).toContainText("1 archivo (9 B)");
  await expect(ask).toContainText("El respaldo nocturno no guarda archivos");
  await ask.getByRole("button", { name: "Recuperar y bajar el ZIP" }).click();
  await guest.waitForURL(/dm-borra-1\/ajustes/);
  await expect(guest.getByText("Un .zip con los datos").first()).toBeVisible();

  await client.rpc("trash_world", { p_world_id: first });
  await guest.goto("/panel");
  await guest.getByRole("button", { name: "Borrar para siempre" }).click();
  await ask.getByRole("button", { name: "Borrar definitivamente" }).click();
  await expect(guest.getByText("Mundos en la papelera")).toHaveCount(0);
  const sizes = async () => (await client.rpc("my_world_usage")).data;
  expect(await sizes()).toMatchObject({ bytes: 9, worlds: [{ id: second, bytes: 9 }] });
  await expect(guest.getByRole("region", { name: "Archivos sobrantes" })).toHaveCount(0);

  // El otro se borra como lo hace el robot nocturno, que no toca los archivos: los limpia el administrador, sin abrirlos
  await client.rpc("trash_world", { p_world_id: second });
  await client.rpc("purge_world", { p_world_id: second });
  expect(
    (await admin.client.storage.from(BUCKET).download(`${second}/mapa.webp`)).error,
  ).not.toBeNull();
  const owner = await person(browser, GM);
  const left = owner.getByRole("region", { name: "Archivos sobrantes" });
  await expect(left).toContainText("de mundos borrados del todo");
  owner.once("dialog", (dialog) => dialog.accept());
  await left.getByRole("button", { name: "Limpiar" }).click();
  await expect(left).toHaveCount(0);
  expect((await client.rpc("leftover_usage")).data).toBeNull();
});
