import { useId, type ReactNode } from "react";
import { EstadoCarregando, EstadoErro, cn } from "@mosaico-crm/ui";
import { ErroApi } from "../api/cliente";

/** Cabeçalho e corpo padrão de uma página de trabalho. */
export function Pagina({ titulo, descricao, acoes, children }: { titulo: string; descricao?: string; acoes?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby="titulo-pagina" className="flex max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 id="titulo-pagina" className="text-2xl font-bold text-texto">
            {titulo}
          </h1>
          {descricao ? <p className="max-w-prose text-sm text-texto-suave">{descricao}</p> : null}
        </div>
        {acoes}
      </header>
      {children}
    </section>
  );
}

/** Bloco com título (formulário de criação, grupo de configurações). */
export function Bloco({ titulo, descricao, children, className }: { titulo: string; descricao?: string; children: ReactNode; className?: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("flex flex-col gap-4 rounded-padrao border border-divisor bg-superficie p-5", className)}>
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-lg font-semibold text-texto">
          {titulo}
        </h2>
        {descricao ? <p className="text-sm text-texto-suave">{descricao}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Estados de carregamento e erro de uma consulta. Devolve `null` quando há dados. */
export function EstadoDaConsulta({ consulta, rotulo }: { consulta: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }; rotulo: string }) {
  if (consulta.isPending) return <EstadoCarregando rotulo={`Carregando ${rotulo}…`} />;
  if (consulta.isError) {
    const erro = consulta.error;
    const codigo = erro instanceof ErroApi && erro.requestId ? `Código da ocorrência: ${erro.requestId}.` : undefined;
    return (
      <EstadoErro
        titulo={`Não foi possível carregar ${rotulo}.`}
        {...(codigo ? { descricao: codigo } : {})}
        aoTentarNovamente={() => void consulta.refetch()}
      />
    );
  }
  return null;
}
