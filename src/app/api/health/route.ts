export async function GET() {
  return Response.json(
    {
      status: "ok",
      service: "dinkinesh-eems",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
