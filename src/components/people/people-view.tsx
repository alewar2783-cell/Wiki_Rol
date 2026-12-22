import Link from "next/link";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { FolderIcon } from "@/components/icons/folder";
import type { IconComponent } from "@/components/icons/icon";
import { MaskHappyIcon } from "@/components/icons/mask-happy";
import { SwordIcon } from "@/components/icons/sword";
import { UserCircleIcon } from "@/components/icons/user-circle";
import { es } from "@/i18n/es";
import { groupSize, type Life, type PeopleGroup, type Person } from "@/lib/people/people";
import { PictureCard } from "./picture-card";

const t = es.people;
const GROUP_ICONS: Record<PeopleGroup["kind"], IconComponent> = {
  playthrough: SwordIcon,
  mine: UserCircleIcon,
  npc: MaskHappyIcon,
};

/** Los grupos de personajes, en tarjetas o en lista. Solo dibuja: qué hay lo decide el servidor. */
export function PeopleView({ groups, asList }: { groups: PeopleGroup[]; asList: boolean }) {
  return groups.map((group) => {
    const Icon = GROUP_ICONS[group.kind];
    return (
      <details key={group.key} open className="group/section">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 md:min-h-8 [&::-webkit-details-marker]:hidden">
          <Icon size={16} className="text-wiki-muted shrink-0" />
          <h2 className="min-w-0 text-[17px] leading-tight font-bold break-words">
            {group.title}{" "}
            <span className="text-wiki-muted ml-1 text-xs font-normal tabular-nums">
              {groupSize(group)}
            </span>
          </h2>
          <CaretDownIcon
            size={14}
            className="text-wiki-muted mr-1 ml-auto shrink-0 -rotate-90 group-open/section:rotate-0"
          />
        </summary>
        {group.people.length > 0 && (
          <People people={group.people} label={group.title} asList={asList} />
        )}
        {group.folders.map((folder) => (
          <div key={folder.id} className="border-wiki-glass-line mt-1.5 ml-0.5 border-l pl-3">
            <h3 className="t-label flex items-center gap-1.5 pt-1">
              <FolderIcon size={16} className="shrink-0" />
              {folder.title}
              <span className="font-normal tabular-nums">{folder.people.length}</span>
            </h3>
            <People people={folder.people} label={folder.title} asList={asList} />
          </div>
        ))}
      </details>
    );
  });
}

function People({ people, label, asList }: { people: Person[]; label: string; asList: boolean }) {
  return asList ? (
    <ul aria-label={label} className="flex flex-col gap-0.5 pt-1.5 pb-1">
      {people.map((one) => (
        <li key={one.id}>
          <PersonRow person={one} />
        </li>
      ))}
    </ul>
  ) : (
    <ul
      aria-label={label}
      className="grid grid-cols-[repeat(auto-fill,minmax(min(9.25rem,100%),1fr))] gap-2.5 pt-2 pb-1 pane-md:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]"
    >
      {people.map((one) => (
        <li key={one.id}>
          <PictureCard
            href={one.href}
            title={one.name}
            image={one.image}
            shape="portrait"
            fallback={<span className="font-display text-[54px] font-bold">{initial(one)}</span>}
            dashed={one.hidden}
          >
            {one.note && <span className="block text-[12.5px] opacity-80">{one.note}</span>}
            {one.hidden && <HiddenChip />}
            {one.life && (
              <span className="mt-[7px] block">
                <LifeBar life={one.life} />
              </span>
            )}
          </PictureCard>
        </li>
      ))}
    </ul>
  );
}

function PersonRow({ person }: { person: Person }) {
  return (
    <Link
      href={person.href}
      className="hover:bg-wiki-hover rounded-wiki flex min-h-[46px] items-center gap-2.5 px-1.5 py-1"
    >
      <span
        aria-hidden
        className="bg-wiki-control text-wiki-muted font-display grid h-[38px] w-[30px] shrink-0 place-items-center overflow-hidden rounded-[7px] font-bold"
      >
        {person.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL firmada
          <img
            src={person.image}
            alt=""
            loading="lazy"
            className="size-full object-cover object-[center_18%]"
          />
        ) : (
          initial(person)
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{person.name}</span>
        {person.note && (
          <span className="text-wiki-muted block truncate text-[12.5px]">{person.note}</span>
        )}
      </span>
      {person.hidden && <HiddenChip />}
      {person.life && (
        <span className="flex shrink-0 items-center gap-2">
          <span className="w-[90px]">
            <LifeBar life={person.life} />
          </span>
          <span className="text-wiki-muted text-right text-xs tabular-nums">
            {person.life.current}/{person.life.max}
          </span>
        </span>
      )}
    </Link>
  );
}

const initial = (person: Person) => [...person.name.trim()][0]?.toLocaleUpperCase("es") ?? "";

export const HiddenChip = () => (
  <span className="bg-wiki-gm-tint border-wiki-gm-line text-wiki-gm mt-1 inline-block rounded-full border border-dashed px-2 text-[11px] font-bold">
    {t.hidden}
  </span>
);

function LifeBar({ life }: { life: Life }) {
  const percent = Math.min(100, Math.max(0, (life.current / life.max) * 100));
  return (
    <span
      role="img"
      aria-label={t.life(life.label, life.current, life.max)}
      className="bg-wiki-bg ring-wiki-hover block h-1.5 overflow-hidden rounded-full ring-1 ring-inset"
    >
      <span
        className="block h-full rounded-full bg-[linear-gradient(90deg,color-mix(in_srgb,var(--res-hp)_40%,var(--wiki-bg)),var(--res-hp))]"
        style={{ width: `${percent}%` }}
      />
    </span>
  );
}
