import assert from "node:assert/strict";
import test from "node:test";
import { EventStatus, EventVisibility, Prisma, VenueMode } from "@prisma/client";
import {
  formatDateTimeInTimezone,
  formatDateTimeLocalInTimezone,
  formatEventScheduleRange,
  isValidIanaTimezone,
  parseDateTimeInTimezone,
  resolveSafeTimezone,
} from "@/core/time/timezone";
import {
  buildDiscoveryWhereClause,
  filterAndRankDiscoveryEvents,
  type DiscoveryEventRow,
} from "@/domains/discovery/ranking";
import { parseDiscoveryQueryInput } from "@/domains/discovery/schemas";
import { EVENT_CATEGORIES, normalizeEventCategory } from "@/domains/events/categories";

function makeDiscoveryRow(overrides: Partial<DiscoveryEventRow>): DiscoveryEventRow {
  return {
    id: "evt_1",
    orgId: "org_1",
    title: "Sample Event",
    category: "Music",
    description: "An exciting gathering.",
    coverImageUrl: null,
    galleryImages: null,
    venueMode: VenueMode.PHYSICAL,
    registrationType: "OPEN",
    venueName: "Main Hall",
    venueAddress: "123 Bole Rd",
    virtualMeetingUrl: null,
    totalCapacity: 100,
    waitlistEnabled: false,
    slug: "sample-event",
    brandingTheme: null,
    brandingLogoUrl: null,
    brandingPrimaryColor: null,
    brandingAccentColor: null,
    registrationFormConfig: null,
    confirmationEmailTemplate: null,
    reminderEmailTemplate: null,
    reminderLeadHours: 24,
    organizerAnnouncementTemplate: null,
    shareMessage: null,
    referralEnabled: false,
    referralDefaultCode: null,
    campaignTrackingEnabled: false,
    ticketSalesPaused: false,
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    startAt: new Date("2026-07-10T16:00:00.000Z"),
    endAt: new Date("2026-07-10T20:00:00.000Z"),
    timezone: "Africa/Addis_Ababa",
    version: 1,
    publishAt: null,
    createdBy: "usr_1",
    createdAt: new Date("2026-06-01T00:00:00.000Z"),
    updatedAt: new Date("2026-06-01T00:00:00.000Z"),
    organization: {
      id: "org_1",
      displayName: "Horizon Live",
      region: "ET-AA",
    },
    ticketClasses: [
      {
        id: "tc_1",
        name: "General",
        type: "PAID",
        price: new Prisma.Decimal(500),
        currency: "ETB",
        capacity: 100,
        salesStartAt: new Date("2026-06-01T00:00:00.000Z"),
        salesEndAt: new Date("2026-07-10T15:00:00.000Z"),
      },
    ],
    ...overrides,
  };
}

test("event categories normalize consistently and filter discovery events by Event.category", () => {
  assert.ok(EVENT_CATEGORIES.includes("Music"));
  assert.ok(EVENT_CATEGORIES.includes("Tech"));

  assert.equal(normalizeEventCategory("music"), "Music");
  assert.equal(normalizeEventCategory("  TECH "), "Tech");
  assert.equal(normalizeEventCategory("   "), undefined);

  const musicQuery = parseDiscoveryQueryInput({ category: "music" });
  assert.equal(musicQuery.category, "Music");

  const whereMusic = buildDiscoveryWhereClause(musicQuery);
  assert.deepEqual(whereMusic.category, {
    equals: "Music",
    mode: "insensitive",
  });

  const allQuery = parseDiscoveryQueryInput({ category: "all" });
  const whereAll = buildDiscoveryWhereClause(allQuery);
  assert.equal(whereAll.category, undefined);

  // Event A has category Music even though title/description do not say "music".
  // Event B mentions "music" in description, but its structured category is Business.
  const rows: DiscoveryEventRow[] = [
    makeDiscoveryRow({
      id: "evt_jazz",
      title: "Evening Acoustic Showcase",
      category: "Music",
      description: "Live performance at sunset.",
    }),
    makeDiscoveryRow({
      id: "evt_biz",
      title: "Creative Industry Forum",
      category: "Business",
      description: "Discussing music licensing and startup growth.",
    }),
  ];

  const ranked = filterAndRankDiscoveryEvents({
    events: rows,
    signalMap: new Map(),
    parsedInput: musicQuery,
  });

  assert.deepEqual(
    ranked.cards.map((card) => card.id),
    ["evt_jazz"],
  );
  assert.equal(ranked.cards[0]?.category, "Music");
});

test("timezone helpers validate, parse wall-clock timestamps, and format event schedules accurately", () => {
  assert.equal(isValidIanaTimezone("Africa/Addis_Ababa"), true);
  assert.equal(isValidIanaTimezone("Invalid/Timezone"), false);
  assert.equal(resolveSafeTimezone("Not/A_Zone"), "UTC");
  assert.equal(resolveSafeTimezone("America/New_York"), "America/New_York");

  // 2026-07-10 18:30 in Africa/Addis_Ababa (UTC+3) => 2026-07-10T15:30:00.000Z
  const parsedAddis = parseDateTimeInTimezone("2026-07-10T18:30", "Africa/Addis_Ababa");
  assert.equal(parsedAddis.toISOString(), "2026-07-10T15:30:00.000Z");
  assert.equal(
    formatDateTimeLocalInTimezone(parsedAddis, "Africa/Addis_Ababa"),
    "2026-07-10T18:30",
  );

  // DST-observing America/New_York: summer EDT is UTC-4, winter EST is UTC-5.
  const parsedSummerNy = parseDateTimeInTimezone("2026-07-10T18:30", "America/New_York");
  assert.equal(parsedSummerNy.toISOString(), "2026-07-10T22:30:00.000Z");

  const parsedWinterNy = parseDateTimeInTimezone("2026-01-10T18:30", "America/New_York");
  assert.equal(parsedWinterNy.toISOString(), "2026-01-10T23:30:00.000Z");

  const formattedSingle = formatDateTimeInTimezone(
    new Date("2026-07-10T15:30:00.000Z"),
    "Africa/Addis_Ababa",
  );
  assert.match(formattedSingle, /6:30\s*PM/i);

  const schedule = formatEventScheduleRange(
    "2026-07-10T15:30:00.000Z",
    "2026-07-10T18:30:00.000Z",
    "Africa/Addis_Ababa",
  );
  assert.match(schedule, /6:30\s*PM/i);
  assert.match(schedule, /9:30\s*PM/i);
});
