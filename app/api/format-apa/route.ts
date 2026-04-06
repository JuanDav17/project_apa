import { NextResponse } from "next/server";
import { analyzeDocumentText } from "@/lib/apa/apaConverter.service";
import { buildApaDocxResult } from "@/lib/docx/docxGenerator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function buildOutputFileName(originalFileName?: string) {
  const baseName =
    typeof originalFileName === "string" && originalFileName.trim()
      ? originalFileName.replace(/\.docx$/i, "")
      : "documento";

  return `${baseName}-apa7.docx`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const text = typeof body?.text === "string" ? body.text : "";
    const fileName = typeof body?.fileName === "string" ? body.fileName : "";
    const coverPage =
      body?.coverPage && typeof body.coverPage === "object" ? body.coverPage : {};

    if (!text.trim()) {
      return NextResponse.json(
        { error: "Debes enviar texto para generar el documento." },
        { status: 400 }
      );
    }

    const analysis = await analyzeDocumentText(text);
    const { buffer, warnings } = await buildApaDocxResult({
      text,
      fileName,
      coverPage
    });
    const blockers = analysis.compliance.blockers;
    const allWarnings = [...blockers, ...warnings];

    if (allWarnings.length > 0) {
      allWarnings.forEach((warning) => {
        console.warn(`[APA 7] ${warning}`);
      });
    }

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${buildOutputFileName(
          fileName
        )}"`,
        "Cache-Control": "no-store",
        "X-APA-Warnings": String(allWarnings.length),
        "X-APA-Mode": analysis.compliance.mode
      }
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo generar el archivo .docx."
      },
      { status: 500 }
    );
  }
}
