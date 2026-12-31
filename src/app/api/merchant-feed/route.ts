import { feedResponse } from "@/lib/product-feeds";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET() { return feedResponse("merchant"); }
