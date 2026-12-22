-- De la mazmorra al combate: un pin de enemigo puede decir qué criatura del Bestiario es.
--
-- `beast` guarda la RECETA (qué piezas usa), igual que `bestiary_recipes`: los números se calculan al armar la pelea, así
-- que corregir una pieza del bestiario también corrige a los enemigos ya puestos en las mazmorras.
--
-- `dungeon_pins` es solo del GM (RLS). Los jugadores leen `get_player_dungeon`, que arma cada pin campo por campo y no
-- incluye esta columna.
--
-- Solo agrega; la app vieja sigue funcionando igual.
-- Volver atrás: alter table public.dungeon_pins drop column beast;

alter table public.dungeon_pins add column beast jsonb
  constraint dungeon_pins_beast_check check (
    beast is null
    or (kind = 'enemy' and jsonb_typeof(beast) = 'object' and octet_length(beast::text) <= 8000)
  );

comment on column public.dungeon_pins.beast is
  'Solo en un enemigo: la receta de su criatura del bestiario. Null: se busca por su etiqueta. Nunca llega a un jugador.';
