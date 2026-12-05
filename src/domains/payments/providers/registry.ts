import { TicketingDomainError } from "@/domains/ticketing/errors";
import { chapaPaymentProvider } from "@/domains/payments/providers/chapa";
import { telebirrPaymentProvider } from "@/domains/payments/providers/telebirr";
import { cbeBirrPaymentProvider } from "@/domains/payments/providers/cbebirr";
import { santimPayPaymentProvider } from "@/domains/payments/providers/santimpay";
import {
  ETHIOPIAN_PAYMENT_PROVIDERS,
  type PaymentProviderAdapter,
  type PaymentProviderAvailability,
  type PaymentProviderId,
} from "@/domains/payments/providers/types";

const providerMap = new Map<PaymentProviderId, PaymentProviderAdapter>([
  ["CHAPA", chapaPaymentProvider],
  ["TELEBIRR", telebirrPaymentProvider],
  ["CBE_BIRR", cbeBirrPaymentProvider],
  ["SANTIMPAY", santimPayPaymentProvider],
]);

export function normalizePaymentProviderId(provider?: string | null): PaymentProviderId {
  const normalized = (provider ?? "CHAPA").trim().toUpperCase();
  if ((ETHIOPIAN_PAYMENT_PROVIDERS as readonly string[]).includes(normalized)) {
    return normalized as PaymentProviderId;
  }

  throw new TicketingDomainError(
    422,
    "INTEGRATION_PROVIDER_NOT_SUPPORTED",
    `Unsupported payment provider '${provider}'. Supported providers: ${ETHIOPIAN_PAYMENT_PROVIDERS.join(", ")}.`,
  );
}

export function getPaymentProviderAdapter(
  provider?: string | null,
): PaymentProviderAdapter {
  const id = normalizePaymentProviderId(provider);
  const adapter = providerMap.get(id);
  if (!adapter) {
    throw new TicketingDomainError(
      422,
      "INTEGRATION_PROVIDER_NOT_SUPPORTED",
      `Payment provider '${id}' is not registered.`,
    );
  }

  return adapter;
}

export function listPaymentProviderAvailability(): PaymentProviderAvailability[] {
  return ETHIOPIAN_PAYMENT_PROVIDERS.map((id) => {
    const adapter = providerMap.get(id)!;
    return {
      id: adapter.id,
      label: adapter.label,
      description: adapter.description,
      supportedCurrencies: adapter.supportedCurrencies,
      configured: adapter.isConfigured(),
      missingEnvKeys: adapter.getMissingEnvKeys(),
      supportsRefunds: adapter.supportsRefunds,
    };
  });
}
