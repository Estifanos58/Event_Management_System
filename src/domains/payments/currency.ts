import { TicketingDomainError } from "@/domains/ticketing/errors";

export type CurrencyBucket = {
  currency: string;
  amount: number;
};

export function roundMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function normalizeCurrencyCode(
  currency?: string | null,
  fallback = "ETB",
): string {
  const cleaned = currency?.trim().toUpperCase();
  if (!cleaned) {
    return fallback.trim().toUpperCase() || "ETB";
  }

  return cleaned;
}

export function formatMoneySafe(
  amount: number,
  currency: string,
  locale?: string,
): string {
  const code = normalizeCurrencyCode(currency);
  const safeAmount = Number.isFinite(amount) ? amount : 0;

  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      maximumFractionDigits: 2,
    }).format(safeAmount);
  } catch {
    return `${code} ${safeAmount.toFixed(2)}`;
  }
}

export function formatCurrencyBuckets(
  buckets: CurrencyBucket[],
  emptyCurrency = "ETB",
): string {
  if (buckets.length === 0) {
    return formatMoneySafe(0, emptyCurrency);
  }

  return buckets
    .slice()
    .sort((left, right) => left.currency.localeCompare(right.currency))
    .map((bucket) => formatMoneySafe(roundMoney(bucket.amount), bucket.currency))
    .join(" · ");
}

export function aggregateMoneyByCurrency<T>(
  items: T[],
  getCurrency: (item: T) => string | null | undefined,
  getAmount: (item: T) => number,
  fallbackCurrency = "ETB",
): CurrencyBucket[] {
  const totals = new Map<string, number>();

  for (const item of items) {
    const code = normalizeCurrencyCode(getCurrency(item), fallbackCurrency);
    const amount = getAmount(item);
    totals.set(code, roundMoney((totals.get(code) ?? 0) + (Number.isFinite(amount) ? amount : 0)));
  }

  return Array.from(totals.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currency, amount]) => ({
      currency,
      amount,
    }));
}

export function assertSingleCurrency(
  currencies: Iterable<string | null | undefined>,
  contextDescription: string,
  fallbackCurrency = "ETB",
): string {
  const distinct = new Set<string>();

  for (const raw of currencies) {
    distinct.add(normalizeCurrencyCode(raw, fallbackCurrency));
  }

  if (distinct.size > 1) {
    throw new TicketingDomainError(
      422,
      "UNPROCESSABLE_TICKETING",
      `${contextDescription} cannot combine multiple currencies (${Array.from(distinct).sort().join(", ")}).`,
    );
  }

  return distinct.values().next().value ?? normalizeCurrencyCode(fallbackCurrency);
}
