// Volvió internet: se abre la página de verdad, y la app comprueba si lo guardado sigue valiendo. El aviso «online» puede
// llegar antes de que la red funcione y no se repite: primero se prueba, y si falla se vuelve a probar más tarde. Si no, la
// persona quedaría leyendo, con internet, una copia de algo que quizá ya no puede ver.
const RETRIES_MS = [3_000, 20_000, 60_000]; // el último se repite

export function watchConnection() {
  let timer: number | undefined;
  const later = (attempt: number) => {
    window.clearTimeout(timer);
    if (!navigator.onLine) return; // sin red: ya va a avisar «online»
    const wait = RETRIES_MS[Math.min(attempt, RETRIES_MS.length - 1)];
    timer = window.setTimeout(() => void attemptNow(attempt + 1), wait);
  };
  const attemptNow = async (attempt: number) => {
    window.clearTimeout(timer);
    const back = await fetch("/sin-conexion/version.js", { method: "HEAD", cache: "no-store" })
      .then((response) => response.ok)
      .catch(() => false);
    if (back) window.location.reload();
    else later(attempt);
  };
  window.addEventListener("online", () => void attemptNow(0));
  later(0); // esta pantalla también aparece si el dispositivo cree tener red pero el pedido falló
}
