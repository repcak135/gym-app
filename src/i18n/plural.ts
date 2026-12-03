/** Polish plural form for n: 1 trening, 2 treningi, 5 treningów (fractions take `few`, as before). */
export function pluralPl(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const l = n % 10;
  const l2 = n % 100;
  return l >= 2 && l <= 4 && !(l2 >= 12 && l2 <= 14) ? few : many;
}

/** English plural form for n: 1 workout, 0/2/1.5 workouts. */
export function pluralEn(n: number, one: string, other: string): string {
  return n === 1 ? one : other;
}
