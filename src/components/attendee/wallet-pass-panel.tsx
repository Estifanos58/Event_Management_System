"use client";

import { useState } from "react";
import { Check, Download, ExternalLink, QrCode, Smartphone, Wallet } from "lucide-react";
import { toast } from "sonner";
import type { DigitalWalletBundle } from "@/domains/ticketing/wallet";

type WalletPassPanelProps = {
  ticketId: string;
  eventTitle: string;
  tierName: string;
  venueLabel: string;
  scheduleLabel: string;
  status: string;
  qrDataUrl: string | null;
  walletBundle: DigitalWalletBundle;
};

export function WalletPassPanel({
  ticketId,
  eventTitle,
  tierName,
  venueLabel,
  scheduleLabel,
  status,
  qrDataUrl,
  walletBundle,
}: WalletPassPanelProps) {
  const [copiedDigest, setCopiedDigest] = useState(false);

  const copyVerificationDigest = async () => {
    try {
      await navigator.clipboard.writeText(walletBundle.verificationDigest);
      setCopiedDigest(true);
      toast.success("Pass verification digest copied.");
      window.setTimeout(() => setCopiedDigest(false), 2000);
    } catch {
      toast.error("Unable to copy verification digest.");
    }
  };

  return (
    <section className="rounded-2xl border border-[#E4E4DE] bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4DE] pb-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B0D11] text-white">
            <Wallet className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B0D11]">
              Digital Wallet &amp; Mobile Pass
            </h2>
            <p className="text-xs text-[#575B66]">
              Cryptographically signed QR pass for instant gate entry and wallet export.
            </p>
          </div>
        </div>
        <span className="rounded-md border border-[#E4E4DE] bg-[#F8F8F6] px-2.5 py-1 font-mono text-xs font-semibold text-[#0B0D11]">
          {status}
        </span>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-[320px_1fr]">
        {/* High-contrast mobile pass card */}
        <div className="overflow-hidden rounded-2xl border border-[#0B0D11] bg-[#0B0D11] text-white">
          <div className="border-b border-white/10 px-5 py-4">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-[#FF8F66]">
              <span>Dinkinesh Pass</span>
              <span>{tierName}</span>
            </div>
            <h3 className="mt-1.5 font-display text-base font-bold leading-snug text-white">
              {eventTitle}
            </h3>
            <p className="mt-1 text-xs text-white/70">{venueLabel}</p>
            <p className="mt-0.5 font-mono text-[11px] text-white/60 tabular-nums">
              {scheduleLabel}
            </p>
          </div>

          <div className="flex flex-col items-center justify-center bg-white px-5 py-5 text-[#0B0D11]">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt={`Digital wallet QR pass for ticket ${ticketId}`}
                className="h-44 w-44"
              />
            ) : (
              <div className="flex h-44 w-44 items-center justify-center rounded-lg border border-[#E4E4DE] bg-[#F8F8F6]">
                <QrCode className="h-10 w-10 text-[#575B66]" />
              </div>
            )}
            <p className="mt-2 font-mono text-[11px] text-[#575B66]">{ticketId}</p>
          </div>
        </div>

        {/* Wallet integration & downloads */}
        <div className="flex flex-col justify-between space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-display text-sm font-bold text-[#0B0D11]">
                  <Smartphone className="h-4 w-4 text-[#E24A22]" aria-hidden="true" />
                  Apple Wallet Pass
                </p>
                <span className="font-mono text-[10px] uppercase text-[#575B66]">
                  {walletBundle.appleWallet.signingMode === "APPLE_CERT_CONFIGURED"
                    ? "CERT READY"
                    : "MANIFEST"}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#575B66]">
                {walletBundle.appleWallet.signingMode === "APPLE_CERT_CONFIGURED"
                  ? "Apple Pass Type ID configured. Export verified PKPass payload."
                  : `Portable PKPass JSON manifest ready. Missing Apple Developer keys: ${walletBundle.appleWallet.missingEnvKeys.join(", ")}.`}
              </p>
              <a
                href={`/api/attendee/tickets/${ticketId}/wallet?download=apple`}
                className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0B0D11] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1E222B]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download Apple Pass JSON
              </a>
            </div>

            <div className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-display text-sm font-bold text-[#0B0D11]">
                  <Wallet className="h-4 w-4 text-[#E24A22]" aria-hidden="true" />
                  Google Wallet Pass
                </p>
                <span className="font-mono text-[10px] uppercase text-[#575B66]">
                  {walletBundle.googleWallet.signingMode === "GOOGLE_SERVICE_ACCOUNT_JWT"
                    ? "SIGNED JWT"
                    : "PREVIEW"}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#575B66]">
                {walletBundle.googleWallet.saveUrl
                  ? "Signed Google Wallet JWT ready. Tap below to save directly."
                  : `Google EventTicket payload prepared. Configure ${walletBundle.googleWallet.missingEnvKeys.join(", ")} for live Save URL.`}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {walletBundle.googleWallet.saveUrl ? (
                  <a
                    href={walletBundle.googleWallet.saveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E24A22] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#C43A16]"
                  >
                    Save to Google Wallet
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <a
                    href={`/api/attendee/tickets/${ticketId}/wallet?download=google`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4E4DE] bg-white px-3 text-xs font-semibold text-[#0B0D11] transition-colors hover:border-[#0B0D11]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export Google Pass JSON
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] px-4 py-3 text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-[#0B0D11]">HMAC-SHA256 Pass Signature</p>
              <p className="mt-0.5 truncate font-mono text-[11px] text-[#575B66]">
                {walletBundle.verificationDigest}
              </p>
            </div>
            <button
              type="button"
              onClick={copyVerificationDigest}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E4E4DE] bg-white px-2.5 text-xs font-medium text-[#0B0D11] hover:border-[#0B0D11]"
            >
              {copiedDigest ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                "Copy Digest"
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
