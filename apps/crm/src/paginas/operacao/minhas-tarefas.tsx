import { useState } from "react";
import { Link } from "react-router";
import { BadgeEtapa, Botao, EstadoVazio, cn, focoVisivel } from "@mosaico-crm/ui";
import { useMeuAtendimento, useMinhasTarefas } from "../../api/trabalho";
import { useEuAtual } from "../../app/eu-atual";
import { formatarDataHora } from "../../componentes/formato";
import { Bloco, EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { Paginacao } from "../../componentes/paginacao";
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
              <Botao variante={a.disponivel ? "secundario" : "primario"} className="min-h-11" disabled={alterarDisponibilidade.isPending} onClick={() => void alternar()}>
                {a.disponivel ? "Ficar indisponível" : "Ficar disponível"}
              </Botao>
            </div>
            <p className="text-sm text-texto-suave">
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

/** Minhas tarefas de hoje (T1.6/T1.7): as abertas que vencem até o fim do dia, inclusive as atrasadas. */
export function MinhasTarefas() {
  const [deslocamento, setDeslocamento] = useState(0);
  const tarefas = useMinhasTarefas(deslocamento);
  const itens = tarefas.data?.itens ?? [];

  return (
    <Pagina titulo="Minhas tarefas" descricao="Suas próximas ações que vencem hoje ou já venceram. Abra o lead para concluir e criar a próxima.">
      <MeuAtendimento />
      {EstadoDaConsulta({ consulta: tarefas, rotulo: "as tarefas" }) ??
        (itens.length === 0 ? (
          <EstadoVazio titulo="Nenhuma tarefa para hoje." descricao="Quando um lead chegar para você, a primeira tarefa aparece aqui." />
        ) : (
          <>
            <ul aria-label="Tarefas de hoje" className="flex flex-col divide-y divide-divisor rounded-padrao border border-divisor bg-superficie">
              {itens.map(({ tarefa, lead }) => (
                <li key={tarefa.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex flex-col gap-0.5">
                    <p className="font-semibold text-texto">{tarefa.descricao}</p>
                    <p className="text-sm text-texto-suave">
                      {lead.nome ?? "Sem nome"} · {ROTULOS.jornada[lead.jornada]} · vence {formatarDataHora(tarefa.vencimento)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {tarefa.prazoEstourado ? <BadgeEtapa tom="erro">Prazo estourado</BadgeEtapa> : null}
                    <Link
                      to={`/leads/${encodeURIComponent(lead.id)}`}
                      aria-label={`Abrir o lead ${lead.nome ?? "sem nome"}`}
                      className={cn("inline-flex min-h-11 items-center rounded-padrao border border-borda px-4 text-sm font-medium text-texto hover:bg-marca-50", focoVisivel)}
                    >
                      Abrir lead
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
            <Paginacao total={tarefas.data?.total ?? 0} limite={tarefas.data?.limite ?? 20} deslocamento={deslocamento} aoMudar={setDeslocamento} />
          </>
        ))}
    </Pagina>
  );
}
