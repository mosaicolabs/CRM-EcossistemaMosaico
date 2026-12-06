import {
  AppWindowIcon,
  ChartColumnIcon,
  Building2Icon,
  FunnelIcon,
  HouseIcon,
  KeyRoundIcon,
  LifeBuoyIcon,
  ListChecksIcon,
  MegaphoneIcon,
  TagIcon,
  TargetIcon,
  InboxIcon,
  UserCogIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";

export interface ItemMenu {
  caminho: string;
  rotulo: string;
  icone: LucideIcon;
  /** Capacidade exigida, como a API devolve em `/eu`. Sem ela, o item é de todos. */
  capacidade?: string;
}

export interface GrupoMenu {
  /** `null`: itens soltos, sem título de grupo. */
  titulo: string | null;
  itens: readonly ItemMenu[];
}

/** O menu completo. O que cada um vê sai das capacidades do `/eu` (o servidor confere de novo). */
export const MENU: readonly GrupoMenu[] = [
  {
    titulo: null,
    itens: [
      { caminho: "/inicio", rotulo: "Início", icone: HouseIcon },
      // CEO e gestores (o servidor recorta pela jornada ou pela carteira); o atendente não vê.
      { caminho: "/painel", rotulo: "Painel", icone: ChartColumnIcon, capacidade: "painel.ver" },
    ],
  },
  {
    titulo: "Operação",
    itens: [
      { caminho: "/leads", rotulo: "Fila de leads", icone: InboxIcon, capacidade: "leads.ver" },
      { caminho: "/tarefas", rotulo: "Minhas tarefas", icone: ListChecksIcon, capacidade: "leads.trabalhar" },
      // A fila reserva é a do CEO (quem configura filas); o servidor filtra de novo.
      { caminho: "/reserva", rotulo: "Fila reserva", icone: LifeBuoyIcon, capacidade: "filas.configurar" },
    ],
  },
  {
    titulo: "Configuração",
    itens: [
      { caminho: "/configuracao/contas", rotulo: "Contas", icone: Building2Icon, capacidade: "catalogo.configurar" },
      { caminho: "/configuracao/ofertas", rotulo: "Ofertas", icone: TagIcon, capacidade: "catalogo.configurar" },
      { caminho: "/configuracao/campanhas", rotulo: "Campanhas", icone: MegaphoneIcon, capacidade: "catalogo.configurar" },
      { caminho: "/configuracao/nichos", rotulo: "Nichos", icone: TargetIcon, capacidade: "catalogo.configurar" },
      { caminho: "/configuracao/landings", rotulo: "Landings", icone: AppWindowIcon, capacidade: "catalogo.configurar" },
      { caminho: "/configuracao/chaves", rotulo: "Chaves de formulário", icone: KeyRoundIcon, capacidade: "catalogo.configurar" },
      { caminho: "/configuracao/filas", rotulo: "Filas", icone: UsersIcon, capacidade: "filas.configurar" },
      { caminho: "/configuracao/funis", rotulo: "Funis", icone: FunnelIcon, capacidade: "funis.configurar" },
      { caminho: "/configuracao/usuarios", rotulo: "Usuários", icone: UserCogIcon, capacidade: "usuarios.gerenciar" },
    ],
  },
];

/** Grupos e itens que o perfil pode ver; grupo sem item some. */
export function menuPara(capacidades: readonly string[]): GrupoMenu[] {
  return MENU.map((g) => ({ ...g, itens: g.itens.filter((i) => i.capacidade === undefined || capacidades.includes(i.capacidade)) })).filter(
    (g) => g.itens.length > 0,
  );
}
