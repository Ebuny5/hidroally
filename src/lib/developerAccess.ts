/**
 * Who sees the technical details when a screen fails. Everyone else gets the friendly
 * "catching its breath" screen with no error text. The developer account is matched by a
 * fingerprint of its email, so the address itself is not published with the website.
 */
const DEVELOPER_EMAIL_SHA256 = "19c5a2dd30173e8a9dfdb163562ec70a6fecf38b664c0206dadfba7c5f40da39";

export async function isDeveloperEmail(email?: string | null): Promise<boolean> {
  const value = email?.trim().toLowerCase();
  if (!value) return false;
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    return hex === DEVELOPER_EMAIL_SHA256;
  } catch {
    return false;
  }
}

/** What "Copy Error for Lovable" puts on the clipboard. */
export function errorReport(error: Error | undefined, componentStack: string | undefined, page: string): string {
  return [
    "HidroAlly error report",
    `Page: ${page}`,
    `Error: ${error?.name ?? "Error"}: ${error?.message ?? "Unknown error"}`,
    error?.stack ? `Stack:\n${error.stack}` : "",
    componentStack ? `Screen parts:${componentStack}` : "",
  ].filter(Boolean).join("\n\n");
}
