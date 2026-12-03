import { describe, expect, it } from "vitest";
import {
  FusoSaoPaulo,
  dentroDaGrade,
  proximoInstanteUtilNaGrade,
  somarPrazoUtilNaGrade,
  validarGrade,
  type IntervaloSemanal,
} from "../../src/modules/atendimento/index.js";
import { SEG_A_SEX_8_18 } from "./mundo.js";

const fuso = new FusoSaoPaulo();
const d = (iso: string) => new Date(iso);

describe("atendimento.horario (grade semanal no fuso de São Paulo)", () => {
  it("prazo_util_atravessa_fim_de_semana", () => {
    // EXEMPLO FICTÍCIO: expediente 8h–18h seg–sex. Sexta 04/12/2026 17h50 (SP) + 30 min úteis.
    const sexta1750 = d("2026-12-04T20:50:00.000Z");
    const vencimento = somarPrazoUtilNaGrade(SEG_A_SEX_8_18, sexta1750, 30, fuso);
    // Segunda 07/12/2026 08h20 em São Paulo = 11h20 UTC.
    expect(vencimento?.toISOString()).toBe("2026-12-07T11:20:00.000Z");
  });

  it("horario_usa_fuso_sao_paulo", () => {
    // 10h30 UTC de segunda = 07h30 em SP: fora do expediente (em UTC estaria dentro).
    const seg0730 = d("2026-12-07T10:30:00.000Z");
    expect(dentroDaGrade(SEG_A_SEX_8_18, seg0730, fuso)).toBe(false);
    expect(proximoInstanteUtilNaGrade(SEG_A_SEX_8_18, seg0730, fuso)?.toISOString()).toBe(
      "2026-12-07T11:00:00.000Z",
    );
    // 20h30 UTC de segunda = 17h30 em SP: dentro (em UTC estaria fora).
    const seg1730 = d("2026-12-07T20:30:00.000Z");
    expect(dentroDaGrade(SEG_A_SEX_8_18, seg1730, fuso)).toBe(true);
    // 01h UTC de sábado = 22h de sexta em SP: o próximo instante útil é segunda 8h (SP).
    const sex22 = d("2026-12-05T01:00:00.000Z");
    expect(dentroDaGrade(SEG_A_SEX_8_18, sex22, fuso)).toBe(false);
    expect(proximoInstanteUtilNaGrade(SEG_A_SEX_8_18, sex22, fuso)?.toISOString()).toBe(
      "2026-12-07T11:00:00.000Z",
    );
    // O fuso devolve dia da semana e minuto locais.
    expect(fuso.localDe(sex22)).toEqual({ data: { ano: 2026, mes: 12, dia: 4 }, diaSemana: 5, minuto: 22 * 60 });
  });

  it("dentro_do_expediente_o_proximo_instante_util_e_o_proprio", () => {
    const qui09 = d("2026-12-03T12:00:00.000Z");
    expect(proximoInstanteUtilNaGrade(SEG_A_SEX_8_18, qui09, fuso)?.toISOString()).toBe(qui09.toISOString());
    // O fim do intervalo é aberto: 18h em ponto já é fora.
    const qui18 = d("2026-12-03T21:00:00.000Z");
    expect(dentroDaGrade(SEG_A_SEX_8_18, qui18, fuso)).toBe(false);
    expect(proximoInstanteUtilNaGrade(SEG_A_SEX_8_18, qui18, fuso)?.toISOString()).toBe("2026-12-04T11:00:00.000Z");
  });

  it("prazo_dentro_do_mesmo_dia_e_com_intervalos_partidos", () => {
    const qui09 = d("2026-12-03T12:00:00.000Z");
    expect(somarPrazoUtilNaGrade(SEG_A_SEX_8_18, qui09, 30, fuso)?.toISOString()).toBe("2026-12-03T12:30:00.000Z");
    // Grade com almoço: 8h–12h e 13h–18h. 11h50 + 30 min úteis → 13h20.
    const comAlmoco: IntervaloSemanal[] = [
      { dia: 4, inicio: 8 * 60, fim: 12 * 60 },
      { dia: 4, inicio: 13 * 60, fim: 18 * 60 },
    ];
    const qui1150 = d("2026-12-03T14:50:00.000Z");
    expect(somarPrazoUtilNaGrade(comAlmoco, qui1150, 30, fuso)?.toISOString()).toBe("2026-12-03T16:20:00.000Z");
    // Intervalos encostados na meia-noite viram um expediente contínuo.
    const noturno: IntervaloSemanal[] = [
      { dia: 5, inicio: 22 * 60, fim: 24 * 60 },
      { dia: 6, inicio: 0, fim: 2 * 60 },
    ];
    const sex2350 = d("2026-12-05T02:50:00.000Z");
    expect(somarPrazoUtilNaGrade(noturno, sex2350, 30, fuso)?.toISOString()).toBe("2026-12-05T03:20:00.000Z");
  });

  it("prazo_maior_que_uma_semana_de_grade_continua_nas_semanas_seguintes", () => {
    // Uma hora por semana (segunda 9h–10h SP); 150 min úteis a partir de quinta = 3 segundas depois.
    const grade: IntervaloSemanal[] = [{ dia: 1, inicio: 9 * 60, fim: 10 * 60 }];
    const qui = d("2026-12-03T12:00:00.000Z");
    expect(somarPrazoUtilNaGrade(grade, qui, 150, fuso)?.toISOString()).toBe("2026-12-21T12:30:00.000Z");
  });

  it("grade_vazia_nao_tem_instante_util", () => {
    expect(somarPrazoUtilNaGrade([], d("2026-12-03T12:00:00.000Z"), 30, fuso)).toBeNull();
    expect(proximoInstanteUtilNaGrade([], d("2026-12-03T12:00:00.000Z"), fuso)).toBeNull();
  });

  it("grade_invalida_e_recusada", () => {
    const casos: unknown[] = [
      [],
      [{ dia: 7, inicio: 0, fim: 60 }],
      [{ dia: 1, inicio: 600, fim: 600 }],
      [{ dia: 1, inicio: -1, fim: 60 }],
      [{ dia: 1, inicio: 0, fim: 1441 }],
      [{ dia: 1, inicio: 0.5, fim: 60 }],
      [
        { dia: 1, inicio: 480, fim: 720 },
        { dia: 1, inicio: 700, fim: 800 },
      ],
      Array.from({ length: 29 }, (_, i) => ({ dia: 1, inicio: i, fim: i + 1 })),
    ];
    for (const c of casos) {
      const r = validarGrade(c as IntervaloSemanal[]);
      expect(r.ok, JSON.stringify(c).slice(0, 60)).toBe(false);
      if (!r.ok) expect(r.erro.codigo).toBe("VALIDACAO");
    }
    const ok = validarGrade([
      { dia: 2, inicio: 13 * 60, fim: 18 * 60 },
      { dia: 2, inicio: 8 * 60, fim: 12 * 60 },
    ]);
    expect(ok.ok && ok.valor.map((i) => i.inicio)).toEqual([8 * 60, 13 * 60]);
  });
});
