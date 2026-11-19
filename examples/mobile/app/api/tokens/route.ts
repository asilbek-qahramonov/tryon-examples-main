import { createDecartClient } from "@decartai/sdk";
import { NextResponse } from "next/server";

export async function POST() {
  const apiKey = process.env.DECART_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "DECART_API_KEY is not set" },
      { status: 500 }
    );
  }

  try {
    const client = createDecartClient({ apiKey });
    // The SDK default is 60 s; give the shopper time for the camera prompt,
    // the network check and a camera flip before the token runs out.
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
