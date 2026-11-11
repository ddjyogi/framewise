import { describe, expect, it } from "vitest";
import { normalizedMediaUrl, safeEditorialImageUrl, safeEditorialVideoUrl, safeExternalLink, parseMediaForm } from "./editorial-media";

describe("editorial media URL guardrails", () => {
  it("accepts only HTTPS links without credentials or nonstandard ports", () => {
    expect(safeExternalLink("https://example.com/story")).toBe("https://example.com/story");
    expect(safeExternalLink("javascript:alert(1)")).toBeNull();
    expect(safeExternalLink("http://example.com")).toBeNull();
    expect(safeExternalLink("https://user:pass@example.com/x")).toBeNull();
    expect(safeExternalLink("https://example.com:444/x")).toBeNull();
  });
  it("accepts trusted image sources and exact custom domains only", () => {
    expect(safeEditorialImageUrl("https://image.tmdb.org/t/p/original/poster.jpg")).toContain("/original/poster.jpg");
    expect(safeEditorialImageUrl("https://image.tmdb.org/malicious.jpg")).toBeNull();
    expect(safeEditorialImageUrl("https://image.tmdb.org.evil.example/t/p/a.jpg")).toBeNull();
    expect(safeEditorialImageUrl("https://media.example.com/photo.jpg", "media.example.com")).toContain("photo.jpg");
    expect(safeEditorialImageUrl("https://media.example.com.evil.example/photo.jpg", "media.example.com")).toBeNull();
  });
  it("normalizes supported YouTube URLs to privacy-enhanced embeds", () => {
    expect(safeEditorialVideoUrl("https://youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(safeEditorialVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=2")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(normalizedMediaUrl("VIDEO", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ")).toContain("dQw4w9WgXcQ");
    expect(safeEditorialVideoUrl("https://www.youtube.com.evil.example/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(safeEditorialVideoUrl("https://youtube.com/watch?v=not-an-id")).toBeNull();
  });
  it("requires meaningful alternative text and rejects unsupported media", () => {
    const form = new FormData(); form.set("kind", "IMAGE"); form.set("url", "https://image.tmdb.org/t/p/original/a.jpg");
    form.set("altText", "A cinematographic portrait"); form.set("caption", "A scene from the film"); form.set("credit", "Studio");
    expect(parseMediaForm(form)).toMatchObject({ kind: "IMAGE", altText: "A cinematographic portrait" });
    form.set("url", "javascript:alert(1)"); expect(parseMediaForm(form)).toBeNull();
    form.set("url", "https://image.tmdb.org/t/p/original/a.jpg"); form.set("altText", "a"); expect(parseMediaForm(form)).toBeNull();
  });
});
