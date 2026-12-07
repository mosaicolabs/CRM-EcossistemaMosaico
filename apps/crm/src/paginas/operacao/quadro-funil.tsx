import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { ChevronDownIcon } from "lucide-react";
import { analisar, corpoMoverEtapa, LIMITE_DESCRICAO_TAREFA_API, LIMITE_MOTIVO_PERDA_API, type RespostaLeadResumo } from "@mosaico-crm/contracts";
import {
  BadgeEtapa,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  EstadoVazio,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  cn,
  focoVisivel,
} from "@mosaico-crm/ui";
import { useAcoesLead, useLeads, type FiltroFila } from "../../api/trabalho";
import { useEuAtual } from "../../app/eu-atual";
import { formatarDataHora, formatarNumero } from "../../componentes/formato";
import { CampoTexto } from "../../componentes/campos";
import { Iniciais } from "../../componentes/iniciais";
import { EstadoDaConsulta } from "../../componentes/pagina";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { useExecutar } from "../../erros/executar";
import { ROTULOS } from "../configuracao/rotulos";
import { ROTULOS_CAMPOS_LEAD, validarProxima } from "./acoes-lead";
import type { EtapaDaFila, useNomesDaFila } from "./nomes-da-fila";

/** O quadro mostra até este teto por etapa (o máximo da listagem); o total vem da contagem do servidor. */
const LIMITE_QUADRO = 50;

type Nomes = ReturnType<typeof useNomesDaFila>;

const TOM_CATEGORIA: Record<EtapaDaFila["categoriaBase"], "marca" | "info" | "sucesso" | "erro"> = {
  NOVO: "marca",
  EM_ANDAMENTO: "info",
  GANHO: "sucesso",
  PERDIDO: "erro",
};

/**
 * Quadro do funil (D11): uma coluna por etapa, na ordem em que a API devolve as etapas do funil.
 * Sem arrastar: cada cartão tem o menu "Mover para…". Os filtros da fila valem para todas as colunas.
 */
export function QuadroFunil({ funilId, filtro, nomes }: { funilId: string | null; filtro: FiltroFila; nomes: Nomes }) {
  const estado = EstadoDaConsulta({ consulta: nomes.rotulos, rotulo: "o quadro" });
  if (estado) return estado;
  if (funilId === null) {
    return <EstadoVazio titulo="Escolha um funil para ver o quadro." descricao="Use o campo Funil nos filtros acima." />;
  }
  const etapas = nomes.etapas.filter((e) => e.funilId === funilId);
  if (etapas.length === 0) {
    return <EstadoVazio titulo="Esse funil não tem etapas visíveis para você." descricao="Escolha outro funil nos filtros." />;
  }
  return (
    <TrilhoEtapas quantidade={etapas.length}>
      {etapas.map((etapa) => (
        <ColunaEtapa key={etapa.id} etapa={etapa} etapas={etapas} filtro={filtro} nomes={nomes} />
      ))}
    </TrilhoEtapas>
  );
}

/**
 * Trilho horizontal das colunas. Quando sobram colunas à direita da área visível, aparece o texto
 * "Role para ver mais etapas." (sem cor de marca); some ao chegar ao fim do trilho.
 */
function TrilhoEtapas({ quantidade, children }: { quantidade: number; children: ReactNode }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [haMais, setHaMais] = useState(false);
  useEffect(() => {
    const el = trilho.current;
    if (!el) return;
    const medir = () => setHaMais(el.scrollWidth - el.scrollLeft - el.clientWidth > 4);
    medir();
    el.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    return () => {
      el.removeEventListener("scroll", medir);
      window.removeEventListener("resize", medir);
    };
  }, [quantidade]);
  return (
    <div className="flex flex-col gap-2">
      <div ref={trilho} role="group" aria-label="Etapas do funil" className="flex items-start gap-4 overflow-x-auto pb-2">
        {children}
      </div>
      {haMais ? <p className="text-xs text-texto-suave">Role para ver mais etapas.</p> : null}
    </div>
  );
}

function ColunaEtapa({ etapa, etapas, filtro, nomes }: { etapa: EtapaDaFila; etapas: readonly EtapaDaFila[]; filtro: FiltroFila; nomes: Nomes }) {
  const leads = useLeads({ ...filtro, etapaId: etapa.id }, 0, LIMITE_QUADRO);
  const itens = leads.data?.itens ?? [];
  const total = leads.data?.total ?? 0;
  return (
    <section aria-labelledby={`coluna-${etapa.id}`} className="flex w-72 shrink-0 flex-col gap-3 rounded-padrao border border-divisor bg-superficie p-3">
      <header className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={`coluna-${etapa.id}`} className="truncate text-sm font-semibold text-texto" title={etapa.nome}>
            {etapa.nome}
          </h2>
          <BadgeEtapa categoria={etapa.categoriaBase} tom={TOM_CATEGORIA[etapa.categoriaBase]} className="self-start">
            {ROTULOS.categoriaBase[etapa.categoriaBase]}
          </BadgeEtapa>
        </div>
        <span aria-hidden="true" className="text-sm font-semibold tabular-nums text-texto-suave">
          {total}
        </span>
        <span className="sr-only">{`${total} ${total === 1 ? "lead" : "leads"}`}</span>
      </header>
      {leads.isPending ? <p className="text-sm text-texto-suave">Carregando…</p> : null}
      {leads.isError ? (
        <p role="alert" className="text-sm font-medium text-erro">
          Não deu para carregar esta etapa. Atualize a página e tente de novo.
        </p>
      ) : null}
      {!leads.isPending && !leads.isError && itens.length === 0 ? <p className="text-sm text-texto-suave">Nenhum lead nesta etapa.</p> : null}
      <ul className="flex flex-col gap-2">
        {itens.map((lead) => (
          <CartaoLead key={lead.id} lead={lead} etapas={etapas} nomes={nomes} />
        ))}
      </ul>
      {total > itens.length ? (
        <p className="text-xs text-texto-suave">Mostrando {formatarNumero(itens.length)} de {formatarNumero(total)}. Use a Lista para ver todos.</p>
      ) : null}
    </section>
  );
}

/** Cartão do lead: iniciais, nome, conta, responsável, próxima ação e o menu "Mover para…". */
function CartaoLead({ lead, etapas, nomes }: { lead: RespostaLeadResumo; etapas: readonly EtapaDaFila[]; nomes: Nomes }) {
  const eu = useEuAtual();
  const trabalha = eu.capacidades.includes("leads.trabalhar");
  const nome = lead.nome ?? "Sem nome";
  const campanha = nomes.nomeCampanha(lead.campanhaId);
  const tarefa = lead.tarefa;

  return (
    <li className="flex flex-col gap-2 rounded-padrao border border-borda bg-fundo p-3">
      <div className="flex items-start gap-3">
        <Iniciais nome={lead.nome} />
        <div className="min-w-0 flex-1">
          <Link
            to={`/leads/${encodeURIComponent(lead.id)}`}
            title={nome}
            className={cn("block truncate font-semibold text-texto underline-offset-2 hover:underline", focoVisivel)}
          >
            {nome}
          </Link>
          <p className="truncate text-xs text-texto-suave">
            {nomes.nomeConta(lead.contaId)}
            {campanha ? ` · ${campanha}` : ""}
          </p>
        </div>
      </div>
      <p className="text-xs text-texto">Responsável: {nomes.nomeResponsavel(lead.responsavelId)}</p>
      {tarefa ? (
        <div className="flex flex-col gap-1 text-xs text-texto">
          <span className="truncate" title={tarefa.descricao}>
            {tarefa.descricao}
          </span>
          <span className="text-texto-suave">Vence {formatarDataHora(tarefa.vencimento)}</span>
          {tarefa.prazoEstourado ? (
            <BadgeEtapa tom="erro" className="self-start">
              Prazo vencido
            </BadgeEtapa>
          ) : null}
        </div>
      ) : (
        <p className="text-xs text-texto-suave">Sem tarefa aberta</p>
      )}
      {trabalha ? <MoverParaMenu lead={lead} etapas={etapas} nome={nome} /> : null}
    </li>
  );
}

/**
 * Menu "Mover para…". Etapa comum move direto (toast). Perdido pede o motivo, e reabrir um lead
 * encerrado pede a próxima ação: nesses casos abre a folha com o formulário (mesmas regras do servidor).
 */
function MoverParaMenu({ lead, etapas, nome }: { lead: RespostaLeadResumo; etapas: readonly EtapaDaFila[]; nome: string }) {
  const { moverEtapa } = useAcoesLead(lead.id);
  const [destino, setDestino] = useState<EtapaDaFila | null>(null);
  const direto = useExecutar({ acao: "mover a etapa" });

  function escolher(etapa: EtapaDaFila) {
    const reabre = lead.estado !== "ABERTO" && etapa.categoriaBase !== "GANHO" && etapa.categoriaBase !== "PERDIDO";
    if (etapa.categoriaBase === "PERDIDO" || reabre) {
      setDestino(etapa);
      return;
    }
    void direto.executar(() => moverEtapa.mutateAsync({ etapaId: etapa.id }), "Etapa alterada.");
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="min-h-11 w-full justify-between" aria-label={`Mover para… (${nome})`} carregando={direto.carregando}>
            Mover para…
            <ChevronDownIcon aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-56">
          <DropdownMenuLabel>Etapas do funil</DropdownMenuLabel>
          {etapas
            .filter((e) => e.id !== lead.etapaId)
            .map((e) => (
              <DropdownMenuItem key={e.id} onSelect={() => escolher(e)}>
                {e.nome}
              </DropdownMenuItem>
            ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <FolhaMover key={destino?.id ?? "fechada"} lead={lead} destino={destino} aoFechar={() => setDestino(null)} />
    </>
  );
}

/** Folha com o formulário de mover para uma etapa que exige motivo ou próxima ação. */
function FolhaMover({ lead, destino, aoFechar }: { lead: RespostaLeadResumo; destino: EtapaDaFila | null; aoFechar: () => void }) {
  const { moverEtapa } = useAcoesLead(lead.id);
  const [motivo, setMotivo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const { executar, erro: erroApi, carregando } = useExecutar({ acao: "mover a etapa", inline: true });
  if (destino === null) return null;

  const pedeMotivo = destino.categoriaBase === "PERDIDO";
  const reabre = lead.estado !== "ABERTO" && destino.categoriaBase !== "GANHO" && destino.categoriaBase !== "PERDIDO";

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    const corpo: Record<string, unknown> = { etapaId: destino!.id };
    if (pedeMotivo) {
      if (motivo.trim() === "") return setErro("Informe o motivo da perda.");
      corpo.motivo = motivo.trim();
    }
    if (reabre) {
      const r = validarProxima(descricao, vencimento);
      if ("erro" in r) return setErro(r.erro);
      corpo.proxima = r.proxima;
    }
    if (!analisar(corpoMoverEtapa, corpo).ok) return setErro("Confira os dados da etapa.");
    const ok = await executar(() => moverEtapa.mutateAsync(corpo), "Etapa alterada.");
    if (ok) aoFechar();
  }

  return (
    <Sheet open onOpenChange={(aberta) => !aberta && aoFechar()}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Mover para {destino.nome}</SheetTitle>
          <SheetDescription>{pedeMotivo ? "Para perder o lead, informe o motivo." : "Para reabrir o lead, informe a próxima ação."}</SheetDescription>
        </SheetHeader>
        <form noValidate aria-label="Mover etapa" onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4 px-4">
          {pedeMotivo ? (
            <CampoTexto rotulo="Motivo da perda" value={motivo} maxLength={LIMITE_MOTIVO_PERDA_API} onChange={(e) => setMotivo(e.target.value)} />
          ) : null}
          {reabre ? (
            <>
              <CampoTexto rotulo="Próxima ação" value={descricao} maxLength={LIMITE_DESCRICAO_TAREFA_API} onChange={(e) => setDescricao(e.target.value)} />
              <CampoTexto rotulo="Vencimento (horário de Brasília)" type="datetime-local" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
            </>
          ) : null}
          {erro ? (
            <p role="alert" className="text-sm font-medium text-erro">
              {erro}
            </p>
          ) : null}
          <AlertaFormulario focar erro={erroApi} contexto={ROTULOS_CAMPOS_LEAD} />
          <SheetFooter className="px-0">
            <Button type="submit" carregando={carregando} className="min-h-11">
              Mover lead
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

