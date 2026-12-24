import { Component, type ReactNode, useEffect, useState } from "react";
import { offlineAppText as t } from "@/i18n/sin-conexion";
import { BookOpenTextIcon } from "@/components/icons/book-open-text";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { HouseSimpleIcon } from "@/components/icons/house-simple";
import { NotebookIcon } from "@/components/icons/notebook";
import type { JournalChapterCopy } from "@/lib/offline/own-copy";
import { Blocks, Facts, Pictures } from "./blocks";
import { Art, Card, groupCover, journalCover, pageCover, pageGroups, PageIcon } from "./cards";
import { LostChanges, useChangeCount } from "./changing";
import { markOpened, type Saved } from "./data";
import { DiceTab, rollersOf } from "./dice-tray";
import { lookFor, useLook } from "./look";
import { type View, viewFor, wantsSomething } from "./paths";
import { useRollCount, useRolling } from "./rolling";
import { SheetHero, SheetReader } from "./sheet-view";
import { ChapterText, JournalNotes, LostTexts, useUnsentCount } from "./writing";

// La app sin conexión: Ficha, Diario, Wiki y Dados, con lo que esta persona eligió guardar (T6a). En el diario también se escribe
// (T6b, writing.tsx), la ficha se cambia (T6c, changing.tsx) y se tiran los dados (T6d, rolling.tsx); la wiki solo se lee.

const dates = new Intl.DateTimeFormat("es", { dateStyle: "long", timeStyle: "short" });
const days = new Intl.DateTimeFormat("es", { dateStyle: "long" });
const copyDate = (at: number) => t.copyOf(dates.format(new Date(at)));

type Go = (view: View, path?: string) => void;

const viewNow = (saved: Saved): View =>
  (window.history.state as { view?: View } | null)?.view ??
  viewFor(saved, window.location.pathname, window.location.search);

export function App({ saved }: { saved: Saved }) {
  const [view, setView] = useState(() => viewNow(saved));
  const [asked, setAsked] = useState(
    () => view.tab === "home" && wantsSomething(window.location.pathname),
  );

  useEffect(() => {
    const back = () => setView(viewNow(saved));
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [saved]);

  // Con la dirección de lo que se lee en la barra: «Reintentar» o recargar abre la página de verdad
  const go: Go = (next, path) => {
    window.history.pushState({ view: next }, "", path ?? window.location.href);
    setAsked(false);
    setView(next);
    window.scrollTo(0, 0);
  };

  const sheet = view.tab === "sheet" ? saved.sheets.find((row) => row.copy.id === view.id) : null;
  const journal =
    view.tab === "journal" ? saved.journals.find((row) => row.copy.id === view.id) : null;
  const chapter =
    view.tab === "journal" ? journal?.copy.chapters.find((one) => one.id === view.chapter) : null;
  const page = view.tab === "wiki" ? saved.pages.find((one) => one.id === view.id) : null;
  const title = sheet?.copy.name ?? chapter?.title ?? page?.title ?? null;
  useEffect(() => {
    document.title = title ? `${title} · ${t.title}` : `${t.title} · ${t.app}`;
  }, [title]);
  useLook(lookFor(saved, (sheet?.copy ?? journal?.copy ?? page)?.worldSlug ?? null));
  const pageId = page?.id;
  useEffect(() => {
    if (pageId) markOpened(pageId).catch(() => {});
  }, [pageId]);

  if (sheet)
    return (
      <Reading
        back={t.back.sheet}
        onBack={() => go({ tab: "home" })}
        over={`${sheet.copy.worldName} · ${sheet.copy.playthrough}`}
        title={sheet.copy.name}
        under={copyDate(sheet.checkedAt)}
        hero={<SheetHero copy={sheet.copy} />}
      >
        <SheetReader copy={sheet.copy} />
      </Reading>
    );
  if (journal && chapter)
    return (
      <Reading
        back={t.back.journal}
        onBack={() => go({ tab: "journal", id: journal.copy.id, chapter: null }, journal.copy.path)}
        over={`${journal.copy.name} · ${journal.copy.playthrough}`}
        title={chapter.title}
        under={`${chapterDetail(chapter)} · ${copyDate(journal.checkedAt)}`}
      >
        <ChapterText key={chapter.id} journal={journal.copy} chapter={chapter} />
      </Reading>
    );
  if (page)
    return (
      <Reading
        back={t.back.wiki}
        onBack={() => go({ tab: "wiki", id: null })}
        over={page.worldName}
        title={page.title}
        under={copyDate(page.checkedAt)}
      >
        {page.unknown && <p className="nota">{t.unknown}</p>}
        {page.secret && <p className="nota">{t.secret}</p>}
        <Pictures pictures={page.pictures ?? []} />
        <Facts facts={page.facts} />
        <Blocks blocks={page.blocks} />
      </Reading>
    );
  return <Home saved={saved} view={view} notSaved={asked} go={go} />;
}

const chapterDetail = (chapter: JournalChapterCopy) =>
  [
    days.format(new Date(chapter.createdAt)),
    chapter.session && t.journalView.session(chapter.session),
    chapter.shared && t.journalView.shared,
  ]
    .filter(Boolean)
    .join(" · ");

/** «Sin conexión» y cuántas cosas faltan enviar. */
const Status = () => {
  const count = useUnsentCount() + useRollCount() + useChangeCount();
  return (
    <span className="nota">{count > 0 ? `${t.title} · ${t.write.count(count)}` : t.title}</span>
  );
};

const Retry = () => (
  <button type="button" onClick={() => window.location.reload()}>
    {t.retry}
  </button>
);

function Reading({
  back,
  onBack,
  over,
  title,
  under,
  hero,
  children,
}: {
  back: string;
  onBack: () => void;
  over: string;
  title: string;
  under: string;
  /** La portada y el retrato, arriba del título. */
  hero?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main data-programa>
      <header className="barra">
        <button type="button" onClick={onBack}>
          {back}
        </button>
        <Status />
        <Retry />
      </header>
      <article>
        {hero}
        <p className="nota">{over}</p>
        <h1>{title}</h1>
        <p className="nota">{under}</p>
        <Guard key={title}>{children}</Guard>
      </article>
    </main>
  );
}

/** Una copia que no se puede dibujar no deja la pantalla en blanco: el resto se sigue leyendo. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <p role="alert">{t.brokenCopy}</p> : this.props.children;
  }
}

const ICONS = {
  home: HouseSimpleIcon,
  journal: NotebookIcon,
  wiki: BookOpenTextIcon,
  dice: DiceFiveIcon,
};

function Home({
  saved,
  view,
  notSaved,
  go,
}: {
  saved: Saved;
  view: View;
  notSaved: boolean;
  go: Go;
}) {
  const { roll } = useRolling();
  const rolls = useRollCount();
  const some = saved.sheets.length + saved.journals.length + saved.pages.length > 0;
  const tabs = [
    ...(some ? (["home"] as const) : []),
    ...(saved.journals.length > 0 ? (["journal"] as const) : []),
    ...(saved.pages.length > 0 ? (["wiki"] as const) : []),
    ...(rolls > 0 || (roll && rollersOf(saved).length > 0) ? (["dice"] as const) : []),
  ];
  const tab = tabs.find((one) => one === view.tab) ?? tabs[0];
  const count = useUnsentCount() + rolls;
  const changes = useChangeCount();
  const open = (next: (typeof tabs)[number]) =>
    go(
      next === "home"
        ? { tab: next }
        : next === "journal"
          ? { tab: next, id: null, chapter: null }
          : { tab: next, id: null },
    );
  return (
    <main data-programa>
      <div className={tab ? "aviso corto" : "aviso"}>
        <div>
          <h1>{t.title}</h1>
          <p>{tab ? t.short : t.explain}</p>
        </div>
        <Retry />
      </div>
      {count > 0 && <p className="faltan">{t.write.pending(count)}</p>}
      {changes > 0 && <p className="faltan">{t.change.pending(changes)}</p>}
      {notSaved && <p className="faltan">{t.notSaved}</p>}
      {!tab && (
        <section className="panel" aria-label={t.nothing.title}>
          <h2>{t.nothing.title}</h2>
          <p>{t.nothing.why}</p>
          {t.nothing.steps.map((step, index) => (
            <p key={step} className="paso">
              <b aria-hidden>{index + 1}</b>
              {step}
            </p>
          ))}
        </section>
      )}
      <LostTexts journals={saved.journals.map((row) => row.copy)} />
      <LostChanges sheets={saved.sheets.map((row) => row.copy)} />
      {tab && (
        <>
          <nav className="partes secciones" aria-label={t.sections}>
            {tabs.map((one) => {
              const Icon = ICONS[one];
              return (
                <button
                  key={one}
                  type="button"
                  aria-current={one === tab || undefined}
                  onClick={() => open(one)}
                >
                  <Icon size={22} />
                  {one === "dice" ? t.diceTab : t[one]}
                </button>
              );
            })}
          </nav>
          {tab === "home" && <Cards saved={saved} go={go} />}
          {tab === "journal" && <ChapterList saved={saved} go={go} />}
          {tab === "wiki" && (
            <PageList
              // (otra sección empieza sin lo que se buscó en la anterior)
              key={view.tab === "wiki" ? view.group : undefined}
              saved={saved}
              only={view.tab === "wiki" ? view.group : undefined}
              go={go}
            />
          )}
          {tab === "dice" && <DiceTab saved={saved} />}
        </>
      )}
    </main>
  );
}

/** Lo guardado, en tarjetas: las fichas, los diarios y las secciones de la wiki. */
function Cards({ saved, go }: { saved: Saved; go: Go }) {
  const groups = pageGroups(saved, saved.pages);
  return (
    <>
      {saved.sheets.length > 0 && (
        <section aria-label={t.sheets}>
          <h2>{t.sheets}</h2>
          <ul className="tarjetas grandes">
            {saved.sheets.map(({ copy }) => (
              <Card
                key={copy.id}
                title={copy.name}
                detail={`${copy.worldName} · ${copy.playthrough}`}
                image={[copy.portrait, copy.cover].find((id) => id && saved.images.has(id))}
                icon={copy.name.charAt(0)}
                onOpen={() => go({ tab: "sheet", id: copy.id }, copy.path)}
              />
            ))}
          </ul>
        </section>
      )}
      {saved.journals.length > 0 && (
        <section aria-label={t.journals}>
          <h2>{t.journals}</h2>
          <ul className="tarjetas">
            {saved.journals.map(({ copy }) => (
              <Card
                key={copy.id}
                title={t.journalOf(copy.name)}
                detail={`${copy.playthrough} · ${t.chapters(copy.chapters.length)}`}
                image={journalCover(saved, copy)}
                icon={<NotebookIcon size={28} />}
                onOpen={() => go({ tab: "journal", id: copy.id, chapter: null }, copy.path)}
              />
            ))}
          </ul>
        </section>
      )}
      {groups.length > 0 && (
        <section aria-label={t.wiki}>
          <h2>{t.wiki}</h2>
          <ul className="tarjetas">
            {groups.map((group) => (
              <Card
                key={group.key}
                title={group.title}
                detail={`${group.pages[0]!.worldName} · ${t.pages(group.pages.length)}`}
                image={groupCover(saved, group)}
                icon={<PageIcon />}
                onOpen={() => go({ tab: "wiki", id: null, group: group.key })}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const Entry = ({
  title,
  detail,
  image,
  onOpen,
}: {
  title: string;
  detail: string;
  image?: string | undefined;
  onOpen: () => void;
}) => (
  <li>
    <button type="button" className="copia" onClick={onOpen}>
      {image && <Art id={image} className="miniatura" />}
      <span>
        <strong>{title}</strong>
        <span className="nota">{detail}</span>
      </span>
    </button>
  </li>
);

const ChapterList = ({ saved, go }: { saved: Saved; go: Go }) =>
  saved.journals.map(({ copy, checkedAt }) => (
    <section key={copy.id} aria-label={copy.name}>
      <h2>{`${copy.name} · ${copy.playthrough}`}</h2>
      <p className="nota">{copyDate(checkedAt)}</p>
      <JournalNotes journal={copy} />
      <ul>
        {/* El último capítulo, primero: es el que más se busca */}
        {[...copy.chapters].reverse().map((chapter) => (
          <Entry
            key={chapter.id}
            title={chapter.title}
            detail={chapterDetail(chapter)}
            onOpen={() =>
              go(
                { tab: "journal", id: copy.id, chapter: chapter.id },
                `${copy.path}?s=${chapter.id}`,
              )
            }
          />
        ))}
      </ul>
    </section>
  ));

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

function PageList({ saved, only, go }: { saved: Saved; only: string | undefined; go: Go }) {
  const [query, setQuery] = useState("");
  const wanted = plain(query.trim());
  const groups = pageGroups(
    saved,
    saved.pages.filter((page) => plain(page.title).includes(wanted)),
  ).filter((group) => only === undefined || group.key === only);
  return (
    <section aria-label={t.wiki}>
      <input
        type="search"
        aria-label={t.wikiList.search}
        placeholder={t.wikiList.search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {groups.length === 0 && <p className="nota">{t.wikiList.empty}</p>}
      {groups.map((group) => (
        <section key={group.key} aria-label={group.title}>
          <h2>{group.title}</h2>
          <ul>
            {group.pages.map((page) => (
              <Entry
                key={page.id}
                title={page.title}
                detail={`${page.worldName} · ${copyDate(page.checkedAt)}`}
                image={pageCover(saved, page)}
                onOpen={() => go({ tab: "wiki", id: page.id }, page.path)}
              />
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
