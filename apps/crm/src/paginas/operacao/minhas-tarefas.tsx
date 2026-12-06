import { Link } from "react-router";
import type { RespostaMinhasTarefas } from "@mosaico-crm/contracts";
import { BadgeEtapa, Button, cn, focoVisivel } from "@mosaico-crm/ui";
import { LIMITE_FILA, useMeuAtendimento, useMinhasTarefas } from "../../api/trabalho";
import { useEuAtual } from "../../app/eu-atual";
import { formatarDataHora } from "../../componentes/formato";
import { Bloco, EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { TabelaDados, useTabelaNaUrl, type ColunaDados, type DefFiltro } from "../../componentes/tabela-dados";
import { useExecutar } from "../../erros/executar";
import { DIAS } from "../configuracao/grade-horario";
import { ROTULOS } from "../configuracao/rotulos";

/** Disponibilidade de quem está logado: só recebe lead no rodízio quem está disponível e no horário. */
function MeuAtendimento() {
  const eu = useEuAtual();
  const { consulta, alterarDisponibilidade } = useMeuAtendimento();
  const disponibilidade = useExecutar({ acao: "mudar a disponibilidade" });
  const a = consulta.data;

  async function alternar() {
    if (!a) return;
    await disponibilidade.executar(
      () => alterarDisponibilidade.mutateAsync(!a.disponivel),
      a.disponivel ? "Você está indisponível." : "Você está disponível.",
    );
  }

  return (
    <Bloco titulo="Meu atendimento" descricao="Você recebe leads novos no rodízio só quando está disponível e dentro do seu horário de trabalho.">
      {EstadoDaConsulta({ consulta, rotulo: "a sua disponibilidade" }) ??
        (a ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <BadgeEtapa tom={a.disponivel ? "sucesso" : "neutro"}>{a.disponivel ? "Disponível" : "Indisponível"}</BadgeEtapa>
              <Button variant={a.disponivel ? "outline" : "default"} className="min-h-11" carregando={alterarDisponibilidade.isPending} onClick={() => void alternar()}>
                {a.disponivel ? "Ficar indisponível" : "Ficar disponível"}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Horário de trabalho:{" "}
              {a.horarioTrabalho && a.horarioTrabalho.length > 0
                ? a.horarioTrabalho.map((i) => `${DIAS[i.dia] ?? i.dia} ${i.inicio}–${i.fim}`).join("; ")
                : "não definido. Peça ao CEO para definir (Filas → Carteira → Horário de trabalho)."}
            </p>
            {eu.capacidades.includes("filas.configurar") ? (
              <Link
                to={`/configuracao/atendentes/${encodeURIComponent(eu.id)}`}
                className={cn("inline-flex min-h-11 items-center self-start text-sm font-medium text-texto underline underline-offset-2", focoVisivel)}
              >
                Definir meu horário de trabalho
              </Link>
            ) : null}
          </div>
        ) : null)}
    </Bloco>
  );
}

type TarefaDoDia = RespostaMinhasTarefas["itens"][number];
const SEM_FILTROS: readonly DefFiltro[] = [];

const COLUNAS: ColunaDados<TarefaDoDia>[] = [
  { id: "tarefa", cabecalho: "Tarefa", texto: ({ tarefa }) => tarefa.descricao, truncar: true },
  {
    id: "lead",
    cabecalho: "Lead",
    texto: ({ lead }) => lead.nome ?? "Sem nome",
    truncar: true,
    celula: ({ lead }) => (
      <Link
        to={`/leads/${encodeURIComponent(lead.id)}`}
        aria-label={`Abrir o lead ${lead.nome ?? "sem nome"}`}
        className={cn("font-medium text-foreground underline underline-offset-2 hover:text-marca", focoVisivel)}
      >
        {lead.nome ?? "Sem nome"}
      </Link>
    ),
  },
  { id: "jornada", cabecalho: "Jornada", texto: ({ lead }) => ROTULOS.jornada[lead.jornada] },
  { id: "vencimento", cabecalho: "Vence", texto: ({ tarefa }) => formatarDataHora(tarefa.vencimento), celula: ({ tarefa }) => <span className="tabular-nums">{formatarDataHora(tarefa.vencimento)}</span> },
  {
    id: "prazo",
    cabecalho: "Prazo",
    celula: ({ tarefa }) => (tarefa.prazoEstourado ? <BadgeEtapa tom="erro">Prazo estourado</BadgeEtapa> : <span className="text-muted-foreground">No prazo</span>),
  },
];

/** Minhas tarefas de hoje (T1.6/T1.7): as abertas que vencem até o fim do dia, inclusive as atrasadas. */
export function MinhasTarefas() {
  const { pagina, definirPagina } = useTabelaNaUrl(SEM_FILTROS);
  const tarefas = useMinhasTarefas((pagina - 1) * LIMITE_FILA);

  return (
    <Pagina titulo="Minhas tarefas" descricao="Suas próximas ações que vencem hoje ou já venceram. Abra o lead para concluir e criar a próxima.">
      <MeuAtendimento />
      {EstadoDaConsulta({ consulta: tarefas, rotulo: "as tarefas" }) ?? (
        <TabelaDados<TarefaDoDia>
          rotulo="Tarefas de hoje"
          colunas={COLUNAS}
          dados={tarefas.data?.itens ?? []}
          idDe={({ tarefa }) => tarefa.id}
          total={tarefas.data?.total ?? 0}
          pagina={pagina}
          limite={tarefas.data?.limite ?? LIMITE_FILA}
          aoMudarPagina={definirPagina}
          vazio={{ titulo: "Nenhuma tarefa para hoje.", descricao: "Quando um lead chegar para você, a primeira tarefa aparece aqui." }}
        />
      )}
    </Pagina>
  );
}
