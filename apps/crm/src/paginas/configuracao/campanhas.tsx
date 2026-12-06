import { corpoCriarCampanha, corpoRenomear, type RespostaCampanha } from "@mosaico-crm/contracts";
import { RECURSOS, useOpcoes } from "../../api/recursos";
import { PaginaCatalogo } from "./pagina-catalogo";

export function Campanhas() {
  const ofertas = useOpcoes(RECURSOS.ofertas, (o) => o.nome);
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  return (
    <PaginaCatalogo<RespostaCampanha>
      titulo="Campanhas"
      descricao="Campanhas de uma oferta. A conta vem da oferta."
      nomeItem="campanha"
      tituloCriar="Nova campanha"
      recurso={RECURSOS.campanhas}
      rotuloDe={(c) => c.nome}
      colunas={[
        { cabecalho: "Nome", valor: (c) => c.nome },
        { cabecalho: "Oferta", valor: (c) => ofertas.nomeDe(c.ofertaId) },
        { cabecalho: "Conta", valor: (c) => contas.nomeDe(c.contaId) },
      ]}
      criar={{
        esquema: corpoCriarCampanha,
        campos: [
          { nome: "nome", rotulo: "Nome" },
          { nome: "ofertaId", rotulo: "Oferta", tipo: "selecao", opcoes: ofertas.opcoes },
        ],
      }}
      alterar={{ esquema: corpoRenomear, campos: () => [{ nome: "nome", rotulo: "Nome" }], valores: (c) => ({ nome: c.nome }) }}
    />
  );
}
