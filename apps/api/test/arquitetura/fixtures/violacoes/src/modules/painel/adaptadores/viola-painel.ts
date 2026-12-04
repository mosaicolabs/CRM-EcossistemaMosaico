// VIOLA painel-nao-importa-casos-de-uso-de-outros-modulos: o painel lê só as próprias visões,
// nunca casos de uso (nem a API pública que os exporta) de outro módulo.
import { api } from "../../exemplo/index.js";

export const p = api;
