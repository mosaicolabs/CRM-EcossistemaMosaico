import { describe, expect, it } from "vitest";
import {
  KPIS_PAINEL,
  consultaPainelEquipe,
  consultaPainelFunil,
  respostaEquipeAtendente,
  respostaNumerosFunil,
  respostaTempoPrimeiroContato,
} from "../src/index.js";

const ID = "6f1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b";

/** Campo numérico de resposta → KPI que o explica (os campos de rótulo não são KPIs). */
const KPI_DO_CAMPO: Record<string, keyof typeof KPIS_PAINEL> = {
  entradas: "entradas",
  novos: "novos",
  emAndamento: "emAndamento",
  ganhos: "ganhos",
  perdidos: "perdidos",
  conversao: "conversao",
  medianaMinutosUteis: "tempoPrimeiroContato",
  medidos: "tempoPrimeiroContato",
  aguardando: "aguardandoPrimeiroContato",
  semHorario: "semHorario",
  leadsParados: "leadsParados",
  tarefasAtrasadas: "tarefasAtrasadas",
};

describe("contracts.painel", () => {
  it("kpi_tem_definicao", () => {
    for (const [chave, kpi] of Object.entries(KPIS_PAINEL)) {
      expect(kpi.nome.trim(), chave).not.toBe("");
      expect(kpi.definicao.trim().length, chave).toBeGreaterThan(20);
      expect(kpi.fonte.trim().length, chave).toBeGreaterThan(10);
    }
    // Todo número que a API devolve tem um KPI com definição e fonte.
    const campos = [
      ...Object.keys(respostaNumerosFunil.shape),
      ...Object.keys(respostaTempoPrimeiroContato.shape),
      ...Object.keys(respostaEquipeAtendente.shape).filter((c) => !["jornada", "responsavelId", "responsavelNome"].includes(c)),
      "leadsParados",
      "tarefasAtrasadas",
    ];
    for (const campo of campos) expect(KPIS_PAINEL[KPI_DO_CAMPO[campo]!], campo).toBeDefined();
  });

  it("consulta_estrita_com_periodo_obrigatorio", () => {
    expect(consultaPainelFunil.parse({ inicio: "2026-11-01", fim: "2026-11-30" })).toEqual({
      inicio: "2026-11-01",
      fim: "2026-11-30",
      agrupamento: "jornada",
    });
    expect(consultaPainelFunil.safeParse({ fim: "2026-11-30" }).success).toBe(false);
    expect(consultaPainelFunil.safeParse({ inicio: "2026-11-01", fim: "2026-11-31" }).success).toBe(false);
    expect(consultaPainelFunil.safeParse({ inicio: "2026-11-01", fim: "2026-11-30", agrupamento: "responsavel" }).success).toBe(false);
    expect(consultaPainelEquipe.safeParse({ inicio: "2026-11-01", fim: "2026-11-30", contaId: ID }).success).toBe(true);
    // Nada de campo extra (ex.: escopo vindo do cliente).
    expect(consultaPainelEquipe.safeParse({ inicio: "2026-11-01", fim: "2026-11-30", escopo: "TUDO" }).success).toBe(false);
  });
});
