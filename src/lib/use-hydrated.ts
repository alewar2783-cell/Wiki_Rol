import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * false mientras React "hidrata" lo que dibujó el servidor; true para todo lo que se monta
 * después en el navegador. Sirve para hacer en el cliente cosas que el servidor no puede
 * (sin que la primera pintura difiera de la del servidor).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
