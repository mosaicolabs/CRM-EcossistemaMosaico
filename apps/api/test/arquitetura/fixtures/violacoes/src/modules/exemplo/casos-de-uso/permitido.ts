// PERMITIDO: caso de uso enxerga o próprio módulo (domínio e casos de uso) e o kernel
import { ok } from "@mosaico-crm/kernel";
import { entidade } from "../dominio/entidade.js";

export const permitido = ok(entidade);
