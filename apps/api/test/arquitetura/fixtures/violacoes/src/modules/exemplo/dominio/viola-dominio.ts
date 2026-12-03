// VIOLACAO: dominio-isolado (dominio importando adaptador)
import { repositorio } from "../adaptadores/repositorio.js";

export const x = repositorio;
