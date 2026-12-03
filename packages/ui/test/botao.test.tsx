import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Botao } from "../src/index";

const VARIANTES = ["primario", "secundario", "ghost", "destrutivo"] as const;

describe("Botao", () => {
  it("foco_visivel_em_todos_os_botoes", () => {
    for (const variante of VARIANTES) {
      for (const tamanho of ["sm", "md"] as const) {
        const { unmount } = render(<Botao variante={variante} tamanho={tamanho}>Salvar</Botao>);
        const classes = screen.getByRole("button", { name: "Salvar" }).className;
        expect(classes, `${variante}/${tamanho}`).toContain("focus-visible:ring-2");
        expect(classes, `${variante}/${tamanho}`).toContain("focus-visible:ring-anel-foco");
        expect(classes, `${variante}/${tamanho}`).toContain("focus-visible:ring-offset-2");
        expect(classes, `${variante}/${tamanho}`).not.toMatch(/outline-none/);
        unmount();
      }
    }
  });

  it("primario_usa_texto_escuro_sobre_a_marca", () => {
    render(<Botao>Criar</Botao>);
    const classes = screen.getByRole("button", { name: "Criar" }).className;
    expect(classes).toContain("bg-marca");
    expect(classes).toContain("text-texto-sobre-marca");
    expect(classes).not.toContain("text-branco");
  });

  it("padrao_e_type_button_e_respeita_disabled", () => {
    render(<Botao disabled>Enviar</Botao>);
    const botao = screen.getByRole("button", { name: "Enviar" });
    expect(botao).toHaveAttribute("type", "button");
    expect(botao).toBeDisabled();
  });
});
