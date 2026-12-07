import { useId, useMemo, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import {
  AGRUPAMENTOS_FUNIL_API,
  JORNADAS_API,
  type AgrupamentoFunilApi,
  type KpiPainel,
  type KpiPainelAfiliados,
  type RespostaNumerosFunil,
  type RespostaPainelAfiliados,
  type RespostaPainelEquipe,
  type RespostaPainelFunil,
} from "@mosaico-crm/contracts";
import { Card, CardContent, CardDescription, CardHeader, EstadoVazio, Skeleton, Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow, cn } from "@mosaico-crm/ui";
import { useEuAtual } from "../../app/eu-atual";
import { usePainelAfiliados, usePainelEquipe, usePainelFunil, type FiltroPainel } from "../../api/painel";
import { useRotulosDaFila, type JornadaApi } from "../../api/trabalho";
import { CampoSelecao, CampoTexto, type OpcaoSelecao } from "../../componentes/campos";
import { FUSO, formatarDataHora, formatarNumero } from "../../componentes/formato";
import { EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { OPCOES, ROTULOS } from "../configuracao/rotulos";
import { DefinicaoKpi } from "./definicao-kpi";
import { GraficoFunil } from "./grafico-funil";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const DIAS_PADRAO = 30;

const ROTULO_AGRUPAMENTO: Record<AgrupamentoFunilApi, string> = { jornada: "Jornada", conta: "Conta", campanha: "Campanha", nicho: "Nicho" };
const OPCOES_AGRUPAMENTO: OpcaoSelecao[] = AGRUPAMENTOS_FUNIL_API.map((a) => ({ valor: a, rotulo: ROTULO_AGRUPAMENTO[a] }));

/** Hoje no fuso da operação, `AAAA-MM-DD`. */
function hojeLocal(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function diasAntes(data: string, dias: number): string {
  const [a, m, d] = data.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, d - dias)).toISOString().slice(0, 10);
}

// A data do filtro é um dia do calendário (sem hora): formata em UTC para o dia não deslocar.
const dataCurta = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
const formatarData = (data: string): string => {
  const [a, m, d] = data.split("-").map(Number) as [number, number, number];
  return dataCurta.format(new Date(Date.UTC(a, m - 1, d)));
};
const percentual = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const doisDigitos = new Intl.NumberFormat("pt-BR", { minimumIntegerDigits: 2 });

function formatarConversao(v: number | null): string {
  return v === null ? "—" : percentual.format(v);
}

/** Minutos úteis em texto curto ("45 min úteis", "2 h 05 min úteis"); sem medida, traço. */
export function formatarMinutosUteis(v: number | null): string {
  if (v === null) return "—";
  const total = Math.round(v);
  if (total < 60) return `${total} min úteis`;
  return `${Math.floor(total / 60)} h ${doisDigitos.format(total % 60)} min úteis`;
}

/** Mediana com a contagem ao lado: quantos leads foram medidos ("2 h 00 min úteis (3 leads medidos)"). */
export function formatarMediana(v: number | null, medidos: number): string {
  return `${formatarMinutosUteis(v)} (${medidos === 1 ? "1 lead medido" : `${medidos} leads medidos`})`;
}

/** Cabeçalho de coluna com a definição do KPI. */
function ColunaKpi({ kpi, rotulo }: { kpi: KpiPainel | KpiPainelAfiliados; rotulo?: string }) {
  return (
    <TableHead scope="col">
      <DefinicaoKpi kpi={kpi} {...(rotulo ? { rotulo } : {})} />
    </TableHead>
  );
}

/** Moldura das tabelas do painel: borda e rolagem horizontal, com a legenda como primeira filha. */
function TabelaPainel({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <Table>{children}</Table>
    </div>
  );
}

/** Seção do painel em cartão shadcn: título (h2) e descrição no topo, conteúdo abaixo. */
function BlocoPainel({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col">
      <Card>
        <CardHeader>
          <h2 id={id} className="text-lg leading-none font-semibold">
            {titulo}
          </h2>
          {descricao ? <CardDescription>{descricao}</CardDescription> : null}
        </CardHeader>
        <CardContent className="flex min-w-0 flex-col gap-4">{children}</CardContent>
      </Card>
    </section>
  );
}

/** Esqueleto no lugar da seção enquanto a consulta carrega; o texto para leitor de tela fica oculto. */
function CarregandoPainel({ rotulo, altura }: { rotulo: string; altura: string }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-2">
      <span className="sr-only">{rotulo}</span>
      <Skeleton aria-hidden="true" className={cn("w-full", altura)} />
    </div>
  );
}

const Numero = ({ valor }: { valor: string | number }) => (
  <TableCell className="tabular-nums">{typeof valor === "number" ? formatarNumero(valor) : valor}</TableCell>
);

/**
 * Painel inicial (T1.9): funil e equipe, por período e comparado ao anterior. Tudo sai por
 * jornada (nunca somado). Cada KPI mostra definição e fonte no mouse e no foco do teclado.
 */
export function PainelInicial() {
  const [params, setParams] = useSearchParams();
  const rotulos = useRotulosDaFila();
  const escopo = rotulos.data?.escopo ?? null;
  const contas = useMemo(() => (rotulos.data?.contas ?? []).map((c): OpcaoSelecao => ({ valor: c.id, rotulo: c.nome })), [rotulos.data]);
  const campanhas = (rotulos.data?.campanhas ?? []).map((c): OpcaoSelecao => ({ valor: c.id, rotulo: c.nome }));
  const nichos = (rotulos.data?.nichos ?? []).map((c): OpcaoSelecao => ({ valor: c.id, rotulo: c.nome }));
  // D7: o gestor de parceiro sempre escolhe uma conta da carteira (o servidor exige e confere).
  const contaObrigatoria = escopo === "CONTAS";

  const hoje = hojeLocal();
  const ler = (chave: string, padrao: string, formato: RegExp) => {
    const v = params.get(chave);
    return v && formato.test(v) ? v : padrao;
  };
  const fim = ler("fim", hoje, DATA);
  const inicio = ler("inicio", diasAntes(fim, DIAS_PADRAO - 1), DATA);
  const agrupamentoUrl = params.get("agrupamento");
  const agrupamento: AgrupamentoFunilApi = (AGRUPAMENTOS_FUNIL_API as readonly string[]).includes(agrupamentoUrl ?? "")
    ? (agrupamentoUrl as AgrupamentoFunilApi)
    : "jornada";
  const jornadaUrl = params.get("jornada");
  const jornada = jornadaUrl && (JORNADAS_API as readonly string[]).includes(jornadaUrl) ? (jornadaUrl as JornadaApi) : undefined;
  const idDe = (chave: string) => {
    const v = params.get(chave);
    return v && UUID.test(v) ? v : undefined;
  };
  const contaUrl = idDe("contaId");
  const contaId = contaObrigatoria ? (contas.some((c) => c.valor === contaUrl) ? contaUrl : contas[0]?.valor) : contaUrl;

  const filtro: FiltroPainel = { inicio, fim, jornada, contaId, campanhaId: idDe("campanhaId"), nichoId: idDe("nichoId") };
  // Espera os rótulos (o escopo diz se a conta é obrigatória): nenhum pedido sai sem a conta do gestor.
  const pronto = rotulos.isSuccess && (!contaObrigatoria || contaId !== undefined);
  const funil = usePainelFunil(filtro, agrupamento, pronto);
  const equipe = usePainelEquipe(filtro, pronto);
  // Seção Afiliados (plano 005, Tarefa G): só quem avalia afiliados, e só quando os filtros não a
  // restringem a outra jornada, conta, campanha ou nicho (afiliados não têm essas dimensões).
  const eu = useEuAtual();
  const mostraAfiliados =
    eu.capacidades.includes("afiliados.avaliar") && (jornada === undefined || jornada === "AFILIADO") && contaId === undefined && filtro.campanhaId === undefined && filtro.nichoId === undefined;
  const afiliados = usePainelAfiliados({ inicio, fim }, pronto && mostraAfiliados);

  function mudar(chave: string, valor: string) {
    const novo = new URLSearchParams(params);
    if (valor === "") novo.delete(chave);
    else novo.set(chave, valor);
    setParams(novo, { replace: true });
  }

  return (
    <Pagina
      titulo="Painel"
      descricao="Funil e equipe do período escolhido, comparados ao período anterior de mesmo tamanho. As jornadas aparecem sempre separadas."
    >
      <form role="search" aria-label="Filtros do painel" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => e.preventDefault()}>
        <CampoTexto rotulo="Início do período" type="date" value={inicio} max={fim} required onChange={(e) => DATA.test(e.target.value) && mudar("inicio", e.target.value)} />
        <CampoTexto rotulo="Fim do período" type="date" value={fim} min={inicio} required onChange={(e) => DATA.test(e.target.value) && mudar("fim", e.target.value)} />
        {escopo === "JORNADA" ? null : (
          <CampoSelecao rotulo="Jornada" opcoes={OPCOES.jornada} opcaoVazia="Todas, separadas" value={jornada ?? ""} onChange={(e) => mudar("jornada", e.target.value)} />
        )}
        {contaObrigatoria && contas.length > 1 ? (
          <CampoSelecao rotulo="Conta" opcoes={contas} value={contaId ?? ""} onChange={(e) => mudar("contaId", e.target.value)} />
        ) : !contaObrigatoria && contas.length > 1 ? (
          <CampoSelecao rotulo="Conta" opcoes={contas} opcaoVazia="Todas" value={contaId ?? ""} onChange={(e) => mudar("contaId", e.target.value)} />
        ) : null}
        {campanhas.length > 0 ? (
          <CampoSelecao rotulo="Campanha" opcoes={campanhas} opcaoVazia="Todas" value={filtro.campanhaId ?? ""} onChange={(e) => mudar("campanhaId", e.target.value)} />
        ) : null}
        {nichos.length > 0 ? (
          <CampoSelecao rotulo="Nicho" opcoes={nichos} opcaoVazia="Todos" value={filtro.nichoId ?? ""} onChange={(e) => mudar("nichoId", e.target.value)} />
        ) : null}
        <CampoSelecao rotulo="Agrupar o funil por" opcoes={OPCOES_AGRUPAMENTO} value={agrupamento} onChange={(e) => mudar("agrupamento", e.target.value)} />
      </form>

      <p className="text-sm text-muted-foreground">Metas: [PENDENTE]. Nenhuma meta foi definida pela gestão; o painel mostra só o que aconteceu.</p>

      {EstadoDaConsulta({ consulta: rotulos, rotulo: "os filtros" }) ?? (
        <>
          <BlocoPainel titulo="Funil" descricao={`Leads que entraram de ${formatarData(inicio)} a ${formatarData(fim)}, pela situação de hoje.`}>
            {funil.isPending ? (
              <CarregandoPainel rotulo="Carregando o funil…" altura="h-64" />
            ) : (
              (EstadoDaConsulta({ consulta: funil, rotulo: "o funil" }) ?? (funil.data ? <SecaoFunil dados={funil.data} /> : null))
            )}
          </BlocoPainel>
          <BlocoPainel titulo="Equipe e prazos" descricao="Tempo até o primeiro contato dos leads do período e a situação de agora.">
            {equipe.isPending ? (
              <CarregandoPainel rotulo="Carregando a equipe…" altura="h-40" />
            ) : (
              (EstadoDaConsulta({ consulta: equipe, rotulo: "a equipe" }) ?? (equipe.data ? <SecaoEquipe dados={equipe.data} /> : null))
            )}
          </BlocoPainel>
          {mostraAfiliados ? (
            <BlocoPainel
              titulo="Afiliados (Renda Mosaico)"
              descricao="Cadastros da Renda Mosaico recebidos no período, pela situação de hoje. Não se somam a empresas nem a compradores."
            >
              {afiliados.isPending ? (
                <CarregandoPainel rotulo="Carregando os afiliados…" altura="h-40" />
              ) : (
                (EstadoDaConsulta({ consulta: afiliados, rotulo: "os afiliados" }) ?? (afiliados.data ? <SecaoAfiliados dados={afiliados.data} /> : null))
              )}
            </BlocoPainel>
          ) : null}
        </>
      )}
    </Pagina>
  );
}

function CelulasNumeros({ n, anterior }: { n: RespostaNumerosFunil; anterior: RespostaNumerosFunil }) {
  return (
    <>
      <Numero valor={n.entradas} />
      <Numero valor={n.novos} />
      <Numero valor={n.emAndamento} />
      <Numero valor={n.ganhos} />
      <Numero valor={n.perdidos} />
      <Numero valor={formatarConversao(n.conversao)} />
      <Numero valor={anterior.entradas} />
      <Numero valor={anterior.ganhos} />
      <Numero valor={formatarConversao(anterior.conversao)} />
    </>
  );
}

function SecaoFunil({ dados }: { dados: RespostaPainelFunil }) {
  const porJornada = dados.agrupamento === "jornada";
  const anterior = `${formatarData(dados.anterior.inicio)} a ${formatarData(dados.anterior.fim)}`;
  if (dados.linhas.length === 0) {
    return <EstadoVazio titulo="Nenhum lead neste período." descricao="Ajuste o período ou os filtros." />;
  }
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {porJornada ? <GraficoFunil linhas={dados.linhas} /> : null}
      <div className="min-w-0">
        <TabelaPainel>
          <TableCaption className="caption-top px-4 py-3 text-left text-sm font-semibold text-texto">{porJornada ? "Funil por jornada" : `Funil por jornada e ${ROTULO_AGRUPAMENTO[dados.agrupamento].toLowerCase()}`}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Jornada</TableHead>
              {porJornada ? null : <TableHead scope="col">{ROTULO_AGRUPAMENTO[dados.agrupamento]}</TableHead>}
              <ColunaKpi kpi="entradas" />
              <ColunaKpi kpi="novos" />
              <ColunaKpi kpi="emAndamento" />
              <ColunaKpi kpi="ganhos" />
              <ColunaKpi kpi="perdidos" />
              <ColunaKpi kpi="conversao" />
              <ColunaKpi kpi="entradas" rotulo={`Entradas (${anterior})`} />
              <ColunaKpi kpi="ganhos" rotulo={`Ganhos (${anterior})`} />
              <ColunaKpi kpi="conversao" rotulo={`Conversão (${anterior})`} />
            </TableRow>
          </TableHeader>
          <TableBody>
            {dados.linhas.map((l) => (
              <TableRow key={`${l.jornada}-${l.chave?.id ?? "sem"}`}>
                <TableHead scope="row">{ROTULOS.jornada[l.jornada]}</TableHead>
                {porJornada ? null : <TableCell>{l.chave?.nome ?? "Sem " + ROTULO_AGRUPAMENTO[dados.agrupamento].toLowerCase()}</TableCell>}
                <CelulasNumeros n={l.atual} anterior={l.anterior} />
              </TableRow>
            ))}
          </TableBody>
        </TabelaPainel>
      </div>
    </div>
  );
}

function SecaoEquipe({ dados }: { dados: RespostaPainelEquipe }) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <TabelaPainel>
          <TableCaption className="caption-top px-4 py-3 text-left text-sm font-semibold text-texto">Equipe e prazos por jornada</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Jornada</TableHead>
              <ColunaKpi kpi="tempoPrimeiroContato" />
              <ColunaKpi kpi="aguardandoPrimeiroContato" />
              <ColunaKpi kpi="semHorario" />
              <ColunaKpi kpi="leadsParados" />
              <ColunaKpi kpi="tarefasAtrasadas" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {dados.porJornada.map((l) => (
              <TableRow key={l.jornada}>
                <TableHead scope="row">{ROTULOS.jornada[l.jornada]}</TableHead>
                <Numero valor={formatarMediana(l.tempoPrimeiroContato.medianaMinutosUteis, l.tempoPrimeiroContato.medidos)} />
                <Numero valor={l.tempoPrimeiroContato.aguardando} />
                <Numero valor={l.tempoPrimeiroContato.semHorario} />
                <Numero valor={l.leadsParados} />
                <Numero valor={l.tarefasAtrasadas} />
              </TableRow>
            ))}
          </TableBody>
        </TabelaPainel>
      </div>

      {dados.porAtendente.length === 0 ? (
        <EstadoVazio titulo="Nenhum atendimento no período." descricao="O desempenho por atendente aparece quando houver leads com responsável." />
      ) : (
        <div>
          <TabelaPainel>
            <TableCaption className="caption-top px-4 py-3 text-left text-sm font-semibold text-texto">Desempenho por atendente, por jornada</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Atendente</TableHead>
                <TableHead scope="col">Jornada</TableHead>
                <ColunaKpi kpi="entradas" />
                <ColunaKpi kpi="ganhos" />
                <ColunaKpi kpi="perdidos" />
                <ColunaKpi kpi="tempoPrimeiroContato" />
                <ColunaKpi kpi="leadsParados" />
                <ColunaKpi kpi="tarefasAtrasadas" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {dados.porAtendente.map((l) => (
                <TableRow key={`${l.jornada}-${l.responsavelId ?? "sem"}`}>
                  <TableHead scope="row">{l.responsavelId === null ? "Sem responsável" : (l.responsavelNome ?? "—")}</TableHead>
                  <TableCell>{ROTULOS.jornada[l.jornada]}</TableCell>
                  <Numero valor={l.entradas} />
                  <Numero valor={l.ganhos} />
                  <Numero valor={l.perdidos} />
                  <Numero valor={formatarMediana(l.medianaMinutosUteis, l.medidos)} />
                  <Numero valor={l.leadsParados} />
                  <Numero valor={l.tarefasAtrasadas} />
                </TableRow>
              ))}
            </TableBody>
          </TabelaPainel>
        </div>
      )}
      <p className="text-xs text-muted-foreground">Números de agora calculados em {formatarDataHora(dados.referencia)}.</p>
    </div>
  );
}

const formatarHoras = (v: number | null): string => (v === null ? "—" : `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(v)} h`);

/** Afiliados do período: uma linha, com a definição de cada KPI no cabeçalho. Sem total com outras jornadas. */
function SecaoAfiliados({ dados }: { dados: RespostaPainelAfiliados }) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <TabelaPainel>
        <TableCaption className="caption-top px-4 py-3 text-left text-sm font-semibold text-texto">Afiliados por situação de hoje</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Jornada</TableHead>
            <ColunaKpi kpi="cadastros" />
            <ColunaKpi kpi="emAvaliacao" />
            <ColunaKpi kpi="semAvaliacao" />
            <ColunaKpi kpi="aprovados" />
            <ColunaKpi kpi="recusados" />
            <ColunaKpi kpi="liberados" />
            <ColunaKpi kpi="tempoMedioAvaliacaoHoras" />
            <ColunaKpi kpi="mornos" />
            <ColunaKpi kpi="frios" />
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableHead scope="row">{ROTULOS.jornada.AFILIADO}</TableHead>
            <Numero valor={dados.cadastros} />
            <Numero valor={dados.emAvaliacao} />
            <Numero valor={dados.semAvaliacao} />
            <Numero valor={dados.aprovados} />
            <Numero valor={dados.recusados} />
            <Numero valor={dados.liberados} />
            <Numero valor={formatarHoras(dados.tempoMedioAvaliacaoHoras)} />
            <Numero valor={dados.mornos} />
            <Numero valor={dados.frios} />
          </TableRow>
        </TableBody>
      </TabelaPainel>
      {dados.cadastros === 0 ? (
        <EstadoVazio titulo="Nenhum cadastro de afiliado neste período." descricao="Ajuste o período. Os números aparecem quando a captação receber cadastros." />
      ) : null}
    </div>
  );
}
