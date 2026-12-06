import { Link, useParams } from "react-router";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { cn, focoVisivel, Icone } from "@mosaico-crm/ui";
import { RECURSOS, useOpcoes } from "../../api/recursos";
import { useAtendente } from "../../api/trabalho";
import { Bloco, EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { GradeHorario } from "./grade-horario";

/**
 * Horário de trabalho de um atendente (só o CEO). O rodízio só entrega lead a quem está ativo,
 * disponível e dentro deste horário. Sem valor de fábrica (D4).
 */
export function AtendenteHorario() {
  const { usuarioId = "" } = useParams();
  const { consulta, definirHorario } = useAtendente(usuarioId);
  const usuarios = useOpcoes(RECURSOS.usuarios, (u) => u.nome);
  const nome = usuarios.nomeDe(usuarioId);

  return (
    <Pagina
      titulo={`Horário de trabalho${nome === "—" ? "" : `: ${nome}`}`}
      descricao="Dias e horários (fuso de Brasília) em que a pessoa pode receber leads no rodízio. A disponibilidade é ligada pela própria pessoa, em Minhas tarefas."
      acoes={
        <Link to="/configuracao/filas" className={cn("inline-flex min-h-11 items-center gap-2 font-medium text-texto underline underline-offset-2", focoVisivel)}>
          <Icone icone={ArrowLeftIcon} size={18} />
          Voltar às filas
        </Link>
      }
    >
      {EstadoDaConsulta({ consulta, rotulo: "o horário" }) ?? (
        <Bloco titulo="Grade semanal" descricao={consulta.data?.disponivel ? "Disponível para receber leads agora." : "Indisponível no momento (a pessoa liga em Minhas tarefas)."}>
          <GradeHorario key={usuarioId} inicial={consulta.data?.horarioTrabalho ?? null} aoSalvar={(corpo) => definirHorario.mutateAsync(corpo)} />
        </Bloco>
      )}
    </Pagina>
  );
}
