import pg from "pg";

/**
 * Conexão dedicada ao `LISTEN` do PostgreSQL (tempo real, D5). Fica fora do pool do Prisma: uma
 * conexão em `LISTEN` precisa ficar aberta e só para isso. A interface expõe só o necessário,
 * para a API não depender do `pg` diretamente.
 */
export interface ConexaoDeEscuta {
  conectar(): Promise<void>;
  /** `LISTEN "<canal>"`. O canal é validado (só letras minúsculas, dígitos e `_`). */
  escutar(canal: string): Promise<void>;
  aoNotificar(fn: (canal: string, carga: string | undefined) => void): void;
  /** Erro ou fim da conexão: quem usa reconecta com uma conexão nova. */
  aoCair(fn: (erro?: Error) => void): void;
  encerrar(): Promise<void>;
}

const CANAL_VALIDO = /^[a-z_][a-z0-9_]{0,62}$/;

export function criarConexaoDeEscuta(url: string): ConexaoDeEscuta {
  const cliente = new pg.Client({ connectionString: url, application_name: "crm-tempo-real" });
  // Sem ouvinte de `error`, o Node derruba o processo quando a conexão cai.
  let aoCair: (erro?: Error) => void = () => undefined;
  cliente.on("error", (erro) => aoCair(erro));
  cliente.on("end", () => aoCair());
  return {
    conectar: async () => {
      await cliente.connect();
    },
    escutar: async (canal) => {
      if (!CANAL_VALIDO.test(canal)) throw new Error("canal inválido");
      await cliente.query(`LISTEN "${canal}"`);
    },
    aoNotificar: (fn) => {
      cliente.on("notification", (n) => fn(n.channel, n.payload));
    },
    aoCair: (fn) => {
      aoCair = fn;
    },
    encerrar: async () => {
      aoCair = () => undefined;
      await cliente.end().catch(() => undefined);
    },
  };
}
