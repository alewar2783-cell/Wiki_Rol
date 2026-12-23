"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { PlusIcon } from "@/components/icons/plus";
import { XIcon } from "@/components/icons/x";
import { IconButton, Menu, MenuOption } from "@/components/shell/ui";
import { esBestiary } from "@/i18n/bestiary";
import { BuilderView } from "./builder-view";
import { PlaceDialog, RemoveDialog, SimulateDialog } from "./dialogs";
import { GalleryView } from "./gallery-view";
import { KIND_PIECE_ICONS } from "./piece-icon";
import { PieceEditor } from "./piece-editor";
import { PiecesView, tabClass, tabRow } from "./pieces-view";
import { SavedView } from "./saved-view";
import {
  BestiaryProvider,
  type BestiaryProps,
  type BestiaryStore,
  type Notice,
  useBestiaryStore,
} from "./store";

const t = esBestiary;
const NOTICE_MS = 8000;

/** Bestiario por piezas: la galería, el armador, lo guardado y las piezas. Solo del GM. */
export function Bestiary(props: BestiaryProps) {
  const store = useBestiaryStore(props);
  const { view, editor, dialog, notice } = store;
  const top = useRef<HTMLDivElement>(null);
  const shown = useRef(view);
  // Cambiar de parte empieza arriba (el que se desliza es el panel, no la ventana)
  useEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    top.current?.scrollIntoView({ block: "start" });
  }, [view]);

  return (
    <BestiaryProvider value={store}>
      <div ref={top} className="flex flex-col gap-3">
        <Header store={store} />
        {view === "gallery" && <GalleryView />}
        {view === "build" && <BuilderView />}
        {view === "saved" && <SavedView />}
        {view === "pieces" && <PiecesView />}
      </div>
      {editor && <PieceEditor key={editor.key} request={editor} />}
      {dialog?.kind === "remove" && (
        <RemoveDialog piece={dialog.piece} returnTo={dialog.returnTo} />
      )}
      {dialog?.kind === "simulate" && (
        <SimulateDialog items={dialog.items} returnTo={dialog.returnTo} />
      )}
      {dialog?.kind === "place" && <PlaceDialog items={dialog.items} returnTo={dialog.returnTo} />}
      {notice && <Toast key={notice.id} notice={notice} onClose={store.dismissNotice} />}
    </BestiaryProvider>
  );
}

const CREATE = ["species", "modifier", "gear", "ability", "type"] as const;

function Header({ store }: { store: BestiaryStore }) {
  const { view, go, createPiece } = store;
  const tabs = [
    ["gallery", t.gallery],
    ["saved", t.savedTab],
    ["pieces", t.piecesTab],
  ] as const;
  return (
    <header className="pane-lg:flex-nowrap flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <div className="flex min-w-0 flex-1 items-center gap-2 pane-lg:flex-none">
        <span className="text-wiki-muted pane-md:inline-flex hidden items-center gap-1.5 text-sm">
          {t.world}
          <CaretRightIcon size={12} />
        </span>
        <h1 className="text-2xl font-bold">{t.title}</h1>
        <span
          title={t.gmOnlyHint}
          className="border-wiki-gm-line bg-wiki-gm-tint text-wiki-gm inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-dashed px-2 text-xs font-bold"
        >
          <EyeSlashIcon size={14} />
          {t.gmOnly}
        </span>
      </div>
      <div
        role="group"
        aria-label={t.views}
        className={`${tabRow} pane-lg:order-none pane-lg:w-auto pane-lg:flex-1 order-last w-[calc(100%+2rem)]`}
      >
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key || (key === "gallery" && view === "build")}
            onClick={() => go(key)}
            className={tabClass}
          >
            {label}
          </button>
        ))}
      </div>
      <Menu
        label={t.create}
        align="right"
        triggerClass="btn"
        trigger={
          <>
            <PlusIcon size={16} />
            {t.create}
          </>
        }
      >
        {CREATE.map((kind) => (
          <MenuOption key={kind} icon={KIND_PIECE_ICONS[kind]} onClick={() => createPiece(kind)}>
            {t.createMenu[kind]}
          </MenuOption>
        ))}
      </Menu>
    </header>
  );
}

function Toast({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const timer = setInterval(() => {
      // Con el puntero o el foco encima no se va
      if (!box.current?.matches(":hover, :focus-within")) close.current();
    }, NOTICE_MS);
    return () => clearInterval(timer);
  }, []);
  // En celular arriba y en PC abajo a la izquierda: nunca encima de los botones del resultado
  return createPortal(
    <div
      ref={box}
      role="status"
      className="wiki-float text-wiki-text bg-wiki-canvas fixed top-3 left-1/2 z-[60] flex w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-2 py-1.5 pr-1.5 pl-3.5 text-[15px] md:top-auto md:bottom-6 md:left-6 md:max-w-md md:translate-x-0"
    >
      <span>{notice.text}</span>
      {notice.action && (
        <button
          type="button"
          className="btn btn-sm shrink-0"
          onClick={() => {
            onClose();
            notice.action?.run();
          }}
        >
          {notice.action.label}
        </button>
      )}
      <IconButton icon={XIcon} label={t.close} iconSize={16} onClick={onClose} />
    </div>,
    document.body,
  );
}
