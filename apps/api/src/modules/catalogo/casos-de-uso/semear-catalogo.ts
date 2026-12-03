import { ok, type Id, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_CATALOGO as ACOES } from "../dominio/auditoria.js";
import { CATALOGO_INICIAL, VERSAO_SEED_CATALOGO } from "../dominio/catalogo-inicial.js";
import { criarChave, gerarValorChave } from "../dominio/chave.js";
import { criarConta, type Conta } from "../dominio/conta.js";
import { criarOferta } from "../dominio/oferta.js";
import type { TipoConta } from "../dominio/tipos.js";
import { auditar } from "./comum.js";
import type { AtorCatalogo, DependenciasCatalogo } from "./portas.js";

export interface EntradaSemearCatalogo {
  requestId: string;
  /** Sem ator, roda como "sistema" (CLI de implantação). Com ator, exige o CEO. */
  ator?: AtorCatalogo;
}

export interface ResultadoSemearCatalogo {
  versao: number;
  /** `true` quando esta versão já tinha sido aplicada: nada foi feito. */
  jaAplicado: boolean;
  criados: number;
  /**
   * Itens do seed não criados porque o nome já está em uso por outro item (criado pelo CEO antes
   * do seed). Só nomes do catálogo, nunca dado pessoal. Não é erro: o seed não briga com o CEO.
   */
  ignorados: string[];
}

/**
 * Seed do catálogo (`CATALOGO_INICIAL`), aplicado UMA vez por versão e por banco:
 * - identidade estável: cada item tem id fixo; o seed só insere o que não existe por id;
 * - a marca `seed_aplicado(versao)` é gravada na mesma transação; com ela presente, o seed não
 *   faz nada. Assim, renomear ou remover um item semeado nunca é desfeito na próxima subida;
 * - nome já usado por outro item (unicidade) não é erro: o item é ignorado e informado, e o resto
 *   segue (filhos de uma conta ignorada também são ignorados). A subida do container não cai;
 * - trava (advisory lock): execuções simultâneas não duplicam nada.
 */
export class SemearCatalogo {
  constructor(private readonly deps: DependenciasCatalogo) {}

  async executar(entrada: EntradaSemearCatalogo): Promise<Resultado<ResultadoSemearCatalogo>> {
    const { deps } = this;
    if (entrada.ator) {
      const permitido = deps.autorizacao.exigirConfigurar(entrada.ator);
      if (!permitido.ok) return permitido;
    }
    const ator = entrada.ator ?? "sistema";
    const { requestId } = entrada;
    const versao = VERSAO_SEED_CATALOGO;

    return deps.uow.executar<ResultadoSemearCatalogo>(async (tx) => {
      await deps.repo.travarSeed(tx);
      if (await deps.repo.seedAplicado(versao, tx)) {
        return ok({ versao, jaAplicado: true, criados: 0, ignorados: [] });
      }
      let criados = 0;
      const ignorados: string[] = [];

      /** Cria a conta se o id não existe e o nome está livre. Devolve a conta do seed ou `null`. */
      const garantirConta = async (id: Id, tipo: TipoConta, nome: string): Promise<Conta | null> => {
        const porId = await deps.repo.buscarConta(id, tx);
        if (porId) return porId;
        if (await deps.repo.buscarContaPorNome(nome, tx)) {
          ignorados.push(`conta "${nome}"`);
          return null;
        }
        const conta = criarConta({ id, tipo, nome }, deps.relogio);
        if (!conta.ok) throw new Error("seed do catálogo inválido (conta)");
        await deps.repo.salvarConta(tx, conta.valor);
        await auditar(deps, tx, ator, ACOES.contaCriada, { tipo: "conta", id }, requestId, { tipo });
        criados += 1;
        return conta.valor;
      };

      const inicial = CATALOGO_INICIAL.contaInterna;
      const interna = await garantirConta(inicial.id, "INTERNA", inicial.nome);
      if (interna) {
        for (const o of inicial.ofertas) {
          let oferta = await deps.repo.buscarOferta(o.id, tx);
          if (!oferta) {
            if (await deps.repo.buscarOfertaPorNome(interna.id, o.nome, tx)) {
              ignorados.push(`oferta "${o.nome}"`);
              continue;
            }
            const nova = criarOferta(interna, o, deps.relogio);
            if (!nova.ok) throw new Error("seed do catálogo inválido (oferta)");
            await deps.repo.salvarOferta(tx, nova.valor);
            await auditar(deps, tx, ator, ACOES.ofertaCriada, { tipo: "oferta", id: o.id }, requestId, {
              contaId: interna.id,
              jornada: nova.valor.jornada,
            });
            criados += 1;
            oferta = nova.valor;
          }

          if (await deps.repo.buscarChave(o.chaveId, tx)) continue;
          const chave = criarChave(
            { id: o.chaveId, oferta, rotulo: o.rotuloChave, valor: (deps.gerarValorChave ?? gerarValorChave)() },
            deps.relogio,
          );
          if (!chave.ok) throw new Error("seed do catálogo inválido (chave)");
          const rotuloEmUso = (await deps.repo.listarChaves({ ofertaId: oferta.id, limite: 200, deslocamento: 0 }, tx))
            .itens.some((k) => k.rotulo === chave.valor.rotulo);
          if (rotuloEmUso) {
            ignorados.push(`chave "${o.rotuloChave}"`);
            continue;
          }
          await deps.repo.salvarChave(tx, chave.valor);
          await auditar(deps, tx, ator, ACOES.chaveCriada, { tipo: "chave_formulario", id: o.chaveId }, requestId, {
            ofertaId: oferta.id,
            jornada: chave.valor.jornada,
          });
          criados += 1;
        }
      } else {
        ignorados.push(...inicial.ofertas.map((o) => `oferta "${o.nome}"`));
      }

      for (const p of CATALOGO_INICIAL.parceiros) await garantirConta(p.id, "PARCEIRO", p.nome);

      await deps.repo.registrarSeed(tx, versao, deps.relogio.agora());
      return ok({ versao, jaAplicado: false, criados, ignorados });
    });
  }
}
