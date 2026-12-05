import { TicketReleaseStrategy, TicketType, type Prisma } from "@prisma/client";
import { addDays, addHours, seedNow } from "../utils/dates";
import { ids } from "../utils/ids";
import type { SeedEventProfile, SeedTicketClassProfile } from "./types";

type TicketClassSeedResult = {
  profiles: SeedTicketClassProfile[];
  ticketClasses: Prisma.TicketClassCreateManyInput[];
};

export function buildTicketClasses(
  events: SeedEventProfile[],
  now: Date = seedNow,
): TicketClassSeedResult {
  const profiles: SeedTicketClassProfile[] = [];
  const ticketClasses: Prisma.TicketClassCreateManyInput[] = [];

  for (const event of events) {
    const includeFreeTier =
      event.scenario !== "PRIVATE" || event.sequence % 2 === 0;
    const includeEarlyBird = event.sequence % 2 === 1;
    const includePremium = event.sequence % 3 === 0;

    const tiers: Array<{
      key: string;
      name: string;
      tier: SeedTicketClassProfile["tier"];
      type: TicketType;
      price: number;
      releaseStrategy: TicketReleaseStrategy;
      capacityMultiplier: number;
      hidden: boolean;
      unlockCode: string | null;
      perOrderLimit: number;
    }> = [];

    if (includeFreeTier) {
      tiers.push({
        key: "FREE",
        name: "FREE Pass",
        tier: "FREE",
        type: TicketType.FREE,
        price: 0,
        releaseStrategy: TicketReleaseStrategy.STANDARD,
        capacityMultiplier: 0.3,
        hidden: false,
        unlockCode: null,
        perOrderLimit: 6,
      });
    }

    if (includeEarlyBird) {
      tiers.push({
        key: "EARLY_BIRD",
        name: "Early Bird Pass",
        tier: "PAID",
        type: TicketType.PAID,
        price: 25 + (event.sequence % 12) * 3,
        releaseStrategy: TicketReleaseStrategy.EARLY_BIRD,
        capacityMultiplier: 0.2,
        hidden: false,
        unlockCode: null,
        perOrderLimit: 6,
      });
    }

    tiers.push({
      key: "PAID",
      name: "Standard Pass",
      tier: "PAID",
      type: TicketType.PAID,
      price: 45 + (event.sequence % 15) * 5,
      releaseStrategy: TicketReleaseStrategy.STANDARD,
      capacityMultiplier: includeFreeTier ? 0.35 : 0.55,
      hidden: false,
      unlockCode: null,
      perOrderLimit: 8,
    });

    if (includePremium) {
      tiers.push({
        key: "PREMIUM",
        name: "Premium Pass",
        tier: "PAID",
        type: TicketType.PAID,
        price: 85 + (event.sequence % 10) * 6,
        releaseStrategy: TicketReleaseStrategy.PHASED,
        capacityMultiplier: 0.2,
        hidden: false,
        unlockCode: null,
        perOrderLimit: 5,
      });
    }

    tiers.push({
      key: "VIP",
      name: "VIP Pass",
      tier: "VIP",
      type: TicketType.VIP,
      price: 130 + (event.sequence % 12) * 10,
      releaseStrategy: TicketReleaseStrategy.DYNAMIC,
      capacityMultiplier: 0.15,
      hidden: event.scenario === "PRIVATE",
      unlockCode: event.scenario === "PRIVATE" ? `VIP-${event.sequence}` : null,
      perOrderLimit: 4,
    });

    const isFutureOrLive = event.endAt.getTime() > now.getTime();
    const salesStartAt = isFutureOrLive
      ? new Date(
          Math.min(
            addDays(now, -14).getTime(),
            addDays(event.startAt, -30).getTime(),
          ),
        )
      : addDays(event.startAt, -30);
    const salesEndAt = addHours(event.endAt, -1);

    for (const tier of tiers) {
      const id = ids.ticketClass(event.sequence, tier.key);
      const capacity = Math.max(
        20,
        Math.floor(event.totalCapacity * tier.capacityMultiplier),
      );

      profiles.push({
        id,
        eventId: event.id,
        eventSequence: event.sequence,
        name: tier.name,
        tier: tier.tier,
        price: tier.price,
        currency: "USD",
        capacity,
      });

      ticketClasses.push({
        id,
        eventId: event.id,
        name: tier.name,
        type: tier.type,
        price: tier.price,
        currency: "USD",
        salesStartAt,
        salesEndAt,
        capacity,
        perOrderLimit: tier.perOrderLimit,
        hidden: tier.hidden,
        releaseStrategy: tier.releaseStrategy,
        unlockCode: tier.unlockCode,
        dynamicPricingConfig:
          tier.key === "VIP"
            ? {
                enabled: true,
                bands: [
                  { threshold: 0.5, multiplier: 1.1 },
                  { threshold: 0.8, multiplier: 1.25 },
                ],
              }
            : undefined,
        bulkPricingConfig:
          tier.key === "PAID" || tier.key === "PREMIUM"
            ? {
                enabled: true,
                discounts: [
                  { minQuantity: 3, percentOff: 8 },
                  { minQuantity: 5, percentOff: 12 },
                ],
              }
            : undefined,
        createdAt: addDays(salesStartAt, -10),
        updatedAt: addDays(now, -1),
      });
    }
  }

  return {
    profiles,
    ticketClasses,
  };
}
