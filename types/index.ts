export type ExtractedMessage = {
  type: "info" | "warning" | "error";
  message: string;
};

export type SupportedLanguage = {
  code: string;
  label: string;
};

export type ApaCoverPageData = {
  title: string;
  author: string;
  institution: string;
  course: string;
  instructor: string;
  date: string;
};

export type ReferenceSource = "crossref" | "openalex" | "manual";

export type ReferenceStatus = "found" | "possible-match" | "not-found";

export type ReferenceRelevance = "related" | "possibly-unrelated" | "unknown";

export type ReferenceValidationItem = {
  reference: string;
  status: ReferenceStatus;
  matchedTitle: string | null;
  doi: string | null;
  score: number | null;
  year: string | null;
  source: ReferenceSource;
  matchedAuthors: string[];
  normalizedReference: string | null;
  relevance: ReferenceRelevance;
  warning: string | null;
  citedInText: boolean;
  citationSuggestion: string | null;
};

export type ReferenceValidationResponse = {
  references: ReferenceValidationItem[];
  summary: {
    total: number;
    found: number;
    possibleMatches: number;
    notFound: number;
  };
};

export type GrammarReplacement = {
  value: string;
};

export type GrammarMatch = {
  id: string;
  message: string;
  shortMessage: string;
  offset: number;
  length: number;
  sentence: string;
  ruleId: string;
  category: string;
  replacements: GrammarReplacement[];
  context: {
    text: string;
    offset: number;
    length: number;
  };
};

export type GrammarCheckResponse = {
  matches: GrammarMatch[];
  warnings: string[];
  language: {
    name: string;
    code: string;
  };
};

export type ApaHeadingLevel = 1 | 2 | 3 | 4 | 5;

export type HeadingAnalysisItem = {
  id: string;
  rawText: string;
  cleanedText: string;
  numbering: string;
  depth: number;
  apaLevel: ApaHeadingLevel;
  paragraphIndex: number;
};

export type CitationMention = {
  id: string;
  rawText: string;
  authors: string[];
  year: string;
  style: "parenthetical" | "narrative";
  matched: boolean;
  matchedReference: string | null;
};

export type CitationValidationResponse = {
  citations: CitationMention[];
  summary: {
    total: number;
    matched: number;
    missing: number;
  };
};

export type ClaimReviewItem = {
  id: string;
  paragraphIndex: number;
  excerpt: string;
  paragraphText: string;
  reason: string;
  hasCitation: boolean;
};

export type ClaimValidationResponse = {
  claims: ClaimReviewItem[];
  summary: {
    total: number;
    uncitedClaims: number;
  };
};

export type ComplianceMode = "visual-only" | "bibliographic";

export type ComplianceReport = {
  mode: ComplianceMode;
  label: string;
  blockers: string[];
};

export type DocumentSuggestion = {
  id: string;
  title: string;
  description: string;
  tone: "info" | "success" | "warning";
};

export type DocumentAnalysisResponse = {
  headings: HeadingAnalysisItem[];
  referenceValidation: ReferenceValidationResponse;
  citationValidation: CitationValidationResponse;
  claimValidation: ClaimValidationResponse;
  compliance: ComplianceReport;
  summary: {
    bodyParagraphs: number;
    numberedHeadings: number;
    referencesDetected: number;
    referenceSectionFound: boolean;
    uncitedReferences: number;
    suspiciousReferences: number;
    uncitedClaims: number;
  };
  suggestions: DocumentSuggestion[];
};
