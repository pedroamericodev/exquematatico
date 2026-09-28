import { useEffect, useRef, useState } from "react";
import type { Esquema } from "@/lib/esquemas";
import type { Situacao } from "@/lib/situacoes";

/** Pedido de confirmação em curso; null quando não há nenhum. */
export type Confirmacao = {
  titulo: string;
  nota?: string;
  confirmar: string;
  cancelar?: string;
  perigo?: boolean;
  aoConfirmar: () => void;
};

/** <dialog> modal controlado por `aberto`; Esc e Cancelar avisam por `aoFechar`. */
function Dialogo({
  aberto,
  aoFechar,
  className,
  children,
}: {
  aberto: boolean;
  aoFechar: () => void;
  className: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = ref.current!;
    if (aberto && !dialogo.open) dialogo.showModal();
    if (!aberto && dialogo.open) dialogo.close();
  }, [aberto]);
  return (
    <dialog ref={ref} className={className} onClose={aoFechar}>
      {children}
    </dialog>
  );
}

export type DadosEsquema = { nome: string; formacao: string; tipo: string; anotacoes: string; pro_clubs: boolean };

const TIPOS: [string, string][] = [
  ["ofensivo", "▲ Ofensivo"],
  ["defensivo", "▼ Defensivo"],
  ["bola_parada", "◆ Bola parada"],
];

const campo = (form: HTMLFormElement, nome: string) =>
  (form.elements.namedItem(nome) as HTMLInputElement | HTMLTextAreaElement).value;

type PropsEsquema = {
  aberto: boolean;
  esquema: Esquema | null;
  erro: string;
  aoFechar: () => void;
  aoSalvar: (dados: DadosEsquema) => void;
};

// Montado a cada abertura: o formulário recomeça com os dados do plano (ou vazio, no novo).
export function DialogoEsquema({ aberto, aoFechar, ...props }: PropsEsquema) {
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} className="dialogo">
      {aberto && <FormEsquema aoFechar={aoFechar} {...props} />}
    </Dialogo>
  );
}

function FormEsquema({ esquema, erro, aoFechar, aoSalvar }: Omit<PropsEsquema, "aberto">) {
  const [tipo, setTipo] = useState<string>(esquema ? esquema.tipo : "ofensivo");
  const [proClubs, setProClubs] = useState(esquema?.pro_clubs ?? false);
  return (
    <form
      method="dialog"
      onSubmit={(ev) => {
        ev.preventDefault();
        const form = ev.currentTarget;
        aoSalvar({
          nome: campo(form, "nome").trim(),
          formacao: campo(form, "formacao").trim(),
          tipo,
          anotacoes: campo(form, "anotacoes"),
          pro_clubs: proClubs,
        });
      }}
    >
      <div className="dialogo-cabecalho">
        <h2>{esquema ? "Dados do plano" : "Novo plano tático"}</h2>
      </div>
      <div className="dialogo-corpo">
        <label>
          <span className="rotulo">Nome do plano</span>
          <input name="nome" type="text" required defaultValue={esquema?.nome ?? ""} />
        </label>
        <div className="dialogo-linha">
          <label className="campo-mono" style={{ flex: "0 0 122px" }}>
            <span className="rotulo">Formação</span>
            <input name="formacao" type="text" required placeholder="4-3-3" defaultValue={esquema?.formacao ?? "4-3-3"} />
          </label>
          <div style={{ flex: "1 1 auto" }}>
            <span className="rotulo">Tipo</span>
            <div className="segmento">
              {TIPOS.map(([valor, rotulo]) => (
                <button key={valor} type="button" className={tipo === valor ? "ativo" : ""} onClick={() => setTipo(valor)}>
                  {rotulo}
                </button>
              ))}
            </div>
          </div>
        </div>
        <label>
          <span className="rotulo">Anotações</span>
          <textarea name="anotacoes" rows={4} defaultValue={esquema?.anotacoes ?? ""}></textarea>
        </label>
        <button
          type="button"
          className={"alternador" + (proClubs ? " alternador-ligado" : "")}
          role="switch"
          aria-checked={proClubs}
          onClick={() => setProClubs((v) => !v)}
        >
          <span className="alternador-trilho">
            <span className="alternador-pino"></span>
          </span>
          <span className="alternador-texto">
            <span className="alternador-titulo">Pro Clubs</span>
            <span className="alternador-nota">Libera o arquétipo de cada jogador.</span>
          </span>
        </button>
        <p className="mensagem erro">{erro}</p>
      </div>
      <div className="dialogo-acoes">
        <button className="btn" type="button" onClick={aoFechar}>
          Cancelar
        </button>
        <button className="btn btn-primario" type="submit">
          {esquema ? "Salvar dados" : "Criar"}
        </button>
      </div>
    </form>
  );
}

export function DialogoConta({
  aberto,
  email,
  plano,
  erro,
  aoFechar,
  aoTrocarSenha,
}: {
  aberto: boolean;
  email: string;
  plano: string;
  erro: string;
  aoFechar: () => void;
  aoTrocarSenha: (atual: string, nova: string) => void;
}) {
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} className="dialogo dialogo-estreito">
      {aberto && (
        <form
          method="dialog"
          onSubmit={(ev) => {
            ev.preventDefault();
            aoTrocarSenha(campo(ev.currentTarget, "atual"), campo(ev.currentTarget, "nova"));
          }}
        >
          <div className="dialogo-cabecalho">
            <h2>Sua conta</h2>
            <p className="dialogo-nota">
              {email} · plano {plano}
            </p>
          </div>
          <div className="dialogo-corpo">
            <label>
              <span className="rotulo">Senha atual</span>
              <input name="atual" type="password" autoComplete="current-password" required />
            </label>
            <label>
              <span className="rotulo">Senha nova</span>
              <input name="nova" type="password" autoComplete="new-password" minLength={8} required />
            </label>
            <p className="mensagem">A senha nova precisa ter pelo menos 8 caracteres.</p>
            <p className="mensagem erro">{erro}</p>
          </div>
          <div className="dialogo-acoes">
            <button className="btn" type="button" onClick={aoFechar}>
              Cancelar
            </button>
            <button className="btn btn-primario" type="submit">
              Trocar senha
            </button>
          </div>
        </form>
      )}
    </Dialogo>
  );
}

/** Cada situação sugere um nome e explica onde o time cai no campo. */
const SITUACOES_UI: { valor: Situacao; rotulo: string; nome: string; nota: string }[] = [
  {
    valor: "escanteio_e",
    rotulo: "Escanteio esquerdo",
    nome: "Escanteio E",
    nota: "Time no ataque, bola no canto de cima. Sem adversário em campo.",
  },
  {
    valor: "escanteio_d",
    rotulo: "Escanteio direito",
    nome: "Escanteio D",
    nota: "Time no ataque, bola no canto de baixo. Sem adversário em campo.",
  },
  {
    valor: "personalizada",
    rotulo: "Personalizada",
    nome: "",
    nota: "Cópia do Padrão como ele está: times, bola e marcações.",
  },
];

export function DialogoVariacao({
  aberto,
  erro,
  aoFechar,
  aoCriar,
}: {
  aberto: boolean;
  erro: string;
  aoFechar: () => void;
  aoCriar: (nome: string, situacao: Situacao) => void;
}) {
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} className="dialogo dialogo-estreito">
      {aberto && <FormVariacao erro={erro} aoFechar={aoFechar} aoCriar={aoCriar} />}
    </Dialogo>
  );
}

function FormVariacao({
  erro,
  aoFechar,
  aoCriar,
}: {
  erro: string;
  aoFechar: () => void;
  aoCriar: (nome: string, situacao: Situacao) => void;
}) {
  const [situacao, setSituacao] = useState<Situacao>("escanteio_e");
  const escolhida = SITUACOES_UI.find((s) => s.valor === situacao)!;
  return (
    <form
      method="dialog"
      onSubmit={(ev) => {
        ev.preventDefault();
        aoCriar(campo(ev.currentTarget, "nome").trim(), situacao);
      }}
    >
      <div className="dialogo-cabecalho">
        <h2>Nova variação</h2>
        <p className="dialogo-nota">A situação posiciona os times; depois tudo fica editável.</p>
      </div>
      <div className="dialogo-corpo">
        <div>
          <span className="rotulo">Situação</span>
          <div className="situacoes" role="radiogroup" aria-label="Situação">
            {SITUACOES_UI.map((s) => (
              <button
                key={s.valor}
                type="button"
                role="radio"
                aria-checked={situacao === s.valor}
                className={"situacao" + (situacao === s.valor ? " situacao-ativa" : "")}
                onClick={() => setSituacao(s.valor)}
              >
                <MiniCampo situacao={s.valor} />
                <span className="situacao-rotulo">{s.rotulo}</span>
              </button>
            ))}
          </div>
          <p className="dialogo-nota">{escolhida.nota}</p>
        </div>
        {/* Remontado a cada troca: o nome sugerido acompanha a situação escolhida. */}
        <label key={situacao}>
          <span className="rotulo">Nome</span>
          <input name="nome" type="text" required defaultValue={escolhida.nome} placeholder="Pressão alta" />
        </label>
        <p className="mensagem erro">{erro}</p>
      </div>
      <div className="dialogo-acoes">
        <button className="btn" type="button" onClick={aoFechar}>
          Cancelar
        </button>
        <button className="btn btn-primario" type="submit">
          Criar
        </button>
      </div>
    </form>
  );
}

/** Miniatura do campo com a marca de onde a bola sai, para a situação se reconhecer de relance. */
function MiniCampo({ situacao }: { situacao: Situacao }) {
  const canto = situacao === "escanteio_e" ? { x: 40, y: 3 } : { x: 40, y: 25 };
  return (
    <svg className="mini-campo" viewBox="0 0 44 28" aria-hidden="true">
      <rect x="0.6" y="0.6" width="42.8" height="26.8" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      <path d="M22 1v26" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      <path d="M34 8.5h9.4M34 8.5v11M34 19.5h9.4" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.45" />
      {situacao === "personalizada" ? (
        <g fill="currentColor" opacity="0.75">
          <circle cx="12" cy="14" r="2" />
          <circle cx="32" cy="14" r="2" />
        </g>
      ) : (
        <circle cx={canto.x} cy={canto.y} r="2.4" fill="var(--casa)" />
      )}
    </svg>
  );
}

/** Texto da nota tática, no lugar do `prompt` do navegador. */
export function DialogoNota({
  aberto,
  aoFechar,
  aoCriar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  aoCriar: (texto: string) => void;
}) {
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} className="dialogo dialogo-estreito">
      {aberto && (
        <form
          method="dialog"
          onSubmit={(ev) => {
            ev.preventDefault();
            const texto = campo(ev.currentTarget, "texto").trim();
            if (texto) aoCriar(texto);
            else aoFechar();
          }}
        >
          <div className="dialogo-cabecalho">
            <h2>Nota tática</h2>
          </div>
          <div className="dialogo-corpo">
            <label>
              <span className="rotulo">Texto</span>
              <input name="texto" type="text" maxLength={40} required autoFocus defaultValue="Nota" />
            </label>
          </div>
          <div className="dialogo-acoes">
            <button className="btn" type="button" onClick={aoFechar}>
              Cancelar
            </button>
            <button className="btn btn-primario" type="submit">
              Criar
            </button>
          </div>
        </form>
      )}
    </Dialogo>
  );
}

/** Confirmação dentro da página: o `confirm` do navegador trava a aba e destoa da interface. */
export function DialogoConfirmacao({
  pedido,
  aoFechar,
}: {
  pedido: Confirmacao | null;
  aoFechar: () => void;
}) {
  return (
    <Dialogo aberto={pedido !== null} aoFechar={aoFechar} className="dialogo dialogo-estreito">
      {pedido && (
        <>
          <div className="dialogo-cabecalho">
            <h2>{pedido.titulo}</h2>
            {pedido.nota && <p className="dialogo-nota">{pedido.nota}</p>}
          </div>
          <div className="dialogo-acoes">
            <button className="btn" type="button" onClick={aoFechar}>
              {pedido.cancelar ?? "Cancelar"}
            </button>
            <button
              className={"btn " + (pedido.perigo ? "btn-perigo" : "btn-primario")}
              type="button"
              autoFocus
              onClick={() => {
                aoFechar();
                pedido.aoConfirmar();
              }}
            >
              {pedido.confirmar}
            </button>
          </div>
        </>
      )}
    </Dialogo>
  );
}
