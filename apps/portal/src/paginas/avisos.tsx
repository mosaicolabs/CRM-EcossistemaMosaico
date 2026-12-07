import { Link, useOutletContext } from "react-router";
import type { RespostaSessaoPortal } from "@mosaico-crm/contracts";
import { Button, EstadoCarregando, EstadoVazio } from "@mosaico-crm/ui";
import { usarAvisos, usarMarcarAvisoLido } from "../api/avisos";
import { ErroTela } from "../componentes/erro-tela";
import { formatarDataHora } from "../app/formato";
import { mensagemAmigavel } from "../erros/mensagens";

const TIPO: Record<"LEAD_NOVO" | "LEAD_ENTREGUE", string> = {
  LEAD_NOVO: "Lead novo",
  LEAD_ENTREGUE: "Lead entregue",
};

/**
 * Avisos da conta, consultados a cada 60 s (`INTERVALO_AVISOS_MS`). O nível decide o conteúdo: no
 * nível 1 não existe `leadId`, então não há link para lead.
 */
export function Avisos() {
  const sessao = useOutletContext<RespostaSessaoPortal>();
  const avisos = usarAvisos(sessao.nivel);
  const marcar = usarMarcarAvisoLido(sessao.nivel);

  if (avisos.isPending) return <EstadoCarregando rotulo="Carregando os avisos…" />;
  if (avisos.isError) return <ErroTela erro={avisos.error} aoTentarNovamente={() => void avisos.refetch()} />;

  const { itens, naoLidos } = avisos.data;
  const erroMarcar = marcar.isError ? mensagemAmigavel(marcar.error) : null;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-texto">Avisos</h1>
      <p className="text-sm text-texto-suave">{`Não lidos: ${naoLidos}`}</p>
      {erroMarcar ? (
        <p role="alert" className="text-sm text-erro">
          {erroMarcar.titulo}. {erroMarcar.descricao}
        </p>
      ) : null}
      {itens.length === 0 ? (
        <EstadoVazio titulo="Nenhum aviso por enquanto." />
      ) : (
        <ul className="flex flex-col gap-3">
          {itens.map((aviso) => {
            const lido = aviso.lidoEm !== null;
            const leadId = "leadId" in aviso ? aviso.leadId : undefined;
            return (
              <li key={aviso.id} className="flex flex-col gap-2 rounded-md border border-divisor bg-superficie p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-1">
                  <p className="text-base font-semibold text-texto">{TIPO[aviso.tipo]}</p>
                  <p className="text-sm text-texto-suave">
                    {`${formatarDataHora(aviso.criadoEm)} · ${lido ? "Lido" : "Não lido"}`}
                  </p>
                  {leadId ? (
                    <Link to={`/leads/${leadId}`} className="inline-flex min-h-11 items-center text-sm font-medium text-texto underline underline-offset-4">
                      Abrir lead
                    </Link>
                  ) : null}
                </div>
                {lido ? null : (
                  <Button variant="outline" size="sm" className="min-h-11" disabled={marcar.isPending} onClick={() => marcar.mutate(aviso.id)}>
                    Marcar como lido
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
