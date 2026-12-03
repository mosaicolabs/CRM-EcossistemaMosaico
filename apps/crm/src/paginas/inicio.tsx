import type { RespostaEu } from "@mosaico-crm/contracts";

export function Inicio({ eu }: { eu: RespostaEu }) {
  const primeiroNome = eu.nome.split(" ")[0] ?? eu.nome;
  return (
    <section aria-labelledby="titulo-inicio" className="max-w-prose">
      <h1 id="titulo-inicio" className="text-2xl text-texto">
        Olá, {primeiroNome}
      </h1>
      <p className="mt-2 text-sm text-texto-suave">
        O CRM está em construção. As áreas de trabalho aparecem aqui conforme forem liberadas.
      </p>
    </section>
  );
}
