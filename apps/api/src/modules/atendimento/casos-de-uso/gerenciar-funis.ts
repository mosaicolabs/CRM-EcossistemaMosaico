import { conflito, falha, type Id, ok, type Resultado, type Transacao } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_ATENDIMENTO as ACOES } from "../dominio/auditoria.js";
import {
  alterarEtapa,
  conferirEtapasDoFunil,
  copiarFunilDoPadrao,
  criarEtapa,
  ordenarEtapas,
  renomearFunil,
  type CategoriaBase,
  type Etapa,
  type Funil,
  type MudancaEtapa,
} from "../dominio/funil.js";
import { auditar, salvarTratando } from "./comum.js";
import { aplicarMovimento } from "./etapas.js";
import type { AtorAtendimento, DependenciasAtendimento, Pagina, Paginacao } from "./portas.js";

export type EntradaCriarFunil =
  | { escopo: "CONTA"; contaId: Id; nome?: string; requestId: string }
  | { escopo: "CAMPANHA"; campanhaId: Id; nome?: string; requestId: string };
export interface EntradaRenomearFunil {
  funilId: Id;
  nome: string;
  requestId: string;
}
export interface EntradaCriarEtapa {
  funilId: Id;
  nome: string;
  categoriaBase: CategoriaBase | undefined;
  /** Sem ordem: entra no fim. */
  ordem?: number;
  requestId: string;
}
export interface EntradaAlterarEtapa extends MudancaEtapa {
  funilId: Id;
  etapaId: Id;
  requestId: string;
}
export interface EntradaExcluirEtapa {
  funilId: Id;
  etapaId: Id;
  /** Obrigatório quando a etapa tem leads: outra etapa do MESMO funil. */
  destinoEtapaId?: Id;
  /** Obrigatório quando o destino é uma etapa PERDIDO. */
  motivo?: string;
  requestId: string;
}

const funilNaoEncontrado = () => falha("NAO_ENCONTRADO", "Funil não encontrado.");
const etapaNaoEncontrada = () => falha("NAO_ENCONTRADO", "Etapa não encontrada.");
const NOME_ETAPA_REPETIDO = "Já existe uma etapa com este nome no funil.";

/**
 * Funis e etapas: só quem tem `funis.configurar` (o CEO). O funil padrão não é excluído; funis
 * próprios (conta ou campanha) nascem copiados do padrão. Toda escrita audita na mesma transação.
 */
export class GerenciarFunis<U extends { id: Id }> {
  constructor(private readonly deps: DependenciasAtendimento<U>) {}

  async listar(ator: AtorAtendimento, opcoes: Paginacao): Promise<Resultado<Pagina<Funil>>> {
    const permitido = this.deps.autorizacao.exigirConfigurarFunis(ator);
    if (!permitido.ok) return permitido;
    return ok(await this.deps.funis.listarFunis(opcoes));
  }

  async buscar(ator: AtorAtendimento, entrada: { funilId: Id }): Promise<Resultado<Funil>> {
    const permitido = this.deps.autorizacao.exigirConfigurarFunis(ator);
    if (!permitido.ok) return permitido;
    const funil = await this.deps.funis.buscarFunil(entrada.funilId);
    return funil ? ok(funil) : funilNaoEncontrado();
  }

  /** Funil próprio da conta ou da campanha, copiado do padrão. Um por conta e um por campanha. */
  async criarProprio(ator: AtorAtendimento, entrada: EntradaCriarFunil): Promise<Resultado<Funil>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurarFunis(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      const padrao = await deps.funis.buscarFunilPadrao(tx);
      if (!padrao) return falha("INDISPONIVEL", "Funil padrão ainda não configurado.");
      let funil: Resultado<Funil>;
      if (entrada.escopo === "CONTA") {
        if (!(await deps.contas.existe(entrada.contaId, tx))) {
          return falha("NAO_ENCONTRADO", "Conta não encontrada.", { campo: "contaId" });
        }
        funil = copiarFunilDoPadrao(
          padrao,
          { escopo: "CONTA", contaId: entrada.contaId, nome: entrada.nome ?? "Funil da conta" },
          deps.relogio,
        );
      } else {
        const contaId = await deps.campanhas.contaDaCampanha(entrada.campanhaId, tx);
        if (!contaId) return falha("NAO_ENCONTRADO", "Campanha não encontrada.", { campo: "campanhaId" });
        funil = copiarFunilDoPadrao(
          padrao,
          { escopo: "CAMPANHA", contaId, campanhaId: entrada.campanhaId, nome: entrada.nome ?? "Funil da campanha" },
          deps.relogio,
        );
      }
      if (!funil.ok) return funil;
      const salvo = await salvarTratando(
        () => deps.funis.criarFunil(tx, funil.valor),
        entrada.escopo === "CONTA" ? "FUNIL_CONTA_JA_TEM" : "FUNIL_CAMPANHA_JA_TEM",
        entrada.escopo === "CONTA" ? "Esta conta já tem funil próprio." : "Esta campanha já tem funil próprio.",
      );
      if (!salvo.ok) return salvo;
      await auditar(deps.auditoria, tx, ator, ACOES.funilCriado, { tipo: "funil", id: funil.valor.id }, entrada.requestId, {
        escopo: funil.valor.escopo,
        contaId: funil.valor.contaId ?? "nenhuma",
        campanhaId: funil.valor.campanhaId ?? "nenhuma",
        copiadoDe: padrao.id,
      });
      return ok(funil.valor);
    });
  }

  async renomear(ator: AtorAtendimento, entrada: EntradaRenomearFunil): Promise<Resultado<Funil>> {
    return this.comFunil(ator, entrada.funilId, async (funil, tx) => {
      const novo = renomearFunil(funil, entrada.nome, this.deps.relogio);
      if (!novo.ok) return novo;
      await this.deps.funis.atualizarFunil(tx, novo.valor);
      await auditar(this.deps.auditoria, tx, ator, ACOES.funilRenomeado, { tipo: "funil", id: funil.id }, entrada.requestId);
      return ok(novo.valor);
    });
  }

  /** Exclui um funil próprio sem leads. O padrão nunca é excluído. */
  async excluir(ator: AtorAtendimento, entrada: { funilId: Id; requestId: string }): Promise<Resultado<void>> {
    return this.comFunil(ator, entrada.funilId, async (funil, tx) => {
      if (funil.escopo === "PADRAO") return conflito("FUNIL_PADRAO_NAO_EXCLUI", "O funil padrão não pode ser excluído.");
      if ((await this.deps.funis.contarLeadsNoFunil(funil.id, tx)) > 0) {
        return conflito("FUNIL_COM_LEADS", "O funil tem leads; mova-os antes de excluir.");
      }
      await this.deps.funis.excluirFunil(tx, funil.id);
      await auditar(this.deps.auditoria, tx, ator, ACOES.funilExcluido, { tipo: "funil", id: funil.id }, entrada.requestId, {
        escopo: funil.escopo,
      });
      return ok(undefined);
    });
  }

  async criarEtapa(ator: AtorAtendimento, entrada: EntradaCriarEtapa): Promise<Resultado<Etapa>> {
    return this.comFunil(ator, entrada.funilId, async (funil, tx) => {
      const ordem = entrada.ordem ?? Math.max(-1, ...funil.etapas.map((e) => e.ordem)) + 1;
      const etapa = criarEtapa({ funilId: funil.id, nome: entrada.nome, categoriaBase: entrada.categoriaBase, ordem }, this.deps.relogio);
      if (!etapa.ok) return etapa;
      const conferido = conferirEtapasDoFunil([...funil.etapas, etapa.valor]);
      if (!conferido.ok) return conferido;
      const salvo = await salvarTratando(() => this.deps.funis.salvarEtapa(tx, etapa.valor), "ETAPA_NOME_REPETIDO", NOME_ETAPA_REPETIDO);
      if (!salvo.ok) return salvo;
      await auditar(this.deps.auditoria, tx, ator, ACOES.etapaCriada, { tipo: "etapa", id: etapa.valor.id }, entrada.requestId, {
        funilId: funil.id,
        categoriaBase: etapa.valor.categoriaBase,
      });
      return ok(etapa.valor);
    });
  }

  /**
   * Renomeia, reordena, aprova (tira a marca EXEMPLO FICTÍCIO) ou troca a categoria. Trocar a
   * categoria de etapa com leads é recusado: mudaria o estado e as métricas desses leads sem
   * movimento registrado.
   */
  async alterarEtapa(ator: AtorAtendimento, entrada: EntradaAlterarEtapa): Promise<Resultado<Etapa>> {
    return this.comFunil(ator, entrada.funilId, async (funil, tx) => {
      const { funis } = this.deps;
      const atual = funil.etapas.find((e) => e.id === entrada.etapaId);
      if (!atual) return etapaNaoEncontrada();
      const mudanca: MudancaEtapa = {
        nome: entrada.nome,
        categoriaBase: entrada.categoriaBase,
        ordem: entrada.ordem,
        exemploFicticio: entrada.exemploFicticio,
      };
      const nova = alterarEtapa(atual, mudanca, this.deps.relogio);
      if (!nova.ok) return nova;
      if (nova.valor.categoriaBase !== atual.categoriaBase) {
        await funis.travarEtapa(tx, atual.id, "exclusivo");
        if ((await funis.contarLeadsNaEtapa(atual.id, tx)) > 0) {
          return conflito("ETAPA_COM_LEADS_CATEGORIA", "A etapa tem leads; mova-os antes de trocar a categoria.", { campo: "categoriaBase" });
        }
      }
      const conferido = conferirEtapasDoFunil(funil.etapas.map((e) => (e.id === atual.id ? nova.valor : e)));
      if (!conferido.ok) return conferido;
      const salvo = await salvarTratando(() => funis.salvarEtapa(tx, nova.valor), "ETAPA_NOME_REPETIDO", NOME_ETAPA_REPETIDO);
      if (!salvo.ok) return salvo;
      await auditar(this.deps.auditoria, tx, ator, ACOES.etapaAlterada, { tipo: "etapa", id: atual.id }, entrada.requestId, {
        funilId: funil.id,
        categoriaAnterior: atual.categoriaBase,
        categoriaBase: nova.valor.categoriaBase,
        ordem: String(nova.valor.ordem),
        exemploFicticio: String(nova.valor.exemploFicticio),
      });
      return ok(nova.valor);
    });
  }

  /**
   * Exclui a etapa. Com leads, exige uma etapa de destino do mesmo funil: os leads são movidos (e
   * auditados, com `EtapaAlterada` no outbox) na mesma transação. O funil continua com ao menos
   * uma etapa NOVO.
   */
  async excluirEtapa(ator: AtorAtendimento, entrada: EntradaExcluirEtapa): Promise<Resultado<{ leadsMovidos: number }>> {
    return this.comFunil(ator, entrada.funilId, async (funil, tx) => {
      const { funis } = this.deps;
      const etapa = funil.etapas.find((e) => e.id === entrada.etapaId);
      if (!etapa) return etapaNaoEncontrada();
      const restantes = funil.etapas.filter((e) => e.id !== etapa.id);
      const conferido = conferirEtapasDoFunil(restantes);
      if (!conferido.ok) return conferido;

      await funis.travarEtapa(tx, etapa.id, "exclusivo");
      const leads = await funis.leadsNaEtapa(tx, etapa.id);
      if (leads.length > 0) {
        if (!entrada.destinoEtapaId) {
          return conflito("ETAPA_COM_LEADS_DESTINO", "A etapa tem leads: escolha a etapa de destino.", { campo: "destinoEtapaId" });
        }
        const destino = restantes.find((e) => e.id === entrada.destinoEtapaId);
        if (!destino) {
          return falha("NAO_ENCONTRADO", "Etapa de destino não encontrada neste funil.", { campo: "destinoEtapaId" });
        }
        for (const leadId of leads) {
          const lead = await funis.buscarLead(leadId, tx);
          if (!lead) continue;
          const movido = await aplicarMovimento(this.deps, tx, ator, lead, etapa, destino, entrada.motivo, entrada.requestId, {
            reaberturaPeloSistema: true,
          });
          if (!movido.ok) return movido;
        }
      }
      await funis.excluirEtapa(tx, etapa.id);
      await auditar(this.deps.auditoria, tx, ator, ACOES.etapaExcluida, { tipo: "etapa", id: etapa.id }, entrada.requestId, {
        funilId: funil.id,
        categoriaBase: etapa.categoriaBase,
        destinoEtapaId: leads.length > 0 && entrada.destinoEtapaId ? entrada.destinoEtapaId : "nenhum",
        leadsMovidos: String(leads.length),
      });
      return ok({ leadsMovidos: leads.length });
    });
  }

  /** Autoriza, trava o funil, relê com as etapas em ordem e executa a mudança. */
  private async comFunil<T>(
    ator: AtorAtendimento,
    funilId: Id,
    mudar: (funil: Funil, tx: Transacao) => Promise<Resultado<T>>,
  ): Promise<Resultado<T>> {
    const { deps } = this;
    const permitido = deps.autorizacao.exigirConfigurarFunis(ator);
    if (!permitido.ok) return permitido;
    return deps.uow.executar(async (tx) => {
      await deps.funis.travarFunil(tx, funilId);
      const funil = await deps.funis.buscarFunil(funilId, tx);
      if (!funil) return funilNaoEncontrado();
      return mudar({ ...funil, etapas: ordenarEtapas(funil.etapas) }, tx);
    });
  }
}
