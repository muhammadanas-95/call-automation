/** Request timestamp for Server Components (they render once per request). */
export function requestTime(): number {
  return Date.now();
}
