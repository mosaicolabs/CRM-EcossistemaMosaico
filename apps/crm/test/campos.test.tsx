import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CampoSelecao, CampoTexto } from "../src/componentes/campos";

describe("Campos de formulário", () => {
  it("campo_texto_tem_rotulo_e_anuncia_o_erro", () => {
    render(<CampoTexto rotulo="Nome" erro="Informe o nome." defaultValue="" />);
    const campo = screen.getByRole("textbox", { name: "Nome" });
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(campo).toHaveAccessibleDescription("Informe o nome.");
    expect(screen.getByText("Informe o nome.")).toHaveAttribute("role", "alert");
  });

  it("campo_selecao_lista_opcoes_e_ajuda", () => {
    render(
      <CampoSelecao
        rotulo="Jornada"
        ajuda="Define o funil."
        opcoes={[
          { valor: "AFILIADO", rotulo: "Afiliado" },
          { valor: "EMPRESA", rotulo: "Empresa" },
        ]}
        defaultValue="EMPRESA"
      />,
    );
    const campo = screen.getByRole("combobox", { name: "Jornada" });
    expect(campo).toHaveValue("EMPRESA");
    expect(campo).not.toHaveAttribute("aria-invalid");
    expect(campo).toHaveAccessibleDescription("Define o funil.");
  });
});
