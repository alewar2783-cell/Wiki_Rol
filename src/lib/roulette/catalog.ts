// Lectura y edición del catálogo. TS puro: sirve para lo que llega de localStorage o de un JSON pegado a mano.
import { RANKS, type Catalog, type Rank, type Skill } from "./types";

function isRank(value: unknown): value is Rank {
  return RANKS.some((rank) => rank === value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Lee una habilidad de un dato sin tipo. Exige id, nombre y rango; el resto de textos puede faltar. */
export function parseSkill(raw: unknown): Skill | null {
  if (typeof raw !== "object" || raw === null) return null;
  const source = raw as Record<string, unknown>; // se comprueba campo a campo justo debajo
  const id = text(source.id);
  const name = text(source.name);
  if (id === "" || name === "" || !isRank(source.rank)) return null;

  const extra: Record<string, string> = {};
  if (typeof source.extra === "object" && source.extra !== null) {
    for (const [key, value] of Object.entries(source.extra)) {
      if (key.trim() !== "" && text(value) !== "") extra[key.trim()] = text(value);
    }
  }
  const gmNotes = text(source.gmNotes);

  return {
    id,
    name,
    rank: source.rank,
    actionType: text(source.actionType),
    cost: text(source.cost),
    cooldown: text(source.cooldown),
    range: text(source.range),
    duration: text(source.duration),
    tags: Array.isArray(source.tags) ? source.tags.map(text).filter((tag) => tag !== "") : [],
    requirements: text(source.requirements),
    description: text(source.description),
    effect: text(source.effect),
    ...(Object.keys(extra).length > 0 ? { extra } : {}),
    ...(gmNotes !== "" ? { gmNotes } : {}),
  };
}

/** Lee una lista completa. Devuelve null si no es una lista, si alguna habilidad no vale o si hay ids repetidos. */
export function parseCatalog(raw: unknown): Skill[] | null {
  if (!Array.isArray(raw)) return null;
  const skills: Skill[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    const skill = parseSkill(item);
    if (!skill || ids.has(skill.id)) return null;
    ids.add(skill.id);
    skills.push(skill);
  }
  return skills;
}

/** Un id que todavía no usa ninguna habilidad del catálogo. */
export function nextSkillId(catalog: Catalog): string {
  const ids = new Set(catalog.map((skill) => skill.id));
  for (let n = 1; ; n++) {
    const id = `skill_x_${String(n).padStart(3, "0")}`;
    if (!ids.has(id)) return id;
  }
}

/** Guarda una habilidad: reemplaza la del mismo id o la añade. La lista queda ordenada por rango. */
export function upsertSkill(catalog: Catalog, skill: Skill): Skill[] {
  const exists = catalog.some((item) => item.id === skill.id);
  const next = exists
    ? catalog.map((item) => (item.id === skill.id ? skill : item))
    : [...catalog, skill];
  return next.sort((a, b) => RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank)); // sort es estable: conserva el orden dentro del rango
}

export function removeSkill(catalog: Catalog, skillId: string): Skill[] {
  return catalog.filter((skill) => skill.id !== skillId);
}

/**
 * Suma a una lista editada las habilidades nuevas del proyecto: las que el dispositivo todavía no conocía.
 * Lo editado no se toca y lo borrado no vuelve, porque esas habilidades ya figuran como conocidas.
 */
export function mergeNewSkills(
  custom: Catalog,
  project: Catalog,
  knownIds: ReadonlySet<string>,
): Skill[] {
  const present = new Set(custom.map((skill) => skill.id));
  return project
    .filter((skill) => !knownIds.has(skill.id) && !present.has(skill.id))
    .reduce<Skill[]>((list, skill) => upsertSkill(list, skill), [...custom]);
}
