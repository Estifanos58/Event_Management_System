import { readJsonBody } from "@/core/http/request";
import {
  getMyNotificationPreferences,
  updateMyNotificationPreferences,
} from "@/domains/notifications/service";
import { toNotificationErrorResponse } from "@/domains/notifications/errors";

export async function GET() {
  try {
    const preferences = await getMyNotificationPreferences();

    return Response.json({
      preferences,
    });
  } catch (error) {
    return toNotificationErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await readJsonBody(request);
    const preferences = await updateMyNotificationPreferences(body);

    return Response.json({
      preferences,
    });
  } catch (error) {
    return toNotificationErrorResponse(error);
  }
}
