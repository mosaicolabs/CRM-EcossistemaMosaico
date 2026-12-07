import { conflito, criarEvento, type Id, ok, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA, USUARIO_CONVIDADO, type DadosUsuarioConvidado } from "../dominio/eventos.js";
import type { Perfil } from "../dominio/perfil.js";
import { criarConvidado, type Usuario } from "../dominio/usuario.js";
import { validarCarteira } from "./carteira.js";
import { exigir } from "./exigir.js";
import { ConflitoDeUnicidade, type DependenciasAcessoComContas } from "./portas.js";

export interface EntradaConvidarUsuario {
  email: string;
  nome: string;
  perfil: Perfil;
  contas?: Id[];
  requestId: string;
}

/** Cria o convidado e registra o evento; o convite ao provedor sai pelo outbox, depois do commit. */
export class ConvidarUsuario {
  constructor(private readonly deps: DependenciasAcessoComContas) {}

  async executar(ator: Usuario, entrada: EntradaConvidarUsuario): Promise<Resultado<Usuario>> {
    const { uow, usuarios, auditoria, outbox, relogio, contas } = this.deps;
    const permitido = exigir(ator, "usuarios.gerenciar");
    if (!permitido.ok) return permitido;

    return uow.executar(async (tx) => {
      const novo = criarConvidado(
        { email: entrada.email, nome: entrada.nome, perfil: entrada.perfil, contas: entrada.contas },
        relogio,
      );
      if (!novo.ok) return novo;
      const carteira = await validarCarteira(contas, novo.valor.contasNaCarteira, tx);
      if (!carteira.ok) return carteira;
      if (await usuarios.buscarPorEmail(novo.valor.email, tx)) {
        return conflito("EMAIL_JA_CADASTRADO", "Já existe um usuário com este e-mail.");
      }
      try {
        await usuarios.salvar(tx, novo.valor);
      } catch (erro) {
        // Convite concorrente com o mesmo e-mail: o índice único decide, e o perdedor recebe CONFLITO.
        if (erro instanceof ConflitoDeUnicidade) {
          return conflito("EMAIL_JA_CADASTRADO", "Já existe um usuário com este e-mail.");
        }
        throw erro;
      }
      await auditoria.registrar(tx, {
        atorId: ator.id,
        acao: ACOES_AUDITORIA.convidado,
        alvoTipo: "usuario",
        alvoId: novo.valor.id,
        requestId: entrada.requestId,
        metadados: { perfil: novo.valor.perfil },
      });
      const dados: DadosUsuarioConvidado = { usuarioId: novo.valor.id };
      await outbox.registrar(tx, criarEvento(USUARIO_CONVIDADO, dados, relogio));
      return ok(novo.valor);
    });
  }
}
