import assert from "node:assert/strict";
import crypto from "node:crypto";
import test, { mock } from "node:test";
import {
  CheckInMode,
  EventStatus,
  EventVisibility,
  ModerationBanScope,
  ModerationBanStatus,
  OrderStatus,
  PaymentAttemptStatus,
  Prisma,
  RegistrationType,
  ReservationStatus,
  Role,
  ScopeType,
  TicketReleaseStrategy,
  TicketType,
  VenueMode,
} from "@prisma/client";
import { initPrismaClientForEnv } from "@/core/db/prisma";
import { InMemoryRedis } from "@/core/redis/client";
import { assignDistinctLandingCovers, resolveEventFallbackImage } from "@/lib/event-cover";
import {
  assertWebhookReplayProtection,
  releaseWebhookReplayProtection,
} from "@/core/security/webhook-replay";
import {
  parseCheckInScanInput,
  parseOfflineCheckInSyncInput,
} from "@/domains/checkin/service";
import {
  createSignedTicketQrToken,
  verifySignedTicketQrToken,
} from "@/domains/checkin/qr-signing";
import { sortOfflineCheckInScansForSync } from "@/domains/checkin/sync";
import {
  buildDiscoveryWhereClause,
  filterAndRankDiscoveryEvents,
  type DiscoveryEventRow,
} from "@/domains/discovery/ranking";
import { parseDiscoveryQueryInput } from "@/domains/discovery/schemas";
import {
  assertTransitionAllowed,
  requiresVerifiedOrganization,
} from "@/domains/events/lifecycle";
import {
  parseEventDraftInput,
  parseEventTicketClassInput,
} from "@/domains/events/schemas";
import {
  canAccess,
  getPermissions,
  listUserContexts,
  resolveOrganizationIdFromContext,
} from "@/domains/identity/permissions";
import { ROLE_DEFAULT_PERMISSIONS } from "@/domains/identity/types";
import { getPaymentProviderAdapter } from "@/domains/payments/providers/registry";
import {
  aggregateReservationItems,
  assertInventoryInvariant,
  computeOrderTotals,
  type TicketClassSnapshot,
} from "@/domains/ticketing/inventory";
import {
  canDowngradeOrderFromFailureCallback,
  isPaymentVerificationStale,
} from "@/domains/ticketing/payments";
import {
  parseCheckoutInput,
  parseCreateReservationInput,
  parseTicketTransferRequestInput,
  parseTicketTransferResponseInput,
} from "@/domains/ticketing/schemas";
import { prisma } from "@/core/db/prisma";

function makeEventRow(overrides: Partial<DiscoveryEventRow>): DiscoveryEventRow {
  return {
    id: "evt_sample",
    orgId: "org_alpha",
    title: "Addis Electronic Nights",
    category: "Music",
    description: "Live audiovisual stage in Bole.",
    coverImageUrl: "/images/music-stage.jpg",
    galleryImages: null,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    venueName: "Millennium Hall",
    venueAddress: "Bole Road, Addis Ababa",
    virtualMeetingUrl: null,
    venueLayout: null,
    totalCapacity: 500,
    waitlistEnabled: true,
    slug: "addis-electronic-nights",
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
    startAt: new Date("2026-09-15T18:00:00.000Z"),
    endAt: new Date("2026-09-15T23:00:00.000Z"),
    timezone: "Africa/Addis_Ababa",
    version: 1,
    publishAt: null,
    createdBy: "usr_org_a",
    createdAt: new Date("2026-08-01T00:00:00.000Z"),
    updatedAt: new Date("2026-08-01T00:00:00.000Z"),
    organization: {
      id: "org_alpha",
      displayName: "Zema Collective",
      region: "Addis Ababa",
    },
    ticketClasses: [
      {
        id: "tc_ga",
        name: "General Admission",
        type: TicketType.PAID,
        price: new Prisma.Decimal(800),
        currency: "ETB",
        capacity: 400,
        salesStartAt: new Date("2026-08-01T00:00:00.000Z"),
        salesEndAt: new Date("2026-09-15T17:00:00.000Z"),
      },
    ],
    ...overrides,
  };
}

test("production DB fail-closed guard rejects empty DATABASE_URL and webhook replay lock recovers on transient release", async () => {
  assert.throws(
    () => initPrismaClientForEnv("", true),
    /DATABASE_URL is required in production runtime/i,
  );

  const nonProdMock = initPrismaClientForEnv("", false);
  assert.equal(nonProdMock.mode, "mock");

  const redisClient = new InMemoryRedis();
  const headers = new Headers({
    "x-webhook-timestamp": String(Math.floor(Date.now() / 1000)),
  });
  const rawBody = JSON.stringify({ event: "charge.success", tx_ref: "order-77" });

  const lock = await assertWebhookReplayProtection({
    providerType: "PAYMENT",
    provider: "CHAPA",
    headers,
    rawBody,
    signature: "sig-1",
    providerEventId: "evt-77",
    client: redisClient,
  });

  assert.equal(lock.acquiredLock, true);

  await assert.rejects(
    () =>
      assertWebhookReplayProtection({
        providerType: "PAYMENT",
        provider: "CHAPA",
        headers,
        rawBody,
        signature: "sig-1",
        providerEventId: "evt-77",
        client: redisClient,
      }),
    (error: unknown) =>
      error instanceof Error &&
      "code" in error &&
      (error as { code?: string }).code === "WEBHOOK_REPLAY_DETECTED",
  );

  // Release lock after a simulated transient 5xx downstream error so provider retry succeeds.
  await releaseWebhookReplayProtection(lock.replayCacheKey, redisClient);

  const retryLock = await assertWebhookReplayProtection({
    providerType: "PAYMENT",
    provider: "CHAPA",
    headers,
    rawBody,
    signature: "sig-1",
    providerEventId: "evt-77",
    client: redisClient,
  });
  assert.equal(retryLock.acquiredLock, true);
});

test("E2E Flow: Event creation, ticket class pricing validation, lifecycle transitions, and discovery filtering", () => {
  const draft = parseEventDraftInput({
    title: "Dinkinesh Innovation Summit",
    category: "tech",
    description: "Annual East African engineering & design conference.",
    venueMode: VenueMode.HYBRID,
    registrationType: RegistrationType.OPEN,
    venueName: "Skylight Convention Center",
    venueAddress: "Bole, Addis Ababa",
    virtualMeetingUrl: "https://stream.dinkinesh.events/summit",
    totalCapacity: 1200,
    waitlistEnabled: true,
    visibility: EventVisibility.PUBLIC,
    timezone: "Africa/Addis_Ababa",
    startAt: "2026-10-10T06:00:00.000Z",
    endAt: "2026-10-10T15:00:00.000Z",
    seedSession: {
      title: "Opening Keynote",
      room: "Hall A",
      capacity: 1000,
    },
  });
  assert.equal(draft.category, "Tech");
  assert.equal(draft.venueMode, VenueMode.HYBRID);

  const paidTier = parseEventTicketClassInput({
    name: "VIP Summit Pass",
    type: TicketType.VIP,
    price: 2500,
    currency: "etb",
    salesStartAt: "2026-08-01T00:00:00.000Z",
    salesEndAt: "2026-10-10T05:00:00.000Z",
    capacity: 200,
    perOrderLimit: 5,
    releaseStrategy: TicketReleaseStrategy.STANDARD,
  });
  assert.equal(paidTier.currency, "ETB");

  assert.throws(() =>
    parseEventTicketClassInput({
      name: "Invalid Free Paid Tier",
      type: TicketType.FREE,
      price: 100,
      currency: "ETB",
      salesStartAt: "2026-08-01T00:00:00.000Z",
      salesEndAt: "2026-10-10T05:00:00.000Z",
      capacity: 100,
      perOrderLimit: 2,
      releaseStrategy: TicketReleaseStrategy.STANDARD,
    }),
  );

  // Lifecycle transitions & KYC verification gating
  assertTransitionAllowed(EventStatus.DRAFT, EventStatus.IN_REVIEW);
  assert.throws(() => assertTransitionAllowed(EventStatus.IN_REVIEW, EventStatus.PUBLISHED));
  assertTransitionAllowed(EventStatus.IN_REVIEW, EventStatus.APPROVED);
  assertTransitionAllowed(EventStatus.APPROVED, EventStatus.PUBLISHED);
  assertTransitionAllowed(EventStatus.PUBLISHED, EventStatus.LIVE);
  assert.equal(requiresVerifiedOrganization(EventStatus.PUBLISHED), true);
  assert.equal(requiresVerifiedOrganization(EventStatus.IN_REVIEW), false);
  assert.throws(() => assertTransitionAllowed(EventStatus.ARCHIVED, EventStatus.PUBLISHED));

  // Single-day discovery date window must extend midnight dateTo inclusively & exclude banned orgs
  const singleDayQuery = parseDiscoveryQueryInput({
    dateFrom: "2026-09-15",
    dateTo: "2026-09-15",
    location: "Addis Ababa",
    category: "music",
  });
  assert.throws(() =>
    parseDiscoveryQueryInput({
      dateFrom: "2026-09-20",
      dateTo: "2026-09-15",
    }),
  );

  const where = buildDiscoveryWhereClause(singleDayQuery);
  const startAtFilter = where.startAt as { gte?: Date; lte?: Date };
  assert.equal(startAtFilter.gte?.toISOString(), "2026-09-15T00:00:00.000Z");
  assert.equal(startAtFilter.lte?.toISOString(), "2026-09-15T23:59:59.999Z");

  const andClauses = where.AND as Array<Record<string, unknown>>;
  assert.ok(
    andClauses.some((clause) => {
      const org = clause.organization as
        | { subjectModerationBans?: { none?: { scope?: string; status?: string } } }
        | undefined;
      return (
        org?.subjectModerationBans?.none?.scope === ModerationBanScope.GLOBAL_ORGANIZATION &&
        org?.subjectModerationBans?.none?.status === ModerationBanStatus.ACTIVE
      );
    }),
    "Discovery query must filter out organizations with active GLOBAL_ORGANIZATION bans",
  );

  const ranked = filterAndRankDiscoveryEvents({
    events: [
      makeEventRow({ id: "evt_music_1", title: "Addis Electronic Nights" }),
      makeEventRow({
        id: "evt_sold_out",
        title: "Sold Out Jazz",
        ticketSalesPaused: true,
      }),
      makeEventRow({
        id: "evt_tech_other",
        title: "Cloud Summit",
        category: "Tech",
      }),
    ],
    signalMap: new Map(),
    parsedInput: parseDiscoveryQueryInput({
      category: "music",
      availability: "AVAILABLE",
    }),
  });
  assert.deepEqual(
    ranked.cards.map((card) => card.id),
    ["evt_music_1"],
  );
});

test("E2E Flow: Checkout reservation math, inventory invariants, payment provider adapters, transfers, and QR gate check-in", () => {
  const reservationInput = parseCreateReservationInput({
    idempotencyKey: "resv_e2e_key_0001",
    ttlMinutes: 15,
    items: [
      { ticketClassId: "tc_vip", quantity: 1 },
      { ticketClassId: "tc_vip", quantity: 2 },
      { ticketClassId: "tc_ga", quantity: 1 },
    ],
  });
  const aggregated = aggregateReservationItems(reservationInput.items);
  assert.deepEqual(
    aggregated.map((item) => ({ id: item.ticketClassId, qty: item.quantity })),
    [
      { id: "tc_vip", qty: 3 },
      { id: "tc_ga", qty: 1 },
    ],
  );

  // Inventory invariant must reject overselling
  assertInventoryInvariant({ capacity: 10, sold: 7, activeHolds: 3, blocked: 0 });
  assert.throws(() =>
    assertInventoryInvariant({ capacity: 10, sold: 8, activeHolds: 3, blocked: 0 }),
  );

  // Checkout validation + order pricing math
  const checkoutInput = parseCheckoutInput({
    buyer: {
      name: "Hanna Tesfaye",
      email: "hanna@example.com",
      phoneNumber: "+251911223344",
    },
    attendees: [{ ticketClassId: "tc_vip", attendeeEmail: "hanna@example.com" }],
    promoCode: "EARLY10",
  });
  assert.equal(checkoutInput.buyer.email, "hanna@example.com");

  const tcMap = new Map<string, TicketClassSnapshot>([
    [
      "tc_vip",
      {
        id: "tc_vip",
        name: "VIP",
        hidden: false,
        unlockCode: null,
        salesStartAt: new Date(),
        salesEndAt: new Date(Date.now() + 3600_000),
        capacity: 50,
        perOrderLimit: 5,
        type: TicketType.VIP,
        price: new Prisma.Decimal(1000),
        currency: "ETB",
      },
    ],
  ]);

  const promoTotals = computeOrderTotals(tcMap, [{ ticketClassId: "tc_vip", quantity: 2 }], "EARLY10");
  assert.equal(promoTotals.subtotal, 2000);
  assert.equal(promoTotals.discount, 200);
  assert.equal(promoTotals.fee, 60);
  assert.equal(promoTotals.total, 1860);

  // Payment provider adapters & terminal order protection
  for (const provider of ["CHAPA", "TELEBIRR", "CBE_BIRR", "SANTIMPAY"] as const) {
    const adapter = getPaymentProviderAdapter(provider);
    assert.equal(adapter.id, provider);
    assert.ok(adapter.supportedCurrencies.includes("ETB"));
  }

  const prevWebhookSecret = process.env.CHAPA_WEBHOOK_SECRET;
  process.env.CHAPA_WEBHOOK_SECRET = "e2e_chapa_secret_987";
  try {
    const adapter = getPaymentProviderAdapter("CHAPA");
    const payload = { event: "charge.success", tx_ref: "order-555-tx", reference: "ref-99" };
    const rawBody = JSON.stringify(payload);
    const sig = crypto.createHmac("sha256", "e2e_chapa_secret_987").update(rawBody).digest("hex");

    assert.equal(adapter.verifyWebhookSignature({ rawBody, signature: sig }), true);
    assert.equal(adapter.verifyWebhookSignature({ rawBody, signature: "bad" }), false);
    assert.deepEqual(adapter.extractWebhookPayload(payload), {
      txRef: "order-555-tx",
      providerEventId: "ref-99",
    });
  } finally {
    if (prevWebhookSecret === undefined) {
      delete process.env.CHAPA_WEBHOOK_SECRET;
    } else {
      process.env.CHAPA_WEBHOOK_SECRET = prevWebhookSecret;
    }
  }

  assert.equal(
    canDowngradeOrderFromFailureCallback({
      orderStatus: OrderStatus.COMPLETED,
      attemptStatus: PaymentAttemptStatus.INITIATED,
      hasOtherCapturedAttempt: false,
    }),
    false,
  );
  assert.equal(
    canDowngradeOrderFromFailureCallback({
      orderStatus: OrderStatus.PENDING,
      attemptStatus: PaymentAttemptStatus.PROCESSING,
      hasOtherCapturedAttempt: false,
    }),
    true,
  );
  assert.equal(
    isPaymentVerificationStale({
      reservationStatus: ReservationStatus.CONFIRMED,
      reservationExpiresAt: new Date(Date.now() - 60 * 60 * 1000),
      attemptCreatedAt: new Date(Date.now() - 10 * 60 * 1000),
    }),
    false,
  );

  // Ticket transfer request/response validation
  const transferReq = parseTicketTransferRequestInput({
    toUserEmail: "friend@example.com",
    expiresInHours: 24,
    reason: "Cannot attend evening set",
  });
  assert.equal(transferReq.toUserEmail, "friend@example.com");
  const transferRes = parseTicketTransferResponseInput({ action: "ACCEPT" });
  assert.equal(transferRes.action, "ACCEPT");

  // Signed QR token generation, verification, tamper rejection, and offline gate sync sorting
  const qrSecret = "dinkinesh_qr_signing_test_secret_12345";
  const signedToken = createSignedTicketQrToken(
    {
      version: 1,
      ticketId: "tkt_101",
      buyerId: "usr_hanna",
      eventId: "evt_summit",
      boughtAt: "2026-08-15T10:00:00.000Z",
    },
    qrSecret,
  );

  const verifiedQr = verifySignedTicketQrToken(signedToken, qrSecret);
  assert.ok(verifiedQr);
  assert.equal(verifiedQr.ticketId, "tkt_101");
  assert.equal(verifiedQr.eventId, "evt_summit");

  assert.equal(verifySignedTicketQrToken(`${signedToken.slice(0, -3)}xxx`, qrSecret), null);
  assert.equal(verifySignedTicketQrToken(signedToken, "wrong_secret"), null);

  const onlineScan = parseCheckInScanInput({
    qrToken: signedToken,
    gateId: "gate_main",
    mode: CheckInMode.ONLINE,
  });
  assert.equal(onlineScan.gateId, "gate_main");

  const offlinePayload = parseOfflineCheckInSyncInput({
    scans: [
      {
        gateId: "gate_main",
        scannedAt: "2026-10-10T06:05:00.000Z",
        clientScanId: "scan_b",
        qrToken: signedToken,
      },
      {
        gateId: "gate_main",
        scannedAt: "2026-10-10T06:01:00.000Z",
        clientScanId: "scan_a",
        qrToken: signedToken,
      },
    ],
  });
  const sorted = sortOfflineCheckInScansForSync(offlinePayload.scans);
  assert.deepEqual(
    sorted.map((s) => s.clientScanId),
    ["scan_a", "scan_b"],
  );
});

test("Authorization & organization-level data isolation: cross-org organizers, scoped gate staff, and attendees remain strictly isolated", async () => {
  const eventOrgMap: Record<string, string> = {
    evt_org_a_1: "org_a",
    evt_org_a_2: "org_a",
    evt_org_b_1: "org_b",
  };

  type StoredBinding = {
    id: string;
    userId: string;
    role: Role;
    scopeType: ScopeType;
    scopeId: string;
    permissions: Prisma.JsonValue;
    createdAt: Date;
    organization?: { displayName: string } | null;
    event?: { title: string } | null;
  };

  const storedBindings: StoredBinding[] = [
    {
      id: "rb_org_a_admin",
      userId: "usr_org_a_owner",
      role: Role.ORGANIZER,
      scopeType: ScopeType.ORGANIZATION,
      scopeId: "org_a",
      permissions: ROLE_DEFAULT_PERMISSIONS[Role.ORGANIZER],
      createdAt: new Date("2026-01-01T00:00:00Z"),
      organization: { displayName: "Organization Alpha" },
    },
    {
      id: "rb_staff_evt_a1",
      userId: "usr_staff_a1",
      role: Role.STAFF,
      scopeType: ScopeType.EVENT,
      scopeId: "evt_org_a_1",
      permissions: ROLE_DEFAULT_PERMISSIONS[Role.STAFF],
      createdAt: new Date("2026-01-02T00:00:00Z"),
      event: { title: "Alpha Event 1" },
    },
    {
      id: "rb_attendee_personal",
      userId: "usr_attendee",
      role: Role.ATTENDEE,
      scopeType: ScopeType.PERSONAL,
      scopeId: "usr_attendee",
      permissions: ROLE_DEFAULT_PERMISSIONS[Role.ATTENDEE],
      createdAt: new Date("2026-01-03T00:00:00Z"),
    },
  ];

  const eventFindMock = mock.method(
    prisma.event,
    "findUnique",
    async (args: { where?: { id?: string } }) => {
      const eventId = args?.where?.id;
      if (!eventId || !eventOrgMap[eventId]) {
        return null;
      }
      return { id: eventId, orgId: eventOrgMap[eventId] } as never;
    },
  );

  const bindingFindManyMock = mock.method(
    prisma.roleBinding,
    "findMany",
    async (args: {
      where?: {
        userId?: string;
        OR?: Array<{ scopeType?: ScopeType; scopeId?: string }>;
      };
    }) => {
      const userId = args?.where?.userId;
      const orCandidates = args?.where?.OR;

      return storedBindings.filter((binding) => {
        if (userId && binding.userId !== userId) {
          return false;
        }
        if (!orCandidates || orCandidates.length === 0) {
          return true;
        }
        return orCandidates.some(
          (candidate) =>
            candidate.scopeType === binding.scopeType &&
            (candidate.scopeId === undefined || candidate.scopeId === binding.scopeId),
        );
      }) as never;
    },
  );

  try {
    // 1. Context resolution maps event -> owning organization accurately.
    assert.equal(
      await resolveOrganizationIdFromContext({ type: ScopeType.EVENT, id: "evt_org_b_1" }),
      "org_b",
    );

    // 2. Org A organizer accesses Org A and Org A events, but gets ZERO permissions in Org B or Org B events.
    const orgAInOwnOrg = await getPermissions("usr_org_a_owner", {
      type: ScopeType.ORGANIZATION,
      id: "org_a",
    });
    assert.equal(canAccess(orgAInOwnOrg, "event.manage"), true);
    assert.equal(canAccess(orgAInOwnOrg, "finance.manage"), true);
    assert.equal(canAccess(orgAInOwnOrg, "platform.admin"), false);

    const orgAInOwnEvent = await getPermissions("usr_org_a_owner", {
      type: ScopeType.EVENT,
      id: "evt_org_a_1",
    });
    assert.equal(canAccess(orgAInOwnEvent, "event.manage"), true);

    const orgAInOrgB = await getPermissions("usr_org_a_owner", {
      type: ScopeType.ORGANIZATION,
      id: "org_b",
    });
    assert.equal(orgAInOrgB.roles.length, 0);
    assert.equal(orgAInOrgB.permissions.size, 0);

    const orgAInOrgBEvent = await getPermissions("usr_org_a_owner", {
      type: ScopeType.EVENT,
      id: "evt_org_b_1",
    });
    assert.equal(orgAInOrgBEvent.roles.length, 0);
    assert.equal(orgAInOrgBEvent.permissions.size, 0);

    // 3. Event-scoped STAFF has access ONLY to assigned event, not sibling event in same org or org-level controls.
    const staffOwnEvent = await getPermissions("usr_staff_a1", {
      type: ScopeType.EVENT,
      id: "evt_org_a_1",
    });
    assert.equal(canAccess(staffOwnEvent, "checkin.scan"), true);
    assert.equal(canAccess(staffOwnEvent, "event.manage"), false);
    assert.equal(canAccess(staffOwnEvent, "finance.manage"), false);

    const staffSiblingEvent = await getPermissions("usr_staff_a1", {
      type: ScopeType.EVENT,
      id: "evt_org_a_2",
    });
    assert.equal(staffSiblingEvent.roles.length, 0);
    assert.equal(staffSiblingEvent.permissions.size, 0);

    const staffParentOrg = await getPermissions("usr_staff_a1", {
      type: ScopeType.ORGANIZATION,
      id: "org_a",
    });
    assert.equal(staffParentOrg.roles.length, 0);
    assert.equal(staffParentOrg.permissions.size, 0);

    // 4. Attendee has least-privilege PERSONAL permissions only and zero cross-tenant/cross-user access.
    const attendeeOwnPersonal = await getPermissions("usr_attendee", {
      type: ScopeType.PERSONAL,
      id: "usr_attendee",
    });
    assert.equal(canAccess(attendeeOwnPersonal, "profile.manage"), true);
    assert.equal(canAccess(attendeeOwnPersonal, "event.manage"), false);
    assert.equal(canAccess(attendeeOwnPersonal, "checkin.scan"), false);

    const attendeeInOrgA = await getPermissions("usr_attendee", {
      type: ScopeType.ORGANIZATION,
      id: "org_a",
    });
    assert.equal(attendeeInOrgA.permissions.size, 0);

    const attendeeContexts = await listUserContexts("usr_org_a_owner");
    assert.deepEqual(
      attendeeContexts.map((c) => `${c.type}:${c.id}:${c.label}`),
      ["ORGANIZATION:org_a:Organization Alpha"],
    );
  } finally {
    eventFindMock.mock.restore();
    bindingFindManyMock.mock.restore();
  }
});

test("Landing and discovery cover resolver avoids duplicate stock covers across cards while preserving custom uploads", () => {
  assert.notEqual(resolveEventFallbackImage("Health"), resolveEventFallbackImage("Sports"));
  assert.notEqual(resolveEventFallbackImage("Design"), resolveEventFallbackImage("Arts"));

  const deduplicated = assignDistinctLandingCovers(
    [
      { id: "evt-1", category: "Tech", coverImageUrl: "/images/tech-summit.jpg", galleryImages: [] },
      { id: "evt-2", category: "Tech", coverImageUrl: "/images/tech-summit.jpg", galleryImages: [] },
      { id: "evt-3", category: "Tech", coverImageUrl: "/images/tech-summit.jpg", galleryImages: [] },
      { id: "evt-4", category: "Health", coverImageUrl: "/images/hero-gathering.jpg", galleryImages: [] },
      { id: "evt-5", category: "Sports", coverImageUrl: "/images/hero-gathering.jpg", galleryImages: [] },
      { id: "evt-6", category: "Business", coverImageUrl: "https://cdn.example.com/custom-event.jpg", galleryImages: [] },
    ],
    ["/images/hero-banner.jpg"],
  );

  const urls = deduplicated.map((item) => item.coverImageUrl);
  assert.equal(new Set(urls).size, urls.length, "All assigned covers should be unique");
  assert.equal(urls.includes("/images/hero-banner.jpg"), false, "Reserved hero backdrop should stay unused");
  assert.equal(deduplicated[5]?.coverImageUrl, "https://cdn.example.com/custom-event.jpg");
});
