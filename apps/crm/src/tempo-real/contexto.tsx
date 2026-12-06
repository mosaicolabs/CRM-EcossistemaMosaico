import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CHAVE_AVISOS, CHAVE_LEADS, CHAVE_TAREFAS } from "../api/trabalho";
import { CanalTempoReal, type SocketTempoReal } from "./canal";

/** Como abrir o canal. Fica no contexto para os testes trocarem o WebSocket por um simulado. */
export interface ConfigTempoReal {
  url: string;
  obterToken: (forcar: boolean) => Promise<string | null>;
  criarSocket: (url: string) => SocketTempoReal;
}

const Contexto = createContext<ConfigTempoReal | null>(null);

export function TempoRealProvider({ config, children }: { config: ConfigTempoReal; children: ReactNode }) {
  return <Contexto.Provider value={config}>{children}</Contexto.Provider>;
}

export type EstadoTempoReal = "conectando" | "conectado" | "reconectando" | "parado" | "desligado";

/**
 * Liga o canal enquanto a casca está montada. A cada sinal (aviso, ressincronizar ou conexão nova)
 * refaz as consultas pela API REST: o canal não traz dado nenhum, e o NOTIFY não é durável.
 */
export function useCanalTempoReal(): EstadoTempoReal {
  const config = useContext(Contexto);
  const queryClient = useQueryClient();
  const [estado, setEstado] = useState<EstadoTempoReal>(config ? "conectando" : "desligado");

  useEffect(() => {
    if (!config) return;
    const recarregar = (todas: boolean) => {
      void queryClient.invalidateQueries({ queryKey: CHAVE_AVISOS });
      // Só as listas: reler a ficha aberta a cada aviso gravaria uma leitura de dado pessoal na auditoria.
      void queryClient.invalidateQueries({ queryKey: [...CHAVE_LEADS, "lista"] });
      if (todas) void queryClient.invalidateQueries({ queryKey: CHAVE_TAREFAS });
    };
    const canal = new CanalTempoReal({
      ...config,
      aoEvento: (evento) => {
        if (evento === "conectado") {
          setEstado("conectado");
          recarregar(true);
        } else if (evento === "aviso") recarregar(false);
        else if (evento === "ressincronizar") recarregar(true);
        else if (evento === "desconectado") setEstado("reconectando");
        else setEstado("parado");
      },
    });
    canal.iniciar();
    return () => canal.parar();
  }, [config, queryClient]);

  return estado;
}
