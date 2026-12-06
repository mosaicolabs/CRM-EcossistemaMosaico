import { falha, ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA } from "../dominio/eventos.js";
import { definirCarteira, type Usuario } from "../dominio/usuario.js";
import { validarCarteira } from "./carteira.js";
import { exigir } from "./exigir.js";
import type { DependenciasAcessoComContas } from "./portas.js";

export interface EntradaAlterarContas {
  usuarioId: Id;
  contas: Id[];
  requestId: string;
}

/**
 * O CEO vincula as contas da carteira ao gestor de parceiro (D7). Cada conta precisa existir no
 * catálogo e ser de PARCEIRO (`validarCarteira`); a auditoria guarda só ids.
 */
export class AlterarContasDoGestor {
  constructor(private readonly deps: DependenciasAcessoComContas) {}

  async executar(ator: Usuario, entrada: EntradaAlterarContas): Promise<Resultado<Usuario>> {
    const { uow, usuarios, auditoria, relogio, contas } = this.deps;
    const permitido = exigir(ator, "usuarios.gerenciar");
    if (!permitido.ok) return permitido;

    return uow.executar(async (tx) => {
      await usuarios.travarAdministracao(tx);
      const alvo = await usuarios.buscarPorId(entrada.usuarioId, tx);
      if (!alvo) return falha("NAO_ENCONTRADO", "Usuário não encontrado.");

      const novo = definirCarteira(alvo, entrada.contas, relogio);
      if (!novo.ok) return novo;
      const carteira = await validarCarteira(contas, novo.valor.contasNaCarteira, tx);
      if (!carteira.ok) return carteira;
      await usuarios.salvar(tx, novo.valor);
      await auditoria.registrar(tx, {
        atorId: ator.id,
        acao: ACOES_AUDITORIA.contasAlteradas,
        alvoTipo: "usuario",
        alvoId: alvo.id,
        requestId: entrada.requestId,
        metadados: {
          contasAnteriores: alvo.contasNaCarteira.join(","),
          contasNovas: novo.valor.contasNaCarteira.join(","),
        },
      });
      return ok(novo.valor);
    });
  }
}
