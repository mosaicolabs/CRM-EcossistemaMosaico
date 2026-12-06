// PERMITIDO: o painel só usa do `acesso` o tipo do usuário da sessão (pelo index).
import type { Usuario } from "../../acesso/index.js";

export const ator = (u: Usuario) => u.id;
