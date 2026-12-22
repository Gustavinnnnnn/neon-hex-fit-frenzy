import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "HEXA NEON — Nova senha" },
      { name: "description", content: "Crie uma nova senha para sua conta HEXA NEON." },
      { property: "og:title", content: "HEXA NEON — Nova senha" },
      { property: "og:description", content: "Recupere seu acesso." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPassword,
});
function ResetPassword() {
  const [recovery, setRecovery] = useState(false),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    setRecovery(new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery");
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <main className="platform-loading">
      <section className="auth-card">
        <h1>Uma nova senha.</h1>
        {recovery ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const { error } = await supabase.auth.updateUser({ password });
              setMessage(
                error
                  ? "Não foi possível alterar a senha. Tente novamente."
                  : "Senha alterada. Você pode entrar na sua conta.",
              );
              setBusy(false);
            }}
          >
            <label>
              Nova senha
              <div className="platform-input">
                <input
                  required
                  type="password"
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </label>
            <button className="play-button" disabled={busy}>
              SALVAR NOVA SENHA
            </button>
          </form>
        ) : (
          <p>Abra esta página pelo link de recuperação recebido por e-mail.</p>
        )}
        {message && <p role="status">{message}</p>}
        <Link className="quiet-button" to="/auth">
          Voltar para entrar
        </Link>
      </section>
    </main>
  );
}
