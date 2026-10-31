// El panel de dados avisa cuándo se abre o se cierra, y en qué modo, para que la barra de abajo
// del móvil marque "Dados" o "Registro".
export const DICE_PANEL_EVENT = "wiki:dice-panel";

/** "dice": la bandeja para tirar; "log": solo el registro de tiradas. */
export type PanelMode = "dice" | "log";

export type DicePanelState = { open: boolean; mode: PanelMode };
