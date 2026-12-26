// A small, safe subset of Markdown. It produces data, never HTML, so text can never become markup.
export type Inline =
  | { type: "text"; value: string }
  | { type: "code"; value: string }
  | { type: "link"; href: string; children: Inline[] }
  | { type: "bold" | "italic" | "underline" | "strike" | "spoiler" | "highlight" | "sup"; children: Inline[] };

export type Block =
  | { type: "paragraph" | "quote" | "heading"; children: Inline[] }
  | { type: "list"; ordered: boolean; items: Inline[][] }
  | { type: "codeblock"; value: string }
  | { type: "divider" };

const INLINE = new RegExp(
  [
    String.raw`\\([\\\x60*_~|=^\[\]()#>.-])`, // 1 escaped character
    String.raw`\x60([^\x60\n]+)\x60`, // 2 code
    String.raw`\[([^\]\n]+)\]\((https?:\/\/[^\s()]+)\)`, // 3, 4 named link
    String.raw`(https?:\/\/[^\s<>()|*]*[^\s<>()|*.,!?:;'"~^=_])`, // 5 bare link
    String.raw`\*\*(?=\S)([\s\S]*?\S)\*\*(?!\*)`, // 6 bold
    String.raw`__(?=\S)([\s\S]*?\S)__`, // 7 underline
    String.raw`~~(?=\S)([\s\S]*?\S)~~`, // 8 strike
    String.raw`\|\|([\s\S]+?)\|\|`, // 9 spoiler
    String.raw`==(?=\S)([\s\S]*?\S)==`, // 10 highlight
    String.raw`\^([^\s^]+)\^`, // 11 superscript
    String.raw`\*(?=[^\s*])([^*\n]*[^\s*])\*`, // 12 italic
  ].join("|"),
);

const WRAPPERS = [
  [6, "bold"], [7, "underline"], [8, "strike"], [9, "spoiler"], [10, "highlight"], [11, "sup"], [12, "italic"],
] as const;

export function parseInline(text: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  const push = (value: string) => {
    if (!value) return;
    const last = out.at(-1);
    if (last?.type === "text") last.value += value;
    else out.push({ type: "text", value });
  };
  let rest = text;
  while (rest) {
    const match = depth < 6 ? INLINE.exec(rest) : null;
    if (!match) break;
    push(rest.slice(0, match.index));
    rest = rest.slice(match.index + match[0].length);
    if (match[1] !== undefined) push(match[1]);
    else if (match[2] !== undefined) out.push({ type: "code", value: match[2] });
    else if (match[4] !== undefined) out.push({ type: "link", href: match[4], children: parseInline(match[3]!, depth + 1) });
    else if (match[5] !== undefined) out.push({ type: "link", href: match[5], children: [{ type: "text", value: match[5] }] });
    else {
      const [group, type] = WRAPPERS.find(([index]) => match[index] !== undefined)!;
      out.push({ type, children: parseInline(match[group]!, depth + 1) });
    }
  }
  push(rest);
  return out;
}

const FENCE = /^```/;
const BULLET = /^[-*] +/;
const NUMBER = /^\d{1,3}[.)] +/;
const QUOTE = /^> ?/;
const HEADING = /^#{1,3} +/;
const DIVIDER = /^(---|\*\*\*)\s*$/;

export function parseBlocks(text: string): Block[] {
  const lines = text.split("\n");
  const blocks: Block[] = [];
  let i = 0;
  const take = (pattern: RegExp) => {
    const taken: string[] = [];
    while (i < lines.length && pattern.test(lines[i]!)) taken.push(lines[i++]!.replace(pattern, ""));
    return taken;
  };
  const special = (line: string) => [FENCE, BULLET, NUMBER, QUOTE, HEADING, DIVIDER].some((pattern) => pattern.test(line));

  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) i++;
    else if (FENCE.test(line)) {
      const code: string[] = [];
      for (i++; i < lines.length && !FENCE.test(lines[i]!); i++) code.push(lines[i]!);
      i++;
      blocks.push({ type: "codeblock", value: code.join("\n") });
    } else if (DIVIDER.test(line)) {
      blocks.push({ type: "divider" });
      i++;
    } else if (HEADING.test(line)) {
      blocks.push({ type: "heading", children: parseInline(line.replace(HEADING, "")) });
      i++;
    } else if (QUOTE.test(line)) blocks.push({ type: "quote", children: parseInline(take(QUOTE).join("\n")) });
    else if (BULLET.test(line)) blocks.push({ type: "list", ordered: false, items: take(BULLET).map((item) => parseInline(item)) });
    else if (NUMBER.test(line)) blocks.push({ type: "list", ordered: true, items: take(NUMBER).map((item) => parseInline(item)) });
    else {
      const paragraph = [lines[i++]!];
      while (i < lines.length && lines[i]!.trim() && !special(lines[i]!)) paragraph.push(lines[i++]!);
      blocks.push({ type: "paragraph", children: parseInline(paragraph.join("\n")) });
    }
  }
  return blocks;
}
