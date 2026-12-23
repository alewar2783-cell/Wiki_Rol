"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { ArrowUUpLeftIcon } from "@/components/icons/arrow-u-up-left";
import { FlameIcon } from "@/components/icons/flame";
import { PercentIcon } from "@/components/icons/percent";
import { esRoulette } from "@/i18n/roulette";
import {
  DEFAULT_ODDS,
  type DeskAction,
  type GameSkill,
  type LastDraw,
  lastOutcome,
  nextEligibleRanks,
  type Outcome,
  type PublicSkill,
  RANKS,
  type RouletteState,
  skillsOf,
} from "@/lib/roulette";
import {
  actOnRoulette,
  fetchRoulette,
  loadRouletteSkills,
  removeRouletteGame,
} from "@/server/actions/roulette";
import type { RouletteDesk, RouletteRead } from "@/server/queries/roulette";
import { CatalogTab } from "./catalog-tab";
import { ForgeSheet } from "./forge-sheet";
import { findMode, MODES } from "./modes/registry";
import { OddsSheet } from "./odds-sheet";
import "./roulette.css";
import { Sheet } from "./sheet";
import { SkillCard } from "./skill-card";
import { SkillRow } from "./skill-row";
import { PityMeter, PoolSummary } from "./status-panels";
import { useLiveRow } from "./use-live-row";

const t = esRoulette;
const TABS = ["draw", "given", "catalog"] as const;
const heading = "text-sm font-bold";
const segment =
  "min-h-11 flex-1 rounded-lg px-3 text-sm font-bold md:min-h-9 aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text text-wiki-muted disabled:opacity-50";

/** Una tirada que se está mostrando. `before`: la bolsa como estaba; se ve así hasta que se revela. */
type Rolling = { last: LastDraw; before: RouletteState; revealed: boolean };

/** La pantalla del GM: tirar o dar el turno, lo que ya salió y el catálogo. */
export function RouletteDeskScreen({ worldSlug, desk }: { worldSlug: string; desk: RouletteDesk }) {
  const { playthrough, party } = desk;
  const [catalog, setCatalog] = useState(desk.catalog);
  const [read, setRead] = useState(desk.read);
  const current = useRef(desk.read);
  const [rolling, setRolling] = useState<Rolling | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("draw");
  const [target, setTarget] = useState(
    desk.read.state.turn?.participation ?? party.find((one) => one.active)?.id ?? null,
  );
  const [byPlayer, setByPlayer] = useState(true);
  const [off, setOff] = useState<string[]>([]); // juegos destildados: uno nuevo entra solo
  const [mode, setMode] = useState(desk.read.state.turn?.mode ?? "wheel");
  const [count, setCount] = useState(3);
  const [sheet, setSheet] = useState<"forge" | "odds" | null>(null);
  const [detail, setDetail] = useState<GameSkill | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  /** Pasa a lo último guardado. Si hay una tirada nueva, primero se la ve girar. */
  const show = useCallback((next: RouletteRead) => {
    const before = current.current;
    if (next.version <= before.version) return; // una respuesta vieja
    current.current = next;
    setRead(next);
    const { last } = next.state;
    if (last && last.entryId !== before.state.last?.entryId) {
      // Una carta elegida ya se dio vuelta: va directo a la tarjeta
      const revealed = last.mode === "draft" && last.kind !== "sacrifice";
      setRolling({ last, before: before.state, revealed });
    }
  }, []);
  const reload = useCallback(() => {
    void fetchRoulette({ worldSlug, playthroughId: playthrough.id })
      .then((fresh) => fresh && show(fresh))
      .catch(() => setMessage(t.errors.stale));
  }, [playthrough.id, show, worldSlug]);
  useLiveRow("roulette_states", "playthrough_id", playthrough.id, reload);

  const locked = async (run: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setMessage(null);
    await run().catch(() => setMessage(t.errors.generic));
    working.current = false;
    setBusy(false);
  };
  const send = (action: DeskAction) =>
    locked(async () => {
      const done = await actOnRoulette({
        worldSlug,
        playthroughId: playthrough.id,
        version: current.current.version,
        action: action as Parameters<typeof actOnRoulette>[0]["action"],
      });
      if (done.read) show(done.read);
      if (done.error) setMessage(done.error);
    });

  const spinning = rolling && !rolling.revealed ? rolling : null;
  // Hasta que se revela, nada en la pantalla cuenta qué salió
  const state = spinning ? spinning.before : read.state;
  const turn = read.state.turn;
  const session = state.session;
  const member = (id: string | null) => party.find((one) => one.id === id);
  const nameOf = (id: string | null) => member(id)?.name ?? null;
  const forWhom = turn ? turn.participation : target;
  const who = member(forWhom);
  const playerDraws = turn ? turn.by === "player" : byPlayer && !!who?.hasPlayer;
  const shownMode = spinning?.last.mode ?? turn?.mode ?? mode;
  const Mode = findMode(shownMode).Component;
  const fixed = busy || !!spinning || !!turn;

  const games = useMemo(() => {
    const counts = new Map<string, number>();
    for (const skill of catalog) counts.set(skill.game, (counts.get(skill.game) ?? 0) + 1);
    return [...counts];
  }, [catalog]);
  const chosen = games.map(([game]) => game).filter((game) => !off.includes(game));
  const bag = catalog.filter((skill) => chosen.includes(skill.game));
  const settings = { participation: forWhom, games: chosen, mode: mode as "wheel" };

  const outcome = useMemo(
    () => spinning && lastOutcome(catalog, spinning.before, spinning.last),
    [catalog, spinning],
  );
  const offer = useMemo<Outcome[] | null>(
    () =>
      turn?.by === "gm"
        ? turn.options.flatMap(({ last }) => lastOutcome(catalog, read.state, last) ?? [])
        : null,
    [catalog, read.state, turn],
  );
  const reveal = useCallback(
    () => setRolling((now) => (now ? { ...now, revealed: true } : now)),
    [],
  );
  const result = rolling?.revealed
    ? catalog.find((skill) => skill.id === rolling.last.key)
    : undefined;
  const resultOwner = member(rolling?.last.participation ?? null);
  const given = catalog.filter((skill) => session.out[skill.id]?.reason === "drawn").length;

  const load = (file: File) =>
    locked(async () => {
      let skills: unknown;
      try {
        skills = JSON.parse(await file.text());
      } catch {
        skills = null; // no es JSON
      }
      if (!Array.isArray(skills)) return setMessage(t.errors.file);
      if (skills.length > 5000) return setMessage(t.errors.tooMany);
      const game = file.name.replace(/\.json$/i, "").slice(0, 80);
      const done = await loadRouletteSkills({ worldSlug, game, skills });
      if (!done.ok) return setMessage(done.error);
      setCatalog(done.catalog);
      setMessage(t.catalog.loaded(done.count, game));
    });
  const remove = (game: string) =>
    locked(async () => {
      const done = await removeRouletteGame({ worldSlug, game });
      if (!done.ok) return setMessage(done.error);
      setCatalog(done.catalog);
    });

  return (
    <div className="roulette flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-2xl font-bold">{t.title}</h1>
        <div
          role="group"
          aria-label={t.views}
          className="border-wiki-glass-line mr-auto flex gap-1 rounded-xl border p-1 max-md:order-last max-md:w-full"
        >
          {TABS.map((one) => (
            <button
              key={one}
              type="button"
              aria-pressed={tab === one}
              onClick={() => setTab(one)}
              className={segment}
            >
              {t.tabs[one]}
              {one !== "draw" && (
                <span className="text-wiki-muted ml-1.5 font-normal tabular-nums">
                  {one === "given" ? given : catalog.length}
                </span>
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn"
          disabled={fixed || catalog.length === 0}
          onClick={() => setSheet("forge")}
        >
          <FlameIcon size={16} />
          {t.forge.title}
        </button>
        <button type="button" className="btn" disabled={fixed} onClick={() => setSheet("odds")}>
          <PercentIcon size={16} />
          {t.odds.title}
        </button>
      </div>
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>

      {tab === "draw" && catalog.length > 0 && (
        <div className="pane-lg:grid-cols-[18rem_minmax(0,1fr)] grid grid-cols-[minmax(0,1fr)] items-start gap-2">
          {/* En el celular: para quién y quién tira, la mesa, y al final los juegos y la bolsa */}
          <section
            aria-label={t.options}
            className="md:wiki-glass flex flex-col gap-5 max-md:contents md:p-4"
          >
            <div className="flex flex-col gap-2 max-md:order-1 max-md:px-1">
              <h2 className={heading}>{t.forWhom}</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1.5">
                {[...party.filter((one) => one.active), null].map((one) => (
                  <button
                    key={one?.id ?? "nobody"}
                    type="button"
                    aria-pressed={forWhom === (one?.id ?? null)}
                    disabled={fixed}
                    onClick={() => setTarget(one?.id ?? null)}
                    className="border-wiki-glass-line aria-pressed:border-wiki-accent aria-pressed:bg-wiki-accent-tint text-wiki-soft aria-pressed:text-wiki-text flex min-w-0 flex-col items-center gap-1 rounded-xl border px-1 py-2 text-xs font-bold disabled:opacity-60"
                  >
                    <span className="bg-wiki-selected grid size-8 place-items-center rounded-full text-sm">
                      {one ? [...one.name][0] : "–"}
                    </span>
                    <span className="w-full truncate">{one?.name ?? t.nobody}</span>
                  </button>
                ))}
              </div>
            </div>
            {who?.hasPlayer && (
              <div className="flex flex-col gap-2 max-md:order-1 max-md:px-1">
                <h2 className={heading}>{t.whoDraws}</h2>
                <div
                  role="group"
                  aria-label={t.whoDraws}
                  className="border-wiki-glass-line flex gap-1 rounded-xl border p-1"
                >
                  {[true, false].map((one) => (
                    <button
                      key={String(one)}
                      type="button"
                      aria-pressed={playerDraws === one}
                      disabled={fixed}
                      onClick={() => setByPlayer(one)}
                      className={`${segment} min-w-0 truncate`}
                    >
                      {one ? who.name : t.me}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-1 max-md:order-3 max-md:px-1">
              <h2 className={heading}>{t.fromGames}</h2>
              {games.map(([game, total]) => (
                <label
                  key={game}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold md:min-h-9"
                >
                  <input
                    type="checkbox"
                    checked={!off.includes(game)}
                    disabled={fixed}
                    onChange={() =>
                      setOff((now) =>
                        now.includes(game) ? now.filter((one) => one !== game) : [...now, game],
                      )
                    }
                    className="accent-wiki-accent size-4.5"
                  />
                  <span className="min-w-0 flex-1 truncate">{game}</span>
                  <small className="text-wiki-muted tabular-nums">{total}</small>
                </label>
              ))}
            </div>
            <div className="max-md:order-3 max-md:px-1">
              <PoolSummary catalog={bag} session={session} />
            </div>
          </section>

          <section className="wiki-glass flex min-w-0 flex-col gap-3 p-3 max-md:order-2">
            <div
              role="group"
              aria-label={t.modesLabel}
              className="border-wiki-glass-line mx-auto flex w-full max-w-xl gap-1 rounded-xl border p-1"
            >
              {MODES.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={shownMode === id}
                  disabled={fixed}
                  onClick={() => setMode(id)}
                  className={`${segment} flex min-w-0 items-center justify-center gap-1.5 px-1! max-md:min-h-13 max-md:flex-col max-md:gap-0.5 max-md:text-[11px]`}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </div>
            <PityMeter
              pity={session.pity}
              every={state.odds.pityEvery}
              specialRanks={RANKS.filter((rank) => (state.odds.tables.pity[rank] ?? 0) > 0)}
            />
            <div
              inert={playerDraws || busy}
              className={`flex min-h-85 items-center justify-center *:w-full ${playerDraws && !spinning ? "opacity-60" : ""}`}
            >
              <Mode
                key={`${shownMode}:${outcome?.entryId ?? ""}:${turn ? "turn" : ""}`}
                outcome={outcome}
                eligibleRanks={
                  outcome?.eligibleRanks ?? nextEligibleRanks(session, { odds: state.odds })
                }
                onDraw={() => void send({ type: "draw", ...settings })}
                onRevealed={reveal}
                draft={{
                  count: turn && playerDraws ? turn.options.length : count,
                  onCountChange: setCount,
                  offer,
                  onDeal: () => void send({ type: "deal", count, ...settings }),
                  onChoose: (one) =>
                    void send({
                      type: "choose",
                      index:
                        turn?.options.findIndex(({ last }) => last.entryId === one.entryId) ?? 0,
                    }),
                }}
              />
            </div>
            {!spinning && (turn || playerDraws) && (
              <div className="flex flex-wrap items-center justify-center gap-3">
                {turn ? (
                  <>
                    {turn.by === "player" && (
                      <span className="text-wiki-muted">{t.waiting(who?.name ?? "")}</span>
                    )}
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => void send({ type: "cancel" })}
                    >
                      {t.cancel}
                    </button>
                  </>
                ) : (
                  who && (
                    <button
                      type="button"
                      className="btn btn-primary btn-lg"
                      disabled={busy || bag.length === 0}
                      onClick={() =>
                        void send({
                          type: "grant",
                          ...settings,
                          participation: who.id,
                          count: mode === "draft" ? count : null,
                        })
                      }
                    >
                      {t.letDraw(who.name)}
                    </button>
                  )
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "given" && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] items-start gap-2">
          {[...party, null].map((one) => {
            const skills = skillsOf(catalog, state, one?.id ?? null);
            if (skills.length === 0 && !one?.active) return null;
            return (
              <section key={one?.id ?? "nobody"} className="wiki-glass p-4">
                <h2 className="text-lg font-bold">{one?.name ?? t.noOwner}</h2>
                {skills.length === 0 ? (
                  <p className="text-wiki-muted text-sm">{t.none}</p>
                ) : (
                  <ul className="divide-wiki-line divide-y">
                    {skills.map((skill) => (
                      <SkillRow
                        key={skill.id}
                        skill={skill}
                        note={skill.game}
                        onOpen={() => setDetail(skill)}
                        action={
                          <button
                            type="button"
                            className="btn btn-sm min-h-11 md:min-h-0"
                            disabled={fixed}
                            onClick={() => void send({ type: "restore", key: skill.id })}
                          >
                            <ArrowUUpLeftIcon size={14} />
                            {t.restore}
                          </button>
                        }
                      />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {(tab === "catalog" || (tab === "draw" && catalog.length === 0)) && (
        <CatalogTab
          catalog={catalog}
          state={state}
          nameOf={nameOf}
          busy={fixed}
          onOpen={setDetail}
          onToggle={(key) => void send({ type: "toggle", key })}
          onLoad={(file) => void load(file)}
          onRemove={(game) => void remove(game)}
        />
      )}

      {sheet === "forge" && (
        <ForgeSheet
          owner={nameOf(target)}
          catalog={skillsOf(catalog, state, target)}
          session={session}
          odds={state.odds}
          onConfirm={(keys) => {
            setSheet(null);
            setTab("draw");
            void send({ type: "forge", keys, participation: target, mode: mode as "wheel" });
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "odds" && (
        <OddsSheet
          odds={state.odds}
          isCustom={JSON.stringify(state.odds) !== JSON.stringify(DEFAULT_ODDS)}
          onSave={(odds) => void send({ type: "odds", odds })}
          onRestoreDefault={() => void send({ type: "odds", odds: DEFAULT_ODDS })}
          onClose={() => setSheet(null)}
        />
      )}
      {detail && (
        <CardDialog skill={detail} onClose={() => setDetail(null)}>
          <button
            type="button"
            className="btn btn-primary btn-lg w-full"
            onClick={() => setDetail(null)}
          >
            {t.close}
          </button>
        </CardDialog>
      )}
      {rolling && result && (
        <CardDialog skill={result} last={rolling.last} onClose={() => setRolling(null)}>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-lg flex-1"
              onClick={() => {
                setRolling(null);
                void send({ type: "restore", key: result.id });
              }}
            >
              {t.giveBack}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-lg flex-1"
              onClick={() => setRolling(null)}
            >
              {!resultOwner
                ? t.done
                : resultOwner.hasSheet
                  ? t.sheetNote(resultOwner.name)
                  : t.noSheet(resultOwner.name)}
            </button>
          </div>
        </CardDialog>
      )}
    </div>
  );
}

const CardDialog = ({
  skill,
  last,
  onClose,
  children,
}: {
  skill: PublicSkill;
  last?: LastDraw;
  onClose: () => void;
  children: React.ReactNode;
}) => (
  <Sheet variant="card" title={skill.name} onClose={onClose} footer={children}>
    <SkillCard skill={skill} {...(last ? { kind: last.kind, rolledRank: last.rolledRank } : {})} />
  </Sheet>
);
