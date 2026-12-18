export type PushResult = { success: boolean; error?: string; httpStatus?: number; messageId?: string; details?: { status: string; code: string } };

/** Only provider enum codes are retained: never store arbitrary provider text or tokens. */
export function fcmFailure(httpStatus: number, body: unknown): PushResult {
  const error = (body as any)?.error;
  const allowed = new Set(['UNREGISTERED', 'SENDER_ID_MISMATCH', 'INVALID_ARGUMENT', 'QUOTA_EXCEEDED', 'UNAVAILABLE', 'INTERNAL', 'THIRD_PARTY_AUTH_ERROR']);
  const code = (Array.isArray(error?.details) ? error.details : []).map((d: any) => d?.errorCode).find((c: unknown) => allowed.has(c as string)) || '';
  const statuses = new Set(['UNAUTHENTICATED', 'PERMISSION_DENIED', 'NOT_FOUND', 'INVALID_ARGUMENT', 'RESOURCE_EXHAUSTED', 'UNAVAILABLE', 'INTERNAL']);
  const status = statuses.has(error?.status) ? error.status : '';
  const category = code === 'SENDER_ID_MISMATCH' ? 'firebase_project_mismatch'
    : code === 'UNREGISTERED' ? 'subscription_expired'
    : httpStatus === 401 ? 'fcm_auth_failed'
    : httpStatus === 403 ? 'fcm_permission_or_api_denied'
    : httpStatus === 404 ? 'fcm_endpoint_or_token_not_found'
    : httpStatus === 400 ? 'fcm_invalid_payload'
    : `fcm_http_${httpStatus}`;
  return { success: false, error: category, httpStatus, details: { status, code } };
}

export function testNotification(id: string) {
  return { title: 'HidroAlly Background Test', body: 'HidroAlly sent this test through Firebase. Please confirm whether it appeared while the app was closed.', kind: 'background-test', tag: `background-test-${id}`, url: '/settings' };
}