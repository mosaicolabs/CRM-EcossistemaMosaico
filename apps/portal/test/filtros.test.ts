import { describe, expect, it } from "vitest";
import { IDS } from "./ajudas-parceiro";
import { lerFiltros, periodoDeDias } from "../src/app/filtros";

describe("filtros do portal", () => {
  it("le_so_ids_e_valores_fixos_da_url", () => {
    const f = lerFiltros(new URLSearchParams(`periodo=7&campanhaId=${IDS.campanha}&pagina=2&nome=Pessoa`));
    expect(f.dias).toBe(7);
    expect(f.campanhaId).toBe(IDS.campanha);
    expect(f.pagina).toBe(2);
    // Chave fora da lista é ignorada (nada de nome, telefone ou e-mail vindo da URL).
    expect(Object.keys(f)).not.toContain("nome");
  });

  it("descarta_valores_invalidos_e_usa_o_padrao", () => {
    const f = lerFiltros(new URLSearchParams("periodo=999&campanhaId=nao-e-uuid&pagina=-3"));
    expect(f.dias).toBe(30);
    expect(f.campanhaId).toBeUndefined();
    expect(f.pagina).toBe(1);
  });

  it("periodo_e_datas_locais_em_sao_paulo", () => {
    // 07/12 02:30 UTC é 06/12 23:30 em Brasília: o dia de hoje é 06/12.
    const agora = new Date("2026-12-07T02:30:00.000Z");
    expect(periodoDeDias(7, agora)).toEqual({ inicio: "2026-11-30", fim: "2026-12-06" });
    expect(periodoDeDias(1, agora)).toEqual({ inicio: "2026-12-06", fim: "2026-12-06" });
  });
});
