import { Link } from "react-router";
import type { ResumoEmpresa } from "@mosaico-crm/contracts";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, cn, focoVisivel } from "@mosaico-crm/ui";
import type { JornadaApi } from "../api/trabalho";
import { ROTULOS, rotulo } from "../paginas/configuracao/rotulos";

/** Rótulos curtos das jornadas no cartão. As contagens ficam separadas: nunca somamos jornadas. */
export const JORNADA_CURTA: Record<JornadaApi, string> = {
  AFILIADO: "Afiliados",
  EMPRESA: "Empresas",
  COMPRADOR_PARCEIRO: "Compradores",
};

const ORDEM: readonly JornadaApi[] = ["AFILIADO", "EMPRESA", "COMPRADOR_PARCEIRO"];

/**
 * Cartão de uma empresa do portfólio: nome tipográfico (sem logo inventado), tipo, frente e ofertas,
 * com os leads abertos de cada jornada que o perfil vê. Sem total geral (jornadas nunca somadas).
 */
export function CartaoEmpresa({ empresa }: { empresa: ResumoEmpresa }) {
  const contagens = ORDEM.filter((j) => j in empresa.abertosPorJornada);
  const frente = empresa.codigoFrente ? rotulo(ROTULOS.codigoFrente, empresa.codigoFrente) : null;
  return (
    <Link
      to={`/empresas/${encodeURIComponent(empresa.contaId)}`}
      className={cn("block rounded-xl", focoVisivel)}
      aria-label={`Abrir a empresa ${empresa.nome}`}
    >
      <Card className="h-full transition-colors hover:bg-muted/40">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{empresa.tipo === "INTERNA" ? "Mosaico" : "Parceiro"}</Badge>
            {frente ? <Badge variant="secondary">{frente}</Badge> : null}
          </div>
          <CardTitle className="text-lg">{empresa.nome}</CardTitle>
          <CardDescription>
            {empresa.ofertas.length > 0 ? empresa.ofertas.join(" · ") : "Nenhuma oferta cadastrada."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {contagens.map((j) => (
              <div key={j} className="flex flex-col">
                <dt className="text-texto-suave">{JORNADA_CURTA[j]}: leads abertos</dt>
                <dd className="font-mono text-base font-semibold text-texto tabular-nums">{empresa.abertosPorJornada[j] ?? 0}</dd>
              </div>
            ))}
            {empresa.afiliadosInteressados !== undefined ? (
              <div className="flex flex-col">
                <dt className="text-texto-suave">Afiliados interessados</dt>
                <dd className="font-mono text-base font-semibold text-texto tabular-nums">{empresa.afiliadosInteressados}</dd>
                <dd className="text-xs text-texto-suave">Interessados: afiliados que pediram esta frente. Abertos: leads de afiliado em andamento.</dd>
              </div>
            ) : null}
          </dl>
        </CardContent>
      </Card>
    </Link>
  );
}
