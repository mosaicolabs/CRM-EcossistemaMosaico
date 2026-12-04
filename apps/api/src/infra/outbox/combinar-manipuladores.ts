import type { ManipuladorDeEvento } from "@mosaico-crm/kernel";

/**
 * Junta os manipuladores de vários módulos. O outbox tem um manipulador por tipo; quando mais de
 * um módulo consome o mesmo evento (ex.: `UsuarioDesativado` revoga as sessões no `acesso` e fecha
 * o tempo real no `notificacoes`), todos rodam, um depois do outro, mesmo que um deles falhe. Se
 * algum falhou, o primeiro erro é relançado e o outbox tenta o evento de novo: por isso cada
 * manipulador precisa ser idempotente (todos os atuais são).
 */
export function combinarManipuladores(
  ...mapas: ReadonlyArray<Record<string, ManipuladorDeEvento>>
): Record<string, ManipuladorDeEvento> {
  const porTipo = new Map<string, ManipuladorDeEvento[]>();
  for (const mapa of mapas) {
    for (const [tipo, m] of Object.entries(mapa)) porTipo.set(tipo, [...(porTipo.get(tipo) ?? []), m]);
  }
  const combinados: Record<string, ManipuladorDeEvento> = {};
  for (const [tipo, lista] of porTipo) {
    combinados[tipo] =
      lista.length === 1
        ? lista[0]!
        : async (evento) => {
            let primeiro: unknown = null;
            let falhou = false;
            for (const m of lista) {
              try {
                await m(evento);
              } catch (erro) {
                if (!falhou) primeiro = erro;
                falhou = true;
              }
            }
            if (falhou) throw primeiro;
          };
  }
  return combinados;
}
