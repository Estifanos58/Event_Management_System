import { readJsonBody } from "@/core/http/request";
import { sendOrganizerAnnouncement } from "@/domains/notifications/service";
import { toNotificationErrorResponse } from "@/domains/notifications/errors";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  try {
    const { eventId } = await params;
    const body = await readJsonBody(request);

    const result = await sendOrganizerAnnouncement(eventId, body);

    return Response.json({
      result,
    });
  } catch (error) {
    return toNotificationErrorResponse(error);
  }
}
