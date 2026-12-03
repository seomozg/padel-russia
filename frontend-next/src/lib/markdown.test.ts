import { describe, it, expect } from "vitest";
import { markdownToHtml, markdownToPlainText, parseMarkdownBlocks } from "./markdown";

describe("parseMarkdownBlocks", () => {
  it("распознаёт заголовки ## и ###", () => {
    const blocks = parseMarkdownBlocks("## Первый раздел\n\nТекст абзаца.\n\n### Подраздел");

    expect(blocks).toEqual([
      { type: "h2", text: "Первый раздел" },
      { type: "p", text: "Текст абзаца." },
      { type: "h3", text: "Подраздел" },
    ]);
  });

  it("не отдаёт решётки в текст абзаца", () => {
    const html = markdownToHtml("## Заголовок\nтекст");

    expect(html).toContain("<h2>Заголовок</h2>");
    expect(html).not.toContain("##");
  });

  it("собирает маркированные и нумерованные списки", () => {
    const blocks = parseMarkdownBlocks("- раз\n- два\n\n1. первый\n2. второй");

    expect(blocks).toEqual([
      { type: "ul", items: ["раз", "два"] },
      { type: "ol", items: ["первый", "второй"] },
    ]);
  });

  it("склеивает строки одного абзаца через <br />", () => {
    const html = markdownToHtml("Первая строка\nВторая строка");

    expect(html).toBe("<p>Первая строка<br />Вторая строка</p>");
  });
});

describe("markdownToHtml", () => {
  it("рендерит жирный, курсив, код и ссылки", () => {
    const html = markdownToHtml("**жирный** и *курсив*, `код`, [сайт](https://example.com)");

    expect(html).toContain("<strong>жирный</strong>");
    expect(html).toContain("<em>курсив</em>");
    expect(html).toContain("<code>код</code>");
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="nofollow noopener noreferrer"');
  });

  it("экранирует HTML из контента (никакого XSS)", () => {
    const html = markdownToHtml('<script>alert("xss")</script>\n\n<img src=x onerror=alert(1)>');

    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  it("не делает ссылку из javascript:-URL", () => {
    const html = markdownToHtml("[клик](javascript:alert(1))");

    // ссылкой становится только http(s) или относительный путь — остальное текстом
    expect(html).not.toContain("<a ");
    expect(html).toContain("[клик](javascript:alert(1))");
  });

  it("не ломается на пустом контенте", () => {
    expect(markdownToHtml("")).toBe("");
    expect(parseMarkdownBlocks("")).toEqual([]);
  });
});

describe("markdownToPlainText", () => {
  it("отдаёт текст без разметки для метатегов", () => {
    const text = markdownToPlainText("## Заголовок\n\n**Жирный** текст\n\n- пункт");

    expect(text).toBe("Заголовок Жирный текст пункт");
  });
});
