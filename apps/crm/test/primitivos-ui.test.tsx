import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "@mosaico-crm/ui";

describe("primitivos do @mosaico-crm/ui no app", () => {
  it("button_do_pacote_monta_no_app", () => {
    render(<Button carregando>Salvar</Button>);
    expect(screen.getByRole("button", { name: "Salvar" })).toHaveAttribute("aria-busy", "true");
  });
});
