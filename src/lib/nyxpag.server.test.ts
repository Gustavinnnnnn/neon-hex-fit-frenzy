import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyNyxPagWebhookSignature } from './nyxpag.server';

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
