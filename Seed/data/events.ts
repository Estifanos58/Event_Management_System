import {
  EventStatus,
  EventVisibility,
  RegistrationType,
  VenueMode,
  type Prisma,
} from "@prisma/client";
import { addDays, addHours, eventWindow } from "../utils/dates";
import { ids } from "../utils/ids";
import { pickCyclic } from "../utils/helpers";
import type { SeedEventProfile, SeedOrganizationProfile } from "./types";

export const eventImages = [
  "/images/tech-summit.jpg",
  "/images/tech-workshop.jpg",
  "/images/music-stage.jpg",
  "/images/music-acoustic.jpg",
  "/images/design-expo.jpg",
  "/images/arts-gallery.jpg",
  "/images/business-forum.jpg",
  "/images/health-wellness.jpg",
  "/images/sports-marathon.jpg",
  "/images/hero-gathering.jpg",
  "/images/hero-banner.jpg",
];

const CATEGORY_COVER_POOL: Record<string, string[]> = {
  Tech: ["/images/tech-summit.jpg", "/images/tech-workshop.jpg", "/images/hero-banner.jpg"],
  Music: ["/images/music-stage.jpg", "/images/music-acoustic.jpg", "/images/hero-gathering.jpg"],
  Design: ["/images/design-expo.jpg", "/images/arts-gallery.jpg"],
  Arts: ["/images/arts-gallery.jpg", "/images/design-expo.jpg"],
  Business: ["/images/business-forum.jpg", "/images/tech-workshop.jpg", "/images/hero-gathering.jpg"],
  Health: ["/images/health-wellness.jpg", "/images/hero-gathering.jpg"],
  Sports: ["/images/sports-marathon.jpg", "/images/hero-gathering.jpg"],
};

const REGION_TIMEZONES: Record<string, string> = {
  "Addis Ababa": "Africa/Addis_Ababa",
  Cairo: "Africa/Cairo",
  Nairobi: "Africa/Nairobi",
  Kigali: "Africa/Kigali",
  Lagos: "Africa/Lagos",
  Accra: "Africa/Accra",
  Johannesburg: "Africa/Johannesburg",
  Casablanca: "Africa/Casablanca",
  Dubai: "Asia/Dubai",
  Doha: "Asia/Qatar",
  London: "Europe/London",
  Berlin: "Europe/Berlin",
  Toronto: "America/Toronto",
  Singapore: "Asia/Singapore",
  Austin: "America/Chicago",
  Tokyo: "Asia/Tokyo",
};

type EventSeedResult = {
  profiles: SeedEventProfile[];
  events: Prisma.EventCreateManyInput[];
  scenarioEventIds: {
    soldOut: string;
    live: string;
    completed: string;
    cancelled: string;
    privateEvent: string;
    virtualEvent: string;
  };
};

type EventBlueprint = {
  title: string;
  category: string;
  description: string;
  venueBase: string;
  status: EventStatus;
  visibility: EventVisibility;
  venueMode: VenueMode;
  registrationType: RegistrationType;
  startOffsetDays: number;
  durationHours: number;
  totalCapacity: number;
  waitlistEnabled: boolean;
  scenario: SeedEventProfile["scenario"];
};

const EVENTS_PER_ORGANIZER = 12;

const EVENT_BLUEPRINTS: EventBlueprint[] = [
  {
    title: "Tech Conference 2026",
    category: "Tech",
    description:
      "A high-volume distributed systems and cloud infrastructure summit with mainstage keynotes and sold-out workshops.",
    venueBase: "Millennium Convention Hall",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 14,
    durationHours: 10,
    totalCapacity: 180,
    waitlistEnabled: true,
    scenario: "SOLD_OUT",
  },
  {
    title: "City Innovation Live Sprint",
    category: "Tech",
    description:
      "Live full-stack product sprint running across parallel engineering tracks with active gate check-ins.",
    venueBase: "Foundry Tech Commons",
    status: EventStatus.LIVE,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.HYBRID,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 0,
    durationHours: 14,
    totalCapacity: 320,
    waitlistEnabled: true,
    scenario: "LIVE",
  },
  {
    title: "AI Workshop Intensive",
    category: "Tech",
    description:
      "Hands-on applied engineering workshop covering retrieval pipelines, evaluation harnesses, and production telemetry.",
    venueBase: "Kanto Auditorium",
    status: EventStatus.COMPLETED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.APPROVAL_REQUIRED,
    startOffsetDays: -35,
    durationHours: 8,
    totalCapacity: 160,
    waitlistEnabled: false,
    scenario: "COMPLETED",
  },
  {
    title: "Music Festival Night Lights",
    category: "Music",
    description:
      "Open-air brass and electronic music showcase postponed for severe weather with automated refund tracking.",
    venueBase: "Harbor Amphitheater",
    status: EventStatus.CANCELLED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 9,
    durationHours: 12,
    totalCapacity: 600,
    waitlistEnabled: true,
    scenario: "CANCELLED",
  },
  {
    title: "Private VIP Networking Circle",
    category: "Business",
    description:
      "Invite-only executive roundtable connecting regional founders, institutional LPs, and studio directors.",
    venueBase: "Glass Atrium Suite",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PRIVATE,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.APPROVAL_REQUIRED,
    startOffsetDays: 21,
    durationHours: 5,
    totalCapacity: 80,
    waitlistEnabled: false,
    scenario: "PRIVATE",
  },
  {
    title: "Hybrid Webinar Growth Playbook",
    category: "Business",
    description:
      "Virtual-first revenue strategy briefing with interactive breakout rooms and downloadable financial models.",
    venueBase: "Digital Stage",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.VIRTUAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 6,
    durationHours: 4,
    totalCapacity: 1000,
    waitlistEnabled: false,
    scenario: "VIRTUAL",
  },
  {
    title: "Design Systems & Architecture Expo",
    category: "Design",
    description:
      "Industrial design exhibition, tactile material studies, and multi-brand design system critiques.",
    venueBase: "Travertine Gallery Pavilion",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.HYBRID,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 17,
    durationHours: 9,
    totalCapacity: 260,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Late Night Brass & Synth Sessions",
    category: "Music",
    description:
      "Intimate brick-and-timber hall concert featuring live jazz improvisation, analog synthesizers, and vinyl sets.",
    venueBase: "Spree Acoustic Hall",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 11,
    durationHours: 6,
    totalCapacity: 420,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Community Cultural Arts Forum",
    category: "Arts",
    description:
      "Live curation symposium bringing together contemporary sculptors, printmakers, and civic gallery directors.",
    venueBase: "Meridian Cultural Wing",
    status: EventStatus.LIVE,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 0,
    durationHours: 10,
    totalCapacity: 240,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Urban Endurance Half-Marathon & Clinic",
    category: "Sports",
    description:
      "Timed 21K city course accompanied by pacing clinics, recovery zones, and sports physiology panels.",
    venueBase: "Riverfront Athletic Track",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 24,
    durationHours: 7,
    totalCapacity: 750,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Preventive Health & Longevity Symposium",
    category: "Health",
    description:
      "Evidence-based sessions on sleep science, metabolic health, and workplace ergonomics with live Q&A.",
    venueBase: "Harbor Wellness Center",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.HYBRID,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 19,
    durationHours: 8,
    totalCapacity: 300,
    waitlistEnabled: false,
    scenario: "STANDARD",
  },
  {
    title: "Typography & Editorial Print Weekend",
    category: "Design",
    description:
      "Two-day intensive covering variable fonts, grid geometry, and tactile bookbinding workshops.",
    venueBase: "Oak Studio Annex",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 29,
    durationHours: 9,
    totalCapacity: 150,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "East & West Fintech Infrastructure Forum",
    category: "Business",
    description:
      "Cross-border settlement rails, treasury architecture, and merchant payout engineering panels.",
    venueBase: "Central Exchange Hall",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.HYBRID,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 12,
    durationHours: 8,
    totalCapacity: 340,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Open Source Rust & Systems Day",
    category: "Tech",
    description:
      "Low-latency networking, compiler diagnostics, and memory-safe backend services presented by core maintainers.",
    venueBase: "Atlas Engineering Theater",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 16,
    durationHours: 9,
    totalCapacity: 280,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Indie Acoustic & Chamber Showcase",
    category: "Music",
    description:
      "Unplugged evening of string quartets, acoustic songwriters, and spatial audio listening rooms.",
    venueBase: "Conservatory Loft",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 22,
    durationHours: 5,
    totalCapacity: 260,
    waitlistEnabled: false,
    scenario: "STANDARD",
  },
  {
    title: "Mindful Movement & Breathwork Retreat",
    category: "Health",
    description:
      "Guided morning mobility, breath regulation workshops, and nutrition seminars led by certified clinicians.",
    venueBase: "Botanical Atrium",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 15,
    durationHours: 6,
    totalCapacity: 140,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Regional Cycling Criterium & Fan Village",
    category: "Sports",
    description:
      "High-speed twilight circuit racing paired with bike-fit stations, mechanical booths, and spectator stands.",
    venueBase: "Metro Civic Circuit",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 28,
    durationHours: 8,
    totalCapacity: 520,
    waitlistEnabled: false,
    scenario: "STANDARD",
  },
  {
    title: "Contemporary Photography & Film Salon",
    category: "Arts",
    description:
      "35mm documentary prints, independent short film screenings, and director conversations.",
    venueBase: "Warehouse Gallery Four",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 20,
    durationHours: 7,
    totalCapacity: 210,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Platform Security Roundtable",
    category: "Tech",
    description:
      "Completed security and privacy roundtable reviewing webhook hardening and zero-trust identity architecture.",
    venueBase: "Digital Stage",
    status: EventStatus.COMPLETED,
    visibility: EventVisibility.UNLISTED,
    venueMode: VenueMode.VIRTUAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: -18,
    durationHours: 3,
    totalCapacity: 120,
    waitlistEnabled: false,
    scenario: "STANDARD",
  },
  {
    title: "Spatial Product & Ceramic Object Fair",
    category: "Design",
    description:
      "Completed studio fair spotlighting independent furniture makers, lighting designers, and ceramicists.",
    venueBase: "Foundry Design Hall",
    status: EventStatus.COMPLETED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: -22,
    durationHours: 8,
    totalCapacity: 220,
    waitlistEnabled: false,
    scenario: "STANDARD",
  },
  {
    title: "Startup Community Demo Day",
    category: "Business",
    description:
      "Early-stage product demos and seed investor office hours currently in final organizer staging.",
    venueBase: "Launchpad Garage",
    status: EventStatus.DRAFT,
    visibility: EventVisibility.UNLISTED,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.APPLICATION_BASED,
    startOffsetDays: 35,
    durationHours: 6,
    totalCapacity: 220,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "University Club Hack Jam",
    category: "Tech",
    description:
      "20-hour campus engineering marathon pending final safety and schedule review before publication.",
    venueBase: "Campus Innovation Wing",
    status: EventStatus.IN_REVIEW,
    visibility: EventVisibility.UNLISTED,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 30,
    durationHours: 20,
    totalCapacity: 300,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Future Commerce Expo",
    category: "Business",
    description:
      "Postponed regional retail and supply-chain expo awaiting finalized convention hall dates.",
    venueBase: "Riverfront Convention Hall",
    status: EventStatus.POSTPONED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.HYBRID,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 25,
    durationHours: 10,
    totalCapacity: 500,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Global Virtual Product Design Critique",
    category: "Design",
    description:
      "Live interactive portfolio review and interface motion workshop streamed for remote product teams.",
    venueBase: "Digital Stage",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.VIRTUAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 10,
    durationHours: 4,
    totalCapacity: 600,
    waitlistEnabled: false,
    scenario: "STANDARD",
  },
  {
    title: "Distributed Cloud & Observability Forum",
    category: "Tech",
    description:
      "Deep-dive architectural talks on multi-region telemetry, zero-downtime migrations, and Kubernetes cost engineering.",
    venueBase: "Babbage Auditorium",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.HYBRID,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 18,
    durationHours: 8,
    totalCapacity: 310,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Electronic Soundscape & Modular Night",
    category: "Music",
    description:
      "Quadraphonic live modular synthesis performances accompanied by generative architectural projection mapping.",
    venueBase: "Foundry Sound Room",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 13,
    durationHours: 6,
    totalCapacity: 380,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Global Rhythms Rooftop Sessions",
    category: "Music",
    description:
      "Sunset vinyl selectors, percussion ensembles, and live horn arrangements overlooking the city skyline.",
    venueBase: "Skyline Terrace",
    status: EventStatus.LIVE,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 0,
    durationHours: 7,
    totalCapacity: 290,
    waitlistEnabled: false,
    scenario: "STANDARD",
  },
  {
    title: "Industrial Craft & Materiality Week",
    category: "Design",
    description:
      "Workshops on sustainable timber fabrication, recycled aluminum casting, and tactile consumer hardware.",
    venueBase: "Atelier Craft Pavilion",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 23,
    durationHours: 8,
    totalCapacity: 190,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "B2B SaaS Revenue & Partnerships Summit",
    category: "Business",
    description:
      "Enterprise go-to-market playbooks, multi-year procurement negotiation clinics, and channel partner panels.",
    venueBase: "Meridian Executive Hall",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.HYBRID,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 26,
    durationHours: 7,
    totalCapacity: 410,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Functional Nutrition & Metabolic Lab",
    category: "Health",
    description:
      "Clinician-led workshops on glucose stability, meal timing for shift workers, and recovery biomarkers.",
    venueBase: "Vitality Medical Commons",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.HYBRID,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 14,
    durationHours: 5,
    totalCapacity: 220,
    waitlistEnabled: false,
    scenario: "STANDARD",
  },
  {
    title: "Community Sleep & Stress Recovery Clinic",
    category: "Health",
    description:
      "Practical evening protocols for circadian alignment, restorative pacing, and burnout prevention.",
    venueBase: "Cedar Wellness Loft",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.VIRTUAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 8,
    durationHours: 3,
    totalCapacity: 480,
    waitlistEnabled: false,
    scenario: "STANDARD",
  },
  {
    title: "Sports Physiotherapy & Strength Lab",
    category: "Health",
    description:
      "Joint longevity assessments, tendon loading mechanics, and active mobility drills for everyday athletes.",
    venueBase: "Summit Rehab Studio",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 27,
    durationHours: 6,
    totalCapacity: 170,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Night 10K Track & Tempo Invitational",
    category: "Sports",
    description:
      "Floodlit 10,000-meter heats with pacers across every division, post-race recovery lounges, and split timing.",
    venueBase: "Olympic Park Track",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 16,
    durationHours: 5,
    totalCapacity: 620,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Urban Padel & Doubles Open Cup",
    category: "Sports",
    description:
      "Weekend bracket tournament featuring floodlit glass courts, coaching clinics, and spectator bleachers.",
    venueBase: "Harbor Racquet Club",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 21,
    durationHours: 9,
    totalCapacity: 310,
    waitlistEnabled: false,
    scenario: "STANDARD",
  },
  {
    title: "Coastal Trail & Elevation Prep Clinic",
    category: "Sports",
    description:
      "Technical trail navigation, hydration strategy, and uphill cadence sessions with endurance coaches.",
    venueBase: "Ridge Trailhead Basecamp",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 31,
    durationHours: 6,
    totalCapacity: 240,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Printmaking & Monotype Open Studio",
    category: "Arts",
    description:
      "Guided relief printing, ink mixing demonstrations, and evening collector walkthroughs with resident artists.",
    venueBase: "Pressroom Gallery",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 13,
    durationHours: 5,
    totalCapacity: 130,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
  {
    title: "Architectural Sculpture & Light Biennale",
    category: "Arts",
    description:
      "Site-specific kinetic installations inside restored industrial vaults with curatorial audio guides.",
    venueBase: "Turbine Hall West",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.PHYSICAL,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 25,
    durationHours: 8,
    totalCapacity: 460,
    waitlistEnabled: false,
    scenario: "STANDARD",
  },
  {
    title: "Independent Theater & Spoken Word Evening",
    category: "Arts",
    description:
      "New stage monologues, ensemble readings, and playwright Q&A hosted in an intimate black-box theater.",
    venueBase: "Lantern Stagehouse",
    status: EventStatus.PUBLISHED,
    visibility: EventVisibility.PUBLIC,
    venueMode: VenueMode.HYBRID,
    registrationType: RegistrationType.OPEN,
    startOffsetDays: 19,
    durationHours: 4,
    totalCapacity: 200,
    waitlistEnabled: true,
    scenario: "STANDARD",
  },
];

export function buildEvents(input: {
  now: Date;
  orgIds?: string[];
  organizations?: SeedOrganizationProfile[];
  organizerIds: string[];
}): EventSeedResult {
  const orgLookup = new Map<string, SeedOrganizationProfile>();
  if (input.organizations) {
    for (const org of input.organizations) {
      orgLookup.set(org.id, org);
    }
  }
  const orgIds =
    input.organizations && input.organizations.length > 0
      ? input.organizations.map((org) => org.id)
      : (input.orgIds ?? []);

  const profiles: SeedEventProfile[] = [];

  input.organizerIds.forEach((organizerId, organizerIndex) => {
    for (let slotIndex = 0; slotIndex < EVENTS_PER_ORGANIZER; slotIndex += 1) {
      const absoluteIndex = organizerIndex * EVENTS_PER_ORGANIZER + slotIndex;
      const sequence = absoluteIndex + 1;
      const blueprint = pickCyclic(EVENT_BLUEPRINTS, absoluteIndex);
      const assignedOrgId = pickCyclic(orgIds, organizerIndex + slotIndex);
      const assignedOrg = orgLookup.get(assignedOrgId);
      const region = assignedOrg?.region ?? "Addis Ababa";
      const timezone = REGION_TIMEZONES[region] ?? "Africa/Addis_Ababa";

      const dayDrift =
        blueprint.status === EventStatus.LIVE
          ? 0
          : blueprint.status === EventStatus.COMPLETED
            ? -Math.max(4, (organizerIndex % 5) * 3 + slotIndex)
            : (organizerIndex % 6) * 2 + slotIndex;

      const { startAt, endAt } =
        blueprint.status === EventStatus.LIVE
          ? {
              startAt: addHours(input.now, -2),
              endAt: addHours(input.now, Math.max(8, blueprint.durationHours - 2)),
            }
          : eventWindow(
              blueprint.startOffsetDays + dayDrift,
              blueprint.durationHours,
              input.now,
            );

      const categoryPool = CATEGORY_COVER_POOL[blueprint.category] ?? eventImages;
      const coverImageUrl = pickCyclic(categoryPool, absoluteIndex);
      const galleryImages = eventImages
        .filter((img) => img !== coverImageUrl)
        .slice(absoluteIndex % 4, (absoluteIndex % 4) + 3);

      const editionSuffix = sequence <= EVENT_BLUEPRINTS.length ? "" : ` · Edition ${Math.ceil(sequence / EVENT_BLUEPRINTS.length)}`;

      profiles.push({
        sequence,
        id: ids.event(sequence),
        orgId: assignedOrgId,
        createdBy: organizerId,
        title: `${blueprint.title}${editionSuffix} (${region})`,
        category: blueprint.category,
        description: `${blueprint.description} Presented by ${assignedOrg?.displayName ?? `Organizer ${organizerIndex + 1}`} in ${region}.`,
        status: blueprint.status,
        visibility: blueprint.visibility,
        venueMode: blueprint.venueMode,
        registrationType: blueprint.registrationType,
        venueName:
          blueprint.venueMode === VenueMode.VIRTUAL ? "Online Event" : blueprint.venueBase,
        venueAddress:
          blueprint.venueMode === VenueMode.VIRTUAL
            ? null
            : `${20 + sequence} Civic Plaza, ${region}`,
        virtualMeetingUrl:
          blueprint.venueMode === VenueMode.PHYSICAL
            ? null
            : `https://meet.event-demo.local/room/${sequence}`,
        startAt,
        endAt,
        timezone,
        totalCapacity: blueprint.totalCapacity,
        waitlistEnabled: blueprint.waitlistEnabled,
        coverImageUrl,
        galleryImages,
        scenario: blueprint.scenario,
      });
    }
  });

  const events: Prisma.EventCreateManyInput[] = profiles.map((profile, index) => ({
    id: profile.id,
    orgId: profile.orgId,
    title: profile.title,
    category: profile.category,
    description: profile.description,
    coverImageUrl: profile.coverImageUrl,
    galleryImages: profile.galleryImages,
    venueMode: profile.venueMode,
    registrationType: profile.registrationType,
    venueName: profile.venueName,
    venueAddress: profile.venueAddress,
    virtualMeetingUrl: profile.virtualMeetingUrl,
    totalCapacity: profile.totalCapacity,
    waitlistEnabled: profile.waitlistEnabled,
    slug: `${profile.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}-${profile.sequence}`,
    brandingTheme: profile.sequence % 2 === 0 ? "terracotta-editorial" : "obsidian-light",
    brandingLogoUrl: null,
    brandingPrimaryColor: profile.sequence % 2 === 0 ? "#D94E28" : "#0F1419",
    brandingAccentColor: profile.sequence % 2 === 0 ? "#FDBA74" : "#D94E28",
    registrationFormConfig: {
      fields: [
        { key: "fullName", required: true },
        { key: "phone", required: false },
        { key: "company", required: profile.sequence % 3 === 0 },
      ],
    },
    confirmationEmailTemplate: "Thanks for registering. Keep this confirmation for check-in.",
    reminderEmailTemplate: "Your event starts soon. Arrive early for smooth check-in.",
    reminderLeadHours: 24,
    organizerAnnouncementTemplate: "Organizer update: agenda refinements are now published.",
    shareMessage: `Join us at ${profile.title}`,
    referralEnabled: index % 3 === 0,
    referralDefaultCode: index % 3 === 0 ? `REF${1000 + index}` : null,
    campaignTrackingEnabled: true,
    ticketSalesPaused: profile.scenario === "SOLD_OUT",
    status: profile.status,
    visibility: profile.visibility,
    startAt: profile.startAt,
    endAt: profile.endAt,
    timezone: profile.timezone,
    publishAt: addDays(profile.startAt, -10),
    version: 1,
    createdBy: profile.createdBy,
    createdAt: addHours(input.now, -Math.max(1, (profiles.length - index) * 6)),
    updatedAt: addHours(profile.startAt, -30),
  }));

  return {
    profiles,
    events,
    scenarioEventIds: {
      soldOut: profiles.find((profile) => profile.scenario === "SOLD_OUT")?.id ?? ids.event(1),
      live: profiles.find((profile) => profile.scenario === "LIVE")?.id ?? ids.event(2),
      completed: profiles.find((profile) => profile.scenario === "COMPLETED")?.id ?? ids.event(3),
      cancelled: profiles.find((profile) => profile.scenario === "CANCELLED")?.id ?? ids.event(4),
      privateEvent: profiles.find((profile) => profile.scenario === "PRIVATE")?.id ?? ids.event(5),
      virtualEvent: profiles.find((profile) => profile.scenario === "VIRTUAL")?.id ?? ids.event(6),
    },
  };
}
