import { Fragment } from "react";
import { EllipsisIcon, type LucideIcon } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@mosaico-crm/ui";

export interface AcaoLinha {
  /** Verbo curto em caixa de frase ("Editar", "Ativar"). */
  rotulo: string;
  icone?: LucideIcon;
  aoSelecionar: () => void;
  /** Ação destrutiva: vai por último, separada, em vermelho. */
  destrutiva?: boolean;
  desabilitada?: boolean;
}

/** Ações de uma linha num menu (⋯). O gatilho diz de qual item são as ações ("Ações de Conta X"). */
export function AcoesLinha({ rotuloItem, acoes }: { rotuloItem: string; acoes: readonly AcaoLinha[] }) {
  if (acoes.length === 0) return null;
  const comuns = acoes.filter((a) => !a.destrutiva);
  const destrutivas = acoes.filter((a) => a.destrutiva);
  const item = (a: AcaoLinha) => (
    <DropdownMenuItem key={a.rotulo} variant={a.destrutiva ? "destructive" : "default"} disabled={a.desabilitada ?? false} onSelect={a.aoSelecionar}>
      {a.icone ? <a.icone aria-hidden="true" /> : null}
      {a.rotulo}
    </DropdownMenuItem>
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8 data-[state=open]:bg-muted" aria-label={`Ações de ${rotuloItem}`}>
          <EllipsisIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        {comuns.map(item)}
        {comuns.length > 0 && destrutivas.length > 0 ? <DropdownMenuSeparator /> : null}
        {destrutivas.map((a) => (
          <Fragment key={a.rotulo}>{item(a)}</Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
