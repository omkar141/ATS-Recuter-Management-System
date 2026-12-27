export function isoDate(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "string" && value.length >= 10) return value.slice(0, 10);
  return value;
}

export function isoDateTime(value) {
  if (value instanceof Date) return value.toISOString();
  return value;
}

export function localDateTime(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 16);
  if (typeof value === "string" && value.length >= 16) return value.slice(0, 16).replace(" ", "T");
  return value;
}
