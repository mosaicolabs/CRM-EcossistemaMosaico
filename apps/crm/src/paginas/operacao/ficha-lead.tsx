import type { ReactNode } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeftIcon, LinkIcon } from "lucide-react";
import type { RespostaFichaLead, RespostaItemLinha } from "@mosaico-crm/contracts";
import { BadgeEtapa, Card, CardContent, cn, focoVisivel, Icone } from "@mosaico-crm/ui";
import { Iniciais } from "../../componentes/iniciais";
import { useFichaLead, useFunilDoLead, useLinhaDoTempo } from "../../api/trabalho";
import { useEuAtual } from "../../app/eu-atual";
import { formatarDataHora } from "../../componentes/formato";
import { Bloco, EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { AlertaCarregamento } from "../../erros/alerta-carregamento";
import { ROTULOS } from "../configuracao/rotulos";
import { texto } from "../afiliados/rotulos";
import { BlocoAvaliacao } from "../afiliados/bloco-avaliacao";
import { AdicionarNota, ConcluirTarefa, CorrigirEtapa, EntregarAoParceiro, MoverEtapa, ResumoTarefa } from "./acoes-lead";
import { useNomesDaFila } from "./nomes-da-fila";

const TEXTO_LINHA: Record<RespostaItemLinha["tipo"], string> = {
  RECEBIDO: "Lead recebido",
  REENVIO: "Formulário enviado de novo",
  ATRIBUICAO: "Atribuído",
  REDISTRIBUICAO: "Redistribuído",
  ETAPA: "Etapa alterada",
  NOTA: "Nota",
  TAREFA_CRIADA: "Tarefa criada",
  TAREFA_CONCLUIDA: "Tarefa concluída",
  TAREFA_CANCELADA: "Tarefa cancelada",
};

const linkSimples = cn("inline-flex min-h-11 items-center gap-2 font-medium text-texto underline underline-offset-2", focoVisivel);

function Dados({ itens }: { itens: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3">
      {itens.map(([termo, valor]) => (
        <div key={termo} className="flex flex-col gap-0.5">
          <dt className="text-xs font-medium text-texto-suave">{termo}</dt>
          <dd className="text-sm text-texto">{valor === null || valor === "" ? "—" : valor}</dd>
        </div>
      ))}
    </dl>
  );
}


/** Dados da jornada (sem nome e contato: esses ficam no cabeçalho e no bloco de contato). */
function dadosDaJornada(f: RespostaFichaLead): [string, ReactNode][] {
  const d = f.detalhes;
  if (!d) return [];
  if (d.jornada === "EMPRESA") return [["Empresa", d.empresa], ["Serviço", texto("servico", d.servico)], ["Objetivo", d.objetivo]];
  if (d.jornada === "AFILIADO") {
    return [
      ["Cidade", `${d.cidade}/${d.uf}`],
      ["Experiência com vendas", texto("vendas", d.vendas)],
      ["Segmentos", d.segmentos.map((c) => texto("segmento", c)).join(", ")],
      ["Frente", texto("frente", d.frente)],
      ["Pagamento", texto("pagamento", d.pagamento)],
      ["Como conheceu", texto("origem", d.comoConheceu)],
      ["Indicação", d.indicacao],
      ["Interesse", d.interesse ? `${texto("frente", d.interesse.produto)} (${formatarDataHora(d.interesse.em)})` : null],
    ];
  }
  return Object.entries(d.respostas ?? {}).map(([k, v]): [string, ReactNode] => [k, v]);
}

/** Ficha do lead (T1.7): dados, atribuição, funil, tarefa, notas, linha do tempo e "possível mesmo contato". */
export function FichaLead() {
  const { id = "" } = useParams();
  // Trocar de lead (link "registro relacionado") recomeça os formulários do zero.
  return <ConteudoFicha key={id} id={id} />;
}

function ConteudoFicha({ id }: { id: string }) {
  const eu = useEuAtual();
  const nomes = useNomesDaFila();
  const ficha = useFichaLead(id);
  const funil = useFunilDoLead(id);
  const linha = useLinhaDoTempo(id);
  const trabalha = eu.capacidades.includes("leads.trabalhar");
  const avalia = eu.capacidades.includes("afiliados.avaliar");
  // Gestor pode corrigir a etapa de lead que está com o parceiro (plano 006, D10); o servidor confere a carteira.
  const corrigeEtapaDoParceiro = trabalha && (eu.perfil === "CEO" || eu.perfil === "GESTOR_PARCEIRO");

  const voltar = (
    <Link to="/leads" className={linkSimples}>
      <Icone icone={ArrowLeftIcon} size={18} />
      Voltar à fila
    </Link>
  );

  const estado = EstadoDaConsulta({ consulta: ficha, rotulo: "o lead" });
  if (estado || !ficha.data) {
    return (
      <Pagina titulo="Lead" acoes={voltar}>
        {estado}
      </Pagina>
    );
  }

  const f = ficha.data;
  const etapas = funil.data?.etapas ?? [];
  const etapaAtual = etapas.find((e) => e.id === f.lead.etapaId);
  const nomeEtapa = (etapaId: string | null | undefined) => (etapaId ? (etapas.find((e) => e.id === etapaId)?.nome ?? "—") : "—");
  const mesmo = f.possivelMesmoContato;
  const contato = f.contato;
  const categoria = f.lead.categoriaBase;

  return (
    <Pagina titulo={`Lead: ${f.lead.nome ?? "Sem nome"}`} descricao={`${ROTULOS.jornada[f.lead.jornada]} · recebido em ${formatarDataHora(f.lead.criadoEm)}`} acoes={voltar}>
      <Card>
        <CardContent className="flex flex-wrap items-center gap-4">
          <Iniciais nome={f.lead.nome} className="size-12 text-sm" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="truncate text-lg font-semibold text-texto" title={f.lead.nome ?? "Sem nome"}>
              {f.lead.nome ?? "Sem nome"}
            </p>
            <p className="text-sm text-texto-suave">{ROTULOS.jornada[f.lead.jornada]}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <BadgeEtapa categoria={categoria} tom={f.lead.estado === "ABERTO" ? "marca" : "neutro"}>
              {etapaAtual?.nome ?? ROTULOS.categoriaBase[categoria]}
            </BadgeEtapa>
            {f.lead.morno ? <BadgeEtapa tom="marca">Morno</BadgeEtapa> : null}
            {f.lead.naReserva ? <BadgeEtapa tom="aviso">Na reserva</BadgeEtapa> : null}
            {f.controleEtapa === "PARCEIRO" ? <BadgeEtapa tom="marca">Com o parceiro</BadgeEtapa> : null}
            <span className="text-texto-suave">{f.lead.responsavelId === null ? "Sem responsável" : `Responsável: ${nomes.nomeResponsavel(f.lead.responsavelId)}`}</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Bloco titulo="Próxima ação" descricao="Concluir a tarefa exige a próxima ação, ou encerrar o lead numa etapa final.">
            {f.tarefaAberta ? (
              <>
                <ResumoTarefa tarefa={f.tarefaAberta} />
                {trabalha ? <ConcluirTarefa leadId={f.lead.id} tarefa={f.tarefaAberta} etapas={etapas} /> : null}
              </>
            ) : (
              <p className="text-sm text-texto-suave">Nenhuma tarefa aberta{f.lead.estado !== "ABERTO" ? ": o lead está encerrado." : "."}</p>
            )}
          </Bloco>

          {trabalha && f.lead.jornada === "COMPRADOR_PARCEIRO" && f.lead.estado === "ABERTO" && f.entregueEm === null ? (
            <Bloco
              titulo="Entregar ao parceiro"
              descricao="[PENDENTE: o que o parceiro passa a ver e efeito na próxima ação; base LGPD]"
            >
              <EntregarAoParceiro leadId={f.lead.id} />
            </Bloco>
          ) : null}

          {trabalha ? (
            <Bloco titulo="Nova nota">
              <AdicionarNota leadId={f.lead.id} />
            </Bloco>
          ) : null}

        {avalia && f.detalhes?.jornada === "AFILIADO" ? (
          <BlocoAvaliacao leadId={f.lead.id} frente={f.detalhes.frente} interesse={f.detalhes.interesse?.produto ?? null} />
        ) : null}

        <Bloco titulo="Linha do tempo">
          {EstadoDaConsulta({ consulta: linha, rotulo: "a linha do tempo" }) ?? (
            <ol className="flex flex-col gap-3">
              {[...(linha.data?.itens ?? [])].reverse().map((item) => (
                <li key={`${item.tipo}-${item.id}`} className="flex flex-col gap-0.5 border-l-2 border-marca-200 pl-3">
                  <p className="text-sm font-semibold text-texto">
                    {TEXTO_LINHA[item.tipo]}
                    <span className="ml-2 text-xs font-normal text-texto-suave">{formatarDataHora(item.em)}</span>
                    {item.atorContaPortalId ? <span className="ml-2 text-xs font-normal text-texto-suave">Parceiro</span> : null}
                  </p>
                  {item.tipo === "NOTA" ? <p className="whitespace-pre-wrap text-sm text-texto">{item.texto}</p> : null}
                  {item.descricao ? (
                    <p className="text-sm text-texto">
                      {item.descricao}
                      {item.vencimento ? ` (vence ${formatarDataHora(item.vencimento)})` : ""}
                    </p>
                  ) : null}
                  {item.tipo === "ETAPA" ? (
                    <p className="text-sm text-texto">
                      {nomeEtapa(item.etapaAnteriorId)} → {nomeEtapa(item.etapaId)}
                      {item.motivo ? ` · motivo: ${item.motivo}` : ""}
                    </p>
                  ) : null}
                  {item.tipo === "ATRIBUICAO" || item.tipo === "REDISTRIBUICAO" ? (
                    <p className="text-sm text-texto">
                      {item.responsavelId == null ? "Sem responsável" : `Responsável: ${nomes.nomeResponsavel(item.responsavelId)}`}
                      {item.naReserva ? " (fila reserva)" : ""}
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </Bloco>
        </div>

        <aside aria-label="Dados do lead" className="flex flex-col gap-6">
          <Bloco titulo="Contato">
            <Dados itens={[["Telefone", contato?.telefone ?? null], ["E-mail", contato?.email ?? null]]} />
          </Bloco>

          <Bloco titulo="Dados da jornada">
            {dadosDaJornada(f).length > 0 ? <Dados itens={dadosDaJornada(f)} /> : <p className="text-sm text-texto-suave">Sem dados desta jornada.</p>}
          </Bloco>

          <Bloco titulo="Etapa">
            <div className="flex flex-col gap-1 text-sm">
              <span className="text-texto-suave">no funil {funil.data?.nome ?? "—"}</span>
              {f.motivoPerda ? <span className="text-texto-suave">Motivo da perda: {f.motivoPerda}</span> : null}
              {f.entregueEm ? <span className="text-texto-suave">Entregue em {formatarDataHora(f.entregueEm)}</span> : null}
            </div>
            {f.controleEtapa === "PARCEIRO" && !corrigeEtapaDoParceiro ? (
              <p className="text-sm text-texto-suave">Só o parceiro move a etapa deste lead.</p>
            ) : f.controleEtapa === "PARCEIRO" ? (
              etapas.length > 0 ? <CorrigirEtapa ficha={f} etapas={etapas} /> : null
            ) : trabalha && etapas.length > 0 ? (
              <MoverEtapa ficha={f} etapas={etapas} />
            ) : null}
            <AlertaCarregamento erro={funil.isError ? funil.error : null} aoTentarNovamente={() => void funil.refetch()} />
          </Bloco>

          <Bloco titulo="Origem e UTM">
            {f.atribuicoes.length === 0 ? <p className="text-sm text-texto-suave">Sem dados de origem.</p> : null}
            <ul className="flex flex-col gap-4">
              {f.atribuicoes.map((a) => (
                <li key={a.reciboId}>
                  <Dados
                    itens={[
                      ["Recebido em", formatarDataHora(a.recebidoEm)],
                      ["Origem", a.origem],
                      ["utm_source", a.utm.source],
                      ["utm_medium", a.utm.medium],
                      ["utm_campaign", a.utm.campaign],
                      ["utm_content", a.utm.content],
                      ["utm_term", a.utm.term],
                      ["Clique de anúncio", a.fbclid ? "Meta (fbclid)" : a.gclid ? "Google (gclid)" : null],
                    ]}
                  />
                </li>
              ))}
            </ul>
          </Bloco>

          {mesmo.visiveis.length > 0 || mesmo.haOutrosRelacionados ? (
            <Bloco titulo="Relacionados">
              <div role="note" aria-label="Possível mesmo contato" className="flex flex-col gap-2 text-sm text-texto">
                <p>
                  <strong className="font-semibold">Possível mesmo contato.</strong> Há outro registro com o mesmo telefone ou e-mail. Os registros não são unidos:
                  cada jornada segue separada.
                </p>
                {mesmo.visiveis.length > 0 ? (
                  <ul className="flex flex-col">
                    {mesmo.visiveis.map((outro, i) => (
                      <li key={outro}>
                        <Link to={`/leads/${encodeURIComponent(outro)}`} className={linkSimples}>
                          <Icone icone={LinkIcon} size={16} />
                          Abrir registro relacionado {mesmo.visiveis.length > 1 ? i + 1 : ""}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {mesmo.haOutrosRelacionados ? <p className="text-texto-suave">Há registro relacionado fora do seu acesso.</p> : null}
              </div>
            </Bloco>
          ) : null}
        </aside>
      </div>
    </Pagina>
  );
}
