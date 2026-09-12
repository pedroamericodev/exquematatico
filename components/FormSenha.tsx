"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Marca from "./Marca";

/** Pedido do link de redefinição (`pedir`) e escolha da senha nova pelo link (`redefinir`). */
export default function FormSenha(props: { modo: "pedir" } | { modo: "redefinir"; token: string }) {
  const router = useRouter();
  const [erro, setErro] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const pedir = props.modo === "pedir";

  async function enviar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const dados = Object.fromEntries(new FormData(ev.currentTarget));
    setEnviando(true);
    setErro("");
    try {
      const resposta = await fetch("/api/auth/recuperacao", {
        method: pedir ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(props.modo === "pedir" ? dados : { ...dados, token: props.token }),
      });
      if (resposta.ok) {
        setEnviado(true);
        if (!pedir) router.replace("/login");
        return;
      }
      const corpo = await resposta.json().catch(() => ({}));
      setErro(corpo.erro || "Erro " + resposta.status + " na API.");
    } catch {
      setErro("Não foi possível conectar à API.");
    }
    setEnviando(false);
  }

  return (
    <main className="login">
      <form className="dialogo" onSubmit={enviar}>
        <div className="dialogo-cabecalho">
          <Marca />
        </div>
        <div className="dialogo-corpo">
          {pedir && enviado ? (
            <p className="mensagem">
              Se existir uma conta com este email, o link de redefinição já está a caminho. Ele vale por 1 hora.
            </p>
          ) : pedir ? (
            <>
              <label>
                <span className="rotulo">Email da conta</span>
                <input name="email" type="email" autoComplete="email" required autoFocus />
              </label>
              <p className="mensagem">Enviamos um link para escolher uma senha nova.</p>
            </>
          ) : (
            <>
              <label>
                <span className="rotulo">Senha nova</span>
                <input name="senha" type="password" autoComplete="new-password" minLength={8} required autoFocus />
              </label>
              <p className="mensagem">A senha precisa ter pelo menos 8 caracteres.</p>
            </>
          )}
          <p className="mensagem erro">{erro}</p>
        </div>
        <div className="dialogo-acoes login-acoes">
          <Link className="login-troca" href="/login">
            Voltar ao login
          </Link>
          {!(pedir && enviado) && (
            <button className="btn btn-primario" type="submit" disabled={enviando}>
              {pedir ? "Enviar link" : "Trocar senha"}
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
