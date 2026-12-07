import { Avatar, AvatarFallback, cn } from "@mosaico-crm/ui";

/** Iniciais do primeiro e do último nome (ou "?" sem nome). Só para exibição: o nome completo vem em texto ao lado. */
export function obterIniciais(nome?: string | null): string {
  const partes = (nome ?? "").trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0]!.charAt(0);
  const ultima = partes.length > 1 ? partes[partes.length - 1]!.charAt(0) : "";
  return `${primeira}${ultima}`.toLocaleUpperCase("pt-BR");
}

/** Avatar de texto com as iniciais. Decorativo (`aria-hidden`): quem lê o nome é o texto da página. */
export function Iniciais({ nome, className }: { nome?: string | null; className?: string }) {
  return (
    <Avatar aria-hidden="true" className={cn("size-9 shrink-0", className)}>
      <AvatarFallback className="bg-marca-100 text-xs font-semibold text-texto">{obterIniciais(nome)}</AvatarFallback>
    </Avatar>
  );
}
