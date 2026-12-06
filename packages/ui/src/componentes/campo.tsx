import { useId, type ComponentProps, type ReactNode } from "react";
import { cn, focoVisivel } from "../lib/cn";

type BaseCampo = {
  /** Rótulo visível, ligado ao controle. Obrigatório. */
  rotulo: string;
  /** Texto de ajuda abaixo do controle. */
  ajuda?: string;
  /** Mensagem de erro: marca `aria-invalid` e é anunciada. */
  erro?: string | undefined;
  className?: string;
};

const estiloControle =
  "h-10 w-full rounded-padrao border border-borda bg-superficie px-3 text-sm text-texto disabled:opacity-50 aria-invalid:border-erro";

/** Moldura comum: rótulo, controle, ajuda e erro, com os ids de descrição montados. */
function Moldura({
  id,
  rotulo,
  ajuda,
  erro,
  className,
  children,
}: BaseCampo & { id: string; children: (props: { "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode }) {
  const idAjuda = `${id}-ajuda`;
  const idErro = `${id}-erro`;
  const descricao = [ajuda ? idAjuda : null, erro ? idErro : null].filter(Boolean).join(" ");
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={id} className="text-sm font-medium text-texto">
        {rotulo}
      </label>
      {children({
        ...(erro ? { "aria-invalid": true as const } : {}),
        ...(descricao ? { "aria-describedby": descricao } : {}),
      })}
      {ajuda ? (
        <p id={idAjuda} className="text-xs text-texto-suave">
          {ajuda}
        </p>
      ) : null}
      {erro ? (
        <p id={idErro} role="alert" className="text-xs font-medium text-erro">
          {erro}
        </p>
      ) : null}
    </div>
  );
}

export type CampoTextoProps = BaseCampo & Omit<ComponentProps<"input">, "className">;

export function CampoTexto({ rotulo, ajuda, erro, className, id, ...resto }: CampoTextoProps) {
  const gerado = useId();
  const idCampo = id ?? gerado;
  return (
    <Moldura id={idCampo} rotulo={rotulo} ajuda={ajuda} erro={erro} className={className}>
      {(aria) => <input id={idCampo} className={cn(estiloControle, focoVisivel)} {...aria} {...resto} />}
    </Moldura>
  );
}

export type OpcaoSelecao = { valor: string; rotulo: string };
export type CampoSelecaoProps = BaseCampo &
  Omit<ComponentProps<"select">, "className" | "children"> & {
    opcoes: readonly OpcaoSelecao[];
    /** Primeira opção vazia (ex.: "Selecione…" ou "Nenhuma"). */
    opcaoVazia?: string;
  };

export function CampoSelecao({ rotulo, ajuda, erro, className, id, opcoes, opcaoVazia, ...resto }: CampoSelecaoProps) {
  const gerado = useId();
  const idCampo = id ?? gerado;
  return (
    <Moldura id={idCampo} rotulo={rotulo} ajuda={ajuda} erro={erro} className={className}>
      {(aria) => (
        <select id={idCampo} className={cn(estiloControle, focoVisivel)} {...aria} {...resto}>
          {opcaoVazia !== undefined ? <option value="">{opcaoVazia}</option> : null}
          {opcoes.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      )}
    </Moldura>
  );
}
