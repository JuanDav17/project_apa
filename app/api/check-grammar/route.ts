import { NextResponse } from "next/server";
import { checkGrammarText } from "@/lib/grammar/languageTool";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const text = typeof body?.text === "string" ? body.text : "";
    const language =
      typeof body?.language === "string" && body.language.trim()
        ? body.language
        : "es";

    if (!text.trim()) {
      return NextResponse.json(
        { error: "Debes enviar texto para revisar gramática." },
        { status: 400 }
      );
    }

    const response = await checkGrammarText(text, language);

    return NextResponse.json(response, {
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
            : "No se pudo revisar la gramática."
      },
      { status: 500 }
    );
  }
}
