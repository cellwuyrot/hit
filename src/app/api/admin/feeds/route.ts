import { getTokenFromRequest, verifyToken } from "@/lib/auth";
import { generateFeed } from "@/lib/product-feeds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const token = getTokenFromRequest(request);
  if (!token || verifyToken(token)?.role !== "admin") {
    return Response.json({ error: "Нет доступа" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const feeds = await Promise.all(["yandex", "merchant"].map(async channel => {
      const { report } = await generateFeed(channel as "yandex" | "merchant");
      return report;
    }));
    return Response.json({ feeds }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Feed inspection failed", error);
    return Response.json({ error: "Не удалось проверить выгрузки. Проверьте журнал сервера." },
      { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
