import type { ReactNode } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@mosaico-crm/ui";

/** Painel lateral (Sheet do shadcn) para criar ou editar um registro. Esc e o X fecham. */
export function PainelFormulario({
  aberto,
  aoMudarAberto,
  titulo,
  descricao,
  children,
}: {
  aberto: boolean;
  aoMudarAberto: (aberto: boolean) => void;
  titulo: string;
  descricao?: string | undefined;
  children: ReactNode;
}) {
  return (
    <Sheet open={aberto} onOpenChange={aoMudarAberto}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md" {...(descricao ? {} : { "aria-describedby": undefined })}>
        <SheetHeader className="pr-12">
          <SheetTitle>{titulo}</SheetTitle>
          {descricao ? <SheetDescription>{descricao}</SheetDescription> : null}
        </SheetHeader>
        <div className="px-4 pb-6">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
