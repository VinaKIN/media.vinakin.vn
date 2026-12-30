import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chatbotSignIn,
  isChatbotSignIn,
  oldDestination,
} from "../scripts/suite-entry";

test("Chatbot V10 chỉ nhận đường đăng nhập riêng, không đổi liên kết Marketing cũ", () => {
  assert.equal(chatbotSignIn, "index.html#resume-chatbot-v10");
  assert.equal(oldDestination("#legacy-adv"), "adv");
  assert.equal(oldDestination("#resume-chatbot-v10"), undefined);
  const base = "https://example.test/";
  assert.equal(isChatbotSignIn(new URL(chatbotSignIn, base)), true);
  assert.equal(
    isChatbotSignIn(new URL(chatbotSignIn, "http://localhost:3055/")),
    true,
  );
  for (const path of [
    "index.html#legacy-adv",
    "index.html",
    "#resume-chatbot-v10",
    "v5/" + chatbotSignIn,
    "file:///index.html#resume-chatbot-v10",
    "index.html?next=https://example.test#resume-chatbot-v10",
    "index.html#resume-chatbot-v10/other",
  ])
    assert.equal(isChatbotSignIn(new URL(path, base)), false);
});
