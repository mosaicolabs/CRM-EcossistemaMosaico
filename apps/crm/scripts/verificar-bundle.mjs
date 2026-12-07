// Confere o resultado do build: bundle_sem_phosphor_e_sem_work_sans (plano 004, Tarefa A).
// Falha se algum arquivo de dist/ citar phosphor ou Work Sans/WorkSans, ou se não houver .woff2 da Geist.
// Uso: node scripts/verificar-bundle.mjs [pasta-do-dist]  (roda depois do build; ver tarefa `check:bundle`).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROTULO = "bundle_sem_phosphor_e_sem_work_sans";
const aqui = dirname(fileURLToPath(import.meta.url));
const dist = resolve(process.argv[2] ?? join(aqui, "../dist"));

function percorrer(pasta) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? percorrer(caminho) : [caminho];
  });
}

let arquivos;
try {
  arquivos = percorrer(dist);
} catch {
  console.error(`[${ROTULO}] FALHOU: ${dist} não existe. Rode o build antes.`);
  process.exit(1);
}

const problemas = [];
const proibidos = [/phosphor/i, /Work ?Sans/i]; // "WorkSans" (arquivo) e "Work Sans" (font-family)
for (const arquivo of arquivos) {
  const nome = arquivo.slice(dist.length + 1);
  for (const padrao of proibidos) {
    if (padrao.test(nome)) problemas.push(`nome de arquivo ${nome} casa ${padrao}`);
  }
  if (/\.(woff2?|ttf|otf|png|jpe?g|webp|ico)$/i.test(arquivo)) continue; // binários: só o nome conta
  const texto = readFileSync(arquivo, "utf8");
  for (const padrao of proibidos) {
    if (padrao.test(texto)) problemas.push(`${nome} contém ${padrao}`);
  }
}

// Padrão de nomes do @fontsource-variable: `geist-<subconjunto>-wght-normal-<hash>.woff2` e
// `geist-mono-<subconjunto>-...`. Se o pacote mudar o padrão, a falha aparece como "nenhum .woff2".
const geist = arquivos.filter((a) => /geist-.*\.woff2$/i.test(a) && !/mono/i.test(a));
if (geist.length === 0) problemas.push("nenhum .woff2 da Geist em dist/");
const geistMono = arquivos.filter((a) => /geist-mono-.*\.woff2$/i.test(a));
if (geistMono.length === 0) problemas.push("nenhum .woff2 da Geist Mono em dist/");

if (problemas.length > 0) {
  console.error(`[${ROTULO}] FALHOU:\n- ${problemas.join("\n- ")}`);
  process.exit(1);
}
console.log(`[${ROTULO}] OK: ${arquivos.length} arquivos, ${geist.length} .woff2 Geist e ${geistMono.length} Geist Mono, sem phosphor nem WorkSans.`);
