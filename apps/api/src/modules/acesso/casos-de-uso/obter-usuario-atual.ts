import { falha, ok, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA } from "../dominio/eventos.js";
import { normalizarEmail, vincularIdentidade, type Usuario } from "../dominio/usuario.js";
import type { DependenciasAcesso } from "./portas.js";

export interface EntradaObterUsuarioAtual {
  idExterno: string;
  /** E-mail que o provedor marcou como verificado; `null` se não houver. */
  emailVerificado: string | null;
  requestId: string;
}

/**
 * Resolve a identidade do provedor para um usuário interno ATIVO. No primeiro acesso de um
 * CONVIDADO, vincula pelo e-mail verificado. Qualquer outro caso é SEM_PERMISSAO, com a mesma
 * mensagem, para não revelar quais e-mails existem.
 */
export class ObterUsuarioAtual {
  constructor(private readonly deps: DependenciasAcesso) {}

  async executar(entrada: EntradaObterUsuarioAtual): Promise<Resultado<Usuario>> {
    const { usuarios, uow, auditoria, relogio } = this.deps;
    const negado = () => falha("SEM_PERMISSAO", "Sem permissão para acessar o CRM.");

    const existente = await usuarios.buscarPorIdExterno(entrada.idExterno);
    if (existente) return existente.estado === "ATIVO" ? ok(existente) : negado();

    if (entrada.emailVerificado === null) return negado();
    const email = normalizarEmail(entrada.emailVerificado);

    // Sem convite pendente não há o que vincular: não toma a trava de administração (M5). A
    // busca fora da transação é só um filtro barato; a decisão é refeita sob a trava.
    const candidato = await usuarios.buscarPorEmail(email);
    if (candidato && candidato.idExterno === entrada.idExterno) {
      // O primeiro login simultâneo da mesma pessoa já vinculou entre a nossa leitura e agora.
      return candidato.estado === "ATIVO" ? ok(candidato) : negado();
    }
    if (!candidato || candidato.estado !== "CONVIDADO") return negado();

    return uow.executar(async (tx) => {
      await usuarios.travarAdministracao(tx);
      // Outro pedido do mesmo primeiro login pode ter vinculado enquanto esperávamos a trava.
      const jaVinculado = await usuarios.buscarPorIdExterno(entrada.idExterno, tx);
      if (jaVinculado) return jaVinculado.estado === "ATIVO" ? ok(jaVinculado) : negado();
      const convidado = await usuarios.buscarPorEmail(email, tx);
      if (!convidado || convidado.estado !== "CONVIDADO") return negado();
      const vinculado = vincularIdentidade(convidado, entrada.idExterno, relogio);
      if (!vinculado.ok) return vinculado;
      if (!(await usuarios.vincular(tx, vinculado.valor))) return negado();
      await auditoria.registrar(tx, {
        atorId: vinculado.valor.id,
        acao: ACOES_AUDITORIA.vinculado,
        alvoTipo: "usuario",
        alvoId: vinculado.valor.id,
        requestId: entrada.requestId,
      });
      return ok(vinculado.valor);
    });
  }
}
