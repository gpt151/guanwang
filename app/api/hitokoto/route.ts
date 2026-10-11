import { NextResponse } from "next/server";

import { FALLBACK_QUOTE, fetchHitokoto } from "@/lib/hitokoto";

export const dynamic = "force-dynamic";

export async function GET() {
  const quote = await fetchHitokoto();

  return NextResponse.json({ hitokoto: quote || FALLBACK_QUOTE });
}
