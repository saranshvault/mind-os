import { NextResponse } from "next/server";
import { analyzeThoughts } from "@/lib/brain";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { thoughts?: string };
    const thoughts = body?.thoughts?.trim();

    if (!thoughts) {
      return NextResponse.json({ error: "Please provide thoughts." }, { status: 400 });
    }

    const result = await analyzeThoughts({ thoughts });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
