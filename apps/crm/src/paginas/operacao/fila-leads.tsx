import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { JORNADAS_API, type RespostaLeadResumo } from "@mosaico-crm/contracts";
import { BadgeEtapa, Button, cn, focoVisivel } from "@mosaico-crm/ui";
import { LIMITE_FILA, useLeads, type FiltroFila, type JornadaApi } from "../../api/trabalho";
import { CampoSelecao, nomeDoRotulo } from "../../componentes/campos";
import { formatarDataHora } from "../../componentes/formato";
import { EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { TabelaDados, useTabelaNaUrl, type ColunaDados } from "../../componentes/tabela-dados";
import { AlertaCarregamento } from "../../erros/alerta-carregamento";
import { ROTULOS, OPCOES } from "../configuracao/rotulos";
import { MARCADOR_FOCO } from "./acoes-lead";
import { QuadroFunil } from "./quadro-funil";
import { useNomesDaFila } from "./nomes-da-fila";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILTROS_ID = ["contaId", "campanhaId", "nichoId", "etapaId", "responsavelId"] as const;

/** Os filtros vivem na URL (só ids e valores fixos, nunca nome ou contato): voltar da ficha os mantém. */
function lerFiltro(params: URLSearchParams, reserva: boolean): FiltroFila {
  const filtro: FiltroFila = {};
  const jornada = params.get("jornada");
  if (jornada && (JORNADAS_API as readonly string[]).includes(jornada)) filtro.jornada = jornada as JornadaApi;
  for (const chave of FILTROS_ID) {
    const valor = params.get(chave);
    if (valor && UUID.test(valor)) filtro[chave] = valor;
  }
  if (params.get("prazoEstourado") === "true") filtro.prazoEstourado = true;
  if (params.get("morno") === "true") filtro.morno = true;
  if (reserva) filtro.naReserva = true;
  return filtro;
}

/**
 * Fila de leads por jornada (T1.7), em Lista ou Quadro (D11). `modo` e `funil` vão na URL, junto
 * dos filtros. `reserva`: a fila reserva do CEO (`naReserva=true`), só em lista. O servidor filtra
 * pela visibilidade de quem chama.
 */
export function FilaLeads({ reserva = false }: { reserva?: boolean }) {
  const [params, setParams] = useSearchParams();
  const filtro = lerFiltro(params, reserva);
  const quadro = !reserva && params.get("modo") === "quadro";
  const funilBruto = params.get("funil");
  const funilId = funilBruto && UUID.test(funilBruto) ? funilBruto : null;
  const nomes = useNomesDaFila();
  const { pagina, definirPagina } = useTabelaNaUrl([]);

  // Filtros e modo mudam a lista: a página volta para a 1.
  function mudar(valores: Record<string, string>) {
    setParams(
      (atual) => {
        const novo = new URLSearchParams(atual);
        for (const [chave, valor] of Object.entries(valores)) {
          if (valor === "") novo.delete(chave);
          else novo.set(chave, valor);
        }
        novo.delete("pagina");
        return novo;
      },
      { replace: true },
    );
  }

  const titulo = reserva ? "Fila reserva" : "Fila de leads";
  const { opcoes } = nomes;

  return (
    <Pagina
      titulo={titulo}
      descricao={
        reserva
          ? "Leads que chegaram sem atendente disponível e ficaram com você. Abra cada lead para trabalhar."
          : "Os leads que você pode ver, com dono, prazo e próxima ação. Os filtros se combinam."
      }
    >
      {reserva ? null : (
        <div role="group" aria-label="Modo de exibição" className="flex flex-wrap gap-2">
          <Button
            variant={quadro ? "outline" : "default"}
            aria-pressed={!quadro}
            className="min-h-11"
            onClick={() => mudar({ modo: "lista" })}
          >
            Lista
          </Button>
          <Button variant={quadro ? "default" : "outline"} aria-pressed={quadro} className="min-h-11" onClick={() => mudar({ modo: "quadro" })}>
            Quadro
          </Button>
        </div>
      )}

      <form role="search" aria-label="Filtros da fila" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => e.preventDefault()}>
        {quadro ? (
          <CampoSelecao
            rotulo="Funil"
            opcoes={nomes.funis}
            opcaoVazia="Escolha um funil"
            value={funilId ?? ""}
            onChange={(e) => mudar({ funil: e.target.value })}
          />
        ) : null}
        {/* O gestor de afiliados só vê a jornada AFILIADO: o filtro de jornada não teria escolha. */}
        {nomes.escopo === "JORNADA" ? null : (
          <CampoSelecao rotulo="Jornada" opcoes={OPCOES.jornada} opcaoVazia="Todas" value={filtro.jornada ?? ""} onChange={(e) => mudar({ jornada: e.target.value })} />
        )}
        {/* D7: com mais de uma conta visível (o gestor de parceiro com várias contas na carteira), seletor de conta. */}
        {opcoes.contas.length > 1 ? (
          <CampoSelecao rotulo="Conta" opcoes={opcoes.contas} opcaoVazia="Todas" value={filtro.contaId ?? ""} onChange={(e) => mudar({ contaId: e.target.value })} />
        ) : null}
        {opcoes.campanhas.length > 0 ? (
          <CampoSelecao rotulo="Campanha" opcoes={opcoes.campanhas} opcaoVazia="Todas" value={filtro.campanhaId ?? ""} onChange={(e) => mudar({ campanhaId: e.target.value })} />
        ) : null}
        {opcoes.nichos.length > 0 ? (
          <CampoSelecao rotulo="Nicho" opcoes={opcoes.nichos} opcaoVazia="Todos" value={filtro.nichoId ?? ""} onChange={(e) => mudar({ nichoId: e.target.value })} />
        ) : null}
        {/* No quadro, cada coluna já é uma etapa: o filtro de etapa só vale na lista. */}
        {!quadro && opcoes.etapas.length > 0 ? (
          <CampoSelecao rotulo="Etapa" opcoes={opcoes.etapas} opcaoVazia="Todas" value={filtro.etapaId ?? ""} onChange={(e) => mudar({ etapaId: e.target.value })} />
        ) : null}
        <CampoSelecao
          rotulo="Responsável"
          opcoes={opcoes.responsaveis}
          opcaoVazia="Todos"
          value={filtro.responsavelId ?? ""}
          onChange={(e) => mudar({ responsavelId: e.target.value })}
        />
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
          <Marcador rotulo="Só prazo estourado" marcado={filtro.prazoEstourado === true} aoMudar={(v) => mudar({ prazoEstourado: v ? "true" : "" })} />
          <Marcador rotulo="Só mornos" marcado={filtro.morno === true} aoMudar={(v) => mudar({ morno: v ? "true" : "" })} />
        </div>
      </form>

      <AlertaCarregamento erro={nomes.rotulos.isError ? nomes.rotulos.error : null} aoTentarNovamente={() => void nomes.rotulos.refetch()} />
      <AlertaCarregamento erro={nomes.usuarios.consulta.isError ? nomes.usuarios.consulta.error : null} aoTentarNovamente={() => void nomes.usuarios.consulta.refetch()} />

      {quadro ? (
        <QuadroFunil funilId={funilId} filtro={filtro} nomes={nomes} />
      ) : (
        <ListaLeads titulo={titulo} filtro={filtro} reserva={reserva} pagina={pagina} aoMudarPagina={definirPagina} nomes={nomes} />
      )}
    </Pagina>
  );
}

type Nomes = ReturnType<typeof useNomesDaFila>;

/** Lista da fila: a tabela de dados (TabelaDados) com paginação na URL. */
function ListaLeads({
  titulo,
  filtro,
  reserva,
  pagina,
  aoMudarPagina,
  nomes,
}: {
  titulo: string;
  filtro: FiltroFila;
  reserva: boolean;
  pagina: number;
  aoMudarPagina: (p: number) => void;
  nomes: Nomes;
}) {
  const leads = useLeads(filtro, (pagina - 1) * LIMITE_FILA);
  const colunas = useMemo(() => colunasDaLista(nomes), [nomes]);
  const estado = EstadoDaConsulta({ consulta: leads, rotulo: "a fila" });
  if (estado) return estado;
  return (
    <TabelaDados<RespostaLeadResumo>
      rotulo={titulo}
      colunas={colunas}
      dados={leads.data?.itens ?? []}
      idDe={(lead) => lead.id}
      total={leads.data?.total ?? 0}
      pagina={pagina}
      limite={leads.data?.limite ?? LIMITE_FILA}
      aoMudarPagina={aoMudarPagina}
      vazio={{
        titulo: reserva ? "Nenhum lead na fila reserva." : "Nenhum lead nesta fila.",
        descricao: "Ajuste os filtros ou aguarde novos envios. A lista se atualiza sozinha quando chega aviso.",
      }}
    />
  );
}

function colunasDaLista(nomes: Nomes): ColunaDados<RespostaLeadResumo>[] {
  return [
    {
      id: "lead",
      cabecalho: "Lead",
      truncar: true,
      texto: (l) => l.nome ?? "Sem nome",
      celula: (l) => (
        <Link
          to={`/leads/${encodeURIComponent(l.id)}`}
          className={cn("inline-flex min-h-11 items-center font-semibold text-texto underline-offset-2 hover:underline", focoVisivel)}
        >
          {l.nome ?? "Sem nome"}
        </Link>
      ),
    },
    { id: "jornada", cabecalho: "Jornada", texto: (l) => ROTULOS.jornada[l.jornada] },
    { id: "conta", cabecalho: "Conta", texto: (l) => nomes.nomeConta(l.contaId) },
    {
      id: "etapa",
      cabecalho: "Etapa",
      texto: (l) => nomes.nomeEtapa(l.etapaId) ?? ROTULOS.categoriaBase[l.categoriaBase],
      celula: (l) => (
        <BadgeEtapa categoria={l.categoriaBase} tom={l.categoriaBase === "PERDIDO" ? "erro" : l.categoriaBase === "GANHO" ? "sucesso" : "neutro"}>
          {nomes.nomeEtapa(l.etapaId) ?? ROTULOS.categoriaBase[l.categoriaBase]}
        </BadgeEtapa>
      ),
    },
    { id: "responsavel", cabecalho: "Responsável", texto: (l) => nomes.nomeResponsavel(l.responsavelId) },
    {
      id: "tarefa",
      cabecalho: "Próxima ação",
      texto: (l) => l.tarefa?.descricao ?? "Sem tarefa aberta",
      celula: (l) => {
        const t = l.tarefa;
        if (!t) return <span className="text-texto-suave">Sem tarefa aberta</span>;
        return (
          <div className="flex flex-col gap-1">
            <span>{t.descricao}</span>
            <span className="text-xs text-texto-suave">Vence {formatarDataHora(t.vencimento)}</span>
            {t.prazoEstourado ? (
              <BadgeEtapa tom="erro" className="self-start">
                Prazo estourado
              </BadgeEtapa>
            ) : null}
          </div>
        );
      },
    },
    {
      id: "sinais",
      cabecalho: "Sinais",
      texto: (l) => [l.morno ? "Morno" : "", l.naReserva ? "Na reserva" : "", l.estado !== "ABERTO" ? (l.estado === "GANHO" ? "Ganho" : "Perdido") : ""].filter(Boolean).join(", ") || "—",
      celula: (l) => (
        <div className="flex flex-wrap gap-1">
          {l.morno ? <BadgeEtapa tom="marca">Morno</BadgeEtapa> : null}
          {l.naReserva ? <BadgeEtapa tom="aviso">Na reserva</BadgeEtapa> : null}
          {l.estado !== "ABERTO" ? <BadgeEtapa>{l.estado === "GANHO" ? "Ganho" : "Perdido"}</BadgeEtapa> : null}
        </div>
      ),
    },
    { id: "recebido", cabecalho: "Recebido em", texto: (l) => formatarDataHora(l.criadoEm), celula: (l) => <span className="tabular-nums">{formatarDataHora(l.criadoEm)}</span> },
  ];
}

/** Caixa de marcação com área clicável de 44 px. */
function Marcador({ rotulo, marcado, aoMudar }: { rotulo: string; marcado: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <label
      className={cn(
        "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-padrao border border-borda bg-superficie px-3 text-sm font-medium text-texto has-[:checked]:border-marca has-[:checked]:bg-marca-50",
        MARCADOR_FOCO,
      )}
    >
      <input type="checkbox" name={nomeDoRotulo(rotulo)} className="h-4 w-4 accent-marca" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} />
      {rotulo}
    </label>
  );
}
