import assert from "node:assert/strict";
import test from "node:test";
import { consultasEnsayo, enmascarar, soloLectura } from "../borrar-prueba.mjs";

test("el guardia deja pasar lecturas y frena escrituras", () => {
  assert.ok(soloLectura("select 1"));
  assert.ok(soloLectura("with a as (select 1) select * from a;"));
  for (const mala of [
    "delete from public.pages",
    "select 1; delete from public.pages",
    "update public.pages set title = 'x'",
    "select * from a where x = (delete from b)",
    "drop table public.pages",
  ]) {
    assert.throws(() => soloLectura(mala), undefined, mala);
  }
  // una palabra de escritura dentro de un texto entre comillas no molesta
  assert.ok(soloLectura("select 'delete; update' as t"));
});

test("todas las consultas del ensayo son de solo lectura", () => {
  for (const sql of Object.values(consultasEnsayo({ mundo: "o'mundo" }))) {
    assert.ok(soloLectura(sql));
  }
});

test("los correos salen enmascarados", () => {
  assert.equal(enmascarar("alguien@correo.com"), "al***@correo.com");
});
