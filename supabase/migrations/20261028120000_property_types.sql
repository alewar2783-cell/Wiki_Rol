-- F4.1: tipos de propiedad nuevos (DB-02). Van en su propia migración porque PostgreSQL no deja
-- usar un valor nuevo de un enum en la misma transacción en la que se añade.
--   multi_select → "Etiquetas": varias opciones a la vez  { "option_ids": ["…", "…"] }
--   relation     → enlaza con otras páginas               { "page_ids": ["…"] }
alter type public.property_type add value 'multi_select';
alter type public.property_type add value 'relation';
