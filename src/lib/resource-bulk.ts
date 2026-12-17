import { resolveResourceLink, type ResolvedResourceLink } from "./resource-links";

export interface ParsedBulkResourceLine {
  lineNumber: number;
  title: string;
  url: string;
  fileSize?: string;
  resolved: ResolvedResourceLink;
}

export interface BulkParseResult {
  items: ParsedBulkResourceLine[];
  invalidLines: { lineNumber: number; text: string }[];
}

function inferTitleFromUrl(rawUrl: string, fallbackIndex: number): string {
  try {
    const parsed = new URL(rawUrl);
    const segments = parsed.pathname.split("/").filter(Boolean);
    const last = segments[segments.length - 1] || "";
    const decoded = decodeURIComponent(last);
    if (
      decoded &&
      decoded.toLowerCase() !== "view" &&
      decoded.toLowerCase() !== "preview" &&
      decoded.toLowerCase() !== "edit" &&
      !/^[a-zA-Z0-9_-]{18,}$/.test(decoded)
    ) {
      return decoded
        .replace(/\.[a-zA-Z0-9]{2,5}$/, "")
        .replace(/[_-]+/g, " ")
        .trim();
    }
  } catch {
    // ignore
  }
  return `Study Material ${fallbackIndex}`;
}

/**
 * Parses multi-line text into study material entries.
 * Supports:
 * - "Title | https://..."
 * - "Title | https://... | 4.2 MB"
 * - "Title - https://..."
 * - "https://..." (bare URL; title inferred automatically)
 */
export function parseBulkResourceText(rawText: string): BulkParseResult {
  const lines = rawText.split(/\r?\n/);
  const items: ParsedBulkResourceLine[] = [];
  const invalidLines: { lineNumber: number; text: string }[] = [];

  lines.forEach((rawLine, idx) => {
    const lineNumber = idx + 1;
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) return;

    let title = "";
    let url = "";
    let fileSize: string | undefined;

    if (trimmed.includes("|")) {
      const parts = trimmed.split("|").map((p) => p.trim());
      if (parts.length >= 2) {
        if (/^https?:\/\//i.test(parts[0])) {
          url = parts[0];
          title = parts[1];
        } else {
          title = parts[0];
          url = parts[1];
        }
        if (parts[2]) fileSize = parts[2];
      }
    } else {
      const urlMatch = trimmed.match(/(https?:\/\/\S+)/i);
      if (urlMatch) {
        url = urlMatch[1].replace(/[),.;]+$/, "");
        const before = trimmed
          .slice(0, urlMatch.index)
          .replace(/[-–—:]\s*$/, "")
          .trim();
        title = before;
      }
    }

    let validUrl = false;
    try {
      const parsed = new URL(url);
      validUrl = parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      validUrl = false;
    }

    if (!validUrl) {
      invalidLines.push({ lineNumber, text: trimmed });
      return;
    }

    const cleanTitle = title.trim() || inferTitleFromUrl(url, items.length + 1);
    items.push({
      lineNumber,
      title: cleanTitle.slice(0, 150),
      url,
      ...(fileSize ? { fileSize: fileSize.slice(0, 40) } : {}),
      resolved: resolveResourceLink(url),
    });
  });

  return { items, invalidLines };
}
