import { conflito, criarEvento, type Id, type Outbox, type Relogio, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { VENDA_REGISTRADA, type DadosVendaRegistrada } from "../dominio/eventos.js";
import { novaVenda, type Registrante, type OrigemVenda, type Venda } from "../dominio/venda.js";
import { ConflitoDeUnicidadeVenda, type AuditoriaVendas, type RepositorioVendas } from "./portas.js";

export interface DependenciasVendas {
  repo: RepositorioVendas;
  auditoria: AuditoriaVendas;
  outbox: Outbox;
  relogio: Relogio;
}

export interface DadosRegistroVenda {
  origem: OrigemVenda;
  leadId: Id;
  contaId: Id;
  valorCentavos: unknown;
  registradaPor: Registrante;
  requestId: string;
}

/**
 * Registra a venda NA transação de quem chama (o movimento do lead é o mesmo commit). Uma venda
 * REGISTRADA por lead: a segunda responde `CONFLITO` `LEAD_JA_NA_ETAPA` (a mesma resposta de quem
 * tenta "vender" o lead que já está ganho). Grava auditoria e o evento `VendaRegistrada` no outbox.
 */
export class RegistrarVenda {
  constructor(private readonly deps: DependenciasVendas) {}

  async executar(tx: Transacao, dados: DadosRegistroVenda): Promise<Resultado<Venda>> {
    const nova = novaVenda(
      { origem: dados.origem, leadId: dados.leadId, contaId: dados.contaId, valorCentavos: dados.valorCentavos, registradaPor: dados.registradaPor },
      this.deps.relogio,
    );
    if (!nova.ok) return nova;
    if (await this.deps.repo.buscarAtivaDoLead(dados.leadId, tx)) {
      return conflito("LEAD_JA_NA_ETAPA", "O lead já tem uma venda registrada.", { campo: "etapaGanhoId" });
    }
    try {
      await this.deps.repo.registrar(tx, nova.valor);
    } catch (erro) {
      // Revisão final (item 3): no Postgres a transação fica abortada depois do P2002. Por isso o
      // conflito volta logo, sem nenhuma consulta no `tx`; a unidade de trabalho desfaz a falha.
      // Teste: `registro_com_indice_unico_devolve_conflito_limpo` (integração).
      if (erro instanceof ConflitoDeUnicidadeVenda) {
        return conflito("LEAD_JA_NA_ETAPA", "O lead já tem uma venda registrada.", { campo: "etapaGanhoId" });
      }
      throw erro;
    }
    const venda = nova.valor;
    await this.deps.auditoria.registrar(tx, {
      atorId: dados.registradaPor.id,
      acao: "vendas.venda_registrada",
      alvoTipo: "venda",
      alvoId: venda.id,
      requestId: dados.requestId,
      metadados: { origem: venda.origem, registrante: venda.registradaPor.tipo },
    });
    const dadosEvento: DadosVendaRegistrada = {
      vendaId: venda.id,
      leadId: venda.leadId,
      contaId: venda.contaId,
      origem: venda.origem,
      valorCentavos: venda.valorCentavos,
    };
    await this.deps.outbox.registrar(tx, criarEvento(VENDA_REGISTRADA, dadosEvento, this.deps.relogio));
    return { ok: true, valor: venda };
  }
}
