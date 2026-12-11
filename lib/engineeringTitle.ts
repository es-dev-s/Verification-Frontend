/** Verify details checkbox. A saved "no" stays off; an empty answer follows the title rule. */
export function engineeringCheckboxChecked(
  stored: boolean | null,
  titleNamesEngineering: boolean,
  opts?: { businessField?: boolean },
): boolean {
  if (stored === true) return true;
  if (stored === false) return false;
  if (opts?.businessField) return false;
  return titleNamesEngineering;
}
