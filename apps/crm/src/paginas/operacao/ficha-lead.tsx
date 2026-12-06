import type { ReactNode } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeftIcon, LinkIcon } from "lucide-react";
import type { RespostaFichaLead, RespostaItemLinha } from "@mosaico-crm/contracts";
import { BadgeEtapa, cn, focoVisivel, Icone } from "@mosaico-crm/ui";
import { useFichaLead, useFunilDoLead, useLinhaDoTempo } from "../../api/trabalho";
import { useEuAtual } from "../../app/eu-atual";
import { formatarDataHora } from "../../componentes/formato";
import { Bloco, EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { AlertaCarregamento } from "../../erros/alerta-carregamento";
import { ROTULOS } from "../configuracao/rotulos";
import { AdicionarNota, ConcluirTarefa, MoverEtapa, ResumoTarefa } from "./acoes-lead";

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
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {itens.map(([termo, valor]) => (
        <div key={termo} className="flex flex-col gap-0.5">
          <dt className="text-xs font-medium text-texto-suave">{termo}</dt>
          <dd className="text-sm text-texto">{valor === null || valor === "" ? "—" : valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Rótulos legíveis dos códigos dos formulários: serviços com os nomes oficiais da Mosaico e os
 * textos de opção do site (Renda Mosaico). Código desconhecido aparece como veio.
 */
const TEXTO_DO_CODIGO = {
  servico: {
    "diagnostico-de-vendas": "Diagnóstico de vendas",
    "geracao-de-leads": "Geração de leads",
    "consultoria-comercial": "Consultoria comercial",
    "operacao-de-vendas": "Operação de vendas",
    "palestras-comerciais": "Palestras comerciais",
    "nao-sei": "Não sei",
  },
  vendas: { atual: "Sim, trabalha com vendas hoje", passado: "Sim, já trabalhou", nao: "Ainda não" },
  segmento: {
    comercio: "Comércio e varejo",
    industria: "Empresários e indústria",
    liberais: "Profissionais liberais",
    saude: "Saúde e odontologia",
    automotivo: "Automotivo",
    imobiliario: "Imobiliário e construção",
    alimentacao: "Alimentação e eventos",
    "terceiro-setor": "Igrejas e terceiro setor",
    publico: "Setor público",
    outro: "Outro",
  },
  frente: {
    "sem-preferencia": "Sem preferência",
    radio: "Mídia em rádio",
    canella: "Canella & Santos (contabilidade)",
    avenos: "AVENOS (sonorização)",
    free: "Free Automóveis (veículos)",
    bravite: "Bravite Tech (tecnologia)",
  },
  pagamento: { mei: "MEI", rpa: "RPA", indefinido: "Ainda não sabe" },
  origem: { indicacao: "Indicação de alguém", instagram: "Instagram", linkedin: "LinkedIn", evento: "Evento ou palestra", outro: "Outro" },
} as const satisfies Record<string, Record<string, string>>;

const texto = (grupo: keyof typeof TEXTO_DO_CODIGO, codigo: string): string =>
  (TEXTO_DO_CODIGO[grupo] as Record<string, string>)[codigo] ?? codigo;

function detalhes(f: RespostaFichaLead): [string, ReactNode][] {
  const d = f.detalhes;
  const contato: [string, ReactNode][] = [
    ["Telefone", f.contato?.telefone ?? null],
    ["E-mail", f.contato?.email ?? null],
  ];
  if (!d) return contato;
  if (d.jornada === "EMPRESA") return [["Nome", d.nome], ...contato, ["Empresa", d.empresa], ["Serviço", texto("servico", d.servico)], ["Objetivo", d.objetivo]];
  if (d.jornada === "AFILIADO") {
    return [
      ["Nome", d.nome],
      ...contato,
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
  return [["Nome", d.nome], ...contato, ...Object.entries(d.respostas ?? {}).map(([k, v]): [string, ReactNode] => [k, v])];
}

/** Ficha do lead (T1.7): dados, atribuição, funil, tarefa, notas, linha do tempo e "possível mesmo contato". */
export function FichaLead() {
  const { id = "" } = useParams();
  // Trocar de lead (link "registro relacionado") recomeça os formulários do zero.
  return <ConteudoFicha key={id} id={id} />;
}

function ConteudoFicha({ id }: { id: string }) {
  const eu = useEuAtual();
  const ficha = useFichaLead(id);
  const funil = useFunilDoLead(id);
  const linha = useLinhaDoTempo(id);
  const trabalha = eu.capacidades.includes("leads.trabalhar");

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
  const pessoa = (pid: string | null | undefined) => (pid === null || pid === undefined ? "ninguém" : pid === eu.id ? "você" : "outra pessoa");
  const mesmo = f.possivelMesmoContato;

  return (
    <Pagina titulo={`Lead: ${f.lead.nome ?? "Sem nome"}`} descricao={`${ROTULOS.jornada[f.lead.jornada]} · recebido em ${formatarDataHora(f.lead.criadoEm)}`} acoes={voltar}>
      {mesmo.visiveis.length > 0 || mesmo.haOutrosRelacionados ? (
        <div role="note" aria-label="Possível mesmo contato" className="flex flex-col gap-2 rounded-padrao border border-marca-200 bg-marca-50 px-4 py-3 text-sm text-texto">
          <p>
            <strong className="font-semibold">Possível mesmo contato.</strong> Há outro registro com o mesmo telefone ou e-mail. Os registros não são
            unidos: cada jornada segue separada.
          </p>
          {mesmo.visiveis.length > 0 ? (
            <ul className="flex flex-wrap gap-x-4">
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
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Bloco titulo="Dados">
          <Dados itens={detalhes(f)} />
        </Bloco>

        <Bloco titulo="Funil">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-texto-suave">Etapa atual:</span>
            <BadgeEtapa tom={f.lead.estado === "ABERTO" ? "marca" : "neutro"}>{etapaAtual?.nome ?? ROTULOS.categoriaBase[f.lead.categoriaBase]}</BadgeEtapa>
            {funil.data ? <span className="text-texto-suave">no funil {funil.data.nome}</span> : null}
            {f.lead.morno ? <BadgeEtapa tom="marca">Morno</BadgeEtapa> : null}
            {f.lead.naReserva ? <BadgeEtapa tom="aviso">Na reserva</BadgeEtapa> : null}
          </div>
          <p className="text-sm text-texto-suave">Responsável: {f.lead.responsavelId === null ? "sem responsável" : pessoa(f.lead.responsavelId)}</p>
          {f.motivoPerda ? <p className="text-sm text-texto-suave">Motivo da perda: {f.motivoPerda}</p> : null}
          {trabalha && etapas.length > 0 ? <MoverEtapa ficha={f} etapas={etapas} /> : null}
          <AlertaCarregamento erro={funil.isError ? funil.error : null} aoTentarNovamente={() => void funil.refetch()} />
        </Bloco>

        <Bloco titulo="Tarefa">
          {f.tarefaAberta ? (
            <>
              <ResumoTarefa tarefa={f.tarefaAberta} />
              {trabalha ? <ConcluirTarefa leadId={f.lead.id} tarefa={f.tarefaAberta} etapas={etapas} /> : null}
            </>
          ) : (
            <p className="text-sm text-texto-suave">Nenhuma tarefa aberta{f.lead.estado !== "ABERTO" ? ": o lead está encerrado." : "."}</p>
          )}
        </Bloco>

        <Bloco titulo="Atribuição">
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
      </div>

      {trabalha ? (
        <Bloco titulo="Nova nota">
          <AdicionarNota leadId={f.lead.id} />
        </Bloco>
      ) : null}

      <Bloco titulo="Linha do tempo">
        {EstadoDaConsulta({ consulta: linha, rotulo: "a linha do tempo" }) ?? (
          <ol className="flex flex-col gap-3">
            {[...(linha.data?.itens ?? [])].reverse().map((item) => (
              <li key={`${item.tipo}-${item.id}`} className="flex flex-col gap-0.5 border-l-2 border-marca-200 pl-3">
                <p className="text-sm font-semibold text-texto">
                  {TEXTO_LINHA[item.tipo]}
                  <span className="ml-2 text-xs font-normal text-texto-suave">{formatarDataHora(item.em)}</span>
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
                    Para {pessoa(item.responsavelId)}
                    {item.naReserva ? " (fila reserva)" : ""}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </Bloco>
    </Pagina>
  );
}
