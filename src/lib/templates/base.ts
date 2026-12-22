import { generateNKeysBetween } from "fractional-indexing";
import { propertyKey, type PropertyType } from "@/lib/infobox/schema";
import { slugify } from "@/lib/slug";
import type { Json } from "@/lib/database.types";
import type { TemplateKind } from "./kinds";

// La base de fábrica («Empezar con la base»): una plantilla de página por tipo del menú «Tarjeta» (TPL-05). Textos
// inventados y genéricos; son un BORRADOR hasta que se aprueben (docs/plantillas-base-textos.md: si se cambia algo acá, se
// cambia ahí). Solo la usa la acción del servidor: no viaja al navegador.

type Field = {
  label: string;
  /** Con opciones es una lista para elegir; sin ellas, un texto. */
  options?: string[];
  /** Nace «solo GM». */
  gm?: true;
};
type Section = { title: string; text: string; gm?: true };
export type BaseTemplate = {
  /** `base_key` en la base: no se cambia, o la plantilla se cargaría dos veces. */
  key: string;
  kind: TemplateKind;
  name: string;
  icon: string;
  description: string;
  fields: Field[];
  sections: Section[];
};

export const BASE_TEMPLATES: readonly BaseTemplate[] = [
  {
    key: "character",
    kind: "character",
    name: "Personaje",
    icon: "icon:persona",
    description: "Alguien de la historia: quién es, cómo se comporta y qué esconde.",
    fields: [
      { label: "Ocupación" },
      { label: "Dónde vive" },
      { label: "Edad" },
      { label: "Situación", options: ["Con vida", "Murió", "Desapareció"] },
      {
        label: "Actitud con el grupo",
        options: ["Amistosa", "Neutral", "Desconfiada", "Hostil"],
        gm: true,
      },
      { label: "Qué busca", gm: true },
    ],
    sections: [
      {
        title: "Aspecto",
        text: "Lo primero que se nota: la ropa, un gesto, algo que siempre lleva.",
      },
      { title: "Cómo habla", text: "El tono que usa y una frase que repite." },
      { title: "Con quién se trata", text: "Familia, amistades y rivales que todos conocen." },
      { title: "Secretos", text: "Qué oculta y quién más lo sabe.", gm: true },
      {
        title: "En la partida",
        text: "Qué ofrece, qué pide a cambio y qué hace si le dicen que no.",
        gm: true,
      },
    ],
  },
  {
    key: "place",
    kind: "place",
    name: "Lugar",
    icon: "icon:ciudad",
    description: "Una ciudad, un edificio o una zona para visitar.",
    fields: [
      {
        label: "Tipo de lugar",
        options: ["Ciudad", "Pueblo", "Edificio", "Zona natural", "Ruina"],
      },
      { label: "Clima" },
      { label: "Quién manda" },
      { label: "Quiénes viven ahí" },
      { label: "Peligro", options: ["Bajo", "Medio", "Alto"], gm: true },
    ],
    sections: [
      { title: "Primera impresión", text: "Qué se ve, qué se oye y a qué huele al llegar." },
      { title: "Para visitar", text: "Dos o tres sitios que llaman la atención." },
      { title: "Gente conocida", text: "Con quién conviene hablar y dónde encontrarla." },
      { title: "Rumores", text: "Lo que se cuenta en la calle, sea cierto o no." },
      { title: "Secretos", text: "Qué hay detrás de los rumores y qué nadie menciona.", gm: true },
      { title: "Qué puede pasar", text: "Una escena lista para cuando llegue el grupo.", gm: true },
    ],
  },
  {
    key: "item",
    kind: "item",
    name: "Objeto",
    icon: "icon:cofre",
    description: "La historia de un objeto. Sus números van en el Catálogo.",
    fields: [
      {
        label: "Tipo de objeto",
        options: ["Arma", "Protección", "Herramienta", "Joya", "Documento", "Otro"],
      },
      { label: "Quién lo tiene" },
      { label: "Cuánto vale" },
      { label: "Qué hace en realidad", gm: true },
    ],
    sections: [
      { title: "Aspecto", text: "De qué está hecho, cuánto pesa y qué marcas tiene." },
      { title: "Para qué sirve", text: "Lo que cualquiera notaría al usarlo." },
      { title: "Su historia", text: "Quién lo hizo y por qué manos pasó." },
      { title: "Secretos", text: "Qué cuesta usarlo y quién lo está buscando.", gm: true },
    ],
  },
  {
    key: "knowledge",
    kind: "knowledge",
    name: "Conocimiento",
    icon: "icon:libro",
    description: "Algo que se sabe del mundo, y cuánto hay de cierto.",
    fields: [
      { label: "Tema", options: ["Historia", "Magia", "Religión", "Costumbres", "Ciencia"] },
      { label: "Dónde se aprende" },
      { label: "Qué tan cierto es", options: ["Cierto", "Cierto a medias", "Falso"], gm: true },
      { label: "Quién sabe la verdad", gm: true },
    ],
    sections: [
      { title: "Lo que se sabe", text: "La versión que contaría cualquier persona." },
      { title: "De dónde viene", text: "Un libro, una leyenda, un testigo." },
      { title: "La verdad", text: "Qué parte está mal contada y por qué.", gm: true },
      { title: "Cómo descubrirla", text: "Tres pistas que el grupo puede encontrar.", gm: true },
    ],
  },
  {
    key: "mechanic",
    kind: "mechanic",
    name: "Mecánica",
    icon: "icon:balanza",
    description: "Una regla de la mesa, explicada corto y con un ejemplo.",
    fields: [
      { label: "Cuándo se usa" },
      { label: "Qué se tira" },
      { label: "Quién la usa", options: ["Jugadores", "GM", "Todos"] },
    ],
    sections: [
      { title: "En pocas palabras", text: "La regla en una o dos frases." },
      { title: "Paso a paso", text: "Qué se hace primero, qué sigue y cómo termina." },
      { title: "Ejemplo", text: "Una jugada inventada, de principio a fin." },
      {
        title: "Notas del GM",
        text: "Dificultades de referencia y qué hacer cuando la regla no alcanza.",
        gm: true,
      },
    ],
  },
  {
    key: "creature",
    kind: "creature",
    name: "Criatura",
    icon: "icon:huella",
    description: "Cómo es y cómo vive una criatura. Sus números van en el Bestiario.",
    fields: [
      {
        label: "Tipo de criatura",
        options: ["Animal", "Planta", "Espíritu", "Constructo", "Otra"],
      },
      { label: "Tamaño", options: ["Pequeño", "Mediano", "Grande", "Enorme"] },
      { label: "Dónde vive" },
      { label: "Peligro", options: ["Bajo", "Medio", "Alto"], gm: true },
      { label: "Punto débil", gm: true },
    ],
    sections: [
      { title: "Aspecto", text: "Qué se ve de lejos y qué se nota recién de cerca." },
      { title: "Costumbres", text: "Qué come, cuándo sale y si anda sola." },
      { title: "Señales", text: "Huellas, ruidos y restos que avisan que está cerca." },
      { title: "Qué quiere", text: "Por qué ataca y qué la haría irse.", gm: true },
      { title: "En combate", text: "Cómo empieza, a quién elige y cuándo huye.", gm: true },
    ],
  },
  {
    key: "event",
    kind: "event",
    name: "Evento",
    icon: "icon:bandera",
    description: "Algo que pasó, está pasando o está por pasar.",
    fields: [
      { label: "Cuándo" },
      { label: "Dónde" },
      { label: "Estado", options: ["Por venir", "En curso", "Terminó"] },
      { label: "Quién lo provocó", gm: true },
    ],
    sections: [
      { title: "Qué pasó", text: "Los hechos, como los contaría alguien que estuvo ahí." },
      { title: "Quiénes estuvieron", text: "Las personas y grupos que tomaron parte." },
      { title: "Qué cambió", text: "Qué es distinto desde entonces." },
      { title: "Lo que nadie vio", text: "Lo que pasó en realidad y quién lo tapa.", gm: true },
      { title: "Si nadie hace nada", text: "Qué ocurre después si el grupo no se mete.", gm: true },
    ],
  },
  {
    key: "faction",
    kind: "faction",
    name: "Facción",
    icon: "icon:grupo",
    description: "Un gremio, una orden o una banda, con lo que muestra y lo que trama.",
    fields: [
      { label: "Lema" },
      { label: "Sede" },
      { label: "Quién la dirige" },
      { label: "Tamaño", options: ["Un puñado", "Decenas", "Cientos", "Miles"] },
      { label: "Qué piensa del grupo", options: ["Aliada", "Neutral", "Rival"], gm: true },
      { label: "Qué quiere en realidad", gm: true },
    ],
    sections: [
      { title: "Qué se dice de ella", text: "Su fama y cómo se reconoce a su gente." },
      { title: "Cómo se organiza", text: "Rangos, reglas y qué hace falta para entrar." },
      { title: "Aliados y rivales", text: "Con quién se lleva bien y con quién no." },
      { title: "Planes", text: "Qué prepara y cuál es el próximo paso.", gm: true },
      { title: "Puntos débiles", text: "Qué la divide por dentro y qué teme perder.", gm: true },
    ],
  },
];

const rich = (text: string) => ({
  rich: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
});

/** El contenido con la forma que guarda `templates` (y que recibe `create_page_template`). */
export function baseContent({ fields, sections }: Pick<BaseTemplate, "fields" | "sections">) {
  const fieldPositions = generateNKeysBetween(null, null, fields.length);
  const keys: string[] = [];
  const properties = fields.map(({ label, options, gm }, index) => {
    const key = propertyKey(label, keys);
    keys.push(key);
    const type: PropertyType = options ? "select" : "text";
    const visibility = gm ? "gm" : "all";
    return {
      key,
      label,
      type,
      config: options ? { options: options.map((one) => ({ id: slugify(one), label: one })) } : {},
      position: fieldPositions[index]!,
      visibility,
      value_visibility: visibility,
    };
  });

  // Lo de todos: un título y un texto sueltos. Lo del GM: un panel oculto; lo de adentro sigue al panel, así revelarlo es
  // un solo cambio.
  const blocks: { [key: string]: Json | undefined }[] = [];
  const top = generateNKeysBetween(null, null, sections.length * 2);
  sections.forEach(({ title, text, gm }, index) => {
    const id = `s${index + 1}`;
    const [first, second] = [top[index * 2]!, top[index * 2 + 1]!];
    if (gm) {
      const inside = generateNKeysBetween(null, null, 1)[0]!;
      blocks.push(
        { id, type: "panel", content: { title }, position: first, visibility: "gm" },
        {
          id: `${id}t`,
          parent_block_id: id,
          type: "paragraph",
          content: rich(text),
          position: inside,
          visibility: "all",
        },
      );
    } else {
      blocks.push(
        { id, type: "heading_2", content: rich(title), position: first, visibility: "all" },
        {
          id: `${id}t`,
          type: "paragraph",
          content: rich(text),
          position: second,
          visibility: "all",
        },
      );
    }
  });
  return { blocks, infobox: { properties, images: [] } };
}
