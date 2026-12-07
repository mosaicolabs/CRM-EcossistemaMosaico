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
    codigo: true,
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
        { id: "nome", cabecalho: "Nome", texto: (l) => l.nome, truncar: true },
        { id: "conta", cabecalho: "Conta", texto: (l) => contas.nomeDe(l.contaId), truncar: true },
        { id: "campanha", cabecalho: "Campanha", texto: (l) => campanhas.nomeDe(l.campanhaId), truncar: true },
        { id: "subdominio", cabecalho: "Subdomínio", texto: (l) => l.subdominio ?? "—", codigo: true },
        { id: "chave", cabecalho: "Chave", texto: (l) => chaves.nomeDe(l.chaveId), truncar: true },
      ]}
      filtros={[{ chave: "contaId", rotulo: "Conta", tipo: "id", opcoes: contas.opcoes }]}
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
