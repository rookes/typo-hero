/** Numbers as the lab writes them. */
const tidy = (n: number) => Math.round(n * 100) / 100 || 0;

export const plain = (n: number): string => String(tidy(n)).replace("-", "−");
export const signed = (n: number): string => (tidy(n) < 0 ? plain(n) : `+${plain(n)}`);

/** A chance, precise enough to tell small ones from none. */
export function percent(chance: number): string {
  const value = chance * 100;
  if (!value) return "0%";
  if (value < 0.1) return "<0.1%";
  return `${value.toFixed(value < 10 ? 1 : 0)}%`;
}
