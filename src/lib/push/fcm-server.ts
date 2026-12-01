import crypto from 'crypto';

interface FirebaseServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface WebPushPayload {
  title: string;
  body: string;
  /** Relative or absolute URL opened when the user taps the notification */
  url: string;
  data?: Record<string, string>;
}

export interface SendPushResult {
  ok: boolean;
  messageId?: string;
  error?: string;
  isInvalidToken?: boolean;
}

let cachedToken: { accessToken: string; expiresAtMs: number } | null = null;

function parseServiceAccount(): FirebaseServiceAccount {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw || !raw.trim()) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not configured.');
  }

  let jsonText = raw.trim();
  // Allow either raw JSON or base64-encoded JSON (handy in Vercel env vars)
  if (!jsonText.startsWith('{')) {
    jsonText = Buffer.from(jsonText, 'base64').toString('utf8');
  }

  const parsed = JSON.parse(jsonText) as Partial<FirebaseServiceAccount>;
  if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_JSON is missing project_id, client_email, or private_key.'
    );
  }

  return {
    project_id: parsed.project_id,
    client_email: parsed.client_email,
    private_key: parsed.private_key.replace(/\\n/g, '\n'),
  };
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getGoogleAccessToken(
  sa: FirebaseServiceAccount
): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAtMs - 60_000) {
    return cachedToken.accessToken;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  const unsignedJwt = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsignedJwt);
  signer.end();
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${unsignedJwt}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };

  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(
      `Failed to get Google OAuth2 token: ${tokenData.error_description || tokenData.error || tokenRes.statusText}`
    );
  }

  cachedToken = {
    accessToken: tokenData.access_token,
    expiresAtMs: Date.now() + (tokenData.expires_in || 3600) * 1000,
  };

  return cachedToken.accessToken;
}

/**
 * Sends a single web push notification via Firebase Cloud Messaging HTTP v1 API.
 * Uses pure Node crypto + fetch (no heavy firebase-admin dependency).
 */
export async function sendFcmWebPush(
  deviceToken: string,
  payload: WebPushPayload
): Promise<SendPushResult> {
  try {
    const sa = parseServiceAccount();
    const accessToken = await getGoogleAccessToken(sa);

    const dataFields: Record<string, string> = {
      url: payload.url,
      ...(payload.data || {}),
    };

    const fcmRes = await fetch(
      `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token: deviceToken,
            notification: {
              title: payload.title,
              body: payload.body,
            },
            data: dataFields,
            webpush: {
              headers: {
                Urgency: 'high',
                TTL: '3600',
              },
              notification: {
                title: payload.title,
                body: payload.body,
                icon: '/icons/icon-192.png',
                requireInteraction: true,
              },
              fcm_options: {
                link: payload.url,
              },
            },
          },
        }),
      }
    );

    const body = (await fcmRes.json()) as {
      name?: string;
      error?: {
        code?: number;
        message?: string;
        status?: string;
        details?: Array<{ errorCode?: string }>;
      };
    };

    if (!fcmRes.ok) {
      const fcmErrorCode =
        body.error?.details?.find((d) => d.errorCode)?.errorCode ||
        body.error?.status ||
        'FCM_ERROR';
      const isInvalidToken =
        fcmErrorCode === 'UNREGISTERED' ||
        fcmErrorCode === 'INVALID_ARGUMENT' ||
        body.error?.status === 'NOT_FOUND';

      return {
        ok: false,
        error: `${fcmErrorCode}: ${body.error?.message || fcmRes.statusText}`,
        isInvalidToken,
      };
    }

    return {
      ok: true,
      messageId: body.name,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unknown FCM send error',
    };
  }
}
