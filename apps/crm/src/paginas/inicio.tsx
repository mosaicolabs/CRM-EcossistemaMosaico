import { useEuAtual } from "../app/eu-atual";

export function Inicio() {
  const eu = useEuAtual();
  const primeiroNome = eu.nome.split(" ")[0] ?? eu.nome;
  return (
    <section aria-labelledby="titulo-inicio" className="max-w-prose">
      <h1 id="titulo-inicio" className="text-2xl text-texto">
        Olá, {primeiroNome}
      </h1>
      <p className="mt-2 text-sm text-texto-suave">
        O CRM está em construção. As áreas de trabalho aparecem no menu conforme forem liberadas para o seu perfil.
      </p>
    </section>
  );
}
