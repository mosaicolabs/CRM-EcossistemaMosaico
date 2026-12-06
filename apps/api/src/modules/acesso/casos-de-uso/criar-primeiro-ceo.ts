import { conflito, criarEvento, ok, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA, USUARIO_CONVIDADO, type DadosUsuarioConvidado } from "../dominio/eventos.js";
import { criarConvidado, type Usuario } from "../dominio/usuario.js";
import type { DependenciasAcesso } from "./portas.js";

export interface EntradaCriarPrimeiroCeo {
  email: string;
  nome: string;
  requestId: string;
}

/**
 * Bootstrap do sistema (sem ator): cria o CEO como CONVIDADO, só se não houver nenhum usuário.
 * Ele vira ATIVO no primeiro login com o e-mail verificado (ObterUsuarioAtual).
 */
export class CriarPrimeiroCeo {
  constructor(private readonly deps: DependenciasAcesso) {}

  async executar(entrada: EntradaCriarPrimeiroCeo): Promise<Resultado<Usuario>> {
    const { uow, usuarios, auditoria, outbox, relogio } = this.deps;
    return uow.executar(async (tx) => {
      await usuarios.travarAdministracao(tx);
      if ((await usuarios.contar(tx)) > 0) {
        return conflito("SISTEMA_JA_TEM_USUARIOS", "O sistema já possui usuários.");
      }
      const novo = criarConvidado(
        { email: entrada.email, nome: entrada.nome, perfil: "CEO" },
        relogio,
      );
      if (!novo.ok) return novo;
      await usuarios.salvar(tx, novo.valor);
      await auditoria.registrar(tx, {
        atorId: "sistema",
        acao: ACOES_AUDITORIA.primeiroCeoCriado,
        alvoTipo: "usuario",
        alvoId: novo.valor.id,
        requestId: entrada.requestId,
        metadados: { perfil: "CEO" },
      });
      // O Clerk é só por convite: o primeiro CEO também precisa ser convidado (pelo outbox).
      const dados: DadosUsuarioConvidado = { usuarioId: novo.valor.id };
      await outbox.registrar(tx, criarEvento(USUARIO_CONVIDADO, dados, relogio));
      return ok(novo.valor);
    });
  }
}
