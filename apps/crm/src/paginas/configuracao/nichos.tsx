import { corpoCriarNicho, corpoRenomear, type RespostaNicho } from "@mosaico-crm/contracts";
import { RECURSOS, useOpcoes } from "../../api/recursos";
import { PaginaCatalogo } from "./pagina-catalogo";

export function Nichos() {
  const campanhas = useOpcoes(RECURSOS.campanhas, (c) => c.nome);
  return (
    <PaginaCatalogo<RespostaNicho>
      titulo="Nichos"
      descricao="Recortes de público dentro de uma campanha."
      nomeItem="nicho"
      tituloCriar="Novo nicho"
      recurso={RECURSOS.nichos}
      rotuloDe={(n) => n.nome}
      colunas={[
        { cabecalho: "Nome", valor: (n) => n.nome },
        { cabecalho: "Campanha", valor: (n) => campanhas.nomeDe(n.campanhaId) },
      ]}
      criar={{
        esquema: corpoCriarNicho,
        campos: [
          { nome: "nome", rotulo: "Nome" },
          { nome: "campanhaId", rotulo: "Campanha", tipo: "selecao", opcoes: campanhas.opcoes },
        ],
      }}
      alterar={{ esquema: corpoRenomear, campos: () => [{ nome: "nome", rotulo: "Nome" }], valores: (n) => ({ nome: n.nome }) }}
    />
  );
}
