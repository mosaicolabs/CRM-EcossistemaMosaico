import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { JORNADAS_API, type RespostaLeadResumo } from "@mosaico-crm/contracts";
import {
  BadgeEtapa,
  CampoSelecao,
  EstadoVazio,
  Tabela,
  TabelaCabecalho,
  TabelaCabecalhoCelula,
  TabelaCelula,
  TabelaCorpo,
  TabelaLegenda,
  TabelaLinha,
  cn,
  focoVisivel,
  type OpcaoSelecao,
} from "@mosaico-crm/ui";
import { RECURSOS, useOpcoes } from "../../api/recursos";
import { useLeads, useRotulosDaFila, type FiltroFila, type JornadaApi } from "../../api/trabalho";
import { useEuAtual } from "../../app/eu-atual";
import { formatarDataHora } from "../../componentes/formato";
import { MARCADOR_FOCO } from "./acoes-lead";
import { EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { AlertaCarregamento } from "../../erros/alerta-carregamento";
import { Paginacao } from "../../componentes/paginacao";
import { ROTULOS, OPCOES } from "../configuracao/rotulos";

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

const features = tableFeatures({});
const coluna = createColumnHelper<typeof features, RespostaLeadResumo>();

/**
 * Fila de leads por jornada (T1.7), com os filtros do plano mestre. `reserva`: a fila reserva do
 * CEO (`naReserva=true`). O servidor filtra pela visibilidade de quem chama.
 */
export function FilaLeads({ reserva = false }: { reserva?: boolean }) {
  const eu = useEuAtual();
  const [params, setParams] = useSearchParams();
  const filtro = lerFiltro(params, reserva);
  const deslocamento = Math.max(0, Number(params.get("deslocamento")) || 0);
  const leads = useLeads(filtro, deslocamento);

  // Nomes de conta, campanha, nicho e etapa: a API devolve só os que estão na visibilidade de quem
  // chama (atendente, gestores e CEO). Nomes de pessoa: só quem gerencia usuários.
  const rotulos = useRotulosDaFila();
  const usuarios = useOpcoes(RECURSOS.usuarios, (u) => u.nome, eu.capacidades.includes("usuarios.gerenciar"));

  const opcoes = useMemo(() => {
    const r = rotulos.data;
    const paraOpcao = (l: { id: string; nome: string }): OpcaoSelecao => ({ valor: l.id, rotulo: l.nome });
    return {
      escopo: r?.escopo ?? null,
      contas: (r?.contas ?? []).map(paraOpcao),
      nomeConta: new Map((r?.contas ?? []).map((c) => [c.id, c.nome])),
      campanhas: (r?.campanhas ?? []).map(paraOpcao),
      nichos: (r?.nichos ?? []).map(paraOpcao),
      etapas: (r?.etapas ?? []).map((e): OpcaoSelecao => ({ valor: e.id, rotulo: `${e.funilNome}: ${e.nome}` })),
      nomeEtapa: new Map((r?.etapas ?? []).map((e) => [e.id, e.nome])),
    };
  }, [rotulos.data]);

  const nomeResponsavel = useMemo(
    () => (id: string | null) => {
      if (id === null) return "Sem responsável";
      if (id === eu.id) return "Você";
      const nome = usuarios.nomeDe(id);
      return nome === "—" ? "Outra pessoa" : nome;
    },
    [eu.id, usuarios],
  );

  const colunas = useMemo(
    () =>
      coluna.columns([
        coluna.accessor("nome", {
          header: "Lead",
          cell: (info) => (
            <Link
              to={`/leads/${encodeURIComponent(info.row.original.id)}`}
              className={cn("inline-flex min-h-11 items-center font-semibold text-texto underline-offset-2 hover:underline", focoVisivel)}
            >
              {info.getValue() ?? "Sem nome"}
            </Link>
          ),
        }),
        coluna.accessor("jornada", { header: "Jornada", cell: (info) => ROTULOS.jornada[info.getValue()] }),
        coluna.accessor("contaId", { header: "Conta", cell: (info) => opcoes.nomeConta.get(info.getValue()) ?? "—" }),
        coluna.accessor("etapaId", {
          header: "Etapa",
          cell: (info) => opcoes.nomeEtapa.get(info.getValue()) ?? ROTULOS.categoriaBase[info.row.original.categoriaBase],
        }),
        coluna.accessor("responsavelId", { header: "Responsável", cell: (info) => nomeResponsavel(info.getValue()) }),
        coluna.accessor("tarefa", {
          header: "Próxima ação",
          cell: (info) => {
            const t = info.getValue();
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
        }),
        coluna.display({
          id: "sinais",
          header: "Sinais",
          cell: (info) => (
            <div className="flex flex-wrap gap-1">
              {info.row.original.morno ? <BadgeEtapa tom="marca">Morno</BadgeEtapa> : null}
              {info.row.original.naReserva ? <BadgeEtapa tom="aviso">Na reserva</BadgeEtapa> : null}
              {info.row.original.estado !== "ABERTO" ? <BadgeEtapa>{info.row.original.estado === "GANHO" ? "Ganho" : "Perdido"}</BadgeEtapa> : null}
            </div>
          ),
        }),
        coluna.accessor("criadoEm", { header: "Recebido em", cell: (info) => formatarDataHora(info.getValue()) }),
      ]),
    [opcoes, nomeResponsavel],
  );

  const dados = useMemo(() => leads.data?.itens ?? [], [leads.data]);
  const tabela = useTable({ features, columns: colunas, data: dados, getRowId: (l) => l.id });

  function mudar(chave: string, valor: string) {
    const novo = new URLSearchParams(params);
    if (valor === "") novo.delete(chave);
    else novo.set(chave, valor);
    novo.delete("deslocamento");
    setParams(novo, { replace: true });
  }

  const titulo = reserva ? "Fila reserva" : "Fila de leads";
  const opcoesResponsavel: OpcaoSelecao[] = usuarios.opcoes.length > 0 ? usuarios.opcoes : [{ valor: eu.id, rotulo: "Só os meus" }];

  return (
    <Pagina
      titulo={titulo}
      descricao={
        reserva
          ? "Leads que chegaram sem atendente disponível e ficaram com você. Abra cada lead para trabalhar."
          : "Os leads que você pode ver, com dono, prazo e próxima ação. Os filtros se combinam."
      }
    >
      <form role="search" aria-label="Filtros da fila" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => e.preventDefault()}>
        {/* O gestor de afiliados só vê a jornada AFILIADO: o filtro de jornada não teria escolha. */}
        {opcoes.escopo === "JORNADA" ? null : (
          <CampoSelecao
            rotulo="Jornada"
            opcoes={OPCOES.jornada}
            opcaoVazia="Todas"
            value={filtro.jornada ?? ""}
            onChange={(e) => mudar("jornada", e.target.value)}
          />
        )}
        {/* D7: com mais de uma conta visível (o gestor de parceiro com várias contas na carteira), seletor de conta. */}
        {opcoes.contas.length > 1 ? (
          <CampoSelecao rotulo="Conta" opcoes={opcoes.contas} opcaoVazia="Todas" value={filtro.contaId ?? ""} onChange={(e) => mudar("contaId", e.target.value)} />
        ) : null}
        {opcoes.campanhas.length > 0 ? (
          <CampoSelecao
            rotulo="Campanha"
            opcoes={opcoes.campanhas}
            opcaoVazia="Todas"
            value={filtro.campanhaId ?? ""}
            onChange={(e) => mudar("campanhaId", e.target.value)}
          />
        ) : null}
        {opcoes.nichos.length > 0 ? (
          <CampoSelecao rotulo="Nicho" opcoes={opcoes.nichos} opcaoVazia="Todos" value={filtro.nichoId ?? ""} onChange={(e) => mudar("nichoId", e.target.value)} />
        ) : null}
        {opcoes.etapas.length > 0 ? (
          <CampoSelecao rotulo="Etapa" opcoes={opcoes.etapas} opcaoVazia="Todas" value={filtro.etapaId ?? ""} onChange={(e) => mudar("etapaId", e.target.value)} />
        ) : null}
        <CampoSelecao
          rotulo="Responsável"
          opcoes={opcoesResponsavel}
          opcaoVazia="Todos"
          value={filtro.responsavelId ?? ""}
          onChange={(e) => mudar("responsavelId", e.target.value)}
        />
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
          <Marcador rotulo="Só prazo estourado" marcado={filtro.prazoEstourado === true} aoMudar={(v) => mudar("prazoEstourado", v ? "true" : "")} />
          <Marcador rotulo="Só mornos" marcado={filtro.morno === true} aoMudar={(v) => mudar("morno", v ? "true" : "")} />
        </div>
      </form>

      <AlertaCarregamento erro={rotulos.isError ? rotulos.error : null} aoTentarNovamente={() => void rotulos.refetch()} />
      <AlertaCarregamento erro={usuarios.consulta.isError ? usuarios.consulta.error : null} aoTentarNovamente={() => void usuarios.consulta.refetch()} />
      {EstadoDaConsulta({ consulta: leads, rotulo: "a fila" }) ??
        (dados.length === 0 ? (
          <EstadoVazio titulo="Nenhum lead nesta fila." descricao="Ajuste os filtros ou aguarde novos envios. A lista se atualiza sozinha quando chega aviso." />
        ) : (
          <>
            <Tabela>
              <TabelaLegenda>{titulo}</TabelaLegenda>
              <TabelaCabecalho>
                {tabela.getHeaderGroups().map((grupo) => (
                  <TabelaLinha key={grupo.id}>
                    {grupo.headers.map((h) => (
                      <TabelaCabecalhoCelula key={h.id}>{h.isPlaceholder ? null : <tabela.FlexRender header={h} />}</TabelaCabecalhoCelula>
                    ))}
                  </TabelaLinha>
                ))}
              </TabelaCabecalho>
              <TabelaCorpo>
                {tabela.getRowModel().rows.map((linha) => (
                  <TabelaLinha key={linha.id}>
                    {linha.getAllCells().map((celula) => (
                      <TabelaCelula key={celula.id}>
                        <tabela.FlexRender cell={celula} />
                      </TabelaCelula>
                    ))}
                  </TabelaLinha>
                ))}
              </TabelaCorpo>
            </Tabela>
            <Paginacao
              total={leads.data?.total ?? 0}
              limite={leads.data?.limite ?? 20}
              deslocamento={deslocamento}
              aoMudar={(d) => mudar("deslocamento", d === 0 ? "" : String(d))}
            />
          </>
        ))}
    </Pagina>
  );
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
      <input type="checkbox" className="h-4 w-4 accent-marca" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} />
      {rotulo}
    </label>
  );
}
