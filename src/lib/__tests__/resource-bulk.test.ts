import { describe, expect, it } from "vitest";
import { parseBulkResourceText } from "../resource-bulk";

describe("parseBulkResourceText", () => {
  it("parses pipe-delimited title, url, and optional size", () => {
    const input = [
      "Algebra Cheat Sheet | https://drive.google.com/file/d/1ILbwbwQvswYpL54vwLu6VDG1dbfyad8w/view | 50 KB",
      "Pure Math Textbook | https://drive.google.com/file/d/1MbQMmB8nUVxjurZYiWPxENHQDIRAJ6m-/view",
    ].join("\n");

    const res = parseBulkResourceText(input);
    expect(res.invalidLines).toHaveLength(0);
    expect(res.items).toHaveLength(2);
    expect(res.items[0].title).toBe("Algebra Cheat Sheet");
    expect(res.items[0].fileSize).toBe("50 KB");
    expect(res.items[0].resolved.provider).toBe("gdrive_file");
    expect(res.items[1].title).toBe("Pure Math Textbook");
    expect(res.items[1].fileSize).toBeUndefined();
  });

  it("supports bare URLs, dash-separated lines, comments, and skips invalid lines", () => {
    const input = [
      "# MTH 101 notes",
      "https://example.edu.ng/handouts/MTH101_Week_1.pdf",
      "Linear Algebra Ch8 - https://drive.google.com/file/d/14f4rY--r7MewqyJVF7nf9w1_firfOSeg/view",
      "not a valid line",
      "",
    ].join("\n");

    const res = parseBulkResourceText(input);
    expect(res.items).toHaveLength(2);
    expect(res.items[0].title).toBe("MTH101 Week 1");
    expect(res.items[0].resolved.provider).toBe("direct_pdf");
    expect(res.items[1].title).toBe("Linear Algebra Ch8");
    expect(res.items[1].resolved.provider).toBe("gdrive_file");
    expect(res.invalidLines).toEqual([{ lineNumber: 4, text: "not a valid line" }]);
  });
});
