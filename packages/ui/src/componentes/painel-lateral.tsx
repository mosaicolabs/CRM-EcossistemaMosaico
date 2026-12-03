import { XIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Dialog } from "radix-ui";
import { cn, focoVisivel } from "../lib/cn";
import { Icone } from "./icone";

export type PainelLateralProps = {
  aberto: boolean;
  aoMudarAberto: (aberto: boolean) => void;
  /** Título acessível do diálogo. Obrigatório. */
  titulo: string;
  descricao?: string;
  children: ReactNode;
  className?: string;
};

/** Painel que desliza da direita, baseado no Dialog do Radix (foco preso, Esc fecha). */
export function PainelLateral({ aberto, aoMudarAberto, titulo, descricao, children, className }: PainelLateralProps) {
  return (
    <Dialog.Root open={aberto} onOpenChange={aoMudarAberto}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-grafite/50" />
        <Dialog.Content
          {...(descricao ? {} : { "aria-describedby": undefined })}
          className={cn(
            "fixed inset-y-0 right-0 flex w-full max-w-md flex-col gap-4 overflow-y-auto border-l border-divisor bg-superficie p-6 shadow-lg",
            className,
          )}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <Dialog.Title className="text-lg font-bold text-texto">{titulo}</Dialog.Title>
              {descricao ? <Dialog.Description className="text-sm text-texto-suave">{descricao}</Dialog.Description> : null}
            </div>
            <Dialog.Close
              aria-label="Fechar"
              className={cn("rounded-padrao p-1.5 text-texto hover:bg-marca-50", focoVisivel)}
            >
              <Icone icone={XIcon} size={20} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
