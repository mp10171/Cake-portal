import { describe, expect, it } from "vitest";
import { injectMeta, matchMenuPath } from "./og";

describe("link previews", () => {
  it("matches menu and cake paths only", () => {
    expect(matchMenuPath("/s/sweet-corner")).toEqual({ slug: "sweet-corner", cakeId: null });
    expect(matchMenuPath("/s/sweet-corner/c/0365cd1e-ab09-4437-9448-fd1f85006b12")).toEqual({ slug: "sweet-corner", cakeId: "0365cd1e-ab09-4437-9448-fd1f85006b12" });
    expect(matchMenuPath("/admin")).toBeNull();
    expect(matchMenuPath("/s/x/c/not-a-uuid")).toBeNull();
  });
  it("injects escaped Open Graph tags and title", () => {
    const html = "<html><head><title>Cake Menu</title></head><body></body></html>";
    const out = injectMeta(html, { title: 'Kesar "Pista" <Cake>', description: "Eggless", image: "https://x/y.jpg", url: "https://site/s/a/c/b" });
    expect(out).toContain("<title>Kesar &quot;Pista&quot; &lt;Cake&gt;</title>");
    expect(out).toContain('<meta property="og:image" content="https://x/y.jpg" />');
    expect(out).toContain('content="summary_large_image"');
    expect(out.indexOf("og:title")).toBeLessThan(out.indexOf("</head>"));
  });
});
