export const lengths = { ft: 1, m: 1 / 0.3048, yd: 3, cm: 1 / 30.48, in: 1 / 12, mm: 1 / 304.8 }
export const areas = {
  'sq ft': 1,
  vaar: 9,
  'sq m': 1 / 0.3048 ** 2,
  'sq yd': 9,
  acre: 43560,
  ha: 10000 / 0.3048 ** 2,
  guntha: 1089,
  cent: 435.6,
  are: 100 / 0.3048 ** 2,
}
export type Preferences = {
  length: keyof typeof lengths
  area: keyof typeof areas
  custom: string
  factor: number
}
export const defaults: Preferences = { length: 'ft', area: 'sq ft', custom: 'Local', factor: 1 }
export function units(p: Preferences & { local?: boolean }) {
  const L = lengths[p.length],
    A = p.local ? p.factor : areas[p.area]
  const a = p.local ? p.custom : p.area,
    l = p.length
  const format = (n: number, f: number) =>
    Number(n / f).toLocaleString('en-US', { maximumFractionDigits: f > 4000 ? 5 : f > 100 ? 4 : 2 })
  const length = (n: number) => format(n, L),
    area = (n: number) => format(n, A)
  return {
    L,
    A,
    a,
    l,
    area,
    length,
    measure: (x: number) => length(x) + ' ' + l,
    space: (x: number) => area(x) + ' ' + a,
    size: (w: number, d: number) => length(w) + ' × ' + length(d) + ' ' + l,
  }
}
export type Units = ReturnType<typeof units>
export function solveDepth(total: number, width: number, factor: number) {
  return width > 0 ? (total * factor) / width : 0
}
export const precise = (n: number) => +n.toPrecision(10)
