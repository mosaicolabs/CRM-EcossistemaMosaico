import { useMemo } from "react";
import { rotuloDoResponsavel } from "@mosaico-crm/contracts";
import { useRotulosDaFila } from "../../api/trabalho";
import { RECURSOS, useOpcoes } from "../../api/recursos";
import { useEuAtual } from "../../app/eu-atual";
import type { OpcaoSelecao } from "../../componentes/campos";

export interface EtapaDaFila {
  id: string;
  nome: string;
  categoriaBase: "NOVO" | "EM_ANDAMENTO" | "GANHO" | "PERDIDO";
  funilId: string;
  funilNome: string;
}

/**
 * Nomes que a fila e o quadro mostram (conta, campanha, etapa, responsável). A API devolve só o que
 * quem chama pode ver; nomes de pessoa só para quem gerencia usuários. Nada disso vai para a URL.
 */
export function useNomesDaFila() {
  const eu = useEuAtual();
  const rotulos = useRotulosDaFila();
  const usuarios = useOpcoes(RECURSOS.usuarios, (u) => u.nome, eu.capacidades.includes("usuarios.gerenciar"));

  return useMemo(() => {
    const r = rotulos.data;
    const paraOpcao = (l: { id: string; nome: string }): OpcaoSelecao => ({ valor: l.id, rotulo: l.nome });
    const contas = new Map((r?.contas ?? []).map((c) => [c.id, c.nome]));
    const campanhas = new Map((r?.campanhas ?? []).map((c) => [c.id, c.nome]));
    const etapas: EtapaDaFila[] = r?.etapas ?? [];
    const nomeEtapa = new Map(etapas.map((e) => [e.id, e.nome]));
    const funis = new Map<string, string>();
    for (const e of etapas) funis.set(e.funilId, e.funilNome);

    // Regra única da fila e de Contatos (`rotuloDoResponsavel`): nome só para quem gerencia usuários.
    const nomeResponsavel = (id: string | null): string =>
      rotuloDoResponsavel({
        responsavelId: id,
        atorId: eu.id,
        podeVerNomes: eu.capacidades.includes("usuarios.gerenciar"),
        nomeDe: (usuarioId) => {
          const nome = usuarios.nomeDe(usuarioId);
          return nome === "—" ? null : nome;
        },
      });

    return {
      rotulos,
      escopo: r?.escopo ?? null,
      etapas,
      funis: [...funis].map(([valor, rotulo]) => ({ valor, rotulo })),
      opcoes: {
        contas: (r?.contas ?? []).map(paraOpcao),
        campanhas: (r?.campanhas ?? []).map(paraOpcao),
        nichos: (r?.nichos ?? []).map(paraOpcao),
        etapas: etapas.map((e): OpcaoSelecao => ({ valor: e.id, rotulo: `${e.funilNome}: ${e.nome}` })),
        responsaveis: usuarios.opcoes.length > 0 ? usuarios.opcoes : [{ valor: eu.id, rotulo: "Só os meus" }],
      },
      nomeConta: (id: string) => contas.get(id) ?? "—",
      nomeCampanha: (id: string | null) => (id === null ? null : (campanhas.get(id) ?? null)),
      nomeEtapa: (id: string) => nomeEtapa.get(id) ?? null,
      nomeResponsavel,
      usuarios,
    };
  }, [rotulos, usuarios, eu.id]);
}
