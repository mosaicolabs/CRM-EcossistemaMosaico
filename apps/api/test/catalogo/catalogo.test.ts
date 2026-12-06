import { novoId, type Id } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import type { Perfil } from "../../src/modules/acesso/index.js";
import { CATALOGO_INICIAL, FORMATO_VALOR_CHAVE, contaTemPortal } from "../../src/modules/catalogo/index.js";
import { criarMundoCatalogo, REQUEST_ID, usuario } from "./mundo.js";

describe("catalogo.aceitacao (T1.1)", () => {
  it("ativar_chave_sem_responsavel_ativo_falha", async () => {
    const m = criarMundoCatalogo();
    const { chave } = await m.prepararChave();

    // Sem fila definida.
    const semFila = await m.ativarChave.executar(m.ceo, { chaveId: chave.id, requestId: REQUEST_ID });
    expect(semFila.ok).toBe(false);
    if (!semFila.ok) expect(semFila.erro.codigo).toBe("FILA_SEM_RESPONSAVEL");

    // Com fila, mas sem responsável ativo nela.
    const filaVazia = novoId();
    const definida = await m.chaves.alterar(m.ceo, { id: chave.id, filaId: filaVazia, requestId: REQUEST_ID });
    expect(definida.ok).toBe(true);
    const r = await m.ativarChave.executar(m.ceo, { chaveId: chave.id, requestId: REQUEST_ID });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("FILA_SEM_RESPONSAVEL");
    expect(m.verificadorDeFila.consultas).toContain(filaVazia);

    const salva = await m.repo.buscarChave(chave.id);
    expect(salva?.estado).toBe("INATIVA");
  });

  it("ativar_chave_com_fila_ok", async () => {
    const m = criarMundoCatalogo();
    const { chave, conta, oferta } = await m.prepararChave("AFILIADO");
    const fila = novoId();
    m.verificadorDeFila.definirResponsavelAtivo(fila, true);
    await m.chaves.alterar(m.ceo, { id: chave.id, filaId: fila, requestId: REQUEST_ID });

    const r = await m.ativarChave.executar(m.ceo, { chaveId: chave.id, requestId: REQUEST_ID });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.valor.estado).toBe("ATIVA");
      expect(r.valor.ativadaEm).toEqual(m.relogio.agora());
    }
    // O catálogo informa a jornada e a conta da chave: a fila precisa atender as duas (Tarefa C).
    expect(m.verificadorDeFila.destinos.at(-1)).toEqual({ jornada: "AFILIADO", contaId: conta.id });

    const resolvida = await m.resolverChave.executar(chave.valor);
    expect(resolvida).toEqual({
      ok: true,
      valor: {
        chaveId: chave.id,
        jornada: "AFILIADO",
        contaId: conta.id,
        ofertaId: oferta.id,
        campanhaId: null,
        nichoId: null,
        filaId: fila,
      },
    });
    expect(m.auditoria.registros.map((a) => a.acao)).toContain("catalogo.chave_ativada");
  });

  it("chave_inativa_nao_resolve", async () => {
    const m = criarMundoCatalogo();
    const { chave } = await m.prepararChave();
    const r = await m.resolverChave.executar(chave.valor);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("CHAVE_INATIVA");

    // Chave desativada depois de ativa também não resolve.
    const fila = novoId();
    m.verificadorDeFila.definirResponsavelAtivo(fila, true);
    await m.chaves.alterar(m.ceo, { id: chave.id, filaId: fila, requestId: REQUEST_ID });
    expect((await m.ativarChave.executar(m.ceo, { chaveId: chave.id, requestId: REQUEST_ID })).ok).toBe(true);
    expect((await m.chaves.desativar(m.ceo, { id: chave.id, requestId: REQUEST_ID })).ok).toBe(true);
    const depois = await m.resolverChave.executar(chave.valor);
    expect(depois.ok).toBe(false);
    if (!depois.ok) expect(depois.erro.codigo).toBe("CHAVE_INATIVA");
  });

  it("chave_inexistente_ou_malformada_e_invalida", async () => {
    const m = criarMundoCatalogo();
    for (const valor of ["", "x", "cf_naoexiste_000000000000000000000", "'; DROP TABLE x;--", "a".repeat(500)]) {
      const r = await m.resolverChave.executar(valor);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.erro.codigo).toBe("CHAVE_INVALIDA");
    }
  });

  it("conta_interna_nao_tem_portal", async () => {
    const m = criarMundoCatalogo();
    const comPortal = await m.contas.criar(m.ceo, {
      tipo: "INTERNA",
      nome: "Interna com portal",
      nivelPortal: "2_LISTA",
      requestId: REQUEST_ID,
    });
    expect(comPortal.ok).toBe(false);
    if (!comPortal.ok) {
      expect(comPortal.erro.codigo).toBe("VALIDACAO");
      expect(comPortal.erro.detalhes).toEqual({ campo: "nivelPortal" });
    }

    const interna = await m.contas.criar(m.ceo, { tipo: "INTERNA", nome: "Mosaico teste", requestId: REQUEST_ID });
    expect(interna.ok).toBe(true);
    if (!interna.ok) return;
    expect(interna.valor.nivelPortal).toBeNull();
    expect(contaTemPortal(interna.valor)).toBe(false);
    const alterada = await m.contas.alterar(m.ceo, {
      id: interna.valor.id,
      nivelPortal: "1_AGREGADO",
      requestId: REQUEST_ID,
    });
    expect(alterada.ok).toBe(false);

    const parceiro = await m.contas.criar(m.ceo, {
      tipo: "PARCEIRO",
      nome: "Parceiro de teste",
      nivelPortal: "1_AGREGADO",
      requestId: REQUEST_ID,
    });
    expect(parceiro.ok && parceiro.valor.nivelPortal).toBe("1_AGREGADO");
    expect(parceiro.ok && contaTemPortal(parceiro.valor)).toBe(true);
  });

  it("jornada_da_oferta_define_jornada_da_chave", async () => {
    const m = criarMundoCatalogo();
    for (const jornada of ["AFILIADO", "EMPRESA"] as const) {
      const { chave, oferta, conta } = await m.prepararChave(jornada);
      expect(chave.jornada).toBe(jornada);
      expect(chave.jornada).toBe(oferta.jornada);
      expect(chave.contaId).toBe(conta.id);
    }
    // Parceiro: a oferta é COMPRADOR_PARCEIRO, e a chave herda.
    const parceiro = await m.contas.criar(m.ceo, { tipo: "PARCEIRO", nome: "Parceiro J", requestId: REQUEST_ID });
    if (!parceiro.ok) throw new Error("parceiro");
    const oferta = await m.ofertas.criar(m.ceo, {
      contaId: parceiro.valor.id,
      nome: "Contabilidade",
      jornada: "COMPRADOR_PARCEIRO",
      requestId: REQUEST_ID,
    });
    if (!oferta.ok) throw new Error("oferta");
    const chave = await m.chaves.criar(m.ceo, { ofertaId: oferta.valor.id, rotulo: "Landing", requestId: REQUEST_ID });
    expect(chave.ok && chave.valor.jornada).toBe("COMPRADOR_PARCEIRO");
  });

  it("seed_e_idempotente", async () => {
    const m = criarMundoCatalogo();
    const primeira = await m.semear.executar({ requestId: REQUEST_ID });
    expect(primeira.ok).toBe(true);
    const contagem = async () => ({
      contas: (await m.repo.listarContas({ limite: 100, deslocamento: 0 })).total,
      ofertas: (await m.repo.listarOfertas({ limite: 100, deslocamento: 0 })).total,
      chaves: (await m.repo.listarChaves({ limite: 100, deslocamento: 0 })).total,
    });
    const antes = await contagem();
    expect(antes).toEqual({ contas: 6, ofertas: 7, chaves: 7 });
    const valoresAntes = (await m.repo.listarChaves({ limite: 100, deslocamento: 0 })).itens.map((c) => c.valor).sort();

    const segunda = await m.semear.executar({ requestId: REQUEST_ID });
    expect(segunda.ok).toBe(true);
    if (segunda.ok) expect(segunda.valor.criados).toBe(0);
    expect(await contagem()).toEqual(antes);
    const valoresDepois = (await m.repo.listarChaves({ limite: 100, deslocamento: 0 })).itens.map((c) => c.valor).sort();
    expect(valoresDepois).toEqual(valoresAntes);
  });

  it("seed_usa_ids_fixos", async () => {
    const m = criarMundoCatalogo();
    await m.semear.executar({ requestId: REQUEST_ID });
    const inicial = CATALOGO_INICIAL.contaInterna;
    expect((await m.repo.buscarConta(inicial.id))?.nome).toBe("Mosaico");
    for (const o of inicial.ofertas) {
      expect((await m.repo.buscarOferta(o.id))?.nome).toBe(o.nome);
      expect((await m.repo.buscarChave(o.chaveId))?.ofertaId).toBe(o.id);
    }
    for (const p of CATALOGO_INICIAL.parceiros) expect((await m.repo.buscarConta(p.id))?.nome).toBe(p.nome);
  });

  it("seed_nao_recria_item_renomeado", async () => {
    const m = criarMundoCatalogo();
    await m.semear.executar({ requestId: REQUEST_ID });
    const inicial = CATALOGO_INICIAL.contaInterna;
    const r1 = await m.contas.alterar(m.ceo, { id: inicial.id, nome: "Mosaico & Co.", requestId: REQUEST_ID });
    const oferta = inicial.ofertas[0]!;
    const r2 = await m.ofertas.alterar(m.ceo, { id: oferta.id, nome: "Renomeada pelo CEO", requestId: REQUEST_ID });
    expect(r1.ok && r2.ok).toBe(true);

    const deNovo = await m.semear.executar({ requestId: REQUEST_ID });
    expect(deNovo.ok && deNovo.valor).toMatchObject({ jaAplicado: true, criados: 0 });
    const contas = (await m.repo.listarContas({ limite: 100, deslocamento: 0 })).itens;
    expect(contas.filter((c) => c.tipo === "INTERNA").map((c) => c.nome)).toEqual(["Mosaico & Co."]);
    expect(contas).toHaveLength(6);
    const ofertas = (await m.repo.listarOfertas({ limite: 100, deslocamento: 0 })).itens;
    expect(ofertas).toHaveLength(7);
    expect(ofertas.some((o) => o.nome === oferta.nome)).toBe(false);
  });

  it("seed_nao_recria_item_removido", async () => {
    const m = criarMundoCatalogo();
    await m.semear.executar({ requestId: REQUEST_ID });
    const chaveId = CATALOGO_INICIAL.contaInterna.ofertas[6]!.chaveId;
    const removida = await m.chaves.remover(m.ceo, { id: chaveId, requestId: REQUEST_ID });
    expect(removida.ok).toBe(true);

    const deNovo = await m.semear.executar({ requestId: REQUEST_ID });
    expect(deNovo.ok && deNovo.valor.criados).toBe(0);
    expect(await m.repo.buscarChave(chaveId)).toBeNull();
    expect((await m.repo.listarChaves({ limite: 100, deslocamento: 0 })).total).toBe(6);
  });

  it("seed_conflito_de_nome_nao_derruba_subida", async () => {
    const m = criarMundoCatalogo();
    // O CEO criou a própria conta interna "Mosaico" e o parceiro "AVENOS" antes do primeiro seed.
    const mosaico = await m.contas.criar(m.ceo, { tipo: "INTERNA", nome: "Mosaico", requestId: REQUEST_ID });
    const avenos = await m.contas.criar(m.ceo, { tipo: "PARCEIRO", nome: "AVENOS", requestId: REQUEST_ID });
    expect(mosaico.ok && avenos.ok).toBe(true);

    const r = await m.semear.executar({ requestId: REQUEST_ID });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.criados).toBe(4); // só os outros quatro parceiros
    expect(r.valor.ignorados).toEqual([
      'conta "Mosaico"',
      ...CATALOGO_INICIAL.contaInterna.ofertas.map((o) => `oferta "${o.nome}"`),
      'conta "AVENOS"',
    ]);
    const contas = (await m.repo.listarContas({ limite: 100, deslocamento: 0 })).itens;
    expect(contas.filter((c) => c.tipo === "INTERNA")).toHaveLength(1);
    expect(contas).toHaveLength(6);
    // A marca foi gravada: a próxima subida não tenta de novo.
    const deNovo = await m.semear.executar({ requestId: REQUEST_ID });
    expect(deNovo.ok && deNovo.valor.jaAplicado).toBe(true);
  });

  it("seed_tem_conteudo_definido_e_chaves_inativas_sem_fila", async () => {
    const m = criarMundoCatalogo();
    await m.semear.executar({ requestId: REQUEST_ID });
    const contas = (await m.repo.listarContas({ limite: 100, deslocamento: 0 })).itens;
    expect(contas.filter((c) => c.tipo === "INTERNA").map((c) => c.nome)).toEqual(["Mosaico"]);
    expect(contas.filter((c) => c.tipo === "PARCEIRO").map((c) => c.nome).sort()).toEqual(
      ["AVENOS", "Bravite Tech", "Canella & Santos", "Free Automóveis", "Rádio 88 FM"].sort(),
    );
    // Nada inventado nos parceiros: sem portal definido.
    for (const c of contas) expect(c.nivelPortal).toBeNull();

    const ofertas = (await m.repo.listarOfertas({ limite: 100, deslocamento: 0 })).itens;
    const porNome = new Map(ofertas.map((o) => [o.nome, o]));
    expect(porNome.get("Renda Mosaico")).toMatchObject({ jornada: "AFILIADO", aquisicao: null });
    expect(porNome.get("Diagnóstico de vendas")).toMatchObject({ jornada: "EMPRESA", aquisicao: "ATIVA" });
    expect(porNome.get("Geração de leads")).toMatchObject({ jornada: "EMPRESA", aquisicao: "ATIVA" });
    expect(porNome.get("Consultoria comercial")).toMatchObject({ jornada: "EMPRESA", aquisicao: "PASSIVA" });
    expect(porNome.get("Operação de vendas")).toMatchObject({ jornada: "EMPRESA", aquisicao: "PASSIVA" });
    expect(porNome.get("Palestras comerciais")).toMatchObject({ jornada: "EMPRESA", aquisicao: "PASSIVA" });
    expect(porNome.get("Ainda não sei")).toMatchObject({ jornada: "EMPRESA", aquisicao: null });
    expect(ofertas).toHaveLength(CATALOGO_INICIAL.contaInterna.ofertas.length);

    const chaves = (await m.repo.listarChaves({ limite: 100, deslocamento: 0 })).itens;
    expect(chaves.filter((c) => c.jornada === "EMPRESA")).toHaveLength(6);
    expect(chaves.filter((c) => c.jornada === "AFILIADO")).toHaveLength(1);
    for (const c of chaves) {
      expect(c.estado).toBe("INATIVA");
      expect(c.filaId).toBeNull();
    }
    // Uma chave por oferta.
    expect(new Set(chaves.map((c) => c.ofertaId)).size).toBe(7);
  });

  it("valor_da_chave_e_aleatorio_e_opaco", async () => {
    const m = criarMundoCatalogo();
    await m.semear.executar({ requestId: REQUEST_ID });
    const valores = (await m.repo.listarChaves({ limite: 100, deslocamento: 0 })).itens.map((c) => c.valor);
    expect(new Set(valores).size).toBe(valores.length);
    for (const v of valores) {
      expect(v).toMatch(FORMATO_VALOR_CHAVE);
      // Não deriva do id nem é sequencial.
      expect(v).not.toMatch(/^cf_0+\d+$/);
    }
    // A auditoria nunca guarda o valor da chave.
    expect(JSON.stringify(m.auditoria.registros)).not.toMatch(/cf_[A-Za-z0-9_-]{32}/);
  });

  it("so_ceo_altera_catalogo", async () => {
    const m = criarMundoCatalogo();
    const { conta, oferta, chave } = await m.prepararChave();
    const outros: Perfil[] = ["GESTOR_PARCEIRO", "GESTOR_AFILIADOS", "ATENDENTE"];
    const atores = [
      ...outros.map((p) => usuario(p, "ATIVO", p === "GESTOR_PARCEIRO" ? [conta.id] : [])),
      usuario("CEO", "INATIVO"),
      usuario("CEO", "CONVIDADO"),
    ];
    const r = REQUEST_ID;
    for (const ator of atores) {
      const tentativas = [
        await m.contas.criar(ator, { tipo: "PARCEIRO", nome: "Nova", requestId: r }),
        await m.contas.alterar(ator, { id: conta.id, nome: "Outro nome", requestId: r }),
        await m.contas.remover(ator, { id: conta.id, requestId: r }),
        await m.contas.listar(ator, { limite: 10, deslocamento: 0 }),
        await m.ofertas.criar(ator, { contaId: conta.id, nome: "X", jornada: "EMPRESA", requestId: r }),
        await m.ofertas.alterar(ator, { id: oferta.id, nome: "Y", requestId: r }),
        await m.campanhas.criar(ator, { ofertaId: oferta.id, nome: "C", requestId: r }),
        await m.landings.criar(ator, { contaId: conta.id, nome: "L", requestId: r }),
        await m.chaves.criar(ator, { ofertaId: oferta.id, rotulo: "Outra", requestId: r }),
        await m.chaves.alterar(ator, { id: chave.id, filaId: novoId() as Id, requestId: r }),
        await m.ativarChave.executar(ator, { chaveId: chave.id, requestId: r }),
        await m.chaves.desativar(ator, { id: chave.id, requestId: r }),
        await m.semear.executar({ requestId: r, ator }),
      ];
      for (const t of tentativas) {
        expect(t.ok).toBe(false);
        if (!t.ok) expect(t.erro.codigo).toBe("SEM_PERMISSAO");
      }
    }
    // Nada mudou.
    expect((await m.repo.listarContas({ limite: 100, deslocamento: 0 })).total).toBe(1);
    expect((await m.repo.buscarChave(chave.id))?.filaId).toBeNull();
  });
});

describe("catalogo.regras", () => {
  it("oferta_respeita_tipo_da_conta", async () => {
    const m = criarMundoCatalogo();
    const interna = await m.contas.criar(m.ceo, { tipo: "INTERNA", nome: "I", requestId: REQUEST_ID });
    const parceiro = await m.contas.criar(m.ceo, { tipo: "PARCEIRO", nome: "P", requestId: REQUEST_ID });
    if (!interna.ok || !parceiro.ok) throw new Error("contas");
    const errada1 = await m.ofertas.criar(m.ceo, {
      contaId: interna.valor.id,
      nome: "X",
      jornada: "COMPRADOR_PARCEIRO",
      requestId: REQUEST_ID,
    });
    const errada2 = await m.ofertas.criar(m.ceo, {
      contaId: parceiro.valor.id,
      nome: "X",
      jornada: "EMPRESA",
      requestId: REQUEST_ID,
    });
    expect(errada1.ok || errada2.ok).toBe(false);
    if (!errada1.ok) expect(errada1.erro.detalhes).toEqual({ campo: "jornada" });
  });

  it("aquisicao_so_em_oferta_empresa", async () => {
    const m = criarMundoCatalogo();
    const interna = await m.contas.criar(m.ceo, { tipo: "INTERNA", nome: "I", requestId: REQUEST_ID });
    if (!interna.ok) throw new Error("conta");
    const afiliado = await m.ofertas.criar(m.ceo, {
      contaId: interna.valor.id,
      nome: "A",
      jornada: "AFILIADO",
      aquisicao: "ATIVA",
      requestId: REQUEST_ID,
    });
    expect(afiliado.ok).toBe(false);
    const empresa = await m.ofertas.criar(m.ceo, {
      contaId: interna.valor.id,
      nome: "E",
      jornada: "EMPRESA",
      aquisicao: "PASSIVA",
      requestId: REQUEST_ID,
    });
    expect(empresa.ok && empresa.valor.aquisicao).toBe("PASSIVA");
  });

  it("chave_com_campanha_e_nicho_coerentes", async () => {
    const m = criarMundoCatalogo();
    const { oferta } = await m.prepararChave();
    const camp = await m.campanhas.criar(m.ceo, { ofertaId: oferta.id, nome: "Campanha 1", requestId: REQUEST_ID });
    if (!camp.ok) throw new Error("campanha");
    const nicho = await m.nichos.criar(m.ceo, { campanhaId: camp.valor.id, nome: "Nicho 1", requestId: REQUEST_ID });
    if (!nicho.ok) throw new Error("nicho");

    const semCampanha = await m.chaves.criar(m.ceo, {
      ofertaId: oferta.id,
      nichoId: nicho.valor.id,
      rotulo: "Só nicho",
      requestId: REQUEST_ID,
    });
    expect(semCampanha.ok).toBe(false);

    const outra = await m.prepararChave();
    const campanhaDeOutraOferta = await m.chaves.criar(m.ceo, {
      ofertaId: outra.oferta.id,
      campanhaId: camp.valor.id,
      rotulo: "Cruzada",
      requestId: REQUEST_ID,
    });
    expect(campanhaDeOutraOferta.ok).toBe(false);

    const certa = await m.chaves.criar(m.ceo, {
      ofertaId: oferta.id,
      campanhaId: camp.valor.id,
      nichoId: nicho.valor.id,
      rotulo: "Com nicho",
      requestId: REQUEST_ID,
    });
    expect(certa.ok).toBe(true);
    if (certa.ok) {
      expect(certa.valor.campanhaId).toBe(camp.valor.id);
      expect(certa.valor.nichoId).toBe(nicho.valor.id);
    }
  });

  it("trocar_fila_de_chave_ativa_e_conflito", async () => {
    const m = criarMundoCatalogo();
    const { chave } = await m.prepararChave();
    const fila = novoId();
    m.verificadorDeFila.definirResponsavelAtivo(fila, true);
    await m.chaves.alterar(m.ceo, { id: chave.id, filaId: fila, requestId: REQUEST_ID });
    await m.ativarChave.executar(m.ceo, { chaveId: chave.id, requestId: REQUEST_ID });
    const r = await m.chaves.alterar(m.ceo, { id: chave.id, filaId: novoId(), requestId: REQUEST_ID });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.codigo).toBe("CONFLITO");
    // Ativar de novo também é conflito.
    const denovo = await m.ativarChave.executar(m.ceo, { chaveId: chave.id, requestId: REQUEST_ID });
    expect(!denovo.ok && denovo.erro.codigo).toBe("CONFLITO");
  });

  it("remover_com_dependentes_e_conflito_e_chave_ja_ativada_nao_sai", async () => {
    const m = criarMundoCatalogo();
    const { conta, oferta, chave } = await m.prepararChave();
    const contaR = await m.contas.remover(m.ceo, { id: conta.id, requestId: REQUEST_ID });
    expect(!contaR.ok && contaR.erro.codigo).toBe("CONFLITO");
    const ofertaR = await m.ofertas.remover(m.ceo, { id: oferta.id, requestId: REQUEST_ID });
    expect(!ofertaR.ok && ofertaR.erro.codigo).toBe("CONFLITO");

    const fila = novoId();
    m.verificadorDeFila.definirResponsavelAtivo(fila, true);
    await m.chaves.alterar(m.ceo, { id: chave.id, filaId: fila, requestId: REQUEST_ID });
    await m.ativarChave.executar(m.ceo, { chaveId: chave.id, requestId: REQUEST_ID });
    await m.chaves.desativar(m.ceo, { id: chave.id, requestId: REQUEST_ID });
    // Já recebeu leads (foi ativada): fica como histórico, não é removida.
    const chaveR = await m.chaves.remover(m.ceo, { id: chave.id, requestId: REQUEST_ID });
    expect(!chaveR.ok && chaveR.erro.codigo).toBe("CONFLITO");

    // Chave nunca ativada sai; depois a oferta e a conta também.
    const nova = await m.chaves.criar(m.ceo, { ofertaId: oferta.id, rotulo: "Descartável", requestId: REQUEST_ID });
    if (!nova.ok) throw new Error("chave");
    expect((await m.chaves.remover(m.ceo, { id: nova.valor.id, requestId: REQUEST_ID })).ok).toBe(true);
    expect(await m.repo.buscarChave(nova.valor.id)).toBeNull();
  });

  it("nomes_repetidos_sao_conflito", async () => {
    const m = criarMundoCatalogo();
    expect((await m.contas.criar(m.ceo, { tipo: "PARCEIRO", nome: "Repetida", requestId: REQUEST_ID })).ok).toBe(true);
    const r = await m.contas.criar(m.ceo, { tipo: "PARCEIRO", nome: "Repetida", requestId: REQUEST_ID });
    expect(!r.ok && r.erro.codigo).toBe("CONFLITO");
  });

  it("escritas_sao_auditadas_sem_valor_da_chave", async () => {
    const m = criarMundoCatalogo();
    const { chave } = await m.prepararChave();
    const acoes = m.auditoria.registros.map((a) => a.acao);
    expect(acoes).toEqual(["catalogo.conta_criada", "catalogo.oferta_criada", "catalogo.chave_criada"]);
    for (const a of m.auditoria.registros) {
      expect(a.atorId).toBe(m.ceo.id);
      expect(a.requestId).toBe(REQUEST_ID);
    }
    expect(JSON.stringify(m.auditoria.registros)).not.toContain(chave.valor);
  });

  it("landing_valida_subdominio_e_vinculos", async () => {
    const m = criarMundoCatalogo();
    const { conta, chave } = await m.prepararChave();
    const invalido = await m.landings.criar(m.ceo, {
      contaId: conta.id,
      nome: "L1",
      subdominio: "Não Vale!",
      requestId: REQUEST_ID,
    });
    expect(!invalido.ok && invalido.erro.detalhes).toEqual({ campo: "subdominio" });

    const outra = await m.prepararChave();
    const chaveDeOutraConta = await m.landings.criar(m.ceo, {
      contaId: conta.id,
      nome: "L2",
      chaveId: outra.chave.id,
      requestId: REQUEST_ID,
    });
    expect(chaveDeOutraConta.ok).toBe(false);

    const certa = await m.landings.criar(m.ceo, {
      contaId: conta.id,
      nome: "L3",
      subdominio: "canella-dentistas",
      chaveId: chave.id,
      requestId: REQUEST_ID,
    });
    expect(certa.ok).toBe(true);
  });
});
