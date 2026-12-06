import { corpoAlterarOferta, corpoCriarOferta, type RespostaOferta } from "@mosaico-crm/contracts";
import { RECURSOS, useOpcoes } from "../../api/recursos";
import { PaginaCatalogo } from "./pagina-catalogo";
import { OPCOES, ROTULOS, rotulo } from "./rotulos";

const aquisicao = {
  nome: "aquisicao",
  rotulo: "Aquisição",
  tipo: "selecao",
  opcoes: OPCOES.aquisicao,
  opcaoVazia: "Não definida",
  ajuda: "Estratégia interna: nunca aparece para o parceiro nem no site.",
} as const;

export function Ofertas() {
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  return (
    <PaginaCatalogo<RespostaOferta>
      titulo="Ofertas"
      descricao="O que cada conta oferece. A jornada da oferta define o funil, a fila e o formulário dos leads."
      nomeItem="oferta"
      tituloCriar="Nova oferta"
      recurso={RECURSOS.ofertas}
      rotuloDe={(o) => o.nome}
      colunas={[
        { cabecalho: "Nome", valor: (o) => o.nome },
        { cabecalho: "Conta", valor: (o) => contas.nomeDe(o.contaId) },
        { cabecalho: "Jornada", valor: (o) => ROTULOS.jornada[o.jornada] },
        { cabecalho: "Aquisição", valor: (o) => rotulo(ROTULOS.aquisicao, o.aquisicao) },
      ]}
      criar={{
        esquema: corpoCriarOferta,
        campos: [
          { nome: "nome", rotulo: "Nome" },
          { nome: "contaId", rotulo: "Conta", tipo: "selecao", opcoes: contas.opcoes },
          { nome: "jornada", rotulo: "Jornada", tipo: "selecao", opcoes: OPCOES.jornada },
          { ...aquisicao, vazio: "omitir" },
        ],
      }}
      alterar={{
        esquema: corpoAlterarOferta,
        campos: () => [{ nome: "nome", rotulo: "Nome" }, { ...aquisicao, vazio: "nulo" }],
        valores: (o) => ({ nome: o.nome, aquisicao: o.aquisicao ?? "" }),
      }}
    />
  );
}
