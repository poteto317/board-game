declare const __BANBIYORI_ENABLE_UNO__: boolean | undefined

export function isUnoEnabled(): boolean {
  if (typeof __BANBIYORI_ENABLE_UNO__ === 'boolean') return __BANBIYORI_ENABLE_UNO__
  return typeof process !== 'undefined' && process.env?.BANBIYORI_ENABLE_UNO === '1'
}
