import {
  AppWindowIcon,
  BriefcaseBusinessIcon,
  CalculatorIcon,
  ChartColumnIcon,
  ClipboardCheckIcon,
  Building2Icon,
  ContactRoundIcon,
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
  /** Rótulo da página aberta dentro do item (ex.: a ficha de um lead), para o breadcrumb. */
  detalhe?: string;
}

export interface GrupoMenu {
  titulo: string;
  itens: readonly ItemMenu[];
}

/** O menu completo. O que cada um vê sai das capacidades do `/eu` (o servidor confere de novo). */
export const MENU: readonly GrupoMenu[] = [
  {
    titulo: "Visão geral",
    itens: [
      { caminho: "/inicio", rotulo: "Início", icone: HouseIcon },
      // CEO e gestores (o servidor recorta pela jornada ou pela carteira); o atendente não vê.
      { caminho: "/painel", rotulo: "Painel", icone: ChartColumnIcon, capacidade: "painel.ver" },
    ],
  },
  {
    titulo: "Operação",
    itens: [
      { caminho: "/leads", rotulo: "Fila de leads", icone: InboxIcon, capacidade: "leads.ver", detalhe: "Ficha do lead" },
      { caminho: "/tarefas", rotulo: "Minhas tarefas", icone: ListChecksIcon, capacidade: "leads.trabalhar" },
      // A fila reserva é a do CEO (quem configura filas); o servidor filtra de novo.
      { caminho: "/reserva", rotulo: "Fila reserva", icone: LifeBuoyIcon, capacidade: "filas.configurar" },
    ],
  },
  // Grupo sem item some do menu (`menuPara`). Empresas exige `painel.ver` (ruling R4 do plano 004).
  {
    titulo: "Relacionamento",
    itens: [
      { caminho: "/contatos", rotulo: "Contatos", icone: ContactRoundIcon, capacidade: "leads.ver" },
      { caminho: "/empresas", rotulo: "Empresas", icone: BriefcaseBusinessIcon, capacidade: "painel.ver", detalhe: "Empresa" },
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
      { caminho: "/configuracao/filas", rotulo: "Filas", icone: UsersIcon, capacidade: "filas.configurar", detalhe: "Fila" },
      { caminho: "/configuracao/funis", rotulo: "Funis", icone: FunnelIcon, capacidade: "funis.configurar", detalhe: "Funil" },
      { caminho: "/configuracao/criterios", rotulo: "Critérios de avaliação", icone: ClipboardCheckIcon, capacidade: "afiliados.avaliar" },
      { caminho: "/configuracao/regra-nota", rotulo: "Regra da nota", icone: CalculatorIcon, capacidade: "afiliados.avaliar" },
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

const PAGINAS_INTERNAS = [{ prefixo: "/configuracao/atendentes", pai: "/configuracao/filas", rotulo: "Horário do atendente" }] as const;

export interface MigalhaTrilha {
  rotulo: string;
  /** Só a migalha do meio tem link; o grupo é só texto e a página atual não repete o link. */
  caminho?: string;
}

/** Trilha do breadcrumb para um caminho: grupo, item e, em página interna, o detalhe. Sem item conhecido, vazia. */
export function trilhaDe(pathname: string): MigalhaTrilha[] {
  // Páginas sem item de menu próprio, penduradas num item existente.
  for (const extra of PAGINAS_INTERNAS) {
    if (pathname.startsWith(`${extra.prefixo}/`)) {
      const pai = MENU.flatMap((g) => g.itens.map((item) => ({ grupo: g, item }))).find((x) => x.item.caminho === extra.pai);
      if (pai) return [{ rotulo: pai.grupo.titulo }, { rotulo: pai.item.rotulo, caminho: pai.item.caminho }, { rotulo: extra.rotulo }];
    }
  }
  let melhor: { grupo: GrupoMenu; item: ItemMenu } | null = null;
  for (const grupo of MENU) {
    for (const item of grupo.itens) {
      const casa = pathname === item.caminho || pathname.startsWith(`${item.caminho}/`);
      if (casa && (melhor === null || item.caminho.length > melhor.item.caminho.length)) melhor = { grupo, item };
    }
  }
  if (melhor === null) return [];
  const { grupo, item } = melhor;
  const interna = pathname !== item.caminho;
  return [
    { rotulo: grupo.titulo },
    interna ? { rotulo: item.rotulo, caminho: item.caminho } : { rotulo: item.rotulo },
    ...(interna ? [{ rotulo: item.detalhe ?? "Detalhe" }] : []),
  ];
}
