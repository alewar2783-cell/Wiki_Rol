-- Habilidades (docs/superpowers/specs/2026-11-05-fichas-modulares-habilidades-design.md).
-- Un valor nuevo de un enum no se puede usar en la misma transacción: va solo en este archivo.

-- La página de una habilidad: no aparece en ninguna lista de la wiki
alter type public.page_kind add value 'ability';
