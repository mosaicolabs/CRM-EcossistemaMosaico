import { novoId, type Id } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import { NomesPorCatalogo } from "../../src/modules/atendimento/adaptadores/nomes-por-catalogo.js";
import { BuscarContatos } from "../../src/modules/atendimento/casos-de-uso/buscar-contatos.js";
import { criarMundoAtendimento } from "./mundo.js";

/**
 * Contatos sem N+1 (plano 004, Tarefa G, I2): as consultas por página não crescem com o número de
 * linhas. EXEMPLO FICTÍCIO: nomes de teste, sem dado real.
 */

/** Espião: conta cada chamada de método do alvo, pelo nome `prefixo.metodo`. */
function espiar<T extends object>(alvo: T, contagem: Record<string, number>, prefixo: string): T {
  return new Proxy(alvo, {
    get(t, prop) {
      const valor: unknown = Reflect.get(t, prop, t);
      if (typeof valor !== "function") return valor;
      return (...args: unknown[]) => {
        const chave = `${prefixo}.${String(prop)}`;
        contagem[chave] = (contagem[chave] ?? 0) + 1;
        return (valor as (...a: unknown[]) => unknown).apply(t, args);
      };
    },
  });
}

async function contarConsultas(n: number): Promise<Record<string, number>> {
  const m = criarMundoAtendimento();
  const ceo = await m.acesso.semear({ perfil: "CEO" });
  const conta = m.novaConta();
  for (let i = 0; i < n; i++) {
    const colega = await m.acesso.semear({ perfil: "ATENDENTE", nome: `Colega ${i} Exemplo` });
    await m.novoLeadDeTeste({ jornada: "EMPRESA", contaId: conta, responsavelId: colega.id });
  }

  const contagem: Record<string, number> = {};
  const deps = {
    ...m.deps,
    usuarios: espiar(m.deps.usuarios, contagem, "usuarios"),
    trabalho: espiar(m.deps.trabalho, contagem, "trabalho"),
  };
  const busca = new BuscarContatos(deps, espiar(m.atribuicoes, contagem, "atribuicoes"), espiar(m.nomesCatalogo, contagem, "catalogo"), m.situacoes);
  const r = await busca.buscar(ceo, { jornada: "EMPRESA", pagina: 1 });
  if (!r.ok) throw new Error(r.erro.mensagem);
  expect(r.valor.itens).toHaveLength(n);
  return contagem;
}

describe("atendimento.contatos.lote (plano 004, Tarefa G, I2)", () => {
  it("busca_faz_as_mesmas_consultas_para_2_ou_8_linhas", async () => {
    const pequena = await contarConsultas(2);
    const grande = await contarConsultas(8);
    // Mesmas consultas, cada uma no máximo uma vez por página (um IN por tipo), não uma por linha.
    expect(grande).toEqual(pequena);
    expect(Object.values(grande).every((v) => v <= 1)).toBe(true);
  });
});

describe("atendimento.nomes_do_catalogo.lote (plano 004, Tarefa G, I2)", () => {
  it("nomes_de_contas_e_ofertas_em_uma_consulta_cada", async () => {
    const contas = new Map<Id, { id: Id; nome: string }>();
    const ofertas = new Map<Id, { id: Id; nome: string }>();
    for (let i = 0; i < 5; i++) {
      contas.set(novoId() as Id, { id: novoId() as Id, nome: `Conta ${i} Exemplo` });
    }
    for (const id of [...contas.keys()]) ofertas.set(id, { id, nome: `Oferta ${id.slice(0, 4)} Exemplo` });

    const catalogoFalso = {
      async buscarConta(id: Id) {
        return contas.get(id) ?? null;
      },
      async buscarContasPorIds(ids: Id[]) {
        return ids.map((id) => contas.get(id)).filter((c) => c !== undefined);
      },
      async buscarOferta(id: Id) {
        return ofertas.get(id) ?? null;
      },
      async buscarOfertasPorIds(ids: Id[]) {
        return ids.map((id) => ofertas.get(id)).filter((o) => o !== undefined);
      },
      async listarContas() {
        return { itens: [], total: 0 };
      },
      async listarCampanhas() {
        return { itens: [], total: 0 };
      },
      async listarNichos() {
        return { itens: [], total: 0 };
      },
      async buscarCampanha() {
        return null;
      },
      async buscarNicho() {
        return null;
      },
    };
    const contagem: Record<string, number> = {};
    const nomes = new NomesPorCatalogo(
      espiar(catalogoFalso, contagem, "catalogo") as unknown as ConstructorParameters<typeof NomesPorCatalogo>[0],
    );

    const ids = [...contas.keys()];
    const r = await nomes.nomes({ contas: ids, campanhas: [], nichos: [], ofertas: ids });
    expect(r.contas).toHaveLength(5);
    expect(r.ofertas).toHaveLength(5);
    // Um IN por tipo, nunca uma consulta por id.
    expect(contagem["catalogo.buscarConta"] ?? 0).toBe(0);
    expect(contagem["catalogo.buscarOferta"] ?? 0).toBe(0);
    expect(contagem["catalogo.buscarContasPorIds"]).toBe(1);
    expect(contagem["catalogo.buscarOfertasPorIds"]).toBe(1);
  });
});
