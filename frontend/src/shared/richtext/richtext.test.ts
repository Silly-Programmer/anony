import assert from "node:assert/strict";
import { test } from "node:test";
import { applyFormat } from "./format.ts";
import { parseBlocks, parseInline, type Inline } from "./parse.ts";

const types = (nodes: Inline[]) => nodes.map((node) => node.type);

test("inline styles, including nested ones", () => {
  assert.deepEqual(types(parseInline("**b** *i* __u__ ~~s~~ ||x|| ==h== ^2^ `c`")).filter((t) => t !== "text"), [
    "bold", "italic", "underline", "strike", "spoiler", "highlight", "sup", "code",
  ]);
  const [outer] = parseInline("||**secret**||");
  assert.ok(outer!.type === "spoiler" && outer.children[0]!.type === "bold");
});

test("ordinary writing is left alone", () => {
  for (const text of ["2 * 3 * 4", "snake_case_name", "a || b", "<img src=x onerror=alert(1)>", "\\*not italic\\*"]) {
    assert.deepEqual(types(parseInline(text)), ["text"], text);
  }
});

test("only web links become links", () => {
  assert.deepEqual(types(parseInline("[x](javascript:alert(1))")), ["text"]);
  const link = parseInline("see https://example.com/a.")[1]!;
  assert.ok(link.type === "link" && link.href === "https://example.com/a");
});

test("blocks", () => {
  const blocks = parseBlocks("# Title\n> quoted\n- a\n- b\n1. one\n```\n**raw**\n```\n---\nplain\nmore");
  assert.deepEqual(blocks.map((b) => b.type), ["heading", "quote", "list", "list", "codeblock", "divider", "paragraph"]);
});

test("toolbar buttons wrap, unwrap and prefix", () => {
  const bold = applyFormat("say hi now", 4, 6, "bold");
  assert.equal(bold.value, "say **hi** now");
  assert.equal(applyFormat(bold.value, bold.start, bold.end, "bold").value, "say hi now");
  assert.equal(applyFormat("a\nb", 0, 3, "number").value, "1. a\n2. b");
  assert.equal(applyFormat("", 0, 0, "spoiler").value, "||text||");
});
