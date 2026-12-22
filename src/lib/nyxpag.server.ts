import { createHmac, timingSafeEqual } from 'node:crypto';

const API_BASE = 'https://api.nyxpag.com/v1';

export type NyxPagPayment = {
  id: string;
  status: 'pending' | 'paid' | 'expired' | 'refunded' | string;
  method: 'pix' | string;
  amount: number;
  copyPaste: string | null;
  createdAt: string;
  expiresAt: string | null;
  paidAt: string | null;
};

export type NyxPagBalance = Record<string, unknown>;

export class NyxPagError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null,
  ) {
    super(message);
    this.name = 'NyxPagError';
  }
}

function credentials() {
  const apiKey = process.env.NYXPAG_API_KEY;
  if (!apiKey) throw new Error('NYXPAG_API_KEY não configurada no servidor.');
  return apiKey;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${credentials()}`);
  headers.set('Accept', 'application/json');
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    signal: init.signal ?? AbortSignal.timeout(15_000),
    cache: 'no-store',
  });
  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new NyxPagError(
      error?.message ?? 'A NyxPag não conseguiu concluir a operação.',
      response.status,
      error?.code ?? null,
    );
  }
  if (body === null) throw new NyxPagError('Resposta inválida da NyxPag.', response.status, null);
  return body as T;
}

/** Amount is always BRL cents, never a floating-point real value. */
export async function createPixPayment(input: {
  amount: number;
  description: string;
  idempotencyKey: string;
}) {
  if (!Number.isSafeInteger(input.amount) || input.amount < 100) {
    throw new Error('O depósito mínimo é R$ 1,00.');
  }
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(input.idempotencyKey)) {
    throw new Error('Chave de idempotência inválida.');
  }
  return request<NyxPagPayment>('/payments', {
    method: 'POST',
    headers: { 'Idempotency-Key': input.idempotencyKey },
    body: JSON.stringify({ amount: input.amount, description: input.description.slice(0, 140) }),
  });
}

export function getPixPayment(paymentId: string) {
  if (!/^NYX-[A-Za-z0-9-]+$/.test(paymentId)) throw new Error('Identificador de cobrança inválido.');
  return request<NyxPagPayment>(`/payments/${encodeURIComponent(paymentId)}`);
}

export function getNyxPagBalance() {
  return request<NyxPagBalance>('/balance');
}

/**
 * NyxPag signs: HMAC-SHA256(secret, "${timestamp}.${rawBody}").
 * Verify the exact raw request body before parsing JSON or trusting any event.
 */
export function verifyNyxPagWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret = process.env.NYXPAG_WEBHOOK_SECRET,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  if (!secret || !signatureHeader) return false;
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((part) => {
      const index = part.indexOf('=');
      return index < 0 ? [part.trim(), ''] : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
    }),
  );
  const timestamp = parts['t'];
  const receivedHex = parts['v1'];
  if (!timestamp || !/^\d+$/.test(timestamp) || !receivedHex || !/^[a-f0-9]{64}$/i.test(receivedHex)) return false;
  const seconds = Number(timestamp);
  if (!Number.isSafeInteger(seconds) || Math.abs(nowSeconds - seconds) > 300) return false;

  const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest();
  const received = Buffer.from(receivedHex, 'hex');
  return received.length === expected.length && timingSafeEqual(received, expected);
}

/** Confirms that the configured API key is accepted using the documented balance endpoint. */
export function pingNyxPag() {
  return request<NyxPagBalance>('/balance');
}
