import { respostaUsuario } from "@mosaico-crm/contracts";
import { seg, useMutacaoApi } from "./consultas";
import { RECURSOS } from "./recursos";

const USUARIOS = RECURSOS.usuarios;

/** Convida um usuário (o convite do Clerk sai pelo outbox, depois da gravação). */
export function useConvidarUsuario() {
  return useMutacaoApi((corpo: unknown) => ({ metodo: "POST", caminho: `${USUARIOS.caminho}/convites`, corpo }), respostaUsuario, [USUARIOS.chave]);
}

/** Troca a carteira de contas de um gestor de parceiro (só CEO; cada conta precisa existir). */
export function useAlterarContasDoGestor() {
  return useMutacaoApi(
    ({ id, contas }: { id: string; contas: string[] }) => ({ metodo: "PATCH", caminho: `${USUARIOS.caminho}/${seg(id)}/contas`, corpo: { contas } }),
    respostaUsuario,
    [USUARIOS.chave],
  );
}
