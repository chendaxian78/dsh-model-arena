/* ------------------------------ 多类型答卷渲染 ------------------------------ */

    /**
     * 轻量 Markdown 渲染：标题 / 列表 / 表格 / 代码块 / 引用 / 链接 / 行内代码。
     * 不用 dangerouslySetInnerHTML，全部走 React 节点，答卷里出现 HTML 也不会被执行。
     * 流式过程中由调用方降级成纯文本，避免每个 delta 都重新解析整篇。
     */

    function mdInline(text, base) {
      const nodes = [];
      const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\[[^\]\n]+\]\([^)\s]+\))/g;
      let last = 0;
      let match;
      let index = 0;
      while ((match = re.exec(text))) {
        if (match.index > last) nodes.push(text.slice(last, match.index));
        const token = match[0];
        if (token.startsWith("`")) {
          nodes.push(h("code", { key: `${base}-c${index}` }, token.slice(1, -1)));
        } else if (token.startsWith("**")) {
          nodes.push(h("strong", { key: `${base}-b${index}` }, token.slice(2, -2)));
        } else {
          const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
          nodes.push(
            h(
              "a",
              { key: `${base}-a${index}`, href: link[2], target: "_blank", rel: "noreferrer noopener" },
              link[1],
            ),
          );
        }
        last = match.index + token.length;
        index += 1;
      }
      if (last < text.length) nodes.push(text.slice(last));
      return nodes;
    }

    function CodeBlock({ lang, code, label }) {
      const [copied, setCopied] = useState(false);
      return h(
        "div",
        { className: "ma-code" },
        h(
          "div",
          { className: "ma-code-head" },
          h("span", null, label || lang || "code"),
          h(
            "button",
            {
              type: "button",
              className: "ma-code-copy",
              onClick: () => {
                try {
                  navigator.clipboard?.writeText(code);
                } catch {
                  /* 剪贴板不可用就算了 */
                }
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              },
            },
            copied ? "已复制" : "复制",
          ),
        ),
        h("pre", null, h("code", null, code)),
      );
    }

    const MD_TABLE_ROW = /^\s*\|.*\|\s*$/;
    const MD_TABLE_SEP = /^\s*\|?[\s:-]+\|[\s:|-]*$/;
    const MD_BLOCK_START = /^(```|#{1,4}\s|>\s?|\s*[-*+]\s+|\s*\d+[.)]\s+|---|\*\*\*)/;

    function renderMarkdown(text) {
      const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
      const out = [];
      let i = 0;
      let key = 0;

      while (i < lines.length) {
        const line = lines[i];

        if (/^```/.test(line)) {
          const lang = line.slice(3).trim();
          const buffer = [];
          i += 1;
          while (i < lines.length && !/^```/.test(lines[i])) {
            buffer.push(lines[i]);
            i += 1;
          }
          i += 1;
          out.push(h(CodeBlock, { key: key++, lang, code: buffer.join("\n") }));
          continue;
        }

        if (!line.trim()) {
          i += 1;
          continue;
        }

        const heading = /^(#{1,4})\s+(.*)$/.exec(line);
        if (heading) {
          const level = Math.min(4, heading[1].length);
          out.push(h(`h${level}`, { key: key++ }, mdInline(heading[2], `h${key}`)));
          i += 1;
          continue;
        }

        if (/^\s*(---|\*\*\*)\s*$/.test(line)) {
          out.push(h("hr", { key: key++ }));
          i += 1;
          continue;
        }

        if (/^\s*>\s?/.test(line)) {
          const buffer = [];
          while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
            buffer.push(lines[i].replace(/^\s*>\s?/, ""));
            i += 1;
          }
          out.push(
            h("blockquote", { key: key++ }, h("p", null, mdInline(buffer.join("\n"), `q${key}`))),
          );
          continue;
        }

        if (/^\s*[-*+]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
          const ordered = /^\s*\d+[.)]\s+/.test(line);
          const pattern = ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/;
          const items = [];
          while (i < lines.length && pattern.test(lines[i])) {
            items.push(lines[i].replace(pattern, ""));
            i += 1;
          }
          const tag = ordered ? "ol" : "ul";
          out.push(
            h(
              tag,
              { key: key++ },
              items.map((item, index) => h("li", { key: index }, mdInline(item, `li${key}-${index}`))),
            ),
          );
          continue;
        }

        if (MD_TABLE_ROW.test(line) && i + 1 < lines.length && MD_TABLE_SEP.test(lines[i + 1])) {
          const cells = (row) =>
            row
              .replace(/^\s*\|/, "")
              .replace(/\|\s*$/, "")
              .split("|")
              .map((cell) => cell.trim());
          const header = cells(line);
          i += 2;
          const rows = [];
          while (i < lines.length && MD_TABLE_ROW.test(lines[i])) {
            rows.push(cells(lines[i]));
            i += 1;
          }
          out.push(
            h(
              "div",
              { key: key++, className: "ma-md-table" },
              h(
                "table",
                null,
                h(
                  "thead",
                  null,
                  h("tr", null, header.map((cell, index) => h("th", { key: index }, mdInline(cell, `th${key}-${index}`)))),
                ),
                h(
                  "tbody",
                  null,
                  rows.map((row, rowIndex) =>
                    h(
                      "tr",
                      { key: rowIndex },
                      row.map((cell, cellIndex) =>
                        h("td", { key: cellIndex }, mdInline(cell, `td${key}-${rowIndex}-${cellIndex}`)),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          );
          continue;
        }

        const buffer = [line];
        i += 1;
        while (
          i < lines.length &&
          lines[i].trim() &&
          !MD_BLOCK_START.test(lines[i]) &&
          !MD_TABLE_ROW.test(lines[i])
        ) {
          buffer.push(lines[i]);
          i += 1;
        }
        out.push(h("p", { key: key++ }, mdInline(buffer.join("\n"), `p${key}`)));
      }

      return out;
    }

    /** 答卷渲染：JSON 高亮兜底 + Markdown；流式中降级纯文本。 */
    function RichText({ text, streaming }) {
      const value = String(text || "");
      const trimmed = value.trim();

      if (!streaming && trimmed && (trimmed.startsWith("{") || trimmed.startsWith("["))) {
        try {
          const parsed = JSON.parse(trimmed);
          return h(CodeBlock, { lang: "json", code: JSON.stringify(parsed, null, 2), label: "JSON" });
        } catch {
          /* 不是合法 JSON，按 Markdown 走 */
        }
      }

      if (streaming) {
        return h("pre", { className: "ma-stream" }, value, h("span", { className: "ma-caret" }));
      }

      return h("div", { className: "ma-md" }, renderMarkdown(value));
    }