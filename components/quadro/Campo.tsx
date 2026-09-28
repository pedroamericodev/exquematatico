import { useEffect, useState } from "react";
import { caminhoLivre, corDoTime, geometriaDaSeta, paraUnidades, tamanhoFicha } from "@/lib/campo";
import { iconeDoArquetipo } from "./arquetipos";
import {
  jogadorSelecionado,
  TIMES,
  type Camada,
  type CamadaMarcacao,
  type Estado,
  type Previa,
  type SubArrasto,
  type Time,
  type Variacao,
} from "@/lib/quadro/estado";

export type Rotulos = "arquetipo" | "papel" | "nenhum";

type Ponteiro = React.PointerEvent<Element>;
type Tecla = React.KeyboardEvent<Element>;

export type AcoesCampo = {
  pressionarCampo: (ev: Ponteiro) => void;
  pressionarFicha: (ev: Ponteiro, time: Time, indice: number) => void;
  teclaFicha: (ev: Tecla, time: Time, indice: number) => void;
  pressionarBola: (ev: Ponteiro) => void;
  teclaBola: (ev: Tecla) => void;
  pressionarNota: (ev: Ponteiro, indice: number) => void;
  pressionarMarcacao: (ev: Ponteiro, camada: CamadaMarcacao, indice: number) => void;
  selecionarPorTecla: (ev: Tecla, camada: Camada, indice: number) => void;
  pressionarAlca: (ev: Ponteiro, sub: SubArrasto) => void;
};

const nada = () => {};
/** Campo só de exibição (reprodução da jogada, transmissão): nenhum gesto altera nada. */
export const SEM_ACOES: AcoesCampo = {
  pressionarCampo: nada,
  pressionarFicha: nada,
  teclaFicha: nada,
  pressionarBola: nada,
  teclaBola: nada,
  pressionarNota: nada,
  pressionarMarcacao: nada,
  selecionarPorTecla: nada,
  pressionarAlca: nada,
};

const ESCALA = "105 × 68 m";

function leitura(e: Estado): string {
  const v = e.variacao!;
  const arrasto = e.arrasto;
  const jogador = jogadorSelecionado(e);
  if (arrasto && (arrasto.camada === "casa" || arrasto.camada === "visitante")) {
    const j = v[arrasto.camada][arrasto.indice];
    return `X ${j.x!.toFixed(1)}   Y ${j.y!.toFixed(1)}   ·   ${ESCALA}`;
  }
  if (jogador && jogador.em_campo) {
    return `X ${jogador.x!.toFixed(1)}   Y ${jogador.y!.toFixed(1)}   ·   ${ESCALA}`;
  }
  if (e.selecao?.camada === "bola") {
    return `BOLA  X ${v.bola.x.toFixed(1)}   Y ${v.bola.y.toFixed(1)}   ·   ${ESCALA}`;
  }
  return ESCALA;
}

function Seta({
  d,
  indice,
  selecionada,
  acoes,
}: {
  d: Variacao["desenhos"][number];
  indice: number;
  selecionada: boolean;
  acoes: AcoesCampo;
}) {
  const g = geometriaDaSeta(d);
  const passe = d.tipo === "passe";
  const espessura = passe ? 2.4 : 2.75;
  const cor = selecionada ? "var(--casa)" : "var(--chalk)";
  return (
    <g>
      <path
        d={g.corpo}
        stroke="var(--contorno)"
        strokeWidth={espessura + 3}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        fill="none"
      />
      <polygon
        points={g.ponta}
        fill="var(--contorno)"
        stroke="var(--contorno)"
        strokeWidth={3}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={g.corpo}
        stroke={cor}
        strokeWidth={espessura}
        strokeDasharray={passe ? "7 6" : "none"}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        fill="none"
      />
      <polygon points={g.ponta} fill={cor} />
      {selecionada && (
        <circle
          cx={g.origem.px.toFixed(1)}
          cy={g.origem.py.toFixed(1)}
          r={4.5}
          fill={cor}
          stroke="rgba(9,12,10,.55)"
          strokeWidth={1.4}
          vectorEffect="non-scaling-stroke"
        />
      )}
      <path
        d={g.corpo}
        stroke="transparent"
        strokeWidth={16}
        vectorEffect="non-scaling-stroke"
        fill="none"
        className="marcacao-alvo"
        tabIndex={0}
        role="button"
        aria-label={(passe ? "Linha de passe" : "Movimentação") + " " + (indice + 1)}
        onPointerDown={(ev) => acoes.pressionarMarcacao(ev, "desenhos", indice)}
        onKeyDown={(ev) => acoes.selecionarPorTecla(ev, "desenhos", indice)}
      />
    </g>
  );
}

function Traco({
  d,
  indice,
  selecionada,
  acoes,
}: {
  d: Variacao["desenhos"][number];
  indice: number;
  selecionada: boolean;
  acoes: AcoesCampo;
}) {
  const caminho = caminhoLivre(d.pontos ?? []);
  const comum = { d: caminho, strokeLinecap: "round", strokeLinejoin: "round", vectorEffect: "non-scaling-stroke", fill: "none" } as const;
  return (
    <g>
      <path {...comum} stroke="var(--contorno)" strokeWidth={5.75} />
      <path {...comum} stroke={selecionada ? "var(--casa)" : "var(--chalk)"} strokeWidth={2.75} />
      <path
        {...comum}
        stroke="transparent"
        strokeWidth={16}
        className="marcacao-alvo"
        tabIndex={0}
        role="button"
        aria-label={"Desenho livre " + (indice + 1)}
        onPointerDown={(ev) => acoes.pressionarMarcacao(ev, "desenhos", indice)}
        onKeyDown={(ev) => acoes.selecionarPorTecla(ev, "desenhos", indice)}
      />
    </g>
  );
}

function ZonaRetangulo({
  z,
  indice,
  selecionada,
  acoes,
}: {
  z: Variacao["zonas"][number];
  indice: number;
  selecionada: boolean;
  acoes: AcoesCampo;
}) {
  const a = paraUnidades(z.x, z.y);
  const b = paraUnidades(z.x + z.largura, z.y + z.altura);
  const cor = corDoTime(z.time);
  return (
    <g>
      <rect
        x={a.px.toFixed(1)}
        y={a.py.toFixed(1)}
        width={(b.px - a.px).toFixed(1)}
        height={(b.py - a.py).toFixed(1)}
        fill={cor}
        fillOpacity={selecionada ? 0.2 : 0.13}
        stroke={cor}
        strokeWidth={selecionada ? 2 : 1.5}
        strokeDasharray="7 6"
        vectorEffect="non-scaling-stroke"
        className="marcacao-alvo"
        tabIndex={0}
        role="button"
        aria-label={"Zona " + (indice + 1)}
        onPointerDown={(ev) => acoes.pressionarMarcacao(ev, "zonas", indice)}
        onKeyDown={(ev) => acoes.selecionarPorTecla(ev, "zonas", indice)}
      />
      {selecionada &&
        [
          [a.px, a.py],
          [b.px, a.py],
          [a.px, b.py],
          [b.px, b.py],
        ].map(([x, y], i) => (
          <rect key={i} x={(x - 2.5).toFixed(1)} y={(y - 2.5).toFixed(1)} width={5} height={5} fill={cor} />
        ))}
    </g>
  );
}

function PreviaDesenho({ previa }: { previa: Previa }) {
  if (previa.tipo === "livre") {
    return (
      <path
        d={caminhoLivre(previa.pontos!)}
        stroke="var(--chalk)"
        strokeWidth={2.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        fill="none"
        opacity={0.8}
      />
    );
  }
  if (previa.tipo === "zona") {
    const a = paraUnidades(Math.min(previa.x1, previa.x2), Math.min(previa.y1, previa.y2));
    const b = paraUnidades(Math.max(previa.x1, previa.x2), Math.max(previa.y1, previa.y2));
    return (
      <rect
        x={a.px.toFixed(1)}
        y={a.py.toFixed(1)}
        width={(b.px - a.px).toFixed(1)}
        height={(b.py - a.py).toFixed(1)}
        fill="rgba(237,239,231,.10)"
        stroke="var(--chalk)"
        strokeWidth={1.5}
        strokeDasharray="7 6"
        vectorEffect="non-scaling-stroke"
        opacity={0.8}
      />
    );
  }
  const g = geometriaDaSeta(previa);
  return (
    <>
      <path
        d={g.corpo}
        stroke="var(--chalk)"
        strokeWidth={previa.tipo === "passe" ? 2.4 : 2.75}
        strokeDasharray={previa.tipo === "passe" ? "7 6" : "none"}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        fill="none"
        opacity={0.8}
      />
      <polygon points={g.ponta} fill="var(--chalk)" opacity={0.8} />
    </>
  );
}

function Alcas({ e, acoes }: { e: Estado; acoes: AcoesCampo }) {
  const s = e.selecao;
  const v = e.variacao!;
  const alca = (px: number, py: number, cursor: string, sub: SubArrasto) => (
    <rect
      key={sub}
      x={(px - 5.5).toFixed(1)}
      y={(py - 5.5).toFixed(1)}
      width={11}
      height={11}
      fill="var(--chalk)"
      stroke="rgba(9,12,10,.75)"
      strokeWidth={1.5}
      vectorEffect="non-scaling-stroke"
      className="alca"
      style={{ cursor }}
      onPointerDown={(ev) => acoes.pressionarAlca(ev, sub)}
    />
  );

  // Traço livre só se move inteiro: as pontas não têm alça.
  if (s?.camada === "desenhos" && v.desenhos[s.indice] && v.desenhos[s.indice].tipo !== "livre") {
    const d = v.desenhos[s.indice];
    const a = paraUnidades(d.x1, d.y1);
    const b = paraUnidades(d.x2, d.y2);
    return [alca(a.px, a.py, "grab", "a"), alca(b.px, b.py, "grab", "b")];
  }
  if (s?.camada === "zonas" && v.zonas[s.indice]) {
    const z = v.zonas[s.indice];
    const a = paraUnidades(z.x, z.y);
    const b = paraUnidades(z.x + z.largura, z.y + z.altura);
    return [
      alca(a.px, a.py, "nwse-resize", "no"),
      alca(b.px, a.py, "nesw-resize", "ne"),
      alca(a.px, b.py, "nesw-resize", "so"),
      alca(b.px, b.py, "nwse-resize", "se"),
    ];
  }
  return null;
}

/**
 * Conteúdo do token: o glifo do arquétipo quando o Pro Clubs está ligado e o jogador tem um,
 * senão o número da camisa. O número continua sendo o que identifica quem não tem arquétipo.
 */
function Miolo({ jogador, proClubs }: { jogador: Variacao["casa"][number]; proClubs: boolean }) {
  const icone = proClubs ? iconeDoArquetipo(jogador.arquetipo) : null;
  if (!icone) return <>{jogador.numero}</>;
  return (
    <svg
      className="ficha-glifo"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icone}
    </svg>
  );
}

/** Rótulo sob a ficha: o nome de quem joga, quando há; senão o arquétipo (Pro Clubs) ou o papel. */
function rotuloDe(jogador: Variacao["casa"][number], proClubs: boolean, rotulos: Rotulos) {
  if (rotulos === "nenhum") return null;
  if (jogador.nome) return jogador.nome;
  if (rotulos === "arquetipo" && proClubs && jogador.arquetipo) return jogador.arquetipo;
  return jogador.papel;
}

export default function Campo({
  estado: e,
  campoRef,
  acoes,
  sobreposicao,
  animando = false,
  proClubs = false,
  rotulos = "arquetipo",
}: {
  estado: Estado;
  campoRef: React.RefObject<HTMLDivElement | null>;
  acoes: AcoesCampo;
  /** Camada por cima de tudo, em % do campo (cursores da transmissão). */
  sobreposicao?: React.ReactNode;
  /** Reprodução da jogada: fichas, bola e notas deslizam até a posição nova. */
  animando?: boolean;
  /** Modo Pro Clubs: quem tem arquétipo mostra o glifo dele no lugar do número. */
  proClubs?: boolean;
  /** Texto sob a ficha: nome do arquétipo, papel tático, ou nenhum. */
  rotulos?: Rotulos;
}) {
  const [ficha, setFicha] = useState(32);
  const v = e.variacao!;
  const sel = e.selecao;
  const marcado = (camada: Camada, indice: number) => sel?.camada === camada && sel.indice === indice;
  const arrastando = (camada: Camada, indice: number) =>
    e.arrasto?.camada === camada && e.arrasto.indice === indice;

  useEffect(() => {
    const el = campoRef.current;
    if (!el) return;
    const observador = new ResizeObserver(() => setFicha(tamanhoFicha(el.getBoundingClientRect().width)));
    observador.observe(el);
    return () => observador.disconnect();
  }, [campoRef]);

  const classe =
    "campo" +
    (e.ferramenta !== "select" && e.ferramenta !== "texto" ? " campo-desenhando" : "") +
    (e.ferramenta === "texto" ? " campo-texto" : "") +
    (e.sujo ? " sujo" : "") +
    (animando ? " reproduzindo" : "") +
    (acoes === SEM_ACOES ? " campo-travado" : "");
  const bolaArrastando = e.arrasto?.camada === "bola";

  return (
    <div
      ref={campoRef}
      className={classe}
      style={{ "--ficha": ficha + "px" } as React.CSSProperties}
      onPointerDown={acoes.pressionarCampo}
    >
      <div className="linha gramado"></div>
      <div className="terco" style={{ left: "34.23%" }}></div>
      <div className="terco" style={{ left: "65.77%" }}></div>
      <div className="linha meio"></div>
      <div className="linha circulo"></div>
      <div className="linha ponto ponto-centro"></div>

      <div className="linha grande-area area-esq"></div>
      <div className="linha pequena-area area-esq"></div>
      <div className="linha ponto penalti-esq"></div>
      <div className="linha arco arco-esq"></div>
      <div className="linha gol gol-esq"></div>

      <div className="linha grande-area area-dir"></div>
      <div className="linha pequena-area area-dir"></div>
      <div className="linha ponto penalti-dir"></div>
      <div className="linha arco arco-dir"></div>
      <div className="linha gol gol-dir"></div>

      <div className="linha canto canto-se"></div>
      <div className="linha canto canto-sd"></div>
      <div className="linha canto canto-ie"></div>
      <div className="linha canto canto-id"></div>

      <svg className="camada camada-marcacoes" viewBox="0 0 1110 720" preserveAspectRatio="none">
        {v.zonas.map((z, i) => (
          <ZonaRetangulo key={i} z={z} indice={i} selecionada={marcado("zonas", i)} acoes={acoes} />
        ))}
        {v.desenhos.map((d, i) =>
          d.tipo === "livre" ? (
            <Traco key={i} d={d} indice={i} selecionada={marcado("desenhos", i)} acoes={acoes} />
          ) : (
            <Seta key={i} d={d} indice={i} selecionada={marcado("desenhos", i)} acoes={acoes} />
          ),
        )}
        {e.desenho && <PreviaDesenho previa={e.desenho} />}
      </svg>
      <svg className="camada camada-alcas" viewBox="0 0 1110 720" preserveAspectRatio="none">
        <Alcas e={e} acoes={acoes} />
      </svg>

      <div className="leitura" aria-live="off">{leitura(e)}</div>
      <div className="borda-suja"></div>

      {TIMES.map((time) =>
        v[time].map((j, i) => {
          if (!j.em_campo) return null;
          const selecionada = marcado(time, i);
          const arrasto = arrastando(time, i);
          return (
            <div
              key={`${time}-${i}`}
              className={"ficha-wrap" + (arrasto ? " arrastando" : "")}
              style={{ left: j.x + "%", top: j.y + "%", zIndex: arrasto ? 60 : selecionada ? 40 : undefined }}
            >
              <div
                className={
                  `ficha ficha-${time}` +
                  (selecionada ? " ficha-selecionada" : "") +
                  (e.ancora === time + ":" + j.numero ? " ficha-ancora" : "")
                }
                tabIndex={0}
                role="button"
                aria-label={
                  `${time === "casa" ? "Casa" : "Adversário"} número ${j.numero}, ${j.nome ? `${j.nome}, ` : ""}${j.papel}` +
                  (proClubs && j.arquetipo ? `, ${j.arquetipo}` : "")
                }
                onPointerDown={(ev) => acoes.pressionarFicha(ev, time, i)}
                onKeyDown={(ev) => acoes.teclaFicha(ev, time, i)}
              >
                <span className="ficha-anel">
                  <span className="ficha-miolo">
                    <Miolo jogador={j} proClubs={proClubs} />
                  </span>
                </span>
                <span className="marca-inf"></span>
              </div>
              {rotuloDe(j, proClubs, rotulos) && (
                <span className="ficha-papel">{rotuloDe(j, proClubs, rotulos)}</span>
              )}
            </div>
          );
        }),
      )}

      <div
        className={
          "bola-wrap" + (bolaArrastando ? " arrastando" : "") + (sel?.camada === "bola" ? " bola-selecionada" : "")
        }
        style={{ left: v.bola.x + "%", top: v.bola.y + "%" }}
      >
        <div
          className="bola"
          tabIndex={0}
          role="button"
          aria-label="Bola"
          onPointerDown={acoes.pressionarBola}
          onKeyDown={acoes.teclaBola}
        >
          <svg viewBox="0 0 32 32">
            <circle cx="16" cy="16" r="14.6" fill="#F6F7F1" />
            <polygon points="16,8.2 22.1,12.6 19.8,19.8 12.2,19.8 9.9,12.6" fill="#12160F" />
            <path
              d="M16 8.2V2.2M22.1 12.6l5.7-1.9M19.8 19.8l3.6 4.8M12.2 19.8l-3.6 4.8M9.9 12.6L4.2 10.7"
              stroke="#12160F"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="16" cy="16" r="14.6" fill="none" stroke="rgba(9,12,10,.7)" strokeWidth="2.2" />
          </svg>
        </div>
        <span className="marca-inf"></span>
      </div>

      {v.anotacoes.map((a, i) => (
        <div
          key={i}
          className={"nota" + (marcado("anotacoes", i) ? " nota-ativa" : "")}
          tabIndex={0}
          role="button"
          aria-label={"Nota: " + a.texto}
          style={{ left: a.x + "%", top: a.y + "%" }}
          onPointerDown={(ev) => acoes.pressionarNota(ev, i)}
          onKeyDown={(ev) => acoes.selecionarPorTecla(ev, "anotacoes", i)}
        >
          {a.texto}
        </div>
      ))}

      {sobreposicao}
    </div>
  );
}
