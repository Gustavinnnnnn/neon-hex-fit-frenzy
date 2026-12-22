import { useEffect, useState, type FormEvent } from "react";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ArrowRight,
  Coins,
  Copy,
  Hand,
  LogOut,
  Play,
  Sparkles,
  UserRound,
  Users,
  Share2,
  ShieldCheck,
  Waves,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { platformQuery } from "@/lib/platform.queries";
import { updateProfile, transferDemo } from "@/lib/platform.functions";
import { Brand, Gem, HexDefs } from "./hexa-art";
import { LAYOUTS, layoutBounds } from "@/lib/hexa-engine";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import beach from "@/assets/hexa-beach.asset.json";
const api = getRouteApi("/_authenticated/plataforma");
const layout = LAYOUTS[0]!;
const bounds = layoutBounds(layout.cells, 90);
export default function Platform() {
  const { userId } = api.useRouteContext();
  const { data } = useSuspenseQuery(platformQuery(userId));
  const qc = useQueryClient(),
    navigate = useNavigate();
  const [panel, setPanel] = useState<"deposit" | "withdraw" | "profile" | "invite" | null>(null);
  const [amount, setAmount] = useState("50"),
    [bet, setBet] = useState("10"),
    [name, setName] = useState(data.profile.display_name),
    [note, setNote] = useState("");
  const [invite, setInvite] = useState(!data.profile.tutorial_seen),
    [signingOut, setSigningOut] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  useEffect(() => {
    setInviteUrl(window.location.origin + "/?convite=" + encodeURIComponent(userId));
  }, [userId]);
  async function shareInvite(copy = false) {
    try {
      if (!copy && navigator.share) {
        await navigator.share({ title: "HEXA NEON", text: "Vem encaixar, combinar e jogar comigo!", url: inviteUrl });
        setNote("Convite compartilhado!");
      } else {
        await navigator.clipboard.writeText(inviteUrl);
        setNote("Link copiado! Envie para seus amigos.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setNote("Selecione e copie o endereço do convite abaixo.");
    }
  }
  const saveFn = useServerFn(updateProfile),
    transferFn = useServerFn(transferDemo);
  const save = useMutation({
    mutationFn: saveFn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform", userId] }),
  });
  const transfer = useMutation({
    mutationFn: transferFn,
    onSuccess: (result) => {
      if (result.ok) {
        setNote("Simulação concluída. Nenhum dinheiro foi movimentado.");
        void qc.invalidateQueries({ queryKey: ["platform", userId] });
      } else setNote(result.error);
    },
  });
  const n = Number(bet),
    betValid = Number.isSafeInteger(n) && n > 0 && n <= data.credits;
  async function choice(tutorial: boolean) {
    try {
      await save.mutateAsync({
        data: { display_name: data.profile.display_name, tutorial_seen: true },
      });
      setInvite(false);
      if (tutorial) await navigate({ to: "/jogo", search: { mode: "tutorial" } });
    } catch {
      setNote("Não foi possível salvar sua escolha. Tente novamente.");
    }
  }
  async function signOut() {
    setSigningOut(true);
    await qc.cancelQueries();
    qc.clear();
    const { error } = await supabase.auth.signOut();
    if (error) {
      setNote("Não foi possível sair. Tente novamente.");
      setSigningOut(false);
      return;
    }
    await navigate({ to: "/auth", replace: true });
  }
  function submitTransfer(e: FormEvent) {
    e.preventDefault();
    setNote("");
    if (panel === "deposit" || panel === "withdraw")
      transfer.mutate({ data: { amount: Number(amount), direction: panel } });
  }
  const open = (p: typeof panel) => {
    setNote("");
    transfer.reset();
    save.reset();
    setPanel(p);
  };
  return (
    <main
      className="platform-universe platform-fixed"
      style={{ "--platform-scene": `url(${beach.url})` } as React.CSSProperties}
      data-testid="platform-ready"
    >
      <img
        className="platform-scene"
        src={beach.url}
        alt=""
        width={1008}
        height={1792}
        fetchPriority="high"
      />
      <div className="platform-shell">
        <header className="platform-header">
          <Brand />
          <div className="wallet-pill">
            <Coins size={18} />
            <div>
              <small>SALDO VIRTUAL</small>
              <strong data-testid="wallet-balance">
                {data.credits.toLocaleString("pt-BR")} <span>créditos</span>
              </strong>
            </div>
          </div>
        </header>
        <section className="platform-greeting">
          <span className="platform-tag">
            <Waves size={15} /> SEU MOMENTO NEON
          </span>
          <h1>
            Olá, <span>{data.profile.display_name.split(" ")[0]}.</span>
          </h1>
          <p>Boas ondas. Grandes jogadas.</p>
        </section>
        <section className="platform-game-card">
          <div className="game-card-heading">
            <div>
              <span>SEU PRÓXIMO DESAFIO</span>
              <h2>
                HEXA <em>NEON</em>
              </h2>
            </div>
            <span className="demo-chip">DEMO</span>
          </div>
          <svg
            viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
            className="platform-preview"
            aria-label="Tabuleiro de peças neon"
          >
            <HexDefs id="platform-board" />
            <g transform="rotate(90 215 215)">
              {layout.cells.map((c) => (
                <Gem
                  key={`${c.q},${c.r}`}
                  cell={c}
                  id="platform-board"
                  {...(c.q + c.r < 0
                    ? {
                        color:
                          c.r < 0
                            ? ("cyan" as const)
                            : c.q < -2
                              ? ("pink" as const)
                              : ("purple" as const),
                      }
                    : {})}
                />
              ))}
            </g>
          </svg>
          <div className="platform-bet">
            <label htmlFor="demo-bet">VALOR DEMONSTRATIVO</label>
            <div className="platform-input">
              <Coins size={19} />
              <input
                id="demo-bet"
                type="number"
                inputMode="numeric"
                min={1}
                max={data.credits}
                value={bet}
                onChange={(e) => setBet(e.target.value)}
              />
              <span>créditos</span>
            </div>
            <div className="bet-shortcuts">
              {[10, 25, 50, 100].map((v) => (
                <button
                  key={v}
                  disabled={v > data.credits}
                  className={n === v ? "active" : ""}
                  onClick={() => setBet(String(v))}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          {betValid ? (
            <Link className="play-button" to="/jogo" search={{ mode: "game", amount: n }}>
              <Play size={19} fill="currentColor" />
              JOGAR
              <ArrowRight size={20} />
            </Link>
          ) : (
            <button className="play-button" disabled>
              INFORME UM VALOR VÁLIDO
            </button>
          )}
          <p className="game-demo-note">A partida não desconta nem premia créditos.</p>
        </section>
        <button className="tutorial-banner" onClick={() => setInvite(true)}>
          <span className="tutorial-banner-icon">
            <Hand size={24} />
          </span>
          <span>
            <strong>Primeira vez por aqui?</strong>
            <small>Aprenda jogando em uma rodada guiada.</small>
          </span>
          <ArrowRight size={18} />
        </button>
        <nav className="platform-nav" aria-label="Navegação da plataforma">
          <button onClick={() => open("withdraw")}>
            <ArrowUpFromLine />
            <span>Saque</span>
          </button>
          <button onClick={() => open("deposit")}>
            <ArrowDownToLine />
            <span>Depósito</span>
          </button>
          <button onClick={() => open("profile")}>
            <UserRound />
            <span>Perfil</span>
          </button>
          <button onClick={() => open("invite")}>
            <Users />
            <span>Indique</span>
          </button>
        </nav>
        <small className="platform-footer-note">Créditos virtuais · Sem dinheiro real</small>
      </div>
      <Dialog open={invite} onOpenChange={setInvite}>
        <DialogContent className="neon-dialog platform-dialog">
          <div className="modal-symbol">
            <Hand size={30} />
          </div>
          <DialogTitle className="platform-dialog-title">Vamos aprender juntos?</DialogTitle>
          <DialogDescription className="platform-dialog-description">
            Veja a mão demonstrando o encaixe e jogue uma rodada com dicas. É opcional e sem aposta.
          </DialogDescription>
          {note && <p role="alert">{note}</p>}
          <button className="play-button" disabled={save.isPending} onClick={() => choice(true)}>
            FAZER TUTORIAL
            <ArrowRight size={18} />
          </button>
          <button className="quiet-button" disabled={save.isPending} onClick={() => choice(false)}>
            Agora não
          </button>
        </DialogContent>
      </Dialog>
      <Dialog
        open={panel !== null}
        onOpenChange={(value) => {
          if (!value) setPanel(null);
        }}
      >
        <DialogContent className={`neon-dialog platform-dialog panel-${panel}`}>
          <div className="modal-symbol">
            {panel === "profile" ? (
              <UserRound size={28} />
            ) : panel === "invite" ? (
              <Users size={28} />
            ) : (
              <Coins size={28} />
            )}
          </div>
          <DialogTitle className="platform-dialog-title">
            {panel === "deposit"
              ? "Depósito simulado"
              : panel === "withdraw"
                ? "Saque simulado"
                : panel === "profile"
                  ? "Seu perfil neon"
                  : "Convide para jogar"}
          </DialogTitle>
          <DialogDescription className="platform-dialog-description">
            {panel === "deposit" || panel === "withdraw"
              ? "Apenas créditos de demonstração. Não usamos Pix, cartão ou conta bancária."
              : panel === "profile"
                ? "Seu espaço, do seu jeito."
                : "Compartilhe o jogo com amigos. Não há bônus financeiro por indicação."}
          </DialogDescription>
          {(panel === "deposit" || panel === "withdraw") && (
            <form onSubmit={submitTransfer}>
              <div className="panel-balance"><span>SALDO DISPONÍVEL</span><strong>{data.credits.toLocaleString("pt-BR")} <small>créditos</small></strong></div>
              <label className="platform-form-label">
                Quantidade de créditos
                <div className="platform-input">
                  <Coins size={18} />
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    min={1}
                    max={panel === "withdraw" ? Math.min(10000, data.credits) : 10000}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                  <span>créditos</span>
                </div>
              </label>
              <div className="panel-shortcuts">
                {[50, 100, 500].map((value) => <button type="button" key={value} className={Number(amount) === value ? "active" : ""} disabled={panel === "withdraw" && value > data.credits} onClick={() => setAmount(String(value))}>{value.toLocaleString("pt-BR")}</button>)}
              </div>
              <small>De 1 a 10.000 créditos por simulação.</small>
              <button
                className="play-button"
                disabled={
                  transfer.isPending ||
                  Number(amount) < 1 ||
                  (panel === "withdraw" && Number(amount) > data.credits)
                }
              >
                {transfer.isPending ? "AGUARDE..." : "CONFIRMAR SIMULAÇÃO"}
                <ArrowRight size={18} />
              </button>
            </form>
          )}
          {panel === "profile" && (
            <>
              <div className="profile-identity"><div className="profile-avatar">{data.profile.display_name.trim().slice(0, 1).toUpperCase()}</div><strong>{data.profile.display_name}</strong><span><ShieldCheck size={15} /> Conta pessoal · Créditos virtuais</span></div>
              <div className="profile-details"><div><span>Seu saldo</span><strong>{data.credits.toLocaleString("pt-BR")} créditos</strong></div><div><span>Tutorial</span><strong>{data.profile.tutorial_seen ? "Já apresentado" : "Pronto para começar"}</strong></div></div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setNote("");
                  try {
                    await save.mutateAsync({
                      data: { display_name: name, tutorial_seen: data.profile.tutorial_seen },
                    });
                    setNote("Perfil salvo.");
                  } catch {
                    setNote("Não foi possível salvar. Tente novamente.");
                  }
                }}
              >
                <label className="platform-form-label">
                  Nome de exibição
                  <div className="platform-input">
                    <UserRound size={18} />
                    <input
                      required
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                </label>
                <button className="play-button" disabled={save.isPending}>
                  SALVAR PERFIL
                  <ArrowRight size={18} />
                </button>
              </form>
              <Link className="profile-tutorial" to="/jogo" search={{ mode: "tutorial" }}><Hand size={19} /> Praticar no tutorial <ArrowRight size={17} /></Link>
              <button className="quiet-button" disabled={signingOut} onClick={signOut}>
                <LogOut size={16} />
                Sair da conta
              </button>
            </>
          )}
          {panel === "invite" && (
            <>
              <div className="invite-card"><Brand /><div className="invite-friends"><UserRound size={26} /><Sparkles size={28} /><Users size={30} /></div><strong>Boas jogadas são melhores com amigos.</strong><span>Convide sua turma para descobrir o HEXA NEON.</span></div>
              <div className="invite-steps"><span><b>1</b> Envie seu convite</span><span><b>2</b> Seu amigo cria a conta e joga</span></div>
              <label className="invite-link-label">Seu convite<input aria-label="Seu link de convite" value={inviteUrl} readOnly onFocus={(e) => e.currentTarget.select()} /></label>
              <button className="play-button" onClick={() => void shareInvite()}><Share2 size={21} /> COMPARTILHAR CONVITE</button>
              <button className="quiet-button" onClick={() => void shareInvite(true)}><Copy size={18} /> Copiar link</button>
            </>
          )}
          {(note || transfer.isError) && (
            <p className="platform-notice" role="status">
              {note || "Não foi possível concluir a simulação. Tente novamente."}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
