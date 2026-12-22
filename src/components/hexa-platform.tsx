import { Suspense, useEffect, useState } from "react";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowDownToLine,
  ArrowRight,
  Bell,
  Coins,
  Copy,
  Hand,
  LogOut,
  Play,
  UserRound,
  Users,
  Share2,
  ShieldCheck,
  Headphones,
  Wallet,
  Zap,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { platformQuery } from "@/lib/platform.queries";
import { financeQuery } from "@/lib/finance.queries";
import { updateProfile } from "@/lib/platform.functions";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "./ui/dialog";
import PlatformBanner from "./platform-banner";
import HexaSupport from "./hexa-support";
import { PixDeposit, PixWithdraw } from "./hexa-wallet";
import { formatBRL } from "@/lib/money";
import { claimReferral } from "@/lib/platform.functions";
import beach from "@/assets/hexa-beach.asset.json";
import "./hexa-home-reference.css";
import "./hexa-viewport-fit.css";
const api = getRouteApi("/_authenticated/plataforma");
function countCredits(value: number) { return Number(value ?? 0).toLocaleString("pt-BR"); }
export default function Platform() {
  const { userId } = api.useRouteContext();
  const { data } = useSuspenseQuery(platformQuery(userId));
  const qc = useQueryClient(),
    navigate = useNavigate();
  const [panel, setPanel] = useState<"deposit" | "withdraw" | "profile" | "invite" | "support" | null>(null);
  const [bet, setBet] = useState("10"),
    [name, setName] = useState(data.profile.display_name),
    [note, setNote] = useState("");
  const [invite, setInvite] = useState(!data.profile.tutorial_seen),
    [signingOut, setSigningOut] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const referralFn = useServerFn(claimReferral);
  const referral = useMutation({mutationFn:referralFn,onSuccess:()=>qc.invalidateQueries({queryKey:["platform",userId]})});
  useEffect(()=>{ const value=sessionStorage.getItem("hexa-referrer");if(value){sessionStorage.removeItem("hexa-referrer");referral.mutate({data:{referrer:value}});}},[]);
  const banner=(slot:string)=>data.banners?.find(b=>b.slot===slot);
  useEffect(() => {
    setInviteUrl(window.location.origin + "/?convite=" + encodeURIComponent(userId));
  }, [userId]);

  // Warm wallet data and panel artwork while the home screen is idle.
  useEffect(() => {
    if (!data.is_demo) void qc.prefetchQuery(financeQuery(userId));
    for (const item of data.banners ?? []) {
      if (!item.url) continue;
      const image = new Image();
      image.decoding = "async";
      image.src = item.url;
      if (typeof image.decode === "function") void image.decode().catch(() => undefined);
    }
  }, [qc, userId, data.banners]);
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
  const saveFn = useServerFn(updateProfile);
  const save = useMutation({
    mutationFn: saveFn,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform", userId] }),
  });
  const n = Number(bet);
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
  const open = (p: typeof panel) => {
    setNote("");
    save.reset();
    setPanel(p);
  };
  return (
    <main
      className="platform-universe platform-fixed hexa-reference-home"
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
        <header className="platform-header platform-home-header hexa-reference-header">
          <div className="platform-site-brand"><img className="hexa-logo-image" src="/hexa-logo.svg" alt="HEXA WIN" /></div>
          {data.is_demo ? <div className="wallet-pill platform-home-balance hexa-reference-balance"><div><small>CRÉDITOS DEMO</small><strong data-testid="wallet-balance">{countCredits(data.credits)}</strong></div><Wallet aria-hidden="true" /></div> : <div className="wallet-pill platform-home-balance hexa-reference-balance"><div><small>SALDO</small><strong data-testid="wallet-balance">{formatBRL(data.balance_cents)}</strong></div><Wallet aria-hidden="true" /></div>}
          {data.is_demo && <span className="hexa-demo-badge">MODO DEMONSTRAÇÃO</span>}
          <span className="hexa-notification" aria-label="Notificações">
            <Bell aria-hidden="true" />
            <i />
          </span>
        </header>
        <section className="platform-game-card platform-home-card">
          <div className="platform-home-hero">
            <PlatformBanner slot="play" {...(banner("play") ? {banner:banner("play")!}: {})}/>
          </div>
          <div className="platform-bet platform-home-bet">
            <label htmlFor="real-bet"><Zap aria-hidden="true" /> VALOR DE ENTRADA</label>
            <div className="bet-shortcuts platform-home-amounts">
              {[5, 10, 20, 30, 50, 100].map((v) => (
                <button type="button" key={v} disabled className={n === v ? "active" : ""}>R$ {v}</button>
              ))}
            </div>
            <div className="platform-input platform-home-input">
              <span>R$</span>
              <input id="real-bet" type="number" inputMode="numeric" value={bet} disabled aria-label="Valor de entrada"/>
            </div>
          </div>
          {(data.is_demo ? data.credits < Math.round(n * 100) : data.balance_cents < Math.round(n * 100)) ? (
            <button className="play-button platform-home-cta" disabled aria-label="Saldo insuficiente">
              <Wallet aria-hidden="true" /> SALDO INSUFICIENTE
            </button>
          ) : (
            <button
              className="play-button platform-home-cta"
              onClick={() => void navigate({ to: "/jogo", search: { mode: "tutorial" } })}
              aria-label="Jogar"
            >
              <Play fill="currentColor" aria-hidden="true" /> JOGAR AGORA <ArrowRight aria-hidden="true" />
            </button>
          )}
        </section>
        <nav className="platform-nav platform-home-nav hexa-reference-nav" aria-label="Navegação da plataforma">
          {!data.is_demo && <><button className="platform-nav-deposit" onClick={() => open("deposit")}><ArrowDownToLine/><span>Depositar</span></button>
          <button className="platform-nav-withdraw" onClick={() => open("withdraw")}><Coins/><span>Sacar</span></button></>}
          <Link className="platform-nav-play" to="/jogo" search={{ mode: "tutorial" }} aria-label="Jogar"><Play fill="currentColor" aria-hidden="true"/><span>Jogar</span></Link>
          <button onClick={() => open("invite")}><Users/><span>Indique</span></button>
          <Link className="platform-nav-play" to="/affiliate"><Share2/><span>Afiliado</span></Link>
          <button onClick={() => open("profile")}><UserRound/><span>Perfil</span></button>
        </nav>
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
              ? "Depositar por Pix"
              : panel === "withdraw"
                ? "Sacar por Pix"
                : panel === "profile"
                  ? "Seu perfil neon"
                  : panel === "support" ? "Central de suporte" : "Convide para jogar"}
          </DialogTitle>
          <DialogDescription className="platform-dialog-description">
            {panel === "deposit" || panel === "withdraw"
              ? panel === "deposit"
                ? "Pague com o QR Code ou o código copia e cola. O saldo entra assim que o Pix é confirmado."
                : "Receba na sua chave Pix. Cada pedido passa por análise antes do envio."
              : panel === "profile"
                ? "Seu espaço, do seu jeito."
                : panel === "support" ? "Converse com a equipe e acompanhe suas respostas." : "Compartilhe o jogo com amigos. Não há bônus financeiro por indicação."}
          </DialogDescription>
          {(panel === "deposit" || panel === "withdraw" || panel === "invite") && <PlatformBanner slot={panel} {...(banner(panel) ? {banner:banner(panel)!}: {})}/>}
          {panel === "support" && <Suspense fallback={<p>Carregando atendimento...</p>}><HexaSupport userId={userId}/></Suspense>}
          {panel === "deposit" && <Suspense fallback={<p className="pix-loading">Carregando sua carteira...</p>}><PixDeposit userId={userId} /></Suspense>}
          {panel === "withdraw" && <Suspense fallback={<p className="pix-loading">Carregando sua carteira...</p>}><PixWithdraw userId={userId} /></Suspense>}
          {panel === "profile" && (
            <>
              <div className="profile-identity"><div className="profile-avatar">{data.profile.display_name.trim().slice(0, 1).toUpperCase()}</div><strong>{data.profile.display_name}</strong><span><ShieldCheck size={15} /> {data.email || "Conta pessoal"}</span></div>
              <div className="profile-details profile-stats">{data.is_demo ? <div><span>Créditos virtuais</span><strong>{countCredits(data.credits)}</strong></div> : <><div><span>Saldo</span><strong>{formatBRL(data.balance_cents)}</strong></div><div><span>Em saque</span><strong>{formatBRL(data.reserved_cents)}</strong></div></>}<div><span>Partidas</span><strong>{data.summary?.sessions ?? 0}</strong></div><div><span>Melhor pontuação</span><strong>{data.summary?.best ?? 0}</strong></div></div>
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
          {note && <p className="platform-notice" role="status">{note}</p>}
        </DialogContent>
      </Dialog>
    </main>
  );
}
