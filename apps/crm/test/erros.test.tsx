import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MOTIVOS_ERRO } from "@mosaico-crm/contracts";
import { avisar } from "@mosaico-crm/ui";
import { ErroApi } from "../src/api/cliente";
import { mensagemAmigavel } from "../src/erros/mensagens";
import { useAcao } from "../src/erros/usar-acao";

const erro = (p: Partial<ConstructorParameters<typeof ErroApi>[0]> = {}) =>
  new ErroApi({ status: 409, codigo: "CONFLITO", mensagem: "x", requestId: "req-123", ...p });

afterEach(() => vi.restoreAllMocks());

describe("erros.mensagens", () => {
  it("todo_motivo_tem_mensagem", () => {
    for (const motivo of MOTIVOS_ERRO) {
      const m = mensagemAmigavel(erro({ motivo }));
      expect(m.titulo, motivo).not.toBe("");
      expect(m.descricao, motivo).not.toBe("");
      // Texto específico do motivo, não o genérico do conflito.
      expect(m.descricao, motivo).not.toBe(mensagemAmigavel(erro({ motivo: "NAO_EXISTE" })).descricao);
    }
  });

  it("mensagem_do_servidor_nunca_aparece", () => {
    const servidor = "SQL xyz: relation usuario does not exist";
    for (const e of [
      erro({ mensagem: servidor, motivo: "FILA_JA_ATIVA" }),
      erro({ mensagem: servidor }),
      erro({ mensagem: servidor, status: 400, codigo: "VALIDACAO", campo: "nome" }),
      erro({ mensagem: servidor, status: 500, codigo: "INTERNO" }),
      erro({ mensagem: servidor, status: 418, codigo: "ESTRANHO" }),
    ]) {
      expect(JSON.stringify(mensagemAmigavel(e))).not.toMatch(/SQL|xyz|relation/);
    }
  });

  it("codigo_desconhecido_vira_texto_generico", () => {
    const esperado = mensagemAmigavel(new Error("qualquer"));
    expect(mensagemAmigavel(erro({ status: 418, codigo: "ALGO_NOVO" }))).toEqual(esperado);
    expect(mensagemAmigavel("texto solto")).toEqual(esperado);
    expect(mensagemAmigavel(null)).toEqual(esperado);
    expect(mensagemAmigavel(erro({ status: 0, codigo: "RESPOSTA_INVALIDA", requestId: undefined }))).toEqual(esperado);
    const conflito = mensagemAmigavel(erro({ motivo: "MOTIVO_NOVO" }));
    expect(conflito.titulo).not.toBe("");
    expect(conflito.suporte).toBeUndefined();
  });

  it("request_id_so_em_falha_do_servidor", () => {
    expect(mensagemAmigavel(erro({ status: 500, codigo: "INTERNO" })).suporte).toBe("req-123");
    expect(mensagemAmigavel(erro({ status: 503, codigo: "INDISPONIVEL" })).suporte).toBe("req-123");
    expect(mensagemAmigavel(erro({ motivo: "FILA_JA_ATIVA" })).suporte).toBeUndefined();
    expect(mensagemAmigavel(erro({ status: 404, codigo: "NAO_ENCONTRADO" })).suporte).toBeUndefined();
    expect(mensagemAmigavel(erro({ status: 500, codigo: "INTERNO", requestId: undefined })).suporte).toBeUndefined();
    // O código da ocorrência não entra no texto.
    const m = mensagemAmigavel(erro({ status: 500, codigo: "INTERNO" }));
    expect(`${m.titulo} ${m.descricao}`).not.toContain("req-123");
  });

  it("campo_aparece_pelo_rotulo_e_nao_pelo_nome_tecnico", () => {
    const e = erro({ status: 400, codigo: "VALIDACAO", campo: "prazoPrimeiroContatoMin" });
    const com = mensagemAmigavel(e, { rotuloCampo: { prazoPrimeiroContatoMin: "Prazo do primeiro contato" } });
    expect(JSON.stringify(com)).toContain("Prazo do primeiro contato");
    expect(JSON.stringify(com)).not.toContain("prazoPrimeiroContatoMin");
    const sem = mensagemAmigavel(e);
    expect(JSON.stringify(sem)).not.toContain("prazoPrimeiroContatoMin");
  });
});

describe("erros.usar-acao", () => {
  it("acao_com_clique_duplo_gera_um_toast", async () => {
    const sucesso = vi.spyOn(avisar, "sucesso").mockReturnValue("a");
    const falhou = vi.spyOn(avisar, "erro").mockReturnValue("b");
    let liberar!: () => void;
    const fn = vi.fn(() => new Promise<string>((r) => (liberar = () => r("ok"))));
    const aoConcluir = vi.fn();
    const { result } = renderHook(() => useAcao(fn, { acao: "ativar a chave", sucesso: "Chave ativada.", aoConcluir }));
    act(() => {
      result.current.executar();
      result.current.executar();
    });
    expect(result.current.carregando).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
    await act(async () => liberar());
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(sucesso).toHaveBeenCalledTimes(1);
    expect(sucesso).toHaveBeenCalledWith("Chave ativada.", expect.objectContaining({ id: "acao:ativar a chave" }));
    expect(falhou).not.toHaveBeenCalled();
    expect(aoConcluir).toHaveBeenCalledWith("ok");
  });

  it("erro_gera_um_toast_de_erro_com_id_estavel", async () => {
    const falhou = vi.spyOn(avisar, "erro").mockReturnValue("b");
    const fn = vi.fn(async () => {
      throw erro({ motivo: "FILA_JA_ATIVA" });
    });
    const { result } = renderHook(() => useAcao(fn, { acao: "ativar a fila" }));
    act(() => {
      result.current.executar();
      result.current.executar();
    });
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(falhou).toHaveBeenCalledTimes(1);
    expect(falhou.mock.calls[0]![1]).toMatchObject({ id: "acao:ativar a fila" });
  });

  it("aoConcluir_que_lanca_nao_vira_toast_de_erro", async () => {
    const sucesso = vi.spyOn(avisar, "sucesso").mockReturnValue("a");
    const falhou = vi.spyOn(avisar, "erro").mockReturnValue("b");
    const { result } = renderHook(() =>
      useAcao(async () => 1, {
        acao: "salvar",
        sucesso: "Salvo.",
        aoConcluir: () => {
          throw new Error("boom");
        },
      }),
    );
    act(() => result.current.executar());
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(sucesso).toHaveBeenCalledTimes(1);
    expect(falhou).not.toHaveBeenCalled();
  });

  it("toast_nao_contem_dado_pessoal", async () => {
    const falhou = vi.spyOn(avisar, "erro").mockReturnValue("b");
    const pessoal = "maria.silva@exemplo.test 11 99999-0000";
    const fn = vi.fn(async () => {
      throw erro({ mensagem: `Já existe ${pessoal}`, motivo: "EMAIL_JA_CADASTRADO", campo: "email" });
    });
    const { result } = renderHook(() => useAcao(fn, { acao: "convidar o usuário" }));
    act(() => result.current.executar());
    await waitFor(() => expect(falhou).toHaveBeenCalled());
    const [titulo, opcoes] = falhou.mock.calls[0]!;
    const texto = JSON.stringify([titulo, (opcoes as { description?: string }).description]);
    expect(texto).not.toMatch(/maria|exemplo\.test|99999/);
  });
});
