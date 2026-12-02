import {
  EventStatus,
  EventVisibility,
  Prisma,
  RegistrationType,
  TicketReleaseStrategy,
  TicketType,
  VenueMode,
} from "@prisma/client";
import { z } from "zod";
import { isValidIanaTimezone } from "@/core/time/timezone";
import { normalizeEventCategory } from "@/domains/events/categories";
import { EventDomainError } from "@/domains/events/errors";
import {
  EVENT_DUPLICATE_MODES,
  type EventBasicsInput,
  type EventDraftInput,
  type EventDuplicateMode,
  type EventExperienceInput,
  type EventGateInput,
  type EventSalesPauseInput,
  type EventSessionInput,
  type EventStaffAssignmentInput,
  type EventTicketClassInput,
  type EventTransitionInput,
} from "@/domains/events/types";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COLOR_PATTERN = /^#(?:[0-9a-fA-F]{6})$/;
const REFERRAL_CODE_PATTERN = /^[A-Z0-9_-]+$/;
const MAX_GALLERY_IMAGES = 12;

export const draftPayloadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Event title must contain at least 3 characters.")
    .max(160, "Event title cannot exceed 160 characters."),
  description: z
    .string()
    .trim()
    .max(4000, "Description cannot exceed 4000 characters.")
    .optional(),
  category: z
    .string()
    .trim()
    .max(80, "Category cannot exceed 80 characters.")
    .nullable()
    .optional(),
  coverImageUrl: z.url("Cover image URL must be a valid URL.").optional(),
  galleryImages: z.unknown().optional(),
  visibility: z.enum(EventVisibility),
  venueMode: z.enum(VenueMode),
  registrationType: z.enum(RegistrationType),
  venueName: z
    .string()
    .trim()
    .max(160, "Venue name cannot exceed 160 characters.")
    .optional(),
  venueAddress: z
    .string()
    .trim()
    .max(400, "Venue address cannot exceed 400 characters.")
    .optional(),
  virtualMeetingUrl: z.url("Virtual meeting URL must be a valid URL.").optional(),
  totalCapacity: z.coerce
    .number()
    .int("Total capacity must be an integer.")
    .min(1, "Total capacity must be at least 1.")
    .max(1000000, "Total capacity cannot exceed 1000000.")
    .optional(),
  waitlistEnabled: z.boolean().optional(),
  timezone: z
    .string()
    .trim()
    .min(2, "Timezone is required.")
    .max(80, "Timezone cannot exceed 80 characters.")
    .refine((value) => isValidIanaTimezone(value), {
      message: "Timezone must be a valid IANA timezone identifier (e.g. Africa/Addis_Ababa or UTC).",
    }),
  startAt: z.coerce.date({
    error: "Start date and time is required.",
  }),
  endAt: z.coerce.date({
    error: "End date and time is required.",
  }),
  publishAt: z.coerce.date().optional(),
  seedSession: z
    .object({
      title: z
        .string()
        .trim()
        .min(2, "Session title must contain at least 2 characters.")
        .max(140, "Session title cannot exceed 140 characters."),
      room: z
        .string()
        .trim()
        .max(140, "Session room cannot exceed 140 characters.")
        .optional(),
      capacity: z.coerce
        .number()
        .int("Session capacity must be an integer.")
        .min(1, "Session capacity must be at least 1.")
        .max(200000, "Session capacity cannot exceed 200000."),
      waitlistEnabled: z.boolean().optional(),
    })
    .optional(),
});

export const basicsPayloadSchema = draftPayloadSchema.omit({
  seedSession: true,
});

export const transitionPayloadSchema = z.object({
  nextStatus: z.enum(EventStatus),
  reason: z
    .string()
    .trim()
    .max(240, "Transition reason cannot exceed 240 characters.")
    .optional(),
});

export const duplicatePayloadSchema = z.object({
  mode: z.enum(EVENT_DUPLICATE_MODES).optional(),
});

export const eventSessionPayloadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Session title must contain at least 2 characters.")
    .max(140, "Session title cannot exceed 140 characters."),
  startAt: z.coerce.date({
    error: "Session start date and time is required.",
  }),
  endAt: z.coerce.date({
    error: "Session end date and time is required.",
  }),
  room: z
    .string()
    .trim()
    .max(140, "Session room cannot exceed 140 characters.")
    .optional(),
  capacity: z.coerce
    .number()
    .int("Session capacity must be an integer.")
    .min(1, "Session capacity must be at least 1.")
    .max(200000, "Session capacity cannot exceed 200000."),
  waitlistEnabled: z.boolean().optional(),
});

export const eventGatePayloadSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Gate name must contain at least 2 characters.")
    .max(100, "Gate name cannot exceed 100 characters."),
  code: z
    .string()
    .trim()
    .max(40, "Gate code cannot exceed 40 characters.")
    .optional(),
  allowedTicketClassIds: z
    .array(z.string().trim().min(1, "Ticket class id is required."))
    .optional(),
});

export const eventStaffAssignmentPayloadSchema = z.object({
  staffEmail: z.email("Staff email must be a valid email address."),
  gateId: z.string().trim().min(1, "Gate id is required.").optional(),
  assignmentRole: z
    .string()
    .trim()
    .max(80, "Assignment role cannot exceed 80 characters.")
    .optional(),
});

export const eventTicketClassPayloadSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ticket class name must contain at least 2 characters.")
    .max(120, "Ticket class name cannot exceed 120 characters."),
  type: z.enum(TicketType),
  price: z.coerce
    .number()
    .min(0, "Ticket class price cannot be negative.")
    .max(1000000000, "Ticket class price is too large."),
  currency: z
    .string()
    .trim()
    .length(3, "Currency must be a 3-letter code.")
    .transform((value) => value.toUpperCase()),
  salesStartAt: z.coerce.date({
    error: "Ticket sales start date and time is required.",
  }),
  salesEndAt: z.coerce.date({
    error: "Ticket sales end date and time is required.",
  }),
  capacity: z.coerce
    .number()
    .int("Ticket class capacity must be an integer.")
    .min(1, "Ticket class capacity must be at least 1.")
    .max(200000, "Ticket class capacity cannot exceed 200000."),
  perOrderLimit: z.coerce
    .number()
    .int("Per-order limit must be an integer.")
    .min(1, "Per-order limit must be at least 1.")
    .max(1000, "Per-order limit cannot exceed 1000."),
  hidden: z.boolean().optional(),
  releaseStrategy: z.enum(TicketReleaseStrategy),
  unlockCode: z
    .string()
    .trim()
    .max(64, "Unlock code cannot exceed 64 characters.")
    .optional(),
  dynamicPricingConfig: z.unknown().optional(),
  bulkPricingConfig: z.unknown().optional(),
});

export const eventExperiencePayloadSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3, "Custom URL slug must contain at least 3 characters.")
    .max(120, "Custom URL slug cannot exceed 120 characters.")
    .regex(
      SLUG_PATTERN,
      "Custom URL slug must contain only lowercase letters, numbers, and dashes.",
    )
    .optional(),
  brandingTheme: z
    .string()
    .trim()
    .max(64, "Branding theme cannot exceed 64 characters.")
    .optional(),
  brandingLogoUrl: z.url("Branding logo URL must be a valid URL.").optional(),
  brandingPrimaryColor: z
    .string()
    .trim()
    .regex(COLOR_PATTERN, "Primary color must be a valid hex color (e.g. #0EA5E9).")
    .optional(),
  brandingAccentColor: z
    .string()
    .trim()
    .regex(COLOR_PATTERN, "Accent color must be a valid hex color (e.g. #14B8A6).")
    .optional(),
  registrationFormConfig: z.unknown().optional(),
  confirmationEmailTemplate: z
    .string()
    .trim()
    .max(6000, "Confirmation email template cannot exceed 6000 characters.")
    .optional(),
  reminderEmailTemplate: z
    .string()
    .trim()
    .max(6000, "Reminder email template cannot exceed 6000 characters.")
    .optional(),
  reminderLeadHours: z.coerce
    .number()
    .int("Reminder lead hours must be an integer.")
    .min(1, "Reminder lead hours must be at least 1.")
    .max(720, "Reminder lead hours cannot exceed 720.")
    .optional(),
  organizerAnnouncementTemplate: z
    .string()
    .trim()
    .max(6000, "Organizer announcement template cannot exceed 6000 characters.")
    .optional(),
  shareMessage: z
    .string()
    .trim()
    .max(500, "Share message cannot exceed 500 characters.")
    .optional(),
  referralEnabled: z.boolean().optional(),
  referralDefaultCode: z
    .string()
    .trim()
    .max(40, "Referral default code cannot exceed 40 characters.")
    .regex(
      REFERRAL_CODE_PATTERN,
      "Referral default code can contain only uppercase letters, numbers, underscore, and dash.",
    )
    .optional(),
  campaignTrackingEnabled: z.boolean().optional(),
});

export const eventSalesPausePayloadSchema = z.object({
  paused: z.boolean(),
  reason: z
    .string()
    .trim()
    .max(240, "Ticket sales control reason cannot exceed 240 characters.")
    .optional(),
});

export function normalizeOptionalText(value?: string | null): string | undefined {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
}

function resolveCategoryPatch(
  rawCategory: unknown,
): string | null | undefined {
  if (rawCategory === undefined) {
    return undefined;
  }

  if (rawCategory === null) {
    return null;
  }

  if (typeof rawCategory === "string") {
    const normalized = normalizeEventCategory(rawCategory);
    return normalized ?? null;
  }

  return undefined;
}

export function parseOptionalJsonConfig(
  value: unknown,
  fieldLabel: string,
): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  if (typeof value === "string") {
    const trimmed = value.trim();

    if (!trimmed) {
      return undefined;
    }

    try {
      return JSON.parse(trimmed) as Prisma.InputJsonValue;
    } catch {
      throw new EventDomainError(
        400,
        "BAD_REQUEST",
        `${fieldLabel} must be valid JSON.`,
      );
    }
  }

  if (typeof value === "object") {
    return value as Prisma.InputJsonValue;
  }

  throw new EventDomainError(
    400,
    "BAD_REQUEST",
    `${fieldLabel} must be a JSON object or array.`,
  );
}

export function assertHttpUrl(value: string, fieldLabel: string) {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new EventDomainError(
      400,
      "BAD_REQUEST",
      `${fieldLabel} must be a valid URL.`,
    );
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new EventDomainError(
      400,
      "BAD_REQUEST",
      `${fieldLabel} must use http or https.`,
    );
  }
}

export function parseOptionalGalleryImageUrls(value: unknown): string[] | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  let rawValues: unknown = value;

  if (typeof value === "string") {
    const trimmed = value.trim();

    if (!trimmed) {
      return undefined;
    }

    if (trimmed.startsWith("[")) {
      try {
        rawValues = JSON.parse(trimmed);
      } catch {
        throw new EventDomainError(
          400,
          "BAD_REQUEST",
          "Gallery images must be valid JSON or a newline-separated URL list.",
        );
      }
    } else {
      rawValues = trimmed
        .split(/[\n,]/g)
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    }
  }

  if (!Array.isArray(rawValues)) {
    throw new EventDomainError(
      400,
      "BAD_REQUEST",
      "Gallery images must be an array of URLs.",
    );
  }

  const normalized = Array.from(
    new Set(
      rawValues
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter((item) => item.length > 0),
    ),
  );

  if (normalized.length === 0) {
    return undefined;
  }

  if (normalized.length > MAX_GALLERY_IMAGES) {
    throw new EventDomainError(
      400,
      "BAD_REQUEST",
      `Gallery images cannot exceed ${MAX_GALLERY_IMAGES} URLs.`,
    );
  }

  for (let index = 0; index < normalized.length; index += 1) {
    assertHttpUrl(normalized[index], `Gallery image URL at position ${index + 1}`);
  }

  return normalized;
}

export function assertScheduleWindow(startAt: Date, endAt: Date, publishAt?: Date) {
  if (startAt.getTime() >= endAt.getTime()) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Event end time must be after start time.",
    );
  }

  if (publishAt && publishAt.getTime() > endAt.getTime()) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Publish date cannot be after event end time.",
    );
  }
}

export function assertVenueAndRegistrationConfiguration(input: {
  venueMode: VenueMode;
  registrationType: RegistrationType;
  venueName?: string;
  venueAddress?: string;
  virtualMeetingUrl?: string;
  totalCapacity?: number;
}) {
  const hasPhysicalVenue = Boolean(input.venueName || input.venueAddress);

  if (input.venueMode !== VenueMode.VIRTUAL && !hasPhysicalVenue) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Physical and hybrid events require a venue name or address.",
    );
  }

  if (
    (input.venueMode === VenueMode.VIRTUAL || input.venueMode === VenueMode.HYBRID) &&
    !input.virtualMeetingUrl
  ) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Virtual and hybrid events require a virtual meeting URL.",
    );
  }

  if (
    input.registrationType !== RegistrationType.OPEN &&
    input.totalCapacity === undefined
  ) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Restricted registration modes require total capacity to be set.",
    );
  }
}

export function parseEventDraftInput(payload: unknown): EventDraftInput {
  const source = (payload ?? {}) as Record<string, unknown>;
  const parsed = draftPayloadSchema.parse({
    ...source,
    coverImageUrl:
      typeof source.coverImageUrl === "string"
        ? normalizeOptionalText(source.coverImageUrl)
        : undefined,
    virtualMeetingUrl:
      typeof source.virtualMeetingUrl === "string"
        ? normalizeOptionalText(source.virtualMeetingUrl)
        : undefined,
  });
  const description = normalizeOptionalText(parsed.description);
  const category = normalizeEventCategory(parsed.category);
  const venueName = normalizeOptionalText(parsed.venueName);
  const venueAddress = normalizeOptionalText(parsed.venueAddress);
  const galleryImages = parseOptionalGalleryImageUrls(parsed.galleryImages);

  if (parsed.coverImageUrl) {
    assertHttpUrl(parsed.coverImageUrl, "Cover image URL");
  }

  assertScheduleWindow(parsed.startAt, parsed.endAt, parsed.publishAt);
  assertVenueAndRegistrationConfiguration({
    venueMode: parsed.venueMode,
    registrationType: parsed.registrationType,
    venueName,
    venueAddress,
    virtualMeetingUrl: parsed.virtualMeetingUrl,
    totalCapacity: parsed.totalCapacity,
  });

  return {
    title: parsed.title,
    description,
    category,
    coverImageUrl: parsed.coverImageUrl,
    galleryImages,
    visibility: parsed.visibility,
    venueMode: parsed.venueMode,
    registrationType: parsed.registrationType,
    venueName,
    venueAddress,
    virtualMeetingUrl: parsed.virtualMeetingUrl,
    totalCapacity: parsed.totalCapacity,
    waitlistEnabled: parsed.waitlistEnabled ?? false,
    timezone: parsed.timezone,
    startAt: parsed.startAt,
    endAt: parsed.endAt,
    publishAt: parsed.publishAt,
    seedSession: parsed.seedSession
      ? {
          title: parsed.seedSession.title,
          room: normalizeOptionalText(parsed.seedSession.room),
          capacity: parsed.seedSession.capacity,
          waitlistEnabled: parsed.seedSession.waitlistEnabled ?? false,
        }
      : undefined,
  };
}

export function parseEventBasicsInput(
  payload: unknown,
): Omit<EventBasicsInput, "category"> & { category?: string | null } {
  const source = (payload ?? {}) as Record<string, unknown>;
  const parsed = basicsPayloadSchema.parse({
    ...source,
    coverImageUrl:
      typeof source.coverImageUrl === "string"
        ? normalizeOptionalText(source.coverImageUrl)
        : undefined,
    virtualMeetingUrl:
      typeof source.virtualMeetingUrl === "string"
        ? normalizeOptionalText(source.virtualMeetingUrl)
        : undefined,
  });
  const description = normalizeOptionalText(parsed.description);
  const category = resolveCategoryPatch(source.category);
  const venueName = normalizeOptionalText(parsed.venueName);
  const venueAddress = normalizeOptionalText(parsed.venueAddress);
  const galleryImages = parseOptionalGalleryImageUrls(parsed.galleryImages);

  if (parsed.coverImageUrl) {
    assertHttpUrl(parsed.coverImageUrl, "Cover image URL");
  }

  assertScheduleWindow(parsed.startAt, parsed.endAt, parsed.publishAt);
  assertVenueAndRegistrationConfiguration({
    venueMode: parsed.venueMode,
    registrationType: parsed.registrationType,
    venueName,
    venueAddress,
    virtualMeetingUrl: parsed.virtualMeetingUrl,
    totalCapacity: parsed.totalCapacity,
  });

  return {
    title: parsed.title,
    description,
    category,
    coverImageUrl: parsed.coverImageUrl,
    galleryImages,
    visibility: parsed.visibility,
    venueMode: parsed.venueMode,
    registrationType: parsed.registrationType,
    venueName,
    venueAddress,
    virtualMeetingUrl: parsed.virtualMeetingUrl,
    totalCapacity: parsed.totalCapacity,
    waitlistEnabled: parsed.waitlistEnabled ?? false,
    timezone: parsed.timezone,
    startAt: parsed.startAt,
    endAt: parsed.endAt,
    publishAt: parsed.publishAt,
  };
}

export function parseEventTransitionInput(payload: unknown): EventTransitionInput {
  const parsed = transitionPayloadSchema.parse(payload);

  return {
    nextStatus: parsed.nextStatus,
    reason: normalizeOptionalText(parsed.reason),
  };
}

export function parseEventDuplicateMode(payload: unknown): EventDuplicateMode {
  const parsed = duplicatePayloadSchema.parse(payload);
  return parsed.mode ?? "WITHOUT_ATTENDEES";
}

export function parseEventSessionInput(payload: unknown): EventSessionInput {
  const parsed = eventSessionPayloadSchema.parse(payload);
  const room = normalizeOptionalText(parsed.room);

  if (parsed.startAt.getTime() >= parsed.endAt.getTime()) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Session end time must be after start time.",
    );
  }

  return {
    title: parsed.title,
    startAt: parsed.startAt,
    endAt: parsed.endAt,
    room,
    capacity: parsed.capacity,
    waitlistEnabled: parsed.waitlistEnabled ?? false,
  };
}

export function parseEventGateInput(payload: unknown): EventGateInput {
  const parsed = eventGatePayloadSchema.parse(payload);
  const allowedTicketClassIds = Array.from(
    new Set(parsed.allowedTicketClassIds ?? []),
  );

  return {
    name: parsed.name,
    code: normalizeOptionalText(parsed.code),
    allowedTicketClassIds,
  };
}

export function parseEventStaffAssignmentInput(
  payload: unknown,
): EventStaffAssignmentInput {
  const parsed = eventStaffAssignmentPayloadSchema.parse(payload);

  return {
    staffEmail: parsed.staffEmail,
    gateId: normalizeOptionalText(parsed.gateId),
    assignmentRole: normalizeOptionalText(parsed.assignmentRole),
  };
}

export function parseEventTicketClassInput(payload: unknown): EventTicketClassInput {
  const source = (payload ?? {}) as Record<string, unknown>;
  const parsed = eventTicketClassPayloadSchema.parse({
    ...source,
    unlockCode:
      typeof source.unlockCode === "string"
        ? normalizeOptionalText(source.unlockCode)
        : undefined,
  });

  if (parsed.salesStartAt.getTime() >= parsed.salesEndAt.getTime()) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Ticket sales end time must be after sales start time.",
    );
  }

  if (parsed.perOrderLimit > parsed.capacity) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Per-order limit cannot exceed ticket class capacity.",
    );
  }

  if (parsed.type === TicketType.FREE && parsed.price !== 0) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "FREE ticket classes must have a price of 0.",
    );
  }

  if (parsed.type !== TicketType.FREE && parsed.price <= 0) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Paid ticket classes must have a price greater than 0.",
    );
  }

  return {
    name: parsed.name,
    type: parsed.type,
    price: parsed.price,
    currency: parsed.currency,
    salesStartAt: parsed.salesStartAt,
    salesEndAt: parsed.salesEndAt,
    capacity: parsed.capacity,
    perOrderLimit: parsed.perOrderLimit,
    hidden: parsed.hidden ?? false,
    releaseStrategy: parsed.releaseStrategy,
    unlockCode: parsed.unlockCode,
    dynamicPricingConfig: parseOptionalJsonConfig(
      parsed.dynamicPricingConfig,
      "Dynamic pricing config",
    ),
    bulkPricingConfig: parseOptionalJsonConfig(
      parsed.bulkPricingConfig,
      "Bulk pricing config",
    ),
  };
}

export function parseEventExperienceInput(payload: unknown): EventExperienceInput {
  const source = (payload ?? {}) as Record<string, unknown>;
  const parsed = eventExperiencePayloadSchema.parse({
    ...source,
    slug: typeof source.slug === "string" ? normalizeOptionalText(source.slug) : undefined,
    brandingTheme:
      typeof source.brandingTheme === "string"
        ? normalizeOptionalText(source.brandingTheme)
        : undefined,
    brandingLogoUrl:
      typeof source.brandingLogoUrl === "string"
        ? normalizeOptionalText(source.brandingLogoUrl)
        : undefined,
    brandingPrimaryColor:
      typeof source.brandingPrimaryColor === "string"
        ? normalizeOptionalText(source.brandingPrimaryColor)
        : undefined,
    brandingAccentColor:
      typeof source.brandingAccentColor === "string"
        ? normalizeOptionalText(source.brandingAccentColor)
        : undefined,
    confirmationEmailTemplate:
      typeof source.confirmationEmailTemplate === "string"
        ? normalizeOptionalText(source.confirmationEmailTemplate)
        : undefined,
    reminderEmailTemplate:
      typeof source.reminderEmailTemplate === "string"
        ? normalizeOptionalText(source.reminderEmailTemplate)
        : undefined,
    organizerAnnouncementTemplate:
      typeof source.organizerAnnouncementTemplate === "string"
        ? normalizeOptionalText(source.organizerAnnouncementTemplate)
        : undefined,
    shareMessage:
      typeof source.shareMessage === "string"
        ? normalizeOptionalText(source.shareMessage)
        : undefined,
    referralDefaultCode:
      typeof source.referralDefaultCode === "string"
        ? normalizeOptionalText(source.referralDefaultCode)?.toUpperCase()
        : undefined,
  });

  if (parsed.referralEnabled && !parsed.referralDefaultCode) {
    throw new EventDomainError(
      422,
      "UNPROCESSABLE_EVENT",
      "Referral default code is required when referral tracking is enabled.",
    );
  }

  return {
    slug: parsed.slug,
    brandingTheme: parsed.brandingTheme,
    brandingLogoUrl: parsed.brandingLogoUrl,
    brandingPrimaryColor: parsed.brandingPrimaryColor,
    brandingAccentColor: parsed.brandingAccentColor,
    registrationFormConfig: parseOptionalJsonConfig(
      parsed.registrationFormConfig,
      "Registration form config",
    ),
    confirmationEmailTemplate: parsed.confirmationEmailTemplate,
    reminderEmailTemplate: parsed.reminderEmailTemplate,
    reminderLeadHours: parsed.reminderLeadHours,
    organizerAnnouncementTemplate: parsed.organizerAnnouncementTemplate,
    shareMessage: parsed.shareMessage,
    referralEnabled: parsed.referralEnabled ?? false,
    referralDefaultCode: parsed.referralDefaultCode,
    campaignTrackingEnabled: parsed.campaignTrackingEnabled ?? false,
  };
}

export function parseEventSalesPauseInput(payload: unknown): EventSalesPauseInput {
  const parsed = eventSalesPausePayloadSchema.parse(payload);

  return {
    paused: parsed.paused,
    reason: normalizeOptionalText(parsed.reason),
  };
}
