export type DetectedLanguage = "english" | "hinglish" | "hindi";

const HINGLISH_MARKERS = [
  "mujhe",
  "chahiye",
  "andar",
  "khana",
  "khila",
  "kuch",
  "achha",
  "accha",
  "batao",
  "batayein",
  "karo",
  "karein",
  "hain",
  "nahi",
  "haan",
  "rupaye",
  "sabse",
  "sasti",
  "rakhein",
  "kaunsi",
  "kitna",
  "mere",
  "liye",
  "theek",
  "kahan",
  "kidhar",
  "pichle",
  "khule",
  "dabao",
  "dhundho",
];

/**
 * Detects whether a message is Hindi (Devanagari), Roman Hinglish, or English.
 * Requires at least two Hinglish markers so single-word code-mixed queries like
 * "Bengaluru mein paneer options dikhao" can stay in English.
 */
export function detectMessageLanguage(text: string): DetectedLanguage {
  if (/[\u0900-\u097F]/.test(text)) {
    return "hindi";
  }

  const tokens = text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);

  let hits = 0;
  for (const token of tokens) {
    if (HINGLISH_MARKERS.includes(token)) {
      hits++;
    }
  }

  if (hits >= 2 || /\bke\s+andar\b/i.test(text) || /\btry\s+in\s+hinglish\b/i.test(text)) {
    return "hinglish";
  }
  return "english";
}

/**
 * Preserves the active conversation language across short follow-up turns
 * (e.g. "confirm", "yes", "R001") while allowing explicit language switches.
 */
export function detectConversationLanguage(
  userMessages: string[]
): DetectedLanguage {
  let active: DetectedLanguage = "english";
  for (const msg of userMessages) {
    const trimmed = msg.trim();
    if (!trimmed) continue;
    const detected = detectMessageLanguage(trimmed);
    if (detected !== "english") {
      active = detected;
    } else if (trimmed.split(/\s+/).length >= 2) {
      // Any multi-word English message switches back to English immediately;
      // only 1-word confirmations/IDs (e.g. "yes", "R001") inherit prior language.
      active = "english";
    }
  }
  return active;
}
