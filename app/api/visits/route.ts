import { NextResponse } from "next/server";

import { readData, writeData } from "@/lib/store";

export const dynamic = "force-dynamic";

// 记录一次访问（POST 用于递增计数）
export async function POST() {
  const data = await readData();
  data.visits += 1;
  await writeData(data);

  return NextResponse.json({ visits: data.visits });
}

// 查询访问人数（GET 不递增）
export async function GET() {
  const data = await readData();
  return NextResponse.json({ visits: data.visits });
}
