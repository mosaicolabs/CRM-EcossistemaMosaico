import { describe, expect, it } from "vitest";
import {
  RelogioFixo,
  conflito,
  criarEvento,
  ehId,
  falha,
  novoId,
  ok,
  type Resultado,
  type Transacao,
} from "../src/index.js";
import { OutboxEmMemoria, UnidadeDeTrabalhoEmMemoria, aoDesfazer } from "../src/testes.js";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("kernel.id", () => {
  it("novoId_gera_uuid_v4_unico", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const id = novoId();
      expect(id).toMatch(UUID_V4);
      expect(ehId(id)).toBe(true);
      ids.add(id);
    }
    expect(ids.size).toBe(1000);
    expect(ehId("nao-e-id")).toBe(false);
    expect(ehId(42)).toBe(false);
  });
});

describe("kernel.relogio", () => {
  it("relogio_fixo_avanca", () => {
    const relogio = new RelogioFixo(new Date("2026-12-02T10:00:00.000Z"));
    expect(relogio.agora().toISOString()).toBe("2026-12-02T10:00:00.000Z");
    relogio.avancar(1500);
    expect(relogio.agora().toISOString()).toBe("2026-12-02T10:00:01.500Z");
  });
});

describe("kernel.resultado", () => {
  it("falha_carrega_codigo_e_detalhes", () => {
    const r = falha("VALIDACAO", "campo inválido", { campo: "nome" });
    expect(r).toEqual({
      ok: false,
      erro: { codigo: "VALIDACAO", mensagem: "campo inválido", detalhes: { campo: "nome" } },
    });
    expect(ok(5)).toEqual({ ok: true, valor: 5 });
    expect(falha("INTERNO", "x")).toEqual({ ok: false, erro: { codigo: "INTERNO", mensagem: "x" } });
  });
});

describe("kernel.evento", () => {
  it("criar_evento_usa_relogio_e_versao_padrao", () => {
    const relogio = new RelogioFixo(new Date("2026-12-02T10:00:00.000Z"));
    const e = criarEvento("acesso.usuario_criado", { a: 1 }, relogio);
    expect(ehId(e.id)).toBe(true);
    expect(e).toMatchObject({ tipo: "acesso.usuario_criado", versao: 1, dados: { a: 1 } });
    expect(e.ocorridoEm).toEqual(new Date("2026-12-02T10:00:00.000Z"));
  });
});

describe("kernel.em-memoria", () => {
  const relogio = new RelogioFixo(new Date("2026-12-02T10:00:00.000Z"));
  const montar = () => {
    const outbox = new OutboxEmMemoria();
    const uow = new UnidadeDeTrabalhoEmMemoria(outbox);
    return { outbox, uow };
  };
  const gravar = (tx: Transacao, lista: string[], item: string) => {
    lista.push(item);
    aoDesfazer(tx, () => {
      lista.pop();
    });
  };

  it("uow_em_memoria_descarta_eventos_quando_falha", async () => {
    const { outbox, uow } = montar();
    const lista: string[] = [];
    const r = await uow.executar(async (tx) => {
      gravar(tx, lista, "a");
      await outbox.registrar(tx, criarEvento("x", {}, relogio));
      return conflito("TESTE", "duplicado");
    });
    expect(r.ok).toBe(false);
    expect(outbox.eventos).toEqual([]);
    expect(lista).toEqual([]);
  });

  it("uow_em_memoria_descarta_eventos_quando_lanca", async () => {
    const { outbox, uow } = montar();
    const lista: string[] = [];
    await expect(
      uow.executar(async (tx): Promise<Resultado<void>> => {
        gravar(tx, lista, "a");
        await outbox.registrar(tx, criarEvento("x", {}, relogio));
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(outbox.eventos).toEqual([]);
    expect(lista).toEqual([]);
  });

  it("uow_em_memoria_confirma_eventos_quando_ok", async () => {
    const { outbox, uow } = montar();
    const lista: string[] = [];
    const evento = criarEvento("x", { n: 1 }, relogio);
    const r = await uow.executar(async (tx) => {
      gravar(tx, lista, "a");
      await outbox.registrar(tx, evento);
      expect(outbox.eventos).toEqual([]);
      return ok("feito");
    });
    expect(r).toEqual({ ok: true, valor: "feito" });
    expect(outbox.eventos).toEqual([evento]);
    expect(lista).toEqual(["a"]);
  });
});
