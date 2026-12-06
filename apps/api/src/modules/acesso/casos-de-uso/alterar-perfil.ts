import { conflito, falha, type Id, ok, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA } from "../dominio/eventos.js";
import type { Perfil } from "../dominio/perfil.js";
import { ehCeoAtivo, trocarPerfil, type Usuario } from "../dominio/usuario.js";
import { validarCarteira } from "./carteira.js";
import { exigir } from "./exigir.js";
import type { DependenciasAcessoComContas } from "./portas.js";

export interface EntradaAlterarPerfil {
  usuarioId: Id;
  perfil: Perfil;
  contas?: Id[];
  requestId: string;
}

export class AlterarPerfil {
  constructor(private readonly deps: DependenciasAcessoComContas) {}

  async executar(ator: Usuario, entrada: EntradaAlterarPerfil): Promise<Resultado<Usuario>> {
    const { uow, usuarios, auditoria, relogio, contas } = this.deps;
    const permitido = exigir(ator, "usuarios.gerenciar");
    if (!permitido.ok) return permitido;

    return uow.executar(async (tx) => {
      await usuarios.travarAdministracao(tx);
      const alvo = await usuarios.buscarPorId(entrada.usuarioId, tx);
      if (!alvo) return falha("NAO_ENCONTRADO", "Usuário não encontrado.");

      if (ehCeoAtivo(alvo) && entrada.perfil !== "CEO" && (await usuarios.contarCeosAtivos(tx)) <= 1) {
        return conflito("ULTIMO_CEO_REBAIXAR", "O último CEO ativo não pode ser rebaixado.");
      }

      const novo = trocarPerfil(alvo, entrada.perfil, entrada.contas, relogio);
      if (!novo.ok) return novo;
      const carteira = await validarCarteira(contas, novo.valor.contasNaCarteira, tx);
      if (!carteira.ok) return carteira;
      await usuarios.salvar(tx, novo.valor);
      await auditoria.registrar(tx, {
        atorId: ator.id,
        acao: ACOES_AUDITORIA.perfilAlterado,
        alvoTipo: "usuario",
        alvoId: alvo.id,
        requestId: entrada.requestId,
        metadados: {
          perfilAnterior: alvo.perfil,
          perfilNovo: novo.valor.perfil,
          // Só ids, e só quando alguma carteira está em jogo.
          ...(alvo.contasNaCarteira.length > 0 || novo.valor.contasNaCarteira.length > 0
            ? {
                contasAnteriores: alvo.contasNaCarteira.join(","),
                contasNovas: novo.valor.contasNaCarteira.join(","),
              }
            : {}),
        },
      });
      return ok(novo.valor);
    });
  }
}
