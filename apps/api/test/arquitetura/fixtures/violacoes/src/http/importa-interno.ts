// VIOLACAO: fora-de-modulos-so-pela-api-publica (caminho interno de um módulo)
import { entidade } from "../modules/exemplo/dominio/entidade.js";

export const usaInterno = entidade;
