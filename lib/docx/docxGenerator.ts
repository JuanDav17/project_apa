import {
  AlignmentType,
  Document,
  Header,
  HeadingLevel,
  PageNumber,
  Packer,
  Paragraph,
  SectionType,
  TextRun,
  VerticalAlignSection
} from "docx";
import { getCitationPresenceWarning } from "@/lib/apa/citationUtils";
import { detectNumberedHeading, stripHeadingMarkers } from "@/lib/apa/headingUtils";
import type { ApaCoverPageData, ReferenceValidationItem } from "@/types";
import { resolveReferences } from "@/lib/references/referenceLookup";
import { parseReferenceCandidate } from "@/lib/references/referenceParser";
import {
  extractBodyParagraphs,
  getReferenceSection
} from "@/lib/references/referenceUtils";

const PAGE_MARGIN_TWIPS = 1440;
const DOUBLE_SPACING = 480;
const BODY_FIRST_LINE_INDENT = 720;
const HANGING_INDENT = 720;

type SourceBuffer = ArrayBuffer | Uint8Array | Buffer;

export type BuildApaDocxInput = {
  text?: string;
  sourceBuffer?: SourceBuffer;
  fileName?: string;
  coverPage?: Partial<ApaCoverPageData>;
};

export type BuildApaDocxResult = {
  buffer: Buffer;
  warnings: string[];
};

function normalizeNewlines(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function normalizeParagraphText(paragraph: string) {
  return stripHeadingMarkers(paragraph).replace(/\s+/g, " ").trim();
}

function normalizeComparableText(value: string) {
  return normalizeParagraphText(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildPageSettings() {
  return {
    margin: {
      top: PAGE_MARGIN_TWIPS,
      right: PAGE_MARGIN_TWIPS,
      bottom: PAGE_MARGIN_TWIPS,
      left: PAGE_MARGIN_TWIPS
    }
  };
}

function createPageHeader() {
  return new Header({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: {
          line: DOUBLE_SPACING,
          before: 0,
          after: 0
        },
        children: [
          new TextRun({
            text: "",
            font: "Times New Roman",
            size: 24,
            children: [PageNumber.CURRENT]
          })
        ]
      })
    ]
  });
}

function createCoverPageData(
  coverPage: Partial<ApaCoverPageData> | undefined,
  fileName: string | undefined
): ApaCoverPageData {
  const fallbackTitle =
    fileName?.replace(/\.docx$/i, "").replace(/[_-]+/g, " ").trim() || "Documento";

  return {
    title: coverPage?.title?.trim() || fallbackTitle,
    author: coverPage?.author?.trim() || "",
    institution: coverPage?.institution?.trim() || "",
    course: coverPage?.course?.trim() || "",
    instructor: coverPage?.instructor?.trim() || "",
    date: coverPage?.date?.trim() || ""
  };
}

function buildCoverPageParagraphs(coverPage: ApaCoverPageData) {
  const lines = [
    {
      text: coverPage.title,
      bold: true
    },
    {
      text: coverPage.author,
      bold: false
    },
    {
      text: coverPage.institution,
      bold: false
    },
    {
      text: coverPage.course,
      bold: false
    },
    {
      text: coverPage.instructor,
      bold: false
    },
    {
      text: coverPage.date,
      bold: false
    }
  ].filter((line) => line.text.trim());

  return lines.map(
    (line) =>
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: {
          line: DOUBLE_SPACING,
          before: 0,
          after: 0
        },
        children: [
          new TextRun({
            text: line.text,
            bold: line.bold,
            font: "Times New Roman",
            size: 24
          })
        ]
      })
  );
}

function shouldSkipCoverTitle(paragraph: string, coverTitle: string) {
  if (!coverTitle.trim()) {
    return false;
  }

  return normalizeComparableText(paragraph) === normalizeComparableText(coverTitle);
}

function getDocxHeadingLevel(apaLevel: number) {
  if (apaLevel <= 1) return HeadingLevel.HEADING_1;
  if (apaLevel === 2) return HeadingLevel.HEADING_2;
  if (apaLevel === 3) return HeadingLevel.HEADING_3;
  if (apaLevel === 4) return HeadingLevel.HEADING_4;
  return HeadingLevel.HEADING_5;
}

function createBodyParagraph(text: string) {
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: {
      line: DOUBLE_SPACING,
      before: 0,
      after: 0
    },
    indent: {
      firstLine: BODY_FIRST_LINE_INDENT
    },
    children: [
      new TextRun({
        text,
        font: "Times New Roman",
        size: 24
      })
    ]
  });
}

function createHeadingParagraph(text: string, apaLevel: number) {
  const isLevelOne = apaLevel === 1;
  const isLevelThree = apaLevel === 3;

  return new Paragraph({
    heading: getDocxHeadingLevel(apaLevel),
    alignment: isLevelOne ? AlignmentType.CENTER : AlignmentType.LEFT,
    spacing: {
      line: DOUBLE_SPACING,
      before: 120,
      after: 120
    },
    children: [
      new TextRun({
        text,
        bold: true,
        italics: isLevelThree,
        font: "Times New Roman",
        size: 24
      })
    ]
  });
}

function createInlineHeadingParagraph(
  text: string,
  apaLevel: number,
  continuationText: string
) {
  const headingText = text.endsWith(".") ? text : `${text}.`;

  return new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: {
      line: DOUBLE_SPACING,
      before: 0,
      after: 0
    },
    indent: {
      firstLine: BODY_FIRST_LINE_INDENT
    },
    children: [
      new TextRun({
        text: headingText,
        bold: true,
        italics: apaLevel === 5,
        font: "Times New Roman",
        size: 24
      }),
      ...(continuationText
        ? [
            new TextRun({
              text: ` ${continuationText}`,
              font: "Times New Roman",
              size: 24
            })
          ]
        : [])
    ]
  });
}

function buildBodyParagraphs(text: string, coverTitle: string) {
  const paragraphs = extractBodyParagraphs(text);
  const bodyParagraphs: Paragraph[] = [];

  if (paragraphs.length === 0) {
    return [new Paragraph({ children: [new TextRun("")] })];
  }

  for (let index = 0; index < paragraphs.length; index += 1) {
    const paragraph = paragraphs[index];
    const cleanParagraph = normalizeParagraphText(paragraph);

    if (!cleanParagraph) {
      continue;
    }

    if (bodyParagraphs.length === 0 && shouldSkipCoverTitle(cleanParagraph, coverTitle)) {
      continue;
    }

    const detectedHeading = detectNumberedHeading(paragraph, index);

    if (!detectedHeading) {
      bodyParagraphs.push(createBodyParagraph(cleanParagraph));
      continue;
    }

    if (detectedHeading.apaLevel <= 3) {
      bodyParagraphs.push(
        createHeadingParagraph(detectedHeading.cleanedText, detectedHeading.apaLevel)
      );
      continue;
    }

    const nextParagraph = paragraphs[index + 1];
    const nextHeading = nextParagraph
      ? detectNumberedHeading(nextParagraph, index + 1)
      : null;
    const continuationText =
      nextParagraph && !nextHeading
        ? normalizeParagraphText(nextParagraph)
        : "";

    bodyParagraphs.push(
      createInlineHeadingParagraph(
        detectedHeading.cleanedText,
        detectedHeading.apaLevel,
        continuationText
      )
    );

    if (continuationText) {
      index += 1;
    }
  }

  return bodyParagraphs;
}

function sortReferences(references: ReferenceValidationItem[]) {
  return [...references].sort((left, right) => {
    const leftParsed = parseReferenceCandidate(left.reference);
    const rightParsed = parseReferenceCandidate(right.reference);
    const leftKey =
      left.matchedAuthors[0] ||
      leftParsed.authors[0] ||
      left.matchedTitle ||
      left.reference;
    const rightKey =
      right.matchedAuthors[0] ||
      rightParsed.authors[0] ||
      right.matchedTitle ||
      right.reference;

    return leftKey.localeCompare(rightKey, "es", {
      sensitivity: "base"
    });
  });
}

async function buildReferenceParagraphs(text: string) {
  const referenceSection = getReferenceSection(text);

  if (referenceSection.references.length === 0) {
    return [];
  }

  const resolvedReferences = sortReferences(
    await resolveReferences(referenceSection.references)
  );

  return [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      spacing: {
        line: DOUBLE_SPACING,
        before: 240,
        after: 240
      },
      children: [
        new TextRun({
          text: referenceSection.heading || "Referencias",
          bold: true,
          font: "Times New Roman",
          size: 24
        })
      ]
    }),
    ...resolvedReferences.map((reference) =>
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: {
          line: DOUBLE_SPACING,
          before: 0,
          after: 0
        },
        indent: {
          left: HANGING_INDENT,
          hanging: HANGING_INDENT
        },
        children: [
          new TextRun({
            text: reference.normalizedReference || reference.reference,
            font: "Times New Roman",
            size: 24
          })
        ]
      })
    )
  ];
}

async function resolveInputText(input: BuildApaDocxInput) {
  if (typeof input.text === "string" && input.text.trim()) {
    return normalizeNewlines(input.text);
  }

  if (input.sourceBuffer) {
    const mammoth = await import("mammoth");
    const buffer = (() => {
      if (input.sourceBuffer instanceof Buffer) {
        return input.sourceBuffer;
      }

      if (input.sourceBuffer instanceof Uint8Array) {
        return Buffer.from(input.sourceBuffer);
      }

      return Buffer.from(new Uint8Array(input.sourceBuffer));
    })();
    const result = await mammoth.extractRawText({ buffer });

    return normalizeNewlines(result.value);
  }

  throw new Error("Debes enviar texto o un buffer .docx para generar el documento.");
}

function buildHeadingStyles() {
  return [
    {
      id: "Heading1",
      name: "Heading 1",
      basedOn: "Normal",
      next: "Normal",
      quickFormat: true,
      run: {
        font: "Times New Roman",
        size: 24,
        bold: true,
        color: "000000"
      },
      paragraph: {
        alignment: AlignmentType.CENTER,
        spacing: {
          line: DOUBLE_SPACING,
          before: 120,
          after: 120
        }
      }
    },
    {
      id: "Heading2",
      name: "Heading 2",
      basedOn: "Normal",
      next: "Normal",
      quickFormat: true,
      run: {
        font: "Times New Roman",
        size: 24,
        bold: true,
        color: "000000"
      },
      paragraph: {
        alignment: AlignmentType.LEFT,
        spacing: {
          line: DOUBLE_SPACING,
          before: 120,
          after: 120
        }
      }
    },
    {
      id: "Heading3",
      name: "Heading 3",
      basedOn: "Normal",
      next: "Normal",
      quickFormat: true,
      run: {
        font: "Times New Roman",
        size: 24,
        bold: true,
        italics: true,
        color: "000000"
      },
      paragraph: {
        alignment: AlignmentType.LEFT,
        spacing: {
          line: DOUBLE_SPACING,
          before: 120,
          after: 120
        }
      }
    }
  ];
}

export async function buildApaDocxResult(
  input: BuildApaDocxInput
): Promise<BuildApaDocxResult> {
  const text = await resolveInputText(input);
  const pageHeader = createPageHeader();
  const coverPage = createCoverPageData(input.coverPage, input.fileName);
  const citationWarning = getCitationPresenceWarning(
    extractBodyParagraphs(text).join("\n\n")
  );
  const bodyParagraphs = buildBodyParagraphs(text, coverPage.title);
  const referenceParagraphs = await buildReferenceParagraphs(text);

  const document = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: "Times New Roman",
            size: 24,
            color: "000000"
          },
          paragraph: {
            alignment: AlignmentType.LEFT,
            spacing: {
              line: DOUBLE_SPACING,
              before: 0,
              after: 0
            }
          }
        }
      },
      paragraphStyles: buildHeadingStyles()
    },
    sections: [
      {
        headers: {
          default: pageHeader
        },
        properties: {
          page: buildPageSettings(),
          verticalAlign: VerticalAlignSection.CENTER
        },
        children: buildCoverPageParagraphs(coverPage)
      },
      {
        headers: {
          default: pageHeader
        },
        properties: {
          type: SectionType.NEXT_PAGE,
          page: buildPageSettings()
        },
        children:
          referenceParagraphs.length > 0
            ? [...bodyParagraphs, ...referenceParagraphs]
            : bodyParagraphs
      }
    ]
  });

  return {
    buffer: await Packer.toBuffer(document),
    warnings: citationWarning ? [citationWarning] : []
  };
}

export async function generateApaDocx(input: BuildApaDocxInput): Promise<Buffer> {
  const result = await buildApaDocxResult(input);
  return result.buffer;
}
