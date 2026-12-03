import { describe, expect, it } from "vitest";
import { analisar, consultaListarUsuarios, corpoConvidarUsuario } from "../src/index.js";

describe("contratos", () => {
  it("erro_de_validacao_nomeia_o_campo_sem_ecoar_o_valor", () => {
    const r = analisar(corpoConvidarUsuario, { email: "x@y.test", nome: "N", perfil: "SEGREDO-123" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erro.detalhes).toEqual({ campo: "perfil" });
      expect(JSON.stringify(r.erro)).not.toContain("SEGREDO-123");
    }
  });

  it("limite_acima_de_50_e_rejeitado_e_padrao_e_20", () => {
    expect(analisar(consultaListarUsuarios, { limite: "51" }).ok).toBe(false);
    const r = analisar(consultaListarUsuarios, {});
    expect(r.ok && r.valor).toEqual({ limite: 20, deslocamento: 0 });
  });
});
