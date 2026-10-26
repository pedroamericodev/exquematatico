"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { api as apiRemota, SessaoExpirada } from "@/lib/api";
import { criarApiLocal } from "@/lib/api-local";
import { dentroDoGramado, fixar, geometriaDo, percentualDoPonteiro, type Ponto } from "@/lib/campo";
import type { Esquema } from "@/lib/esquemas";
import {
  ehMarcacao,
  ehTime,
  esquemaAtual,
  jogadorSelecionado,
  estadoInicial,
  MAX_EM_CAMPO,
  reducer,
  type Camada,
  type Estado,
  type Ferramenta,
  type Jogador,
  type Time,
  type Variacao,
} from "@/lib/quadro/estado";
import { gerarTime } from "@/lib/formacao";
import { etapasDe } from "@/lib/quadro/etapas";
import type { Situacao } from "@/lib/situacoes";
import Marca from "../Marca";
import Cabecalho, { type AcaoPlano } from "./Cabecalho";
import Campo, { SEM_ACOES, type AcoesCampo } from "./Campo";
import {
  DialogoConfirmacao,
  DialogoConta,
  DialogoEsquema,
  DialogoNota,
  DialogoVariacao,
  type Confirmacao,
  type DadosEsquema,
} from "./Dialogos";
import FichaPopover, { type AcoesFicha } from "./FichaPopover";
import Inspector, { type AcoesInspector } from "./Inspector";
import Menu from "./Menu";
import Rail from "./Rail";
import Reproducao, { type Velocidade } from "./Reproducao";
import { ControleTransmissao, useTransmissao } from "./Transmissao";

const ATALHOS: Record<string, Ferramenta> = { v: "select", b: "bola", m: "mov", p: "passe", d: "livre", z: "zona", t: "texto" };
// A 1×, cada etapa fica na tela por PASSO_MS e o deslize (--deslize, styles.css) leva 0,9 s dele.
const PASSO_MS = 1300;
const DESLIZE_MS = 900;
const PAUSA_FINAL_MS = 1000;

type Foco = { esquemaId: number | null; variacaoId: number | null };

function deslocamento(ev: React.KeyboardEvent | KeyboardEvent) {
  const passo = ev.shiftKey ? 4 : 1;
  return {
    dx: ev.key === "ArrowLeft" ? -passo : ev.key === "ArrowRight" ? passo : 0,
    dy: ev.key === "ArrowUp" ? -passo : ev.key === "ArrowDown" ? passo : 0,
  };
}

const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Conta free: o quadro roda sobre uma API local em memória e nada vai ao servidor.
// Local (deploy sem banco): a mesma API local, gravando no localStorage, e sem conta.
export default function Quadro({
  plano,
  papel,
  email,
}: {
  plano: "free" | "premium" | "local";
  papel: "usuario" | "owner";
  email: string;
}) {
  const router = useRouter();
  // No render do servidor não há localStorage; a API daqui é descartada e a hidratação cria a dela.
  const [api] = useState(() =>
    plano === "premium"
      ? apiRemota
      : criarApiLocal(plano === "local" && typeof window !== "undefined" ? localStorage : undefined),
  );
  const [estado, dispatch] = useReducer(reducer, estadoInicial);
  const estadoRef = useRef(estado);
  const campoRef = useRef<HTMLDivElement>(null);
  const ocupadoRef = useRef(false);
  const cargaAtual = useRef(0);
  const timerToast = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [bloqueado, setBloqueado] = useState(false);
  const [toast, setToast] = useState({ texto: "", visivel: false });
  const [dialogoEsquema, setDialogoEsquema] = useState({ aberto: false, esquema: null as Esquema | null, erro: "" });
  const [dialogoVariacao, setDialogoVariacao] = useState({ aberto: false, erro: "" });
  const [dialogoConta, setDialogoConta] = useState({ aberto: false, erro: "" });
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null);
  /** Ponto do campo onde a nota vai nascer; null com o diálogo fechado. */
  const [dialogoNota, setDialogoNota] = useState<Ponto | null>(null);
  /** Etapa tocando na reprodução da jogada; null fora dela. */
  const [reproducao, setReproducao] = useState<number | null>(null);
  const [pausado, setPausado] = useState(false);
  const [velocidade, setVelocidade] = useState<Velocidade>(1);

  // Listeners da window leem o estado por aqui; o layout effect roda antes do próximo evento.
  useLayoutEffect(() => {
    estadoRef.current = estado;
  });

  useEffect(() => {
    document.body.classList.toggle("ocupado", bloqueado);
  }, [bloqueado]);

  const esquema = esquemaAtual(estado);
  // Na reprodução o campo mostra a etapa que toca, sem seleção nem gesto em curso.
  const tocando = reproducao !== null && estado.variacao ? Math.min(reproducao, estado.quadros.length - 1) : null;
  const exibido: Estado =
    tocando === null
      ? estado
      : {
          ...estado,
          variacao: { ...estado.variacao!, ...estado.quadros[tocando] },
          selecao: null,
          arrasto: null,
          desenho: null,
          ancora: null,
          ferramenta: "select",
        };
  // A etapa inicial entra sem deslize: o campo pula para ela e só as seguintes animam.
  const animando = tocando !== null && tocando > 0;
  const transmissao = useTransmissao({
    plano: esquema?.nome ?? null,
    variacao: exibido.variacao,
    animando,
    alvo: tocando === null ? `${estado.esquemaId}:${estado.variacaoId}:${estado.etapa}` : "reproducao",
    // Chamada de dentro de um effect event: `estado` aqui é sempre o da última renderização.
    aplicarEdicao(edicao) {
      const e = estado;
      // Gesto do dono em curso tem prioridade; a cena republicada desfaz a edição de quem mandou.
      if (!e.variacao || e.arrasto || e.desenho) return false;
      dispatch({
        tipo: "alterar",
        mutar: (v) => {
          Object.assign(v, { ...edicao, bola: edicao.bola ?? v.bola });
          const s = e.selecao;
          if (s && s.camada !== "bola" && !v[s.camada][s.indice]) return { selecao: null };
        },
      });
      return true;
    },
    campoRef,
    avisar: mostrarToast,
    falhar: (e) => falhou(e, mostrarToast),
  });

  function mostrarToast(texto: string) {
    setToast({ texto, visivel: true });
    clearTimeout(timerToast.current);
    timerToast.current = setTimeout(() => setToast((t) => ({ ...t, visivel: false })), 2000);
  }

  function falhou(e: unknown, mostrar: (mensagem: string) => void) {
    if (e instanceof SessaoExpirada) router.replace("/login");
    else mostrar(mensagemDe(e));
  }

  /**
   * Roda `seguir` direto quando não há alteração pendente; senão pede confirmação primeiro.
   * O `confirm` do navegador travava a aba e destoava do resto da interface.
   */
  function comDescarte(seguir: () => void) {
    if (!estado.sujo) {
      seguir();
      return;
    }
    setConfirmacao({
      titulo: "Descartar alterações?",
      nota: "Esta variação tem alterações não salvas.",
      confirmar: "Descartar",
      cancelar: "Continuar editando",
      perigo: true,
      aoConfirmar: seguir,
    });
  }

  // Só a carga mais recente escreve no estado: respostas fora de ordem são descartadas.
  const carregar = useCallback(
    async (opcoes: { preservarSujo?: boolean; foco?: Foco; limparHistorico?: boolean } = {}) => {
      const carga = ++cargaAtual.current;
      let recebidos: Esquema[];
      try {
        recebidos = await api.listarEsquemas("");
      } catch (e) {
        if (e instanceof SessaoExpirada) router.replace("/login");
        else if (carga === cargaAtual.current) dispatch({ tipo: "falhaCarga", mensagem: mensagemDe(e) });
        return;
      }
      if (carga !== cargaAtual.current) return;
      dispatch({
        tipo: "carregado",
        esquemas: recebidos,
        preservarSujo: opcoes.preservarSujo ?? false,
        foco: opcoes.foco,
        limparHistorico: opcoes.limparHistorico,
      });
    },
    [router, api],
  );

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function executar(acao: () => Promise<Foco | void>, aoTerminar?: () => void, preservarSujo = false) {
    if (ocupadoRef.current) return;
    ocupadoRef.current = true;
    setBloqueado(true);
    try {
      const foco = await acao();
      await carregar({ preservarSujo, foco: foco ?? undefined });
      aoTerminar?.();
    } catch (e) {
      falhou(e, mostrarToast);
    } finally {
      ocupadoRef.current = false;
      setBloqueado(false);
    }
  }

  /* ---------- lista ---------- */

  function selecionarEsquema(id: number) {
    if (id === estado.esquemaId) {
      dispatch({ tipo: "selecionarEsquema", id });
      return;
    }
    comDescarte(() => dispatch({ tipo: "selecionarEsquema", id }));
  }

  function selecionarVariacao(id: number) {
    if (id === estado.variacaoId) return;
    comDescarte(() => dispatch({ tipo: "selecionarVariacao", id }));
  }

  function excluirVariacao(dono: Esquema, v: Variacao) {
    const ehAtual = v.id === estado.variacaoId;
    const excluir = () =>
      setConfirmacao({
        titulo: `Excluir a variação "${v.nome}"?`,
        nota: "A variação e as etapas dela somem.",
        confirmar: "Excluir",
        perigo: true,
        aoConfirmar: () =>
          executar(
            async () => {
              await api.excluirVariacao(dono.id, v.id);
            },
            undefined,
            !ehAtual,
          ),
      });
    if (ehAtual) comDescarte(excluir);
    else excluir();
  }

  function abrirDialogoVariacao() {
    comDescarte(() => setDialogoVariacao({ aberto: true, erro: "" }));
  }

  /* ---------- persistência ---------- */

  function salvarVariacao() {
    const v = estado.variacao;
    if (!v || !estado.sujo) return;
    const { esquemaId, variacaoId, quadros } = estado;
    // O início vai nos campos de sempre, qualquer que seja a etapa na tela; o resto, em `etapas`.
    const inicio = quadros[0];
    executar(
      async () => {
        await api.atualizarVariacao(esquemaId!, variacaoId!, {
          chave: v.chave,
          nome: v.nome,
          casa: inicio.casa,
          visitante: inicio.visitante,
          bola: inicio.bola,
          desenhos: inicio.desenhos,
          zonas: inicio.zonas,
          anotacoes: inicio.anotacoes,
          etapas: etapasDe(quadros),
        });
      },
      () => mostrarToast("Plano salvo"),
    );
  }

  function recarregarEsquema() {
    if (!estado.esquemaId || ocupadoRef.current) return;
    comDescarte(async () => {
      if (!estado.esquemaId || ocupadoRef.current) return;
      ocupadoRef.current = true;
      try {
        dispatch({ tipo: "recarregado", esquema: await api.obterEsquema(estado.esquemaId) });
        mostrarToast("Estado recarregado");
      } catch (e) {
        falhou(e, mostrarToast);
      } finally {
        ocupadoRef.current = false;
      }
    });
  }

  function abrirDialogoEsquema(alvo: Esquema | null) {
    setDialogoEsquema({ aberto: true, esquema: alvo, erro: "" });
  }

  async function salvarEsquema(dados: DadosEsquema) {
    const original = dialogoEsquema.esquema;
    if (original && dados.formacao !== original.formacao) {
      setConfirmacao({
        titulo: "Trocar a formação?",
        nota: `De ${original.formacao} para ${dados.formacao}. Os dois times são reposicionados em todas as variações.`,
        confirmar: "Trocar",
        perigo: true,
        aoConfirmar: () => gravarEsquema(dados, original),
      });
      return;
    }
    await gravarEsquema(dados, original);
  }

  // `original` vem por parâmetro: a confirmação roda depois, e aí o diálogo já pode ter fechado.
  async function gravarEsquema(dados: DadosEsquema, original: Esquema | null) {
    if (ocupadoRef.current) return;
    ocupadoRef.current = true;
    try {
      const salvo = original ? await api.atualizarEsquema(original.id, dados) : await api.criarEsquema(dados);
      setDialogoEsquema((d) => ({ ...d, aberto: false }));
      await carregar({
        foco: { esquemaId: salvo.id, variacaoId: salvo.variacoes[0]?.id ?? null },
        limparHistorico: true,
      });
      mostrarToast(original ? "Dados atualizados" : "Plano criado");
    } catch (e) {
      falhou(e, (erro) => setDialogoEsquema((d) => ({ ...d, erro })));
    } finally {
      ocupadoRef.current = false;
    }
  }

  async function criarVariacao(nome: string, situacao: Situacao) {
    if (ocupadoRef.current) return;
    ocupadoRef.current = true;
    try {
      const salvo = await api.criarVariacao(estado.esquemaId!, { nome, situacao });
      setDialogoVariacao((d) => ({ ...d, aberto: false }));
      await carregar({
        foco: { esquemaId: salvo.id, variacaoId: salvo.variacoes[salvo.variacoes.length - 1].id },
        limparHistorico: true,
      });
      mostrarToast("Variação criada");
    } catch (e) {
      falhou(e, (erro) => setDialogoVariacao((d) => ({ ...d, erro })));
    } finally {
      ocupadoRef.current = false;
    }
  }

  function acaoPlano(acao: AcaoPlano) {
    if (acao === "recarregar") {
      recarregarEsquema();
      return;
    }
    const id = estado.esquemaId!;
    comDescarte(() => {
      if (acao === "editar") abrirDialogoEsquema(esquema);
      if (acao === "duplicar") {
        executar(
          async () => {
            const copia = await api.duplicarEsquema(id);
            return { esquemaId: copia.id, variacaoId: copia.variacoes[0]?.id ?? null };
          },
          () => mostrarToast("Plano duplicado"),
        );
      }
      if (acao === "excluir" && esquema) {
        setConfirmacao({
          titulo: `Excluir o plano "${esquema.nome}"?`,
          nota: "O plano e todas as variações dele somem.",
          confirmar: "Excluir",
          perigo: true,
          aoConfirmar: () =>
            executar(
              async () => {
                await api.excluirEsquema(id);
                return { esquemaId: null, variacaoId: null };
              },
              () => mostrarToast("Plano excluído"),
            ),
        });
      }
    });
  }

  async function trocarSenha(atual: string, nova: string) {
    if (ocupadoRef.current) return;
    ocupadoRef.current = true;
    try {
      await apiRemota.trocarSenha(atual, nova);
      setDialogoConta({ aberto: false, erro: "" });
      mostrarToast("Senha alterada");
    } catch (e) {
      falhou(e, (erro) => setDialogoConta((d) => ({ ...d, erro })));
    } finally {
      ocupadoRef.current = false;
    }
  }

  function sair() {
    comDescarte(async () => {
      await apiRemota.sair();
      router.replace("/login");
    });
  }

  /* ---------- campo ---------- */

  const ponteiro = (ev: React.PointerEvent) => percentualDoPonteiro(campoRef.current!, ev);

  function iniciarArrasto(ev: React.PointerEvent, camada: Camada, indice: number, extra = {}) {
    ev.stopPropagation();
    if (estado.ferramenta !== "select") return;
    ev.preventDefault();
    dispatch({ tipo: "iniciarArrasto", arrasto: { camada, indice, ...extra }, selecionar: true });
  }

  const acoesCampo: AcoesCampo = {
    pressionarCampo(ev) {
      const ferramenta = estado.ferramenta;
      if (ferramenta === "select") {
        dispatch({ tipo: "limparSelecao" });
        return;
      }
      const p = ponteiro(ev);
      if (ferramenta === "bola") {
        dispatch({ tipo: "posicionarBola", p });
        return;
      }
      if (ferramenta === "texto") {
        // O ponto do clique fica guardado: o texto vem do diálogo, não de um prompt bloqueante.
        setDialogoNota(p);
        return;
      }
      ev.preventDefault();
      dispatch({ tipo: "iniciarDesenho", p, geo: geometriaDo(campoRef.current!) });
    },
    pressionarFicha: (ev, time, indice) => iniciarArrasto(ev, time, indice),
    pressionarBola: (ev) => iniciarArrasto(ev, "bola", 0),
    pressionarNota(ev, indice) {
      const a = estado.variacao!.anotacoes[indice];
      const p = ponteiro(ev);
      iniciarArrasto(ev, "anotacoes", indice, { dx: p.x - a.x, dy: p.y - a.y });
    },
    pressionarMarcacao(ev, camada, indice) {
      const p = ponteiro(ev);
      const v = estado.variacao!;
      const base =
        camada === "desenhos"
          ? { x: v.desenhos[indice].x1, y: v.desenhos[indice].y1 }
          : camada === "zonas"
            ? v.zonas[indice]
            : v.anotacoes[indice];
      iniciarArrasto(ev, camada, indice, { sub: "mover", dx: p.x - base.x, dy: p.y - base.y });
    },
    pressionarAlca(ev, sub) {
      ev.stopPropagation();
      ev.preventDefault();
      dispatch({ tipo: "iniciarArrasto", arrasto: { ...estado.selecao!, sub }, selecionar: false });
    },
    teclaFicha(ev, time, indice) {
      const { dx, dy } = deslocamento(ev);
      if (dx || dy) {
        ev.preventDefault();
        const j = estado.variacao![time][indice];
        const limitado = dentroDoGramado(j.x! + dx, j.y! + dy);
        dispatch({
          tipo: "alterar",
          mutar: (v) => {
            v[time][indice].x = fixar(limitado.x);
            v[time][indice].y = fixar(limitado.y);
            return { selecao: { camada: time, indice } };
          },
        });
        return;
      }
      acoesCampo.selecionarPorTecla(ev, time, indice);
    },
    teclaBola(ev) {
      const { dx, dy } = deslocamento(ev);
      if (!dx && !dy) {
        acoesCampo.selecionarPorTecla(ev, "bola", 0);
        return;
      }
      ev.preventDefault();
      const b = estado.variacao!.bola;
      const limitado = dentroDoGramado(b.x + dx, b.y + dy);
      dispatch({
        tipo: "alterar",
        mutar: (v) => {
          v.bola = { x: fixar(limitado.x), y: fixar(limitado.y) };
        },
      });
    },
    selecionarPorTecla(ev, camada, indice) {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      ev.preventDefault();
      dispatch({ tipo: "selecionar", camada, indice });
    },
  };

  /* ---------- jogada ---------- */

  useEffect(() => {
    if (reproducao === null || pausado) return;
    const ultima = estado.quadros.length - 1;
    const timer = setTimeout(
      () => setReproducao(reproducao < ultima ? reproducao + 1 : null),
      (reproducao < ultima ? PASSO_MS : PAUSA_FINAL_MS) / velocidade,
    );
    return () => clearTimeout(timer);
  }, [reproducao, pausado, velocidade, estado.quadros.length]);

  function iniciarReproducao(etapa: number) {
    // Sem seleção nem desenho pela metade: o que tocar é só a jogada.
    dispatch({ tipo: "cancelar" });
    setPausado(false);
    setReproducao(etapa);
  }

  function alternarReproducao() {
    if (reproducao === null) iniciarReproducao(0);
    else setPausado((p) => !p);
  }

  /** Linha do tempo: tocando, salta para a etapa; parado, troca a etapa em edição. */
  function irNaLinhaDoTempo(indice: number) {
    if (reproducao !== null) setReproducao(indice);
    else dispatch({ tipo: "irParaEtapa", indice });
  }

  function excluirEtapa() {
    setConfirmacao({
      titulo: `Excluir a etapa ${estado.etapa}?`,
      nota: "As posições e marcações dela somem da jogada.",
      confirmar: "Excluir",
      perigo: true,
      aoConfirmar: () => dispatch({ tipo: "excluirEtapa" }),
    });
  }

  /* ---------- inspector ---------- */

  const alterar = (mutar: (v: Variacao) => void) => dispatch({ tipo: "alterar", mutar });

  const acoesInspector: AcoesInspector = {
    alterar: (mutar) => dispatch({ tipo: "alterar", mutar }),
    selecionar: (camada, indice) => dispatch({ tipo: "selecionar", camada, indice }),
    toast: mostrarToast,
    aoBanco(time, indice) {
      alterar((v) => {
        Object.assign(v[time][indice], { em_campo: false, x: null, y: null });
      });
    },
    escalar(time, indice) {
      if (estado.variacao![time].filter((j) => j.em_campo).length >= MAX_EM_CAMPO) {
        mostrarToast(`O time já tem ${MAX_EM_CAMPO} em campo.`);
        return;
      }
      alterar((v) => {
        Object.assign(v[time][indice], { em_campo: true, x: time === "casa" ? 30 : 70, y: 50 });
      });
    },
    escalarBanco(time: Time) {
      const elenco = estado.variacao![time];
      const vagas = MAX_EM_CAMPO - elenco.filter((j) => j.em_campo).length;
      if (vagas <= 0) {
        mostrarToast(`O time já tem ${MAX_EM_CAMPO} em campo.`);
        return;
      }
      const reservas = elenco.map((j, i) => ({ j, i })).filter((r) => !r.j.em_campo);
      if (!reservas.length) return;
      const entram = reservas.slice(0, vagas);
      alterar((v) => {
        entram.forEach(({ i }, ordem) => {
          const linha = Math.floor(ordem / 4);
          Object.assign(v[time][i], {
            em_campo: true,
            x: time === "casa" ? 26 + linha * 8 : 74 - linha * 8,
            y: 22 + (ordem % 4) * 18,
          });
        });
      });
      if (entram.length < reservas.length) {
        mostrarToast(`Entraram ${entram.length}; o time chegou a ${MAX_EM_CAMPO} em campo.`);
      }
    },
    adicionarJogador(time: Time) {
      const usados = new Set(estado.variacao![time].map((j) => j.numero));
      let numero = 1;
      while (usados.has(numero) && numero < 99) numero += 1;
      if (usados.has(numero)) {
        mostrarToast("Não há número livre entre 1 e 99 neste time.");
        return;
      }
      alterar((v) => {
        v[time].push({ numero, papel: "RES", arquetipo: null, nome: null, em_campo: false, x: null, y: null });
      });
      mostrarToast("Jogador no banco");
    },
    removerMarcacao: () => dispatch({ tipo: "removerMarcacao" }),
    abrir: (aba) =>
      dispatch({ tipo: "definir", valores: { aba, inspectorAberto: true, inspectorFixado: true } }),
    mostrarAba: (aba) => dispatch({ tipo: "definir", valores: { aba } }),
    fechar: () => dispatch({ tipo: "definir", valores: { inspectorAberto: false, inspectorFixado: false } }),
  };

  /**
   * Adversário inteiro em campo ou fora dele, num clique. O time é reposicionado na formação
   * do plano, espelhada; quem não cabe entre os onze fica no banco.
   */
  function adversarioEmMassa(acao: "todos" | "nenhum") {
    if (acao === "nenhum") {
      alterar((v) => {
        for (const j of v.visitante) Object.assign(j, { em_campo: false, x: null, y: null });
        return { selecao: null };
      });
      return;
    }
    const posicoes = gerarTime(esquema!.formacao, true);
    alterar((v) => {
      v.visitante.forEach((j, i) => {
        const alvo = posicoes[i];
        if (alvo) Object.assign(j, { em_campo: true, x: alvo.x, y: alvo.y });
        else Object.assign(j, { em_campo: false, x: null, y: null });
      });
      // Time vazio ou incompleto: completa com a formação, para o campo ficar cheio num clique.
      for (let i = v.visitante.length; i < posicoes.length; i += 1) {
        const alvo = posicoes[i];
        v.visitante.push({
          numero: alvo.numero,
          papel: alvo.papel,
          arquetipo: null,
          nome: null,
          em_campo: true,
          x: alvo.x,
          y: alvo.y,
        });
      }
    });
  }

  /** Edição do jogador direto na ficha: cada ação mexe só no jogador aberto. */
  function acoesDaFicha(time: Time, indice: number): AcoesFicha {
    return {
      definirArquetipo: (valor) =>
        alterar((v) => {
          v[time][indice].arquetipo = valor;
        }),
      definirNumero(valor) {
        const jogador = estado.variacao![time][indice];
        if (!Number.isInteger(valor) || valor < 1 || valor > 99) {
          mostrarToast("O número deve ser um inteiro entre 1 e 99.");
          return;
        }
        if (valor === jogador.numero) return;
        if (estado.variacao![time].some((j, i) => i !== indice && j.numero === valor)) {
          mostrarToast("Já existe um jogador com esse número neste time.");
          return;
        }
        alterar((v) => {
          v[time][indice].numero = valor;
        });
      },
      definirNome(valor) {
        const texto = valor.trim() || null;
        if (texto === (estado.variacao![time][indice].nome ?? null)) return;
        alterar((v) => {
          v[time][indice].nome = texto;
        });
      },
      definirPapel(valor) {
        const texto = valor.trim().toUpperCase();
        if (!texto || texto === estado.variacao![time][indice].papel) return;
        alterar((v) => {
          v[time][indice].papel = texto;
        });
      },
      aoBanco: () =>
        alterar((v) => {
          Object.assign(v[time][indice], { em_campo: false, x: null, y: null });
          return { selecao: null };
        }),
      excluir: () =>
        alterar((v) => {
          v[time].splice(indice, 1);
          return { selecao: null };
        }),
      fechar: () => dispatch({ tipo: "limparSelecao" }),
    };
  }

  function painelDaFicha({ time, indice, jogador }: { time: Time; indice: number; jogador: Jogador }) {
    return (
      <FichaPopover
        // Uma instância por jogador: trocar de ficha fecha o que estava em edição na anterior.
        key={`${time}-${indice}`}
        jogador={jogador}
        time={time}
        proClubs={esquemaAtual(estado)!.pro_clubs}
        lado={jogador.x! > 50 ? "esquerda" : "direita"}
        acoes={acoesDaFicha(time, indice)}
      />
    );
  }

  /** Botões do cabeçalho: abrem o drawer na aba pedida ou fecham se ela já está à vista. */
  function alternarAba(aba: Estado["aba"]) {
    const visivel = estado.inspectorAberto && (estado.selecao || estado.inspectorFixado);
    if (visivel && estado.aba === aba) acoesInspector.fechar();
    else acoesInspector.abrir(aba);
  }

  /* ---------- eventos globais ---------- */

  useEffect(() => {
    // Na window, não no campo: soltar fora do campo precisa encerrar o gesto.
    const mover = (ev: PointerEvent) => {
      const e = estadoRef.current;
      const campo = campoRef.current;
      if (!(e.arrasto || e.desenho) || !campo) return;
      dispatch({ tipo: "moverPonteiro", p: percentualDoPonteiro(campo, ev), geo: geometriaDo(campo) });
    };
    const soltar = () => dispatch({ tipo: "soltar" });

    const tecla = (ev: KeyboardEvent) => {
      // Ficha, bola e marcações tratam as próprias teclas e marcam o evento.
      if (ev.defaultPrevented) return;
      const tag = ((ev.target as HTMLElement).tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      const e = estadoRef.current;

      const meta = ev.metaKey || ev.ctrlKey;
      if (meta && (ev.key === "z" || ev.key === "Z")) {
        ev.preventDefault();
        dispatch({ tipo: "desfazer", direcao: ev.shiftKey ? "refazer" : "desfazer" });
        return;
      }
      if (meta && (ev.key === "y" || ev.key === "Y")) {
        ev.preventDefault();
        dispatch({ tipo: "desfazer", direcao: "refazer" });
        return;
      }
      if (meta) return;

      if (ev.key === "Escape") {
        dispatch({ tipo: "cancelar" });
        return;
      }
      if ((ev.key === "Delete" || ev.key === "Backspace") && e.selecao) {
        if (ehMarcacao(e.selecao.camada)) {
          ev.preventDefault();
          dispatch({ tipo: "removerMarcacao" });
        }
        return;
      }
      if (ev.key.startsWith("Arrow") && e.selecao && ehMarcacao(e.selecao.camada)) {
        ev.preventDefault();
        dispatch({ tipo: "moverMarcacaoTeclado", ...deslocamento(ev) });
        return;
      }
      const alvo = ATALHOS[ev.key.toLowerCase()];
      if (alvo && e.variacao) dispatch({ tipo: "ferramenta", id: alvo });
    };

    const sairDaPagina = (ev: BeforeUnloadEvent) => {
      // Na free a tática inteira some ao sair da página, não só as alterações pendentes.
      const e = estadoRef.current;
      if (e.sujo || (plano === "free" && e.esquemas.length)) ev.preventDefault();
    };

    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
    window.addEventListener("blur", soltar);
    window.addEventListener("keydown", tecla);
    window.addEventListener("beforeunload", sairDaPagina);
    return () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", soltar);
      window.removeEventListener("blur", soltar);
      window.removeEventListener("keydown", tecla);
      window.removeEventListener("beforeunload", sairDaPagina);
    };
  }, [plano]);

  /* ---------- render ---------- */

  let estadoBoard = "Nenhum plano tático ainda.";
  if (estado.erroCarga) estadoBoard = "Não foi possível carregar os planos. Recarregue a página.";
  else if (!estado.carregado) estadoBoard = "Carregando...";
  else if (esquema) estadoBoard = "Este plano não tem variações.";
  const mostrarBoard = !estado.erroCarga && esquema && estado.variacao;
  const selecionado = tocando === null ? jogadorSelecionado(estado) : null;
  const fichaAberta =
    selecionado?.em_campo && estado.selecao && ehTime(estado.selecao.camada)
      ? { time: estado.selecao.camada, indice: estado.selecao.indice, jogador: selecionado }
      : null;
  // Sem plano não há cabeçalho, então o caminho para criar o primeiro fica no próprio vazio.
  const podeCriarPlano = estado.carregado && !estado.erroCarga && !esquema;

  return (
    <>
      <header className="topo">
        <Marca />
        <div className="topo-acoes">
          {plano === "free" && (
            <span className="plano-tag" title="Nada fica salvo: ao recarregar a página, a tática se perde.">
              Conta free
            </span>
          )}
          {plano === "local" && (
            <span className="plano-tag" title="Sem conta: as táticas ficam salvas só neste navegador.">
              Salvo no navegador
            </span>
          )}
          {plano === "premium" && <ControleTransmissao transmissao={transmissao} />}
          {plano !== "local" && (
            <Menu
              borda="direita"
              cabecalho={
                <>
                  <span className="menu-email">{email}</span>
                  <span className="menu-plano">plano {plano}</span>
                </>
              }
              itens={[
                { rotulo: "Conta", aoEscolher: () => setDialogoConta({ aberto: true, erro: "" }) },
                ...(papel === "owner" ? [{ rotulo: "Administração", aoEscolher: () => router.push("/admin") }] : []),
                { rotulo: "Sair", aoEscolher: sair },
              ]}
              gatilho={({ aberto, alternar }) => (
                <button
                  className={"conta-btn" + (aberto ? " conta-btn-aberto" : "")}
                  type="button"
                  title={email}
                  aria-label="Conta"
                  aria-haspopup="menu"
                  aria-expanded={aberto}
                  onClick={alternar}
                >
                  {email.slice(0, 1).toUpperCase()}
                </button>
              )}
            />
          )}
        </div>
      </header>

      <main className="app">
        <section className="palco">
          {mostrarBoard ? (
            <div id="board">
              <Cabecalho
                estado={estado}
                esquema={esquema}
                reproduzindo={reproducao !== null}
                aoSalvar={salvarVariacao}
                aoIrEtapa={(indice) => dispatch({ tipo: "irParaEtapa", indice })}
                aoNovaEtapa={() => dispatch({ tipo: "novaEtapa" })}
                aoExcluirEtapa={excluirEtapa}
                aoAba={alternarAba}
                aoRotulos={(rotulos) => dispatch({ tipo: "definir", valores: { rotulos } })}
                aoSelecionarEsquema={selecionarEsquema}
                aoNovoPlano={() => comDescarte(() => abrirDialogoEsquema(null))}
                aoAcaoPlano={acaoPlano}
                aoSelecionarVariacao={selecionarVariacao}
                aoExcluirVariacao={excluirVariacao}
                aoNovaVariacao={abrirDialogoVariacao}
              />
              <div className="board-corpo">
                <Rail
                  ativa={estado.ferramenta}
                  adversarioEmCampo={estado.variacao!.visitante.filter((j) => j.em_campo).length}
                  aoTrocar={(id) => dispatch({ tipo: "ferramenta", id })}
                  aoAdversario={adversarioEmMassa}
                />
                <div className="workspace" style={{ "--deslize": DESLIZE_MS / velocidade + "ms" } as React.CSSProperties}>
                  <Campo
                    estado={exibido}
                    campoRef={campoRef}
                    acoes={tocando === null ? acoesCampo : SEM_ACOES}
                    sobreposicao={transmissao.sobreposicao}
                    animando={animando}
                    proClubs={esquema.pro_clubs}
                    rotulos={estado.rotulos}
                  />
                  {fichaAberta && painelDaFicha(fichaAberta)}
                  <Reproducao
                    total={estado.quadros.length}
                    posicao={tocando ?? estado.etapa}
                    tocando={reproducao !== null && !pausado}
                    velocidade={velocidade}
                    aoAlternar={alternarReproducao}
                    aoIr={irNaLinhaDoTempo}
                    aoReiniciar={() => iniciarReproducao(0)}
                    aoVelocidade={setVelocidade}
                    aoNovaEtapa={() => dispatch({ tipo: "novaEtapa" })}
                  />
                </div>
                <Inspector estado={estado} esquema={esquema} acoes={acoesInspector} />
              </div>
            </div>
          ) : (
            <div className={"vazio" + (estado.erroCarga ? " erro" : "")}>
              <p>{estadoBoard}</p>
              {podeCriarPlano && (
                <button type="button" className="btn btn-primario" onClick={() => abrirDialogoEsquema(null)}>
                  Criar plano tático
                </button>
              )}
            </div>
          )}
        </section>
      </main>

      <div className={"toast" + (toast.visivel ? " toast-visivel" : "")}>{toast.texto}</div>

      <DialogoEsquema
        aberto={dialogoEsquema.aberto}
        esquema={dialogoEsquema.esquema}
        erro={dialogoEsquema.erro}
        aoFechar={() => setDialogoEsquema((d) => ({ ...d, aberto: false }))}
        aoSalvar={salvarEsquema}
      />
      <DialogoConta
        aberto={dialogoConta.aberto}
        email={email}
        plano={plano}
        erro={dialogoConta.erro}
        aoFechar={() => setDialogoConta((d) => ({ ...d, aberto: false }))}
        aoTrocarSenha={trocarSenha}
      />
      <DialogoVariacao
        aberto={dialogoVariacao.aberto}
        erro={dialogoVariacao.erro}
        aoFechar={() => setDialogoVariacao((d) => ({ ...d, aberto: false }))}
        aoCriar={criarVariacao}
      />
      <DialogoNota
        aberto={dialogoNota !== null}
        aoFechar={() => setDialogoNota(null)}
        aoCriar={(texto) => {
          dispatch({ tipo: "criarNota", texto, p: dialogoNota! });
          setDialogoNota(null);
        }}
      />
      <DialogoConfirmacao pedido={confirmacao} aoFechar={() => setConfirmacao(null)} />
    </>
  );
}
