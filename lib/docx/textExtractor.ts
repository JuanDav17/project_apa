import type { ExtractedMessage } from "@/types";

type MammothMessage = {
  type?: string;
  message?: string;
};

function normalizeParagraph(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function collectHeadingCandidates(html: string) {
  const candidates = new Set<string>();
  const document = new DOMParser().parseFromString(html, "text/html");
  const elements = document.body.querySelectorAll("h1, h2, h3, h4, h5, h6, p");

  elements.forEach((element) => {
    const text = normalizeParagraph(element.textContent || "");

    if (!text) {
      return;
    }

    const isHeadingTag = /^H[1-6]$/.test(element.tagName);
    const strongText = normalizeParagraph(
      Array.from(element.querySelectorAll("strong, b"))
        .map((node) => node.textContent || "")
        .join(" ")
    );
    const wordCount = text.split(/\s+/).length;
    const isFullyEmphasized = Boolean(strongText) && strongText === text;

    if ((isHeadingTag || isFullyEmphasized) && wordCount <= 16) {
      candidates.add(text);
    }
  });

  return candidates;
}

function applyHeadingMarkers(text: string, headingCandidates: Set<string>) {
  return text
    .split(/\n\s*\n+/)
    .map((paragraph) => {
      const trimmedParagraph = paragraph.trim();
      const normalizedParagraph = normalizeParagraph(trimmedParagraph);

      if (!trimmedParagraph) {
        return "";
      }

      if (
        headingCandidates.has(normalizedParagraph) &&
        !/^\*\*.+\*\*$/.test(trimmedParagraph)
      ) {
        return `**${trimmedParagraph}**`;
      }

      return trimmedParagraph;
    })
    .filter(Boolean)
    .join("\n\n");
}

export async function extractTextFromDocx(file: File): Promise<{
  text: string;
  messages: ExtractedMessage[];
}> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();

  const [rawTextResult, htmlResult] = await Promise.all([
    mammoth.extractRawText({ arrayBuffer }),
    mammoth.convertToHtml({ arrayBuffer })
  ]);

  const normalizedText = rawTextResult.value
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const headingCandidates = collectHeadingCandidates(htmlResult.value || "");
  const textWithHeadingMarkers = applyHeadingMarkers(
    normalizedText,
    headingCandidates
  );

  const messages: ExtractedMessage[] = [
    ...(rawTextResult.messages as MammothMessage[]),
    ...(htmlResult.messages as MammothMessage[])
  ].map((message) => ({
    type:
      message.type === "warning"
        ? "warning"
        : message.type === "error"
        ? "error"
        : "info",
    message: message.message || "Mensaje de extracción sin detalle adicional."
  }));

  return {
    text: textWithHeadingMarkers,
    messages
  };
}
