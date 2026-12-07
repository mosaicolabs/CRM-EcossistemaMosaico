import { BadgeCheckIcon, CircleDashedIcon, CircleXIcon, ClipboardListIcon, LockOpenIcon, MessageSquareWarningIcon } from "lucide-react";
import type { SituacaoAvaliacaoContato } from "@mosaico-crm/contracts";
import { Badge, Icone } from "@mosaico-crm/ui";
import { ROTULO_SITUACAO } from "./rotulos";

/** Ícone por situação: o rótulo em texto acompanha o ícone, nunca só a cor (acessibilidade). */
const ICONE_SITUACAO: Record<SituacaoAvaliacaoContato, typeof ClipboardListIcon> = {
  SEM_AVALIACAO: CircleDashedIcon,
  EM_AVALIACAO: ClipboardListIcon,
  COMPLEMENTO_PEDIDO: MessageSquareWarningIcon,
  APROVADO_AGUARDANDO_LIBERACAO: BadgeCheckIcon,
  LIBERADO: LockOpenIcon,
  RECUSADO: CircleXIcon,
};

/**
 * Situação da avaliação de um contato (plano 005, Tarefa F). `null` quer dizer que a jornada não
 * tem avaliação (só afiliados têm): mostra um traço, sem badge.
 */
export function BadgeSituacao({ situacao }: { situacao: SituacaoAvaliacaoContato | null }) {
  if (situacao === null) return <span className="text-sm text-texto-suave">—</span>;
  return (
    <Badge variant="outline" className="min-h-8 gap-1.5 px-2.5 text-sm">
      <Icone icone={ICONE_SITUACAO[situacao]} size={16} />
      {ROTULO_SITUACAO[situacao]}
    </Badge>
  );
}

/** Opções do filtro "Situação da avaliação" (na URL, só valores fixos). */
export const OPCOES_SITUACAO_AVALIACAO: { valor: SituacaoAvaliacaoContato; rotulo: string }[] = (
  Object.keys(ROTULO_SITUACAO) as SituacaoAvaliacaoContato[]
).map((valor) => ({ valor, rotulo: ROTULO_SITUACAO[valor] }));
