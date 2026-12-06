import { describe, expect, it } from "vitest";
import { executarSemearAtendimento } from "../../src/cli/semear-atendimento.js";
import { criarMundoAtendimento } from "../atendimento/mundo.js";

describe("cli.semear-atendimento", () => {
  it("sem_ceo_espera_depois_cria_e_repetir_nao_faz_nada_sem_imprimir_pessoas", async () => {
    const m = criarMundoAtendimento();
    const saida: string[] = [];
    const rodar = () =>
      executarSemearAtendimento({ semearAtendimento: m.semear, exemploFicticio: true, escrever: (t) => saida.push(t) });
    expect(await rodar()).toBe(0);
    const ceo = await m.acesso.semear({ perfil: "CEO", email: "ceo@exemplo.test" });
    expect(await rodar()).toBe(0);
    expect(await rodar()).toBe(0);
    expect(saida).toEqual([
      "Atendimento: funil padrão criado (etapas EXEMPLO FICTÍCIO até a gestão aprovar).",
      "Atendimento: ainda não há CEO ativo; a fila reserva será criada na próxima execução.",
      "Atendimento semeado (versão 2): 1 fila reserva criada (horário e prazo EXEMPLO FICTÍCIO).",
      "Atendimento: seed versão 2 já aplicado; nada a fazer.",
    ]);
    const tudo = saida.join("\n");
    expect(tudo).not.toContain(ceo.id);
    expect(tudo).not.toContain("ceo@exemplo.test");
  });

  it("falha_devolve_codigo_1", async () => {
    const saida: string[] = [];
    const codigo = await executarSemearAtendimento({
      semearAtendimento: { executar: async () => ({ ok: false, erro: { codigo: "CONFLITO", mensagem: "x" } }) },
      exemploFicticio: false,
      escrever: (t) => saida.push(t),
    });
    expect(codigo).toBe(1);
    expect(saida).toEqual(["Falha: CONFLITO: x"]);
  });
});
