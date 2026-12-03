/**
 * Fronteiras da Arquitetura Limpa modular. Valem para qualquer pasta src/modules/<nome>,
 * inclusive módulos criados no futuro (nenhuma regra cita um módulo pelo nome).
 * O prefixo (?:^|/) permite rodar tanto em src/ quanto nas fixtures do teste.
 */
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "dominio-isolado",
      comment:
        "O domínio de um módulo só enxerga o próprio domínio e o kernel. Nem adaptadores, nem outros módulos, nem pacotes de terceiros, nem built-ins do Node.",
      severity: "error",
      from: { path: "(?:^|/)modules/([^/]+)/dominio/" },
      to: {
        pathNot: [
          "(?:^|/)modules/$1/dominio/",
          "^@mosaico-crm/kernel(?:/|$)",
          // Caminhos já resolvidos do mesmo pacote (workspace pnpm), estritamente o kernel.
          "(?:^|/)packages/kernel/src/",
          "(?:^|/)node_modules/@mosaico-crm/kernel/",
        ],
      },
    },
    {
      name: "casos-de-uso-sem-adaptadores",
      comment: "Casos de uso dependem de portas (dominio), nunca de adaptadores concretos.",
      severity: "error",
      from: { path: "(?:^|/)modules/[^/]+/casos-de-uso/" },
      to: { path: "(?:^|/)modules/[^/]+/adaptadores/" },
    },
    {
      name: "modulo-so-pela-api-publica",
      comment:
        "Um módulo só acessa outro pelo index.ts dele (a API pública). Qualquer caminho interno do outro módulo é proibido.",
      severity: "error",
      from: { path: "(?:^|/)modules/([^/]+)/" },
      to: {
        path: "(?:^|/)modules/[^/]+/",
        pathNot: ["(?:^|/)modules/$1/", "(?:^|/)modules/[^/]+/index\\.ts$"],
      },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
  },
};
