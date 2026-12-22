import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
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
  Headphones,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { platformQuery } from "@/lib/platform.queries";
import { updateProfile, transferDemo } from "@/lib/platform.functions";
import { Brand, Gem, HexDefs } from "./hexa-art";
import { LAYOUTS, layoutBounds } from "@/lib/hexa-engine";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import PlatformBanner from "./platform-banner";
import HexaSupport from "./hexa-support";
import { PixDeposit, PixWithdraw } from "./hexa-wallet";
import { formatBRL } from "@/lib/money";
import { claimReferral } from "@/lib/platform.functions";
import beach from "@/assets/hexa-beach.asset.json";
const api = getRouteApi("/_authenticated/plataforma");
const layout = LAYOUTS[0]!;
const bounds = layoutBounds(layout.cells, 90);
export default function Platform() {
  const { userId } = api.useRouteContext();
  const { data } = useSuspenseQuery(platformQuery(userId));
  const qc = useQueryClient(),
    navigate = useNavigate();
  const [panel, setPanel] = useState<"deposit" | "withdraw" | "profile" | "invite" | "support" | null>(null);
  const [amount, setAmount] = useState("50"),
    [bet, setBet] = useState("10"),
    [name, setName] = useState(data.profile.display_name),
    [note, setNote] = useState("");
  const [invite, setInvite] = useState(!data.profile.tutorial_seen),
    [signingOut, setSigningOut] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const [mode, setMode] = useState<"pix" | "demo">("pix");
  const requestId = useRef<string | null>(null);
  const referralFn = useServerFn(claimReferral);
  const referral = useMutation({mutationFn:referralFn,onSuccess:()=>qc.invalidateQueries({queryKey:["platform",userId]})});
  useEffect(()=>{ const value=sessionStorage.getItem("hexa-referrer");if(value){sessionStorage.removeItem("hexa-referrer");referral.mutate({data:{referrer:value}});}},[]);
  const banner=(slot:string)=>data.banners?.find(b=>b.slot===slot);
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
    if (panel === "deposit" || panel === "withdraw") {
      requestId.current ??= crypto.randomUUID();
      transfer.mutate({ data: { amount: Number(amount), direction: panel, request_id: requestId.current } });
    }
  }
  const open = (p: typeof panel) => {
    setNote("");
    requestId.current = null;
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
        <header className="platform-header platform-home-header">
          <div className="platform-site-brand">{data.settings?.site_name && data.settings.site_name!=="HEXA NEON" ? <strong>{data.settings.site_name}</strong> : <Brand />}</div>
          <div className="wallet-pill platform-home-balance">
            <div>
              <small>SALDO</small>
              <strong data-testid="wallet-balance">{formatBRL(data.balance_cents)}</strong>
              <em data-testid="demo-balance">{data.credits.toLocaleString("pt-BR")} créditos demo</em>
            </div>
          </div>
          <button className="platform-home-avatar" aria-label="Abrir perfil" onClick={() => open("profile")}>{data.profile.display_name.trim().slice(0,1).toUpperCase()}</button>
        </header>
        <section className="platform-game-card platform-home-card">
          <div className="platform-home-hero">
            <PlatformBanner slot="play" {...(banner("play") ? {banner:banner("play")!}: {})}/>
            <span className="platform-demo-live"><i/> MODO DEMONSTRAÇÃO</span>
          </div>
          <div className="platform-bet platform-home-bet">
            <label htmlFor="demo-bet">VALOR DE ENTRADA</label>
            <div className="bet-shortcuts platform-home-amounts">
              {[5, 10, 20, 30, 50, 100].map((v) => (
                <button type="button" key={v} disabled={v > data.credits} className={n === v ? "active" : ""} onClick={() => setBet(String(v))}>R$ {v}</button>
              ))}
            </div>
            <div className="platform-input platform-home-input">
              <span>R$</span>
              <input id="demo-bet" type="number" inputMode="numeric" min={1} max={data.credits} value={bet} onChange={(e) => setBet(e.target.value)}/>
            </div>
          </div>
          <div className="platform-home-reward">
            <span>Saldo disponível</span>
            <strong>{data.credits.toLocaleString("pt-BR")} créditos de demonstração</strong>
            <small>As partidas nesta versão são demonstrativas e não pagam prêmios.</small>
          </div>
          {betValid ? (
            <Link className="play-button platform-home-cta" to="/jogo" search={{ mode: "game", amount: n }}>
              <Play size={19} fill="currentColor" /> JOGAR AGORA <ArrowRight size={20}/>
            </Link>
          ) : <button className="play-button platform-home-cta" disabled>INFORME UM VALOR VÁLIDO</button>}
        </section>
        <nav className="platform-nav platform-home-nav" aria-label="Navegação da plataforma">
          <button onClick={() => open("deposit")}><ArrowDownToLine/><span>Depositar</span></button>
          <button onClick={() => open("withdraw")}><ArrowUpFromLine/><span>Sacar</span></button>
          <button className="platform-home-nav-main" aria-label="Jogar" onClick={() => navigate({to:"/jogo",search:{mode:"game",amount:betValid?n:10}})}><span className="platform-home-nav-icon"><Play fill="currentColor"/></span><span>Jogar</span></button>
          <button onClick={() => open("invite")}><Users/><span>Indicar</span></button>
          <button onClick={() => open("profile")}><UserRound/><span>Perfil</span></button>
        </nav>
        <small className="platform-footer-note">Carteira Pix · Partidas em demonstração</small>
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
              ? mode === "pix" ? "Depositar por Pix" : "Depósito simulado"
              : panel === "withdraw"
                ? mode === "pix" ? "Sacar por Pix" : "Saque simulado"
                : panel === "profile"
                  ? "Seu perfil neon"
                  : panel === "support" ? "Central de suporte" : "Convide para jogar"}
          </DialogTitle>
          <DialogDescription className="platform-dialog-description">
            {panel === "deposit" || panel === "withdraw"
              ? mode === "demo"
                ? "Apenas créditos de demonstração, separados do seu saldo em reais."
                : panel === "deposit"
                  ? "Pague com o QR Code ou o código copia e cola. O saldo entra assim que o Pix é confirmado."
                  : "Receba na sua chave Pix. Cada pedido passa por análise antes do envio."
              : panel === "profile"
                ? "Seu espaço, do seu jeito."
                : panel === "support" ? "Converse com a equipe e acompanhe suas respostas." : "Compartilhe o jogo com amigos. Não há bônus financeiro por indicação."}
          </DialogDescription>
          {(panel === "deposit" || panel === "withdraw" || panel === "invite") && <PlatformBanner slot={panel} {...(banner(panel) ? {banner:banner(panel)!}: {})}/>}
          {panel === "support" && <Suspense fallback={<p>Carregando atendimento...</p>}><HexaSupport userId={userId}/></Suspense>}
          {(panel === "deposit" || panel === "withdraw") && (
            <div className="wallet-mode" role="group" aria-label="Tipo de saldo">
              <button type="button" className={mode === "pix" ? "active" : ""} aria-pressed={mode === "pix"} onClick={() => { setNote(""); setMode("pix"); }}>Pix · R$</button>
              <button type="button" className={mode === "demo" ? "active" : ""} aria-pressed={mode === "demo"} onClick={() => { setNote(""); setMode("demo"); }}>Demonstração</button>
            </div>
          )}
          {mode === "pix" && panel === "deposit" && <Suspense fallback={<p className="pix-loading">Carregando sua carteira...</p>}><PixDeposit userId={userId} /></Suspense>}
          {mode === "pix" && panel === "withdraw" && <Suspense fallback={<p className="pix-loading">Carregando sua carteira...</p>}><PixWithdraw userId={userId} /></Suspense>}
          {mode === "demo" && (panel === "deposit" || panel === "withdraw") && (
            <form onSubmit={submitTransfer}>
              <div className="panel-balance"><span>CRÉDITOS DE DEMONSTRAÇÃO</span><strong>{data.credits.toLocaleString("pt-BR")} <small>créditos</small></strong></div>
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
                    onChange={(e) => {requestId.current=null;setAmount(e.target.value);}}
                  />
                  <span>créditos</span>
                </div>
              </label>
              <div className="panel-shortcuts">
                {[50, 100, 500].map((value) => <button type="button" key={value} className={Number(amount) === value ? "active" : ""} disabled={panel === "withdraw" && value > data.credits} onClick={() => {requestId.current=null;setAmount(String(value));}}>{value.toLocaleString("pt-BR")}</button>)}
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
              <div className="profile-identity"><div className="profile-avatar">{data.profile.display_name.trim().slice(0, 1).toUpperCase()}</div><strong>{data.profile.display_name}</strong><span><ShieldCheck size={15} /> {data.email || "Conta pessoal"}</span></div>
              <div className="profile-details profile-stats"><div><span>Saldo</span><strong>{formatBRL(data.balance_cents)}</strong></div><div><span>Em saque</span><strong>{formatBRL(data.reserved_cents)}</strong></div><div><span>Partidas</span><strong>{data.summary?.sessions ?? 0}</strong></div><div><span>Melhor pontuação</span><strong>{data.summary?.best ?? 0}</strong></div></div>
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
              <div className="profile-actions"><button onClick={()=>open("support")}><Headphones size={18}/> Suporte</button>{data.access?.role && <Link to="/admin"><ShieldCheck size={18}/> Administração</Link>}</div>
              <button className="quiet-button" disabled={signingOut} onClick={signOut}>
                <LogOut size={16} />
                Sair da conta
              </button>
            </>
          )}
          {panel === "invite" && (
            <>
              <div className="invite-count"><strong>{data.summary?.referrals ?? 0}</strong><span>amigos chegaram pelo seu convite</span></div>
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
