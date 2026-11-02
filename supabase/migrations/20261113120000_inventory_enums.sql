-- Inventario (docs/superpowers/specs/2026-11-01-fichas-modulares-inventario-design.md).
-- Un valor nuevo de un enum no se puede usar en la misma transacción: van solos en este archivo.

-- La página de un objeto: no aparece en ninguna lista de la wiki
alter type public.page_kind add value 'item';
-- Un espacio de equipo: { capacity }
alter type public.sheet_field_kind add value 'slot';
