import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CampoTexto, nomeDoRotulo } from "../src/componentes/campos";

describe("atributos dos campos (Web Interface Guidelines)", () => {
  it("nome_vem_do_rotulo_sem_acento", () => {
    expect(nomeDoRotulo("Início do período")).toBe("inicio-do-periodo");
    expect(nomeDoRotulo("E-mail")).toBe("e-mail");
  });

  it("campo_comum_sem_autocomplete_e_e_mail_sem_corretor", () => {
    render(
      <>
        <CampoTexto rotulo="Nome" />
        <CampoTexto rotulo="E-mail" type="email" />
      </>,
    );
    const nome = screen.getByLabelText("Nome");
    expect(nome).toHaveAttribute("name", "nome");
    expect(nome).toHaveAttribute("autocomplete", "off");
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("spellcheck", "false");
  });
});
