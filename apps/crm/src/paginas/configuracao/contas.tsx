import { corpoAlterarConta, corpoCriarConta, type RespostaConta } from "@mosaico-crm/contracts";
import { RECURSOS } from "../../api/recursos";
import { useEuAtual } from "../../app/eu-atual";
import { BlocoPortalConta } from "./bloco-portal-conta";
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

const frente = {
  nome: "codigoFrente",
  rotulo: "Frente da Renda Mosaico",
  tipo: "selecao",
  opcoes: OPCOES.codigoFrente,
  opcaoVazia: "Sem frente",
  ajuda: "Só para conta de parceiro. Liga a empresa aos afiliados da frente, na tela Empresas. Cada frente liga a uma só empresa.",
} as const;

const FILTROS = [{ chave: "tipo", rotulo: "Tipo", tipo: "opcao", opcoes: OPCOES.tipoConta }] as const;

export function Contas() {
  const eu = useEuAtual();
  const podeGerenciarPortal = eu.capacidades.includes("portal.gerenciar");
  return (
    <PaginaCatalogo<RespostaConta>
      titulo="Contas"
      descricao="A Mosaico (conta interna) e cada parceiro. Ofertas, campanhas, landings e filas ficam ligadas a uma conta."
      nomeItem="conta"
      tituloCriar="Nova conta"
      recurso={RECURSOS.contas}
      rotuloDe={(c) => c.nome}
      colunas={[
        { id: "nome", cabecalho: "Nome", texto: (c) => c.nome, truncar: true },
        { id: "tipo", cabecalho: "Tipo", texto: (c) => ROTULOS.tipoConta[c.tipo] },
        { id: "nivelPortal", cabecalho: "Nível do portal", texto: (c) => rotulo(ROTULOS.nivelPortal, c.nivelPortal) },
        { id: "codigoFrente", cabecalho: "Frente", texto: (c) => rotulo(ROTULOS.codigoFrente, c.codigoFrente) },
      ]}
      filtros={FILTROS}
      criar={{
        esquema: corpoCriarConta,
        campos: [
          { nome: "nome", rotulo: "Nome" },
          { nome: "tipo", rotulo: "Tipo", tipo: "selecao", opcoes: OPCOES.tipoConta },
          { ...nivel, vazio: "omitir" },
          { ...frente, vazio: "omitir" },
        ],
      }}
      alterar={{
        esquema: corpoAlterarConta,
        campos: () => [{ nome: "nome", rotulo: "Nome" }, { ...nivel, vazio: "nulo" }, { ...frente, vazio: "nulo" }],
        valores: (c) => ({ nome: c.nome, nivelPortal: c.nivelPortal ?? "", codigoFrente: c.codigoFrente ?? "" }),
      }}
      complemento={(c) => <BlocoPortalConta conta={c} podeGerenciar={podeGerenciarPortal} />}
    />
  );
}
