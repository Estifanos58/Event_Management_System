import { createHash, createHmac, createSign } from "node:crypto";
import { env } from "@/core/env";

export type WalletPassTicketInput = {
  ticketId: string;
  qrToken: string;
  status: string;
  issuedAt: Date;
  attendeeName: string;
  attendeeEmail: string;
  event: {
    id: string;
    title: string;
    venueName: string | null;
    venueAddress: string | null;
    startAt: Date;
    endAt: Date;
    timezone: string;
    organizationName: string;
  };
  ticketClass: {
    id: string;
    name: string;
    type: string;
  };
  order: {
    id: string;
    currency: string;
    totalAmount: string;
  };
};

export type DigitalWalletBundle = {
  ticketId: string;
  issuedAt: string;
  verificationDigest: string;
  appleWallet: {
    signingMode: "APPLE_CERT_CONFIGURED" | "PORTABLE_MANIFEST_ONLY";
    missingEnvKeys: string[];
    passJson: Record<string, unknown>;
    manifestSha256: Record<string, string>;
    manifestHmacSha256: string;
  };
  googleWallet: {
    signingMode: "GOOGLE_SERVICE_ACCOUNT_JWT" | "UNSIGNED_PREVIEW_ONLY";
    missingEnvKeys: string[];
    saveUrl: string | null;
    eventTicketClass: Record<string, unknown>;
    eventTicketObject: Record<string, unknown>;
  };
};

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function getSigningSecret(): string {
  return env.CHECKIN_QR_SECRET ?? env.BETTER_AUTH_SECRET;
}

export function buildDigitalWalletBundle(
  input: WalletPassTicketInput,
): DigitalWalletBundle {
  const passTypeIdentifier = process.env.APPLE_WALLET_PASS_TYPE_ID?.trim() || null;
  const teamIdentifier = process.env.APPLE_WALLET_TEAM_ID?.trim() || null;
  const appleMissing: string[] = [];
  if (!passTypeIdentifier) appleMissing.push("APPLE_WALLET_PASS_TYPE_ID");
  if (!teamIdentifier) appleMissing.push("APPLE_WALLET_TEAM_ID");

  const passJson = {
    formatVersion: 1,
    passTypeIdentifier: passTypeIdentifier ?? "pass.com.dinkinesh.events.ticket",
    teamIdentifier: teamIdentifier ?? "UNCONFIGURED",
    serialNumber: input.ticketId,
    organizationName: input.event.organizationName,
    description: `${input.event.title} — ${input.ticketClass.name}`,
    relevantDate: input.event.startAt.toISOString(),
    expirationDate: input.event.endAt.toISOString(),
    foregroundColor: "rgb(255, 255, 255)",
    backgroundColor: "rgb(11, 13, 17)",
    labelColor: "rgb(255, 143, 102)",
    barcode: {
      message: input.qrToken,
      format: "PKBarcodeFormatQR",
      messageEncoding: "iso-8859-1",
      altText: input.ticketId,
    },
    barcodes: [
      {
        message: input.qrToken,
        format: "PKBarcodeFormatQR",
        messageEncoding: "iso-8859-1",
        altText: input.ticketId,
      },
    ],
    eventTicket: {
      headerFields: [
        {
          key: "tier",
          label: "TIER",
          value: input.ticketClass.name,
        },
      ],
      primaryFields: [
        {
          key: "event",
          label: "EVENT",
          value: input.event.title,
        },
      ],
      secondaryFields: [
        {
          key: "venue",
          label: "VENUE",
          value: input.event.venueName ?? input.event.venueAddress ?? "Main Venue",
        },
        {
          key: "date",
          label: "STARTS",
          value: input.event.startAt.toISOString(),
          dateStyle: "PKDateStyleMedium",
          timeStyle: "PKTimeStyleShort",
        },
      ],
      auxiliaryFields: [
        {
          key: "holder",
          label: "ATTENDEE",
          value: input.attendeeName,
        },
        {
          key: "status",
          label: "STATUS",
          value: input.status,
        },
      ],
      backFields: [
        {
          key: "order",
          label: "ORDER REFERENCE",
          value: `${input.order.id} (${input.order.totalAmount} ${input.order.currency})`,
        },
        {
          key: "email",
          label: "ATTENDEE EMAIL",
          value: input.attendeeEmail,
        },
      ],
    },
  };

  const passJsonSerialized = JSON.stringify(passJson, null, 2);
  const passJsonSha256 = createHash("sha256").update(passJsonSerialized).digest("hex");
  const manifestSha256 = {
    "pass.json": passJsonSha256,
  };
  const manifestHmacSha256 = createHmac("sha256", getSigningSecret())
    .update(JSON.stringify(manifestSha256))
    .digest("hex");

  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID?.trim() || null;
  const serviceEmail = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL?.trim() || null;
  const privateKeyRaw = process.env.GOOGLE_WALLET_PRIVATE_KEY?.trim() || null;

  const googleMissing: string[] = [];
  if (!issuerId) googleMissing.push("GOOGLE_WALLET_ISSUER_ID");
  if (!serviceEmail) googleMissing.push("GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL");
  if (!privateKeyRaw) googleMissing.push("GOOGLE_WALLET_PRIVATE_KEY");

  const classId = `${issuerId ?? "demo_issuer"}.dinkinesh_event_${input.event.id.replace(/[^a-zA-Z0-9_]/g, "_")}`;
  const objectId = `${issuerId ?? "demo_issuer"}.dinkinesh_ticket_${input.ticketId.replace(/[^a-zA-Z0-9_]/g, "_")}`;

  const eventTicketClass = {
    id: classId,
    issuerName: input.event.organizationName,
    reviewStatus: "UNDER_REVIEW",
    eventName: {
      defaultValue: {
        language: "en-US",
        value: input.event.title,
      },
    },
    venue: {
      name: {
        defaultValue: {
          language: "en-US",
          value: input.event.venueName ?? "Venue",
        },
      },
      address: {
        defaultValue: {
          language: "en-US",
          value: input.event.venueAddress ?? "Addis Ababa",
        },
      },
    },
    dateTime: {
      start: input.event.startAt.toISOString(),
      end: input.event.endAt.toISOString(),
    },
  };

  const eventTicketObject = {
    id: objectId,
    classId,
    state: input.status === "VALID" ? "ACTIVE" : "INACTIVE",
    ticketHolderName: input.attendeeName,
    ticketNumber: input.ticketId,
    ticketType: {
      defaultValue: {
        language: "en-US",
        value: `${input.ticketClass.name} (${input.ticketClass.type})`,
      },
    },
    barcode: {
      type: "QR_CODE",
      value: input.qrToken,
      alternateText: input.ticketId,
    },
  };

  let saveUrl: string | null = null;
  if (issuerId && serviceEmail && privateKeyRaw) {
    try {
      const normalizedKey = privateKeyRaw.replace(/\\n/g, "\n");
      const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
      const claims = base64UrlEncode(
        JSON.stringify({
          iss: serviceEmail,
          aud: "google",
          typ: "savetowallet",
          iat: Math.floor(Date.now() / 1000),
          origins: [env.NEXT_PUBLIC_APP_URL],
          payload: {
            eventTicketClasses: [eventTicketClass],
            eventTicketObjects: [eventTicketObject],
          },
        }),
      );
      const signer = createSign("RSA-SHA256");
      signer.update(`${header}.${claims}`);
      const sig = base64UrlEncode(signer.sign(normalizedKey));
      saveUrl = `https://pay.google.com/gp/v/save/${header}.${claims}.${sig}`;
    } catch {
      saveUrl = null;
    }
  }

  return {
    ticketId: input.ticketId,
    issuedAt: input.issuedAt.toISOString(),
    verificationDigest: manifestHmacSha256,
    appleWallet: {
      signingMode:
        appleMissing.length === 0 ? "APPLE_CERT_CONFIGURED" : "PORTABLE_MANIFEST_ONLY",
      missingEnvKeys: appleMissing,
      passJson,
      manifestSha256,
      manifestHmacSha256,
    },
    googleWallet: {
      signingMode: saveUrl ? "GOOGLE_SERVICE_ACCOUNT_JWT" : "UNSIGNED_PREVIEW_ONLY",
      missingEnvKeys: googleMissing,
      saveUrl,
      eventTicketClass,
      eventTicketObject,
    },
  };
}
