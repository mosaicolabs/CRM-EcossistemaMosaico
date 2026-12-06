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
}: {
  alvo: string | null;
  aoConfirmar: () => void;
  aoCancelar: () => void;
  titulo?: string;
  descricao?: string;
}) {
  return (
    <AlertDialog open={alvo !== null} onOpenChange={(aberto) => (aberto ? undefined : aoCancelar())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>
            {alvo ? <strong className="font-semibold">{alvo}. </strong> : null}
            {descricao}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={aoConfirmar}>
            Excluir
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
