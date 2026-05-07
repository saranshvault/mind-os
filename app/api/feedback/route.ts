import { NextResponse } from "next/server";

type FeedbackBody = {
  input?: string;
  output?: {
    reflection?: string;
    insight?: string;
    pattern?: string;
    action?: string;
  };
  feedback?: "hit" | "miss";
};

export async function POST(req: Request) {
  const body = (await req.json()) as FeedbackBody;
  const { input, output, feedback } = body;

  console.log("[feedback]", { input, output, feedback });

  return NextResponse.json({ success: true }, { status: 200 });
}
