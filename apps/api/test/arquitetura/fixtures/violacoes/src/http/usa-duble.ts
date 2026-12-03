// VIOLACAO: dubles-fora-da-producao (fora de modules/, importando testes/ de um módulo)
import { duble } from "../modules/terceiro/testes/duble.js";

export const x = duble;
