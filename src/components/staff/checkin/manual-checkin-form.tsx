"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { StaffGateOption } from "@/components/staff/checkin/types";

type ManualCheckInFormProps = {
  gates: StaffGateOption[];
  disabled?: boolean;
  onSubmit: (input: {
    gateId: string;
    reason: string;
    ticketId?: string;
    qrToken?: string;
  }) => Promise<void> | void;
};

export function ManualCheckInForm({
  gates,
  disabled = false,
  onSubmit,
}: ManualCheckInFormProps) {
  const [gateId, setGateId] = useState(() => gates[0]?.id ?? "");
  const [ticketId, setTicketId] = useState("");
  const [qrToken, setQrToken] = useState("");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedTicketId = ticketId.trim();
    const trimmedQr = qrToken.trim();
    const trimmedReason = reason.trim();

    if (!trimmedTicketId && !trimmedQr) {
      setValidationError("Provide either a ticket id or a QR token.");
      return;
    }

    if (!trimmedReason) {
      setValidationError("Manual override reason is required.");
      return;
    }

    setValidationError(null);
    setPending(true);

    try {
      await onSubmit({
        gateId,
        reason: trimmedReason,
        ticketId: trimmedTicketId || undefined,
        qrToken: trimmedQr || undefined,
      });

      setTicketId("");
      setQrToken("");
      setReason("");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[#E4E4DE] bg-white p-5">
      <div>
        <p className="font-display text-base font-bold text-[#0B0D11]">Manual Check-In Override</p>
        <p className="mt-1 text-xs text-[#575B66]">
          Use when scanner input cannot resolve an attendee pass at the gate.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-3 lg:grid-cols-2">
        <label className="text-xs font-medium text-[#0B0D11]">
          Ticket ID
          <Input
            className="mt-1"
            value={ticketId}
            onChange={(event) => setTicketId(event.target.value)}
            placeholder="cuid ticket id"
          />
        </label>

        <label className="text-xs font-medium text-[#0B0D11]">
          QR token
          <Input
            className="mt-1"
            value={qrToken}
            onChange={(event) => setQrToken(event.target.value)}
            placeholder="ticket_qr_token"
          />
        </label>

        <label className="text-xs font-medium text-[#0B0D11]">
          Gate
          <Select
            className="mt-1"
            value={gateId}
            onChange={(event) => setGateId(event.target.value)}
            disabled={gates.length === 0}
          >
            {gates.map((gate) => (
              <option key={gate.id} value={gate.id}>
                {gate.name}
              </option>
            ))}
          </Select>
        </label>

        <label className="text-xs font-medium text-[#0B0D11] lg:col-span-2">
          Override reason
          <Textarea
            className="mt-1"
            rows={3}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Scanner unreadable, manually validated attendee identity."
            required
          />
        </label>

        {validationError ? (
          <p className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 lg:col-span-2">
            {validationError}
          </p>
        ) : null}

        <div className="lg:col-span-2">
          <Button type="submit" disabled={disabled || pending || gates.length === 0}>
            {pending ? "Submitting..." : "Submit override"}
          </Button>
        </div>
      </form>
    </section>
  );
}
