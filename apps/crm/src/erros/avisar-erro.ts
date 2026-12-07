import { avisar } from "@mosaico-crm/ui";
import { copiarCodigoSuporte } from "./copiar";
import { mensagemAmigavel, type ContextoErro } from "./mensagens";

/** Toast de erro só com texto do catálogo; em falha do servidor, ação "Copiar código para o suporte". */
export function avisarErro(erro: unknown, id: string, contexto?: ContextoErro): void {
  const m = mensagemAmigavel(erro, contexto);
  const suporte = m.suporte;
  avisar.erro(m.titulo, {
    id,
    description: m.descricao,
    ...(suporte ? { action: { label: "Copiar código para o suporte", onClick: () => void copiarCodigoSuporte(suporte) } } : {}),
  });
}
