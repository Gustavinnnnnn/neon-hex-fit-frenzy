// Cliente da API NyxPag (https://docs.nyxpag.com). A chave nunca sai do servidor.
import { z } from "zod";
import { classifyNyxError, GatewayError, nyxPaymentSchema, nyxWithdrawalSchema, type Gateway } from "./finance-core";

const BASE = "https://api.nyxpag.com/v1";
const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

export function nyxConfigured() {
  return { apiKey: Boolean(process.env["NYXPAG_API_KEY"]), webhookSecret: Boolean(process.env["NYXPAG_WEBHOOK_SECRET"]) };
}

async function call(method: "GET" | "POST", path: string, options: { idempotencyKey?: string; body?: unknown } = {}): Promise<unknown> {
  const apiKey = process.env["NYXPAG_API_KEY"];
  if (!apiKey) throw new GatewayError("config", "NOT_CONFIGURED", "A chave da NyxPag não foi configurada.");
  const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      method,
      headers,
      body: options.body === undefined ? null : JSON.stringify(options.body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new GatewayError("uncertain", "NETWORK", "Sem resposta da NyxPag.");
  }
  const json: unknown = await response.json().catch(() => null);
  if (response.ok) return json;
  const parsed = errorSchema.safeParse(json);
  const code = parsed.success ? parsed.data.error.code : `HTTP_${response.status}`;
  const message = parsed.success ? parsed.data.error.message.slice(0, 200) : "Resposta inesperada da NyxPag.";
  throw new GatewayError(classifyNyxError(response.status, code), code, message);
}

function parse<T>(schema: z.ZodType<T>, json: unknown): T {
  const result = schema.safeParse(json);
  // Resposta 2xx fora do formato documentado: não dá para saber o que aconteceu; concilia depois.
  if (!result.success) throw new GatewayError("uncertain", "UNEXPECTED_RESPONSE", "A NyxPag respondeu em um formato inesperado.");
  return result.data;
}

export const nyxGateway: Gateway = {
  async createCharge(amount, idempotencyKey, description) {
    return parse(nyxPaymentSchema, await call("POST", "/payments", { idempotencyKey, body: { amount, method: "pix", description } }));
  },
  async getPayment(id) {
    return parse(nyxPaymentSchema, await call("GET", `/payments/${encodeURIComponent(id)}`));
  },
  async createWithdrawal(input, idempotencyKey) {
    return parse(nyxWithdrawalSchema, await call("POST", "/withdrawals", { idempotencyKey, body: input }));
  },
  async getWithdrawal(id) {
    return parse(nyxWithdrawalSchema, await call("GET", `/withdrawals/${encodeURIComponent(id)}`));
  },
};

const balanceSchema = z.object({ available: z.number(), blocked: z.number(), pending: z.number(), total: z.number() });
export async function nyxStatus() {
  const configured = nyxConfigured();
  if (!configured.apiKey) return { ...configured, reachable: false, error: "NOT_CONFIGURED", balance: null };
  try {
    await call("GET", "/ping");
  } catch (error) {
    return { ...configured, reachable: false, error: error instanceof GatewayError ? error.code : "NETWORK", balance: null };
  }
  try {
    return { ...configured, reachable: true, error: null, balance: parse(balanceSchema, await call("GET", "/balance")) };
  } catch (error) {
    return { ...configured, reachable: true, error: error instanceof GatewayError ? error.code : "NETWORK", balance: null };
  }
}
