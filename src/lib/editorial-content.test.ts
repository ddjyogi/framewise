import { describe, it, expect } from "vitest";
import { parseArticleBlocks } from "./editorial-content";

describe("safe editorial Markdown structure", () => {
  it("supports headings, quotes, lists, media tokens and paragraphs", () => {
    const blocks = parseArticleBlocks("# Opening\n\nThis is an intro.\n\n- One\n- Two\n\n> Reviewer observation\n\n[media:cmx0123456789abcdef012345]\n");
    expect(blocks.map((b) => b.type)).toEqual(["heading", "paragraph", "list", "quote", "media"]);
    expect(blocks[2]).toEqual({ type: "list", ordered: false, items: ["One", "Two"] });
  });
  it("keeps legacy plain-text paragraphs and line breaks", () => {
    expect(parseArticleBlocks("First sentence.\nSecond sentence.\n\nThird paragraph.")).toEqual([
      { type: "paragraph", content: "First sentence.\nSecond sentence." },
      { type: "paragraph", content: "Third paragraph." },
    ]);
  });
  it("treats raw HTML and non-library image syntax as untrusted text", () => {
    const blocks = parseArticleBlocks("<script>alert(1)</script>\n\n![untrusted](javascript:alert(1))");
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "paragraph"]);
  });
});
