import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { BellIcon } from "lucide-react";
import type { RespostaAviso } from "@mosaico-crm/contracts";
import { Button, cn, focoVisivel } from "@mosaico-crm/ui";
import { useAvisos, useMarcarAvisoLido } from "../api/trabalho";
import type { EstadoTempoReal } from "../tempo-real/contexto";
import { formatarDataHora } from "./formato";

const TEXTO_AVISO: Record<RespostaAviso["tipo"], string> = {
  LEAD_ATRIBUIDO: "Lead novo atribuído a você",
  PRAZO_ESTOURADO: "Prazo de primeiro contato vencido",
  LEAD_NA_RESERVA: "Lead caiu na fila reserva",
  LEAD_REENVIADO: "Lead enviou o formulário de novo",
  AFILIADO_APROVADO: "Afiliado aprovado, aguardando liberação",
};

const TEXTO_ESTADO: Partial<Record<EstadoTempoReal, string>> = {
  reconectando: "Sem conexão em tempo real. Tentando de novo…",
  parado: "Avisos em tempo real desligados. Recarregue a página para tentar de novo.",
};

/**
 * Sino de avisos no topo. O contador vem do `GET /notificacoes/avisos`; o canal em tempo real só
 * manda recarregar (sem dado). Quando chega aviso novo, a região `aria-live` anuncia.
 */
export function SinoAvisos({ estado }: { estado: EstadoTempoReal }) {
  const avisos = useAvisos();
  const marcar = useMarcarAvisoLido();
  const [aberto, setAberto] = useState(false);
  const [anuncio, setAnuncio] = useState("");
  const anterior = useRef<number | null>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const idPainel = useId();

  const naoLidos = avisos.data?.naoLidos ?? 0;

  useEffect(() => {
    if (avisos.data === undefined) return;
    const antes = anterior.current;
    anterior.current = naoLidos;
    if (antes !== null && naoLidos > antes) {
      setAnuncio(naoLidos === 1 ? "Novo aviso: 1 não lido." : `Novo aviso: ${naoLidos} não lidos.`);
    }
  }, [avisos.data, naoLidos]);

  // Clique (ou toque) fora do sino fecha o painel sem roubar o foco de onde a pessoa clicou.
  useEffect(() => {
    if (!aberto) return;
    const aoApertar = (e: PointerEvent) => {
      if (raiz.current && e.target instanceof Node && !raiz.current.contains(e.target)) setAberto(false);
    };
    document.addEventListener("pointerdown", aoApertar);
    return () => document.removeEventListener("pointerdown", aoApertar);
  }, [aberto]);

  const rotulo = naoLidos === 0 ? "Avisos, nenhum não lido" : `Avisos, ${naoLidos} não ${naoLidos === 1 ? "lido" : "lidos"}`;

  function fechar() {
    setAberto(false);
    botao.current?.focus();
  }

  return (
    <div
      ref={raiz}
      className="relative"
      onKeyDown={(e) => {
        if (e.key === "Escape" && aberto) fechar();
      }}
      onBlur={(e) => {
        // O foco saiu do sino e do painel (Tab adiante, por exemplo): fecha.
        if (aberto && e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget)) setAberto(false);
      }}
    >
      <Button
        ref={botao}
        variant="ghost"
        size="icon"
        aria-label={rotulo}
        aria-expanded={aberto}
        aria-controls={aberto ? idPainel : undefined}
        onClick={() => setAberto((a) => !a)}
        className="relative"
      >
        <BellIcon aria-hidden="true" className="size-5" />
        {naoLidos > 0 ? (
          <span
            aria-hidden="true"
            data-testid="contador-avisos"
            className="absolute -top-0.5 -right-0.5 min-w-5 rounded-full bg-primary px-1 text-center text-xs font-semibold text-primary-foreground tabular-nums"
          >
            {naoLidos > 99 ? "99+" : naoLidos}
          </span>
        ) : null}
      </Button>
      <p aria-live="polite" role="status" className="sr-only">
        {anuncio}
      </p>
      {aberto ? (
        <div
          id={idPainel}
          role="region"
          aria-label="Avisos"
          className="absolute right-0 z-20 mt-2 flex w-80 flex-col gap-2 rounded-md border bg-popover p-3 text-popover-foreground shadow-md"
        >
          {TEXTO_ESTADO[estado] ? <p className="text-xs text-muted-foreground">{TEXTO_ESTADO[estado]}</p> : null}
          {avisos.isError ? <p className="text-sm text-destructive">Não foi possível carregar os avisos.</p> : null}
          {avisos.data?.itens.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum aviso.</p> : null}
          <ul className="flex flex-col gap-1">
            {avisos.data?.itens.map((a) => (
              <li key={a.id}>
                <Link
                  to={`/leads/${encodeURIComponent(a.leadId)}`}
                  onClick={() => {
                    // Marcar como lido não tem toast: se falhar, o aviso segue não lido e volta na próxima leitura da lista.
                    if (a.lidoEm === null) marcar.mutate(a.id);
                    setAberto(false);
                  }}
                  className={cn(
                    "flex min-h-11 flex-col justify-center rounded-md px-3 py-2 text-sm hover:bg-accent",
                    a.lidoEm === null ? "font-semibold text-foreground" : "text-muted-foreground",
                    focoVisivel,
                  )}
                >
                  <span>
                    {TEXTO_AVISO[a.tipo]}
                    {a.lidoEm === null ? <span className="sr-only"> (não lido)</span> : null}
                  </span>
                  <span className="text-xs font-normal text-muted-foreground">{formatarDataHora(a.criadoEm)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
