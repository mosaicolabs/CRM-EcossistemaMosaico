import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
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
import { useAcoesLead, useLeads, useMoverLeadDoQuadro, type FiltroFila } from "../../api/trabalho";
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

/** O que acontece ao levar o lead para a etapa: nada, mover direto, ou abrir a folha (motivo ou próxima ação). */
export function decidirMovimento(lead: Pick<RespostaLeadResumo, "etapaId" | "estado">, destino: EtapaDaFila): "nada" | "direto" | "folha" {
  if (destino.id === lead.etapaId) return "nada";
  const reabre = lead.estado !== "ABERTO" && destino.categoriaBase !== "GANHO" && destino.categoriaBase !== "PERDIDO";
  return destino.categoriaBase === "PERDIDO" || reabre ? "folha" : "direto";
}

/**
 * Quadro do funil (D11): uma coluna por etapa, na ordem em que a API devolve as etapas do funil.
 * O cartão pode ser arrastado para outra coluna (mouse ou toque, como no Trello); pelo teclado, o
 * menu "Mover para…" de cada cartão faz o mesmo. Os filtros da fila valem para todas as colunas.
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
  return <QuadroArrastavel etapas={etapas} filtro={filtro} nomes={nomes} />;
}

/** Lead solto numa coluna enquanto o servidor confirma: já aparece no destino (otimista). */
type EmMovimento = Record<string, { lead: RespostaLeadResumo; etapaId: string }>;

/** Com `prefers-reduced-motion`, o cartão solto não anima de volta. */
const prefereMenosMovimento = (): boolean =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

function QuadroArrastavel({ etapas, filtro, nomes }: { etapas: readonly EtapaDaFila[]; filtro: FiltroFila; nomes: Nomes }) {
  const eu = useEuAtual();
  const mover = useMoverLeadDoQuadro();
  const direto = useExecutar({ acao: "mover a etapa" });
  const [arrastando, setArrastando] = useState<RespostaLeadResumo | null>(null);
  const [emMovimento, setEmMovimento] = useState<EmMovimento>({});
  const [folha, setFolha] = useState<{ lead: RespostaLeadResumo; destino: EtapaDaFila } | null>(null);
  // Mouse com 6 px de folga (o clique no nome e no menu continua valendo); toque segurando 250 ms
  // (a rolagem do trilho continua valendo).
  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );
  const nomeEtapa = (id: string | number | undefined) => etapas.find((e) => e.id === id)?.nome ?? "";
  const anuncios: Announcements = {
    onDragStart: () => "Lead pego.",
    onDragOver: ({ over }) => (over ? `Sobre a etapa ${nomeEtapa(over.id)}.` : "Fora das etapas."),
    onDragEnd: ({ over }) => (over ? `Lead solto na etapa ${nomeEtapa(over.id)}.` : "Lead solto fora das etapas."),
    onDragCancel: () => "Arraste cancelado.",
  };
  const arrastavel = eu.capacidades.includes("leads.trabalhar") && !direto.carregando;

  function aoPegar(e: DragStartEvent) {
    setArrastando((e.active.data.current?.lead as RespostaLeadResumo | undefined) ?? null);
  }

  function aoSoltar(e: DragEndEvent) {
    setArrastando(null);
    const lead = e.active.data.current?.lead as RespostaLeadResumo | undefined;
    const destino = etapas.find((x) => x.id === e.over?.id);
    if (!lead || !destino) return;
    const decisao = decidirMovimento(lead, destino);
    if (decisao === "nada") return;
    if (decisao === "folha") return setFolha({ lead, destino });
    setEmMovimento((m) => ({ ...m, [lead.id]: { lead, etapaId: destino.id } }));
    void direto
      .executar(() => mover.mutateAsync({ leadId: lead.id, etapaId: destino.id }), "Etapa alterada.")
      .finally(() =>
        setEmMovimento((m) => {
          const resto = { ...m };
          delete resto[lead.id];
          return resto;
        }),
      );
  }

  return (
    <DndContext
      sensors={sensores}
      onDragStart={aoPegar}
      onDragEnd={aoSoltar}
      onDragCancel={() => setArrastando(null)}
      accessibility={{
        announcements: anuncios,
        screenReaderInstructions: { draggable: "Para mudar a etapa pelo teclado, use o menu Mover para… do cartão." },
      }}
    >
      <TrilhoEtapas quantidade={etapas.length}>
        {etapas.map((etapa) => (
          <ColunaEtapa key={etapa.id} etapa={etapa} etapas={etapas} filtro={filtro} nomes={nomes} emMovimento={emMovimento} arrastavel={arrastavel} />
        ))}
      </TrilhoEtapas>
      <DragOverlay dropAnimation={prefereMenosMovimento() ? null : undefined}>
        {arrastando ? (
          <div className="rotate-2 cursor-grabbing rounded-padrao shadow-lg motion-reduce:rotate-0">
            <ConteudoCartao lead={arrastando} nomes={nomes} />
          </div>
        ) : null}
      </DragOverlay>
      {folha ? (
        <FolhaMover key={`${folha.lead.id}-${folha.destino.id}`} lead={folha.lead} destino={folha.destino} aoFechar={() => setFolha(null)} />
      ) : null}
    </DndContext>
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
      <div ref={trilho} role="group" aria-label="Etapas do funil" className="relative flex items-start gap-4 overflow-x-auto pb-2">
        {children}
      </div>
      {haMais ? <p className="text-xs text-texto-suave">Role para ver mais etapas.</p> : null}
    </div>
  );
}

function ColunaEtapa({
  etapa,
  etapas,
  filtro,
  nomes,
  emMovimento,
  arrastavel,
}: {
  etapa: EtapaDaFila;
  etapas: readonly EtapaDaFila[];
  filtro: FiltroFila;
  nomes: Nomes;
  emMovimento: EmMovimento;
  arrastavel: boolean;
}) {
  const leads = useLeads({ ...filtro, etapaId: etapa.id }, 0, LIMITE_QUADRO);
  const { setNodeRef, isOver } = useDroppable({ id: etapa.id });
  const doServidor = leads.data?.itens ?? [];
  // Otimista: quem saiu desta coluna some, quem chegou aparece no topo até o servidor confirmar.
  const saindo = doServidor.filter((l) => emMovimento[l.id] && emMovimento[l.id]!.etapaId !== etapa.id).length;
  const chegando = Object.values(emMovimento)
    .filter((m) => m.etapaId === etapa.id && !doServidor.some((l) => l.id === m.lead.id))
    .map((m) => m.lead);
  const itens = [...chegando, ...doServidor.filter((l) => !emMovimento[l.id] || emMovimento[l.id]!.etapaId === etapa.id)];
  const total = (leads.data?.total ?? 0) - saindo + chegando.length;
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={`coluna-${etapa.id}`}
      className={cn(
        "flex w-72 shrink-0 flex-col gap-3 rounded-padrao border border-divisor bg-superficie p-3 transition-colors motion-reduce:transition-none",
        isOver && "border-marca bg-marca/5",
      )}
    >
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
      <ul className="flex min-h-16 flex-col gap-2">
        {itens.map((lead) => (
          <CartaoLead key={lead.id} lead={lead} etapas={etapas} nomes={nomes} arrastavel={arrastavel} />
        ))}
      </ul>
      {total > itens.length && !leads.isPending ? (
        <p className="text-xs text-texto-suave">Mostrando {formatarNumero(itens.length)} de {formatarNumero(total)}. Use a Lista para ver todos.</p>
      ) : null}
    </section>
  );
}

/** Cartão do lead: arrastável por mouse ou toque, com o menu "Mover para…" (teclado e alternativa). */
function CartaoLead({ lead, etapas, nomes, arrastavel }: { lead: RespostaLeadResumo; etapas: readonly EtapaDaFila[]; nomes: Nomes; arrastavel: boolean }) {
  const eu = useEuAtual();
  const trabalha = eu.capacidades.includes("leads.trabalhar");
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: lead.id, data: { lead }, disabled: !arrastavel });
  return (
    <li
      ref={setNodeRef}
      {...(arrastavel ? listeners : {})}
      className={cn("flex flex-col gap-2 rounded-padrao", arrastavel && "cursor-grab", isDragging && "opacity-40")}
    >
      <ConteudoCartao lead={lead} nomes={nomes}>
        {trabalha ? <MoverParaMenu lead={lead} etapas={etapas} nome={lead.nome ?? "Sem nome"} /> : null}
      </ConteudoCartao>
    </li>
  );
}

/** Corpo do cartão (também usado na cópia que acompanha o ponteiro ao arrastar). */
function ConteudoCartao({ lead, nomes, children }: { lead: RespostaLeadResumo; nomes: Nomes; children?: ReactNode }) {
  const nome = lead.nome ?? "Sem nome";
  const campanha = nomes.nomeCampanha(lead.campanhaId);
  const tarefa = lead.tarefa;
  return (
    <div className="flex flex-col gap-2 rounded-padrao border border-borda bg-fundo p-3">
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
      {children}
    </div>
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
    const decisao = decidirMovimento(lead, etapa);
    if (decisao === "nada") return;
    if (decisao === "folha") {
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

