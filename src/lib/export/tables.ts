// Qué tablas salen en la exportación de un mundo. Es una lista blanca: una
// tabla nueva con `world_id` no sale hasta que alguien la agrega acá (o la
// excluye a propósito). El test `tables.test.ts` lo vigila.

export type ExportTable = {
  name: string;
  /** Columnas para ordenar de forma estable al paginar (la clave primaria). */
  order: string[];
  /** Columnas que no se exportan (secretos). Hoy ninguna tabla las necesita. */
  omit?: string[];
};

const pk = (name: string, ...order: string[]): ExportTable => ({
  name,
  order: order.length > 0 ? order : ["id"],
});

/** La fila del mundo en sí: la base la filtra por `id` y no por `world_id`. */
export const WORLD_ROW: ExportTable = pk("worlds");

export const EXPORT_TABLES: ExportTable[] = [
  pk("world_members", "world_id", "user_id"),
  pk("campaigns"),
  pk("playthroughs"),
  pk("characters"),
  pk("participations"),
  pk("pages"),
  pk("page_layers"),
  pk("page_player_notes"),
  pk("blocks"),
  pk("assets"),
  pk("property_definitions"),
  pk("page_property_values"),
  pk("infobox_images"),
  pk("links"),
  pk("collections"),
  pk("collection_views"),
  pk("templates"),
  pk("expansions"),
  pk("campaign_expansions", "campaign_id", "expansion_id"),
  pk("playthrough_expansions", "playthrough_id", "expansion_id"),
  pk("playthrough_session_templates", "playthrough_id"),
  pk("roll_log"),
  pk("game_sessions"),
  pk("sheet_events"),
  pk("knowledge_requests"),
  pk("sheet_templates"),
  pk("character_sheets"),
  pk("sheet_modules"),
  pk("sheet_fields"),
  pk("sheet_items"),
  pk("sheet_todos"),
  pk("sheet_gm_notes"),
  pk("sheet_field_changes"),
  pk("world_items"),
  pk("sheet_temp_effects"),
  pk("effect_lines"),
  pk("sheet_abilities"),
  pk("sheet_ability_uses"),
  pk("world_abilities"),
  pk("themes"),
  pk("maps"),
  pk("map_layers"),
  pk("map_pins"),
  pk("image_edits", "asset_id"),
  pk("map_fog", "map_id", "playthrough_id"),
  pk("dungeons"),
  pk("dungeon_floors"),
  pk("dungeon_rooms"),
  pk("dungeon_doors"),
  pk("dungeon_pins"),
  pk("dungeon_room_states", "playthrough_id", "room_id"),
  pk("dungeon_door_states", "playthrough_id", "door_id"),
  pk("dungeon_pin_states", "playthrough_id", "pin_id"),
  pk("dungeon_parties", "playthrough_id", "dungeon_id"),
  pk("dungeon_clocks", "playthrough_id", "dungeon_id"),
  pk("dungeon_fog", "playthrough_id", "floor_id"),
  pk("dungeon_tokens"),
  // Sin clave primaria: la unicidad es (world_id, campaign_id, page_id).
  pk("graph_positions", "campaign_id", "page_id"),
  pk("calendars"),
  pk("calendar_moons"),
  pk("timelines"),
  pk("timeline_lanes"),
  pk("timeline_events"),
  pk("quests"),
  pk("quest_links"),
  pk("playthrough_quests", "playthrough_id", "quest_id"),
  pk("boards"),
  pk("anchors"),
  pk("board_nodes"),
  pk("board_edges"),
  pk("bestiary_pieces"),
  pk("bestiary_recipes"),
  pk("live_combats"),
  pk("roulette_skills"),
  pk("roulette_states", "playthrough_id"),
  // Sin `world_id`: la base sabe de qué tabla cuelgan (`export_world_via`)
  pk("mention_aliases", "block_id", "target", "occurrence"),
  pk("sheet_prefs", "sheet_id"),
  pk("sheet_tab_pages", "page_id"),
];

/** Tablas con `world_id` que NO salen: registros internos, avisos, invitaciones. */
export const EXCLUDED_TABLES: string[] = [
  "audit_log",
  "change_batches",
  // Qué IA conectó cada uno (T10a): es un permiso de la persona, no contenido. Restaurar un mundo no conecta nada
  "agent_connections",
  // Lo que propuso una IA (T10c): lo pendiente es un borrador atado a esa conexión, y lo aprobado ya está en la ficha o el diario
  "proposals",
  "playthrough_invites",
  "notifications",
  "map_fog_events",
  "dungeon_events",
  "dungeon_player_marks",
  "roll_events",
  // Combate en vivo: copias recortadas para cada jugador, mensajes de paso y «Deshacer» (la pelea sí sale)
  "live_combat_views",
  "live_combat_inputs",
  "live_combat_undos",
  // Ruleta: la copia recortada para cada jugador (el catálogo y la bolsa sí salen)
  "roulette_views",
  "block_search",
  // Registro técnico para deshacer importaciones: guarda valores anteriores, no datos de la ficha
  "sheet_imports",
  "sheet_import_refs",
  // Registro técnico de la mudanza desde Notion (para deshacer): las páginas y bloques sí se exportan
  "notion_moves",
  "notion_imports",
  // Qué se recibió de lo escrito sin internet, para no guardarlo dos veces: el texto está en el diario, que sí se exporta
  "journal_sends",
  // Lo mismo con los cambios de la ficha hechos sin internet: el resultado está en la ficha
  "sheet_sends",
  // La restauración sin terminar de cada usuario: se borra sola al terminarla
  "world_restores",
  // Atlas (M1): sale entero del archivo que exporta scripts/mapas, que es la copia de verdad. Los mapas y sus imágenes sí
  // se exportan. Lo descubierto y lo enlazado (M2) todavía no: falta el OK de Alejo para sumarlas a `restore_world_tables`
  "atlas_marks",
  "atlas_maps",
  "atlas_spots",
  "atlas_roads",
  "atlas_events", // avisos en vivo, sin datos
];
