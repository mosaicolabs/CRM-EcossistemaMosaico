import { useCallback, useRef, useState } from "react";
import { avisar } from "@mosaico-crm/ui";
import type { ContextoErro } from "./mensagens";
import { avisarErro } from "./avisar-erro";

/** Lançar dentro da ação: a tela já tratou a falha (ex.: marcou o campo); sem toast nem alerta, e sem sucesso. */
export class ErroTratado extends Error {}

export interface OpcoesExecutar {
  /** Nome da ação, no infinitivo ("ativar a fila"); compõe o `id` estável do toast. Texto fixo, sem dado pessoal. */
  acao: string;
  /** `true`: o erro fica em `erro` (para o `AlertaFormulario` junto do campo). `false`: vira toast (D6). */
  inline?: boolean;
  contexto?: ContextoErro;
}

/**
 * Executa ações de uma tela com o tratamento da D6: sucesso por toast; erro por toast (ação de
 * linha) ou guardado em `erro` (formulário). Uma execução por vez: chamadas durante a requisição
 * são ignoradas (clique duplo) e há no máximo um toast por ação.
 */
export function useExecutar(opcoes: OpcoesExecutar): {
  executar: (fn: () => Promise<unknown>, sucesso?: string) => Promise<boolean>;
  erro: unknown;
  carregando: boolean;
  limpar: () => void;
} {
  const [erro, setErro] = useState<unknown>(null);
  const [carregando, setCarregando] = useState(false);
  const emCurso = useRef(false);
  const { acao, inline = false, contexto } = opcoes;
  const contextoRef = useRef(contexto);
  contextoRef.current = contexto;

  const executar = useCallback(
    async (fn: () => Promise<unknown>, sucesso?: string): Promise<boolean> => {
      if (emCurso.current) return false;
      emCurso.current = true;
      setCarregando(true);
      setErro(null);
      const id = `acao:${acao}`;
      try {
        await fn();
        if (sucesso) avisar.sucesso(sucesso, { id });
        return true;
      } catch (falha) {
        if (falha instanceof ErroTratado) return false;
        if (inline) setErro(falha);
        else avisarErro(falha, id, contextoRef.current);
        return false;
      } finally {
        emCurso.current = false;
        setCarregando(false);
      }
    },
    [acao, inline],
  );

  return { executar, erro, carregando, limpar: () => setErro(null) };
}
