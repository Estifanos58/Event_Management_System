import { z } from "zod";

export const VENUE_ZONE_KINDS = [
  "STAGE",
  "SEATING",
  "VIP",
  "STANDING",
  "BOOTH",
  "AMENITY",
] as const;

export type VenueZoneKind = (typeof VENUE_ZONE_KINDS)[number];

export const venueZoneSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(80),
  kind: z.enum(VENUE_ZONE_KINDS),
  x: z.number().min(0).max(200),
  z: z.number().min(0).max(200),
  width: z.number().min(2).max(160),
  depth: z.number().min(2).max(160),
  elevation: z.number().min(0.2).max(24).default(2.4),
  rows: z.number().int().min(1).max(40).optional(),
  seatsPerRow: z.number().int().min(1).max(60).optional(),
  capacity: z.number().int().min(0).max(100_000).optional(),
  ticketClassId: z.string().trim().min(1).max(120).nullable().optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Color must be a 6-digit hex code.")
    .default("#E24A22"),
});

export const venueGateMarkerSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(80),
  code: z.string().trim().max(40).nullable().optional(),
  gateId: z.string().trim().min(1).max(120).nullable().optional(),
  x: z.number().min(0).max(200),
  z: z.number().min(0).max(200),
  side: z.enum(["NORTH", "SOUTH", "EAST", "WEST"]).default("SOUTH"),
});

export const venueLayoutSchema = z.object({
  version: z.literal(1).default(1),
  preset: z
    .enum(["CONCERT_ARENA", "CONFERENCE_HALL", "EXPO_FLOOR", "AMPHITHEATER", "CUSTOM"])
    .default("CONCERT_ARENA"),
  width: z.number().min(20).max(200).default(100),
  depth: z.number().min(20).max(200).default(72),
  unit: z.enum(["m", "ft"]).default("m"),
  zones: z.array(venueZoneSchema).min(1).max(60),
  gates: z.array(venueGateMarkerSchema).max(30).default([]),
  notes: z.string().trim().max(500).optional(),
});

export type VenueZone = z.infer<typeof venueZoneSchema>;
export type VenueGateMarker = z.infer<typeof venueGateMarkerSchema>;
export type VenueLayout = z.infer<typeof venueLayoutSchema>;
export type VenuePresetKey = VenueLayout["preset"];

export function parseVenueLayout(raw: unknown): VenueLayout | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const parsed = venueLayoutSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function createPresetVenueLayout(
  preset: VenuePresetKey,
  options?: {
    ticketClasses?: Array<{ id: string; name: string; type: string; capacity: number }>;
    gates?: Array<{ id: string; name: string; code: string | null }>;
  },
): VenueLayout {
  const tickets = options?.ticketClasses ?? [];
  const gates = options?.gates ?? [];
  const vipTicket =
    tickets.find((t) => t.type === "VIP" || /vip|exec|platinum/i.test(t.name)) ?? tickets[0] ?? null;
  const standardTicket =
    tickets.find((t) => t.id !== vipTicket?.id) ?? tickets[0] ?? null;
  const thirdTicket =
    tickets.find((t) => t.id !== vipTicket?.id && t.id !== standardTicket?.id) ??
    standardTicket ??
    vipTicket ??
    null;

  const mapGates = (defaults: Array<Omit<VenueGateMarker, "gateId">>): VenueGateMarker[] =>
    defaults.map((marker, idx) => ({
      ...marker,
      gateId: gates[idx]?.id ?? null,
      label: gates[idx]?.name ?? marker.label,
      code: gates[idx]?.code ?? marker.code ?? null,
    }));

  if (preset === "CONFERENCE_HALL") {
    return {
      version: 1,
      preset,
      width: 96,
      depth: 72,
      unit: "m",
      notes: "Keynote auditorium layout with front VIP tables, tiered delegate seating, and sponsor lounge.",
      zones: [
        {
          id: "main-stage",
          label: "Keynote Stage",
          kind: "STAGE",
          x: 24,
          z: 5,
          width: 48,
          depth: 12,
          elevation: 2.2,
          color: "#0B0D11",
          ticketClassId: null,
        },
        {
          id: "vip-front",
          label: vipTicket ? `${vipTicket.name} Front` : "Executive VIP Rows",
          kind: "VIP",
          x: 22,
          z: 21,
          width: 52,
          depth: 13,
          elevation: 1.2,
          rows: 4,
          seatsPerRow: 18,
          capacity: vipTicket?.capacity ?? 120,
          ticketClassId: vipTicket?.id ?? null,
          color: "#E24A22",
        },
        {
          id: "delegate-west",
          label: standardTicket ? `${standardTicket.name} West` : "Delegate Wing West",
          kind: "SEATING",
          x: 10,
          z: 38,
          width: 35,
          depth: 22,
          elevation: 1.8,
          rows: 8,
          seatsPerRow: 14,
          capacity: standardTicket?.capacity ?? 240,
          ticketClassId: standardTicket?.id ?? null,
          color: "#2563EB",
        },
        {
          id: "delegate-east",
          label: thirdTicket ? `${thirdTicket.name} East` : "Delegate Wing East",
          kind: "SEATING",
          x: 51,
          z: 38,
          width: 35,
          depth: 22,
          elevation: 1.8,
          rows: 8,
          seatsPerRow: 14,
          capacity: thirdTicket?.capacity ?? 240,
          ticketClassId: thirdTicket?.id ?? null,
          color: "#0D9488",
        },
        {
          id: "networking-foyer",
          label: "Sponsor & Refreshment Foyer",
          kind: "AMENITY",
          x: 24,
          z: 62,
          width: 48,
          depth: 7,
          elevation: 0.8,
          color: "#6B7280",
          ticketClassId: null,
        },
      ],
      gates: mapGates([
        { id: "gate-main", label: "Main Lobby Entry", code: "G1", x: 48, z: 70, side: "SOUTH" },
        { id: "gate-vip", label: "Speaker & VIP Check-In", code: "VIP", x: 6, z: 26, side: "WEST" },
      ]),
    };
  }

  if (preset === "EXPO_FLOOR") {
    return {
      version: 1,
      preset,
      width: 110,
      depth: 80,
      unit: "m",
      notes: "Exhibition pavilion with central demo theater, sponsor pavilions, and general visitor aisles.",
      zones: [
        {
          id: "demo-stage",
          label: "Demo Theater Stage",
          kind: "STAGE",
          x: 35,
          z: 6,
          width: 40,
          depth: 11,
          elevation: 2,
          color: "#0B0D11",
          ticketClassId: null,
        },
        {
          id: "pavilion-vip",
          label: vipTicket ? `${vipTicket.name} Pavilion` : "Partner Lounge & VIP",
          kind: "VIP",
          x: 10,
          z: 24,
          width: 26,
          depth: 36,
          elevation: 2.2,
          capacity: vipTicket?.capacity ?? 180,
          ticketClassId: vipTicket?.id ?? null,
          color: "#E24A22",
        },
        {
          id: "expo-booths",
          label: standardTicket ? `${standardTicket.name} Floor` : "Exhibition Floor & Booths",
          kind: "BOOTH",
          x: 41,
          z: 24,
          width: 30,
          depth: 38,
          elevation: 1.6,
          capacity: standardTicket?.capacity ?? 450,
          ticketClassId: standardTicket?.id ?? null,
          color: "#0D9488",
        },
        {
          id: "startup-zone",
          label: thirdTicket ? `${thirdTicket.name} Alley` : "Startup & Makers Alley",
          kind: "BOOTH",
          x: 76,
          z: 24,
          width: 24,
          depth: 36,
          elevation: 1.4,
          capacity: thirdTicket?.capacity ?? 260,
          ticketClassId: thirdTicket?.id ?? null,
          color: "#2563EB",
        },
        {
          id: "registration-concourse",
          label: "Badge Pickup & Info Desk",
          kind: "AMENITY",
          x: 28,
          z: 66,
          width: 54,
          depth: 8,
          elevation: 1,
          color: "#6B7280",
          ticketClassId: null,
        },
      ],
      gates: mapGates([
        { id: "gate-south", label: "South Concourse Gate", code: "S1", x: 55, z: 78, side: "SOUTH" },
        { id: "gate-east", label: "Exhibitor Dock Entry", code: "E1", x: 106, z: 42, side: "EAST" },
      ]),
    };
  }

  if (preset === "AMPHITHEATER") {
    return {
      version: 1,
      preset,
      width: 100,
      depth: 78,
      unit: "m",
      notes: "Tiered open-air amphitheater with acoustic shell, orchestra bowl, and terrace promenade.",
      zones: [
        {
          id: "acoustic-stage",
          label: "Acoustic Shell Stage",
          kind: "STAGE",
          x: 26,
          z: 5,
          width: 48,
          depth: 13,
          elevation: 2.8,
          color: "#0B0D11",
          ticketClassId: null,
        },
        {
          id: "orchestra-pit",
          label: vipTicket ? `${vipTicket.name} Bowl` : "Orchestra Pit",
          kind: "VIP",
          x: 24,
          z: 22,
          width: 52,
          depth: 14,
          elevation: 1.4,
          rows: 5,
          seatsPerRow: 20,
          capacity: vipTicket?.capacity ?? 160,
          ticketClassId: vipTicket?.id ?? null,
          color: "#E24A22",
        },
        {
          id: "mid-terrace",
          label: standardTicket ? `${standardTicket.name} Terrace` : "Mid Tier Seating",
          kind: "SEATING",
          x: 14,
          z: 39,
          width: 72,
          depth: 16,
          elevation: 3.2,
          rows: 7,
          seatsPerRow: 28,
          capacity: standardTicket?.capacity ?? 380,
          ticketClassId: standardTicket?.id ?? null,
          color: "#2563EB",
        },
        {
          id: "lawn-promenade",
          label: thirdTicket ? `${thirdTicket.name} Lawn` : "Upper Lawn Promenade",
          kind: "STANDING",
          x: 10,
          z: 58,
          width: 80,
          depth: 14,
          elevation: 4.8,
          capacity: thirdTicket?.capacity ?? 500,
          ticketClassId: thirdTicket?.id ?? null,
          color: "#059669",
        },
      ],
      gates: mapGates([
        { id: "gate-west", label: "West Promenade Gate", code: "W1", x: 6, z: 54, side: "WEST" },
        { id: "gate-east", label: "East Promenade Gate", code: "E1", x: 94, z: 54, side: "EAST" },
      ]),
    };
  }

  return {
    version: 1,
    preset: preset === "CUSTOM" ? "CUSTOM" : "CONCERT_ARENA",
    width: 100,
    depth: 76,
    unit: "m",
    notes: "Arena concert floor with main performance deck, golden circle, GA pit, and flanking risers.",
    zones: [
      {
        id: "main-stage",
        label: "Main Performance Stage",
        kind: "STAGE",
        x: 25,
        z: 5,
        width: 50,
        depth: 13,
        elevation: 3.2,
        color: "#0B0D11",
        ticketClassId: null,
      },
      {
        id: "golden-circle",
        label: vipTicket ? vipTicket.name : "Golden Circle VIP",
        kind: "VIP",
        x: 26,
        z: 21,
        width: 48,
        depth: 14,
        elevation: 1.1,
        capacity: vipTicket?.capacity ?? 220,
        ticketClassId: vipTicket?.id ?? null,
        color: "#E24A22",
      },
      {
        id: "ga-standing",
        label: standardTicket ? standardTicket.name : "General Admission Floor",
        kind: "STANDING",
        x: 22,
        z: 38,
        width: 56,
        depth: 22,
        elevation: 0.9,
        capacity: standardTicket?.capacity ?? 650,
        ticketClassId: standardTicket?.id ?? null,
        color: "#059669",
      },
      {
        id: "riser-west",
        label: thirdTicket ? `${thirdTicket.name} West` : "West Balcony Riser",
        kind: "SEATING",
        x: 6,
        z: 22,
        width: 13,
        depth: 38,
        elevation: 4.0,
        rows: 5,
        seatsPerRow: 12,
        capacity: thirdTicket?.capacity ?? 180,
        ticketClassId: thirdTicket?.id ?? null,
        color: "#2563EB",
      },
      {
        id: "riser-east",
        label: thirdTicket ? `${thirdTicket.name} East` : "East Balcony Riser",
        kind: "SEATING",
        x: 81,
        z: 22,
        width: 13,
        depth: 38,
        elevation: 4.0,
        rows: 5,
        seatsPerRow: 12,
        capacity: thirdTicket?.capacity ?? 180,
        ticketClassId: thirdTicket?.id ?? null,
        color: "#2563EB",
      },
      {
        id: "foh-bar",
        label: "FOH Sound & Concessions",
        kind: "AMENITY",
        x: 28,
        z: 63,
        width: 44,
        depth: 7,
        elevation: 1.5,
        color: "#6B7280",
        ticketClassId: null,
      },
    ],
    gates: mapGates([
      { id: "gate-north-vip", label: "VIP Fast-Track Gate", code: "VIP", x: 10, z: 14, side: "WEST" },
      { id: "gate-south-ga", label: "Main South Turnstiles", code: "G1", x: 50, z: 73, side: "SOUTH" },
      { id: "gate-east-ga", label: "East Plaza Gate", code: "G2", x: 92, z: 62, side: "EAST" },
    ]),
  };
}
