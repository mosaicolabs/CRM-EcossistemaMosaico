// Confere o build do portal (plano 006, Tarefa F): sem Geist nem Phosphor, e com a Work Sans.
// Uso: node scripts/verificar-bundle.mjs [pasta-do-dist]  (roda depois do build; ver tarefa `check:bundle`).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROTULO = "bundle_portal_work_sans_sem_geist_nem_phosphor";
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
const proibidos = [/geist/i, /phosphor/i];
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

// A Work Sans precisa estar no build: o arquivo da fonte e a família citada no CSS.
const fonte = arquivos.filter((a) => /WorkSans.*\.(ttf|woff2?)$/i.test(a));
if (fonte.length === 0) problemas.push("nenhum arquivo da Work Sans em dist/");
const css = arquivos.filter((a) => a.endsWith(".css")).map((a) => readFileSync(a, "utf8"));
if (!css.some((texto) => /Work ?Sans/.test(texto))) problemas.push('a família "Work Sans" não aparece no CSS de dist/');

if (problemas.length > 0) {
  console.error(`[${ROTULO}] FALHOU:\n- ${problemas.join("\n- ")}`);
  process.exit(1);
}
console.log(`[${ROTULO}] OK: ${arquivos.length} arquivos, ${fonte.length} arquivo(s) da Work Sans, sem geist nem phosphor.`);
