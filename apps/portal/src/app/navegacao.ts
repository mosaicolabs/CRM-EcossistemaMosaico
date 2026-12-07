import { NIVEIS_PORTAL_API, type RespostaSessaoPortal } from "@mosaico-crm/contracts";

type Nivel = RespostaSessaoPortal["nivel"];

export interface ItemMenuPortal {
  caminho: string;
  rotulo: string;
  /** Níveis que veem o item. Leads só nos níveis 2 e 3 (o nível 1 não tem dado pessoal). */
  niveis: readonly Nivel[];
}

const TODOS: readonly Nivel[] = NIVEIS_PORTAL_API;
const COM_LISTA: readonly Nivel[] = ["2_LISTA", "3_STATUS"];

/** Menu do portal, na ordem da tela. O servidor corta os dados de qualquer forma; aqui só se esconde o link. */
export const ITENS_MENU_PORTAL: readonly ItemMenuPortal[] = [
  { caminho: "/", rotulo: "Início", niveis: TODOS },
  { caminho: "/funil", rotulo: "Funil", niveis: TODOS },
  { caminho: "/leads", rotulo: "Leads", niveis: COM_LISTA },
  { caminho: "/vendas", rotulo: "Vendas", niveis: TODOS },
  { caminho: "/landings", rotulo: "Landings", niveis: TODOS },
  { caminho: "/avisos", rotulo: "Avisos", niveis: TODOS },
];

export function itensDoMenu(nivel: Nivel): ItemMenuPortal[] {
  return ITENS_MENU_PORTAL.filter((item) => item.niveis.includes(nivel));
}
