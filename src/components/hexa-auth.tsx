import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  Sparkles,
  Waves,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useServerFn } from "@tanstack/react-start";
import { trackAffiliateClick } from "@/lib/affiliate.functions";
import { lovable } from "@/integrations/lovable";
import { Brand, Gem, HexDefs } from "@/components/hexa-art";
import beach from "@/assets/hexa-beach.asset.json";
export default function AuthScreen() {
  const navigate = useNavigate();
  const trackClick = useServerFn(trackAffiliateClick);
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [show, setShow] = useState(false),
    [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    const affiliateCode=new URLSearchParams(window.location.search).get("af");
    if(affiliateCode && /^[A-Z0-9]{4,20}$/i.test(affiliateCode)) { sessionStorage.setItem("hexa-affiliate-code",affiliateCode.toUpperCase()); void trackClick({data:{code:affiliateCode.toUpperCase()}}).catch(()=>{}); }
    const referrer=new URLSearchParams(window.location.search).get("convite");
    if(referrer && /^[0-9a-f-]{36}$/i.test(referrer)) sessionStorage.setItem("hexa-referrer",referrer);
    void supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        const code=sessionStorage.getItem("hexa-affiliate-code");
        if(code){await supabase.rpc("hexa_claim_affiliate",{p_code:code});sessionStorage.removeItem("hexa-affiliate-code");}
        void navigate({ to: "/plataforma", replace: true });
      }
    });
  }, [navigate]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const f = new FormData(e.currentTarget),
      email = String(f.get("email") ?? ""),
      password = String(f.get("password") ?? "");
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + "/reset-password",
        });
        if (error) throw error;
        setNotice(
          "Se este e-mail estiver cadastrado, você receberá um link para criar uma nova senha.",
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          setError("Não foi possível entrar. Confira o e-mail e a senha informados.");
          return;
        }
        const code=sessionStorage.getItem("hexa-affiliate-code"); if(code){await affiliateClient.rpc("hexa_claim_affiliate",{p_code:code});sessionStorage.removeItem("hexa-affiliate-code");}
        await navigate({ to: "/plataforma" });
      }
    } catch {
      setError("Não foi possível concluir. Tente novamente e confira os dados informados.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main
      className="platform-universe auth-universe"
      data-testid={ready ? "auth-ready" : "auth-loading"}
      style={{ "--platform-scene": `url(${beach.url})` } as React.CSSProperties}
    >
      <img
        className="platform-scene"
        src={beach.url}
        alt=""
        width={1008}
        height={1792}
        fetchPriority="high"
      />
      <div className="auth-layout">
        <section className="auth-story">
          <Brand />
          <div className="platform-tag">
            <Waves size={16} /> UMA NOVA ONDA DE DIVERSÃO
          </div>
          <h1>
            Seu próximo
            <br />
            <span>encaixe perfeito.</span>
          </h1>
          <p>
            Peças neon. Boas ondas.
            <br />
            Um universo inteiro para explorar.
          </p>
          <svg className="auth-gems" viewBox="90 100 250 220" aria-hidden="true">
            <HexDefs id="auth-art" />
            {[
              { q: 0, r: 0, color: "cyan" as const },
              { q: 1, r: 0, color: "purple" as const },
              { q: 0, r: 1, color: "pink" as const },
              { q: -1, r: 1, color: "lime" as const },
              { q: 0, r: -1, color: "yellow" as const },
            ].map((c) => (
              <Gem key={`${c.q},${c.r}`} cell={c} color={c.color} id="auth-art" />
            ))}
          </svg>
        </section>
        <section className="auth-card">
          <div className="auth-symbol">
            <Sparkles size={24} />
          </div>
          <h2>{mode === "forgot" ? "Vamos recuperar seu acesso." : "Bom ter você aqui."}</h2>
          <p>{mode === "forgot" ? "Enviaremos as instruções para seu e-mail." : "Entre e encontre seu próximo desafio."}</p>
          <form onSubmit={submit}>
            <label>
                Como quer ser chamado?
                <div className="platform-input">
                  <UserRound size={17} />
                  <input
                    name="name"
                    required
                    maxLength={80}
                    autoComplete="nickname"
                    placeholder="Seu nome"
                  />
                </div>
              </label>
            )}
            <label>
              E-mail
              <div className="platform-input">
                <Mail size={17} />
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="voce@exemplo.com"
                />
              </div>
            </label>
            {mode !== "forgot" && (
              <label>
                Senha
                <div className="platform-input">
                  <LockKeyhole size={17} />
                  <input
                    name="password"
                    type={show ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    placeholder="Sua senha"
                  />
                  <button
                    type="button"
                    aria-label={show ? "Ocultar senha" : "Mostrar senha"}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </label>
            )}
            {mode === "login" && (
              <button type="button" className="auth-forgot" onClick={() => setMode("forgot")}>
                Esqueci minha senha
              </button>
            )}
            {error && (
              <p className="platform-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="platform-notice" role="status">
                {notice}
              </p>
            )}
            <button className="play-button" disabled={busy || !ready}>
              {busy ? "AGUARDE..." : mode === "forgot" ? "ENVIAR LINK" : "ENTRAR E JOGAR"}
              <ArrowRight size={18} />
            </button>
          </form>
          {mode === "forgot" && <button className="quiet-button" onClick={() => setMode("login")}>Voltar para entrar</button>}
          <small className="demo-disclaimer">Depósitos e saques por Pix. Partidas em modo demonstração.</small>
        </section>
      </div>
    </main>
  );
}
