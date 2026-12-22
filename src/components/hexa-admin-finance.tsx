import { useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Clock3,
  Copy,
  FileText,
  Globe,
  Landmark,
  Percent,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { financeReportQuery, gatewayStatusQuery, limitsQuery, type FinanceSection, type ReportFilters } from "@/lib/finance.queries";
import { reconcileNow, reviewWithdrawal, updateLimits, type FinanceRow, type PeriodTotals, type SeriesPoint } from "@/lib/finance.functions";
import { DEPOSIT_STATUS_LABELS, formatBRL, LEDGER_LABELS, parseBRL, PIX_KEY_LABELS, WITHDRAWAL_STATUS_LABELS, type PixKeyType } from "@/lib/money";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";

export type AdminSearchPatch = { days?: number; bucket?: string; status?: string; tab?: string; search?: string; page?: number };
type AreaProps = { userId: string; filters: ReportFilters; tab: string; onSearch: (patch: AdminSearchPatch) => void };
export const WEBHOOK_URL = "https://project--47fe86b0-0ca9-4f3f-a7f3-797e611a1a5a.lovable.app/api/public/nyxpag-webhook";
const PAGE = 25;
const count = (value: unknown) => Number(value ?? 0).toLocaleString("pt-BR");
const when = (value: unknown) => (value ? new Date(String(value)).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
const cell = (row: FinanceRow, key: string) => String(row[key] ?? "—");
const TONES: Record<string, string> = { paid: "lime", completed: "lime", processed: "lime", ok: "lime", pending: "cyan", requested: "cyan", processing: "cyan", sending: "cyan", received: "cyan", creating: "purple", ignored: "purple", unconfigured: "purple", cancelled: "purple" };
const tone = (status: unknown) => TONES[String(status)] ?? "pink";

function useReport(userId: string, section: FinanceSection, filters: ReportFilters) {
  return useQuery(financeReportQuery(userId, section, filters));
}
function Loading({ label = "Carregando dados..." }: { label?: string }) {
  return (
    <div className="admin-loading" role="status">
      <RefreshCw size={18} className="pix-spin" /> {label}
    </div>
  );
}
function Failed({ retry, message }: { retry: () => void; message?: string }) {
  return (
    <div className="admin-empty" role="alert">
      <AlertTriangle size={26} />
      <strong>{message ?? "Não foi possível carregar esta área"}</strong>
      <button className="admin-text-button" onClick={retry}>
        Tentar novamente
      </button>
    </div>
  );
}
export function Table({ columns, rows, render, empty }: { columns: string[]; rows: FinanceRow[]; render: (row: FinanceRow) => ReactNode; empty?: string }) {
  return (
    <div className="admin-table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={String(row["id"] ?? row["event_id"] ?? row["referred_id"] ?? index)}>{render(row)}</tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <div className="admin-empty">
          <FileText size={26} />
          <strong>{empty ?? "Nenhum registro encontrado"}</strong>
          <span>Ajuste os filtros ou aguarde novas movimentações.</span>
        </div>
      )}
    </div>
  );
}
export function Pager({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE));
  return (
    <div className="admin-pagination">
      <span>
        {count(total)} registros · página {page + 1} de {pages}
      </span>
      <div>
        <button disabled={page === 0} onClick={() => onChange(page - 1)}>
          Anterior
        </button>
        <button disabled={page + 1 >= pages} onClick={() => onChange(page + 1)}>
          Próxima
        </button>
      </div>
    </div>
  );
}
function Chips({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return (
    <div className="admin-chips" role="group" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} className={value === id ? "active" : ""} aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  );
}
function SearchBox({ value, placeholder, onSubmit }: { value: string; placeholder: string; onSubmit: (value: string) => void }) {
  return (
    <form
      className="admin-search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(String(new FormData(event.currentTarget).get("search") ?? "").trim());
      }}
    >
      <Search size={18} />
      <input name="search" aria-label={placeholder} placeholder={placeholder} defaultValue={value} maxLength={100} />
      <button>Buscar</button>
    </form>
  );
}

// ---------- Visão geral ----------
function delta(current: number, previous: number) {
  if (!previous) return current ? { text: "novo no período", up: true } : null;
  const change = ((current - previous) / previous) * 100;
  return { text: `${change >= 0 ? "+" : ""}${change.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% vs. período anterior`, up: change >= 0 };
}
function Kpi({ label, value, hint, icon: Icon, toneName, change }: { label: string; value: string; hint?: string; icon: typeof Users; toneName: string; change?: { text: string; up: boolean } | null }) {
  return (
    <section className={`admin-metric ${toneName}`}>
      <div>
        <span>{label}</span>
        <Icon size={20} />
      </div>
      <strong>{value}</strong>
      {change ? (
        <small className={`kpi-delta ${change.up ? "up" : "down"}`}>
          {change.up ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {change.text}
        </small>
      ) : (
        <small>{hint ?? "Sem base de comparação"}</small>
      )}
    </section>
  );
}
const percent = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—");

export function RealDashboard({ userId, filters, onSearch }: AreaProps) {
  const report = useReport(userId, "dashboard", { ...filters, status: "", search: "", page: 0 });
  const period = (
    <div className="admin-filter-row">
      <Chips label="Período" value={String(filters.days)} options={[["7", "7 dias"], ["30", "30 dias"], ["90", "90 dias"], ["365", "12 meses"]]} onChange={(value) => onSearch({ days: Number(value) })} />
      <Chips label="Agrupamento do gráfico" value={filters.bucket} options={[["day", "Diário"], ["week", "Semanal"], ["month", "Mensal"]]} onChange={(value) => onSearch({ bucket: value })} />
    </div>
  );
  if (report.isPending)
    return (
      <>
        {period}
        <Loading />
      </>
    );
  if (report.isError || !report.data.current || !report.data.previous)
    return (
      <>
        {period}
        <Failed retry={() => void report.refetch()} />
      </>
    );
  const data = report.data;
  const now = data.current as PeriodTotals;
  const before = data.previous as PeriodTotals;
  const custody = Number(data.custody_available ?? 0) + Number(data.custody_reserved ?? 0);
  const approved = now.deposits_count + now.withdrawals_count;
  const declined = now.declined_deposits + now.declined_withdrawals;
  return (
    <div className={`admin-real ${report.isFetching ? "refreshing" : ""}`} data-testid="real-dashboard">
      {period}
      <div className="admin-metrics">
        <Kpi label="Depósitos confirmados" value={formatBRL(now.deposits_cents)} icon={ArrowDownToLine} toneName="cyan" change={delta(now.deposits_cents, before.deposits_cents)} hint={`${count(now.deposits_count)} Pix pagos`} />
        <Kpi label="Saques concluídos" value={formatBRL(now.withdrawals_cents)} icon={ArrowUpFromLine} toneName="pink" change={delta(now.withdrawals_cents, before.withdrawals_cents)} hint={`${count(now.withdrawals_count)} Pix enviados`} />
        <Kpi label="Volume movimentado" value={formatBRL(now.deposits_cents + now.withdrawals_cents)} icon={Zap} toneName="purple" change={delta(now.deposits_cents + now.withdrawals_cents, before.deposits_cents + before.withdrawals_cents)} hint="Depósitos + saques" />
        <Kpi label="Tarifas da NyxPag" value={formatBRL(now.fees_cents)} icon={Receipt} toneName="lime" change={delta(now.fees_cents, before.fees_cents)} hint="Custo registrado nas operações" />
      </div>
      <div className="admin-metrics">
        <Kpi label="Saldo dos jogadores" value={formatBRL(custody)} icon={Landmark} toneName="cyan" hint={`${formatBRL(data.custody_reserved)} reservados em saques`} />
        <Kpi label="Saques pendentes" value={count(data.pending_withdrawals)} icon={Clock3} toneName="pink" hint={`${formatBRL(data.pending_withdrawals_cents)} aguardando`} />
        <Kpi label="Usuários cadastrados" value={count(data.users)} icon={Users} toneName="purple" change={delta(now.new_users, before.new_users)} hint={`${count(now.new_users)} novos no período`} />
        <Kpi label="Usuários ativos" value={count(now.active_users)} icon={Zap} toneName="lime" change={delta(now.active_users, before.active_users)} hint="Jogaram ou movimentaram" />
      </div>
      <div className="admin-metrics">
        <Kpi label="Novos usuários" value={count(now.new_users)} icon={UserPlus} toneName="purple" change={delta(now.new_users, before.new_users)} />
        <Kpi label="Usuários depositantes" value={count(now.depositors)} icon={Wallet} toneName="cyan" change={delta(now.depositors, before.depositors)} hint="Com Pix pago no período" />
        <Kpi label="Aprovadas / recusadas" value={`${count(approved)} / ${count(declined)}`} icon={CheckCircle2} toneName="lime" hint="Pix pagos e saques concluídos / vencidos, falhos e recusados" />
        <Kpi label="Conversão em depósito" value={percent(now.new_depositors, now.new_users)} icon={Percent} toneName="pink" hint={`Pix gerado → pago: ${percent(now.deposits_count, now.charges_created)}`} />
      </div>
      <div className="admin-chart-grid">
        <section className="admin-card">
          <Heading title="Fluxo financeiro" subtitle="Depósitos confirmados e saques concluídos, em reais" />
          <SeriesChart rows={data.series ?? []} bucket={filters.bucket} money lines={[{ key: "deposits", label: "Depósitos", tone: "cyan" }, { key: "withdrawals", label: "Saques", tone: "pink" }]} />
        </section>
        <section className="admin-card">
          <Heading title="Base e atividade" subtitle="Novos cadastros e partidas iniciadas" />
          <SeriesChart rows={data.series ?? []} bucket={filters.bucket} lines={[{ key: "new_users", label: "Novos usuários", tone: "purple" }, { key: "sessions", label: "Partidas", tone: "lime" }]} />
        </section>
      </div>
      <p className="admin-data-note">
        Todos os valores acima vêm de Pix confirmados pela NyxPag e do livro-razão. Receita própria da plataforma ainda não tem fonte de dados: não há regra de aposta nem taxa própria registrada, então ela não é exibida. As tarifas mostradas são o custo cobrado pela NyxPag. Conversão em depósito = novos usuários do período que já pagaram um Pix ÷ novos usuários.
      </p>
    </div>
  );
}
export function Heading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="admin-card-heading">
      <h2>{title}</h2>
      <p>{subtitle}</p>
    </div>
  );
}

type Line = { key: keyof Omit<SeriesPoint, "date">; label: string; tone: string };
function bucketLabel(date: string, bucket: string) {
  const [year = "", month = "", day = ""] = date.split("-");
  return bucket === "month" ? `${month}/${year}` : bucket === "week" ? `sem. ${day}/${month}` : `${day}/${month}`;
}
export function SeriesChart({ rows, lines, bucket, money = false }: { rows: SeriesPoint[]; lines: Line[]; bucket: string; money?: boolean }) {
  const [focus, setFocus] = useState<number | null>(null);
  const format = (value: number) => (money ? formatBRL(value) : count(value));
  const max = Math.max(1, ...rows.flatMap((row) => lines.map((line) => Number(row[line.key]))));
  const step = 552 / Math.max(1, rows.length - 1);
  const x = (index: number) => (rows.length === 1 ? 324 : 48 + index * step);
  const y = (value: number) => 212 - (value / max) * 172;
  const path = (key: Line["key"]) => rows.map((row, index) => `${index ? "L" : "M"}${x(index)},${y(Number(row[key]))}`).join(" ");
  const total = rows.reduce((sum, row) => sum + lines.reduce((inner, line) => inner + Number(row[line.key]), 0), 0);
  const axis = (value: number) => (money ? (value / 100).toLocaleString("pt-BR", { notation: "compact", maximumFractionDigits: 1 }) : count(Math.round(value)));
  const ticks = [0, Math.floor((rows.length - 1) / 2), rows.length - 1].filter((value, index, all) => value >= 0 && all.indexOf(value) === index);
  const focused = focus === null ? undefined : rows[focus];
  return (
    <div className="admin-chart">
      <svg viewBox="0 0 640 260" role="img" aria-label={`Gráfico de ${lines.map((line) => line.label.toLowerCase()).join(" e ")}`}>
        {[0, 1, 2, 3, 4].map((index) => (
          <g key={index}>
            <line x1="48" y1={40 + index * 43} x2="600" y2={40 + index * 43} className="chart-grid" />
            <text x="40" y={44 + index * 43} textAnchor="end">
              {axis((max * (4 - index)) / 4)}
            </text>
          </g>
        ))}
        {rows.length > 0 && (
          <>
            <path d={`${path(lines[0]!.key)} L${x(rows.length - 1)},212 L${x(0)},212 Z`} className={`chart-fill ${lines[0]!.tone}`} />
            {lines.map((line) => (
              <path key={line.key} d={path(line.key)} className={`chart-line ${line.tone}`} />
            ))}
            {ticks.map((index) => (
              <text key={index} x={x(index)} y="244" textAnchor="middle">
                {bucketLabel(rows[index]!.date, bucket)}
              </text>
            ))}
            {focused &&
              focus !== null && (
                <g>
                  <line x1={x(focus)} y1="36" x2={x(focus)} y2="212" className="chart-cursor" />
                  {lines.map((line) => (
                    <circle key={line.key} cx={x(focus)} cy={y(Number(focused[line.key]))} r="5" className={`chart-dot ${line.tone}`} />
                  ))}
                </g>
              )}
            {rows.map((row, index) => (
              <rect
                key={row.date}
                x={x(index) - Math.max(step, 24) / 2}
                y="30"
                width={Math.max(step, 24)}
                height="190"
                fill="transparent"
                tabIndex={0}
                aria-label={`${bucketLabel(row.date, bucket)}: ${lines.map((line) => `${line.label} ${format(Number(row[line.key]))}`).join(", ")}`}
                onPointerEnter={() => setFocus(index)}
                onPointerDown={() => setFocus(index)}
                onFocus={() => setFocus(index)}
                onBlur={() => setFocus(null)}
                onPointerLeave={(event) => {
                  if (event.pointerType === "mouse") setFocus(null);
                }}
              />
            ))}
          </>
        )}
      </svg>
      {focused && (
        <div className="chart-tooltip" data-testid="chart-tooltip">
          <b>{bucketLabel(focused.date, bucket)}</b>
          {lines.map((line) => (
            <span key={line.key}>
              <i className={line.tone} /> {line.label}: {format(Number(focused[line.key]))}
            </span>
          ))}
        </div>
      )}
      <div className="chart-legend">
        {lines.map((line) => (
          <span key={line.key}>
            <i className={line.tone} />
            {line.label}
          </span>
        ))}
      </div>
      {!total && <p className="chart-zero">Sem movimentação registrada neste período</p>}
    </div>
  );
}

// ---------- Financeiro ----------
const WITHDRAWAL_FILTERS: [string, string][] = [["", "Todos"], ["requested", "Em análise"], ["processing", "Processando"], ["completed", "Concluídos"], ["failed", "Não realizados"], ["rejected", "Recusados"]];
const DEPOSIT_FILTERS: [string, string][] = [["", "Todos"], ["pending", "Aguardando"], ["paid", "Pagos"], ["expired", "Expirados"], ["failed", "Não gerados"], ["refunded", "Estornados"]];
const LEDGER_FILTERS: [string, string][] = [["", "Todos"], ...Object.entries(LEDGER_LABELS)];

export function FinanceArea({ userId, filters, tab, onSearch }: AreaProps) {
  const current = ["withdrawals", "deposits", "ledger"].includes(tab) ? tab : "withdrawals";
  const report = useReport(userId, "finance", filters);
  const qc = useQueryClient();
  const reviewFn = useServerFn(reviewWithdrawal);
  const [selected, setSelected] = useState<FinanceRow | null>(null);
  const [notice, setNotice] = useState("");
  const review = useMutation({
    mutationFn: reviewFn,
    onSuccess: (result) => {
      setNotice(result.message);
      setSelected(null);
      void qc.invalidateQueries({ queryKey: ["admin-report", userId] });
    },
  });
  const data = report.data;
  return (
    <>
      <div className="admin-metrics">
        <Kpi label="Fila de análise" value={count(data?.queue)} icon={Clock3} toneName="pink" hint={`${formatBRL(data?.queue_cents)} aguardando aprovação`} />
        <Kpi label="Em envio pela NyxPag" value={count(data?.in_flight)} icon={Zap} toneName="purple" hint="Aprovados, aguardando o Pix" />
        <Kpi label="Saldo disponível dos jogadores" value={formatBRL(data?.custody_available)} icon={Wallet} toneName="cyan" hint="Pode ser sacado" />
        <Kpi label="Reservado em saques" value={formatBRL(data?.custody_reserved)} icon={Landmark} toneName="lime" hint="Bloqueado até concluir ou falhar" />
      </div>
      {notice && (
        <p className="admin-notice" role="status">
          {notice}
        </p>
      )}
      <section className="admin-card">
        <div className="admin-tabs" role="tablist" aria-label="Registros financeiros">
          {(
            [
              ["withdrawals", "Saques"],
              ["deposits", "Depósitos Pix"],
              ["ledger", "Livro-razão"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={current === id} className={current === id ? "active" : ""} onClick={() => onSearch({ tab: id, status: "", page: 0 })}>
              {label}
            </button>
          ))}
        </div>
        <div className="admin-filter-row">
          <Chips label="Situação" value={filters.status} options={current === "withdrawals" ? WITHDRAWAL_FILTERS : current === "deposits" ? DEPOSIT_FILTERS : LEDGER_FILTERS} onChange={(value) => onSearch({ status: value, page: 0 })} />
          <SearchBox key={filters.search} value={filters.search} placeholder="Buscar pelo nome do jogador..." onSubmit={(value) => onSearch({ search: value, page: 0 })} />
        </div>
        {report.isPending ? (
          <Loading />
        ) : report.isError || !data ? (
          <Failed retry={() => void report.refetch()} />
        ) : current === "withdrawals" ? (
          <>
            <Table
              columns={["Jogador", "Valor", "Chave Pix", "Situação", "Pedido", "Ação"]}
              rows={data.withdrawals ?? []}
              empty="Nenhum saque nesta visão"
              render={(row) => (
                <>
                  <td>{cell(row, "display_name")}</td>
                  <td>{formatBRL(Number(row["amount_cents"]))}</td>
                  <td>
                    {PIX_KEY_LABELS[cell(row, "key_type") as PixKeyType] ?? ""} · {cell(row, "pix_key")}
                  </td>
                  <td>
                    <span className={`admin-badge ${tone(row["status"])}`}>{WITHDRAWAL_STATUS_LABELS[cell(row, "status")] ?? cell(row, "status")}</span>
                    {(row["failure_reason"] || row["last_error"]) && <small className="admin-row-note">{String(row["failure_reason"] ?? row["last_error"])}</small>}
                  </td>
                  <td>{when(row["created_at"])}</td>
                  <td>
                    {row["status"] === "requested" ? (
                      <button className="admin-text-button" onClick={() => { review.reset(); setSelected(row); }}>
                        Analisar
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                </>
              )}
            />
            <Pager page={filters.page} total={data.withdrawals_total ?? 0} onChange={(page) => onSearch({ page })} />
          </>
        ) : current === "deposits" ? (
          <>
            <Table
              columns={["Jogador", "Valor", "Situação", "Tarifa", "Cobrança", "Criado", "Pago"]}
              rows={data.deposits ?? []}
              empty="Nenhum depósito nesta visão"
              render={(row) => (
                <>
                  <td>{cell(row, "display_name")}</td>
                  <td>{formatBRL(Number(row["amount_cents"]))}</td>
                  <td>
                    <span className={`admin-badge ${tone(row["status"])}`}>{DEPOSIT_STATUS_LABELS[cell(row, "status")] ?? cell(row, "status")}</span>
                    {row["last_error"] && <small className="admin-row-note">{String(row["last_error"])}</small>}
                  </td>
                  <td>{row["fee_cents"] === null ? "—" : formatBRL(Number(row["fee_cents"]))}</td>
                  <td>{cell(row, "provider_id")}</td>
                  <td>{when(row["created_at"])}</td>
                  <td>{when(row["paid_at"])}</td>
                </>
              )}
            />
            <Pager page={filters.page} total={data.deposits_total ?? 0} onChange={(page) => onSearch({ page })} />
          </>
        ) : (
          <>
            <Table
              columns={["#", "Jogador", "Lançamento", "Disponível", "Reservado", "Saldo após", "Data"]}
              rows={data.ledger ?? []}
              empty="Nenhum lançamento nesta visão"
              render={(row) => (
                <>
                  <td>{cell(row, "id")}</td>
                  <td>{cell(row, "display_name")}</td>
                  <td>{LEDGER_LABELS[cell(row, "entry_type")] ?? cell(row, "entry_type")}</td>
                  <td className={Number(row["available_delta"]) < 0 ? "neg" : "pos"}>{formatBRL(Number(row["available_delta"]))}</td>
                  <td>{formatBRL(Number(row["reserved_delta"]))}</td>
                  <td>{formatBRL(Number(row["available_after"]))}</td>
                  <td>{when(row["created_at"])}</td>
                </>
              )}
            />
            <Pager page={filters.page} total={data.ledger_total ?? 0} onChange={(page) => onSearch({ page })} />
            <p className="admin-data-note">O livro-razão é permanente: lançamentos não podem ser editados nem apagados, nem pela equipe.</p>
          </>
        )}
      </section>
      <Dialog open={selected !== null} onOpenChange={(value) => !value && setSelected(null)}>
        <DialogContent className="admin-dialog">
          <DialogTitle>Analisar saque</DialogTitle>
          <DialogDescription>Aprovar envia o Pix pela NyxPag e não pode ser desfeito. Recusar devolve o valor ao jogador.</DialogDescription>
          {selected && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
                review.mutate({ data: { id: cell(selected, "id"), approve: false, reason } });
              }}
            >
              <div className="admin-profile-stats">
                <div>
                  <span>Jogador</span>
                  <strong>{cell(selected, "display_name")}</strong>
                </div>
                <div>
                  <span>Valor</span>
                  <strong>{formatBRL(Number(selected["amount_cents"]))}</strong>
                </div>
                <div>
                  <span>Chave {PIX_KEY_LABELS[cell(selected, "key_type") as PixKeyType] ?? ""}</span>
                  <strong className="break">{cell(selected, "pix_key")}</strong>
                </div>
                <div>
                  <span>Pedido em</span>
                  <strong>{when(selected["created_at"])}</strong>
                </div>
              </div>
              {selected["last_error"] && <p className="admin-row-note">Última tentativa: {String(selected["last_error"])}</p>}
              <button type="button" className="admin-primary" disabled={review.isPending} onClick={() => review.mutate({ data: { id: cell(selected, "id"), approve: true, reason: "" } })}>
                {review.isPending ? "Processando..." : "Autorizar saque e enviar Pix"}
              </button>
              <label>
                Motivo da recusa
                <input name="reason" minLength={5} maxLength={300} required placeholder="Ex.: chave Pix de outro titular" />
              </label>
              <button className="admin-danger" disabled={review.isPending}>
                Recusar e devolver o valor
              </button>
              {review.isError && <p role="alert">{review.error.message}</p>}
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------- Adquirentes e webhooks ----------
const EVENT_FILTERS: [string, string][] = [["", "Todos"], ["processed", "Processados"], ["failed", "Com falha"], ["ignored", "Ignorados"], ["received", "Recebidos"]];
const EVENT_STATUS: Record<string, string> = { processed: "Processado", failed: "Falhou", ignored: "Ignorado", received: "Recebido" };
const RECON_STATUS: Record<string, string> = { ok: "Sem pendências", issues: "Com pendências", failed: "Falhou", unconfigured: "Não configurado" };

export function PaymentsArea({ userId, filters, onSearch }: AreaProps) {
  const report = useReport(userId, "payments", filters);
  const gateway = useQuery(gatewayStatusQuery(userId));
  const qc = useQueryClient();
  const reconcileFn = useServerFn(reconcileNow);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const run = useMutation({
    mutationFn: reconcileFn,
    onSuccess: (result) => {
      setNotice(
        result.status === "unconfigured"
          ? "A chave da NyxPag ainda não foi configurada; nada foi conferido."
          : `Conciliação concluída: ${count(result.deposits)} depósitos e ${count(result.withdrawals)} saques conferidos, ${count(result.fixed)} atualizados, ${count(result.issues)} pendências.`,
      );
      void qc.invalidateQueries({ queryKey: ["admin-report", userId] });
    },
    onError: (error) => setNotice(error.message),
  });
  const status = gateway.data;
  const data = report.data;
  return (
    <>
      <div className="admin-payment-grid">
        <section className="admin-card">
          <div className="integration-icon">
            <Wallet size={30} />
          </div>
          {gateway.isPending ? (
            <span className="admin-badge purple">Verificando...</span>
          ) : gateway.isError ? (
            <span className="admin-badge pink">Não foi possível verificar</span>
          ) : (
            <span className={`admin-badge ${!status?.apiKey ? "purple" : status.reachable && !status.error ? "lime" : "pink"}`} data-testid="gateway-status">
              {!status?.apiKey ? "Chave não configurada" : status.reachable && !status.error ? "Conectado" : `Erro: ${status.error}`}
            </span>
          )}
          <h2>NyxPag · Pix</h2>
          <p>Cobranças e saques usam a API oficial da NyxPag. A chave fica guardada nos Secrets e nunca chega ao navegador. A NyxPag não tem ambiente de testes: toda operação é real.</p>
          {status?.balance && (
            <div className="admin-profile-stats">
              <div>
                <span>Disponível na NyxPag</span>
                <strong>{formatBRL(status.balance.available)}</strong>
              </div>
              <div>
                <span>A liberar</span>
                <strong>{formatBRL(status.balance.pending)}</strong>
              </div>
              <div>
                <span>Retido em disputa</span>
                <strong>{formatBRL(status.balance.blocked)}</strong>
              </div>
              <div>
                <span>Total</span>
                <strong>{formatBRL(status.balance.total)}</strong>
              </div>
            </div>
          )}
          <div className="integration-step">
            {status?.apiKey ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
            NYXPAG_API_KEY {status?.apiKey ? "configurada" : "pendente"}
          </div>
          <div className="integration-step">
            <ShieldCheck size={18} />
            Saques exigem chave com permissão de saque e IPs liberados na NyxPag
          </div>
          <button className="admin-text-button" onClick={() => void gateway.refetch()} disabled={gateway.isFetching}>
            {gateway.isFetching ? "Verificando..." : "Verificar conexão agora"}
          </button>
        </section>
        <section className="admin-card">
          <div className="integration-icon">
            <Globe size={30} />
          </div>
          <span className={`admin-badge ${status?.webhookSecret ? "lime" : "purple"}`}>{status?.webhookSecret ? "Assinatura configurada" : "Segredo não configurado"}</span>
          <h2>Webhook</h2>
          <p>Cadastre este endereço no painel da NyxPag, em Webhooks, com os eventos de cobrança e de saque. Cada aviso tem a assinatura HMAC-SHA256 e o horário conferidos antes de qualquer crédito.</p>
          <div className="admin-copy-field">
            <input readOnly aria-label="Endereço do webhook" value={WEBHOOK_URL} onFocus={(event) => event.currentTarget.select()} />
            <button
              aria-label="Copiar endereço do webhook"
              onClick={() => {
                void navigator.clipboard.writeText(WEBHOOK_URL).then(() => setCopied(true));
              }}
            >
              <Copy size={16} /> {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
          <div className="admin-profile-stats">
            <div>
              <span>Eventos em 24 h</span>
              <strong>{count(data?.events_24h)}</strong>
            </div>
            <div>
              <span>Falhas em 24 h</span>
              <strong>{count(data?.failed_24h)}</strong>
            </div>
            <div>
              <span>Último evento</span>
              <strong>{when(data?.last_event_at)}</strong>
            </div>
            <div>
              <span>Em aberto</span>
              <strong>
                {count(data?.open_deposits)} Pix · {count(data?.open_withdrawals)} saques
              </strong>
            </div>
          </div>
        </section>
      </div>
      <div className="admin-system-banner">
        <RefreshCw size={28} />
        <div>
          <strong>Conciliação com a NyxPag</strong>
          <p>Confere depósitos e saques em aberto direto no provedor: credita Pix pago cujo aviso se perdeu, conclui saques e devolve reservas de saques que falharam. Roda sozinha de hora em hora depois da publicação.</p>
        </div>
        <button className="admin-primary" disabled={run.isPending} onClick={() => run.mutate({})}>
          <RefreshCw size={18} />
          {run.isPending ? "Conciliando..." : "Conciliar agora"}
        </button>
      </div>
      {notice && (
        <p className="admin-notice" role="status">
          {notice}
        </p>
      )}
      {report.isPending ? (
        <Loading />
      ) : report.isError || !data ? (
        <Failed retry={() => void report.refetch()} />
      ) : (
        <>
          <section className="admin-card">
            <Heading title="Conciliações" subtitle="Últimas 15 conferências, automáticas e manuais" />
            <Table
              columns={["Quando", "Origem", "Resultado", "Depósitos", "Saques", "Atualizados", "Detalhe"]}
              rows={data.reconciliations ?? []}
              empty="Nenhuma conciliação executada ainda"
              render={(row) => (
                <>
                  <td>{when(row["created_at"])}</td>
                  <td>{row["origin"] === "manual" ? "Manual" : "Automática"}</td>
                  <td>
                    <span className={`admin-badge ${tone(row["status"])}`}>{RECON_STATUS[cell(row, "status")] ?? cell(row, "status")}</span>
                  </td>
                  <td>{count(row["deposits_checked"])}</td>
                  <td>{count(row["withdrawals_checked"])}</td>
                  <td>{count(row["fixed"])}</td>
                  <td>{cell(row, "detail") || "—"}</td>
                </>
              )}
            />
          </section>
          <section className="admin-card">
            <Heading title="Eventos de webhook" subtitle="Cada evento é registrado uma única vez; reenvios não movimentam saldo de novo" />
            <div className="admin-filter-row">
              <Chips label="Situação do evento" value={filters.status} options={EVENT_FILTERS} onChange={(value) => onSearch({ status: value, page: 0 })} />
            </div>
            <Table
              columns={["Recebido", "Evento", "Referência", "Situação", "Resultado"]}
              rows={data.events ?? []}
              empty="Nenhum evento recebido ainda"
              render={(row) => (
                <>
                  <td>{when(row["received_at"])}</td>
                  <td>{cell(row, "event_type")}</td>
                  <td>{cell(row, "provider_ref")}</td>
                  <td>
                    <span className={`admin-badge ${tone(row["status"])}`}>{EVENT_STATUS[cell(row, "status")] ?? cell(row, "status")}</span>
                  </td>
                  <td>{cell(row, "detail") || "—"}</td>
                </>
              )}
            />
            <Pager page={filters.page} total={data.events_total ?? 0} onChange={(page) => onSearch({ page })} />
          </section>
        </>
      )}
    </>
  );
}

// ---------- Usuários ----------
export function UsersArea({ userId, filters, onSearch, onSelect }: AreaProps & { onSelect: (row: FinanceRow) => void }) {
  const report = useReport(userId, "users", filters);
  return (
    <section className="admin-card">
      <Heading title="Base de usuários" subtitle="Saldo em reais, Pix pagos, saques e atividade no jogo" />
      <div className="admin-filter-row">
        <Chips label="Tipo de usuário" value={filters.status} options={[["", "Todos"], ["depositors", "Depositantes"], ["blocked", "Bloqueados"]]} onChange={(value) => onSearch({ status: value, page: 0 })} />
        <SearchBox key={filters.search} value={filters.search} placeholder="Buscar pelo nome..." onSubmit={(value) => onSearch({ search: value, page: 0 })} />
      </div>
      {report.isPending ? (
        <Loading />
      ) : report.isError ? (
        <Failed retry={() => void report.refetch()} />
      ) : (
        <>
          <Table
            columns={["Usuário", "Saldo", "Depositado", "Sacado", "Partidas", "Status", "Perfil"]}
            rows={report.data.rows ?? []}
            empty="Nenhum usuário nesta visão"
            render={(row) => (
              <>
                <td>
                  <div className="admin-user">
                    <span>{cell(row, "display_name").slice(0, 1)}</span>
                    <strong>{cell(row, "display_name")}</strong>
                  </div>
                </td>
                <td>{formatBRL(Number(row["available_cents"]))}</td>
                <td>{formatBRL(Number(row["paid_deposits_cents"]))}</td>
                <td>{formatBRL(Number(row["completed_withdrawals_cents"]))}</td>
                <td>{count(row["sessions"])}</td>
                <td>
                  <span className={`admin-badge ${row["blocked"] ? "pink" : "lime"}`}>{row["blocked"] ? "Bloqueado" : "Ativo"}</span>
                </td>
                <td>
                  <button className="admin-text-button" onClick={() => onSelect(row)}>
                    Ver perfil
                  </button>
                </td>
              </>
            )}
          />
          <Pager page={filters.page} total={report.data.total ?? 0} onChange={(page) => onSearch({ page })} />
        </>
      )}
    </section>
  );
}

// ---------- Indicações ----------
export function ReferralsArea({ userId, filters, onSearch }: AreaProps) {
  const report = useReport(userId, "referrals", { ...filters, status: "" });
  const data = report.data;
  return (
    <>
      <div className="admin-metrics compact two">
        <Kpi label="Indicações registradas" value={count(data?.total)} icon={Users} toneName="purple" hint="Vínculo único por conta" />
        <Kpi label="Indicados que depositaram" value={count(data?.with_deposit)} icon={Wallet} toneName="cyan" hint="Com ao menos um Pix pago" />
      </div>
      <section className="admin-card">
        <Heading title="Quem indicou quem" subtitle="Vínculo registrado na criação da conta. Não há bônus financeiro por indicação." />
        <div className="admin-filter-row">
          <SearchBox key={filters.search} value={filters.search} placeholder="Buscar indicador ou indicado..." onSubmit={(value) => onSearch({ search: value, page: 0 })} />
        </div>
        {report.isPending ? (
          <Loading />
        ) : report.isError || !data ? (
          <Failed retry={() => void report.refetch()} />
        ) : (
          <>
            <Table
              columns={["Indicador", "Indicado", "Depositado pelo indicado", "Partidas", "Data"]}
              rows={data.rows ?? []}
              empty="Nenhuma indicação registrada"
              render={(row) => (
                <>
                  <td>{cell(row, "referrer_name")}</td>
                  <td>{cell(row, "referred_name")}</td>
                  <td>{formatBRL(Number(row["paid_deposits_cents"]))}</td>
                  <td>{count(row["sessions"])}</td>
                  <td>{when(row["created_at"])}</td>
                </>
              )}
            />
            <Pager page={filters.page} total={data.total ?? 0} onChange={(page) => onSearch({ page })} />
          </>
        )}
      </section>
    </>
  );
}

// ---------- Segurança: auditoria financeira ----------
const AUDIT_LABELS: Record<string, string> = {
  deposit_intent: "Depósito solicitado",
  deposit_credited: "Depósito creditado",
  deposit_mismatch: "Valor divergente retido",
  deposit_refunded: "Depósito estornado",
  refund_review: "Estorno exige análise",
  withdrawal_requested: "Saque solicitado",
  withdrawal_cancelled: "Saque cancelado",
  withdrawal_approved: "Saque aprovado",
  withdrawal_rejected: "Saque recusado",
  withdrawal_completed: "Saque concluído",
  withdrawal_failed: "Saque não realizado",
  limits_changed: "Limites alterados",
};
export function FinanceAudit({ userId, filters, onSearch }: AreaProps) {
  const report = useReport(userId, "security", { ...filters, search: "" });
  const data = report.data;
  return (
    <section className="admin-card">
      <Heading title="Auditoria financeira" subtitle={`Toda operação com dinheiro fica registrada. Alertas nos últimos 30 dias: ${count(data?.alerts)}`} />
      <div className="admin-filter-row">
        <Chips
          label="Tipo de registro"
          value={filters.status}
          options={[["", "Todos"], ["deposit_credited", "Créditos"], ["withdrawal_approved", "Aprovações"], ["withdrawal_rejected", "Recusas"], ["withdrawal_failed", "Falhas"], ["deposit_mismatch", "Divergências"], ["refund_review", "Estornos em análise"]]}
          onChange={(value) => onSearch({ status: value, page: 0 })}
        />
      </div>
      {report.isPending ? (
        <Loading />
      ) : report.isError || !data ? (
        <Failed retry={() => void report.refetch()} />
      ) : (
        <>
          <Table
            columns={["Quando", "Operação", "Jogador", "Responsável", "Valor"]}
            rows={data.audit ?? []}
            empty="Nenhum registro financeiro ainda"
            render={(row) => {
              const detail = (row["detail"] ?? {}) as unknown as Record<string, unknown>;
              const amount = detail["amount_cents"] ?? detail["refund_cents"] ?? detail["received"];
              return (
                <>
                  <td>{when(row["created_at"])}</td>
                  <td>{AUDIT_LABELS[cell(row, "action")] ?? cell(row, "action")}</td>
                  <td>{cell(row, "user_name")}</td>
                  <td>{row["actor_name"] ? cell(row, "actor_name") : "Sistema"}</td>
                  <td>{typeof amount === "number" ? formatBRL(amount) : "—"}</td>
                </>
              );
            }}
          />
          <Pager page={filters.page} total={data.audit_total ?? 0} onChange={(page) => onSearch({ page })} />
        </>
      )}
    </section>
  );
}

// ---------- Configurações: limites ----------
export function LimitsCard({ userId }: { userId: string }) {
  const limits = useQuery(limitsQuery(userId));
  const qc = useQueryClient();
  const saveFn = useServerFn(updateLimits);
  const [notice, setNotice] = useState("");
  const save = useMutation({
    mutationFn: saveFn,
    onSuccess: () => {
      setNotice("Limites salvos.");
      void qc.invalidateQueries({ queryKey: ["admin-report", userId] });
      void qc.invalidateQueries({ queryKey: ["finance"] });
    },
    onError: (error) => setNotice(error.message),
  });
  if (limits.isPending) return <Loading label="Carregando limites..." />;
  if (limits.isError) return <Failed retry={() => void limits.refetch()} />;
  const fields = [
    ["min_deposit_cents", "Depósito mínimo"],
    ["max_deposit_cents", "Depósito máximo"],
    ["min_withdrawal_cents", "Saque mínimo"],
    ["max_withdrawal_cents", "Saque máximo"],
  ] as const;
  return (
    <section className="admin-card admin-form-card">
      <Heading title="Limites de depósito e saque" subtitle="Valores em reais, aplicados no servidor a cada operação. O mínimo aceito pela NyxPag é R$ 1,00." />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const values = fields.map(([name]) => parseBRL(String(form.get(name) ?? "")));
          const [minDeposit, maxDeposit, minWithdrawal, maxWithdrawal] = values;
          if (!minDeposit || !maxDeposit || !minWithdrawal || !maxWithdrawal || minDeposit < 100 || minWithdrawal < 100 || maxDeposit < minDeposit || maxWithdrawal < minWithdrawal || maxDeposit > 10000000 || maxWithdrawal > 10000000) {
            setNotice("Confira os valores: mínimo de R$ 1,00, máximo de R$ 100.000,00 e máximo maior que o mínimo.");
            return;
          }
          setNotice("");
          save.mutate({ data: { min_deposit_cents: minDeposit, max_deposit_cents: maxDeposit, min_withdrawal_cents: minWithdrawal, max_withdrawal_cents: maxWithdrawal } });
        }}
      >
        <div className="admin-limits-grid">
          {fields.map(([name, label]) => (
            <label key={name}>
              {label} (R$)
              <input name={name} inputMode="decimal" required defaultValue={(limits.data[name] / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, useGrouping: false })} />
            </label>
          ))}
        </div>
        <button className="admin-primary" disabled={save.isPending}>
          {save.isPending ? "Salvando..." : "Salvar limites"}
        </button>
        {notice && <p role="status">{notice}</p>}
      </form>
    </section>
  );
}
