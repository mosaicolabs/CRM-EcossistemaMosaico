import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { FilaDeTarefasPgBoss } from "../../src/infra/fila/fila-de-tarefas-pgboss.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";

// Integração com o PostgreSQL de teste (crm_teste), schema próprio `infra_fila`.
// Intervalos do cron e da sondagem encurtados para o teste não esperar 30 s por passada.
const abertas: FilaDeTarefasPgBoss[] = [];
const filasCriadas = new Set<string>();

function novaFila(): FilaDeTarefasPgBoss {
  const fila = new FilaDeTarefasPgBoss({
    connectionString: urlDoBancoDeTeste(),
    intervaloCronSegundos: 1,
    intervaloSondagemSegundos: 0.5,
  });
  abertas.push(fila);
  return fila;
}

function nomeDeFila(prefixo: string): string {
  const nome = `teste-${prefixo}-${randomUUID()}`;
  filasCriadas.add(nome);
  return nome;
}

async function esperarAte(condicao: () => boolean, limiteMs = 15_000): Promise<void> {
  const fim = Date.now() + limiteMs;
  while (!condicao()) {
    if (Date.now() > fim) throw new Error("tempo esgotado esperando a condição");
    await new Promise((r) => setTimeout(r, 100));
  }
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * O cron "* * * * *" tem uma ocorrência por minuto. Para contar execuções de UMA ocorrência sem
 * confundir duplicidade com a ocorrência legítima do minuto seguinte, o teste começa longe da
 * virada do minuto (o PostgreSQL de teste roda na mesma máquina, com o mesmo relógio). Começa
 * só na primeira metade do minuto: sobram ~30 s para o teste (~10 s) sem cruzar a virada.
 */
async function esperarComecoDeMinuto(): Promise<void> {
  const segundos = new Date().getSeconds();
  if (segundos > 30) await esperar((61 - segundos) * 1000);
}

afterEach(async () => {
  const [primeira] = abertas;
  try {
    // Apaga as filas do teste (com os jobs e agendamentos) para não acumular no crm_teste.
    if (primeira) for (const nome of filasCriadas) await primeira.apagarFila(nome);
  } finally {
    // Mesmo se a limpeza falhar, toda instância aberta é parada (sem pool pendurado).
    filasCriadas.clear();
    await Promise.allSettled(abertas.splice(0).map((f) => f.parar()));
  }
});

describe("fila.pgboss", () => {
  it("fila_pgboss_agenda_e_executa_tarefa_periodica", async () => {
    const fila = novaFila();
    await fila.iniciar();
    const nome = nomeDeFila("periodica");
    const recebidos: unknown[] = [];
    await fila.trabalhar(nome, async (dados) => {
      recebidos.push(dados);
    });

    await fila.agendarPeriodica(nome, "* * * * *", { origem: "teste" });

    await esperarAte(() => recebidos.length >= 1);
    expect(recebidos[0]).toEqual({ origem: "teste" });
    await fila.cancelarPeriodica(nome);
  });

  it("fila_pgboss_executa_tarefa_unica_com_dados", async () => {
    const fila = novaFila();
    await fila.iniciar();
    const nome = nomeDeFila("unica");
    const recebidos: unknown[] = [];
    await fila.trabalhar(nome, async (dados) => {
      recebidos.push(dados);
    });

    await fila.publicar(nome, { id: "abc" });

    await esperarAte(() => recebidos.length >= 1);
    expect(recebidos).toEqual([{ id: "abc" }]);
  });

  it("fila_pgboss_chave_unica_nao_duplica_tarefa_pendente", async () => {
    const fila = novaFila();
    await fila.iniciar();
    const nome = nomeDeFila("chave");
    // Atraso: as três ficariam esperando ao mesmo tempo; só a primeira com a chave entra.
    await fila.publicar(nome, { n: 1 }, { chaveUnica: "lead-1", atrasoMs: 1000 });
    await fila.publicar(nome, { n: 2 }, { chaveUnica: "lead-1", atrasoMs: 1000 });
    await fila.publicar(nome, { n: 3 }, { chaveUnica: "lead-2", atrasoMs: 1000 });
    const recebidos: unknown[] = [];
    await fila.trabalhar(nome, async (dados) => {
      recebidos.push(dados);
    });

    await esperarAte(() => recebidos.length >= 2);
    await esperar(1500);
    expect(recebidos).toHaveLength(2);
    expect(recebidos).toEqual(expect.arrayContaining([{ n: 1 }, { n: 3 }]));
  });

  it("fila_pgboss_nao_executa_duas_vezes_com_dois_workers", { timeout: 60_000 }, async () => {
    await esperarComecoDeMinuto();
    const a = novaFila();
    const b = novaFila();
    await Promise.all([a.iniciar(), b.iniciar()]);
    const periodica = nomeDeFila("periodica-dois");
    const unicas = nomeDeFila("unicas-dois");
    const execucoesPeriodica: string[] = [];
    const execucoesUnicas: number[] = [];
    for (const [rotulo, fila] of [["a", a], ["b", b]] as const) {
      await fila.trabalhar(periodica, async () => {
        execucoesPeriodica.push(rotulo);
      });
      await fila.trabalhar(unicas, async (dados) => {
        execucoesUnicas.push((dados as { n: number }).n);
      });
    }

    // Os dois workers agendam a mesma tarefa periódica (como no boot de duas réplicas).
    await Promise.all([
      a.agendarPeriodica(periodica, "* * * * *"),
      b.agendarPeriodica(periodica, "* * * * *"),
    ]);
    const total = 20;
    for (let n = 0; n < total; n++) await (n % 2 ? a : b).publicar(unicas, { n });

    await esperarAte(() => execucoesPeriodica.length >= 1 && execucoesUnicas.length >= total);
    // Várias passadas do cron (1 s) nos dois workers depois da primeira execução.
    await esperar(4000);
    expect(execucoesPeriodica).toHaveLength(1);
    expect([...execucoesUnicas].sort((x, y) => x - y)).toEqual(
      Array.from({ length: total }, (_, n) => n),
    );
    await a.cancelarPeriodica(periodica);
  });
});
