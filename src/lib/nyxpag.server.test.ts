import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPixPayment, pingNyxPag, verifyNyxPagWebhookSignature } from './nyxpag.server';

function signed(body: string, secret: string, timestamp: number) {
  const digest = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  return `t=${timestamp},v1=${digest}`;
}

describe('verifyNyxPagWebhookSignature', () => {
  const secret = 'webhook-secret-for-tests';
  const body = JSON.stringify({ id: 'evt_123', type: 'payment.paid', data: { id: 'NYX-123' } });
  const now = 1_800_000_000;

  it('accepts an authentic signature for the exact raw body', () => {
    expect(verifyNyxPagWebhookSignature(body, signed(body, secret, now), secret, now)).toBe(true);
  });

  it('rejects a body modified after signing', () => {
    expect(verifyNyxPagWebhookSignature(body + ' ', signed(body, secret, now), secret, now)).toBe(false);
  });

  it('rejects signatures older than five minutes', () => {
    expect(verifyNyxPagWebhookSignature(body, signed(body, secret, now - 301), secret, now)).toBe(false);
  });

  it('rejects missing secrets, malformed headers and invalid hex', () => {
    expect(verifyNyxPagWebhookSignature(body, signed(body, secret, now), undefined, now)).toBe(false);
    expect(verifyNyxPagWebhookSignature(body, 'not-a-signature', secret, now)).toBe(false);
    expect(verifyNyxPagWebhookSignature(body, `t=${now},v1=zz`, secret, now)).toBe(false);
  });
});

describe('createPixPayment input safety', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('rejects values below R$ 1 and non-integer cents before network access', async () => {
    await expect(createPixPayment({ amount: 99, description: 'Teste', idempotencyKey: 'pedido-0001' })).rejects.toThrow('mínimo');
    await expect(createPixPayment({ amount: 100.5, description: 'Teste', idempotencyKey: 'pedido-0001' })).rejects.toThrow('mínimo');
  });

  it('requires a valid idempotency key', async () => {
    await expect(createPixPayment({ amount: 500, description: 'Teste', idempotencyKey: 'curta' })).rejects.toThrow('idempotência');
  });

  it('sends amounts in cents and keeps the API key server-side', async () => {
    vi.stubEnv('NYXPAG_API_KEY', 'nyx_live_test_key');
    const response = new Response(JSON.stringify({
      id: 'NYX-TEST1234',
      status: 'pending',
      method: 'pix',
      amount: 500,
      copyPaste: '000201...',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
      paidAt: null,
    }), { status: 201, headers: { 'Content-Type': 'application/json' } });
    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);

    const payment = await createPixPayment({
      amount: 500,
      description: 'Depósito HEXA',
      idempotencyKey: 'deposit-order-0001',
    });

    expect(payment.id).toBe('NYX-TEST1234');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.nyxpag.com/v1/payments');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer nyx_live_test_key');
    expect(new Headers(init.headers).get('Idempotency-Key')).toBe('deposit-order-0001');
    expect(JSON.parse(String(init.body))).toEqual({ amount: 500, description: 'Depósito HEXA' });
  });
});


describe('pingNyxPag', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('checks credentials through the documented balance endpoint', async () => {
    vi.stubEnv('NYXPAG_API_KEY', 'nyx_live_test_key');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ available: 1000 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await pingNyxPag();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.nyxpag.com/v1/balance');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer nyx_live_test_key');
    expect(init.cache).toBe('no-store');
  });
});
