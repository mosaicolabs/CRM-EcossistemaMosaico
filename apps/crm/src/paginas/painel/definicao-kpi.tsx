import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { InfoIcon } from "lucide-react";
import { KPIS_PAINEL, KPIS_PAINEL_AFILIADOS, type KpiPainel, type KpiPainelAfiliados } from "@mosaico-crm/contracts";
import { cn, focoVisivel } from "@mosaico-crm/ui";

/**
 * Nome do KPI com a definição e a fonte numa dica (WCAG 1.4.13):
 * - abre ao passar o mouse, no foco do teclado e no toque/clique (que alterna);
 * - continua aberta enquanto o ponteiro está no botão OU na própria dica (dá para ler e
 *   selecionar o texto, mesmo que o botão perca o foco);
 * - toque: o navegador emite mouseover/focus de compatibilidade antes do click; a alternância
 *   parte do estado guardado no pointerdown, então o 1º toque abre e o 2º fecha;
 * - teclado: Enter/Espaço logo depois do foco que abriu a dica não a fecha; os seguintes alternam;
 * - Esc fecha de qualquer lugar da página enquanto está aberta.
 * A dica é a descrição acessível do botão mesmo fechada.
 */
/** Definições dos KPIs do painel e da seção Afiliados (chaves disjuntas). */
const TODOS_KPIS: Record<string, { nome: string; definicao: string; fonte: string }> = { ...KPIS_PAINEL, ...KPIS_PAINEL_AFILIADOS };

export function DefinicaoKpi({ kpi, rotulo, className }: { kpi: KpiPainel | KpiPainelAfiliados; rotulo?: string; className?: string }) {
  const id = useId();
  const [posicao, setPosicao] = useState<CSSProperties | null>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const involucro = useRef<HTMLSpanElement>(null);
  // Estado no início do gesto (pointerdown), antes dos eventos de compatibilidade do toque.
  const gesto = useRef<{ tipo: string; abertaNoInicio: boolean } | null>(null);
  const ponteiroDentro = useRef(false);
  const abertaPeloFoco = useRef(false);
  const def = TODOS_KPIS[kpi]!;
  const aberta = posicao !== null;
  // Posição fixa na tela: a dica não é cortada pela rolagem horizontal da tabela. Encostada no
  // botão (sem vão), para o ponteiro passar de um para o outro sem a dica fechar.
  const abrir = () => {
    const r = gatilho.current?.getBoundingClientRect();
    const largura = 320;
    const esquerda = r ? Math.max(8, Math.min(r.left, window.innerWidth - largura - 8)) : 8;
    setPosicao({ position: "fixed", top: r?.bottom ?? 0, left: esquerda, width: largura });
  };
  const fechar = () => setPosicao(null);

  useEffect(() => {
    if (!aberta) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPosicao(null);
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberta]);

  return (
    <span
      ref={involucro}
      className={cn("inline-flex", className)}
      onMouseEnter={() => {
        ponteiroDentro.current = true;
        abrir();
      }}
      onMouseLeave={() => {
        ponteiroDentro.current = false;
        fechar();
      }}
    >
      <button
        ref={gatilho}
        type="button"
        aria-describedby={id}
        className={cn(
          "inline-flex min-h-11 min-w-11 items-center gap-1 rounded-padrao px-1 text-left font-semibold text-texto underline decoration-dotted underline-offset-4",
          focoVisivel,
        )}
        onFocus={() => {
          // Foco vindo de um gesto (toque/clique) não conta como "aberta pelo teclado".
          abertaPeloFoco.current = gesto.current === null && !aberta;
          abrir();
        }}
        onBlur={(e) => {
          abertaPeloFoco.current = false;
          // O foco (ou o clique) foi para o texto da própria dica, ou o ponteiro está nela: fica.
          const destino = e.relatedTarget;
          if (ponteiroDentro.current || (destino instanceof Node && involucro.current?.contains(destino))) return;
          fechar();
        }}
        onPointerDown={(e) => {
          gesto.current = { tipo: e.pointerType, abertaNoInicio: aberta };
        }}
        onClick={() => {
          const g = gesto.current;
          gesto.current = null;
          if (g === null) {
            // Teclado (Enter/Espaço): o 1º acionamento depois do foco que abriu mantém aberta.
            if (abertaPeloFoco.current) {
              abertaPeloFoco.current = false;
              abrir();
            } else if (aberta) fechar();
            else abrir();
            return;
          }
          // Mouse: o hover já abriu; o clique mantém aberta. Toque e caneta: alterna a partir do
          // estado do pointerdown (ignora o mouseover/focus de compatibilidade do mesmo toque).
          if (g.tipo === "mouse" || !g.abertaNoInicio) abrir();
          else fechar();
        }}
      >
        {rotulo ?? def.nome}
        <InfoIcon aria-hidden className="h-4 w-4 shrink-0 text-marca" />
      </button>
      <span
        id={id}
        role="tooltip"
        hidden={!aberta}
        style={posicao ?? undefined}
        className="z-30 pt-1"
      >
        <span className="block rounded-md border bg-popover p-3 text-left text-sm font-normal normal-case text-popover-foreground shadow-md">
          <span className="block">{def.definicao}</span>
          <span className="mt-2 block text-muted-foreground">Fonte: {def.fonte}</span>
        </span>
      </span>
    </span>
  );
}
