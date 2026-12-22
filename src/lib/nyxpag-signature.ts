// Validação da assinatura dos webhooks da NyxPag: HMAC-SHA256 sobre "<t>.<corpo bruto>".
// https://docs.nyxpag.com/webhooks/assinatura
const encoder = new TextEncoder();

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

export async function verifyNyxSignature(
  rawBody: string,
  header: string,
  secret: string,
  nowSeconds: number,
  toleranceSeconds = 300,
): Promise<boolean> {
  if (!secret) return false;
  const parts = new Map<string, string>();
  for (const item of header.split(",")) {
    const index = item.indexOf("=");
    if (index > 0) parts.set(item.slice(0, index).trim(), item.slice(index + 1).trim());
  }
  const t = parts.get("t");
  const v1 = parts.get("v1");
  if (!t || !v1 || !/^\d{1,12}$/.test(t)) return false;
  if (Math.abs(nowSeconds - Number(t)) > toleranceSeconds) return false;
  const signature = hexToBytes(v1);
  if (!signature || signature.length !== 32) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  // crypto.subtle.verify compara em tempo constante.
  return crypto.subtle.verify("HMAC", key, signature as BufferSource, encoder.encode(`${t}.${rawBody}`));
}
