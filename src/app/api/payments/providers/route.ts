import { listPaymentProviderAvailability } from "@/domains/payments/providers/registry";

export async function GET() {
  return Response.json({
    providers: listPaymentProviderAvailability(),
  });
}
