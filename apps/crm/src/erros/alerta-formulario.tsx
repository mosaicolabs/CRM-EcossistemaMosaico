import { useEffect, useRef } from "react";
import { CircleAlertIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle, Button, Icone } from "@mosaico-crm/ui";
import { copiarCodigoSuporte } from "./copiar";
import { mensagemAmigavel, type ContextoErro } from "./mensagens";

/**
 * Erro de formulário, inline e anunciado (D6). O texto vem só do catálogo (`mensagemAmigavel`):
 * o campo recusado aparece pelo rótulo (`contexto.rotuloCampo`), nunca pelo nome técnico, e a
 * mensagem do servidor nunca é exibida. Sem erro, não renderiza nada. `focar` leva o foco ao alerta.
 */
export function AlertaFormulario({
  erro,
  contexto,
  focar,
  className,
}: {
  erro: unknown;
  contexto?: ContextoErro;
  focar?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const temErro = erro !== null && erro !== undefined;
  useEffect(() => {
    if (focar && temErro) ref.current?.focus({ preventScroll: false });
  }, [erro, focar, temErro]);
  if (!temErro) return null;
  const m = mensagemAmigavel(erro, contexto);
  const suporte = m.suporte;
  return (
    <Alert ref={ref} variant="destructive" {...(focar ? { tabIndex: -1 } : {})} {...(className ? { className } : {})}>
      <Icone icone={CircleAlertIcon} size={16} />
      <AlertTitle>{m.titulo}</AlertTitle>
      <AlertDescription>
        <p>{m.descricao}</p>
        {suporte ? (
          <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => void copiarCodigoSuporte(suporte)}>
            Copiar código para o suporte
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
