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
      name: "testes-fora-da-producao",
      comment:
        "Dublês de teste (@mosaico-crm/kernel/testes) só entram em src/ pelas pastas modules/<x>/testes/, que a API pública de produção nunca exporta.",
      severity: "error",
      from: { path: "(?:^|/)src/", pathNot: "(?:^|/)modules/[^/]+/testes/" },
      to: {
        path: [
          "^@mosaico-crm/kernel/testes",
          "(?:^|/)packages/kernel/src/(?:testes|em-memoria)\\.ts$",
          "(?:^|/)node_modules/@mosaico-crm/kernel/src/(?:testes|em-memoria)\\.ts$",
        ],
      },
    },
    {
      name: "dubles-fora-da-producao",
      comment:
        "Nada de src/ (nem o index.ts do módulo, nem arquivos fora de modules/) importa as pastas modules/<x>/testes/: os dublês só existem para os testes.",
      severity: "error",
      from: { path: "(?:^|/)src/", pathNot: "(?:^|/)modules/[^/]+/testes/" },
      to: { path: "(?:^|/)modules/[^/]+/testes/" },
    },
    {
      name: "casos-de-uso-sem-adaptadores",
      comment: "Casos de uso dependem de portas (dominio), nunca de adaptadores concretos.",
      severity: "error",
      from: { path: "(?:^|/)modules/[^/]+/casos-de-uso/" },
      to: { path: "(?:^|/)modules/[^/]+/adaptadores/" },
    },
    {
      name: "casos-de-uso-so-dominio-e-kernel",
      comment:
        "Casos de uso só enxergam o próprio módulo (dominio e casos-de-uso), o kernel e os contratos. Nada de infra/, http/, Prisma (@mosaico-crm/database), express, @clerk/* nem outro pacote de terceiros ou built-in do Node: tudo isso entra por portas.",
      severity: "error",
      from: { path: "(?:^|/)modules/([^/]+)/casos-de-uso/" },
      to: {
        pathNot: [
          "(?:^|/)modules/$1/(?:dominio|casos-de-uso)/",
          // modules/<x>/adaptadores/ já é coberto (com mensagem própria) por "casos-de-uso-sem-adaptadores".
          "(?:^|/)modules/[^/]+/adaptadores/",
          "^@mosaico-crm/(?:kernel|contracts)(?:/|$)",
          // Caminhos já resolvidos dos pacotes do workspace, estritamente kernel e contracts.
          "(?:^|/)packages/(?:kernel|contracts)/src/",
          "(?:^|/)node_modules/@mosaico-crm/(?:kernel|contracts)/",
        ],
      },
    },
    {
      name: "fora-de-modulos-so-pela-api-publica",
      comment:
        "Código de src/ fora de modules/ (http, infra, composição, entradas) só acessa um módulo pelo index.ts dele. As rotas do módulo (modules/<x>/entrada/) já estão dentro dele.",
      severity: "error",
      from: { path: "(?:^|/)src/", pathNot: "(?:^|/)modules/" },
      to: {
        path: "(?:^|/)modules/[^/]+/",
        // modules/<x>/testes/ já é coberto (com mensagem própria) por "dubles-fora-da-producao".
        pathNot: ["(?:^|/)modules/[^/]+/index\\.ts$", "(?:^|/)modules/[^/]+/testes/"],
      },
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
    {
      name: "painel-nao-importa-casos-de-uso-de-outros-modulos",
      comment:
        "R6 (Fase 1, T1.9): o painel lê SÓ as visões SQL do schema `painel` pelas consultas dele. Não importa casos de uso, repositórios nem a API pública de outros módulos; a única exceção é o index do `acesso`, para o tipo do usuário da sessão.",
      severity: "error",
      from: { path: "(?:^|/)modules/painel/" },
      to: {
        path: "(?:^|/)modules/[^/]+/",
        pathNot: ["(?:^|/)modules/painel/", "(?:^|/)modules/acesso/index\\.ts$"],
      },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsPreCompilationDeps: true,
  },
};
