import { useMemo, useSyncExternalStore } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";
import type { RespostaPainelFunil } from "@mosaico-crm/contracts";
import { ROTULOS } from "../configuracao/rotulos";

/**
 * Só as cores dos tokens de gráfico (`--chart-1` a `--chart-5`, em `packages/ui/src/estilos/tokens.css`),
 * lidas do CSS; o valor ao lado é só o fallback quando o CSS não carregou (testes). Sem gradiente.
 * O contraste de 3:1 contra o fundo branco vem do contorno grafite (`--chart-3`); o preenchimento
 * #FB8627 (~2,5:1) não chega a 3:1 sozinho.
 */
const TOKENS = {
  entradas: ["--chart-1", "#F25017"],
  ganhos: ["--chart-2", "#FB8627"],
  perdidos: ["--chart-4", "#595959"],
  contorno: ["--chart-3", "#1F1F1F"],
  grade: ["--chart-5", "#858585"],
  texto: ["--chart-3", "#1F1F1F"],
} as const;
type Cores = Record<keyof typeof TOKENS, string>;

function lerCores(): Cores {
  const estilo = typeof window === "undefined" ? null : window.getComputedStyle(document.documentElement);
  const cores = {} as Cores;
  for (const [chave, [variavel, reserva]] of Object.entries(TOKENS) as [keyof Cores, readonly [string, string]][]) {
    cores[chave] = estilo?.getPropertyValue(variavel).trim() || reserva;
  }
  return cores;
}

const CONSULTA_MOVIMENTO = "(prefers-reduced-motion: reduce)";

function assinar(aviso: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const m = window.matchMedia(CONSULTA_MOVIMENTO);
  m.addEventListener("change", aviso);
  return () => m.removeEventListener("change", aviso);
}

/** `prefers-reduced-motion`: sem animação no gráfico. */
export function useMovimentoReduzido(): boolean {
  return useSyncExternalStore(
    assinar,
    () => typeof window.matchMedia === "function" && window.matchMedia(CONSULTA_MOVIMENTO).matches,
    () => true,
  );
}

/**
 * Entradas, ganhos e perdidos do período, uma barra por jornada (nunca somadas). O gráfico é
 * apoio visual: o nome acessível resume os números e a tabela ao lado traz todos.
 */
export function GraficoFunil({ linhas }: { linhas: RespostaPainelFunil["linhas"] }) {
  const reduzido = useMovimentoReduzido();
  const COR = useMemo(lerCores, []);
  const dados = linhas.map((l) => ({
    jornada: ROTULOS.jornada[l.jornada],
    entradas: l.atual.entradas,
    ganhos: l.atual.ganhos,
    perdidos: l.atual.perdidos,
  }));
  const resumo = `Entradas, ganhos e perdidos por jornada no período. ${dados
    .map((d) => `${d.jornada}: ${d.entradas} entradas, ${d.ganhos} ganhos, ${d.perdidos} perdidos`)
    .join("; ")}.`;
  const animar = !reduzido;
  return (
    <figure role="img" aria-label={resumo} className="m-0 h-64 w-full" data-animacao={animar ? "ligada" : "desligada"}>
      <BarChart data={dados} responsive style={{ width: "100%", height: "100%" }} accessibilityLayer={false} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
        <CartesianGrid stroke={COR.grade} strokeOpacity={0.5} vertical={false} />
        <XAxis dataKey="jornada" tick={{ fill: COR.texto, fontSize: 12 }} />
        <YAxis allowDecimals={false} tick={{ fill: COR.texto, fontSize: 12 }} width={40} />
        {/* Tooltip e legenda seguem os tokens de cartão e texto do tema, não o branco padrão do Recharts. */}
        <Tooltip
          isAnimationActive={animar}
          contentStyle={{ backgroundColor: "var(--card)", color: "var(--card-foreground)", borderColor: "var(--border)", borderRadius: "var(--radius)", fontSize: 12 }}
        />
        <Legend wrapperStyle={{ color: COR.texto, fontSize: 12 }} />
        <Bar dataKey="entradas" name="Entradas" fill={COR.entradas} stroke={COR.contorno} strokeWidth={1} isAnimationActive={animar} />
        <Bar dataKey="ganhos" name="Ganhos" fill={COR.ganhos} stroke={COR.contorno} strokeWidth={1} isAnimationActive={animar} />
        <Bar dataKey="perdidos" name="Perdidos" fill={COR.perdidos} stroke={COR.contorno} strokeWidth={1} isAnimationActive={animar} />
      </BarChart>
    </figure>
  );
}
