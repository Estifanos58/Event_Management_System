export const EVENT_CATEGORIES = [
  "Tech",
  "Music",
  "Design",
  "Business",
  "Health",
  "Sports",
  "Arts",
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export function normalizeEventCategory(value?: string | null): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }

  const matched = EVENT_CATEGORIES.find(
    (category) => category.toLowerCase() === trimmed.toLowerCase(),
  );

  return matched ?? trimmed;
}
