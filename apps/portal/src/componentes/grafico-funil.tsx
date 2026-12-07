import { useMemo, useSyncExternalStore } from "react";
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";
import type { FunilPortal } from "@mosaico-crm/contracts";

/**
 * Cores dos tokens de gráfico do design system (`--chart-*`, em `packages/ui/src/estilos/tokens.css`).
 * O valor ao lado é só reserva quando o CSS não carregou. Sem gradiente.
 */
const TOKENS = {
  entradas: ["--chart-1", "#F25017"],
  ganhos: ["--chart-2", "#FB8627"],
  perdidos: ["--chart-4", "#595959"],
  contorno: ["--chart-3", "#1F1F1F"],
  grade: ["--chart-5", "#858585"],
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

function assinarMovimento(aviso: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const m = window.matchMedia(CONSULTA_MOVIMENTO);
  m.addEventListener("change", aviso);
  return () => m.removeEventListener("change", aviso);
}

/** `prefers-reduced-motion`: sem animação no gráfico. */
function useMovimentoReduzido(): boolean {
  return useSyncExternalStore(
    assinarMovimento,
    () => typeof window.matchMedia === "function" && window.matchMedia(CONSULTA_MOVIMENTO).matches,
    () => true,
  );
}

/**
 * Entradas, ganhos e perdidos por campanha no período. Apoio visual: a tabela ao lado traz os mesmos
 * números, e o nome acessível do gráfico resume os valores.
 */
export function GraficoFunilPortal({ linhas }: { linhas: FunilPortal["linhas"] }) {
  const reduzido = useMovimentoReduzido();
  const cores = useMemo(lerCores, []);
  const dados = linhas.map((l) => ({
    campanha: l.chave?.nome ?? "Sem campanha",
    entradas: l.atual.entradas,
    ganhos: l.atual.ganhos,
    perdidos: l.atual.perdidos,
  }));
  const resumo = `Entradas, ganhos e perdidos por campanha no período. ${dados
    .map((d) => `${d.campanha}: ${d.entradas} entradas, ${d.ganhos} ganhos, ${d.perdidos} perdidos`)
    .join("; ")}.`;
  const animar = !reduzido;
  return (
    <figure role="img" aria-label={resumo} className="m-0 h-64 w-full">
      <BarChart data={dados} responsive style={{ width: "100%", height: "100%" }} accessibilityLayer={false} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
        <CartesianGrid stroke={cores.grade} strokeOpacity={0.5} vertical={false} />
        <XAxis dataKey="campanha" tick={{ fill: cores.contorno, fontSize: 12 }} />
        <YAxis allowDecimals={false} tick={{ fill: cores.contorno, fontSize: 12 }} width={40} />
        <Tooltip
          isAnimationActive={animar}
          contentStyle={{ backgroundColor: "var(--card)", color: "var(--card-foreground)", borderColor: "var(--border)", borderRadius: "var(--radius)", fontSize: 12 }}
        />
        <Legend wrapperStyle={{ color: cores.contorno, fontSize: 12 }} />
        <Bar dataKey="entradas" name="Entradas" fill={cores.entradas} stroke={cores.contorno} strokeWidth={1} isAnimationActive={animar} />
        <Bar dataKey="ganhos" name="Ganhos" fill={cores.ganhos} stroke={cores.contorno} strokeWidth={1} isAnimationActive={animar} />
        <Bar dataKey="perdidos" name="Perdidos" fill={cores.perdidos} stroke={cores.contorno} strokeWidth={1} isAnimationActive={animar} />
      </BarChart>
    </figure>
  );
}
