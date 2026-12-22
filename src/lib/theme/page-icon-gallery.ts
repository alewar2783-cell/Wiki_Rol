// La galería de íconos de página: qué claves hay y en qué grupo. Los dibujos (Phosphor) están en public/iconos-pagina.svg,
// generado desde scripts/iconos/galeria.json; los nombres y las palabras del buscador, en es.ts. Una clave se guarda en la
// base (`icon:<clave>`): no se renombra ni se borra.
export const ICON_GALLERY = {
  people: [
    "persona",
    "grupo",
    "corona",
    "clero",
    "sanador",
    "sabio",
    "espia",
    "mascara",
    "automata",
  ],
  places: [
    "castillo",
    "casa",
    "ciudad",
    "palacio",
    "templo",
    "tienda",
    "campamento",
    "puerto",
    "faro",
    "montana",
    "bosque",
    "isla",
    "puerta",
  ],
  items: [
    "espada",
    "hacha",
    "daga",
    "escudo",
    "pocion",
    "varita",
    "gema",
    "monedas",
    "cofre",
    "llave",
    "mochila",
    "martillo",
    "jarra",
    "reloj",
  ],
  creatures: [
    "huella",
    "caballo",
    "ave",
    "perro",
    "gato",
    "pez",
    "insecto",
    "mariposa",
    "calavera",
    "fantasma",
  ],
  lore: [
    "libro",
    "pergamino",
    "pluma",
    "mapa",
    "brujula",
    "bandera",
    "balanza",
    "ojo",
    "pentagrama",
    "estrella",
    "luna",
    "sol",
    "rayo",
    "fuego",
  ],
} as const;

export type IconGroup = keyof typeof ICON_GALLERY;
export type GalleryIcon = (typeof ICON_GALLERY)[IconGroup][number];

export const ICON_GROUPS = Object.keys(ICON_GALLERY) as IconGroup[];

const KEYS: ReadonlySet<string> = new Set(Object.values(ICON_GALLERY).flat());

export const isGalleryIcon = (key: string): key is GalleryIcon => KEYS.has(key);
