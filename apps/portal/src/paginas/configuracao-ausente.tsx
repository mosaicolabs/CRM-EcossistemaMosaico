import { CircleAlertIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle, Icone } from "@mosaico-crm/ui";

/** Tela sem as variáveis do portal (dev sem .env): sem provedores, só o Alert dos primitivos. */
export function ConfiguracaoAusente({ ausentes }: { ausentes: string[] }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Alert variant="destructive" className="max-w-xl">
        <Icone icone={CircleAlertIcon} />
        <AlertTitle>Configuração incompleta.</AlertTitle>
        <AlertDescription>
          Defina no arquivo .env da raiz do repositório: {ausentes.join(", ")}. Depois reinicie o servidor de desenvolvimento.
        </AlertDescription>
      </Alert>
    </div>
  );
}
