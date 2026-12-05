"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  CreditCard,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Ticket,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type {
  PaymentProviderAvailability,
  PaymentProviderId,
} from "@/domains/payments/providers/types";

type TicketClassOption = {
  id: string;
  name: string;
  type: "FREE" | "PAID" | "VIP";
  price: number;
  currency: string;
  capacity: number;
  perOrderLimit?: number;
  hidden?: boolean;
  remaining?: number;
  maxOrderQuantity?: number;
  salesStatus?: string;
  isAvailable?: boolean;
  unavailableReason?: string | null;
};

type ReservationSummary = {
  id: string;
  expiresAt: string;
  items: Array<{
    ticketClassId: string;
    quantity: number;
  }>;
};

type OrderSummary = {
  id: string;
  status: string;
  totalAmount: number;
  currency: string;
};

type PaymentSummary = {
  id: string;
  status: string;
  provider?: string;
  checkoutUrl: string | null;
};

type PaymentStatusSnapshot = {
  orderId: string;
  orderStatus: string;
  totalAmount: number;
  currency: string;
  paymentAttemptId?: string;
  paymentAttemptStatus?: string;
  paymentProvider?: string;
  checkoutUrl?: string;
  isFinal: boolean;
};

type CheckoutFlowProps = {
  eventId: string;
  eventTitle: string;
  ticketClasses: TicketClassOption[];
  initialReservation?: ReservationSummary | null;
  initialTicketClassId?: string;
  initialQuantity?: number;
  availableProviders?: PaymentProviderAvailability[];
  userDefaults?: {
    name?: string;
    email?: string;
  };
};

type ApiErrorShape = {
  error?: string;
  message?: string;
};

const reserveSchema = z.object({
  ticketClassId: z.string().min(1, "Ticket class is required."),
  quantity: z.number().int().min(1).max(10),
});

const checkoutSchema = z.object({
  buyerName: z.string().trim().min(2, "Buyer name must contain at least 2 characters."),
  buyerEmail: z.string().email("Enter a valid buyer email address."),
  buyerPhone: z.string().trim().max(40).optional(),
  promoCode: z.string().trim().max(40).optional(),
});

type ReserveFormValues = z.infer<typeof reserveSchema>;
type CheckoutFormValues = z.infer<typeof checkoutSchema>;

function parseError(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== "object") {
    return fallback;
  }

  const casted = payload as ApiErrorShape;
  return casted.error ?? casted.message ?? fallback;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const payload = (await response.json().catch(() => null)) as unknown;

  if (!response.ok) {
    throw new Error(parseError(payload, "Request failed."));
  }

  return payload as T;
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
  });

  const payload = (await response.json().catch(() => null)) as unknown;

  if (!response.ok) {
    throw new Error(parseError(payload, "Request failed."));
  }

  return payload as T;
}

function toAmount(value: unknown) {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function formatCountdown(expiresAtIso: string, nowMs: number) {
  const diffSeconds = Math.max(
    0,
    Math.floor((new Date(expiresAtIso).getTime() - nowMs) / 1000),
  );
  const mins = Math.floor(diffSeconds / 60);
  const secs = diffSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function CheckoutFlow({
  eventId,
  eventTitle,
  ticketClasses,
  initialReservation = null,
  initialTicketClassId,
  initialQuantity = 1,
  availableProviders = [],
  userDefaults,
}: CheckoutFlowProps) {
  const [reservation, setReservation] = useState<ReservationSummary | null>(initialReservation);
  const [order, setOrder] = useState<OrderSummary | null>(null);
  const [payment, setPayment] = useState<PaymentSummary | null>(null);
  const [isStatusSyncing, setIsStatusSyncing] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const defaultProvider = useMemo<PaymentProviderId>(() => {
    const configured = availableProviders.find((item) => item.configured);
    return configured?.id ?? "CHAPA";
  }, [availableProviders]);
  const [selectedProvider, setSelectedProvider] = useState<PaymentProviderId>(defaultProvider);

  useEffect(() => {
    if (!reservation) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [reservation]);

  const ticketClassLookup = useMemo(
    () => new Map(ticketClasses.map((ticketClass) => [ticketClass.id, ticketClass])),
    [ticketClasses],
  );

  const resolvedDefaultTierId = useMemo(() => {
    if (initialTicketClassId && ticketClassLookup.has(initialTicketClassId)) {
      return initialTicketClassId;
    }
    const reservedId = initialReservation?.items[0]?.ticketClassId;
    if (reservedId && ticketClassLookup.has(reservedId)) {
      return reservedId;
    }
    return ticketClasses[0]?.id ?? "";
  }, [initialTicketClassId, initialReservation, ticketClassLookup, ticketClasses]);

  const resolvedDefaultQuantity = useMemo(() => {
    if (Number.isInteger(initialQuantity) && initialQuantity >= 1 && initialQuantity <= 10) {
      return initialQuantity;
    }
    return initialReservation?.items[0]?.quantity ?? 1;
  }, [initialQuantity, initialReservation]);

  const reserveForm = useForm<ReserveFormValues>({
    resolver: zodResolver(reserveSchema),
    defaultValues: {
      ticketClassId: resolvedDefaultTierId,
      quantity: resolvedDefaultQuantity,
    },
  });

  const checkoutForm = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      buyerName: userDefaults?.name ?? "",
      buyerEmail: userDefaults?.email ?? "",
      buyerPhone: "",
      promoCode: "",
    },
  });

  const watchedTierId = useWatch({
    control: reserveForm.control,
    name: "ticketClassId",
  });
  const watchedQty = useWatch({
    control: reserveForm.control,
    name: "quantity",
  });

  const activeTier = ticketClassLookup.get(watchedTierId) ?? ticketClasses[0];
  const qtyNum = Number.isFinite(watchedQty) ? Math.max(1, watchedQty) : 1;
  const estSubtotal = activeTier ? activeTier.price * qtyNum : 0;
  const estFee = estSubtotal > 0 ? Math.round(estSubtotal * 0.03 * 100) / 100 : 0;
  const estTotal = Math.max(0, estSubtotal + estFee);
  const activeCurrency = activeTier?.currency ?? order?.currency ?? "ETB";
  const isTierAvailable = activeTier ? activeTier.isAvailable !== false : false;
  const maxTierQty = Math.max(1, Math.min(10, activeTier?.maxOrderQuantity ?? 10));
  const isFreeOrder = order ? order.totalAmount === 0 : estTotal === 0;
  const [accessCode, setAccessCode] = useState("");

  const reserveMutation = useMutation({
    mutationFn: async (values: ReserveFormValues) => {
      const response = await postJson<{
        reservation: {
          id: string;
          expiresAt: string;
          items: Array<{
            ticketClassId: string;
            quantity: number;
          }>;
        };
      }>(`/api/events/${eventId}/reservations`, {
        idempotencyKey: crypto.randomUUID(),
        items: [
          {
            ticketClassId: values.ticketClassId,
            quantity: values.quantity,
            accessCode: activeTier?.hidden && accessCode.trim() ? accessCode.trim() : undefined,
          },
        ],
      });

      return response.reservation;
    },
    onSuccess: (nextReservation) => {
      setReservation({
        id: nextReservation.id,
        expiresAt: nextReservation.expiresAt,
        items: nextReservation.items,
      });
      setOrder(null);
      setPayment(null);
      toast.success("Inventory reserved for 15 minutes.");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to create reservation.");
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: async (values: CheckoutFormValues) => {
      if (!reservation) {
        throw new Error("Create a reservation first.");
      }

      const attendees = reservation.items.flatMap((item) =>
        Array.from({ length: item.quantity }, () => ({
          ticketClassId: item.ticketClassId,
          attendeeName: values.buyerName,
          attendeeEmail: values.buyerEmail,
        })),
      );

      const response = await postJson<{
        order: {
          id: string;
          status: string;
          totalAmount: number | string;
          currency: string;
        };
      }>(`/api/events/${eventId}/checkout`, {
        reservationId: reservation.id,
        buyer: {
          name: values.buyerName,
          email: values.buyerEmail,
          phoneNumber: values.buyerPhone || undefined,
        },
        attendees,
        promoCode: values.promoCode || undefined,
        checkoutSessionFingerprint: crypto.randomUUID(),
      });

      return response.order;
    },
    onSuccess: (nextOrder) => {
      const resolvedTotal = toAmount(nextOrder.totalAmount);
      setOrder({
        id: nextOrder.id,
        status: nextOrder.status,
        totalAmount: resolvedTotal,
        currency: nextOrder.currency,
      });
      setPayment(null);
      toast.success(
        resolvedTotal === 0
          ? "Free order ready. Confirm below to issue your tickets."
          : "Order locked. Select payment provider to finish.",
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to create order.");
    },
  });

  const initializePaymentMutation = useMutation({
    mutationFn: async () => {
      if (!order) {
        throw new Error("Create an order first.");
      }

      const returnUrlObject = new URL(window.location.href);
      ["trx_ref", "tx_ref", "ref_id", "status"].forEach((key) => {
        returnUrlObject.searchParams.delete(key);
      });
      returnUrlObject.searchParams.set("orderId", order.id);
      const returnUrl = returnUrlObject.toString();

      const response = await postJson<{
        paymentAttempt: {
          id: string;
          status: string;
          provider?: string;
          checkoutUrl?: string | null;
          checkout_url?: string | null;
        };
      }>(`/api/events/${eventId}/orders/${order.id}/payments/initialize`, {
        idempotencyKey: crypto.randomUUID(),
        provider: selectedProvider,
        returnUrl,
      });

      const checkoutUrl =
        response.paymentAttempt.checkoutUrl ?? response.paymentAttempt.checkout_url ?? null;

      return {
        id: response.paymentAttempt.id,
        status: response.paymentAttempt.status,
        provider: response.paymentAttempt.provider,
        checkoutUrl,
      };
    },
    onSuccess: (nextPayment) => {
      setPayment(nextPayment);

      if (nextPayment.status === "CAPTURED") {
        toast.success("Free ticket confirmed and issued to your passbook.");
        return;
      }

      if (nextPayment.checkoutUrl) {
        toast.success(`Redirecting to ${nextPayment.provider ?? selectedProvider} checkout...`);
        window.location.assign(nextPayment.checkoutUrl);
      } else {
        toast.error("Payment was initialized but no checkout URL was returned.");
      }
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Failed to initialize payment.");
    },
  });

  const refreshPaymentStatus = useCallback(
    async (targetOrderId: string, options?: { silent?: boolean }) => {
      setIsStatusSyncing(true);

      try {
        const response = await getJson<{
          paymentStatus: PaymentStatusSnapshot;
        }>(`/api/events/${eventId}/orders/${targetOrderId}/payments/status`);

        const snapshot = response.paymentStatus;

        setOrder({
          id: snapshot.orderId,
          status: snapshot.orderStatus,
          totalAmount: toAmount(snapshot.totalAmount),
          currency: snapshot.currency,
        });

        if (snapshot.paymentAttemptId) {
          setPayment({
            id: snapshot.paymentAttemptId,
            status: snapshot.paymentAttemptStatus ?? "UNKNOWN",
            provider: snapshot.paymentProvider,
            checkoutUrl: snapshot.checkoutUrl ?? null,
          });
        } else {
          setPayment(null);
        }

        if (!options?.silent) {
          if (snapshot.orderStatus === "COMPLETED") {
            toast.success("Payment completed and tickets have been issued.");
          } else if (snapshot.isFinal) {
            toast.error("Payment did not complete successfully.");
          } else {
            toast.message("Payment is still processing.");
          }
        }

        return snapshot;
      } catch (error) {
        if (!options?.silent) {
          toast.error(
            error instanceof Error
              ? error.message
              : "Failed to refresh payment status.",
          );
        }

        return null;
      } finally {
        setIsStatusSyncing(false);
      }
    },
    [eventId],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderIdFromReturn = params.get("orderId");

    if (!orderIdFromReturn) {
      return;
    }

    const hasGatewayReturnSignal =
      Boolean(params.get("trx_ref")) ||
      Boolean(params.get("tx_ref")) ||
      Boolean(params.get("ref_id")) ||
      Boolean(params.get("status"));

    if (!hasGatewayReturnSignal) {
      return;
    }

    ["trx_ref", "tx_ref", "ref_id", "status"].forEach((key) => {
      params.delete(key);
    });

    const nextQuery = params.toString();
    const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}`;
    window.history.replaceState(null, "", nextUrl);

    let cancelled = false;
    let timeoutId: number | null = null;
    let attemptCount = 0;
    const maxAttempts = 12;

    const pollStatus = async (silent: boolean) => {
      const snapshot = await refreshPaymentStatus(orderIdFromReturn, {
        silent,
      });

      if (!snapshot || snapshot.isFinal || cancelled) {
        return;
      }

      if (attemptCount >= maxAttempts) {
        return;
      }

      attemptCount += 1;
      timeoutId = window.setTimeout(() => {
        void pollStatus(true);
      }, 2500);
    };

    void pollStatus(false);

    return () => {
      cancelled = true;
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [refreshPaymentStatus]);

  const reservationTotalQty = reservation
    ? reservation.items.reduce((sum, item) => sum + item.quantity, 0)
    : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-start">
      <div className="space-y-6">
        <div className="grid gap-3 rounded-2xl border border-[#E4E4DE] bg-white p-4 sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] px-3.5 py-2.5">
            <Ticket className={`h-4 w-4 ${reservation ? "text-emerald-600" : "text-[#E24A22]"}`} />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#575B66]">Step 01</p>
              <p className="text-sm font-semibold text-[#0B0D11]">
                {reservation ? "Hold Active" : "Select Tier"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] px-3.5 py-2.5">
            <ShieldCheck className={`h-4 w-4 ${order ? "text-emerald-600" : "text-[#575B66]"}`} />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#575B66]">Step 02</p>
              <p className="text-sm font-semibold text-[#0B0D11]">
                {order ? "Order Locked" : "Attendee Info"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] px-3.5 py-2.5">
            <CreditCard className={`h-4 w-4 ${payment ? "text-emerald-600" : "text-[#575B66]"}`} />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#575B66]">Step 03</p>
              <p className="text-sm font-semibold text-[#0B0D11]">
                {payment ? payment.status : "Gateway Pay"}
              </p>
            </div>
          </div>
        </div>

        <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
          <div className="border-b border-[#E4E4DE] pb-4">
            <h2 className="font-display text-lg font-bold text-[#0B0D11]">1. Reserve Ticket Tier</h2>
            <p className="mt-1 text-xs text-[#575B66]">
              Locks inventory atomically while you complete attendee details for {eventTitle}.
            </p>
          </div>

          <form
            className="mt-5 grid gap-4 sm:grid-cols-3"
            onSubmit={reserveForm.handleSubmit((values) => reserveMutation.mutate(values))}
          >
            <label className="text-sm font-medium text-[#0B0D11] sm:col-span-2">
              Ticket tier
              <Select className="mt-1.5" {...reserveForm.register("ticketClassId")}>
                {ticketClasses.map((ticketClass) => {
                  const statusSuffix =
                    ticketClass.salesStatus && ticketClass.salesStatus !== "AVAILABLE"
                      ? ` · ${ticketClass.salesStatus === "SOLD_OUT" ? "Sold out" : ticketClass.salesStatus === "NOT_STARTED" ? "Not started" : "Sales ended"}`
                      : ticketClass.remaining !== undefined
                        ? ` · ${ticketClass.remaining} left`
                        : "";
                  return (
                    <option key={ticketClass.id} value={ticketClass.id}>
                      {ticketClass.name} ({ticketClass.type}) —{" "}
                      {ticketClass.price === 0
                        ? "Free"
                        : formatMoney(ticketClass.price, ticketClass.currency)}
                      {statusSuffix}
                    </option>
                  );
                })}
              </Select>
              {reserveForm.formState.errors.ticketClassId ? (
                <p className="mt-1 text-xs text-red-600">
                  {reserveForm.formState.errors.ticketClassId.message}
                </p>
              ) : null}
            </label>

            <label className="text-sm font-medium text-[#0B0D11]">
              Quantity
              <Input
                className="mt-1.5 font-mono tabular-nums"
                type="number"
                min={1}
                max={maxTierQty}
                disabled={!isTierAvailable}
                {...reserveForm.register("quantity", { valueAsNumber: true })}
              />
              {reserveForm.formState.errors.quantity ? (
                <p className="mt-1 text-xs text-red-600">
                  {reserveForm.formState.errors.quantity.message}
                </p>
              ) : null}
            </label>

            {activeTier?.hidden ? (
              <label className="text-sm font-medium text-[#0B0D11] sm:col-span-3">
                Access code (required for private tier)
                <Input
                  className="mt-1.5 font-mono"
                  placeholder="Enter tier unlock code"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value)}
                />
              </label>
            ) : null}

            {!isTierAvailable && activeTier?.unavailableReason ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 sm:col-span-3">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{activeTier.unavailableReason}</span>
              </div>
            ) : null}

            <div className="sm:col-span-3">
              <Button
                type="submit"
                disabled={!isTierAvailable || reserveMutation.isPending}
                className="bg-[#0B0D11] text-white hover:bg-[#1E222D] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {reserveMutation.isPending ? "Locking inventory..." : "Lock reservation"}
              </Button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
          <div className="border-b border-[#E4E4DE] pb-4">
            <h2 className="font-display text-lg font-bold text-[#0B0D11]">2. Buyer &amp; Promo Details</h2>
            <p className="mt-1 text-xs text-[#575B66]">
              Tickets and digital wallet passes are issued to this attendee profile.
            </p>
          </div>

          <form
            className="mt-5 grid gap-4 sm:grid-cols-2"
            onSubmit={checkoutForm.handleSubmit((values) => checkoutMutation.mutate(values))}
          >
            <label className="text-sm font-medium text-[#0B0D11]">
              Full name
              <Input className="mt-1.5" placeholder="Abebe Bikila" {...checkoutForm.register("buyerName")} />
              {checkoutForm.formState.errors.buyerName ? (
                <p className="mt-1 text-xs text-red-600">
                  {checkoutForm.formState.errors.buyerName.message}
                </p>
              ) : null}
            </label>

            <label className="text-sm font-medium text-[#0B0D11]">
              Email address
              <Input className="mt-1.5" type="email" placeholder="buyer@example.com" {...checkoutForm.register("buyerEmail")} />
              {checkoutForm.formState.errors.buyerEmail ? (
                <p className="mt-1 text-xs text-red-600">
                  {checkoutForm.formState.errors.buyerEmail.message}
                </p>
              ) : null}
            </label>

            <label className="text-sm font-medium text-[#0B0D11]">
              Phone number (optional)
              <Input className="mt-1.5" placeholder="+251 9..." {...checkoutForm.register("buyerPhone")} />
            </label>

            <label className="text-sm font-medium text-[#0B0D11]">
              Promo code (optional)
              <Input className="mt-1.5 uppercase" placeholder="PROMO10" {...checkoutForm.register("promoCode")} />
            </label>

            <div className="sm:col-span-2">
              <Button
                type="submit"
                disabled={!reservation || checkoutMutation.isPending}
                className="bg-[#0B0D11] text-white hover:bg-[#1E222D]"
              >
                {checkoutMutation.isPending ? "Generating order..." : "Confirm order totals"}
              </Button>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
          <div className="border-b border-[#E4E4DE] pb-4">
            <h2 className="font-display text-lg font-bold text-[#0B0D11]">
              {isFreeOrder ? "3. Confirm Free Tickets" : "3. Payment Gateway"}
            </h2>
            <p className="mt-1 text-xs text-[#575B66]">
              {isFreeOrder
                ? "No payment is required for free passes. Confirm below to issue your digital QR tickets."
                : "Choose an Ethiopian or international payment provider configured for this environment."}
            </p>
          </div>

          {isFreeOrder ? (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="font-semibold">Zero-balance reservation</p>
                <p className="mt-0.5 text-emerald-800">
                  Once you confirm your attendee details in Step 2, click below to issue your passes immediately.
                </p>
              </div>
            </div>
          ) : availableProviders.length > 0 ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {availableProviders.map((provider) => {
                const isSelected = selectedProvider === provider.id;
                const currencySupported = provider.supportedCurrencies.includes(
                  activeCurrency.toUpperCase(),
                );
                const disabled = !provider.configured || !currencySupported;

                return (
                  <button
                    key={provider.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedProvider(provider.id)}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      isSelected
                        ? "border-[#0B0D11] bg-[#F8F8F6]"
                        : "border-[#E4E4DE] bg-white hover:border-[#0B0D11]/30"
                    } ${disabled ? "cursor-not-allowed opacity-55" : ""}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-[#0B0D11]">
                        {provider.label}
                      </span>
                      <span className="font-mono text-[10px] uppercase text-[#575B66]">
                        {provider.configured
                          ? currencySupported
                            ? provider.supportedCurrencies.join("/")
                            : `${activeCurrency} unsupported`
                          : "Unconfigured"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#575B66]">
                      {provider.configured
                        ? provider.description
                        : `Requires: ${provider.missingEnvKeys.join(", ")}`}
                    </p>
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button
              onClick={() => initializePaymentMutation.mutate()}
              disabled={!order || initializePaymentMutation.isPending}
              className="bg-[#E24A22] text-white hover:bg-[#C43A16]"
            >
              {initializePaymentMutation.isPending
                ? "Initializing payment..."
                : order && order.totalAmount === 0
                  ? "Confirm Free Tickets"
                  : `Pay with ${selectedProvider.replace("_", " ")}`}
            </Button>

            {order ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => void refreshPaymentStatus(order.id)}
                disabled={isStatusSyncing}
              >
                <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isStatusSyncing ? "animate-spin" : ""}`} />
                {isStatusSyncing ? "Syncing..." : "Sync Status"}
              </Button>
            ) : null}
          </div>

          {payment ? (
            <div className="mt-4 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium text-[#0B0D11]">
                  Attempt {payment.id.slice(0, 12)}... ({payment.provider ?? selectedProvider})
                </span>
                <span className="font-mono text-xs font-semibold text-[#E24A22]">
                  {payment.status}
                </span>
              </div>
              {payment.status === "CAPTURED" ? (
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#E4E4DE] pt-3">
                  <Link
                    href="/attendee/tickets"
                    className="inline-flex h-8 items-center rounded-lg bg-[#0B0D11] px-3 text-xs font-semibold text-white hover:bg-[#1E222D]"
                  >
                    View My Tickets →
                  </Link>
                  <Link
                    href="/attendee/orders"
                    className="inline-flex h-8 items-center rounded-lg border border-[#E4E4DE] bg-white px-3 text-xs font-semibold text-[#0B0D11] hover:border-[#0B0D11]/30"
                  >
                    View Order History
                  </Link>
                </div>
              ) : payment.checkoutUrl ? (
                <a
                  href={payment.checkoutUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block text-xs font-semibold text-[#E24A22] underline underline-offset-4"
                >
                  Open hosted payment page →
                </a>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>

      <aside className="sticky top-24 space-y-4 rounded-2xl border border-[#E4E4DE] bg-white p-6">
        <div className="flex items-center justify-between border-b border-[#E4E4DE] pb-4">
          <h2 className="font-display text-base font-bold text-[#0B0D11]">Order Summary</h2>
          {reservation ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#E24A22] tabular-nums">
              <Clock3 className="h-3.5 w-3.5" />
              {formatCountdown(reservation.expiresAt, nowMs)}
            </span>
          ) : null}
        </div>

        <div className="space-y-2.5 text-sm">
          {reservation ? (
            reservation.items.map((item) => {
              const tc = ticketClassLookup.get(item.ticketClassId);
              return (
                <div
                  key={`${item.ticketClassId}:${item.quantity}`}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-[#575B66]">
                    {tc?.name ?? "Ticket"} <span className="font-mono">x{item.quantity}</span>
                  </span>
                  <span className="font-mono font-medium text-[#0B0D11] tabular-nums">
                    {tc ? formatMoney(tc.price * item.quantity, tc.currency) : "--"}
                  </span>
                </div>
              );
            })
          ) : activeTier ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#575B66]">
                {activeTier.name} <span className="font-mono">x{qtyNum}</span>
              </span>
              <span className="font-mono font-medium text-[#0B0D11] tabular-nums">
                {formatMoney(estSubtotal, activeTier.currency)}
              </span>
            </div>
          ) : null}

          <div className="flex items-center justify-between text-xs text-[#575B66]">
            <span>Platform service fee (3%)</span>
            <span className="font-mono tabular-nums">
              {formatMoney(estFee, activeCurrency)}
            </span>
          </div>

          <div className="flex items-center justify-between border-t border-[#E4E4DE] pt-3">
            <span className="font-display text-sm font-bold text-[#0B0D11]">
              {order ? "Locked Total" : "Estimated Total"}
            </span>
            <span className="font-mono text-lg font-bold text-[#0B0D11] tabular-nums">
              {order
                ? formatMoney(order.totalAmount, order.currency)
                : formatMoney(estTotal, activeCurrency)}
            </span>
          </div>
        </div>

        {reservation ? (
          <div className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-3 text-xs text-[#575B66]">
            <p className="flex items-center gap-1.5 font-medium text-[#0B0D11]">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              {reservationTotalQty} {reservationTotalQty === 1 ? "seat" : "seats"} held
            </p>
            <p className="mt-1 font-mono text-[11px]">ID: {reservation.id}</p>
          </div>
        ) : (
          <p className="text-xs text-[#575B66]">
            Lock your reservation in Step 1 to freeze inventory and proceed to checkout.
          </p>
        )}
      </aside>
    </div>
  );
}
