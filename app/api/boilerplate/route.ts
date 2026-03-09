import { NextRequest, NextResponse } from "next/server";
import { generateReactNativeBoilerplate } from "@/lib/boilerplate";

export const runtime = "nodejs";

type RequestPayload = {
  appName?: string;
  bundleId?: string;
  platform?: string;
};

export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json()) as RequestPayload;

    if (payload.platform && payload.platform !== "react-native-cli") {
      return NextResponse.json(
        { message: "Only React Native CLI is enabled right now. Expo is coming soon." },
        { status: 400 },
      );
    }

    const appName = payload.appName?.trim() ?? "";
    const bundleId = payload.bundleId?.trim() ?? "";

    const result = await generateReactNativeBoilerplate({
      appName,
      bundleId,
    });

    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${result.fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to generate boilerplate.";
    return NextResponse.json({ message }, { status: 400 });
  }
}
