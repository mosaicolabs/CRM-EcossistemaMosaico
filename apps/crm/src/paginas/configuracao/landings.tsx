import { corpoAlterarLanding, corpoCriarLanding, type RespostaLanding } from "@mosaico-crm/contracts";
import { RECURSOS, useOpcoes } from "../../api/recursos";
import { PaginaCatalogo } from "./pagina-catalogo";

export function Landings() {
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  const campanhas = useOpcoes(RECURSOS.campanhas, (c) => c.nome);
  const nichos = useOpcoes(RECURSOS.nichos, (n) => n.nome);
  const chaves = useOpcoes(RECURSOS.chaves, (c) => c.rotulo);
  const subdominio = {
    nome: "subdominio",
    rotulo: "Subdomínio",
    ajuda: "Só o nome, sem o domínio. As landings ainda não são publicadas.",
    maximo: 63,
  } as const;
  const chave = { nome: "chaveId", rotulo: "Chave de formulário", tipo: "selecao", opcoes: chaves.opcoes, opcaoVazia: "Nenhuma" } as const;
  return (
    <PaginaCatalogo<RespostaLanding>
      titulo="Landings"
      descricao="Páginas de captação dos parceiros. O cadastro existe; a publicação chega numa fase seguinte."
      nomeItem="landing"
      tituloCriar="Nova landing"
      recurso={RECURSOS.landings}
      rotuloDe={(l) => l.nome}
      colunas={[
        { cabecalho: "Nome", valor: (l) => l.nome },
        { cabecalho: "Conta", valor: (l) => contas.nomeDe(l.contaId) },
        { cabecalho: "Campanha", valor: (l) => campanhas.nomeDe(l.campanhaId) },
        { cabecalho: "Subdomínio", valor: (l) => l.subdominio ?? "—" },
        { cabecalho: "Chave", valor: (l) => chaves.nomeDe(l.chaveId) },
      ]}
      criar={{
        esquema: corpoCriarLanding,
        campos: [
          { nome: "nome", rotulo: "Nome" },
          { nome: "contaId", rotulo: "Conta", tipo: "selecao", opcoes: contas.opcoes },
          { ...subdominio, vazio: "omitir" },
          { nome: "campanhaId", rotulo: "Campanha", tipo: "selecao", opcoes: campanhas.opcoes, opcaoVazia: "Nenhuma", vazio: "omitir" },
          { nome: "nichoId", rotulo: "Nicho", tipo: "selecao", opcoes: nichos.opcoes, opcaoVazia: "Nenhum", vazio: "omitir" },
          { ...chave, vazio: "omitir" },
        ],
      }}
      alterar={{
        esquema: corpoAlterarLanding,
        campos: () => [{ nome: "nome", rotulo: "Nome" }, { ...subdominio, vazio: "nulo" }, { ...chave, vazio: "nulo" }],
        valores: (l) => ({ nome: l.nome, subdominio: l.subdominio ?? "", chaveId: l.chaveId ?? "" }),
      }}
    />
  );
}
