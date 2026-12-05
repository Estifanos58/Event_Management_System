"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { decodeTicketQrPayload } from "@/domains/checkin/qr-payload";
import type { StaffGateOption } from "@/components/staff/checkin/types";

type ScanTicketFormProps = {
  gates: StaffGateOption[];
  disabled?: boolean;
  onSubmit: (input: {
    qrToken: string;
    gateId: string;
    ticketId?: string;
    buyerId?: string;
    eventId?: string;
    boughtAt?: string;
  }) => Promise<void> | void;
};

type BarcodeDetectorResult = {
  rawValue?: string;
};

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<BarcodeDetectorResult[]>;
};

type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorLike;

function getBarcodeDetectorConstructor() {
  return (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
    .BarcodeDetector;
}

export function ScanTicketForm({ gates, disabled = false, onSubmit }: ScanTicketFormProps) {
  const [gateId, setGateId] = useState(() => gates[0]?.id ?? "");
  const [qrToken, setQrToken] = useState("");
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraSupported] = useState(() => {
    if (typeof window === "undefined") {
      return false;
    }

    return Boolean(getBarcodeDetectorConstructor() && navigator.mediaDevices?.getUserMedia);
  });
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const rafIdRef = useRef<number | null>(null);

  const decodedPayload = useMemo(() => {
    const value = qrToken.trim();

    if (!value) {
      return null;
    }

    return decodeTicketQrPayload(value);
  }, [qrToken]);

  const stopCamera = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }

      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (!cameraEnabled || !cameraSupported) {
      stopCamera();
      return;
    }

    let isDisposed = false;

    async function scanVideoFrame() {
      if (isDisposed || !videoRef.current || !detectorRef.current) {
        return;
      }

      try {
        const detections = await detectorRef.current.detect(videoRef.current);
        const first = detections.find(
          (item) => typeof item.rawValue === "string" && item.rawValue.trim().length > 0,
        );

        if (first?.rawValue) {
          setQrToken(first.rawValue.trim());
        }
      } catch {
        // Continue scanning even if a frame fails to decode.
      }

      if (!isDisposed) {
        rafIdRef.current = window.requestAnimationFrame(() => {
          void scanVideoFrame();
        });
      }
    }

    async function startCamera() {
      try {
        const Detector = getBarcodeDetectorConstructor();
        if (!Detector) {
          setCameraError("Barcode detector is not supported in this browser.");
          return;
        }

        detectorRef.current = new Detector({
          formats: ["qr_code"],
        });

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: {
              ideal: "environment",
            },
          },
          audio: false,
        });

        if (isDisposed) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        setCameraError(null);
        void scanVideoFrame();
      } catch (error) {
        setCameraError(
          error instanceof Error
            ? error.message
            : "Unable to access camera for scanning.",
        );
      }
    }

    void startCamera();

    return () => {
      isDisposed = true;
      stopCamera();
    };
  }, [cameraEnabled, cameraSupported, stopCamera]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedQr = qrToken.trim();
    if (!trimmedQr || !gateId || disabled || pending) {
      return;
    }

    setPending(true);
    try {
      await onSubmit({
        qrToken: trimmedQr,
        gateId,
        ticketId: decodedPayload?.ticketId,
        buyerId: decodedPayload?.buyerId,
        eventId: decodedPayload?.eventId,
        boughtAt: decodedPayload?.boughtAt,
      });
      setQrToken("");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[#E4E4DE] bg-white p-5">
      <div>
        <p className="font-display text-base font-bold text-[#0B0D11]">Scan Ticket</p>
        <p className="mt-1 text-xs text-[#575B66]">
          Paste QR token from handheld scanner or enable camera-assisted capture.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-3 lg:grid-cols-[1fr_200px_auto]">
        <label className="text-xs font-medium text-[#0B0D11]">
          QR token
          <Input
            className="mt-1"
            value={qrToken}
            onChange={(event) => setQrToken(event.target.value)}
            placeholder="ticket_qr_token"
            required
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

        <div className="flex items-end">
          <Button type="submit" disabled={disabled || pending || gates.length === 0}>
            {pending ? "Scanning..." : "Verify"}
          </Button>
        </div>
      </form>

      {decodedPayload ? (
        <div className="rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-3 font-mono text-xs text-[#575B66]">
          <p className="font-semibold uppercase text-[#0B0D11]">Decoded QR</p>
          <p className="mt-1 truncate">Ticket: {decodedPayload.ticketId}</p>
          <p className="truncate">Buyer: {decodedPayload.buyerId}</p>
          <p className="truncate">Event: {decodedPayload.eventId}</p>
        </div>
      ) : null}

      {cameraSupported ? (
        <div className="space-y-2 rounded-xl border border-[#E4E4DE] bg-[#F8F8F6] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#575B66]">Camera Scanner</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCameraEnabled((previous) => !previous)}
            >
              {cameraEnabled ? "Stop camera" : "Use camera"}
            </Button>
          </div>

          {cameraEnabled ? (
            <video
              ref={videoRef}
              className="w-full rounded-lg border border-[#E4E4DE] bg-[#0B0D11]"
              muted
              playsInline
            />
          ) : null}

          {cameraError ? <p className="text-xs text-rose-700">{cameraError}</p> : null}
        </div>
      ) : (
        <p className="text-xs text-[#575B66]">
          Camera scanning is unavailable in this browser; hardware barcode scanners work directly.
        </p>
      )}
    </section>
  );
}
