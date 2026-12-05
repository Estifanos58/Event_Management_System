import { Prisma, ScopeType } from "@prisma/client";
import { writeAuditEvent } from "@/core/audit/audit";
import { prisma } from "@/core/db/prisma";
import { createAccessContext, requirePermission } from "@/domains/identity/guards";
import { parseVenueLayout, venueLayoutSchema } from "@/domains/events/venue-layout";
import { toEventErrorResponse } from "@/domains/events/errors";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  try {
    const { eventId } = await params;
    await requirePermission({
      context: createAccessContext(ScopeType.EVENT, eventId),
      permission: "event.read",
      action: "event.venue_layout.read",
      targetType: "Event",
      targetId: eventId,
    });

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        venueName: true,
        venueLayout: true,
        ticketClasses: {
          orderBy: { price: "asc" },
          select: {
            id: true,
            name: true,
            type: true,
            capacity: true,
          },
        },
        gates: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    });

    if (!event) {
      return Response.json({ error: "Event not found." }, { status: 404 });
    }

    return Response.json({
      eventId: event.id,
      title: event.title,
      venueName: event.venueName,
      venueLayout: parseVenueLayout(event.venueLayout),
      ticketClasses: event.ticketClasses,
      gates: event.gates,
    });
  } catch (error) {
    return toEventErrorResponse(error);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  try {
    const { eventId } = await params;
    const { session } = await requirePermission({
      context: createAccessContext(ScopeType.EVENT, eventId),
      permission: "event.manage",
      action: "event.venue_layout.update",
      targetType: "Event",
      targetId: eventId,
    });

    const body = (await request.json().catch(() => null)) as unknown;
    const parsed = venueLayoutSchema.parse(body);

    const existing = await prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        venueLayout: true,
      },
    });

    if (!existing) {
      return Response.json({ error: "Event not found." }, { status: 404 });
    }

    const updated = await prisma.event.update({
      where: { id: eventId },
      data: {
        venueLayout: parsed as Prisma.InputJsonValue,
        version: { increment: 1 },
      },
      select: {
        id: true,
        venueLayout: true,
        version: true,
      },
    });

    await writeAuditEvent({
      actorId: session.user.id,
      action: "event.venue_layout.updated",
      scopeType: ScopeType.EVENT,
      scopeId: eventId,
      targetType: "Event",
      targetId: eventId,
      oldValue: {
        hasVenueLayout: Boolean(existing.venueLayout),
      },
      newValue: {
        preset: parsed.preset,
        zoneCount: parsed.zones.length,
        gateCount: parsed.gates.length,
        version: updated.version,
      },
    });

    return Response.json({
      eventId: updated.id,
      venueLayout: parsed,
      version: updated.version,
    });
  } catch (error) {
    return toEventErrorResponse(error);
  }
}
