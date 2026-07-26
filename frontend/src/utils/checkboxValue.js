// Coerces a cell value into a real boolean, handling all the forms a checkbox
// value might arrive in: actual booleans, "true"/"false" strings, "yes"/"no"
// strings (common from Notion CSV exports), "1"/"0", and numbers.
export function toCheckboxBool(value) {
  if (typeof value === 'boolean') return value;
  if (value === null || value === undefined || value === '') return false;
  const normalized = String(value).trim().toLowerCase();
  return normalized === 'true' || normalized === 'yes' || normalized === '1' || normalized === 'checked';
}
