// What each toolbar button does to the text in the box.
export type Format =
  | "bold" | "italic" | "underline" | "strike" | "spoiler" | "highlight" | "sup" | "code"
  | "heading" | "quote" | "bullet" | "number" | "codeblock" | "link" | "divider";

const WRAP: Partial<Record<Format, string>> = {
  bold: "**", italic: "*", underline: "__", strike: "~~", spoiler: "||", highlight: "==", sup: "^", code: "`",
};
const PREFIX: Partial<Record<Format, string>> = { heading: "# ", quote: "> ", bullet: "- ", number: "1. " };

export interface Edit {
  value: string;
  /** The selection to restore. */
  start: number;
  end: number;
}

export function applyFormat(value: string, start: number, end: number, format: Format): Edit {
  const before = value.slice(0, start);
  const selected = value.slice(start, end);
  const after = value.slice(end);
  const put = (text: string, from: number, length: number): Edit => ({
    value: before + text + after, start: start + from, end: start + from + length,
  });

  const mark = WRAP[format];
  if (mark) {
    // Pressing the same button again removes the marks.
    if (before.endsWith(mark) && after.startsWith(mark)) {
      return {
        value: before.slice(0, -mark.length) + selected + after.slice(mark.length),
        start: start - mark.length, end: end - mark.length,
      };
    }
    const text = selected || "text";
    return put(mark + text + mark, mark.length, text.length);
  }
  if (format === "link") {
    const label = selected || "link text";
    return put(`[${label}](https://)`, label.length + 3, 8);
  }
  const newline = before && !before.endsWith("\n") ? "\n" : "";
  if (format === "divider") return put(`${selected}${newline}---\n`, selected.length + newline.length + 4, 0);
  if (format === "codeblock") {
    const text = selected || "code";
    return put(`${newline}\`\`\`\n${text}\n\`\`\``, newline.length + 4, text.length);
  }

  // Line formats apply to every line the selection touches.
  const from = before.lastIndexOf("\n") + 1;
  const block = value.slice(from, end);
  const lines = block.split("\n").map((line, index) => (format === "number" ? `${index + 1}. ` : PREFIX[format]!) + line);
  const text = lines.join("\n");
  return { value: value.slice(0, from) + text + after, start: from + text.length, end: from + text.length };
}
