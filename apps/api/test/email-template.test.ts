import test from "node:test";
import assert from "node:assert/strict";
import { renderEmail } from "../src/mail/email-template";

test("escapes content and keeps the link and disclaimer", () => {
  const { html, text } = renderEmail({ title: "<b>Hi</b>", paragraphs: ["a & b"], action: { label: "Open", url: "https://example.test/x?a=1&b=2" } }, "https://example.test");
  assert.ok(html.includes("&lt;b&gt;Hi&lt;/b&gt;") && !html.includes("<b>Hi"));
  assert.ok(html.includes("a=1&amp;b=2"));
  assert.ok(text.includes("https://example.test/x?a=1&b=2"));
  assert.ok(text.includes("unofficial Roblox roleplay"));
});
