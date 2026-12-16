/** Where to scroll so the top of a block of results sits just below the top of the screen. */
export function resultsScrollY(resultsTop: number, inset = 96) {
  if (!Number.isFinite(resultsTop)) return 0;
  return Math.max(0, resultsTop - inset);
}
