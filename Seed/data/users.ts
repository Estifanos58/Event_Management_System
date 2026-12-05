import type { Prisma } from "@prisma/client";
import { subDays } from "../utils/dates";
import { ids } from "../utils/ids";
import type { SeedUserProfile } from "./types";

type UserSeedResult = {
  profiles: SeedUserProfile[];
  users: Prisma.UserCreateManyInput[];
  superAdminId: string;
  adminIds: string[];
  organizerIds: string[];
  staffIds: string[];
  attendeeIds: string[];
};

const ADMIN_COUNT = 4;
const ORGANIZER_COUNT = 12;
const STAFF_COUNT = 8;
const ATTENDEE_COUNT = 28;

const GROUP_EMAIL_PREFIX: Record<SeedUserProfile["group"], string> = {
  SUPER_ADMIN: "admin",
  ORGANIZER: "organizer",
  STAFF: "staff",
  ATTENDEE: "attendee",
};

const ORGANIZER_NAMES = [
  "Selamawit Tesfaye",
  "Karim Mansour",
  "Wanjiku Kamau",
  "Jean-Paul Habimana",
  "Chidi Okafor",
  "Efua Mensah",
  "Thabo Mokoena",
  "Salma Bennani",
  "Tariq Al-Mansoori",
  "Nadia Al-Thani",
  "Eleanor Shaw",
  "Lukas Weber",
];

const STAFF_NAMES = [
  "Dawit Bekele",
  "Amira Hassan",
  "Brian Otieno",
  "Aline Mukamana",
  "Tunde Adeyemi",
  "Kofi Boateng",
  "Lerato Ndlovu",
  "Youssef Idrissi",
];

const ATTENDEE_NAMES = [
  "Mekdes Abebe",
  "Omar Farouk",
  "Grace Muthoni",
  "Eric Nshimiyimana",
  "Zainab Bello",
  "Kwame Asante",
  "Nomsa Dlamini",
  "Hajar El-Amrani",
  "Layla Rashid",
  "Hassan Kuwari",
  "Clara Davies",
  "Jonas Richter",
  "Maya Patel",
  "Kenji Takahashi",
  "Sofia Morales",
  "Daniel Cho",
  "Hanna Lindqvist",
  "Mateo Silva",
  "Noor Al-Hashimi",
  "Samuel Osei",
  "Amina Diallo",
  "Liam O'Connor",
  "Priya Nair",
  "Noah Vance",
  "Elena Rostova",
  "David Kim",
  "Chloe Laurent",
  "Ibrahim Toure",
];

const DEFAULT_DEMO_SEED_PASSWORD = "DinkineshDemo2026!";

export function resolveSeedPassword(): string {
  const configured = process.env.SEED_USER_PASSWORD?.trim();
  if (configured) {
    return configured;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SEED_USER_PASSWORD must be explicitly configured when seeding in production.",
    );
  }

  return DEFAULT_DEMO_SEED_PASSWORD;
}

function buildProfile(
  index: number,
  sequence: number,
  name: string,
  group: SeedUserProfile["group"],
): SeedUserProfile {
  const emailPrefix = GROUP_EMAIL_PREFIX[group];

  return {
    id: ids.user(index),
    name,
    email: `${emailPrefix}.${sequence}@event-demo.local`,
    password: resolveSeedPassword(),
    group,
  };
}

export function buildUsers(now: Date): UserSeedResult {
  const profiles: SeedUserProfile[] = [];
  let nextIndex = 1;

  for (let adminSequence = 1; adminSequence <= ADMIN_COUNT; adminSequence += 1) {
    profiles.push(
      buildProfile(
        nextIndex,
        adminSequence,
        adminSequence === 1 ? "Platform Super Admin" : `Platform Admin ${adminSequence}`,
        "SUPER_ADMIN",
      ),
    );
    nextIndex += 1;
  }

  for (let organizerSequence = 1; organizerSequence <= ORGANIZER_COUNT; organizerSequence += 1) {
    profiles.push(
      buildProfile(
        nextIndex,
        organizerSequence,
        ORGANIZER_NAMES[organizerSequence - 1] ?? `Organizer ${organizerSequence}`,
        "ORGANIZER",
      ),
    );
    nextIndex += 1;
  }

  for (let staffSequence = 1; staffSequence <= STAFF_COUNT; staffSequence += 1) {
    profiles.push(
      buildProfile(
        nextIndex,
        staffSequence,
        STAFF_NAMES[staffSequence - 1] ?? `Gate Staff ${staffSequence}`,
        "STAFF",
      ),
    );
    nextIndex += 1;
  }

  for (let attendeeSequence = 1; attendeeSequence <= ATTENDEE_COUNT; attendeeSequence += 1) {
    profiles.push(
      buildProfile(
        nextIndex,
        attendeeSequence,
        ATTENDEE_NAMES[attendeeSequence - 1] ?? `Attendee ${attendeeSequence}`,
        "ATTENDEE",
      ),
    );
    nextIndex += 1;
  }

  const users: Prisma.UserCreateManyInput[] = profiles.map((profile, offset) => ({
    id: profile.id,
    name: profile.name,
    email: profile.email,
    emailVerified: profile.group !== "ATTENDEE" || offset % 2 === 0,
    image: null,
    createdAt: subDays(now, Math.max(1, 180 - offset * 2)),
    updatedAt: subDays(now, 16 - (offset % 12)),
  }));

  return {
    profiles,
    users,
    superAdminId: ids.user(1),
    adminIds: profiles
      .filter((profile) => profile.group === "SUPER_ADMIN")
      .map((profile) => profile.id),
    organizerIds: profiles
      .filter((profile) => profile.group === "ORGANIZER")
      .map((profile) => profile.id),
    staffIds: profiles.filter((profile) => profile.group === "STAFF").map((profile) => profile.id),
    attendeeIds: profiles
      .filter((profile) => profile.group === "ATTENDEE")
      .map((profile) => profile.id),
  };
}
