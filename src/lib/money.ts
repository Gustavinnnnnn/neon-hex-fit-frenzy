// Dinheiro real sempre em centavos inteiros; texto só na borda da interface.
export const PIX_KEY_TYPES = ["cpf", "cnpj", "email", "phone", "random"] as const;
export type PixKeyType = (typeof PIX_KEY_TYPES)[number];
export const PIX_KEY_LABELS: Record<PixKeyType, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  phone: "Celular",
  random: "Aleatória",
};

export function formatBRL(cents: number | null | undefined): string {
  return (Number(cents ?? 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** "25", "25,5", "1.250,00" -> centavos. Devolve null quando o texto não é um valor válido. */
export function parseBRL(text: string): number | null {
  const clean = text.trim().replace(/^R\$\s*/, "");
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(clean)) return null;
  const [whole = "0", fraction = ""] = clean.replace(/\./g, "").split(",");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** Normaliza a chave Pix para o formato enviado ao provedor; null quando é inválida. */
export function normalizePixKey(type: PixKeyType, raw: string): string | null {
  const value = raw.trim();
  const digits = value.replace(/\D/g, "");
  if (type === "cpf") return digits.length === 11 ? digits : null;
  if (type === "cnpj") return digits.length === 14 ? digits : null;
  if (type === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.length <= 77 ? value.toLowerCase() : null;
  if (type === "phone") {
    const national = digits.length === 13 && digits.startsWith("55") ? digits.slice(2) : digits;
    return national.length === 11 || national.length === 10 ? `+55${national}` : null;
  }
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value.toLowerCase() : null;
}

export const DEPOSIT_STATUS_LABELS: Record<string, string> = {
  creating: "Gerando",
  pending: "Aguardando pagamento",
  paid: "Pago",
  expired: "Expirado",
  failed: "Não gerado",
  refunded: "Estornado",
};
export const WITHDRAWAL_STATUS_LABELS: Record<string, string> = {
  requested: "Em análise",
  sending: "Enviando",
  processing: "Processando",
  completed: "Concluído",
  failed: "Não realizado",
  rejected: "Recusado",
  cancelled: "Cancelado",
};
export const LEDGER_LABELS: Record<string, string> = {
  deposit_credit: "Depósito creditado",
  deposit_refund: "Estorno de depósito",
  withdrawal_reserve: "Reserva para saque",
  withdrawal_release: "Devolução de reserva",
  withdrawal_settle: "Saque concluído",
};
