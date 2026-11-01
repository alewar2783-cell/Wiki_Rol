/**
 * Cuánto se usa y cuánto se recibe al convertir monedas. Con BigInt, porque los valores llegan a
 * 1.000.000.000.000 y sus productos ya no entran en un número común.
 */
export function coinConversion(
  amount: number,
  fromValue: number,
  toValue: number,
): { used: number; received: number } {
  if (![amount, fromValue, toValue].every(Number.isSafeInteger) || fromValue < 1 || toValue < 1) {
    return { used: 0, received: 0 };
  }
  const from = BigInt(fromValue);
  const to = BigInt(toValue);
  const received = (BigInt(amount) * from) / to;
  const used = (received * to + from - BigInt(1)) / from;
  return { used: Number(used), received: Number(received) };
}
