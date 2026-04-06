import { NextResponse } from "next/server";
import { validateReferencesAgainstCrossref } from "@/lib/references/referenceUtils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const text = typeof body?.text === "string" ? body.text : "";

    if (!text.trim()) {
      return NextResponse.json(
        { error: "Debes enviar texto para validar referencias." },
        { status: 400 }
      );
    }

    const results = await validateReferencesAgainstCrossref(text);

    return NextResponse.json(results, {
      headers: {
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudieron validar las referencias."
      },
      { status: 500 }
    );
  }
}
