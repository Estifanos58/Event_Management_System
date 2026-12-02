import { readJsonBody } from "@/core/http/request";
import { applyModerationEnforcement } from "@/domains/moderation/service";
import { toModerationErrorResponse } from "@/domains/moderation/errors";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ eventId: string }> },
) {
  try {
    const { eventId } = await params;
    const body = await readJsonBody(request);

    const result = await applyModerationEnforcement(eventId, body);

    return Response.json({
      result,
    });
  } catch (error) {
    return toModerationErrorResponse(error);
  }
}
