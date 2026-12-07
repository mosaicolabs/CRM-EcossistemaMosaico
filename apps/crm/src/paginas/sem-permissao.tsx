import type { ReactNode } from "react";
import { Link } from "react-router";
import { ShieldAlertIcon, SearchXIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle, Button, Card, CardContent, CardDescription, CardHeader, Icone } from "@mosaico-crm/ui";
import { useEuAtual } from "../app/eu-atual";

/**
 * Mostra a página só para quem tem a capacidade (vinda do `/eu`). É só conforto de tela: a API
 * recusa de qualquer forma.
 */
export function ExigeCapacidade({ capacidade, children }: { capacidade: string; children: ReactNode }) {
  const eu = useEuAtual();
  if (!eu.capacidades.includes(capacidade)) {
    return (
      <Alert variant="warning" className="max-w-2xl">
        <Icone icone={ShieldAlertIcon} />
        <AlertTitle>Sem permissão para esta área.</AlertTitle>
        <AlertDescription>Seu perfil não acessa esta configuração. Use o menu para voltar.</AlertDescription>
      </Alert>
    );
  }
  return children;
}

export function NaoEncontrada() {
  return (
    <section aria-labelledby="titulo-nao-encontrada" className="max-w-md">
      <Card>
        <CardHeader>
          <Icone icone={SearchXIcon} size={32} className="text-texto-suave" />
          <h1 id="titulo-nao-encontrada" className="text-xl leading-none font-semibold">
            Página não encontrada.
          </h1>
          <CardDescription>Use o menu para escolher uma área.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" size="sm" asChild>
            <Link to="/inicio">Ir para o início</Link>
          </Button>
        </CardContent>
      </Card>
    </section>
  );
}
