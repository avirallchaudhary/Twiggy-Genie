/**
 * Combines finalized and interim speech-recognition segments into a single
 * live input string without losing earlier recognized text.
 */
export function combineSpeechTranscript(
  finalText: string,
  interimText: string
): string {
  return [finalText.trim(), interimText.trim()].filter(Boolean).join(" ").trim();
}

export interface VoiceSilenceController {
  onSpeechActivity: (transcript: string) => void;
  cancel: () => void;
  markSubmitted: () => void;
}

/**
 * Manages silence-based auto-send strictly for active microphone sessions.
 * Resets the timer whenever new speech arrives, ignores empty text, and
 * ensures a recognized voice message is submitted at most once.
 */
export function createVoiceSilenceController(
  onAutoSend: (text: string) => void,
  silenceMs = 1800
): VoiceSilenceController {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let latestText = "";
  let submitted = false;
  let cancelled = false;

  const clear = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return {
    onSpeechActivity(transcript: string) {
      if (submitted || cancelled) return;
      latestText = transcript.trim();
      clear();
      if (!latestText) return;
      timer = setTimeout(() => {
        if (submitted || cancelled) return;
        const textToSend = latestText.trim();
        if (!textToSend) return;
        submitted = true;
        onAutoSend(textToSend);
      }, silenceMs);
    },
    cancel() {
      cancelled = true;
      clear();
    },
    markSubmitted() {
      submitted = true;
      clear();
    },
  };
}
