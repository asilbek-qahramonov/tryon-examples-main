import { createDecartClient } from "@decartai/sdk";
import { NextResponse } from "next/server";
import { getApiKey } from "@/lib/settings-store";

export async function POST() {
  const apiKey = getApiKey("decart");
  if (!apiKey) {
    return NextResponse.json(
      { error: "DECART_API_KEY is not set" },
      { status: 500 }
    );
  }

  try {
    const client = createDecartClient({ apiKey });
    // The SDK default is 60 s; leave room for the camera prompt and framing.
    const token = await client.tokens.create({ expiresIn: 600 });
    return NextResponse.json(token);
  } catch (error) {
    console.error("Failed to create token:", error);
    return NextResponse.json(
      { error: "Failed to create token" },
      { status: 500 }
    );
  }
}
