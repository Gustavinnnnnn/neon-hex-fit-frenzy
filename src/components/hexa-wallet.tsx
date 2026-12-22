import { useEffect, useRef, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRight, CheckCircle2, Clock3, Copy, KeyRound, RefreshCw } from "lucide-react";
import { financeQuery } from "@/lib/finance.queries";
import { cancelWithdrawal, checkDeposit, createDeposit, requestWithdrawal } from "@/lib/finance.functions";
import { formatBRL, normalizePixKey, parseBRL, PIX_KEY_LABELS, PIX_KEY_TYPES, WITHDRAWAL_STATUS_LABELS, type PixKeyType } from "@/lib/money";

type Charge = { id: string; amount_cents: number; status: string; copy_paste: string | null; expires_at: string | null };
const KEY_HINTS: Record<PixKeyType, string> = { cpf: "000.000.000-00", cnpj: "00.000.000/0000-00", email: "voce@exemplo.com", phone: "(11) 90000-0000", random: "Chave aleatória" };

function useInvalidateWallet(userId: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["finance", userId] });
    void qc.invalidateQueries({ queryKey: ["platform", userId] });
  };
}

export function PixDeposit({ userId }: { userId: string }) {
  const { data } = useSuspenseQuery(financeQuery(userId));
  const refresh = useInvalidateWallet(userId);
  const [text, setText] = useState("20");
  const [charge, setCharge] = useState<Charge | null>(null);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const requestId = useRef<string | null>(null);
  const createFn = useServerFn(createDeposit);
  const checkFn = useServerFn(checkDeposit);
  const cents = parseBRL(text);
  const valid = cents !== null && cents >= data.limits.min_deposit_cents && cents <= data.limits.max_deposit_cents;
  const create = useMutation({
    mutationFn: createFn,
    onSuccess: (result) => {
      if (result.ok) {
        setCharge(result.deposit);
        setNote("");
      } else setNote(result.error);
    },
    onError: () => setNote("Não foi possível gerar o Pix. Tente novamente."),
  });
  const chargeId = charge?.id;
  const live = useQuery({
    queryKey: ["deposit", chargeId],
    queryFn: () => checkFn({ data: { id: chargeId! } }),
    enabled: Boolean(chargeId),
    refetchInterval: (query) => (query.state.data && query.state.data.status !== "pending" ? false : 5000),
  });
  const current = live.data ?? charge;
  const expiresAt = current?.expires_at ? new Date(current.expires_at).getTime() : null;
  const secondsLeft = expiresAt ? Math.max(0, Math.floor((expiresAt - now) / 1000)) : null;
  const status = current?.status === "pending" && secondsLeft === 0 ? "expired" : current?.status;
  useEffect(() => {
    if (status !== "pending") return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [status]);
  useEffect(() => {
    if (status === "paid") refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || cents === null) return;
    setNote("");
    requestId.current ??= crypto.randomUUID();
    create.mutate({ data: { amount_cents: cents, request_id: requestId.current } });
  }
  function restart() {
    requestId.current = null;
    setCharge(null);
    setCopied(false);
    setNote("");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(current?.copy_paste ?? "");
      setCopied(true);
    } catch {
      setNote("Selecione o código abaixo e copie manualmente.");
    }
  }

  if (current && status === "paid")
    return (
      <div className="pix-result" data-testid="pix-paid">
        <CheckCircle2 size={44} />
        <strong>{formatBRL(current.amount_cents)} na sua conta</strong>
        <span>Pagamento confirmado. Seu saldo já foi atualizado.</span>
        <button className="quiet-button" onClick={restart}>
          Fazer outro depósito
        </button>
      </div>
    );
  if (current && status === "pending" && current.copy_paste)
    return (
      <div className="pix-charge" data-testid="pix-charge">
        <div className="pix-charge-top">
          <div>
            <span>VALOR DO PIX</span>
            <strong>{formatBRL(current.amount_cents)}</strong>
          </div>
          <div className="pix-timer" aria-label="Tempo restante para pagar">
            <Clock3 size={15} />
            {secondsLeft === null ? "—" : `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`}
          </div>
        </div>
        <div className="pix-qr">
          <QRCodeSVG value={current.copy_paste} size={156} marginSize={2} title="QR Code do Pix" />
        </div>
        <input className="pix-code" aria-label="Código Pix copia e cola" readOnly value={current.copy_paste} onFocus={(e) => e.currentTarget.select()} />
        <button className="play-button" onClick={() => void copy()}>
          <Copy size={19} /> {copied ? "CÓDIGO COPIADO" : "COPIAR CÓDIGO PIX"}
        </button>
        <p className="pix-waiting" role="status">
          <RefreshCw size={14} className="pix-spin" /> Aguardando o pagamento. A confirmação é automática.
        </p>
        <small className="pix-id">Cobrança {current.id.slice(0, 8).toUpperCase()}</small>
        {note && <p className="platform-notice">{note}</p>}
      </div>
    );
  if (current && status && status !== "pending")
    return (
      <div className="pix-result muted" data-testid="pix-ended">
        <Clock3 size={40} />
        <strong>{status === "expired" ? "Este Pix expirou" : "Não foi possível concluir este Pix"}</strong>
        <span>Nenhum valor foi debitado. Gere um novo código para depositar.</span>
        <button className="play-button" onClick={restart}>
          GERAR NOVO PIX <ArrowRight size={18} />
        </button>
      </div>
    );
  return (
    <form onSubmit={submit} className="pix-form">
      <div className="panel-balance">
        <span>SALDO DISPONÍVEL</span>
        <strong data-testid="real-balance">{formatBRL(data.available_cents)}</strong>
      </div>
      <label className="platform-form-label">
        Quanto você quer depositar?
        <div className="platform-input money-input">
          <span>R$</span>
          <input
            inputMode="decimal"
            aria-label="Valor do depósito em reais"
            value={text}
            onChange={(e) => {
              requestId.current = null;
              setText(e.target.value);
            }}
          />
        </div>
      </label>
      <div className="panel-shortcuts">
        {[20, 50, 100].map((value) => (
          <button
            type="button"
            key={value}
            className={cents === value * 100 ? "active" : ""}
            onClick={() => {
              requestId.current = null;
              setText(String(value));
            }}
          >
            R$ {value}
          </button>
        ))}
      </div>
      <small>
        De {formatBRL(data.limits.min_deposit_cents)} a {formatBRL(data.limits.max_deposit_cents)} por depósito.
      </small>
      {!data.pix_active && <p className="platform-notice">Os depósitos por Pix ainda não foram ativados nesta plataforma.</p>}
      <button className="play-button" disabled={!valid || create.isPending || !data.pix_active}>
        {create.isPending ? "GERANDO PIX..." : "GERAR PIX"} <ArrowRight size={18} />
      </button>
      {note && (
        <p className="platform-notice" role="alert">
          {note}
        </p>
      )}
    </form>
  );
}

export function PixWithdraw({ userId }: { userId: string }) {
  const { data } = useSuspenseQuery(financeQuery(userId));
  const refresh = useInvalidateWallet(userId);
  const [text, setText] = useState("");
  const [keyType, setKeyType] = useState<PixKeyType>("cpf");
  const [key, setKey] = useState("");
  const [note, setNote] = useState("");
  const requestId = useRef<string | null>(null);
  const requestFn = useServerFn(requestWithdrawal);
  const cancelFn = useServerFn(cancelWithdrawal);
  const cents = parseBRL(text);
  const max = Math.min(data.limits.max_withdrawal_cents, data.available_cents);
  const amountValid = cents !== null && cents >= data.limits.min_withdrawal_cents && cents <= max;
  const keyValid = normalizePixKey(keyType, key) !== null;
  const open = data.withdrawals.find((w) => ["requested", "sending", "processing"].includes(w.status));
  const last = data.withdrawals.find((w) => !["requested", "sending", "processing"].includes(w.status));
  const request = useMutation({
    mutationFn: requestFn,
    onSuccess: (result) => {
      if (result.ok) {
        requestId.current = null;
        setText("");
        setNote("");
        refresh();
      } else setNote(result.error);
    },
    onError: () => setNote("Não foi possível solicitar o saque. Tente novamente."),
  });
  const cancel = useMutation({
    mutationFn: cancelFn,
    onSuccess: (result) => {
      setNote(result.ok ? "Saque cancelado. O valor voltou ao seu saldo." : result.error);
      refresh();
    },
    onError: () => setNote("Não foi possível cancelar. Tente novamente."),
  });
  const fresh = () => {
    requestId.current = null;
  };
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!amountValid || !keyValid || cents === null) return;
    setNote("");
    requestId.current ??= crypto.randomUUID();
    request.mutate({ data: { amount_cents: cents, key_type: keyType, pix_key: key, request_id: requestId.current } });
  }

  if (open)
    return (
      <div className="pix-result" data-testid="withdrawal-open">
        <Clock3 size={40} />
        <span className="pix-status-chip">{WITHDRAWAL_STATUS_LABELS[open.status]}</span>
        <strong>{formatBRL(open.amount_cents)}</strong>
        <span>
          {open.status === "requested" ? "Seu pedido está na fila de análise. O valor fica reservado até a conclusão." : "Seu Pix está sendo enviado. Avisaremos aqui quando concluir."}
        </span>
        <small className="pix-id">
          Chave {PIX_KEY_LABELS[open.key_type as PixKeyType] ?? ""}: {open.pix_key}
        </small>
        {open.status === "requested" && (
          <button className="quiet-button" disabled={cancel.isPending} onClick={() => cancel.mutate({ data: { id: open.id } })}>
            {cancel.isPending ? "Cancelando..." : "Cancelar saque"}
          </button>
        )}
        {note && (
          <p className="platform-notice" role="status">
            {note}
          </p>
        )}
      </div>
    );
  return (
    <form onSubmit={submit} className="pix-form">
      <div className="panel-balance">
        <span>DISPONÍVEL PARA SAQUE</span>
        <strong data-testid="real-balance">{formatBRL(data.available_cents)}</strong>
      </div>
      <label className="platform-form-label">
        Valor do saque
        <div className="platform-input money-input">
          <span>R$</span>
          <input
            inputMode="decimal"
            aria-label="Valor do saque em reais"
            placeholder="0,00"
            value={text}
            onChange={(e) => {
              fresh();
              setText(e.target.value);
            }}
          />
        </div>
      </label>
      <div className="pix-key-types" role="group" aria-label="Tipo de chave Pix">
        {PIX_KEY_TYPES.map((type) => (
          <button
            type="button"
            key={type}
            className={keyType === type ? "active" : ""}
            aria-pressed={keyType === type}
            onClick={() => {
              fresh();
              setKeyType(type);
            }}
          >
            {PIX_KEY_LABELS[type]}
          </button>
        ))}
      </div>
      <div className="platform-input pix-key-input">
        <KeyRound size={18} />
        <input
          aria-label="Chave Pix de destino"
          placeholder={KEY_HINTS[keyType]}
          value={key}
          maxLength={140}
          onChange={(e) => {
            fresh();
            setKey(e.target.value);
          }}
        />
      </div>
      <small>
        Mínimo de {formatBRL(data.limits.min_withdrawal_cents)}. Um saque por vez; o valor fica reservado até a conclusão.
        {last && ` Último: ${formatBRL(last.amount_cents)} · ${WITHDRAWAL_STATUS_LABELS[last.status] ?? ""}.`}
      </small>
      <button className="play-button" disabled={!amountValid || !keyValid || request.isPending}>
        {request.isPending ? "ENVIANDO..." : "SOLICITAR SAQUE"} <ArrowRight size={18} />
      </button>
      {note && (
        <p className="platform-notice" role="alert">
          {note}
        </p>
      )}
    </form>
  );
}
