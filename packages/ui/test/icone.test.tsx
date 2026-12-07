import { PlusIcon } from "lucide-react";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Icone } from "../src/index";

describe("Icone", () => {
  it("icone_lucide_desenha_um_svg_de_traco", () => {
    const { container } = render(<Icone icone={PlusIcon} />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("stroke", "currentColor");
    expect(svg).toHaveAttribute("fill", "none");
  });

  it("tamanho_e_traco_podem_ser_trocados_e_decorativo_fica_oculto_para_leitor_de_tela", () => {
    const { container } = render(<Icone icone={PlusIcon} size={16} strokeWidth={1.5} />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("width", "16");
    expect(svg).toHaveAttribute("stroke-width", "1.5");
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("com_rotulo_vira_imagem_acessivel", () => {
    const { getByRole } = render(<Icone icone={PlusIcon} aria-label="Adicionar" />);
    expect(getByRole("img", { name: "Adicionar" })).toBeInTheDocument();
  });
});
