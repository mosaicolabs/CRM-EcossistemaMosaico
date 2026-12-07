import { ChevronsUpDownIcon, CircleIcon, LogOutIcon } from "lucide-react";
import type { RespostaEu } from "@mosaico-crm/contracts";
import {
  Avatar,
  AvatarFallback,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@mosaico-crm/ui";
import { useMeuAtendimento } from "../api/trabalho";

const ROTULO_PERFIL: Record<string, string> = {
  CEO: "CEO",
  GESTOR_PARCEIRO: "Gestor de parceiro",
  GESTOR_AFILIADOS: "Gestor de afiliados",
  ATENDENTE: "Atendente",
};

export function rotuloPerfil(perfil: string): string {
  return ROTULO_PERFIL[perfil] ?? perfil;
}

/** Iniciais da primeira e da última palavra do nome; nome vazio vira "?". */
export function iniciais(nome: string): string {
  const palavras = nome.trim().split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return "?";
  const primeira = palavras[0]!;
  const ultima = palavras.length > 1 ? palavras[palavras.length - 1]! : "";
  return `${primeira.charAt(0)}${ultima.charAt(0)}`.toUpperCase();
}

/** Só existe dentro do menu aberto: a consulta roda quando a pessoa abre. Quem não trabalha leads não tem disponibilidade. */
function Disponibilidade() {
  const { consulta } = useMeuAtendimento();
  const texto = consulta.data ? (consulta.data.disponivel ? "Disponível" : "Indisponível") : consulta.isError ? "Não foi possível consultar" : "Consultando…";
  return (
    <p role="status" aria-live="polite" className="flex items-center gap-1.5 px-2 pb-1.5 text-xs text-muted-foreground">
      <CircleIcon aria-hidden="true" className={`size-2.5 ${consulta.data?.disponivel ? "fill-current" : ""}`} />
      <span>Disponibilidade: {texto}</span>
    </p>
  );
}

export function MenuPerfil({ usuario, sair }: { usuario: RespostaEu; sair: () => void }) {
  const perfil = rotuloPerfil(usuario.perfil);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-auto gap-2 px-2 py-1 pointer-coarse:min-h-11" aria-label={`Menu do perfil de ${usuario.nome}`}>
          <Avatar className="size-8">
            <AvatarFallback aria-hidden="true">{iniciais(usuario.nome)}</AvatarFallback>
          </Avatar>
          <span className="hidden min-w-0 flex-col items-start text-left leading-tight sm:flex">
            <span className="max-w-40 truncate text-sm font-semibold">{usuario.nome}</span>
            <span className="text-xs font-normal text-muted-foreground">{perfil}</span>
          </span>
          <ChevronsUpDownIcon aria-hidden="true" className="hidden size-4 sm:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
          <span className="truncate text-sm font-semibold">{usuario.nome}</span>
          <span className="text-xs text-muted-foreground">{perfil}</span>
        </DropdownMenuLabel>
        {usuario.capacidades.includes("leads.trabalhar") ? <Disponibilidade /> : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={sair}>
          <LogOutIcon aria-hidden="true" />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
