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
import { paginateDiscoveryCards } from "@/domains/discovery/catalog";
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
    venueLayout: null,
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

test("expanded seed builders produce high-volume unique records across all event categories", async () => {
  const {
    buildCheckIns,
    buildEvents,
    buildEventSessions,
    buildFeedback,
    buildGates,
    buildNotifications,
    buildOrders,
    buildOrganizations,
    buildPayments,
    buildReservations,
    buildRoleBindings,
    buildTicketClasses,
    buildTicketTransfers,
    buildTickets,
    buildUsers,
    buildWaitlist,
    buildWebhooks,
  } = await import("../Seed/data");
  const { seedNow } = await import("../Seed/utils/dates");

  const users = buildUsers(seedNow);
  const organizations = buildOrganizations(seedNow);
  const events = buildEvents({
    now: seedNow,
    orgIds: organizations.profiles.map((org) => org.id),
    organizations: organizations.profiles,
    organizerIds: users.organizerIds,
  });
  const ticketClasses = buildTicketClasses(events.profiles);
  const sessions = buildEventSessions(events.profiles);
  const gates = buildGates({
    events: events.profiles,
    ticketClasses: ticketClasses.profiles,
    staffIds: users.staffIds.length > 0 ? users.staffIds : users.organizerIds,
  });
  const roleBindings = buildRoleBindings({
    now: seedNow,
    users: users.profiles,
    organizations: organizations.profiles,
    events: events.profiles,
    gateStaffAssignments: gates.gateStaffAssignments,
  });
  const reservations = buildReservations({
    now: seedNow,
    events: events.profiles,
    attendeeIds: users.attendeeIds,
    ticketClasses: ticketClasses.profiles,
  });
  const orders = buildOrders({
    reservations: reservations.reservationProfiles,
    reservationItems: reservations.reservationItemProfiles,
    ticketClasses: ticketClasses.profiles,
  });
  const payments = buildPayments({
    orders: orders.orderProfiles,
    fallbackRequestedBy: users.superAdminId,
  });
  const tickets = buildTickets({
    orders: orders.orderProfiles,
    reservations: reservations.reservationProfiles,
    reservationItems: reservations.reservationItemProfiles,
    events: events.profiles,
    attendeeIds: users.attendeeIds,
    refundedOrderIds: payments.refundedOrderIds,
  });
  const waitlist = buildWaitlist({
    now: seedNow,
    soldOutEventId: events.scenarioEventIds.soldOut,
    attendeeIds: users.attendeeIds,
    ticketClasses: ticketClasses.profiles,
  });
  const checkIns = buildCheckIns({
    tickets: tickets.profiles,
    events: events.profiles,
    gates: gates.gates,
    gateStaffAssignments: gates.gateStaffAssignments,
  });
  const transfers = buildTicketTransfers({
    tickets: tickets.profiles,
    attendeeIds: users.attendeeIds,
  });
  const feedback = buildFeedback({
    tickets: tickets.profiles,
    events: events.profiles,
  });
  const notifications = buildNotifications({
    now: seedNow,
    users: users.profiles,
    events: events.profiles,
    orders: orders.orderProfiles,
  });
  const webhooks = buildWebhooks({
    now: seedNow,
    organizations: organizations.profiles,
    events: events.profiles,
    users: users.profiles,
  });

  assert.ok(users.users.length >= 50, `Expected >= 50 users, got ${users.users.length}`);
  assert.ok(organizations.organizations.length >= 15);
  assert.ok(events.events.length >= 120, `Expected >= 120 events, got ${events.events.length}`);
  assert.ok(ticketClasses.ticketClasses.length >= 300);
  assert.ok(sessions.length >= 240);
  assert.ok(roleBindings.length >= 100);
  assert.ok(reservations.reservations.length >= 250);
  assert.ok(orders.orders.length >= 200);
  assert.ok(tickets.tickets.length >= 250);
  assert.ok(waitlist.length >= 40);
  assert.ok(checkIns.length >= 60);
  assert.ok(transfers.length >= 20);
  assert.ok(feedback.length >= 20);
  assert.ok(notifications.deliveries.length >= 250);
  assert.ok(webhooks.outboxEvents.length >= 60);

  const uniqueEventIds = new Set(events.events.map((event) => event.id));
  const uniqueSlugs = new Set(events.events.map((event) => event.slug));
  const uniqueEmails = new Set(users.users.map((user) => user.email));
  const uniqueQrTokens = new Set(tickets.tickets.map((ticket) => ticket.qrToken));
  const uniqueFeedbackKeys = new Set(feedback.map((entry) => `${entry.eventId}:${entry.userId}`));

  assert.equal(uniqueEventIds.size, events.events.length);
  assert.equal(uniqueSlugs.size, events.events.length);
  assert.equal(uniqueEmails.size, users.users.length);
  assert.equal(uniqueQrTokens.size, tickets.tickets.length);
  assert.equal(uniqueFeedbackKeys.size, feedback.length);

  const discoverableCountsByCategory = new Map<string, number>();
  for (const event of events.events) {
    if (
      (event.status === "PUBLISHED" || event.status === "LIVE") &&
      event.visibility === "PUBLIC" &&
      !event.ticketSalesPaused &&
      event.category
    ) {
      discoverableCountsByCategory.set(
        event.category,
        (discoverableCountsByCategory.get(event.category) ?? 0) + 1,
      );
    }
  }

  for (const category of EVENT_CATEGORIES) {
    const categoryCount = discoverableCountsByCategory.get(category) ?? 0;
    assert.ok(
      categoryCount > 10,
      `Expected > 10 discoverable seeded events for category ${category}, got ${categoryCount}`,
    );
  }
});

test("paginateDiscoveryCards slices pages and clamps out-of-range page numbers", () => {
  const items = Array.from({ length: 25 }, (_, index) => `evt_${index + 1}`);

  const page1 = paginateDiscoveryCards(items, 1, 12);
  assert.equal(page1.page, 1);
  assert.equal(page1.totalPages, 3);
  assert.equal(page1.total, 25);
  assert.equal(page1.items.length, 12);
  assert.equal(page1.items[0], "evt_1");

  const page3 = paginateDiscoveryCards(items, 3, 12);
  assert.equal(page3.page, 3);
  assert.deepEqual(page3.items, ["evt_25"]);

  const outOfRange = paginateDiscoveryCards(items, 99, 12);
  assert.equal(outOfRange.page, 3);
  assert.deepEqual(outOfRange.items, ["evt_25"]);

  const empty = paginateDiscoveryCards([], 4, 12);
  assert.equal(empty.page, 1);
  assert.equal(empty.totalPages, 1);
  assert.deepEqual(empty.items, []);
});

