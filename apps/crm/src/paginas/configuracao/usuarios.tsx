import { useState, type FormEvent } from "react";
import { BriefcaseIcon } from "lucide-react";
import { analisar, corpoConvidarUsuario, type RespostaUsuario } from "@mosaico-crm/contracts";
import {
  BadgeEtapa,
  Botao,
  CampoSelecao,
  CampoTexto,
  Icone,
  PainelLateral,
  Tabela,
  TabelaCabecalho,
  TabelaCabecalhoCelula,
  TabelaCelula,
  TabelaCorpo,
  TabelaLegenda,
  TabelaLinha,
  avisar,
} from "@mosaico-crm/ui";
import { LIMITE_PAGINA, RECURSOS, useLista, useOpcoes } from "../../api/recursos";
import { useAlterarContasDoGestor, useConvidarUsuario } from "../../api/usuarios";
import { Bloco, EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { Paginacao } from "../../componentes/paginacao";
import { SelecaoMultipla } from "../../componentes/selecao-multipla";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { OPCOES, ROTULOS } from "./rotulos";

const ROTULO_ESTADO: Record<RespostaUsuario["estado"], string> = { CONVIDADO: "Convidado", ATIVO: "Ativo", INATIVO: "Inativo" };

function Convidar({ contas }: { contas: { valor: string; rotulo: string }[] }) {
  const convidar = useConvidarUsuario();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [perfil, setPerfil] = useState("");
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<unknown>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    const corpo = {
      nome: nome.trim(),
      email: email.trim(),
      perfil,
      ...(perfil === "GESTOR_PARCEIRO" ? { contas: marcadas } : {}),
    };
    const novos: Record<string, string> = {};
    if (corpo.nome === "") novos.nome = "Preencha este campo.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(corpo.email)) novos.email = "Informe um e-mail válido.";
    if (perfil === "") novos.perfil = "Preencha este campo.";
    if (Object.keys(novos).length === 0 && !analisar(corpoConvidarUsuario, corpo).ok) novos.nome = "Confira os dados.";
    setErros(novos);
    if (Object.keys(novos).length > 0) return;
    try {
      await convidar.mutateAsync(corpo);
      setNome("");
      setEmail("");
      setPerfil("");
      setMarcadas([]);
      avisar.sucesso("Convite registrado.", { id: "acao:convidar usuário" });
    } catch (falha) {
      setErro(falha);
    }
  }

  return (
    <Bloco titulo="Convidar usuário" descricao="O acesso é só por convite. O convite chega por e-mail; o perfil e as contas valem a partir do primeiro login.">
      <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <CampoTexto rotulo="Nome" required maxLength={120} value={nome} erro={erros.nome} onChange={(e) => setNome(e.target.value)} />
          <CampoTexto rotulo="E-mail" type="email" required maxLength={254} autoComplete="off" value={email} erro={erros.email} onChange={(e) => setEmail(e.target.value)} />
          <CampoSelecao rotulo="Perfil" required opcoes={OPCOES.perfil} opcaoVazia="Selecione…" value={perfil} erro={erros.perfil} onChange={(e) => setPerfil(e.target.value)} />
        </div>
        {perfil === "GESTOR_PARCEIRO" ? (
          <SelecaoMultipla legenda="Contas da carteira" opcoes={contas} marcados={marcadas} aoMudar={setMarcadas} />
        ) : null}
        <AlertaFormulario erro={erro} contexto={{ rotuloCampo: { nome: "Nome", email: "E-mail", perfil: "Perfil", contas: "Contas da carteira" } }} />
        <div className="flex items-center gap-3">
          <Botao type="submit" disabled={convidar.isPending}>
            {convidar.isPending ? "Enviando…" : "Convidar"}
          </Botao>
        </div>
      </form>
    </Bloco>
  );
}

function CarteiraDoGestor({ usuario, contas, aoFechar }: { usuario: RespostaUsuario; contas: { valor: string; rotulo: string }[]; aoFechar: () => void }) {
  const alterar = useAlterarContasDoGestor();
  const [marcadas, setMarcadas] = useState<string[]>(usuario.contas);
  const [erro, setErro] = useState<unknown>(null);
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setErro(null);
        // Carteira antiga com conta que não é de parceiro: sai ao salvar (a lista já carregou).
        const validas = contas.length > 0 ? marcadas.filter((m) => contas.some((c) => c.valor === m)) : marcadas;
        alterar.mutateAsync({ id: usuario.id, contas: validas }).then(() => {
          avisar.sucesso("Carteira atualizada.", { id: "acao:salvar carteira" });
          aoFechar();
        }, setErro);
      }}
    >
      <SelecaoMultipla legenda="Contas da carteira" opcoes={contas} marcados={marcadas} aoMudar={setMarcadas} />
      <p className="text-sm text-texto-suave">A carteira aceita só contas de parceiro. Sem nenhuma conta, o gestor não vê filas, leads nem painel.</p>
      <AlertaFormulario erro={erro} contexto={{ rotuloCampo: { contas: "Contas da carteira" } }} />
      <div>
        <Botao type="submit" disabled={alterar.isPending}>
          {alterar.isPending ? "Salvando…" : "Salvar contas"}
        </Botao>
      </div>
    </form>
  );
}

/** Usuários internos: convite e a carteira de contas do gestor de parceiro (D7). */
export function Usuarios() {
  const [deslocamento, setDeslocamento] = useState(0);
  const lista = useLista(RECURSOS.usuarios, deslocamento);
  // A carteira do gestor de parceiro só aceita contas de PARCEIRO (a conta interna da Mosaico daria
  // acesso aos leads de afiliados e de empresas); a API recusa as outras.
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome, true, (c) => c.tipo === "PARCEIRO");
  const [editando, setEditando] = useState<RespostaUsuario | null>(null);
  return (
    <Pagina titulo="Usuários" descricao="Quem acessa o CRM e com qual perfil. O gestor de parceiro vê só as contas da carteira dele.">
      <Convidar contas={contas.opcoes} />
      {EstadoDaConsulta({ consulta: lista, rotulo: "os usuários" }) ?? (
        <div className="flex flex-col gap-3">
          <Tabela>
            <TabelaLegenda>Usuários</TabelaLegenda>
            <TabelaCabecalho>
              <TabelaLinha>
                <TabelaCabecalhoCelula>Nome</TabelaCabecalhoCelula>
                <TabelaCabecalhoCelula>E-mail</TabelaCabecalhoCelula>
                <TabelaCabecalhoCelula>Perfil</TabelaCabecalhoCelula>
                <TabelaCabecalhoCelula>Estado</TabelaCabecalhoCelula>
                <TabelaCabecalhoCelula>Contas da carteira</TabelaCabecalhoCelula>
                <TabelaCabecalhoCelula>
                  <span className="sr-only">Ações</span>
                </TabelaCabecalhoCelula>
              </TabelaLinha>
            </TabelaCabecalho>
            <TabelaCorpo>
              {lista.data?.itens.map((u) => (
                <TabelaLinha key={u.id}>
                  <TabelaCelula>{u.nome}</TabelaCelula>
                  <TabelaCelula>{u.email}</TabelaCelula>
                  <TabelaCelula>{ROTULOS.perfil[u.perfil]}</TabelaCelula>
                  <TabelaCelula>
                    <BadgeEtapa tom={u.estado === "ATIVO" ? "sucesso" : u.estado === "CONVIDADO" ? "info" : "neutro"}>{ROTULO_ESTADO[u.estado]}</BadgeEtapa>
                  </TabelaCelula>
                  <TabelaCelula>{u.perfil === "GESTOR_PARCEIRO" ? (u.contas.length === 0 ? "Nenhuma" : u.contas.map((c) => contas.nomeDe(c)).join(", ")) : "—"}</TabelaCelula>
                  <TabelaCelula>
                    {u.perfil === "GESTOR_PARCEIRO" && u.estado !== "INATIVO" ? (
                      <Botao variante="ghost" tamanho="sm" aria-label={`Contas da carteira de ${u.nome}`} onClick={() => setEditando(u)}>
                        <Icone icone={BriefcaseIcon} size={16} />
                        Contas
                      </Botao>
                    ) : null}
                  </TabelaCelula>
                </TabelaLinha>
              ))}
            </TabelaCorpo>
          </Tabela>
          {lista.data ? <Paginacao total={lista.data.total} limite={LIMITE_PAGINA} deslocamento={deslocamento} aoMudar={setDeslocamento} /> : null}
        </div>
      )}
      <PainelLateral
        aberto={editando !== null}
        aoMudarAberto={(aberto) => {
          if (!aberto) setEditando(null);
        }}
        titulo={editando ? `Contas de ${editando.nome}` : "Contas"}
      >
        {editando ? <CarteiraDoGestor key={editando.id} usuario={editando} contas={contas.opcoes} aoFechar={() => setEditando(null)} /> : null}
      </PainelLateral>
    </Pagina>
  );
}
