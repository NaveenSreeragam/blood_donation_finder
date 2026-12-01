interface TurnstileResponse {
  success: boolean;
  'error-codes'?: string[];
}

/**
 * Verifies a Cloudflare Turnstile token on the server.
 * When TURNSTILE_SECRET_KEY is not configured in development, verification is skipped
 * so local testing works without Turnstile keys. In production, the key is required.
 */
export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string
): Promise<{ ok: boolean; error?: string }> {
  const secretKey = process.env.TURNSTILE_SECRET_KEY;

  if (!secretKey) {
    if (process.env.NODE_ENV === 'production') {
      return {
        ok: false,
        error: 'Verification service is not configured on the server.',
      };
    }
    return { ok: true };
  }

  if (!token || !token.trim()) {
    return {
      ok: false,
      error: 'Please complete the human verification check before submitting.',
    };
  }

  try {
    const formData = new URLSearchParams();
    formData.append('secret', secretKey);
    formData.append('response', token.trim());
    if (remoteIp && remoteIp !== 'unknown') {
      formData.append('remoteip', remoteIp);
    }

    const res = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString(),
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        error: 'Could not verify human check. Please try again.',
      };
    }

    const result = (await res.json()) as TurnstileResponse;
    if (!result.success) {
      return {
        ok: false,
        error: 'Human verification failed. Please retry and submit again.',
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Could not reach verification service. Please try again.',
    };
  }
}
