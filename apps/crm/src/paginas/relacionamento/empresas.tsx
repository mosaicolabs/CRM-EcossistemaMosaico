import { useState } from "react";
import { EstadoCarregando, EstadoVazio, Input } from "@mosaico-crm/ui";
import { useEmpresas } from "../../api/empresas";
import { CartaoEmpresa } from "../../componentes/cartao-empresa";
import { Pagina } from "../../componentes/pagina";
import { AlertaCarregamento } from "../../erros/alerta-carregamento";

/**
 * Empresas do portfólio (plano 004, Tarefa H): cartões das contas com a busca por nome. A busca é
 * local (a lista é pequena e não tem dado pessoal), então nada vai para a URL ou para a API.
 */
export function Empresas() {
  const consulta = useEmpresas();
  const [texto, setTexto] = useState("");
  const itens = consulta.data?.itens ?? [];
  const termo = texto.trim().toLowerCase();
  const visiveis = termo ? itens.filter((e) => e.nome.toLowerCase().includes(termo)) : itens;

  return (
    <Pagina titulo="Empresas" descricao="As contas do portfólio. Os leads abertos de cada jornada aparecem separados, nunca somados.">
      {consulta.isPending ? <EstadoCarregando rotulo="Carregando as empresas…" /> : null}
      <AlertaCarregamento erro={consulta.isError ? consulta.error : null} aoTentarNovamente={() => void consulta.refetch()} />

      {consulta.isSuccess && itens.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma empresa para mostrar"
          descricao="As empresas são as contas do catálogo. Cadastre-as em Configuração › Contas."
        />
      ) : null}

      {consulta.isSuccess && itens.length > 0 ? (
        <>
          <div className="flex max-w-md flex-col gap-1">
            <label htmlFor="busca-empresas" className="text-sm font-medium text-texto">
              Buscar empresa
            </label>
            <Input
              id="busca-empresas"
              name="busca-empresas"
              type="search"
              value={texto}
              maxLength={120}
              autoComplete="off"
              placeholder="Nome da empresa"
              onChange={(e) => setTexto(e.target.value)}
              className="min-h-11"
            />
          </div>
          {visiveis.length === 0 ? (
            <p className="text-sm text-texto-suave">Nenhuma empresa com esse nome.</p>
          ) : (
            <ul className="grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3" aria-label="Empresas">
              {visiveis.map((empresa) => (
                <li key={empresa.contaId}>
                  <CartaoEmpresa empresa={empresa} />
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </Pagina>
  );
}
