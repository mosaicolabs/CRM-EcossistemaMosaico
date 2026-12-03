import { falha, ok, type Resultado } from "@mosaico-crm/kernel";
import { ACOES_AUDITORIA_CATALOGO as ACOES } from "../dominio/auditoria.js";
import { CATALOGO_INICIAL } from "../dominio/catalogo-inicial.js";
import { criarChave, gerarValorChave } from "../dominio/chave.js";
import { criarConta, type Conta } from "../dominio/conta.js";
import { criarOferta, type Oferta } from "../dominio/oferta.js";
import type { TipoConta } from "../dominio/tipos.js";
import { auditar } from "./comum.js";
import { gravarChaveNova } from "./gerenciar-chaves.js";
import type { AtorCatalogo, DependenciasCatalogo } from "./portas.js";

export interface EntradaSemearCatalogo {
  requestId: string;
  /** Sem ator, roda como "sistema" (CLI de implantação). Com ator, exige o CEO. */
  ator?: AtorCatalogo;
}

/**
 * Seed idempotente do catálogo (`CATALOGO_INICIAL`). Identifica contas pelo nome e ofertas pelo
 * nome dentro da conta; cria uma chave para a oferta só se ela ainda não tiver nenhuma. Roda numa
 * transação com trava: execuções simultâneas não duplicam nada. Devolve quantos itens criou.
 */
export class SemearCatalogo {
  constructor(private readonly deps: DependenciasCatalogo) {}

  async executar(entrada: EntradaSemearCatalogo): Promise<Resultado<{ criados: number }>> {
    const { deps } = this;
    if (entrada.ator) {
      const permitido = deps.autorizacao.exigirConfigurar(entrada.ator);
      if (!permitido.ok) return permitido;
    }
    const ator = entrada.ator ?? "sistema";
    const { requestId } = entrada;

    return deps.uow.executar(async (tx) => {
      await deps.repo.travarSeed(tx);
      let criados = 0;

      const garantirConta = async (tipo: TipoConta, nome: string): Promise<Resultado<Conta>> => {
        const existente = await deps.repo.buscarContaPorNome(nome, tx);
        if (existente) {
          return existente.tipo === tipo
            ? ok(existente)
            : falha("CONFLITO", `A conta "${nome}" já existe com outro tipo.`);
        }
        const conta = criarConta({ tipo, nome }, deps.relogio);
        if (!conta.ok) return conta;
        await deps.repo.salvarConta(tx, conta.valor);
        await auditar(deps, tx, ator, ACOES.contaCriada, { tipo: "conta", id: conta.valor.id }, requestId, { tipo });
        criados += 1;
        return conta;
      };

      const interna = await garantirConta("INTERNA", CATALOGO_INICIAL.contaInterna.nome);
      if (!interna.ok) return interna;

      for (const inicial of CATALOGO_INICIAL.contaInterna.ofertas) {
        let oferta: Oferta | null = await deps.repo.buscarOfertaPorNome(interna.valor.id, inicial.nome, tx);
        if (oferta && oferta.jornada !== inicial.jornada) {
          return falha("CONFLITO", `A oferta "${inicial.nome}" já existe com outra jornada.`);
        }
        if (!oferta) {
          const nova = criarOferta(interna.valor, inicial, deps.relogio);
          if (!nova.ok) return nova;
          await deps.repo.salvarOferta(tx, nova.valor);
          await auditar(deps, tx, ator, ACOES.ofertaCriada, { tipo: "oferta", id: nova.valor.id }, requestId, {
            contaId: interna.valor.id,
            jornada: nova.valor.jornada,
          });
          criados += 1;
          oferta = nova.valor;
        }

        const jaTemChave = (await deps.repo.listarChaves({ ofertaId: oferta.id, limite: 1, deslocamento: 0 }, tx)).total > 0;
        if (jaTemChave) continue;
        const chave = criarChave(
          { oferta, rotulo: inicial.rotuloChave, valor: (deps.gerarValorChave ?? gerarValorChave)() },
          deps.relogio,
        );
        if (!chave.ok) return chave;
        const salvo = await gravarChaveNova(deps, tx, chave.valor);
        if (!salvo.ok) return salvo;
        await auditar(deps, tx, ator, ACOES.chaveCriada, { tipo: "chave_formulario", id: chave.valor.id }, requestId, {
          ofertaId: oferta.id,
          jornada: chave.valor.jornada,
        });
        criados += 1;
      }

      for (const nome of CATALOGO_INICIAL.parceiros) {
        const parceiro = await garantirConta("PARCEIRO", nome);
        if (!parceiro.ok) return parceiro;
      }

      return ok({ criados });
    });
  }
}
