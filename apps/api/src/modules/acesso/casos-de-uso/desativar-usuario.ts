import { conflito, criarEvento, falha, type Id, ok, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA, USUARIO_DESATIVADO, type DadosUsuarioDesativado } from "../dominio/eventos.js";
import { desativarUsuario, ehCeoAtivo, type Usuario } from "../dominio/usuario.js";
import { exigir } from "./exigir.js";
import type { DependenciasAcesso } from "./portas.js";

export interface EntradaDesativarUsuario {
  usuarioId: Id;
  requestId: string;
}

/** Desativa o usuário e registra o evento; a revogação das sessões sai pelo outbox. */
export class DesativarUsuario {
  constructor(private readonly deps: DependenciasAcesso) {}

  async executar(ator: Usuario, entrada: EntradaDesativarUsuario): Promise<Resultado<Usuario>> {
    const { uow, usuarios, auditoria, outbox, relogio } = this.deps;
    const permitido = exigir(ator, "usuarios.gerenciar");
    if (!permitido.ok) return permitido;

    return uow.executar(async (tx) => {
      await usuarios.travarAdministracao(tx);
      const alvo = await usuarios.buscarPorId(entrada.usuarioId, tx);
      if (!alvo) return falha("NAO_ENCONTRADO", "Usuário não encontrado.");

      if (ehCeoAtivo(alvo) && (await usuarios.contarCeosAtivos(tx)) <= 1) {
        return conflito("ULTIMO_CEO_DESATIVAR", "O último CEO ativo não pode ser desativado.");
      }

      const inativo = desativarUsuario(alvo, relogio);
      if (!inativo.ok) return inativo;
      await usuarios.salvar(tx, inativo.valor);
      await auditoria.registrar(tx, {
        atorId: ator.id,
        acao: ACOES_AUDITORIA.desativado,
        alvoTipo: "usuario",
        alvoId: alvo.id,
        requestId: entrada.requestId,
      });
      const dados: DadosUsuarioDesativado = { usuarioId: alvo.id };
      await outbox.registrar(tx, criarEvento(USUARIO_DESATIVADO, dados, relogio));
      return ok(inativo.valor);
    });
  }
}
