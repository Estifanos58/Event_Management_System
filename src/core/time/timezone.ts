const WALL_CLOCK_DATETIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const HAS_TIMEZONE_SUFFIX_PATTERN = /(Z|[+-]\d{2}:\d{2})$/i;

export function isValidIanaTimezone(timeZone: string | null | undefined): boolean {
  const trimmed = timeZone?.trim();
  if (!trimmed) {
    return false;
  }

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function resolveSafeTimezone(timeZone?: string | null): string {
  const trimmed = timeZone?.trim();
  if (trimmed && isValidIanaTimezone(trimmed)) {
    return trimmed;
  }

  return "UTC";
}

function getTimezoneParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const map = new Map<string, string>();
  for (const part of parts) {
    if (part.type !== "literal") {
      map.set(part.type, part.value);
    }
  }

  return {
    year: Number(map.get("year") ?? "1970"),
    month: Number(map.get("month") ?? "1"),
    day: Number(map.get("day") ?? "1"),
    hour: Number(map.get("hour") ?? "0") % 24,
    minute: Number(map.get("minute") ?? "0"),
    second: Number(map.get("second") ?? "0"),
  };
}

export function formatDateTimeInTimezone(
  value: Date | string,
  timeZone?: string | null,
  options?: {
    includeTimezoneName?: boolean;
    dateStyle?: "short" | "medium" | "long" | "full";
    timeStyle?: "short" | "medium" | "long";
  },
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const safeZone = resolveSafeTimezone(timeZone);
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: safeZone,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...(options?.includeTimezoneName !== false ? { timeZoneName: "short" } : {}),
  }).format(date);

  return formatted;
}

export function formatEventScheduleRange(
  startAt: Date | string,
  endAt: Date | string,
  timeZone?: string | null,
): string {
  const start = startAt instanceof Date ? startAt : new Date(startAt);
  const end = endAt instanceof Date ? endAt : new Date(endAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return "";
  }

  const safeZone = resolveSafeTimezone(timeZone);
  const startLabel = formatDateTimeInTimezone(start, safeZone, {
    includeTimezoneName: false,
  });
  const endLabel = formatDateTimeInTimezone(end, safeZone, {
    includeTimezoneName: true,
  });

  return `${startLabel} – ${endLabel} (${safeZone})`;
}

export function formatDateTimeLocalInTimezone(
  value: Date | string,
  timeZone?: string | null,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const safeZone = resolveSafeTimezone(timeZone);
  const parts = getTimezoneParts(date, safeZone);
  const pad = (n: number) => String(n).padStart(2, "0");

  return `${String(parts.year).padStart(4, "0")}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

/**
 * Parses either an explicit ISO timestamp (with Z or offset) or a wall-clock
 * HTML `datetime-local` string (`YYYY-MM-DDTHH:mm`) interpreted in `timeZone`.
 */
export function parseDateTimeInTimezone(
  rawValue: string | Date,
  timeZone?: string | null,
): Date {
  if (rawValue instanceof Date) {
    return rawValue;
  }

  const trimmed = rawValue.trim();
  if (!trimmed) {
    return new Date(Number.NaN);
  }

  if (HAS_TIMEZONE_SUFFIX_PATTERN.test(trimmed)) {
    return new Date(trimmed);
  }

  const match = WALL_CLOCK_DATETIME_PATTERN.exec(trimmed);
  if (!match) {
    return new Date(trimmed);
  }

  const safeZone = resolveSafeTimezone(timeZone);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? "0");

  // Iterative UTC refinement handles DST transitions deterministically
  const targetUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  let guess = targetUtcMs;

  for (let iteration = 0; iteration < 3; iteration += 1) {
    const parts = getTimezoneParts(new Date(guess), safeZone);
    const renderedUtcMs = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      0,
    );
    const delta = targetUtcMs - renderedUtcMs;
    if (delta === 0) {
      break;
    }
    guess += delta;
  }

  return new Date(guess);
}
