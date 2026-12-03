// Мини-рендер markdown для текстов статей.
//
// В БД контент статей — plain text, но в 47 из 161 записи есть markdown-разметка
// («## Заголовок», «**жирный**», списки). Страница выводила её как обычный текст,
// поэтому на экране и в выдаче были видны решётки и звёздочки, а структуры
// заголовков (h2/h3) не было вообще.
//
// Рендерер сознательно без зависимостей: сначала экранируется весь HTML
// (контент недоверенный), затем применяется узкий набор безопасных замен.
// Поддерживается: ## / ### заголовки, списки - / 1., **жирный**, *курсив*,
// `код`, [ссылка](url), пустая строка как разделитель абзацев.

/** Экранирование HTML: до любых преобразований. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Инлайн-разметка внутри блока. */
function renderInline(text: string): string {
  let html = escapeHtml(text);

  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[\s(«"'—-])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  html = html.replace(
    /\[([^\]]+)\]\(((?:https?:\/\/|\/)[^\s)]*)\)/g,
    '<a href="$2" rel="nofollow noopener noreferrer" target="_blank">$1</a>'
  );

  return html;
}

export type MarkdownBlock =
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "p"; text: string };

const UL_ITEM = /^\s*[-*•]\s+(.*)$/;
const OL_ITEM = /^\s*\d+[.)]\s+(.*)$/;
const H3 = /^\s*###\s+(.*)$/;
const H2 = /^\s*#{1,2}\s+(.*)$/;

/** Разбирает текст на блоки: заголовки, списки, абзацы. */
export function parseMarkdownBlocks(content: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  const lines = (content || "").replace(/\r\n?/g, "\n").split("\n");

  let paragraph: string[] = [];
  let list: { type: "ul" | "ol"; items: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push({ type: "p", text: paragraph.join("\n") });
    paragraph = [];
  };

  const flushList = () => {
    if (!list) return;
    blocks.push(list);
    list = null;
  };

  for (const line of lines) {
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const h3 = line.match(H3);
    if (h3) {
      flushParagraph();
      flushList();
      blocks.push({ type: "h3", text: h3[1].trim() });
      continue;
    }

    const h2 = line.match(H2);
    if (h2) {
      flushParagraph();
      flushList();
      blocks.push({ type: "h2", text: h2[1].trim() });
      continue;
    }

    const ulItem = line.match(UL_ITEM);
    if (ulItem) {
      flushParagraph();
      if (!list || list.type !== "ul") {
        flushList();
        list = { type: "ul", items: [] };
      }
      list.items.push(ulItem[1].trim());
      continue;
    }

    const olItem = line.match(OL_ITEM);
    if (olItem) {
      flushParagraph();
      if (!list || list.type !== "ol") {
        flushList();
        list = { type: "ol", items: [] };
      }
      list.items.push(olItem[1].trim());
      continue;
    }

    flushList();
    paragraph.push(line.trim());
  }

  flushParagraph();
  flushList();

  return blocks;
}

/** HTML для вставки в статью. Безопасен: входные теги экранированы. */
export function markdownToHtml(content: string): string {
  return parseMarkdownBlocks(content)
    .map((block) => {
      switch (block.type) {
        case "h2":
          return `<h2>${renderInline(block.text)}</h2>`;
        case "h3":
          return `<h3>${renderInline(block.text)}</h3>`;
        case "ul":
          return `<ul>${block.items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ul>`;
        case "ol":
          return `<ol>${block.items.map((item) => `<li>${renderInline(item)}</li>`).join("")}</ol>`;
        default:
          return `<p>${block.text
            .split("\n")
            .map((line) => renderInline(line))
            .join("<br />")}</p>`;
      }
    })
    .join("\n");
}

/** Текст без разметки — для метатегов и превью. */
export function markdownToPlainText(content: string): string {
  return parseMarkdownBlocks(content)
    .map((block) =>
      block.type === "ul" || block.type === "ol" ? block.items.join(" ") : block.text
    )
    .join(" ")
    .replace(/\*\*|`|\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
