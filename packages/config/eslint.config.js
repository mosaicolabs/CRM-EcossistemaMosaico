import tseslint from "typescript-eslint";

const mensagemIcones = "Use lucide-react (DEFINIDO em 06/12/2026); @phosphor-icons saiu do CRM.";

/** Config base de lint do CRM. Segunda linha de defesa; a primeira é o teste de arquitetura. */
export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "**/coverage/**", "**/src/generated/**"] },
  ...tseslint.configs.recommended,
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "@phosphor-icons/react", message: mensagemIcones }],
          patterns: [{ group: ["@phosphor-icons/*"], message: mensagemIcones }],
        },
      ],
    },
  },
  {
    // Domínio não pode depender de adaptadores (Arquitetura Limpa).
    files: ["**/dominio/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "@phosphor-icons/react", message: mensagemIcones }],
          patterns: [
            { group: ["@phosphor-icons/*"], message: mensagemIcones },
            { group: ["**/adaptadores/**"], message: "O domínio não pode importar adaptadores." },
          ],
        },
      ],
    },
  },
);
