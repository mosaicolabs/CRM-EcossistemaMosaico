import { EstadoErro } from "@mosaico-crm/ui";

export function ConfiguracaoAusente({ ausentes }: { ausentes: string[] }) {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <EstadoErro
        titulo="Configuração incompleta."
        descricao={`Defina no arquivo .env da raiz do repositório: ${ausentes.join(", ")}. Depois reinicie o servidor de desenvolvimento.`}
      />
    </div>
  );
}
