/** Un atributo se tira con su modificador, si la ficha lo tiene (STR 16 → 1d20 + 3). */
export function attributeRoll(key: string, fields: readonly { key: string }[]): string {
  const modifier = `mod_${key}`;
  return `1d20 + @${fields.some((other) => other.key === modifier) ? modifier : key}`;
}
