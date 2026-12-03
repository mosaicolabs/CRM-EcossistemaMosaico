import { PlusIcon } from "@phosphor-icons/react";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Icone } from "../src/index";

describe("Icone", () => {
  it("icone_padrao_duotone", () => {
    const { container } = render(<Icone icone={PlusIcon} />);
    const duotone = container.querySelector("svg path[opacity='0.2']");
    expect(duotone, "peso duotone desenha uma camada com opacity 0.2").not.toBeNull();
  });

  it("peso_pode_ser_trocado_e_decorativo_fica_oculto_para_leitor_de_tela", () => {
    const { container } = render(<Icone icone={PlusIcon} weight="bold" />);
    expect(container.querySelector("svg path[opacity='0.2']")).toBeNull();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("com_rotulo_vira_imagem_acessivel", () => {
    const { getByRole } = render(<Icone icone={PlusIcon} aria-label="Adicionar" />);
    expect(getByRole("img", { name: "Adicionar" })).toBeInTheDocument();
  });
});
