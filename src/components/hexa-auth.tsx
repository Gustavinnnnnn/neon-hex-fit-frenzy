import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  Sparkles,
  UserRound,
  Waves,
} from "lucide-react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { supabase } from "@/integrations/supabase/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useServerFn } from "@tanstack/react-start";
import { trackAffiliateClick } from "@/lib/affiliate.functions";
import { lovable } from "@/integrations/lovable";
import { Brand, Gem, HexDefs } from "@/components/hexa-art";
import { Button } from "@/components/ui/button";
import beach from "@/assets/hexa-beach.asset.json";
export default function AuthScreen() {
  const affiliateClient: SupabaseClient = supabase;
  const navigate = useNavigate();
  const trackClick = useServerFn(trackAffiliateClick);
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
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
        if(code){await affiliateClient.rpc("hexa_claim_affiliate",{p_code:code});sessionStorage.removeItem("hexa-affiliate-code");}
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
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: String(f.get("name") ?? "") },
          },
        });
        if (error) throw error;
        if (data.session) { const code=sessionStorage.getItem("hexa-affiliate-code"); if(code){await affiliateClient.rpc("hexa_claim_affiliate",{p_code:code});sessionStorage.removeItem("hexa-affiliate-code");} await navigate({ to: "/plataforma" }); }
        else setNotice("Cadastro criado. Entre na sua conta para começar a jogar.");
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
  async function social(provider: "google" | "lovable") {
    setBusy(true);
    setError("");
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error) setError("Não foi possível entrar com esse serviço. Tente novamente.");
      else if (!result.redirected) await navigate({ to: "/plataforma" });
    } catch {
      setError("Não foi possível abrir o acesso. Tente novamente.");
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
          <h2>
            {mode === "signup"
              ? "Comece a brilhar."
              : mode === "forgot"
                ? "Vamos recuperar seu acesso."
                : "Bom ter você aqui."}
          </h2>
          <p>
            {mode === "signup"
              ? "Crie sua conta e descubra seu ritmo."
              : mode === "forgot"
                ? "Enviaremos as instruções para seu e-mail."
                : "Entre e encontre seu próximo desafio."}
          </p>
          {mode !== "forgot" && (
            <div className="auth-tabs">
              <button
                className={mode === "login" ? "active" : ""}
                onClick={() => {
                  setMode("login");
                  setNotice("");
                  setError("");
                }}
              >
                Entrar
              </button>
              <button
                className={mode === "signup" ? "active" : ""}
                onClick={() => {
                  setMode("signup");
                  setNotice("");
                  setError("");
                }}
              >
                Criar conta
              </button>
            </div>
          )}
          <form onSubmit={submit}>
            {mode === "signup" && (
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
                    minLength={mode === "signup" ? 8 : 1}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    placeholder={mode === "signup" ? "Pelo menos 8 caracteres" : "Sua senha"}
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
              {busy
                ? "AGUARDE..."
                : mode === "signup"
                  ? "CRIAR MINHA CONTA"
                  : mode === "forgot"
                    ? "ENVIAR LINK"
                    : "ENTRAR E JOGAR"}
              <ArrowRight size={18} />
            </button>
          </form>
          {mode !== "forgot" ? (
            <>
              <div className="auth-divider">ou continue com</div>
              <div className="social-buttons">
                <Button
                  type="button"
                  variant="outline"
                  className="google-login"
                  disabled={busy || !ready}
                  onClick={() => social("google")}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  Continuar com Google
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !ready}
                  onClick={() => social("lovable")}
                >
                  <LovableMark />
                  Continuar com Lovable
                </Button>
              </div>
            </>
          ) : (
            <button className="quiet-button" onClick={() => setMode("login")}>
              Voltar para entrar
            </button>
          )}
          <small className="demo-disclaimer">Depósitos e saques por Pix. Partidas em modo demonstração.</small>
        </section>
      </div>
    </main>
  );
}
