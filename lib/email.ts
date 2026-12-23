export interface SendVerificationResult {
  sent: boolean;
  reason?: string;
}

/**
 * Resolves the canonical public origin for verification links so Host headers
 * cannot be manipulated in production.
 */
export function getCanonicalAppOrigin(
  requestUrl: string,
  nodeEnv = process.env.NODE_ENV
): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    let parsed: URL;
    try {
      parsed = new URL(configured);
    } catch {
      throw new Error("NEXT_PUBLIC_APP_URL must be a valid HTTP/HTTPS URL.");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("NEXT_PUBLIC_APP_URL must use http or https.");
    }
    if (nodeEnv === "production" && parsed.protocol !== "https:") {
      throw new Error("NEXT_PUBLIC_APP_URL must use https in production.");
    }
    return parsed.origin;
  }

  if (nodeEnv === "production") {
    throw new Error(
      "NEXT_PUBLIC_APP_URL is required in production for verification links."
    );
  }

  try {
    const reqOrigin = new URL(requestUrl);
    if (reqOrigin.protocol === "http:" || reqOrigin.protocol === "https:") {
      return reqOrigin.origin;
    }
  } catch {
    // Fall back to localhost in non-production when requestUrl is malformed.
  }
  return "http://localhost:3000";
}

export async function sendVerificationEmail(
  toEmail: string,
  verifyUrl: string
): Promise<SendVerificationResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();

  if (!apiKey || !from) {
    return {
      sent: false,
      reason:
        "Email provider not configured (set RESEND_API_KEY and EMAIL_FROM).",
    };
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [toEmail],
      subject: "Verify your Twiggy Genie email",
      text: `Verify your Twiggy Genie account by opening: ${verifyUrl}`,
    }),
  });

  if (!res.ok) {
    return { sent: false, reason: "Failed to send verification email." };
  }
  return { sent: true };
}
