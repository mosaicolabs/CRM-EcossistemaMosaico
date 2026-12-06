import { CircleAlertIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle, Button, Icone } from "@mosaico-crm/ui";
import { mensagemAmigavel, type ContextoErro } from "./mensagens";

async function copiar(texto: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    // Sem permissão da área de transferência: o código continua legível na tela.
  }
}

/**
 * Alerta inline para falha ao carregar uma página (D6), com "Tentar de novo". Não renderiza nada
 * sem erro. O texto vem só do catálogo; o código para o suporte aparece só em falha do servidor.
 */
export function AlertaCarregamento({
  erro,
  aoTentarNovamente,
  contexto,
}: {
  erro: unknown;
  aoTentarNovamente?: () => void;
  contexto?: ContextoErro;
}) {
  if (erro === null || erro === undefined) return null;
  const m = mensagemAmigavel(erro, contexto);
  const suporte = m.suporte;
  return (
    <Alert variant="destructive">
      <Icone icone={CircleAlertIcon} size={16} />
      <AlertTitle>{m.titulo}</AlertTitle>
      <AlertDescription>
        <p>{m.descricao}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {aoTentarNovamente ? (
            <Button type="button" variant="outline" size="sm" onClick={aoTentarNovamente}>
              Tentar de novo
            </Button>
          ) : null}
          {suporte ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => void copiar(suporte)}>
              Copiar código para o suporte
            </Button>
          ) : null}
        </div>
      </AlertDescription>
    </Alert>
  );
}
