// Textos de ordenar la ficha a mano: arrastrar, mover de a un lugar y volver al orden original.

export const sheetOrder = {
  move: (label: string, place: number, total: number) => `Mover ${label}, ${place} de ${total}`,
  moveHint: "Arrastra para mover. Con un toque aparecen las flechas.",
  before: (label: string) => `Poner antes ${label}`,
  after: (label: string) => `Poner después ${label}`,
  reset: "Volver al orden original",
  resetSheet: "Volver al orden original de datos y módulos",
  resetConfirm: "Se pierde el orden que armaste acá. No se borra ningún dato.",
  hideCard: (label: string) => `Sacar ${label} del Resumen`,
  emptySummary: "Sacaste todo del Resumen. Con «Editar» puedes volver a mostrarlo.",
  mine: "Mi orden",
};
