import { WarningCircleIcon } from "@phosphor-icons/react";
import { cn } from "../lib/cn";
import { Botao } from "./botao";
import { Icone } from "./icone";

export type EstadoErroProps = {
  titulo: string;
  descricao?: string;
  /** Se informado, mostra o botão "Tentar novamente". */
  aoTentarNovamente?: () => void;
  className?: string;
};

export function EstadoErro({ titulo, descricao, aoTentarNovamente, className }: EstadoErroProps) {
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      <Icone icone={WarningCircleIcon} size={40} className="text-erro" />
      <p className="text-base font-semibold text-erro">{titulo}</p>
      {descricao ? <p className="max-w-prose text-sm text-texto-suave">{descricao}</p> : null}
      {aoTentarNovamente ? (
        <Botao variante="secundario" tamanho="sm" onClick={aoTentarNovamente}>
          Tentar novamente
        </Botao>
      ) : null}
    </div>
  );
}
