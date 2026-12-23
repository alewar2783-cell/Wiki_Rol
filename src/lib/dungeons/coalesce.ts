// Junta pedidos seguidos en una sola lectura: espera `waitMs` desde el primero, nunca corre dos a la vez y, si llegan
// más mientras una corre, hace UNA más al terminar. La espera no se reinicia con cada pedido: una ráfaga larga no la
// posterga para siempre.
export function coalesce(run: () => Promise<void>, waitMs: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false;
  let again = false;
  let stopped = false;

  const go = async () => {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        await run();
      } while (again && !stopped);
    } finally {
      running = false;
    }
  };

  return {
    ask() {
      if (timer !== null || stopped) return;
      timer = setTimeout(() => {
        timer = null;
        void go();
      }, waitMs);
    },
    stop() {
      stopped = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}
