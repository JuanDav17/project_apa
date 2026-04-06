import { NextResponse } from "next/server";
import { analyzeDocumentText } from "@/lib/apa/apaConverter.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const text = typeof body?.text === "string" ? body.text : "";

    if (!text.trim()) {
      return NextResponse.json(
        { error: "Debes enviar texto para revisar el documento." },
        { status: 400 }
      );
    }

    const analysis = await analyzeDocumentText(text);

    return NextResponse.json(analysis, {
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
            : "No se pudo revisar el documento."
      },
      { status: 500 }
    );
  }
}
