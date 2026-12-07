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
        { id: "nome", cabecalho: "Nome", texto: (c) => c.nome, truncar: true },
        { id: "oferta", cabecalho: "Oferta", texto: (c) => ofertas.nomeDe(c.ofertaId), truncar: true },
        { id: "conta", cabecalho: "Conta", texto: (c) => contas.nomeDe(c.contaId), truncar: true },
      ]}
      filtros={[{ chave: "ofertaId", rotulo: "Oferta", tipo: "id", opcoes: ofertas.opcoes }]}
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
