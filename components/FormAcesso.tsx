"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Marca from "./Marca";

export default function FormAcesso({ modo, convite }: { modo: "login" | "cadastro"; convite?: string }) {
  const router = useRouter();
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const cadastro = modo === "cadastro";

  async function enviar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const dados = Object.fromEntries(new FormData(ev.currentTarget));
    setEnviando(true);
    setErro("");
    try {
      const resposta = await fetch(cadastro ? "/api/auth/cadastro" : "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dados),
      });
      if (resposta.ok) {
        router.replace("/");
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
          {cadastro && (
            <label>
              <span className="rotulo">Código do convite</span>
              <input
                name="convite"
                type="text"
                autoComplete="off"
                required
                autoFocus={!convite}
                defaultValue={convite}
                className="login-convite"
              />
            </label>
          )}
          <label>
            <span className="rotulo">Email</span>
            <input name="email" type="email" autoComplete="email" required autoFocus={!cadastro || Boolean(convite)} />
          </label>
          <label>
            <span className="rotulo">Senha</span>
            <input
              name="senha"
              type="password"
              autoComplete={cadastro ? "new-password" : "current-password"}
              minLength={cadastro ? 8 : undefined}
              required
            />
          </label>
          {cadastro && <p className="mensagem">A senha precisa ter pelo menos 8 caracteres.</p>}
          <p className="mensagem erro">{erro}</p>
        </div>
        <div className="dialogo-acoes login-acoes">
          <div className="login-links">
            <Link className="login-troca" href={cadastro ? "/login" : "/cadastro"}>
              {cadastro ? "Já tenho conta" : "Tenho um convite"}
            </Link>
            {!cadastro && (
              <Link className="login-troca" href="/recuperar">
                Esqueci a senha
              </Link>
            )}
          </div>
          <button className="btn btn-primario" type="submit" disabled={enviando}>
            {cadastro ? "Criar conta" : "Entrar"}
          </button>
        </div>
      </form>
    </main>
  );
}
