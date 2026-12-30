"use client";

import { useState } from "react";
import {
  type Kind,
  type Picks,
  resolveChest,
  rollFor,
  type RollId,
  type Rolls,
  rollOne,
} from "@/engines/loot/chest";
import { chestText } from "@/lib/loot/summary";
import type { ChestMember } from "@/server/queries/loot";
import { type ChestSettings, ChestView } from "./chest-view";

/** La pantalla del cofre. Nada se guarda ni se manda: al salir se pierde, y ningún jugador se entera. */
export function ChestScreen({ party }: { party: ChestMember[] }) {
  const [settings, setSettings] = useState<ChestSettings>({
    member: "",
    luck: 0,
    relicUnlocked: false,
    rollForPlayer: false,
  });
  const [rolls, setRolls] = useState<Rolls>({});
  const [picks, setPicks] = useState<Picks>({});
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  /** Cuánta suerte restar, si el GM cambió lo calculado. */
  const [cost, setCost] = useState<number | null>(null);
  const chest = resolveChest({
    rolls,
    picks,
    luck: settings.luck,
    relicUnlocked: settings.relicUnlocked,
  });
  const name = party.find((one) => one.id === settings.member)?.name ?? null;

  /** Una tirada nueva le gana a lo que se había elegido a mano. */
  const setRoll = (id: RollId, roll: number | null) => {
    setRolls((now) => ({ ...now, [id]: roll ?? undefined }));
    setPicks((now) => {
      const next = { ...now, options: { ...now.options, [id]: undefined } };
      if (id === "goldGm" || id === "goldPlayer") next.coin = undefined;
      if (id.startsWith("weaponPoli")) next.poli = { ...next.poli, weapon: undefined };
      if (id.startsWith("armorPoli")) next.poli = { ...next.poli, armor: undefined };
      if (id === "value" || id === "luck" || id.startsWith("kind")) next.kinds = undefined;
      return next;
    });
  };

  return (
    <ChestView
      party={party}
      settings={settings}
      rolls={rolls}
      chest={chest}
      pickedKinds={picks.kinds !== undefined}
      copy={copy}
      onSettings={(patch) => {
        const member = patch.member && party.find((one) => one.id === patch.member);
        // Otro personaje trae su suerte, y de su reliquia creada todavía no se sabe nada
        const own =
          patch.member === undefined
            ? {}
            : { luck: member ? member.luck : 0, relicUnlocked: false };
        setSettings((now) => ({ ...now, ...own, ...patch }));
      }}
      onOpen={() => {
        setRolls(rollFor(settings.rollForPlayer ? "both" : "gm"));
        setPicks({});
        setCost(null);
        setCopy("idle");
      }}
      onRoll={setRoll}
      onReroll={(id) => setRoll(id, rollOne(id, rolls))}
      onKinds={(kinds: Kind[] | null) =>
        setPicks((now) => ({ ...now, kinds: kinds?.length ? kinds : undefined }))
      }
      onPick={(id, option) =>
        setPicks((now) => ({
          ...now,
          options: { ...now.options, [id]: option },
          kinds: id === "luck" ? undefined : now.kinds,
        }))
      }
      onCoin={(coin) => setPicks((now) => ({ ...now, coin }))}
      onPoli={(kind, poli) => setPicks((now) => ({ ...now, poli: { ...now.poli, [kind]: poli } }))}
      cost={cost}
      onCost={setCost}
      onCopy={() =>
        void navigator.clipboard
          .writeText(
            chestText(chest, name, { before: settings.luck, cost: cost ?? chest.luckCost }),
          )
          .then(
            () => setCopy("copied"),
            () => setCopy("failed"),
          )
      }
    />
  );
}
