export async function readJsonBody<T extends Record<string, unknown> = Record<string, unknown>>(
  request: Request,
): Promise<T> {
  const raw = await request.text();
  const trimmed = raw.trim();

  if (!trimmed) {
    return {} as T;
  }

  const parsed: unknown = JSON.parse(trimmed);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new SyntaxError("JSON request body must be a JSON object.");
  }

  return parsed as T;
}
