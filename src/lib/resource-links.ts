export type ResourceProvider =
  | "gdrive_file"
  | "gdrive_folder"
  | "direct_pdf"
  | "youtube"
  | "external";

export interface ResolvedResourceLink {
  provider: ResourceProvider;
  providerLabel: string;
  originalUrl: string;
  canEmbedPreview: boolean;
  previewUrl: string;
  downloadUrl: string | null;
}

/**
 * Extracts a Google Drive File ID from standard sharing, view, open, or uc URLs.
 */
export function extractGoogleDriveFileId(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl.trim());
    if (!url.hostname.includes("drive.google.com") && !url.hostname.includes("docs.google.com")) {
      return null;
    }

    // /file/d/<ID>/view or /document/d/<ID>/edit
    const fileMatch = url.pathname.match(/\/(?:file|document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]{10,})/);
    if (fileMatch?.[1]) return fileMatch[1];

    // /open?id=<ID> or /uc?id=<ID>
    const queryId = url.searchParams.get("id");
    if (queryId && /^[a-zA-Z0-9_-]{10,}$/.test(queryId)) return queryId;

    return null;
  } catch {
    return null;
  }
}

export function resolveResourceLink(rawUrl: string): ResolvedResourceLink {
  const originalUrl = rawUrl.trim();

  // 1. Google Drive File (PDF / Slides / Docs)
  const driveId = extractGoogleDriveFileId(originalUrl);
  if (driveId) {
    return {
      provider: "gdrive_file",
      providerLabel: "Google Drive PDF",
      originalUrl,
      canEmbedPreview: true,
      previewUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${driveId}`,
    };
  }

  // 2. Google Drive Folder
  if (/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\//i.test(originalUrl)) {
    return {
      provider: "gdrive_folder",
      providerLabel: "Drive Folder",
      originalUrl,
      canEmbedPreview: false,
      previewUrl: originalUrl,
      downloadUrl: null,
    };
  }

  // 3. Direct PDF file URL
  if (/\.pdf(?:$|\?)/i.test(originalUrl)) {
    return {
      provider: "direct_pdf",
      providerLabel: "PDF File",
      originalUrl,
      canEmbedPreview: true,
      previewUrl: originalUrl,
      downloadUrl: originalUrl,
    };
  }

  // 4. YouTube Video / Playlist
  if (/(?:youtube\.com|youtu\.be)/i.test(originalUrl)) {
    return {
      provider: "youtube",
      providerLabel: "YouTube",
      originalUrl,
      canEmbedPreview: false,
      previewUrl: originalUrl,
      downloadUrl: null,
    };
  }

  // 5. General external link (LMS, Telegram, Dropbox, GitHub, etc.)
  return {
    provider: "external",
    providerLabel: "External Link",
    originalUrl,
    canEmbedPreview: false,
    previewUrl: originalUrl,
    downloadUrl: null,
  };
}
