import { useId, type ComponentProps, type ReactNode } from "react";
import { Input, Label, cn } from "@mosaico-crm/ui";

/*
 * Campos de formulário sobre os primitivos shadcn (Label + Input). O seletor é o `<select>` nativo
 * com a pele do Input: no celular abre o seletor do sistema, funciona com leitor de tela sem
 * truque e aceita `change` direto; o Select do Radix fica para listas que precisem de busca.
 */

/** Opção de um seletor: `valor` é o id ou código; `rotulo` é o texto que a pessoa lê. */
export interface OpcaoSelecao {
  valor: string;
  rotulo: string;
}

type BaseCampo = {
  rotulo: string;
  ajuda?: string;
  /** Mensagem de erro: marca `aria-invalid` e é anunciada. */
  erro?: string | undefined;
  className?: string;
};

/**
 * Nome do campo quando quem usa não informa um: o rótulo sem acento e com hífens
 * ("Início do período" vira "inicio-do-periodo"). Nome estável e legível para o formulário e o teste.
 */
export function nomeDoRotulo(rotulo: string): string {
  return rotulo
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const pele =
  "h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 py-1 text-base shadow-xs outline-none transition-[color,box-shadow] disabled:cursor-not-allowed disabled:opacity-50 md:text-sm focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive pointer-coarse:min-h-11";

function Moldura({ id, rotulo, ajuda, erro, className, children }: BaseCampo & { id: string; children: (aria: { "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode }) {
  const idAjuda = `${id}-ajuda`;
  const idErro = `${id}-erro`;
  const descricao = [ajuda ? idAjuda : null, erro ? idErro : null].filter(Boolean).join(" ");
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id}>{rotulo}</Label>
      {children({ ...(erro ? { "aria-invalid": true as const } : {}), ...(descricao ? { "aria-describedby": descricao } : {}) })}
      {ajuda ? (
        <p id={idAjuda} className="text-xs text-muted-foreground">
          {ajuda}
        </p>
      ) : null}
      {erro ? (
        <p id={idErro} role="alert" className="text-xs font-medium text-destructive">
          {erro}
        </p>
      ) : null}
    </div>
  );
}

export type CampoTextoProps = BaseCampo & Omit<ComponentProps<"input">, "className">;

/**
 * Campo de texto. Sem `autoComplete` informado vira `off` (nenhum campo daqui é login, e o gerenciador
 * de senhas não deve entrar). E-mail nunca passa pelo corretor ortográfico; códigos recebem `spellCheck`
 * do chamador. Sem `name`, usa o rótulo (`nomeDoRotulo`).
 */
export function CampoTexto({ rotulo, ajuda, erro, className, id, name, autoComplete, spellCheck, ...resto }: CampoTextoProps) {
  const gerado = useId();
  const idCampo = id ?? gerado;
  const corretor = spellCheck ?? (resto.type === "email" ? false : undefined);
  return (
    <Moldura id={idCampo} rotulo={rotulo} ajuda={ajuda} erro={erro} className={className}>
      {(aria) => (
        <Input
          id={idCampo}
          className="pointer-coarse:min-h-11"
          {...aria}
          {...resto}
          name={name ?? nomeDoRotulo(rotulo)}
          autoComplete={autoComplete ?? "off"}
          {...(corretor !== undefined ? { spellCheck: corretor } : {})}
        />
      )}
    </Moldura>
  );
}

export type CampoSelecaoProps = BaseCampo &
  Omit<ComponentProps<"select">, "className" | "children"> & {
    opcoes: readonly OpcaoSelecao[];
    opcaoVazia?: string;
  };

export function CampoSelecao({ rotulo, ajuda, erro, className, id, name, autoComplete, opcoes, opcaoVazia, ...resto }: CampoSelecaoProps) {
  const gerado = useId();
  const idCampo = id ?? gerado;
  return (
    <Moldura id={idCampo} rotulo={rotulo} ajuda={ajuda} erro={erro} className={className}>
      {(aria) => (
        <select
          id={idCampo}
          data-slot="select-nativo"
          className={pele}
          {...aria}
          {...resto}
          name={name ?? nomeDoRotulo(rotulo)}
          autoComplete={autoComplete ?? "off"}
        >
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
