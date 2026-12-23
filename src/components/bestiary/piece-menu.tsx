"use client";

import { CopyIcon } from "@/components/icons/copy";
import { DotsThreeIcon } from "@/components/icons/dots-three";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { TrashIcon } from "@/components/icons/trash";
import { Menu, MenuOption } from "@/components/shell/ui";
import { esBestiary } from "@/i18n/bestiary";
import type { Piece } from "@/lib/bestiary/types";
import { useBestiary } from "./store";

const t = esBestiary;

/** Los tres puntitos de una pieza. */
export function PieceMenu({ piece, up }: { piece: Piece; up?: boolean }) {
  const store = useBestiary();
  return (
    <Menu
      label={t.moreFor(piece.name)}
      trigger={<DotsThreeIcon size={20} />}
      align="right"
      up={up ?? false}
    >
      <MenuOption icon={PencilSimpleIcon} onClick={() => store.editPiece(piece)}>
        {t.pieces.edit}
      </MenuOption>
      <MenuOption icon={CopyIcon} onClick={() => store.duplicatePiece(piece)}>
        {t.pieces.duplicate}
      </MenuOption>
      {piece.kind !== "type" && piece.kind !== "group" && (
        <MenuOption
          icon={piece.hidden ? EyeIcon : EyeSlashIcon}
          onClick={() => store.flagPiece(piece, { hidden: !piece.hidden })}
        >
          {piece.hidden ? t.pieces.show : t.pieces.hide}
        </MenuOption>
      )}
      <MenuOption icon={TrashIcon} onClick={() => store.askRemove(piece)}>
        {t.pieces.delete}
      </MenuOption>
    </Menu>
  );
}
