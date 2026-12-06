import { corpoAlterarConta, corpoCriarConta, type RespostaConta } from "@mosaico-crm/contracts";
import { RECURSOS } from "../../api/recursos";
import { PaginaCatalogo } from "./pagina-catalogo";
import { OPCOES, ROTULOS, rotulo } from "./rotulos";

const nivel = {
  nome: "nivelPortal",
  rotulo: "Nível do portal",
  tipo: "selecao",
  opcoes: OPCOES.nivelPortal,
  opcaoVazia: "Sem portal",
  ajuda: "Só para contas de parceiro.",
} as const;

export function Contas() {
  return (
    <PaginaCatalogo<RespostaConta>
      titulo="Contas"
      descricao="A Mosaico (conta interna) e cada parceiro. Ofertas, campanhas, landings e filas ficam ligadas a uma conta."
      nomeItem="conta"
      tituloCriar="Nova conta"
      recurso={RECURSOS.contas}
      rotuloDe={(c) => c.nome}
      colunas={[
        { cabecalho: "Nome", valor: (c) => c.nome },
        { cabecalho: "Tipo", valor: (c) => ROTULOS.tipoConta[c.tipo] },
        { cabecalho: "Nível do portal", valor: (c) => rotulo(ROTULOS.nivelPortal, c.nivelPortal) },
      ]}
      criar={{
        esquema: corpoCriarConta,
        campos: [
          { nome: "nome", rotulo: "Nome" },
          { nome: "tipo", rotulo: "Tipo", tipo: "selecao", opcoes: OPCOES.tipoConta },
          { ...nivel, vazio: "omitir" },
        ],
      }}
      alterar={{
        esquema: corpoAlterarConta,
        campos: () => [{ nome: "nome", rotulo: "Nome" }, { ...nivel, vazio: "nulo" }],
        valores: (c) => ({ nome: c.nome, nivelPortal: c.nivelPortal ?? "" }),
      }}
    />
  );
}
