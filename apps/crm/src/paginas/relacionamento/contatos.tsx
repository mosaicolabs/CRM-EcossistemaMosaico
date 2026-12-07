import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { JORNADAS_API, type ConsultaContatos, type ItemContato } from "@mosaico-crm/contracts";
import { BadgeEtapa, EstadoCarregando, EstadoVazio, Input, Tabs, TabsList, TabsTrigger, cn, focoVisivel } from "@mosaico-crm/ui";
import { LIMITE_CONTATOS, useContatos } from "../../api/contatos";
import { tempoRelativo } from "../../componentes/formato";
import { Iniciais } from "../../componentes/iniciais";
import { EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { TabelaDados, useTabelaNaUrl, type ColunaDados, type DefFiltro } from "../../componentes/tabela-dados";
import { AlertaCarregamento } from "../../erros/alerta-carregamento";
import { BadgeSituacao, OPCOES_SITUACAO_AVALIACAO } from "../afiliados/badge-situacao";
import { ROTULO_SITUACAO } from "../afiliados/rotulos";
import { OPCOES } from "../configuracao/rotulos";
import { useNomesDaFila } from "../operacao/nomes-da-fila";

type Jornada = (typeof JORNADAS_API)[number];

/** Rótulos das abas: a jornada é separada, nunca fundida (regra 4 do workspace). */
const ABA: Record<Jornada, string> = {
  AFILIADO: "Afiliados",
  EMPRESA: "Empresas",
  COMPRADOR_PARCEIRO: "Compradores de parceiros",
};

/** Cabeçalho da coluna de detalhe, que muda com a jornada (cidade/UF, empresa ou conta). */
const DETALHE: Record<Jornada, string> = {
  AFILIADO: "Cidade/UF",
  EMPRESA: "Empresa",
  COMPRADOR_PARCEIRO: "Conta",
};

/** Frentes da Renda Mosaico (só AFILIADO). Nomes tipográficos, sem logo de parceiro (ECOSSISTEMA §2). */
const FRENTES = [
  { valor: "radio", rotulo: "Rádio 88 FM" },
  { valor: "canella", rotulo: "Canella & Santos" },
  { valor: "avenos", rotulo: "AVENOS" },
  { valor: "free", rotulo: "Free Automóveis" },
  { valor: "bravite", rotulo: "Bravite Tech" },
  { valor: "sem-preferencia", rotulo: "Sem preferência" },
];

const ATRASO_BUSCA_MS = 300;

/** Texto da busca depois de aparado, para a espera de 300 ms: só em estado local, nunca na URL (D8). */
function useBuscaComEspera(texto: string): string {
  const [busca, setBusca] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setBusca(texto.trim()), ATRASO_BUSCA_MS);
    return () => window.clearTimeout(t);
  }, [texto]);
  return busca;
}

/** Contatos por jornada (D7): abas, busca por POST e filtros facetados na URL, sem dado pessoal. */
export function Contatos() {
  const nomes = useNomesDaFila();
  // As abas vêm do servidor (`jornadas` dos rótulos): a mesma regra da busca, sem duplicar aqui.
  const visiveis: Jornada[] = nomes.rotulos.data?.jornadas ?? [];
  const [params, setParams] = useSearchParams();
  const pedida = params.get("jornada");
  const jornada: Jornada = visiveis.find((j) => j === pedida) ?? visiveis[0] ?? "EMPRESA";

  const [texto, setTexto] = useState("");
  const busca = useBuscaComEspera(texto);
  const buscaAtiva = busca.length >= 2 ? busca : "";

  const definicoes = useMemo<DefFiltro[]>(() => {
    const base: DefFiltro[] = [
      { chave: "etapaCategoria", rotulo: "Etapa", tipo: "opcao", opcoes: OPCOES.categoriaBase },
      { chave: "contaId", rotulo: "Conta", tipo: "id", opcoes: nomes.opcoes.contas },
      { chave: "responsavelId", rotulo: "Responsável", tipo: "id", opcoes: nomes.opcoes.responsaveis },
    ];
    // Só afiliados têm frente e situação da avaliação (Tarefa F): o filtro vai para a URL como os demais.
    return jornada === "AFILIADO"
      ? [
          ...base,
          { chave: "frente", rotulo: "Frente", tipo: "opcao", opcoes: FRENTES },
          { chave: "situacaoAvaliacao", rotulo: "Situação da avaliação", tipo: "opcao", opcoes: OPCOES_SITUACAO_AVALIACAO },
        ]
      : base;
  }, [jornada, nomes.opcoes.contas, nomes.opcoes.responsaveis]);
  const { filtros, pagina, definirPagina } = useTabelaNaUrl(definicoes);

  // Trocar de aba leva para a primeira página e limpa os filtros, que são de outra jornada.
  function trocarJornada(nova: Jornada) {
    setParams(
      (atual) => {
        const novo = new URLSearchParams(atual);
        novo.set("jornada", nova);
        for (const chave of ["contaId", "responsavelId", "etapaCategoria", "frente", "situacaoAvaliacao", "pagina"]) novo.delete(chave);
        return novo;
      },
      { replace: true },
    );
  }

  const valores = filtros.valores;
  const consulta: ConsultaContatos = {
    jornada,
    pagina,
    ...(buscaAtiva ? { busca: buscaAtiva } : {}),
    ...(valores["contaId"] ? { contaId: valores["contaId"] } : {}),
    ...(valores["responsavelId"] ? { responsavelId: valores["responsavelId"] } : {}),
    ...(valores["etapaCategoria"] ? { etapaCategoria: valores["etapaCategoria"] as ConsultaContatos["etapaCategoria"] } : {}),
    ...(jornada === "AFILIADO" && valores["frente"] ? { frente: valores["frente"] as ConsultaContatos["frente"] } : {}),
    ...(jornada === "AFILIADO" && valores["situacaoAvaliacao"]
      ? { situacaoAvaliacao: valores["situacaoAvaliacao"] as NonNullable<ConsultaContatos["situacaoAvaliacao"]> }
      : {}),
  };

  return (
    <Pagina titulo="Contatos" descricao="As pessoas captadas, separadas por jornada. Cada linha abre a ficha do lead.">
      {nomes.rotulos.isPending ? <EstadoCarregando rotulo="Carregando os contatos…" /> : null}
      <AlertaCarregamento erro={nomes.rotulos.isError ? nomes.rotulos.error : null} aoTentarNovamente={() => void nomes.rotulos.refetch()} />

      {visiveis.length > 0 ? (
        <>
          <Tabs value={jornada} onValueChange={(v) => trocarJornada(v as Jornada)}>
            <TabsList aria-label="Jornadas">
              {visiveis.map((j) => (
                <TabsTrigger key={j} value={j} className="min-h-11">
                  {ABA[j]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="flex max-w-md flex-col gap-1">
            <label htmlFor="busca-contatos" className="text-sm font-medium text-texto">
              Buscar
            </label>
            <Input
              id="busca-contatos"
              name="busca"
              type="search"
              value={texto}
              maxLength={80}
              autoComplete="off"
              placeholder="Nome, e-mail ou telefone"
              onChange={(e) => {
                setTexto(e.target.value);
                // Digitar uma busca nova começa da primeira página.
                definirPagina(1);
              }}
              className="min-h-11"
            />
            {texto.trim().length === 1 ? <p className="text-xs text-texto-suave">Digite ao menos 2 caracteres para buscar.</p> : null}
          </div>

          <ListaContatos jornada={jornada} consulta={consulta} pagina={pagina} aoMudarPagina={definirPagina} filtros={filtros} nomes={nomes} />
        </>
      ) : (
        <EstadoVazio titulo="Nenhum contato para o seu perfil" descricao="Os contatos aparecem quando você faz parte de uma fila de atendimento." />
      )}
    </Pagina>
  );
}

type Nomes = ReturnType<typeof useNomesDaFila>;

function ListaContatos({
  jornada,
  consulta,
  pagina,
  aoMudarPagina,
  filtros,
  nomes,
}: {
  jornada: Jornada;
  consulta: ConsultaContatos;
  pagina: number;
  aoMudarPagina: (p: number) => void;
  filtros: ReturnType<typeof useTabelaNaUrl>["filtros"];
  nomes: Nomes;
}) {
  const contatos = useContatos(consulta, nomes.escopo !== null);
  const estado = EstadoDaConsulta({ consulta: contatos, rotulo: "os contatos" });
  if (estado) return estado;
  return (
    <TabelaDados<ItemContato>
      rotulo={`Contatos: ${ABA[jornada]}`}
      colunas={colunasDeContatos(jornada)}
      dados={contatos.data?.itens ?? []}
      idDe={(c) => c.leadId}
      total={contatos.data?.total ?? 0}
      pagina={pagina}
      limite={LIMITE_CONTATOS}
      aoMudarPagina={aoMudarPagina}
      filtros={filtros}
      vazio={{
        titulo: "Nenhum contato nesta aba.",
        descricao: "Ajuste a busca ou os filtros. Os contatos aparecem aqui conforme chegam.",
      }}
    />
  );
}

/** Colunas da lista (modelo do Atomic CRM): iniciais e nome, detalhe, etapa com ícone, responsável e última atividade. */
function colunasDeContatos(jornada: Jornada): ColunaDados<ItemContato>[] {
  return [
    {
      id: "contato",
      cabecalho: "Contato",
      truncar: true,
      texto: (c) => c.nome ?? "Sem nome",
      celula: (c) => (
        <span className="flex min-w-0 items-center gap-3">
          <Iniciais nome={c.nome} />
          <Link
            to={`/leads/${encodeURIComponent(c.leadId)}`}
            className={cn("inline-flex min-h-11 items-center font-semibold text-texto underline-offset-2 hover:underline", focoVisivel)}
          >
            {c.nome ?? "Sem nome"}
          </Link>
        </span>
      ),
    },
    { id: "detalhe", cabecalho: DETALHE[jornada], truncar: true, texto: (c) => c.rotuloSecundario ?? "—" },
    // Situação da avaliação só na aba Afiliados (Tarefa F); o rótulo em texto vai junto do ícone.
    ...(jornada === "AFILIADO"
      ? [
          {
            id: "situacao",
            cabecalho: "Situação da avaliação",
            texto: (c: ItemContato) => (c.situacaoAvaliacao ? ROTULO_SITUACAO[c.situacaoAvaliacao] : "—"),
            celula: (c: ItemContato) => <BadgeSituacao situacao={c.situacaoAvaliacao} />,
          },
        ]
      : []),
    {
      id: "etapa",
      cabecalho: "Etapa",
      texto: (c) => c.etapa.nome,
      celula: (c) => (
        <BadgeEtapa categoria={c.etapa.categoriaBase} tom={c.etapa.categoriaBase === "PERDIDO" ? "erro" : c.etapa.categoriaBase === "GANHO" ? "sucesso" : "neutro"}>
          {c.etapa.nome}
        </BadgeEtapa>
      ),
    },
    { id: "responsavel", cabecalho: "Responsável", texto: (c) => c.responsavel ?? "Sem responsável" },
    {
      id: "atividade",
      cabecalho: "Última atividade",
      texto: (c) => tempoRelativo(c.ultimaAtividadeEm),
      celula: (c) => <span className="tabular-nums">{tempoRelativo(c.ultimaAtividadeEm)}</span>,
    },
  ];
}
