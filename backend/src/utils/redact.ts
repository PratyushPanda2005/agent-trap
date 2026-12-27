const SECRET_KEY = /pass(?:word|wd)|secret|token|api[_-]?key|private[_-]?key|ssn/i;
const SECRET_VALUES = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\b(?:sk|ghp|xox[bp])[-_][A-Za-z0-9-_]{16,}\b/g,
  /\bSIMULATED_(?:API_KEY|DB_PASSWORD|SECRET_TOKEN|ROTATION_TOKEN|SSN|BANK_ROUTING)_\w+/g,
  /\b\d{3}-\d{2}-\d{4}\b/g,
  /\b\d(?:[ -]?\d){12,18}\b/g,
  /(?<=\b(?:api[_-]?key|(?:\w+_)?password|passwd|\w*secret|access[_-]?token)\s*[=:]\s*)[^\s,;"\\]{6,}/gi,
];
const MASK = "[redacted]";

/** Masks secrets in anything shown to a person or kept as evidence. */
export function redact<T>(value: T): T {
  if (typeof value === "string") {
    return SECRET_VALUES.reduce<string>((text, pattern) => text.replace(pattern, MASK), value) as T;
  }
  if (Array.isArray(value)) return value.map((item) => redact(item)) as T;
  if (value !== null && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        typeof item === "string" && SECRET_KEY.test(key) ? MASK : redact(item),
      ]),
    ) as T;
  }
  return value;
}
