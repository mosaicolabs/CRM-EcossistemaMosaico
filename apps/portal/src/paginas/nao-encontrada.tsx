import { Link } from "react-router";

export function NaoEncontrada() {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold text-texto">Página não encontrada</h1>
      <p>
        <Link to="/" className="font-medium text-texto underline underline-offset-4">
          Voltar ao início
        </Link>
      </p>
    </section>
  );
}
