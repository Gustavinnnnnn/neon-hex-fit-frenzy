import { describe, expect, it } from "vitest";
import { verifyNyxSignature } from "@/lib/nyxpag-signature";
import {
  classifyNyxError,
  GatewayError,
  handleWebhook,
  reconcile,
  sendWithdrawal,
  startCharge,
  type DepositRow,
  type Gateway,
  type NyxPayment,
  type NyxWithdrawal,
  type Store,
  type WithdrawalRow,
} from "@/lib/finance-core";
import { formatBRL, normalizePixKey, parseBRL } from "@/lib/money";

// Vetor de teste publicado em https://docs.nyxpag.com/webhooks/assinatura
const SECRET = "whsec_exemplo_nyxpag";
const T = 1789056000;
const BODY = '{"id":"evt_exemplo","type":"payment.paid","created_at":"2026-12-21T14:01:32.000Z","data":{"id":"NYX-EXEMPLO","status":"paid"}}';
const V1 = "5fce09690de212989f0641d32c3f9bfc5db37f5ee8c7608eb38a44371028fe8c";

async function sign(body: string, t: number, secret = SECRET) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`)));
  return `t=${t},v1=${[...mac].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** Banco em memória com as mesmas regras de idempotência das operações reais. */
function memory(deposits: (DepositRow & { paid?: boolean })[] = [], withdrawals: WithdrawalRow[] = []) {
  const state = { balance: 0, reserved: 0, events: new Map<string, string>(), log: [] as string[], deposits, withdrawals };
  const store: Store = {
    async attachCharge(id, payment) {
      const d = deposits.find((x) => x.id === id)!;
      d.status = "pending";
      d.provider_id = payment.id;
    },
    async failDeposit(id, error, definitive) {
      state.log.push(`fail:${error}`);
      if (definitive) deposits.find((x) => x.id === id)!.status = "failed";
    },
    async applyPayment(payment) {
      const d = deposits.find((x) => x.provider_id === payment.id);
      if (!d) return "unknown";
      if (payment.status === "paid") {
        if (d.status === "paid") return "already";
        if (payment.amount !== d.amount_cents) return "mismatch";
        d.status = "paid";
        state.balance += d.amount_cents;
        return "credited";
      }
      if (payment.status === "expired" && d.status === "pending") {
        d.status = "expired";
        return "expired";
      }
      return "noop";
    },
    async withdrawalResult(id, result) {
      const w = withdrawals.find((x) => (id ? x.id === id : x.provider_id === result.id));
      if (!w) return "unknown";
      if (["completed", "failed"].includes(w.status)) return "already";
      if (result.status === "processing") {
        w.status = "processing";
        w.provider_id = result.id;
        return "processing";
      }
      if (result.status === "completed") {
        w.status = "completed";
        state.reserved -= w.amount_cents;
        return "completed";
      }
      w.status = "failed";
      state.reserved -= w.amount_cents;
      state.balance += w.amount_cents;
      return "failed";
    },
    async requeueWithdrawal(id) {
      withdrawals.find((x) => x.id === id)!.status = "requested";
    },
    async noteWithdrawal(_id, error) {
      state.log.push(`note:${error}`);
    },
    async recordWebhook(event) {
      const known = state.events.get(event.id);
      if (known && known !== "failed") return false;
      state.events.set(event.id, "received");
      state.log.push(`payload:${JSON.stringify(event.payload)}`);
      return true;
    },
    async finishWebhook(id, status) {
      state.events.set(id, status);
    },
    async openDeposits() {
      return deposits.filter((d) => ["creating", "pending"].includes(d.status));
    },
    async openWithdrawals() {
      return withdrawals.filter((w) => ["sending", "processing"].includes(w.status));
    },
  };
  return { state, store };
}

function gateway(overrides: Partial<Gateway> = {}): Gateway & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async createCharge(amount, key) {
      calls.push(`charge:${key}`);
      return { id: "NYX-1", status: "pending", amount, copyPaste: "000201", expiresAt: "2030-01-01T00:00:00Z" };
    },
    async getPayment(id) {
      calls.push(`get:${id}`);
      return { id, status: "paid", amount: 5000, fee: 50, netAmount: 4950 };
    },
    async createWithdrawal(input, key) {
      calls.push(`withdraw:${key}:${input.amount}`);
      return { id: "NYX-SAQ-1", status: "processing", amount: input.amount, fee: 100 };
    },
    async getWithdrawal(id) {
      calls.push(`getw:${id}`);
      return { id, status: "completed", amount: 3000 };
    },
    ...overrides,
  };
}

describe("assinatura do webhook NyxPag", () => {
  it("aceita o vetor de teste oficial", async () => {
    expect(await verifyNyxSignature(BODY, `t=${T},v1=${V1}`, SECRET, T + 10)).toBe(true);
  });
  it("recusa corpo alterado, segredo errado, assinatura ausente e timestamp fora da janela de 5 minutos", async () => {
    expect(await verifyNyxSignature(BODY + " ", `t=${T},v1=${V1}`, SECRET, T)).toBe(false);
    expect(await verifyNyxSignature(BODY, `t=${T},v1=${V1}`, "whsec_outro", T)).toBe(false);
    expect(await verifyNyxSignature(BODY, `t=${T}`, SECRET, T)).toBe(false);
    expect(await verifyNyxSignature(BODY, "", SECRET, T)).toBe(false);
    expect(await verifyNyxSignature(BODY, `t=${T},v1=${V1}`, SECRET, T + 301)).toBe(false);
    expect(await verifyNyxSignature(BODY, `t=${T},v1=${V1}`, SECRET, T - 301)).toBe(false);
    expect(await verifyNyxSignature(BODY, `t=${T},v1=${V1}`, "", T)).toBe(false);
  });
});

describe("webhook", () => {
  const paid = (id = "evt_1") => JSON.stringify({ id, type: "payment.paid", data: { id: "NYX-1", status: "paid", amount: 5000, fee: 50, netAmount: 4950, payer: { name: "Maria", document: "52998224725" } } });
  const dep = (): DepositRow => ({ id: "d1", status: "pending", amount_cents: 5000, idempotency_key: "hexa-dep-d1", provider_id: "NYX-1" });

  it("credita uma única vez mesmo com o mesmo evento reenviado", async () => {
    const { state, store } = memory([dep()]);
    const body = paid();
    const input = { rawBody: body, signature: await sign(body, T), delivery: "a", secret: SECRET, nowSeconds: T };
    expect(await handleWebhook(store, null, input)).toEqual({ status: 200, result: "credited" });
    expect(await handleWebhook(store, null, { ...input, signature: await sign(body, T + 60), nowSeconds: T + 60 })).toEqual({ status: 200, result: "duplicate" });
    expect(state.balance).toBe(5000);
  });
  it("não credita em dobro quando dois eventos diferentes confirmam a mesma cobrança", async () => {
    const { state, store } = memory([dep()]);
    for (const id of ["evt_1", "evt_2"]) {
      const body = paid(id);
      await handleWebhook(store, null, { rawBody: body, signature: await sign(body, T), delivery: null, secret: SECRET, nowSeconds: T });
    }
    expect(state.balance).toBe(5000);
  });
  it("recusa assinatura inválida sem registrar nem creditar", async () => {
    const { state, store } = memory([dep()]);
    const body = paid();
    const outcome = await handleWebhook(store, null, { rawBody: body, signature: await sign(body, T, "whsec_errado"), delivery: null, secret: SECRET, nowSeconds: T });
    expect(outcome.status).toBe(401);
    expect(state.balance).toBe(0);
    expect(state.events.size).toBe(0);
  });
  it("recusa quando o segredo não está configurado e quando o corpo assinado não é um evento", async () => {
    const { store } = memory();
    expect((await handleWebhook(store, null, { rawBody: "{}", signature: "", delivery: null, secret: undefined, nowSeconds: T })).status).toBe(503);
    expect((await handleWebhook(store, null, { rawBody: "nada", signature: await sign("nada", T), delivery: null, secret: SECRET, nowSeconds: T })).status).toBe(400);
  });
  it("não guarda dados pessoais do pagador", async () => {
    const { state, store } = memory([dep()]);
    const body = paid();
    await handleWebhook(store, null, { rawBody: body, signature: await sign(body, T), delivery: null, secret: SECRET, nowSeconds: T });
    expect(state.log.join(" ")).not.toContain("Maria");
    expect(state.log.join(" ")).not.toContain("52998224725");
  });
  it("não credita valor diferente do solicitado e marca o evento como falho", async () => {
    const { state, store } = memory([dep()]);
    const body = JSON.stringify({ id: "evt_9", type: "payment.paid", data: { id: "NYX-1", status: "paid", amount: 4000 } });
    const outcome = await handleWebhook(store, null, { rawBody: body, signature: await sign(body, T), delivery: null, secret: SECRET, nowSeconds: T });
    expect(outcome.result).toBe("mismatch");
    expect(state.balance).toBe(0);
    expect(state.events.get("evt_9")).toBe("failed");
  });
  it("confirma a situação no provedor antes de creditar: evento 'pago' atrasado de cobrança ainda pendente não credita", async () => {
    const { state, store } = memory([dep()]);
    const body = paid();
    const gw = gateway({ getPayment: async (id) => ({ id, status: "pending", amount: 5000 }) });
    await handleWebhook(store, gw, { rawBody: body, signature: await sign(body, T), delivery: null, secret: SECRET, nowSeconds: T });
    expect(state.balance).toBe(0);
  });
  it("saque que falha devolve o valor reservado uma única vez", async () => {
    const { state, store } = memory([], [{ id: "w1", status: "processing", amount_cents: 3000, key_type: "email", pix_key: "a@b.com", idempotency_key: "hexa-saq-w1", provider_id: "NYX-SAQ-1" }]);
    state.reserved = 3000;
    for (const id of ["evt_a", "evt_b"]) {
      const body = JSON.stringify({ id, type: "withdrawal.failed", data: { id: "NYX-SAQ-1", status: "failed", amount: 3000, failureReason: "titular" } });
      await handleWebhook(store, null, { rawBody: body, signature: await sign(body, T), delivery: null, secret: SECRET, nowSeconds: T });
    }
    expect(state).toMatchObject({ balance: 3000, reserved: 0 });
  });
});

describe("classificação de erros da NyxPag", () => {
  it("separa configuração, recusa definitiva e resultado incerto", () => {
    expect(classifyNyxError(403, "IP_NOT_ALLOWED")).toBe("config");
    expect(classifyNyxError(401, "INVALID_API_KEY")).toBe("config");
    expect(classifyNyxError(422, "WITHDRAWAL_REFUSED")).toBe("refused");
    expect(classifyNyxError(400, "INVALID_REQUEST")).toBe("refused");
    expect(classifyNyxError(503, "UNCONFIRMED")).toBe("uncertain");
    expect(classifyNyxError(409, "IDEMPOTENCY_IN_PROGRESS")).toBe("uncertain");
    expect(classifyNyxError(429, "RATE_LIMITED")).toBe("uncertain");
  });
});

describe("envio de saque", () => {
  const row = (): WithdrawalRow => ({ id: "w1", status: "sending", amount_cents: 3000, key_type: "cpf", pix_key: "52998224725", idempotency_key: "hexa-saq-w1", provider_id: null });
  const failing = (kind: "config" | "refused" | "uncertain", code: string) =>
    gateway({
      createWithdrawal: async () => {
        throw new GatewayError(kind, code, "x");
      },
    });

  it("envia o valor em centavos com a chave de idempotência do saque", async () => {
    const { store, state } = memory([], [row()]);
    const gw = gateway();
    expect(await sendWithdrawal(store, gw, state.withdrawals[0]!)).toBe("processing");
    expect(gw.calls).toEqual(["withdraw:hexa-saq-w1:3000"]);
  });
  it("recusa definitiva devolve o valor reservado", async () => {
    const { store, state } = memory([], [row()]);
    state.reserved = 3000;
    expect(await sendWithdrawal(store, failing("refused", "WITHDRAWAL_REFUSED"), state.withdrawals[0]!)).toBe("failed");
    expect(state).toMatchObject({ balance: 3000, reserved: 0 });
  });
  it("resposta 201 com situação 'failed' também devolve o valor", async () => {
    const { store, state } = memory([], [row()]);
    state.reserved = 3000;
    const gw = gateway({ createWithdrawal: async (input) => ({ id: "NYX-SAQ-2", status: "failed", amount: input.amount, failureReason: "limite" }) });
    expect(await sendWithdrawal(store, gw, state.withdrawals[0]!)).toBe("failed");
    expect(state.balance).toBe(3000);
  });
  it("erro de configuração (IP não liberado) volta para a fila mantendo a reserva", async () => {
    const { store, state } = memory([], [row()]);
    state.reserved = 3000;
    expect(await sendWithdrawal(store, failing("config", "IP_NOT_ALLOWED"), state.withdrawals[0]!)).toBe("requeued");
    expect(state).toMatchObject({ balance: 0, reserved: 3000 });
    expect(state.withdrawals[0]!.status).toBe("requested");
  });
  it("resultado incerto mantém a reserva e não devolve nada", async () => {
    const { store, state } = memory([], [row()]);
    state.reserved = 3000;
    expect(await sendWithdrawal(store, failing("uncertain", "UNCONFIRMED"), state.withdrawals[0]!)).toBe("uncertain");
    expect(state).toMatchObject({ balance: 0, reserved: 3000 });
    expect(state.withdrawals[0]!.status).toBe("sending");
  });
  it("não envia saque que não foi aprovado", async () => {
    const { store } = memory();
    const gw = gateway();
    expect(await sendWithdrawal(store, gw, { ...row(), status: "requested" })).toBe("noop");
    expect(gw.calls).toEqual([]);
  });
});

describe("cobrança e conciliação", () => {
  const creating = (): DepositRow => ({ id: "d1", status: "creating", amount_cents: 5000, idempotency_key: "hexa-dep-d1", provider_id: null });

  it("cria a cobrança com a chave de idempotência do depósito e repete com a mesma chave", async () => {
    const { store, state } = memory([creating()]);
    let fail = true;
    const gw = gateway({
      createCharge: async (amount, key) => {
        gw.calls.push(`charge:${key}`);
        if (fail) throw new GatewayError("uncertain", "NETWORK", "x");
        return { id: "NYX-1", status: "pending", amount, copyPaste: "000201" };
      },
    });
    expect(await startCharge(store, gw, state.deposits[0]!)).toMatchObject({ ok: false, kind: "uncertain" });
    expect(state.deposits[0]!.status).toBe("creating");
    fail = false;
    expect(await startCharge(store, gw, state.deposits[0]!)).toEqual({ ok: true });
    expect(gw.calls).toEqual(["charge:hexa-dep-d1", "charge:hexa-dep-d1"]);
    expect(state.deposits[0]).toMatchObject({ status: "pending", provider_id: "NYX-1" });
  });
  it("recusa cobrança devolvida com valor diferente", async () => {
    const { store, state } = memory([creating()]);
    const gw = gateway({ createCharge: async () => ({ id: "NYX-1", status: "pending", amount: 1, copyPaste: "x" }) });
    expect(await startCharge(store, gw, state.deposits[0]!)).toMatchObject({ ok: false });
    expect(state.deposits[0]!.status).toBe("failed");
  });
  it("a conciliação credita depósito pago cujo webhook se perdeu, conclui saque e não duplica ao rodar de novo", async () => {
    const { store, state } = memory(
      [{ id: "d1", status: "pending", amount_cents: 5000, idempotency_key: "k", provider_id: "NYX-1" }],
      [{ id: "w1", status: "processing", amount_cents: 3000, key_type: "email", pix_key: "a@b.com", idempotency_key: "k2", provider_id: "NYX-SAQ-1" }],
    );
    state.reserved = 3000;
    const first = await reconcile(store, gateway());
    expect(first).toMatchObject({ deposits: 1, withdrawals: 1, fixed: 2, issues: [] });
    const second = await reconcile(store, gateway());
    expect(second).toMatchObject({ deposits: 0, withdrawals: 0, fixed: 0 });
    expect(state).toMatchObject({ balance: 5000, reserved: 0 });
  });
  it("a conciliação registra o problema e segue quando o provedor falha", async () => {
    const { store } = memory([{ id: "d1", status: "pending", amount_cents: 5000, idempotency_key: "k", provider_id: "NYX-1" }]);
    const gw = gateway({
      getPayment: async () => {
        throw new GatewayError("uncertain", "NETWORK", "x");
      },
    });
    expect((await reconcile(store, gw)).issues).toEqual(["Depósito d1: NETWORK"]);
  });
});

describe("valores e chaves Pix", () => {
  it("converte reais digitados em centavos e recusa texto inválido", () => {
    expect(parseBRL("25")).toBe(2500);
    expect(parseBRL("25,5")).toBe(2550);
    expect(parseBRL("1.250,00")).toBe(125000);
    expect(parseBRL("R$ 10,07")).toBe(1007);
    for (const bad of ["", "0", "-5", "10.5", "1,234", "abc", "1e3"]) expect(parseBRL(bad)).toBeNull();
    expect(formatBRL(125050).replace(/\s/g, " ")).toBe("R$ 1.250,50");
  });
  it("normaliza e valida chaves Pix", () => {
    expect(normalizePixKey("cpf", "529.982.247-25")).toBe("52998224725");
    expect(normalizePixKey("cpf", "123")).toBeNull();
    expect(normalizePixKey("phone", "(11) 98888-7777")).toBe("+5511988887777");
    expect(normalizePixKey("email", "Ana@Exemplo.com")).toBe("ana@exemplo.com");
    expect(normalizePixKey("email", "ana@")).toBeNull();
    expect(normalizePixKey("random", "123e4567-e89b-12d3-a456-426614174000")).toBe("123e4567-e89b-12d3-a456-426614174000");
    expect(normalizePixKey("random", "nada")).toBeNull();
  });
});
