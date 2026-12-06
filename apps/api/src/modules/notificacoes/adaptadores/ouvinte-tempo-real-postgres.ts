import type { ConexaoDeEscuta } from "@mosaico-crm/database";
import { CANAL_TEMPO_REAL, lerSinal, type Sinal } from "../dominio/tempo-real.js";

export interface OpcoesOuvinte {
  /** Cria uma conexão NOVA a cada tentativa (uma conexão do `pg` caída não reconecta). */
  criarConexao: () => ConexaoDeEscuta;
  aoSinal: (sinal: Sinal) => void;
  /** Chamado a cada (re)conexão depois da primeira: os sinais do intervalo podem ter se perdido. */
  aoReconectar: () => void;
  registro?: { warn(dados: { tentativa: number; esperaMs: number }, mensagem: string): void };
  esperaInicialMs?: number;
  esperaMaximaMs?: number;
}

/**
 * Conexão dedicada de `LISTEN crm_tempo_real` na API (R4). Cai → reconecta com espera crescente
 * (500 ms dobrando até 30 s) e, ao voltar, pede aos clientes que refaçam as consultas. Carga fora
 * do formato é descartada em silêncio (o log não leva a carga).
 */
export class OuvinteTempoRealPostgres {
  private conexao: ConexaoDeEscuta | null = null;
  private parado = false;
  private jaConectou = false;
  private tentativa = 0;
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly opcoes: OpcoesOuvinte) {}

  async iniciar(): Promise<void> {
    this.parado = false;
    await this.conectar();
  }

  async parar(): Promise<void> {
    this.parado = true;
    if (this.timer) clearTimeout(this.timer);
    const c = this.conexao;
    this.conexao = null;
    await c?.encerrar();
  }

  /** `true` com a conexão de escuta ativa. */
  ativo(): boolean {
    return this.conexao !== null;
  }

  private async conectar(): Promise<void> {
    if (this.parado) return;
    const conexao = this.opcoes.criarConexao();
    let caiu = false;
    conexao.aoCair(() => {
      if (caiu) return;
      caiu = true;
      if (this.conexao === conexao) this.conexao = null;
      void conexao.encerrar();
      this.agendarReconexao();
    });
    conexao.aoNotificar((canal, carga) => {
      if (canal !== CANAL_TEMPO_REAL) return;
      const sinal = lerSinal(carga);
      if (sinal) this.opcoes.aoSinal(sinal);
    });
    try {
      await conexao.conectar();
      await conexao.escutar(CANAL_TEMPO_REAL);
    } catch {
      if (!caiu) {
        caiu = true;
        await conexao.encerrar();
        this.agendarReconexao();
      }
      return;
    }
    if (caiu || this.parado) {
      await conexao.encerrar();
      return;
    }
    this.conexao = conexao;
    this.tentativa = 0;
    if (this.jaConectou) this.opcoes.aoReconectar();
    this.jaConectou = true;
  }

  private agendarReconexao(): void {
    if (this.parado || this.timer) return;
    this.tentativa += 1;
    const inicial = this.opcoes.esperaInicialMs ?? 500;
    const maxima = this.opcoes.esperaMaximaMs ?? 30_000;
    const esperaMs = Math.min(maxima, inicial * 2 ** (this.tentativa - 1));
    this.opcoes.registro?.warn({ tentativa: this.tentativa, esperaMs }, "escuta do tempo real caiu; reconectando");
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.conectar();
    }, esperaMs);
  }
}
