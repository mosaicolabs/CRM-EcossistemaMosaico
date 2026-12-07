import { Card, CardDescription, CardHeader } from "@mosaico-crm/ui";
import { useEuAtual } from "../app/eu-atual";

export function Inicio() {
  const eu = useEuAtual();
  const primeiroNome = eu.nome.split(" ")[0] ?? eu.nome;
  return (
    <section aria-labelledby="titulo-inicio" className="max-w-prose">
      <Card>
        <CardHeader>
          <h1 id="titulo-inicio" className="text-2xl leading-tight font-bold">
            Olá, {primeiroNome}
          </h1>
          <CardDescription>
            O CRM está em construção. As áreas de trabalho aparecem no menu conforme forem liberadas para o seu perfil.
          </CardDescription>
        </CardHeader>
      </Card>
    </section>
  );
}
