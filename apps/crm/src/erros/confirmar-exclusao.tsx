import { useRef } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@mosaico-crm/ui";

/**
 * Confirmação de exclusão (D6): no lugar de `window.confirm`. `alvo` é o texto que identifica o
 * item; `null` mantém o diálogo fechado.
 */
export function ConfirmarExclusao({
  alvo,
  aoConfirmar,
  aoCancelar,
  titulo = "Excluir este item?",
  descricao = "Esta ação não pode ser desfeita.",
  rotuloConfirmar = "Excluir",
}: {
  alvo: string | null;
  aoConfirmar: () => void;
  aoCancelar: () => void;
  titulo?: string;
  descricao?: string;
  /** Texto do botão de confirmar (ex.: "Bloquear"). Padrão: "Excluir". */
  rotuloConfirmar?: string;
}) {
  // Mantém o último alvo durante a animação de fechamento.
  const ultimo = useRef<string | null>(null);
  if (alvo !== null) ultimo.current = alvo;
  const texto = alvo ?? ultimo.current;
  return (
    <AlertDialog open={alvo !== null} onOpenChange={(aberto) => (aberto ? undefined : aoCancelar())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>
            {texto ? <strong className="font-semibold">{texto}. </strong> : null}
            {descricao}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={aoConfirmar}>
            {rotuloConfirmar}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
