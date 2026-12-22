import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";

export default function AccessError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  const queryBoundary = useQueryErrorResetBoundary();
  return <main className="platform-loading" role="alert">
    <h1>Não foi possível carregar esta área.</h1>
    <p>A conexão pode ter sido interrompida. Tente novamente para verificar seu acesso e recarregar os dados.</p>
    <button className="secondary-button" onClick={() => {
      queryBoundary.reset();
      void router.invalidate();
      reset();
    }}>Tentar novamente</button>
    <Link to="/">Voltar ao início</Link>
  </main>;
}