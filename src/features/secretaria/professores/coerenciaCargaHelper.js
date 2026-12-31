// src/features/secretaria/professores/coerenciaCargaHelper.js
// ============================================================================
// Governança de Coerência entre Carga Horária de Cadastro do Professor
// (`professores.aulas`) e Soma Consolidada dos Vínculos (`professor_vinculos`
// + `agrupamento_modulacao`) por Ano Letivo.
// Espelha 100% a matemática do backend (`routes/professores.js`).
// ============================================================================

export function calcularResumoCargaProfessorLocal(vinculos = [], agrupamentosVinculos = []) {
  const buckets = new Map();

  const getBucket = (turnoRaw, discIdRaw, discNomeRaw) => {
    const turnoKey = String(turnoRaw || "MATUTINO").trim().toUpperCase();
    const discIdNum = Number(discIdRaw) || 0;
    const discKey =
      discIdNum > 0
        ? `ID_${discIdNum}`
        : `NM_${String(discNomeRaw || "SEM_DISC").trim().toUpperCase()}`;
    const key = `${turnoKey}|${discKey}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        turno: turnoKey,
        disciplina_id: discIdNum || null,
        disciplina_nome: discNomeRaw || "—",
        vincAnual: 0,
        vincSem1: 0,
        vincSem2: 0,
        agrAnual: 0,
        agrSem1: 0,
        agrSem2: 0,
        agrupamentosItens: [],
      });
    }
    return buckets.get(key);
  };

  for (const v of Array.isArray(vinculos) ? vinculos : []) {
    if (!v || String(v.vinculo_status || "ativo").toLowerCase() === "inativo") continue;
    const aulas = Math.max(0, Number(v.aulas) || 0);
    const sem = Number(v.semestre) || 0;
    const b = getBucket(v.turno, v.disciplina_id, v.disciplina_nome);
    if (sem === 1) b.vincSem1 += aulas;
    else if (sem === 2) b.vincSem2 += aulas;
    else b.vincAnual += aulas;
  }

  for (const ag of Array.isArray(agrupamentosVinculos) ? agrupamentosVinculos : []) {
    if (!ag) continue;
    const aulas = Math.max(0, Number(ag.aulas) || 0);
    if (aulas <= 0) continue;
    const sem = Number(ag.semestre) || 0;
    const b = getBucket(ag.turno, ag.disciplina_id, ag.disciplina_nome);
    if (sem === 1) b.agrSem1 += aulas;
    else if (sem === 2) b.agrSem2 += aulas;
    else b.agrAnual += aulas;
    b.agrupamentosItens.push(ag);
  }

  let totalSem1 = 0;
  let totalSem2 = 0;
  let vinculosSem1 = 0;
  let vinculosSem2 = 0;
  let agrExtrasSem1 = 0;
  let agrExtrasSem2 = 0;
  let agrBrutoSem1 = 0;
  let agrBrutoSem2 = 0;
  const agrupamentosExtrasVisuais = [];

  for (const b of buckets.values()) {
    const v1 = b.vincAnual + b.vincSem1;
    const v2 = b.vincAnual + b.vincSem2;
    const a1 = b.agrAnual + b.agrSem1;
    const a2 = b.agrAnual + b.agrSem2;

    totalSem1 += Math.max(v1, a1);
    totalSem2 += Math.max(v2, a2);
    vinculosSem1 += v1;
    vinculosSem2 += v2;
    agrExtrasSem1 += Math.max(0, a1 - v1);
    agrExtrasSem2 += Math.max(0, a2 - v2);
    agrBrutoSem1 += a1;
    agrBrutoSem2 += a2;

    const temVinculoRegular = b.vincAnual + b.vincSem1 + b.vincSem2 > 0;
    if (!temVinculoRegular && b.agrupamentosItens.length > 0) {
      for (const item of b.agrupamentosItens) {
        agrupamentosExtrasVisuais.push({
          ...item,
          aulas_exibicao: Number(item.aulas) || 0,
          is_excedente_parcial: false,
        });
      }
    } else if (temVinculoRegular && Math.max(a1 - v1, a2 - v2) > 0) {
      const excedente = Math.max(a1 - v1, a2 - v2);
      const ref = b.agrupamentosItens[0] || {};
      agrupamentosExtrasVisuais.push({
        turno: b.turno,
        semestre: ref.semestre ?? 0,
        disciplina_id: b.disciplina_id,
        disciplina_nome: b.disciplina_nome,
        aulas: excedente,
        aulas_exibicao: excedente,
        agrupamentos_nomes: b.agrupamentosItens
          .map((x) => x.agrupamentos_nomes)
          .filter(Boolean)
          .join(", "),
        is_excedente_parcial: true,
      });
    }
  }

  return {
    carga_total: Math.max(totalSem1, totalSem2),
    carga_sem1: totalSem1,
    carga_sem2: totalSem2,
    carga_vinculos: Math.max(vinculosSem1, vinculosSem2),
    carga_agrupamentos_extras: Math.max(agrExtrasSem1, agrExtrasSem2),
    carga_agrupamentos_bruta: Math.max(agrBrutoSem1, agrBrutoSem2),
    semestres_distintos: totalSem1 !== totalSem2 && totalSem1 > 0 && totalSem2 > 0,
    agrupamentos_extras_visuais: agrupamentosExtrasVisuais,
  };
}

export function obterCargaCadastroProfessor(professor, resumoOpcional = null) {
  const resumo =
    resumoOpcional ||
    (professor?.resumo_carga && typeof professor.resumo_carga.carga_total === "number"
      ? professor.resumo_carga
      : calcularResumoCargaProfessorLocal(professor?.vinculos, professor?.agrupamentos_vinculos));

  const brutaRaw =
    professor?.carga_cadastro_bruta !== undefined && professor?.carga_cadastro_bruta !== null
      ? Number(professor.carga_cadastro_bruta)
      : Number(professor?.carga_cadastro ?? professor?.aulas);
  const bruta = Math.max(0, Number.isFinite(brutaRaw) ? brutaRaw : 0);
  const efetiva = bruta > 0 ? bruta : resumo.carga_total;
  const inconsistente = bruta > 0 && resumo.carga_total > bruta;

  return {
    bruta,
    efetiva,
    inconsistente,
    carga_total: resumo.carga_total,
    resumo,
  };
}

export function avaliarCoerenciaVinculoLocal({
  professor,
  modo = "criar",
  vinculoId = null,
  novoVinculo = {},
} = {}) {
  const vinculosBase = (Array.isArray(professor?.vinculos) ? professor.vinculos : []).filter(
    (v) => v && String(v.vinculo_status || "ativo").toLowerCase() !== "inativo"
  );
  const agrBase = Array.isArray(professor?.agrupamentos_vinculos)
    ? professor.agrupamentos_vinculos
    : [];

  const alvo = {
    id: vinculoId ?? "__novo__",
    turno: String(novoVinculo?.turno || "").trim().toUpperCase(),
    disciplina_id: Number(novoVinculo?.disciplina_id) || 0,
    disciplina_nome: novoVinculo?.disciplina_nome || "—",
    etapa_id:
      novoVinculo?.etapa_id !== undefined && novoVinculo?.etapa_id !== null
        ? Number(novoVinculo.etapa_id) || null
        : null,
    semestre: Number(novoVinculo?.semestre) || 0,
    aulas: Math.max(0, Number(novoVinculo?.aulas) || 0),
    vinculo_status: "ativo",
  };

  const montarListaComAulas = (aulasTeste) => {
    const valAulas = Math.max(0, Number(aulasTeste) || 0);
    const numId = Number(vinculoId);
    if (modo === "editar" && Number.isFinite(numId) && numId > 0) {
      let encontrou = false;
      const lista = vinculosBase.map((v) => {
        if (Number(v.id) === numId) {
          encontrou = true;
          return {
            ...v,
            turno: alvo.turno,
            disciplina_id: alvo.disciplina_id,
            etapa_id: alvo.etapa_id ?? v.etapa_id ?? null,
            semestre: alvo.semestre,
            aulas: valAulas,
            vinculo_status: "ativo",
          };
        }
        return v;
      });
      if (encontrou) return lista;
    }

    const turnoLow = alvo.turno.toLowerCase();
    const filtrados = vinculosBase.filter((v) => {
      const mesmoDisc = Number(v.disciplina_id) === alvo.disciplina_id;
      const mesmoTurno = String(v.turno || "").trim().toLowerCase() === turnoLow;
      const mesmoSem = (Number(v.semestre) || 0) === alvo.semestre;
      const vEtapa = v.etapa_id ? Number(v.etapa_id) : null;
      const mesmaEtapa = vEtapa === alvo.etapa_id;
      return !(mesmoDisc && mesmoTurno && mesmoSem && mesmaEtapa);
    });
    filtrados.push({ ...alvo, aulas: valAulas });
    return filtrados;
  };

  const resumoAntes = calcularResumoCargaProfessorLocal(vinculosBase, agrBase);
  const resumoDepois = calcularResumoCargaProfessorLocal(montarListaComAulas(alvo.aulas), agrBase);

  const infoCad = obterCargaCadastroProfessor(professor, resumoAntes);
  const isBootstrapZero = infoCad.bruta === 0 && resumoAntes.carga_total === 0;
  const cargaCadastroEfetiva = infoCad.efetiva;

  const excede =
    !isBootstrapZero &&
    cargaCadastroEfetiva > 0 &&
    resumoDepois.carga_total > cargaCadastroEfetiva;
  const excedente = excede ? resumoDepois.carga_total - cargaCadastroEfetiva : 0;

  let maxAulasEsteVinculo = 0;
  let outrosVinculosJaExcedem = false;
  if (cargaCadastroEfetiva > 0) {
    let achouValido = false;
    const tetoBusca = Math.min(60, cargaCadastroEfetiva);
    for (let cand = tetoBusca; cand >= 0; cand--) {
      const resCand = calcularResumoCargaProfessorLocal(montarListaComAulas(cand), agrBase);
      if (resCand.carga_total <= cargaCadastroEfetiva) {
        maxAulasEsteVinculo = cand;
        achouValido = true;
        break;
      }
    }
    if (!achouValido) {
      maxAulasEsteVinculo = 0;
      outrosVinculosJaExcedem = true;
    }
  }

  return {
    ok: !excede,
    is_bootstrap_zero: isBootstrapZero,
    carga_cadastro_bruta: infoCad.bruta,
    carga_cadastro: cargaCadastroEfetiva,
    carga_antes: resumoAntes.carga_total,
    nova_carga_vinculos: resumoDepois.carga_total,
    excedente,
    max_aulas_este_vinculo: maxAulasEsteVinculo,
    outros_vinculos_ja_excedem: outrosVinculosJaExcedem,
    resumo_antes: resumoAntes,
    resumo_depois: resumoDepois,
  };
}

export function avaliarCoerenciaCadastroLocal({ novaCargaCadastro = 0, professor } = {}) {
  const novaCarga = Math.max(0, Number(novaCargaCadastro) || 0);
  const vinculosAtivos = (Array.isArray(professor?.vinculos) ? professor.vinculos : []).filter(
    (v) => v && String(v.vinculo_status || "ativo").toLowerCase() !== "inativo"
  );
  const agrBase = Array.isArray(professor?.agrupamentos_vinculos)
    ? professor.agrupamentos_vinculos
    : [];
  const resumoAtual = calcularResumoCargaProfessorLocal(vinculosAtivos, agrBase);
  const cargaVinculosAtual = resumoAtual.carga_total;

  if (cargaVinculosAtual > 0 && novaCarga < cargaVinculosAtual) {
    const podeAjustarVinculoUnico =
      vinculosAtivos.length === 1 &&
      (resumoAtual.carga_agrupamentos_bruta || 0) <= novaCarga &&
      novaCarga > 0;
    return {
      ok: false,
      carga_cadastro_proposta: novaCarga,
      carga_vinculos_atual: cargaVinculosAtual,
      diferenca: cargaVinculosAtual - novaCarga,
      qtd_vinculos: vinculosAtivos.length,
      pode_ajustar_vinculo_unico: podeAjustarVinculoUnico,
      vinculo_unico: vinculosAtivos.length === 1 ? vinculosAtivos[0] : null,
      resumo_atual: resumoAtual,
    };
  }

  return {
    ok: true,
    carga_cadastro_proposta: novaCarga,
    carga_vinculos_atual: cargaVinculosAtual,
    diferenca: 0,
    qtd_vinculos: vinculosAtivos.length,
    pode_ajustar_vinculo_unico: false,
    vinculo_unico: vinculosAtivos.length === 1 ? vinculosAtivos[0] : null,
    resumo_atual: resumoAtual,
  };
}

/**
 * Avalia em conjunto (simultaneamente) múltiplas edições pendentes na aba Editar
 * + um eventual novo vínculo preenchido na aba Criar, retornando:
 * - excesso sobre o cadastro (`excede` / `excedente`),
 * - saldo livre após edições (`livre_apos_edicoes`),
 * - aulas ausentes de vínculo (`aulas_ausentes` quando soma < cadastro),
 * - teto máximo de aulas (`max_aulas_este_vinculo`) para o vínculo em foco.
 */
export function avaliarCoerenciaConjuntaVinculosLocal({
  professor,
  edicoesPorKey = {},
  novoVinculo = null,
  focoKey = "__novo__",
} = {}) {
  const vinculosBase = (Array.isArray(professor?.vinculos) ? professor.vinculos : [])
    .filter((v) => v && String(v.vinculo_status || "ativo").toLowerCase() !== "inativo")
    .map((v, idx) => ({
      ...v,
      _uiKey:
        v._uiKey ||
        (v.id != null
          ? String(v.id)
          : `legado_${idx}_${String(v.turno || "").trim().toUpperCase()}_${v.disciplina_id ?? 0}`),
    }));

  const agrBase = Array.isArray(professor?.agrupamentos_vinculos)
    ? professor.agrupamentos_vinculos
    : [];

  const aplicarEstado = ({ overrideFocoAulas = null, incluirNovo = true } = {}) => {
    const lista = vinculosBase.map((v) => {
      const ed = edicoesPorKey?.[v._uiKey];
      if (!ed) return { ...v };
      const aulasVal =
        overrideFocoAulas !== null && focoKey === v._uiKey
          ? Math.max(0, Number(overrideFocoAulas) || 0)
          : Math.max(0, Number(ed.aulas) || 0);
      return {
        ...v,
        turno: String(ed.turno || v.turno || "").trim().toUpperCase(),
        disciplina_id: Number(ed.disciplina_id) || Number(v.disciplina_id) || 0,
        semestre: Number(ed.semestre) || 0,
        aulas: aulasVal,
        vinculo_status: "ativo",
      };
    });

    if (
      incluirNovo &&
      novoVinculo &&
      String(novoVinculo.turno || "").trim() !== "" &&
      Number(novoVinculo.disciplina_id) > 0
    ) {
      const turnoNovo = String(novoVinculo.turno).trim().toUpperCase();
      const discNovo = Number(novoVinculo.disciplina_id);
      const semNovo = Number(novoVinculo.semestre) || 0;
      const etapaNovo =
        novoVinculo.etapa_id !== undefined && novoVinculo.etapa_id !== null
          ? Number(novoVinculo.etapa_id) || null
          : null;
      const aulasNovo =
        overrideFocoAulas !== null && focoKey === "__novo__"
          ? Math.max(0, Number(overrideFocoAulas) || 0)
          : Math.max(0, Number(novoVinculo.aulas) || 0);

      const filtrados = lista.filter((v) => {
        const mesmoDisc = Number(v.disciplina_id) === discNovo;
        const mesmoTurno = String(v.turno || "").trim().toUpperCase() === turnoNovo;
        const mesmoSem = (Number(v.semestre) || 0) === semNovo;
        const vEtapa = v.etapa_id ? Number(v.etapa_id) : null;
        return !(mesmoDisc && mesmoTurno && mesmoSem && vEtapa === etapaNovo);
      });

      filtrados.push({
        id: "__novo__",
        _uiKey: "__novo__",
        turno: turnoNovo,
        disciplina_id: discNovo,
        disciplina_nome: novoVinculo.disciplina_nome || "—",
        etapa_id: etapaNovo,
        semestre: semNovo,
        aulas: aulasNovo,
        vinculo_status: "ativo",
      });
      return filtrados;
    }

    return lista;
  };

  const resumoAntes = calcularResumoCargaProfessorLocal(vinculosBase, agrBase);
  const resumoAposEdicoes = calcularResumoCargaProfessorLocal(
    aplicarEstado({ incluirNovo: false }),
    agrBase
  );
  const resumoDepois = calcularResumoCargaProfessorLocal(
    aplicarEstado({ incluirNovo: true }),
    agrBase
  );

  const infoCad = obterCargaCadastroProfessor(professor, resumoAntes);
  const isBootstrapZero = infoCad.bruta === 0 && resumoAntes.carga_total === 0;
  const cargaCadastroEfetiva = infoCad.efetiva;

  const excede =
    !isBootstrapZero &&
    cargaCadastroEfetiva > 0 &&
    resumoDepois.carga_total > cargaCadastroEfetiva;
  const excedente = excede ? resumoDepois.carga_total - cargaCadastroEfetiva : 0;
  const aulasAusentes =
    cargaCadastroEfetiva > 0 && resumoDepois.carga_total < cargaCadastroEfetiva
      ? cargaCadastroEfetiva - resumoDepois.carga_total
      : 0;
  const livreAposEdicoes =
    cargaCadastroEfetiva > 0
      ? Math.max(0, cargaCadastroEfetiva - resumoAposEdicoes.carga_total)
      : 0;

  let maxAulasEsteVinculo = 0;
  let outrosVinculosJaExcedem = false;
  if (cargaCadastroEfetiva > 0 && focoKey) {
    let achouValido = false;
    const tetoBusca = Math.min(60, cargaCadastroEfetiva);
    for (let cand = tetoBusca; cand >= 0; cand--) {
      const resCand = calcularResumoCargaProfessorLocal(
        aplicarEstado({ overrideFocoAulas: cand, incluirNovo: true }),
        agrBase
      );
      if (resCand.carga_total <= cargaCadastroEfetiva) {
        maxAulasEsteVinculo = cand;
        achouValido = true;
        break;
      }
    }
    if (!achouValido) {
      maxAulasEsteVinculo = 0;
      outrosVinculosJaExcedem = true;
    }
  }

  return {
    ok: !excede,
    is_bootstrap_zero: isBootstrapZero,
    carga_cadastro_bruta: infoCad.bruta,
    carga_cadastro: cargaCadastroEfetiva,
    carga_antes: resumoAntes.carga_total,
    carga_apos_edicoes: resumoAposEdicoes.carga_total,
    nova_carga_vinculos: resumoDepois.carga_total,
    livre_apos_edicoes: livreAposEdicoes,
    aulas_ausentes: aulasAusentes,
    excedente,
    max_aulas_este_vinculo: maxAulasEsteVinculo,
    outros_vinculos_ja_excedem: outrosVinculosJaExcedem,
    resumo_antes: resumoAntes,
    resumo_depois: resumoDepois,
  };
}
