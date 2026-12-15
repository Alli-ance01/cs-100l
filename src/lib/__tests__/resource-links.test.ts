import { describe, expect, it } from "vitest";
import { extractGoogleDriveFileId, resolveResourceLink } from "../resource-links";

describe("extractGoogleDriveFileId", () => {
  it("extracts file ID from standard Google Drive sharing links", () => {
    expect(
      extractGoogleDriveFileId(
        "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz_12345/view?usp=sharing"
      )
    ).toBe("1AbCdEfGhIjKlMnOpQrStUvWxYz_12345");
  });

  it("extracts file ID from Google Drive open and uc query links", () => {
    expect(
      extractGoogleDriveFileId(
        "https://drive.google.com/open?id=1XyZ_9876543210abcd"
      )
    ).toBe("1XyZ_9876543210abcd");

    expect(
      extractGoogleDriveFileId(
        "https://drive.google.com/uc?export=download&id=1XyZ_9876543210abcd"
      )
    ).toBe("1XyZ_9876543210abcd");
  });

  it("extracts file ID from Google Docs and Slides links", () => {
    expect(
      extractGoogleDriveFileId(
        "https://docs.google.com/presentation/d/1SlidesDeckID123456789/edit#slide=id.p"
      )
    ).toBe("1SlidesDeckID123456789");
  });

  it("returns null for Drive folder links, non-Drive links, and malformed strings", () => {
    expect(
      extractGoogleDriveFileId(
        "https://drive.google.com/drive/folders/1FolderId1234567890"
      )
    ).toBeNull();
    expect(
      extractGoogleDriveFileId("https://lms.ui.edu.ng/course/mth101.pdf")
    ).toBeNull();
    expect(extractGoogleDriveFileId("not-a-valid-url")).toBeNull();
  });
});

describe("resolveResourceLink", () => {
  it("builds embed preview and direct download URLs for Google Drive files", () => {
    const res = resolveResourceLink(
      "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/view?usp=drive_link"
    );
    expect(res.provider).toBe("gdrive_file");
    expect(res.canEmbedPreview).toBe(true);
    expect(res.previewUrl).toBe(
      "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/preview"
    );
    expect(res.downloadUrl).toBe(
      "https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQrSt"
    );
  });

  it("detects Google Drive folders without embedding", () => {
    const res = resolveResourceLink(
      "https://drive.google.com/drive/u/0/folders/1FolderId1234567890?usp=sharing"
    );
    expect(res.provider).toBe("gdrive_folder");
    expect(res.canEmbedPreview).toBe(false);
    expect(res.downloadUrl).toBeNull();
  });

  it("detects direct PDF URLs for in-app preview and download", () => {
    const url = "https://example.edu.ng/handouts/MTH101-Week1.pdf?v=2";
    const res = resolveResourceLink(url);
    expect(res.provider).toBe("direct_pdf");
    expect(res.canEmbedPreview).toBe(true);
    expect(res.previewUrl).toBe(url);
    expect(res.downloadUrl).toBe(url);
  });

  it("detects YouTube links", () => {
    const res = resolveResourceLink("https://youtu.be/dQw4w9WgXcQ");
    expect(res.provider).toBe("youtube");
    expect(res.canEmbedPreview).toBe(false);
    expect(res.downloadUrl).toBeNull();
  });

  it("falls back to external link for general LMS or web URLs", () => {
    const url = "https://lms.ui.edu.ng/mod/resource/view.php?id=42";
    const res = resolveResourceLink(url);
    expect(res.provider).toBe("external");
    expect(res.canEmbedPreview).toBe(false);
    expect(res.previewUrl).toBe(url);
    expect(res.downloadUrl).toBeNull();
  });
});
