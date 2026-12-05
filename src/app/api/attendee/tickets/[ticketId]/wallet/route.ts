import { getServerSessionOrNull } from "@/core/auth/session";
import { prisma } from "@/core/db/prisma";
import { buildDigitalWalletBundle } from "@/domains/ticketing/wallet";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ ticketId: string }> },
) {
  const session = await getServerSessionOrNull();
  if (!session) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const { ticketId } = await params;
  const ticket = await prisma.ticket.findFirst({
    where: {
      id: ticketId,
      OR: [{ ownerId: session.user.id }, { attendeeId: session.user.id }],
    },
    include: {
      attendee: {
        select: { name: true, email: true },
      },
      event: {
        select: {
          id: true,
          title: true,
          venueName: true,
          venueAddress: true,
          startAt: true,
          endAt: true,
          timezone: true,
          organization: {
            select: { displayName: true },
          },
        },
      },
      ticketClass: {
        select: { id: true, name: true, type: true },
      },
      order: {
        select: { id: true, currency: true, totalAmount: true },
      },
    },
  });

  if (!ticket) {
    return Response.json({ error: "Ticket not found." }, { status: 404 });
  }

  const bundle = buildDigitalWalletBundle({
    ticketId: ticket.id,
    qrToken: ticket.qrToken,
    status: ticket.status,
    issuedAt: ticket.issuedAt,
    attendeeName: ticket.attendee.name || session.user.name,
    attendeeEmail: ticket.attendee.email || session.user.email,
    event: {
      id: ticket.event.id,
      title: ticket.event.title,
      venueName: ticket.event.venueName,
      venueAddress: ticket.event.venueAddress,
      startAt: ticket.event.startAt,
      endAt: ticket.event.endAt,
      timezone: ticket.event.timezone,
      organizationName: ticket.event.organization.displayName,
    },
    ticketClass: ticket.ticketClass,
    order: {
      id: ticket.order.id,
      currency: ticket.order.currency,
      totalAmount: ticket.order.totalAmount.toString(),
    },
  });

  const url = new URL(request.url);
  const download = url.searchParams.get("download");

  if (download === "apple") {
    return new Response(JSON.stringify(bundle.appleWallet.passJson, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="dinkinesh-pass-${ticket.id}.pkpass.json"`,
      },
    });
  }

  if (download === "google") {
    return new Response(
      JSON.stringify(
        {
          eventTicketClass: bundle.googleWallet.eventTicketClass,
          eventTicketObject: bundle.googleWallet.eventTicketObject,
        },
        null,
        2,
      ),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="dinkinesh-google-wallet-${ticket.id}.json"`,
        },
      },
    );
  }

  return Response.json({ wallet: bundle });
}
