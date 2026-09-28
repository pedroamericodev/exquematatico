import { useEffect, useEffectEvent, useState } from "react";
import { limitador, useCanal, useEnviarCursor } from "@/components/transmissao/canal";
import Cursores from "@/components/transmissao/Cursores";
import { apiTransmissao } from "@/lib/api";
import type { Variacao } from "@/lib/quadro/estado";
import type { Edicao } from "@/lib/transmissao";
import Menu from "./Menu";

// Arrastar uma ficha gera dezenas de alterações por segundo; quem assiste recebe até 12.
const INTERVALO_CENA_MS = 80;

type Link = "assistir" | "editar";
type Tokens = Record<Link, string>;

/**
 * Transmissão do dono: abre os links, publica a variação na tela, mostra os cursores de quem
 * assiste e aplica o que chega do link de editar.
 */
export function useTransmissao({
  plano,
  variacao,
  animando,
  alvo,
  aplicarEdicao,
  campoRef,
  avisar,
  falhar,
}: {
  plano: string | null;
  variacao: Variacao | null;
  animando: boolean;
  /** Identifica o quadro em edição (variação e etapa, ou a reprodução); mudou, a cena ganha outro número. */
  alvo: string;
  /** Aplica a cena alterada por um visitante; false quando o dono não pode aceitar agora. */
  aplicarEdicao: (variacao: Edicao["variacao"]) => boolean;
  campoRef: React.RefObject<HTMLDivElement | null>;
  avisar: (texto: string) => void;
  falhar: (e: unknown) => void;
}) {
  const [tokens, setTokens] = useState<Tokens | null>(null);
  const token = tokens?.assistir ?? null;
  const canal = useCanal(token ? "/api/transmissao/eventos" : null);
  const [quadro, setQuadro] = useState({ alvo, numero: 0 });
  if (quadro.alvo !== alvo) setQuadro({ alvo, numero: quadro.numero + 1 });
  // Sessão encerrada no servidor (reinício, outra aba que transmitiu) chega pelo canal.
  const ativa = token !== null && !canal.encerrada;
  useEnviarCursor(ativa ? token : null, canal.eu, campoRef);

  const [publicar] = useState(() =>
    limitador(INTERVALO_CENA_MS, (cena: unknown) => {
      apiTransmissao.publicar(cena).catch(() => {
        // Estado inválido no meio de uma edição (papel vazio, por exemplo) é recusado; a próxima
        // alteração válida publica de novo.
      });
    }),
  );

  useEffect(() => {
    if (ativa) publicar(plano && variacao ? { plano, variacao, animando, quadro: quadro.numero } : null);
  }, [ativa, plano, variacao, animando, quadro.numero, publicar]);

  const receber = useEffectEvent((edicao: Edicao) => {
    if (edicao.quadro === quadro.numero && aplicarEdicao(edicao.variacao)) return;
    // Recusada: quem editou volta a ver a cena como ela está.
    publicar(plano && variacao ? { plano, variacao, animando, quadro: quadro.numero } : null);
  });

  useEffect(() => {
    if (canal.edicao) receber(canal.edicao);
  }, [canal.edicao]);

  async function copiar(link: Link, lista = tokens) {
    if (!lista) return;
    const url = `${location.origin}/v/${lista[link]}`;
    try {
      await navigator.clipboard.writeText(url);
      avisar(link === "editar" ? "Link copiado. Quem abrir pode editar o campo." : "Link copiado. Quem abrir só assiste.");
    } catch {
      prompt("Link da transmissão:", url);
    }
  }

  async function iniciar(link: Link) {
    try {
      const { token: assistir, edicao: editar } = await apiTransmissao.iniciar();
      const novos = { assistir, editar };
      setTokens(novos);
      await copiar(link, novos);
    } catch (e) {
      falhar(e);
    }
  }

  async function parar() {
    setTokens(null);
    try {
      await apiTransmissao.encerrar();
    } catch (e) {
      falhar(e);
    }
  }

  return {
    ativa,
    pessoas: canal.pessoas.filter((p) => !p.dono),
    iniciar,
    parar,
    copiar,
    sobreposicao: ativa ? <Cursores pessoas={canal.pessoas} cursores={canal.cursores} euId={canal.eu?.id} /> : null,
  };
}

const OPCOES: { link: Link; rotulo: string; extra: string }[] = [
  { link: "assistir", rotulo: "Link para assistir", extra: "só vê" },
  { link: "editar", rotulo: "Link para editar", extra: "mexe no campo" },
];

export function ControleTransmissao({ transmissao: t }: { transmissao: ReturnType<typeof useTransmissao> }) {
  if (!t.ativa) {
    return (
      <Menu
        borda="direita"
        itens={OPCOES.map((o) => ({ rotulo: o.rotulo, extra: o.extra, aoEscolher: () => t.iniciar(o.link) }))}
        gatilho={({ aberto, alternar }) => (
          <button
            className="btn btn-primario"
            type="button"
            aria-haspopup="menu"
            aria-expanded={aberto}
            onClick={alternar}
            title="Gera um link para acompanhar o quadro ao vivo: só assistindo ou editando junto"
          >
            Transmitir
          </button>
        )}
      />
    );
  }
  const n = t.pessoas.length;
  return (
    <>
      <span className="ao-vivo" title={t.pessoas.map((p) => p.nome).join(", ") || "Ninguém assistindo ainda"}>
        Ao vivo · {n} {n === 1 ? "pessoa" : "pessoas"}
      </span>
      <Menu
        borda="direita"
        itens={OPCOES.map((o) => ({ rotulo: o.rotulo, extra: o.extra, aoEscolher: () => t.copiar(o.link) }))}
        gatilho={({ aberto, alternar }) => (
          <button className="btn btn-fantasma" type="button" aria-haspopup="menu" aria-expanded={aberto} onClick={alternar}>
            Copiar link
          </button>
        )}
      />
      <button className="btn" type="button" onClick={t.parar}>
        Parar
      </button>
    </>
  );
}
