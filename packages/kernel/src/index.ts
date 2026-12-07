export type { CodigoErro, ErroDeDominio } from "./erros.js";
export { criarEvento, type EventoDeDominio } from "./evento.js";
export { ehId, novoId, type Id } from "./id.js";
export type {
  FilaDeTarefas,
  ManipuladorDeEvento,
  Outbox,
  Transacao,
  UnidadeDeTrabalho,
} from "./portas.js";
export { RelogioDoSistema, RelogioFixo, type Relogio } from "./relogio.js";
export { conflito, falha, ok, type Resultado } from "./resultado.js";
