import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import {
  combineSpeechTranscript,
  createVoiceSilenceController,
} from "../lib/voice.ts";

describe("priority 6: voice input UI and silence auto-send", () => {
  it("combines interim and final speech transcripts cleanly", () => {
    assert.equal(
      combineSpeechTranscript("Show me", "veg biryani"),
      "Show me veg biryani"
    );
    assert.equal(combineSpeechTranscript("", "paneer"), "paneer");
    assert.equal(combineSpeechTranscript("   ", "   "), "");
  });

  it("auto-sends once after silence, resets on new speech, ignores empty, and supports cancel", async () => {
    const sent: string[] = [];
    const ctrl = createVoiceSilenceController((t) => sent.push(t), 60);

    // Empty transcript does not trigger send
    ctrl.onSpeechActivity("   ");
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(sent.length, 0);

    // Interim speech followed by resumed speech resets timer
    ctrl.onSpeechActivity("Show me");
    await new Promise((r) => setTimeout(r, 35));
    ctrl.onSpeechActivity("Show me paneer");
    await new Promise((r) => setTimeout(r, 35));
    assert.equal(sent.length, 0);

    await new Promise((r) => setTimeout(r, 70));
    assert.deepEqual(sent, ["Show me paneer"]);

    // Further speech activity after submission does not duplicate
    ctrl.onSpeechActivity("Show me paneer extra");
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(sent.length, 1);

    // Cancel prevents auto-send
    const cancelledSent: string[] = [];
    const ctrl2 = createVoiceSilenceController((t) => cancelledSent.push(t), 50);
    ctrl2.onSpeechActivity("Cancel test");
    ctrl2.cancel();
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(cancelledSent.length, 0);
  });

  it("has permanently removed SpeechSynthesis TTS and Audio/Muted toggle from GenieWorkspace", () => {
    const src = fs.readFileSync("components/GenieWorkspace.tsx", "utf8");
    assert.equal(src.includes("speechSynthesis"), false);
    assert.equal(src.includes("SpeechSynthesisUtterance"), false);
    assert.equal(src.includes("Mute voice output"), false);
  });
});
