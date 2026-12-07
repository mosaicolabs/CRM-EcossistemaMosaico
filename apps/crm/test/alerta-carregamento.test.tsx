import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ErroApi } from "../src/api/cliente";
import { AlertaCarregamento } from "../src/erros/alerta-carregamento";

describe("erros.alerta-carregamento", () => {
  it("mostra_texto_do_catalogo_e_tenta_de_novo", () => {
    const de = vi.fn();
    const e = new ErroApi({ status: 500, codigo: "INTERNO", mensagem: "SQL xyz", requestId: "req-9" });
    render(<AlertaCarregamento erro={e} aoTentarNovamente={de} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Tivemos um problema do nosso lado");
    expect(screen.queryByText(/SQL/)).toBeNull();
    expect(screen.getByRole("button", { name: "Copiar código para o suporte" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(de).toHaveBeenCalledTimes(1);
  });

  it("sem_erro_nao_renderiza_e_4xx_sem_codigo_de_suporte", () => {
    const { container, rerender } = render(<AlertaCarregamento erro={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<AlertaCarregamento erro={new ErroApi({ status: 404, codigo: "NAO_ENCONTRADO", mensagem: "x", requestId: "r" })} />);
    expect(screen.queryByRole("button", { name: /suporte/ })).toBeNull();
  });
});
