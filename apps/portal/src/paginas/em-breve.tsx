/** Marcador das telas do portal que chegam na Tarefa G (números, funil, leads, vendas, landings, avisos). */
export function EmBreve({ titulo }: { titulo: string }) {
  return (
    <section className="flex flex-col gap-2">
      <h1 className="text-2xl font-bold text-texto">{titulo}</h1>
      <p className="text-texto-suave">[PENDENTE: tela do portal (Tarefa G)]</p>
    </section>
  );
}
