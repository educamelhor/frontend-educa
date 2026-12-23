// src/features/secretaria/horarios/GerarHorarioPage.jsx
// ============================================================================
// Tela de Geração e Edição Interativa de Horários — aba ⚡ Gerar Horário
// Entregas 1 & 2 (Padrão Urânia):
//   1) Carrega automaticamente a grade salva (Rascunho ou Publicada) ao abrir
//   2) Executa Motor Solver 2.0 em Web Worker (Kempe Chains + Tabu Search)
//   3) Edição Interativa Click-to-Swap / Move / Lock direto na grade (Turma e Professor)
//      com validação instantânea de choques de professor e indisponibilidades
//   4) Alocação assistida de aulas pendentes (1 clique para encaixar na grade)
//   5) Salva rascunho e publica garantindo sincronia total do que está em tela
// ============================================================================
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../../services/api";
import GradeTurma from "./GradeTurma.jsx";
import GradeProfessor from "./GradeProfessor.jsx";
import { runSolverInWebWorker, otimizarQualidadeDocentePos100Local } from "./solverEngine.js";
import ExportarHorarioModal, {
  imprimirHorarioTurmaUnica,
  imprimirHorarioProfessorUnico,
} from "./ExportarHorarioModal.jsx";
import BadgeVigenciaHorario, { resolverVigenciaFrontend } from "./BadgeVigenciaHorario.jsx";
import { montarMapasDisciplinas } from "./disciplinaSiglaHelper.js";
import {
  isTrialStandaloneRestrito,
  deveMascararSlotDegustacao,
} from "../../horarios-saas/horariosAntiAbuseGuard.js";

const DIAS_LABEL = { 1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado" };
const DIAS_CURTO = { 1: "Seg", 2: "Ter", 3: "Qua", 4: "Qui", 5: "Sex", 6: "Sáb" };

const ESTRATEGIA_LABELS = {
  dsatur_slack: "DSATUR (Folga Mínima)",
  group_turma: "Agrupamento Germinado",
  scarce_first: "Professores Críticos",
  weight_desc: "Maior Carga Semanal",
  reverse_weight: "Inversão de Blocos",
  random: "Perturbação Monte Carlo",
  diagnostico_certeiro: "Diagnóstico Inteligente Educa",
  degrau1_intervalo_cirurgico: "Diagnóstico 100% (Micro-Intervalo)",
  degrau2_dupla_individual: "Diagnóstico 100% (Dupla Cirúrgica)",
  degrau3_micro_combinado: "Diagnóstico 100% (Combinação Interna)",
  degrau4_excluir_puro: "Diagnóstico 100% (Disponibilidade)",
  degrau4_receita_combinada: "Diagnóstico 100% (Receita Combinada)",
  degrau4_receita_ampla: "Diagnóstico 100% (Receita Completa)",
  default: "Heurística Padrão",
};

// ── Normaliza resultado do solver (aceita vários formatos) ────
function normalizeResultado(raw) {
  if (!raw || typeof raw !== "object") return {};
  const src = raw.data || raw.resultado || raw.result || raw;
  return {
    grade_por_turma:      src.grade_por_turma      || src.gradePorTurma      || {},
    grade_por_professor:  src.grade_por_professor  || src.gradePorProfessor  || {},
    metrics:              src.metrics              || src.metricas           || {},
    diagnostico:          src.diagnostico          || {},
    diagnostico_certeiro: src.diagnostico_certeiro || null,
    otimizacao_docente_pos100: src.otimizacao_docente_pos100 || null,
    nao_alocadas:         src.nao_alocadas         || [],
    payload_summary:      src.payload_summary      || {},
    warnings_payload:     src.warnings_payload     || [],
    solver_telemetry:     src.solver_telemetry     || null,
    origem_carregamento:  src.origem_carregamento  || null, // 'rascunho' | 'publicado' | 'solver'
    meta_persistencia:    src.meta_persistencia    || null,
    traceId:              src.traceId              || raw.traceId            || null,
  };
}

// ── Recalcula métricas e aulas não alocadas com base na grade atual e no payload ──
function recalcularMetricasEDiagnostico(gradePorTurma, solverPayload, metricsAtuais = {}) {
  const contagensAlocadas = new Map();
  const contagensFixasPorChave = new Map();
  let totalAlocadas = 0;
  let totalFixas = 0;

  for (const [tIdStr, diasObj] of Object.entries(gradePorTurma || {})) {
    const tId = Number(tIdStr);
    for (const perObj of Object.values(diasObj || {})) {
      for (const cell of Object.values(perObj || {})) {
        if (cell && cell.professor_id && cell.disciplina_id) {
          totalAlocadas++;
          const dId = Number(cell.disciplina_id);
          const pId = Number(cell.professor_id);
          if (cell.locked) {
            totalFixas++;
            const kf = `${tId}|${dId}|${pId}`;
            contagensFixasPorChave.set(kf, (contagensFixasPorChave.get(kf) || 0) + 1);
          }
          const k = `${tId}|${dId}`;
          contagensAlocadas.set(k, (contagensAlocadas.get(k) || 0) + 1);
        }
      }
    }
  }

  // Calcula violações pedagógicas (respeitando a Hierarquia Soberana das fixações manuais 📌)
  const rg = solverPayload?.config_pedagogica?.regras_gerais || {};
  const periodosPorDia = Number(solverPayload?.periodos_por_dia) || 6;
  const maxDiaPadrao =
    Number(rg.max_aulas_mesmo_dia) ||
    Number(solverPayload?.config_pedagogica?.regras?.rc02_max_por_dia_disciplina?.max_por_dia_padrao) ||
    2;
  const turnoKey = String(solverPayload?.turno || "matutino").toLowerCase();
  const isNoturno = turnoKey.includes("noturno");
  const govApos = Number(
    solverPayload?.intervalos_por_turno?.[turnoKey]?.apos_periodo ??
      rg?._intervalos_governanca?.[turnoKey]?.apos_periodo ??
      0
  );
  const cfgAposRaw = rg?.recreio_apos_periodo?.[turnoKey];
  const cfgApos = cfgAposRaw !== undefined ? Number(cfgAposRaw) : null;

  let recreioApos = 3;
  if (govApos > 0 && govApos < periodosPorDia) {
    recreioApos = govApos;
  } else if (cfgApos !== null && Number.isFinite(cfgApos) && cfgApos >= 0 && cfgApos < periodosPorDia) {
    recreioApos = isNoturno && cfgApos === 2 && periodosPorDia >= 5 ? 3 : cfgApos;
  } else {
    recreioApos = isNoturno ? (periodosPorDia >= 5 ? 3 : 2) : 3;
  }

  const otherShiftRecesses = new Set();
  if (rg?.recreio_apos_periodo && typeof rg.recreio_apos_periodo === "object") {
    for (const [tk, val] of Object.entries(rg.recreio_apos_periodo)) {
      if (String(tk).toLowerCase() !== turnoKey) {
        const rv = Number(val) || 0;
        if (rv > 0 && rv !== recreioApos) otherShiftRecesses.add(rv);
      }
    }
  }

  const bloquearRecreio =
    rg?.bloquear_duplas_no_recreio !== undefined
      ? Boolean(rg.bloquear_duplas_no_recreio)
      : rg?.aulas_duplas_separar_recreio !== undefined
      ? !rg.aulas_duplas_separar_recreio
      : true;
  const prefsPorProf = solverPayload?.preferencias || {};
  const getModoProfRecalc = (pId) => {
    const pref = prefsPorProf?.[pId] || prefsPorProf?.[String(pId)] || null;
    const m = String(pref?.modo_aulas_duplas || pref?.regras_json?.modo_aulas_duplas || "").toLowerCase();
    if (m === "obrigatorio" || pref?.obrigatorio_aula_dupla) return "obrigatorio";
    if (m === "simples" || pref?.prefere_aula_unica) return "simples";
    if (m === "prioritario" || pref?.prefere_aula_dupla) return "prioritario";
    return rg?.preferencia_aulas_duplas === false ? "simples" : "prioritario";
  };
  const profAutorizaRecreioRecalc = (pId) => {
    if (getModoProfRecalc(pId) !== "obrigatorio") return false;
    const pref = prefsPorProf?.[pId] || prefsPorProf?.[String(pId)] || null;
    return Boolean(pref?.autorizar_dupla_recreio ?? pref?.regras_json?.autorizar_dupla_recreio);
  };
  const getMaxDuplasRecreioRecalc = (pId) => {
    const pref = prefsPorProf?.[pId] || prefsPorProf?.[String(pId)] || null;
    return Math.max(0, Number(pref?.max_duplas_recreio ?? pref?.regras_json?.max_duplas_recreio ?? 0) || 0);
  };
  const usoRecreioPorProfRecalc = new Map();
  const paresBloqueadosSet = new Set();
  const paresObrigatoriosSet = new Set();
  if (bloquearRecreio && recreioApos > 0 && recreioApos < periodosPorDia) {
    paresBloqueadosSet.add(recreioApos);
  }
  for (const item of Array.isArray(rg?.pares_duplas_governanca) ? rg.pares_duplas_governanca : []) {
    let modo = String(item?.modo || "").toLowerCase();
    const ini = Number(item?.inicio);
    if (ini > 0 && ini < periodosPorDia) {
      if (
        modo === "bloqueado" &&
        ini !== recreioApos &&
        (item?.bloqueado_por_recreio || otherShiftRecesses.has(ini))
      ) {
        modo = ini === recreioApos + 1 ? "prioritario" : "permitido";
      }
      if (modo === "bloqueado") paresBloqueadosSet.add(ini);
      if (modo === "obrigatorio" && !paresBloqueadosSet.has(ini)) paresObrigatoriosSet.add(ini);
    }
  }

  // Mapa de disciplinas excludentes no mesmo dia
  const excludentesPairs = [];
  for (const pair of Array.isArray(rg?.disciplinas_excludentes) ? rg.disciplinas_excludentes : []) {
    if (Array.isArray(pair) && pair.length >= 2) {
      const d1 = Number(pair[0]);
      const d2 = Number(pair[1]);
      if (d1 && d2 && d1 !== d2) excludentesPairs.push([d1, d2]);
    }
  }

  const diasSemana =
    Array.isArray(solverPayload?.dias_semana) && solverPayload.dias_semana.length > 0
      ? solverPayload.dias_semana.map(Number)
      : [1, 2, 3, 4, 5];

  let violacoesSeparadasMesmoDia = 0;
  let aulasSeparadasMesmoDiaFisicas = 0;
  let violacoesMaxDia = 0;
  let violacoesParesBloqueados = 0;
  let duplasRecreioAutorizadas = 0;
  let duplasFisicasNoRecreio = 0;
  let violacoesIndisponibilidade = 0;
  let violacoesDisciplinasExcludentes = 0;
  let paresGeminados = 0;
  let paresObrigatoriosMeta = 0;
  let paresObrigatoriosAtendidos = 0;
  let paresObrigatoriosIsentosManual = 0;
  const prioDiscSetRecalc = new Set(
    (Array.isArray(rg?.prioridade_geminacao_disciplinas) ? rg.prioridade_geminacao_disciplinas : [])
      .map(Number)
      .filter((n) => n > 0)
  );
  let duplasPrioridadeDiscAtendidas = 0;
  const divergenciasParesObrigatorios = [];

  const dispoBloqueadaSet = new Set();
  for (const disp of Array.isArray(solverPayload?.disponibilidades) ? solverPayload.disponibilidades : []) {
    const st = String(disp?.status || "indisponivel").toLowerCase();
    if (st === "indisponivel" || st === "bloqueado" || st === "excluir") {
      const pId = Number(disp.professor_id);
      const dia = Number(disp.dia ?? disp.dia_semana);
      const ord = Number(disp.ordem ?? disp.periodo ?? disp.periodo_ordem);
      if (pId && dia && ord) dispoBloqueadaSet.add(`${pId}|${dia}|${ord}`);
    }
  }

  const turmaEntries = Object.entries(gradePorTurma || {}).filter(([, g]) => Boolean(g));

  for (const [tIdStr, diasObj] of turmaEntries) {
    const tId = Number(tIdStr);
    for (const dNum of diasSemana) {
      const perObj = diasObj?.[dNum] || {};
      for (const pOb of paresObrigatoriosSet) {
        const c1 = perObj?.[pOb];
        const c2 = perObj?.[pOb + 1];
        const isGeminatedOb =
          c1 && c2 && c1.disciplina_id && Number(c1.disciplina_id) === Number(c2.disciplina_id);
        if (isGeminatedOb) {
          paresObrigatoriosMeta++;
          paresObrigatoriosAtendidos++;
        } else if (c1?.locked || c2?.locked) {
          // HIERARQUIA SOBERANA: janelas travadas manualmente ficam isentas de pendência de par obrigatório
          paresObrigatoriosIsentosManual++;
        } else {
          paresObrigatoriosMeta++;
          divergenciasParesObrigatorios.push({
            turma_id: tId,
            dia: Number(dNum),
            inicio: pOb,
            fim: pOb + 1,
            disc_inicio: c1?.disciplina_id ? Number(c1.disciplina_id) : null,
            prof_inicio: c1?.professor_id ? Number(c1.professor_id) : null,
            disc_fim: c2?.disciplina_id ? Number(c2.disciplina_id) : null,
            prof_fim: c2?.professor_id ? Number(c2.professor_id) : null,
          });
        }
      }
    }

    for (const [dKey, perObj] of Object.entries(diasObj || {})) {
      const dNum = Number(dKey);
      const byDisc = new Map();
      for (const [pStr, cell] of Object.entries(perObj || {})) {
        if (!cell || !cell.disciplina_id) continue;
        const p = Number(pStr);
        const dId = Number(cell.disciplina_id);
        // HIERARQUIA SOBERANA: aula fixada manualmente prevalece sobre disponibilidade
        if (
          !cell.locked &&
          cell.professor_id &&
          dispoBloqueadaSet.has(`${Number(cell.professor_id)}|${dNum}|${p}`)
        ) {
          violacoesIndisponibilidade++;
        }
        const nextCell = perObj?.[p + 1];
        if (nextCell && Number(nextCell.disciplina_id) === dId) {
          paresGeminados++;
          if (prioDiscSetRecalc.has(dId)) {
            const prevCell = p > 1 ? perObj?.[p - 1] : null;
            if (!prevCell || Number(prevCell.disciplina_id) !== dId) {
              duplasPrioridadeDiscAtendidas++;
            }
          }
          if (recreioApos > 0 && p === recreioApos) {
            duplasFisicasNoRecreio++;
          }
          if (paresBloqueadosSet.has(p) && (!cell.locked || !nextCell.locked)) {
            const pIdNum = Number(cell.professor_id || 0);
            if (p === recreioApos && pIdNum && profAutorizaRecreioRecalc(pIdNum)) {
              const maxRec = getMaxDuplasRecreioRecalc(pIdNum);
              const jaUsado = usoRecreioPorProfRecalc.get(pIdNum) || 0;
              if (maxRec === 0 || jaUsado < maxRec) {
                usoRecreioPorProfRecalc.set(pIdNum, jaUsado + 1);
                duplasRecreioAutorizadas++;
              } else {
                violacoesParesBloqueados++;
              }
            } else {
              violacoesParesBloqueados++;
            }
          }
        }
        if (!byDisc.has(dId)) byDisc.set(dId, []);
        byDisc.get(dId).push({ p, locked: Boolean(cell.locked) });
      }
      const proibirSeparadasRecalc = rg?.proibir_aulas_separadas_mesmo_dia !== false;
      const excSeparadasSet = new Set(
        Array.isArray(rg?.excecoes_separadas_mesmo_dia) ? rg.excecoes_separadas_mesmo_dia.map(String) : []
      );
      for (const [dId, arr] of byDisc.entries()) {
        if (arr.length <= 1 || arr.every((x) => x.locked)) continue;
        arr.sort((a, b) => a.p - b.p);
        const minP = arr[0].p;
        const maxP = arr[arr.length - 1].p;
        const isSepFisica = maxP - minP + 1 !== arr.length;
        if (isSepFisica) aulasSeparadasMesmoDiaFisicas++;
        const proibirDiscEfetivo = proibirSeparadasRecalc && !excSeparadasSet.has(`${tId}|${dId}`);
        if (proibirDiscEfetivo && isSepFisica) violacoesSeparadasMesmoDia++;
        if (arr.length > maxDiaPadrao) violacoesMaxDia++;
      }
      for (const [dA, dB] of excludentesPairs) {
        const arrA = byDisc.get(dA);
        const arrB = byDisc.get(dB);
        if (arrA && arrB) {
          const bothLocked = arrA.every((x) => x.locked) && arrB.every((x) => x.locked);
          if (!bothLocked) violacoesDisciplinasExcludentes++;
        }
      }
    }
  }

  const paresObrigatoriosFaltantes = Math.max(0, paresObrigatoriosMeta - paresObrigatoriosAtendidos);

  const demandas = Array.isArray(solverPayload?.demanda) ? solverPayload.demanda : [];
  const modulacao = Array.isArray(solverPayload?.modulacao) ? solverPayload.modulacao : [];

  if (demandas.length === 0) {
    const demFallback = Math.max(Number(metricsAtuais.aulas_demanda) || 0, totalAlocadas);
    const naoAlocFallback = Math.max(0, demFallback - totalAlocadas);
    const cobFallback = demFallback > 0 ? Math.round((totalAlocadas / demFallback) * 10000) / 100 : 100;
    return {
      metrics: {
        ...metricsAtuais,
        aulas_demanda: demFallback,
        aulas_alocadas: totalAlocadas,
        aulas_fixas_manuais: totalFixas,
        aulas_nao_alocadas: naoAlocFallback,
        cobertura_percentual: cobFallback,
        violacoes_indisponibilidade: violacoesIndisponibilidade,
        violacoes_separadas_mesmo_dia: violacoesSeparadasMesmoDia,
        aulas_separadas_mesmo_dia_fisicas: aulasSeparadasMesmoDiaFisicas,
        violacoes_max_dia: violacoesMaxDia,
        violacoes_pares_bloqueados: violacoesParesBloqueados,
        duplas_recreio_autorizadas: duplasRecreioAutorizadas,
        duplas_fisicas_no_recreio: duplasFisicasNoRecreio,
        violacoes_disciplinas_excludentes: violacoesDisciplinasExcludentes,
        pares_geminados: paresGeminados,
        pares_obrigatorios_meta: paresObrigatoriosMeta,
        pares_obrigatorios_atendidos: paresObrigatoriosAtendidos,
        pares_obrigatorios_isentos_manual: paresObrigatoriosIsentosManual,
        pares_obrigatorios_faltantes: paresObrigatoriosFaltantes,
      },
      nao_alocadas: [],
      divergencias_pares_obrigatorios: divergenciasParesObrigatorios,
      excessos_fixados: [],
      turmas_acima_capacidade: [],
    };
  }

  const modIdx = new Map();
  for (const m of modulacao) {
    const k = `${Number(m.turma_id)}|${Number(m.disciplina_id)}`;
    if (!modIdx.has(k)) modIdx.set(k, Number(m.professor_id));
  }

  let demandaTotal = 0;
  const naoAlocadasList = [];
  const cargaPorTurmaMap = new Map();
  const matchedFixoKeys = new Set();
  const excessosFixados = [];

  for (const d of demandas) {
    const tId = Number(d.turma_id);
    const dId = Number(d.disciplina_id);
    const carga = Number(d.carga || d.aulas_semanais || 0);
    const pId = Number(d.professor_id || modIdx.get(`${tId}|${dId}`) || 0);
    if (!tId || !dId || !pId || carga <= 0) continue;

    demandaTotal += carga;
    cargaPorTurmaMap.set(tId, (cargaPorTurmaMap.get(tId) || 0) + carga);

    const kf = `${tId}|${dId}|${pId}`;
    matchedFixoKeys.add(kf);
    const qtdFixa = contagensFixasPorChave.get(kf) || 0;
    if (qtdFixa > carga) {
      excessosFixados.push({
        turma_id: tId,
        disciplina_id: dId,
        professor_id: pId,
        fixadas: qtdFixa,
        previstas: carga,
        excedente: qtdFixa - carga,
      });
    }

    const aloc = contagensAlocadas.get(`${tId}|${dId}`) || 0;
    const faltam = Math.max(0, carga - aloc);
    for (let i = 0; i < faltam; i++) {
      naoAlocadasList.push({
        turma_id: tId,
        disciplina_id: dId,
        professor_id: pId,
        motivo: "PENDENTE_ALOCACAO",
      });
    }
  }

  for (const [kf, qtdFixa] of contagensFixasPorChave.entries()) {
    if (matchedFixoKeys.has(kf) || qtdFixa <= 0) continue;
    const [tIdStr, dIdStr, pIdStr] = kf.split("|");
    excessosFixados.push({
      turma_id: Number(tIdStr),
      disciplina_id: Number(dIdStr),
      professor_id: Number(pIdStr),
      fixadas: qtdFixa,
      previstas: 0,
      excedente: qtdFixa,
    });
  }

  const capacidadeFisicaTurma = diasSemana.length * periodosPorDia;
  const turmasAcimaCapacidade = [];
  for (const [tId, cargaTot] of cargaPorTurmaMap.entries()) {
    if (cargaTot > capacidadeFisicaTurma) {
      turmasAcimaCapacidade.push({
        turma_id: Number(tId),
        carga_total: cargaTot,
        capacidade_turno: capacidadeFisicaTurma,
        excedente: cargaTot - capacidadeFisicaTurma,
      });
    }
  }

  let duplasPrioridadeDiscMeta = 0;
  if (prioDiscSetRecalc.size > 0) {
    for (const d of demandas) {
      const tId = Number(d.turma_id);
      const dId = Number(d.disciplina_id);
      const carga = Number(d.carga || d.aulas_semanais || 0);
      const pId = Number(d.professor_id || modIdx.get(`${tId}|${dId}`) || 0);
      if (!tId || !dId || !pId || carga < 2) continue;
      if (!prioDiscSetRecalc.has(dId)) continue;
      if (getModoProfRecalc(pId) === "simples") continue;
      duplasPrioridadeDiscMeta += Math.floor(carga / 2);
    }
  }

  demandaTotal = Math.max(demandaTotal, totalAlocadas + naoAlocadasList.length);
  const cobertura = demandaTotal > 0 ? Math.round((totalAlocadas / demandaTotal) * 10000) / 100 : 100;

  return {
    metrics: {
      ...metricsAtuais,
      aulas_demanda: demandaTotal,
      aulas_alocadas: totalAlocadas,
      aulas_fixas_manuais: totalFixas,
      aulas_nao_alocadas: naoAlocadasList.length,
      cobertura_percentual: cobertura,
      violacoes_indisponibilidade: violacoesIndisponibilidade,
      violacoes_separadas_mesmo_dia: violacoesSeparadasMesmoDia,
      aulas_separadas_mesmo_dia_fisicas: aulasSeparadasMesmoDiaFisicas,
      violacoes_max_dia: violacoesMaxDia,
      violacoes_pares_bloqueados: violacoesParesBloqueados,
      duplas_recreio_autorizadas: duplasRecreioAutorizadas,
      duplas_fisicas_no_recreio: duplasFisicasNoRecreio,
      violacoes_disciplinas_excludentes: violacoesDisciplinasExcludentes,
      pares_geminados: paresGeminados,
      duplas_prioridade_disciplinas_meta: duplasPrioridadeDiscMeta,
      duplas_prioridade_disciplinas_atendidas: Math.min(
        duplasPrioridadeDiscMeta || duplasPrioridadeDiscAtendidas,
        duplasPrioridadeDiscAtendidas
      ),
      pares_obrigatorios_meta: paresObrigatoriosMeta,
      pares_obrigatorios_atendidos: paresObrigatoriosAtendidos,
      pares_obrigatorios_isentos_manual: paresObrigatoriosIsentosManual,
      pares_obrigatorios_faltantes: paresObrigatoriosFaltantes,
    },
    nao_alocadas: naoAlocadasList,
    divergencias_pares_obrigatorios: divergenciasParesObrigatorios,
    excessos_fixados: excessosFixados,
    turmas_acima_capacidade: turmasAcimaCapacidade,
  };
}

// ── Reconstrói grade_por_turma e grade_por_professor a partir de slots salvos no banco ──
function construirGradesDeSlotsSalvos(slots, turmasList, solverPayload) {
  const diasSemana =
    Array.isArray(solverPayload?.dias_semana) && solverPayload.dias_semana.length > 0
      ? solverPayload.dias_semana.map(Number)
      : [1, 2, 3, 4, 5];
  const periodosPorDia = Number(solverPayload?.periodos_por_dia) || 6;

  const initEmpty = () => {
    const g = {};
    for (const d of diasSemana) {
      g[d] = {};
      for (let p = 1; p <= periodosPorDia; p++) g[d][p] = null;
    }
    return g;
  };

  const turmaIdsTurnoSet = new Set((turmasList || []).map((t) => Number(t.id)));
  const gradePorTurma = {};
  for (const t of turmasList || []) {
    gradePorTurma[t.id] = initEmpty();
  }

  const gradePorProfessor = {};
  for (const m of solverPayload?.modulacao || []) {
    if (m.professor_id && !gradePorProfessor[m.professor_id]) {
      gradePorProfessor[m.professor_id] = initEmpty();
    }
  }

  for (const s of slots || []) {
    const tId = Number(s.turma_id);
    const dia = Number(s.dia ?? s.dia_semana);
    const ord = Number(s.ordem ?? s.periodo_ordem);
    const dId = Number(s.disciplina_id);
    const pId = Number(s.professor_id);
    if (!tId || !dia || !ord || !dId || !pId) continue;
    // Ignora qualquer slot que pertença a turma de outro turno
    if (turmaIdsTurnoSet.size > 0 && !turmaIdsTurnoSet.has(tId)) continue;

    if (!gradePorTurma[tId]) gradePorTurma[tId] = initEmpty();
    if (!gradePorProfessor[pId]) gradePorProfessor[pId] = initEmpty();
    if (!gradePorTurma[tId][dia]) gradePorTurma[tId][dia] = {};
    if (!gradePorProfessor[pId][dia]) gradePorProfessor[pId][dia] = {};

    const isLocked = Boolean(Number(s.locked));
    const prevProfSlot = gradePorProfessor[pId][dia][ord];
    const isTurmaUnida = Boolean(prevProfSlot && Number(prevProfSlot.turma_id) !== tId);

    gradePorTurma[tId][dia][ord] = {
      disciplina_id: dId,
      professor_id: pId,
      locked: isLocked,
      origem: isLocked ? "manual" : "solver",
      ...(isTurmaUnida ? { permitir_turmas_unidas: true } : {}),
    };

    if (isTurmaUnida) {
      const firstTid = Number(prevProfSlot.turma_id);
      if (gradePorTurma[firstTid]?.[dia]?.[ord]) {
        gradePorTurma[firstTid][dia][ord].permitir_turmas_unidas = true;
      }
      const unidasIds = Array.from(
        new Set([...(Array.isArray(prevProfSlot.turmas_unidas) ? prevProfSlot.turmas_unidas : [firstTid]), tId])
      );
      gradePorProfessor[pId][dia][ord] = {
        ...prevProfSlot,
        locked: Boolean(prevProfSlot.locked || isLocked),
        permitir_turmas_unidas: true,
        turmas_unidas: unidasIds,
      };
    } else {
      gradePorProfessor[pId][dia][ord] = {
        turma_id: tId,
        disciplina_id: dId,
        locked: isLocked,
        origem: isLocked ? "manual" : "solver",
      };
    }
  }

  return { gradePorTurma, gradePorProfessor };
}

// ── Medidor de cobertura ───────────────────────────────────────
function CoberturaGauge({ cobertura }) {
  const rawValue = Number(cobertura) || 0;
  const pct = rawValue >= 100 ? 100 : Math.floor(rawValue * 10) / 10;

  const cor = pct >= 98 ? "#16a34a" : pct >= 90 ? "#22c55e" : pct >= 70 ? "#f59e0b" : "#ef4444";
  const R = 42, circ = 2 * Math.PI * R;
  const dash = (Math.min(100, Math.max(0, pct)) / 100) * circ;
  return (
    <div style={{ textAlign: "center" }}>
      <svg width={104} height={104} viewBox="0 0 104 104">
        <circle cx={52} cy={52} r={R} fill="none" stroke="#e5e7eb" strokeWidth={10} />
        <circle
          cx={52}
          cy={52}
          r={R}
          fill="none"
          stroke={cor}
          strokeWidth={10}
          strokeDasharray={`${dash} ${circ - dash}`}
          strokeLinecap="round"
          transform="rotate(-90 52 52)"
          style={{ transition: "stroke-dasharray 0.35s ease" }}
        />
        <text x={52} y={56} textAnchor="middle" fontSize={18} fontWeight={800} fill={cor}>
          {pct}%
        </text>
      </svg>
      <p style={{ margin: "4px 0 0", fontSize: 12, fontWeight: 600, color: "#64748b" }}>Cobertura</p>
    </div>
  );
}

// ── Card de métrica ────────────────────────────────────────────
function MetricCard({ label, value, sub, icon, color = "#1e3a5f" }) {
  return (
    <div style={{
      background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12,
      padding: "12px 16px", textAlign: "center", flex: 1, minWidth: 105,
    }}>
      <div style={{ fontSize: 20, marginBottom: 4 }}>{icon}</div>
      <div style={{ fontSize: 21, fontWeight: 800, color }}>{value ?? "—"}</div>
      <div style={{ fontSize: 11, fontWeight: 600, color: "#64748b", marginTop: 2 }}>{label}</div>
      {sub && <div style={{ fontSize: 10, color: "#94a3b8", marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

// ── Converte grade { [dia]: { [ordem]: cell } } → periodosPorDia completo ──
function buildPeriodosPorDia(grade, diasPadrao = [1, 2, 3, 4, 5], maxPeriodosPadrao = 6, horariosTurno = null) {
  const out = {};
  const diasChaves = Object.keys(grade || {}).map(Number).filter(n => n >= 1 && n <= 6);
  const diasFinal = diasChaves.length > 0 ? Array.from(new Set([...diasPadrao, ...diasChaves])).sort((a, b) => a - b) : diasPadrao;

  let maxOrd = maxPeriodosPadrao;
  for (const porOrdem of Object.values(grade || {})) {
    for (const k of Object.keys(porOrdem || {})) {
      const n = Number(k);
      if (n > maxOrd) maxOrd = n;
    }
  }

  for (const dia of diasFinal) {
    const arr = [];
    for (let o = 1; o <= maxOrd; o++) {
      const h = horariosTurno?.[o] || horariosTurno?.[String(o)] || null;
      arr.push({
        ordem: o,
        inicio: h?.inicio || null,
        fim: h?.fim || null,
      });
    }
    out[dia] = arr;
  }
  return out;
}

// ── Fanfarra Harmônica Premium de Vitória 100% (Web Audio API — zero arquivos externos) ──
function tocarFanfarraSucesso100() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime + 0.03;
    // Arpejo ascendente luminoso em Dó Maior (C5 -> E5 -> G5 -> C6) + acorde final suave
    const notes = [
      { freq: 523.25, start: 0.0, dur: 0.24, gain: 0.11, type: "triangle" },  // C5
      { freq: 659.25, start: 0.11, dur: 0.26, gain: 0.11, type: "triangle" }, // E5
      { freq: 783.99, start: 0.22, dur: 0.30, gain: 0.12, type: "triangle" }, // G5
      { freq: 1046.5, start: 0.35, dur: 0.85, gain: 0.14, type: "sine" },     // C6 (brilho)
      { freq: 659.25, start: 0.35, dur: 0.78, gain: 0.06, type: "sine" },     // E5 (harmonia)
      { freq: 783.99, start: 0.35, dur: 0.80, gain: 0.07, type: "triangle" }, // G5 (corpo)
    ];

    notes.forEach(({ freq, start, dur, gain, type }) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);

      g.gain.setValueAtTime(0.0001, now + start);
      g.gain.linearRampToValueAtTime(gain, now + start + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.04);
    });

    setTimeout(() => {
      try {
        ctx.close();
      } catch {}
    }, 1600);
  } catch {
    /* silencioso se o navegador bloquear áudio sem interação */
  }
}

// ── Componente principal ───────────────────────────────────────
export default function GerarHorarioPage({
  config,
  turnoInicial,
  modoGuiado = false,
  onAtualizarConfig,
  onAbrirReconfiguracao,
  onIrParaCenarios,
}) {
  const navigate = useNavigate();
  const turnos = config?.turnos || ["matutino", "vespertino"];
  const vigencia = resolverVigenciaFrontend(config);
  const [paywallMsg, setPaywallMsg] = useState("");
  const [turno, setTurno] = useState(
    turnoInicial && turnos.includes(turnoInicial) ? turnoInicial : (turnos[0] || "matutino")
  );
  const [turmas, setTurmas] = useState([]);
  const [carregandoInicial, setCarregandoInicial] = useState(false);

  useEffect(() => {
    if (turnoInicial && turnos.includes(turnoInicial) && turnoInicial !== turno) {
      setTurno(turnoInicial);
    }
  }, [turnoInicial]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opções do Motor Solver 2.0
  const [respeitarHorarioManual, setRespeitarHorarioManual] = useState(true);
  const [tempoMaximoMs, setTempoMaximoMs] = useState(15000);

  // Payload enriquecido (demanda, modulacao, disponibilidades, config) para validação em tempo real
  const [solverPayload, setSolverPayload] = useState(null);

  // Grades salvas no banco (para permitir alternar entre Rascunho e Publicado se ambos existirem)
  const [dadosRascunhoSalvo, setDadosRascunhoSalvo] = useState(null);
  const [dadosPublicadoSalvo, setDadosPublicadoSalvo] = useState(null);

  // Estado do solver e telemetria Web Worker
  const [rodando, setRodando] = useState(false);
  const [progressoSolver, setProgressoSolver] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [erroSolver, setErroSolver] = useState(null);
  const [temAlteracoesNaoSalvas, setTemAlteracoesNaoSalvas] = useState(false);
  const stopWorkerRef = useRef(null);

  // Estado de Edição Interativa (Click-to-Swap / Move / Alocar Pendente)
  // { tipo: 'slot' | 'nao_alocada', turmaId, dia?, ordem?, disciplina_id, professor_id, locked? }
  const [selecao, setSelecao] = useState(null);

  // ETAPA 4: Pilhas de Desfazer / Refazer (Undo / Redo) + Salvar Cenário Rápido (A/B/C)
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [showModalSalvarCenario, setShowModalSalvarCenario] = useState(false);
  const [salvandoCenario, setSalvandoCenario] = useState(false);
  const [formCenario, setFormCenario] = useState({
    codigo_cenario: "A",
    nome: "",
    descricao: "",
    favorito: false,
  });

  // Nomes e abreviaturas oficiais para lookup unificado (Tela === PDF === Cadastro de Disciplinas)
  const [nomesDisciplinas, setNomesDisciplinas] = useState({});
  const [siglasDisciplinas, setSiglasDisciplinas] = useState({});
  const [nomesProfessores, setNomesProfessores] = useState({});
  const [nomesTurmas, setNomesTurmas] = useState({});

  // Exibição e Modais
  const [viewMode, setViewMode] = useState("turma"); // "turma" | "professor"
  const [salvando, setSalvando] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [msgAcao, setMsgAcao] = useState("");
  const [showModalPublicar, setShowModalPublicar] = useState(false);
  const [showModalExportar, setShowModalExportar] = useState(false);

  // 🧠 Modal Premium de Viabilidade e Sugestões de Ajuste (Padrão Urânia+)
  const [showModalDiagnosticoUrania, setShowModalDiagnosticoUrania] = useState(false);
  const [aplicandoSugestoesUrania, setAplicandoSugestoesUrania] = useState(false);
  const [showModalProtegerVersao100, setShowModalProtegerVersao100] = useState(false);
  const [showModalSucesso100, setShowModalSucesso100] = useState(false);
  const [showModalOtimizacaoDocente, setShowModalOtimizacaoDocente] = useState(false);
  const [faseModalOtimizacao, setFaseModalOtimizacao] = useState("selecao"); // "selecao" | "executando" | "concluido"
  const [progressoOtimizacaoUI, setProgressoOtimizacaoUI] = useState({
    pct: 0,
    etapaTexto: "",
    itensStatus: [],
  });
  const [relatorioOtimizacaoDocente, setRelatorioOtimizacaoDocente] = useState(null);
  const [profDestacadoOtimizacaoId, setProfDestacadoOtimizacaoId] = useState(null);
  const [profsSelecionadosOtimizacao, setProfsSelecionadosOtimizacao] = useState({});
  const [aplicandoOtimizacaoDocente, setAplicandoOtimizacaoDocente] = useState(false);
  const [profCompactandoId, setProfCompactandoId] = useState(null);
  const [somSucessoAtivo, setSomSucessoAtivo] = useState(() => {
    try {
      return localStorage.getItem("educa_horarios_som_100") !== "off";
    } catch {
      return true;
    }
  });
  const [salvandoAntesDeRegerar, setSalvandoAntesDeRegerar] = useState(false);
  const [versaoAnteriorProtegida, setVersaoAnteriorProtegida] = useState(null);
  const [sugestoesSelecionadas, setSugestoesSelecionadas] = useState({
    flexibilizar_obrigatorios: true,
    bloquear_recreio_pos_recreio: true,
    busca_exaustiva_60s: true,
    flexibilizar_interturno: false,
    flexibilizar_salas: false,
    desafixar_manuais: false,
  });

  // Cleanup do Worker ao desmontar e atalho ESC para cancelar seleção
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setSelecao(null);
        setShowModalOtimizacaoDocente(false);
        setShowModalSucesso100((wasOpen) => {
          if (wasOpen && resultado?.otimizacao_docente_pos100?.aplicavel) {
            setTimeout(() => abrirModalOtimizacaoDocenteComSelecao(resultado.otimizacao_docente_pos100), 40);
          }
          return false;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (stopWorkerRef.current) {
        try { stopWorkerRef.current(); } catch {}
      }
    };
  }, []);

  // Índice rápido de disponibilidades + restrições Inter-Turnos CPF (`profId|dia|ordem` -> 'indisponivel' | 'evitar')
  const dispoIndex = useMemo(() => {
    const map = new Map();
    const list = Array.isArray(solverPayload?.disponibilidades) ? solverPayload.disponibilidades : [];
    for (const d of list) {
      const pId = Number(d.professor_id);
      const dia = Number(d.dia ?? d.dia_semana);
      const ord = Number(d.ordem ?? d.periodo ?? d.periodo_ordem);
      const st = String(d.status || "indisponivel").toLowerCase();
      if (!pId || !dia || !ord) continue;
      if (st === "indisponivel" || st === "bloqueado" || st === "excluir") {
        map.set(`${pId}|${dia}|${ord}`, "indisponivel");
      } else if (st === "evitar" && map.get(`${pId}|${dia}|${ord}`) !== "indisponivel") {
        map.set(`${pId}|${dia}|${ord}`, "evitar");
      }
    }
    const interList = Array.isArray(solverPayload?.restricoes_interturno?.slots)
      ? solverPayload.restricoes_interturno.slots
      : Array.isArray(solverPayload?.restricoes_interturno)
      ? solverPayload.restricoes_interturno
      : [];
    for (const it of interList) {
      const pId = Number(it.professor_id);
      const dia = Number(it.dia ?? it.dia_semana);
      const ord = Number(it.ordem ?? it.periodo ?? it.periodo_ordem);
      const st = String(it.status || "").toLowerCase();
      if (!pId || !dia || !ord) continue;
      if (st === "bloqueado" || st === "indisponivel") {
        map.set(`${pId}|${dia}|${ord}`, "indisponivel");
      } else if (st === "evitar" && map.get(`${pId}|${dia}|${ord}`) !== "indisponivel") {
        map.set(`${pId}|${dia}|${ord}`, "evitar");
      }
    }
    return map;
  }, [solverPayload]);

  // ── Aplica uma grade salva (rascunho ou publicado) na tela ────
  const aplicarGradeDoBanco = useCallback((registroBanco, origemLabel, listaTurmas, payloadInfo) => {
    if (!registroBanco || !Array.isArray(registroBanco.slots) || registroBanco.slots.length === 0) {
      return false;
    }
    const pl = payloadInfo?.payload || null;
    const { gradePorTurma, gradePorProfessor } = construirGradesDeSlotsSalvos(
      registroBanco.slots,
      listaTurmas,
      pl
    );
    const {
      metrics,
      nao_alocadas,
      divergencias_pares_obrigatorios,
      excessos_fixados,
      turmas_acima_capacidade,
    } = recalcularMetricasEDiagnostico(gradePorTurma, pl, {});

    const baseNorm = normalizeResultado({
      grade_por_turma: gradePorTurma,
      grade_por_professor: gradePorProfessor,
      metrics,
      nao_alocadas,
      diagnostico: {
        nao_alocadas_detalhado: nao_alocadas,
        divergencias_pares_obrigatorios: divergencias_pares_obrigatorios || [],
        excessos_fixados: excessos_fixados || [],
        turmas_acima_capacidade: turmas_acima_capacidade || [],
      },
      warnings_payload: payloadInfo?.warnings_payload || [],
      payload_summary: payloadInfo?.payload_summary || {
        turmas: listaTurmas.length,
        professores: Object.keys(gradePorProfessor).length,
      },
      origem_carregamento: origemLabel,
      meta_persistencia: registroBanco.resultado || null,
    });

    if (pl && nao_alocadas.length === 0 && (metrics?.aulas_alocadas || 0) > 0) {
      try {
        baseNorm.otimizacao_docente_pos100 = otimizarQualidadeDocentePos100Local(pl, baseNorm);
      } catch {}
    }

    setResultado(baseNorm);
    setUndoStack([]);
    setRedoStack([]);
    setTemAlteracoesNaoSalvas(false);
    setVersaoAnteriorProtegida(null);
    setShowModalProtegerVersao100(false);
    setShowModalOtimizacaoDocente(false);
    setRelatorioOtimizacaoDocente(null);
    setProfDestacadoOtimizacaoId(null);
    setSelecao(null);
    return true;
  }, []);

  // ── Carrega turmas, nomes e grade salva do turno ao abrir ────
  const inicializarTurno = useCallback(async () => {
    setCarregandoInicial(true);
    setResultado(null);
    setErroSolver(null);
    setSelecao(null);
    setUndoStack([]);
    setRedoStack([]);
    setTemAlteracoesNaoSalvas(false);
    setVersaoAnteriorProtegida(null);
    setShowModalProtegerVersao100(false);

    try {
      const hoje = new Date();
      const anoAtual = Number(vigencia.ano_letivo) || (hoje.getMonth() === 0 ? hoje.getFullYear() - 1 : hoje.getFullYear());

      const [rTurmas, rDisc, rProf, rRascunho, rPublicado] = await Promise.all([
        api.get("/api/turmas", { params: { turno, ano: anoAtual } }).catch(() => ({ data: [] })),
        api.get("/api/disciplinas").catch(() => ({ data: [] })),
        api.get("/api/professores", { params: { turno, ano_letivo: anoAtual } }).catch(() => ({ data: [] })),
        api.get("/api/grade/rascunho", { params: { turno: turno.toLowerCase(), ano_letivo: anoAtual } }).catch(() => ({ data: null })),
        api.get("/api/grade/publicado", { params: { turno: turno.toLowerCase(), ano_letivo: anoAtual } }).catch(() => ({ data: null })),
      ]);

      const listaTurmasBruta = Array.isArray(rTurmas.data)
        ? rTurmas.data
        : Array.isArray(rTurmas.data?.turmas)
          ? rTurmas.data.turmas
          : [];
      const turnoAlvo = String(turno || "").trim().toLowerCase();
      const listaTurmas = listaTurmasBruta.filter(
        (t) => !t.turno || String(t.turno).trim().toLowerCase() === turnoAlvo
      );
      setTurmas(listaTurmas);

      const tMap = {};
      for (const t of listaTurmas) tMap[t.id] = t.turma || t.nome || String(t.id);
      setNomesTurmas(tMap);

      const listaDiscsBruta = Array.isArray(rDisc.data)
        ? rDisc.data
        : Array.isArray(rDisc.data?.disciplinas)
          ? rDisc.data.disciplinas
          : [];
      const { nomesDisciplinas: dMap, siglasDisciplinas: sMap } =
        montarMapasDisciplinas(listaDiscsBruta);
      setNomesDisciplinas(dMap);
      setSiglasDisciplinas(sMap);

      const pMap = {};
      for (const p of Array.isArray(rProf.data) ? rProf.data : []) {
        pMap[p.id] = p.nome || `Prof ${p.id}`;
      }
      setNomesProfessores(pMap);

      const rascunhoObj = rRascunho?.data?.slots?.length > 0 ? rRascunho.data : null;
      const publicadoObj = rPublicado?.data?.slots?.length > 0 ? rPublicado.data : null;
      setDadosRascunhoSalvo(rascunhoObj);
      setDadosPublicadoSalvo(publicadoObj);

      // Busca o solver-payload do turno para enriquecer métricas e validação de trocas
      let payloadInfo = null;
      if (listaTurmas.length > 0) {
        try {
          const { data: plData } = await api.post("/api/grade/solver-payload", {
            turno: turno.toLowerCase(),
            turma_ids: listaTurmas.map(t => t.id),
            ano_ref: anoAtual,
            semestre: vigencia.semestre_atual,
            respeitar_horario_manual: true,
          });
          if (plData?.ok && plData?.payload) {
            payloadInfo = plData;
            setSolverPayload(plData.payload);
            // Garante nomes dos professores da modulação também no mapa
            for (const m of plData.payload.modulacao || []) {
              if (m.professor_id && m.professor_nome && !pMap[m.professor_id]) {
                pMap[m.professor_id] = m.professor_nome;
              }
            }
            setNomesProfessores({ ...pMap });
          }
        } catch {
          /* silencioso */
        }
      }

      // Prioriza exibir Rascunho salvo; se não houver, exibe Grade Publicada
      if (rascunhoObj) {
        aplicarGradeDoBanco(rascunhoObj, "rascunho", listaTurmas, payloadInfo);
      } else if (publicadoObj) {
        aplicarGradeDoBanco(publicadoObj, "publicado", listaTurmas, payloadInfo);
      }
    } finally {
      setCarregandoInicial(false);
    }
  }, [turno, vigencia.ano_letivo, vigencia.semestre_atual, aplicarGradeDoBanco]);

  useEffect(() => {
    inicializarTurno();
  }, [inicializarTurno]);

  // ── Parar Solver antecipadamente e usar a melhor grade ────────
  function pararSolverAgora() {
    if (stopWorkerRef.current) {
      stopWorkerRef.current();
    }
  }

  // ── Executar Solver 2.0 via Web Worker ───────────────────────
  async function executarSolver(overrideOptions = null) {
    if (!turmas.length) return;
    const opts =
      overrideOptions && typeof overrideOptions === "object" && !overrideOptions.nativeEvent
        ? overrideOptions
        : null;

    const tempoEfetivoMs = opts?.maxTimeMs ?? tempoMaximoMs;
    const respeitarManualEfetivo =
      opts?.respeitarHorarioManual !== undefined ? opts.respeitarHorarioManual : respeitarHorarioManual;
    const forcarNovaVariacaoEfetivo =
      opts?.forcarNovaVariacao !== undefined ? Boolean(opts.forcarNovaVariacao) : Boolean(resultado);
    const gradeAnteriorRef =
      opts?.gradeAnterior !== undefined ? opts.gradeAnterior : resultado?.grade_por_turma || null;

    setRodando(true);
    setErroSolver(null);
    setSelecao(null);
    setMsgAcao("");
    setShowModalDiagnosticoUrania(false);
    setShowModalSucesso100(false);
    setShowModalOtimizacaoDocente(false);
    setProgressoSolver({
      iter: 0,
      elapsedMs: 0,
      maxTimeMs: tempoEfetivoMs,
      strategy: "dsatur_slack",
      alocadas: 0,
      demanda: 0,
      fixas: 0,
      cobertura: 0,
    });

    const ids = turmas.map(t => t.id);

    try {
      let payloadData = null;
      try {
        const { data } = await api.post("/api/grade/solver-payload", {
          turno: turno.toLowerCase(),
          turma_ids: ids,
          ano_ref: vigencia.ano_letivo,
          semestre: vigencia.semestre_atual,
          respeitar_horario_manual: respeitarManualEfetivo,
        });
        if (data?.ok && data?.payload) {
          if (opts?.customRegrasGerais) {
            data.payload = {
              ...data.payload,
              config_pedagogica: {
                ...(data.payload.config_pedagogica || {}),
                regras_gerais: opts.customRegrasGerais,
              },
            };
          }
          data.payload = {
            ...data.payload,
            ...(nomesProfessores && Object.keys(nomesProfessores).length > 0
              ? { _nomes_professores: nomesProfessores }
              : {}),
            ...(nomesTurmas && Object.keys(nomesTurmas).length > 0
              ? { _nomes_turmas: nomesTurmas }
              : {}),
            ...(nomesDisciplinas && Object.keys(nomesDisciplinas).length > 0
              ? { _nomes_disciplinas: nomesDisciplinas }
              : {}),
          };
          payloadData = data;
          setSolverPayload(data.payload);
          if (
            Array.isArray(data.payload?.conflitos_polos_simultaneos) &&
            data.payload.conflitos_polos_simultaneos.length > 0
          ) {
            setErroSolver(
              data.payload.conflitos_polos_simultaneos.map((c) => c.mensagem).join(" | ")
            );
            setRodando(false);
            setProgressoSolver(null);
            return;
          }
        }
      } catch (errPayload) {
        console.warn("[Solver 2.0] Fallback para /api/grade/run-mock:", errPayload?.message);
      }

      let novoResultadoNorm = null;

      if (payloadData?.payload) {
        const { promise, stop } = runSolverInWebWorker({
          payload: payloadData.payload,
          maxTimeMs: tempoEfetivoMs,
          forcarNovaVariacao: forcarNovaVariacaoEfetivo,
          gradeAnterior: gradeAnteriorRef,
          onProgress: (prog) => {
            setProgressoSolver(prog);
          },
        });
        stopWorkerRef.current = stop;

        const workerResult = await promise;
        stopWorkerRef.current = null;

        novoResultadoNorm = normalizeResultado({
          ...workerResult,
          warnings_payload: payloadData.warnings_payload || [],
          payload_summary: payloadData.payload_summary || {},
          origem_carregamento: "solver",
        });
        setResultado(novoResultadoNorm);
        setUndoStack([]);
        setRedoStack([]);
        setRelatorioOtimizacaoDocente(null);
        setProfDestacadoOtimizacaoId(null);
        setTemAlteracoesNaoSalvas(true);
      } else {
        const { data } = await api.post("/api/grade/run-mock", {
          turno: turno.toLowerCase(),
          turma_ids: ids,
          ano_ref: vigencia.ano_letivo,
          semestre: vigencia.semestre_atual,
          respeitar_horario_manual: respeitarManualEfetivo,
        });
        novoResultadoNorm = normalizeResultado({ ...data, origem_carregamento: "solver" });
        setResultado(novoResultadoNorm);
        setUndoStack([]);
        setRedoStack([]);
        setRelatorioOtimizacaoDocente(null);
        setProfDestacadoOtimizacaoId(null);
        setTemAlteracoesNaoSalvas(true);
      }

      // 🧠 Gatilho automático do Assistente Urânia+: se não foi possível atender 100% da configuração
      // exigida pelo usuário (aulas pendentes, pares obrigatórios não geminados ou violações de governança),
      // abre o Modal Premium de Diagnóstico & Sugestões de Ajuste para Fechamento!
      if (novoResultadoNorm) {
        const m = novoResultadoNorm.metrics || {};
        const rm = novoResultadoNorm.diagnostico?.resumo_motivos || {};
        const temPendenciaEstrita =
          (m.aulas_nao_alocadas || 0) > 0 ||
          (m.violacoes_indisponibilidade || 0) > 0 ||
          (m.pares_obrigatorios_faltantes || 0) > 0 ||
          (m.duplas_obrigatorias_prof_faltantes || 0) > 0 ||
          (m.violacoes_pares_bloqueados || 0) > 0 ||
          (m.violacoes_separadas_mesmo_dia || 0) > 0 ||
          (m.violacoes_max_dia || 0) > 0 ||
          (m.violacoes_disciplinas_excludentes || 0) > 0 ||
          (m.violacoes_interturno || 0) > 0 ||
          (m.violacoes_capacidade_salas || 0) > 0 ||
          (m.violacoes_blocos_simultaneos || 0) > 0;

        if (temPendenciaEstrita) {
          setSugestoesSelecionadas({
            flexibilizar_obrigatorios: (m.pares_obrigatorios_faltantes || 0) > 0,
            bloquear_recreio_pos_recreio: (m.violacoes_pares_bloqueados || 0) > 0,
            busca_exaustiva_60s: tempoEfetivoMs < 60000,
            flexibilizar_interturno: (rm.RESTRICAO_INTERTURNO_CPF || 0) > 0 || (m.violacoes_interturno || 0) > 0,
            flexibilizar_salas: (rm.SEM_SALA_DISPONIVEL || 0) > 0 || (m.violacoes_capacidade_salas || 0) > 0,
            desafixar_manuais: false,
          });
          setShowModalDiagnosticoUrania(true);
        } else if ((m.aulas_alocadas || 0) > 0) {
          setShowModalSucesso100(true);
          if (somSucessoAtivo) {
            tocarFanfarraSucesso100();
          }
        }
      }
    } catch (e) {
      setErroSolver(e?.response?.data?.error || e?.message || "Erro ao executar o solver. Tente novamente.");
    } finally {
      stopWorkerRef.current = null;
      setRodando(false);
    }
  }

  // ── Proteção de Versão 100% + Geração de Nova Combinação Inédita + Retorno em 1 Clique ──
  function capturarSnapshotVersaoAtual(salvaNoBanco = false, slotsPreExtraidos = null) {
    if (!resultado) return null;
    const slotsSnap = slotsPreExtraidos || extrairSlotsDaGradeAtual();
    const resultadoClone = JSON.parse(JSON.stringify(resultado));
    if (salvaNoBanco) {
      resultadoClone.origem_carregamento = resultado.origem_carregamento === "publicado" ? "publicado" : "rascunho";
    }
    return {
      resultado: resultadoClone,
      slots: slotsSnap,
      salvaNoBanco,
      horarioLabel: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
      alocadas: resultado?.metrics?.aulas_alocadas ?? 0,
      demanda: resultado?.metrics?.aulas_demanda ?? 0,
      paresGeminados: resultado?.metrics?.pares_geminados ?? 0,
      janelasDocentes: resultado?.metrics?.janelas_docentes ?? 0,
    };
  }

  function solicitarGeracaoHorario() {
    if (rodando || carregandoInicial || turmas.length === 0) return;
    if (!resultado) {
      executarSolver({ forcarNovaVariacao: false, gradeAnterior: null });
      return;
    }
    const aloc = Number(resultado?.metrics?.aulas_alocadas || 0);
    const pend = Number(resultado?.metrics?.aulas_nao_alocadas ?? 0);
    const fechou100 = aloc > 0 && pend === 0;

    if (fechou100) {
      setShowModalProtegerVersao100(true);
      return;
    }

    executarSolver({
      forcarNovaVariacao: true,
      gradeAnterior: resultado?.grade_por_turma || null,
    });
  }

  async function confirmarSalvarEGerarNovaVersao() {
    if (!resultado) return;
    const gradeRef = resultado.grade_por_turma || null;

    // Caso 2 do usuário: a versão 100% atual já está salva no banco (Rascunho ou Publicado)
    if (!temAlteracoesNaoSalvas) {
      const snap = capturarSnapshotVersaoAtual(true);
      setVersaoAnteriorProtegida(snap);
      setShowModalProtegerVersao100(false);
      await executarSolver({ forcarNovaVariacao: true, gradeAnterior: gradeRef });
      return;
    }

    // Caso 1 do usuário: salva a versão 100% atual antes de gerar a nova combinação
    setSalvandoAntesDeRegerar(true);
    try {
      const slots = extrairSlotsDaGradeAtual();
      let salvaOk = false;
      try {
        await api.post("/api/grade/rascunho", {
          turno: turno.toLowerCase(),
          ano_letivo: vigencia.ano_letivo,
          turma_ids: turmas.map((t) => t.id),
          slots,
        });
        salvaOk = true;
        setDadosRascunhoSalvo({ turno: turno.toLowerCase(), slots });
        setTemAlteracoesNaoSalvas(false);
        setPaywallMsg("");
      } catch (errSave) {
        console.warn("[Horários] Falha ao persistir rascunho no servidor, mantendo snapshot protegido na sessão:", errSave?.message);
      }

      const snap = capturarSnapshotVersaoAtual(salvaOk, slots);
      setVersaoAnteriorProtegida(snap);
      setShowModalProtegerVersao100(false);
      await executarSolver({ forcarNovaVariacao: true, gradeAnterior: gradeRef });
    } finally {
      setSalvandoAntesDeRegerar(false);
    }
  }

  function gerarNovaVersaoSemSalvarNoBanco() {
    const gradeRef = resultado?.grade_por_turma || null;
    setShowModalProtegerVersao100(false);
    executarSolver({ forcarNovaVariacao: true, gradeAnterior: gradeRef });
  }

  async function restaurarVersaoAnteriorProtegida() {
    if (!versaoAnteriorProtegida?.resultado) return;
    const snap = versaoAnteriorProtegida;
    setResultado(snap.resultado);
    setUndoStack([]);
    setRedoStack([]);
    setSelecao(null);
    setTemAlteracoesNaoSalvas(!snap.salvaNoBanco);
    setVersaoAnteriorProtegida(null);
    setMsgAcao(
      snap.salvaNoBanco
        ? `✅ Versão 100% anterior (${snap.horarioLabel}) restaurada em 1 clique!`
        : `✅ Versão 100% anterior (${snap.horarioLabel}) restaurada na tela!`
    );
    setTimeout(() => setMsgAcao(""), 5500);

    if (snap.salvaNoBanco && Array.isArray(snap.slots) && snap.slots.length > 0) {
      try {
        await api.post("/api/grade/rascunho", {
          turno: turno.toLowerCase(),
          ano_letivo: vigencia.ano_letivo,
          turma_ids: turmas.map((t) => t.id),
          slots: snap.slots,
        });
      } catch {
        /* silencioso: snapshot já restaurado na tela */
      }
    }
  }

  // Remove qualquer cache interno `_*` (Maps/Sets/refs do solver) antes de gravar `regras_gerais` no MySQL
  function limparCachesRuntimeRegrasGerais(rgObj) {
    if (!rgObj || typeof rgObj !== "object") return {};
    const out = {};
    for (const [k, v] of Object.entries(rgObj)) {
      if (k.startsWith("_") && k !== "_intervalos_governanca") continue;
      out[k] = v;
    }
    return out;
  }

  // Blindagem Inviolável de Governança: impede que sugestões do assistente desliguem travas globais da escola no banco!
  function blindarPatchRegrasGerais(patchBruto, rgBase) {
    if (!patchBruto || typeof patchBruto !== "object") return {};
    const safePatch = { ...patchBruto };
    // Jamais permitir desligamento silencioso de proibição de aulas separadas no mesmo dia ou de bloqueio global de recreio
    delete safePatch.proibir_aulas_separadas_mesmo_dia;
    delete safePatch.bloquear_duplas_no_recreio;
    delete safePatch.aulas_duplas_separar_recreio;
    delete safePatch.prioridade_geminacao_disciplinas;
    delete safePatch._probeMicroRecreio;
    delete safePatch._probeMicroBreakPairs;
    delete safePatch._probeMicroSeparadasDia;

    if (Array.isArray(safePatch.pares_duplas_governanca) && rgBase?.bloquear_duplas_no_recreio !== false) {
      const baseBlockedStarts = new Set(
        (Array.isArray(rgBase?.pares_duplas_governanca) ? rgBase.pares_duplas_governanca : [])
          .filter((p) => String(p?.modo || "").toLowerCase() === "bloqueado")
          .map((p) => Number(p.inicio))
      );
      safePatch.pares_duplas_governanca = safePatch.pares_duplas_governanca.map((p) =>
        baseBlockedStarts.has(Number(p?.inicio))
          ? { ...p, modo: "bloqueado", bloqueado_por_recreio: true }
          : { ...p }
      );
    }
    return safePatch;
  }

  async function reativarTravasPedagogicasPadrao() {
    setAplicandoSugestoesUrania(true);
    try {
      const rgAtual =
        solverPayload?.config_pedagogica?.regras_gerais ||
        config?.regras_gerais ||
        {};
      const turnoKey = String(turno || "matutino").toLowerCase();
      const recRef =
        Number(
          solverPayload?.intervalos_por_turno?.[turnoKey]?.apos_periodo ??
            rgAtual?.recreio_apos_periodo?.[turnoKey] ??
            3
        ) || 3;

      const paresRestaurados = Array.isArray(rgAtual.pares_duplas_governanca)
        ? rgAtual.pares_duplas_governanca.map((p) =>
            Number(p?.inicio) === recRef
              ? { ...p, modo: "bloqueado", bloqueado_por_recreio: true }
              : { ...p }
          )
        : undefined;

      const novasRegrasGerais = limparCachesRuntimeRegrasGerais({
        ...rgAtual,
        proibir_aulas_separadas_mesmo_dia: true,
        excecoes_separadas_mesmo_dia: [],
        bloquear_duplas_no_recreio: true,
        aulas_duplas_separar_recreio: false,
        ...(paresRestaurados ? { pares_duplas_governanca: paresRestaurados } : {}),
      });

      const novaConfigCompleta = {
        ano_letivo: vigencia.ano_letivo,
        turnos: config?.turnos || ["matutino", "vespertino"],
        dias_semana: config?.dias_semana || [1, 2, 3, 4, 5],
        periodos: config?.periodos || { matutino: 6, vespertino: 6 },
        regras_gerais: novasRegrasGerais,
      };

      await api.post("/api/escola/configuracao-grade", novaConfigCompleta);
      if (typeof onAtualizarConfig === "function") {
        onAtualizarConfig(novaConfigCompleta);
      }

      const nextPayload = solverPayload
        ? {
            ...solverPayload,
            config_pedagogica: {
              ...(solverPayload.config_pedagogica || {}),
              regras_gerais: novasRegrasGerais,
            },
          }
        : solverPayload;
      if (nextPayload) setSolverPayload(nextPayload);

      if (resultado?.grade_por_turma && nextPayload) {
        const recalc = recalcularMetricasEDiagnostico(resultado.grade_por_turma, nextPayload, resultado.metrics);
        setResultado((prev) =>
          prev
            ? {
                ...prev,
                metrics: recalc.metrics,
                nao_alocadas: recalc.nao_alocadas,
                diagnostico: {
                  ...(prev.diagnostico || {}),
                  nao_alocadas_detalhado: recalc.nao_alocadas,
                  divergencias_pares_obrigatorios: recalc.divergencias_pares_obrigatorios || [],
                },
              }
            : prev
        );
      }

      setMsgAcao(
        "✅ Travas pedagógicas restauradas (Proibição de aulas separadas no mesmo dia + Bloqueio do intervalo)! Clique em '⚡ Gerar Novamente' para remontar a grade sob as regras estritas."
      );
      setTimeout(() => setMsgAcao(""), 7000);
    } catch (err) {
      setMsgAcao(`⚠️ Não foi possível salvar as travas: ${err?.response?.data?.message || "tente novamente"}`);
      setTimeout(() => setMsgAcao(""), 5000);
    } finally {
      setAplicandoSugestoesUrania(false);
    }
  }

  // ── Aplica em 1 clique uma solução JÁ PRÉ-SIMULADA E COMPROVADA pelo Worker (Zero Ciclo Infinito!) ──
  async function aplicarSolucaoComprovadaUrania(sol) {
    if (!sol || !sol.resultado_pronto) return;
    setAplicandoSugestoesUrania(true);
    try {
      const rgAtual =
        solverPayload?.config_pedagogica?.regras_gerais ||
        config?.regras_gerais ||
        {};
      const safePatchRg = blindarPatchRegrasGerais(sol.patch_regras_gerais, rgAtual);
      const novasRegrasGerais = limparCachesRuntimeRegrasGerais({
        ...rgAtual,
        ...safePatchRg,
      });

      if (Object.keys(safePatchRg).length > 0) {
        const novaConfigCompleta = {
          ano_letivo: vigencia.ano_letivo,
          turnos: config?.turnos || ["matutino", "vespertino"],
          dias_semana: config?.dias_semana || [1, 2, 3, 4, 5],
          periodos: config?.periodos || { matutino: 6, vespertino: 6 },
          regras_gerais: novasRegrasGerais,
        };
        try {
          await api.post("/api/escola/configuracao-grade", novaConfigCompleta);
          if (typeof onAtualizarConfig === "function") {
            onAtualizarConfig(novaConfigCompleta);
          }
        } catch (errSave) {
          console.warn("[Urânia+] Falha ao persistir config, aplicando em memória:", errSave?.message);
        }

        setSolverPayload((prev) =>
          prev
            ? {
                ...prev,
                config_pedagogica: {
                  ...(prev.config_pedagogica || {}),
                  regras_gerais: novasRegrasGerais,
                },
              }
            : prev
        );
      }

      if (
        Array.isArray(sol.patch_preferencias_professores) &&
        sol.patch_preferencias_professores.length > 0
      ) {
        try {
          await api.post("/api/preferencias/lote", {
            turno: turno.toLowerCase(),
            ano_letivo: vigencia.ano_letivo,
            itens: sol.patch_preferencias_professores,
          });
        } catch (errPrefSave) {
          console.warn("[Urânia+] Falha ao persistir preferências por professor, aplicando em memória:", errPrefSave?.message);
        }

        setSolverPayload((prev) => {
          if (!prev) return prev;
          const nextPrefs = { ...(prev.preferencias || {}) };
          for (const it of sol.patch_preferencias_professores) {
            const pId = Number(it.professor_id);
            if (!pId) continue;
            const cur = nextPrefs[pId] || nextPrefs[String(pId)] || {};
            const modo = it.modo_aulas_duplas || cur.modo_aulas_duplas || "obrigatorio";
            const autRec = modo === "obrigatorio" ? Boolean(it.autorizar_dupla_recreio) : false;
            const jsonPatch =
              it.regras_json_patch && typeof it.regras_json_patch === "object"
                ? it.regras_json_patch
                : {};
            const mergedRegrasJson = {
              ...(cur?.regras_json || {}),
              ...jsonPatch,
              modo_aulas_duplas: modo,
              autorizar_dupla_recreio: autRec,
            };
            nextPrefs[pId] = {
              ...cur,
              ...jsonPatch,
              modo_aulas_duplas: modo,
              obrigatorio_aula_dupla: modo === "obrigatorio",
              prefere_aula_dupla: modo !== "simples",
              prefere_aula_unica: modo === "simples",
              autorizar_dupla_recreio: autRec,
              regras_json: mergedRegrasJson,
            };
          }
          return {
            ...prev,
            preferencias: nextPrefs,
          };
        });
      }

      if (sol.ignorar_fixos) {
        setRespeitarHorarioManual(false);
      }

      const resultadoProntoNorm = normalizeResultado({
        ...sol.resultado_pronto,
        warnings_payload: resultado?.warnings_payload || [],
        payload_summary: resultado?.payload_summary || {},
        origem_carregamento: "solver",
      });

      if (sol.fecha_100 && solverPayload) {
        try {
          const rgBase =
            sol.patch_regras_gerais && Object.keys(sol.patch_regras_gerais).length > 0
              ? {
                  ...(solverPayload?.config_pedagogica?.regras_gerais || config?.regras_gerais || {}),
                  ...sol.patch_regras_gerais,
                }
              : solverPayload?.config_pedagogica?.regras_gerais || config?.regras_gerais || {};

          const prefsBase = { ...(solverPayload?.preferencias || {}) };
          for (const it of sol.patch_preferencias_professores || []) {
            const pId = Number(it.professor_id);
            if (!pId) continue;
            const cur = prefsBase[pId] || prefsBase[String(pId)] || {};
            const modo = it.modo_aulas_duplas || cur.modo_aulas_duplas || "obrigatorio";
            const autRec = modo === "obrigatorio" ? Boolean(it.autorizar_dupla_recreio) : false;
            const jp = it.regras_json_patch && typeof it.regras_json_patch === "object" ? it.regras_json_patch : {};
            prefsBase[pId] = {
              ...cur,
              ...jp,
              modo_aulas_duplas: modo,
              obrigatorio_aula_dupla: modo === "obrigatorio",
              autorizar_dupla_recreio: autRec,
              regras_json: { ...(cur?.regras_json || {}), ...jp, modo_aulas_duplas: modo, autorizar_dupla_recreio: autRec },
            };
          }

          const payloadPos100 = {
            ...solverPayload,
            ...(sol.ignorar_fixos ? { slots_fixos: [] } : {}),
            preferencias: prefsBase,
            config_pedagogica: {
              ...(solverPayload.config_pedagogica || {}),
              regras_gerais: rgBase,
            },
            _nomes_professores: nomesProfessores,
            _nomes_turmas: nomesTurmas,
            _nomes_disciplinas: nomesDisciplinas,
          };
          resultadoProntoNorm.otimizacao_docente_pos100 = otimizarQualidadeDocentePos100Local(
            payloadPos100,
            resultadoProntoNorm
          );
        } catch (errOptPos) {
          console.warn("[Urânia+] Falha ao calcular otimização docente pós-100%:", errOptPos?.message);
        }
      }

      setResultado(resultadoProntoNorm);
      setUndoStack([]);
      setRedoStack([]);
      setTemAlteracoesNaoSalvas(true);
      setShowModalDiagnosticoUrania(false);
      if (sol.fecha_100) {
        setShowModalSucesso100(true);
        if (somSucessoAtivo) {
          tocarFanfarraSucesso100();
        }
      }
      setMsgAcao(
        sol.fecha_100
          ? "🎉 Parabéns! Horário fechado em 100% — revise na tela e salve seu rascunho."
          : `✅ Ajuste aplicado: alocação subiu para ${sol.alocadas}/${sol.demanda} (${sol.cobertura}%).`
      );
      setTimeout(() => setMsgAcao(""), 6500);
    } finally {
      setAplicandoSugestoesUrania(false);
    }
  }

  // ── Otimizador Pós-100% de Qualidade e Ergonomia Docente (Bastidores Urânia+) ──
  const aguardarPinturaTela = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

  function focarProfessorOtimizadoNaGrade(profIdAlvo) {
    const pid = Number(profIdAlvo);
    if (!pid) return;
    setShowModalOtimizacaoDocente(false);
    setViewMode("professor");
    setProfDestacadoOtimizacaoId(pid);
    setTimeout(() => {
      const el = typeof document !== "undefined" ? document.getElementById(`card-agenda-prof-${pid}`) : null;
      if (el && typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 90);
    setTimeout(() => {
      setProfDestacadoOtimizacaoId((atual) => (atual === pid ? null : atual));
    }, 4200);
  }

  function abrirModalOtimizacaoDocenteComSelecao(optData = null) {
    const opt = optData || resultado?.otimizacao_docente_pos100;
    if (!opt?.aplicavel || !Array.isArray(opt.melhorias) || opt.melhorias.length === 0) return;
    const initSel = {};
    for (const m of opt.melhorias) {
      initSel[m.professor_id] = true;
    }
    setProfsSelecionadosOtimizacao(initSel);
    setFaseModalOtimizacao("selecao");
    setShowModalOtimizacaoDocente(true);
  }

  function abrirRelatorioUltimaOtimizacao() {
    if (!relatorioOtimizacaoDocente) return;
    setFaseModalOtimizacao("concluido");
    setShowModalOtimizacaoDocente(true);
  }

  function fecharModalSucessoEAbrirRefinamento(abrirExportar = false) {
    setShowModalSucesso100(false);
    if (abrirExportar) {
      setShowModalExportar(true);
      return;
    }
    const opt = resultado?.otimizacao_docente_pos100;
    if (opt?.aplicavel && Array.isArray(opt.melhorias) && opt.melhorias.length > 0) {
      setTimeout(() => abrirModalOtimizacaoDocenteComSelecao(opt), 60);
    }
  }

  async function aplicarOtimizacaoDocenteSelecionada() {
    const opt = resultado?.otimizacao_docente_pos100;
    if (!opt?.aplicavel || !resultado || aplicandoOtimizacaoDocente) return;
    const melhoriasOrig = Array.isArray(opt.melhorias) ? opt.melhorias : [];
    const todosIds = melhoriasOrig.map((m) => Number(m.professor_id));
    const selecionadosList = melhoriasOrig.filter((m) =>
      Boolean(profsSelecionadosOtimizacao[m.professor_id])
    );
    const selecionadosIds = selecionadosList.map((m) => Number(m.professor_id));
    if (selecionadosIds.length === 0) {
      setShowModalOtimizacaoDocente(false);
      return;
    }

    setAplicandoOtimizacaoDocente(true);
    setFaseModalOtimizacao("executando");
    setProgressoOtimizacaoUI({
      pct: 22,
      etapaTexto: "Clonando grade 100% e blindando disponibilidades, Polos e duplas prioritárias…",
      itensStatus: selecionadosList.map((m) => ({
        professor_id: Number(m.professor_id),
        professor_nome: m.professor_nome,
        status: "pendente",
        resumo: "Aguardando permutação…",
      })),
    });

    try {
      await aguardarPinturaTela(210);

      setProgressoOtimizacaoUI((prev) => ({
        ...prev,
        pct: 58,
        etapaTexto: `Executando Cadeias de Kempe e realocação sem conflitos em ${selecionadosIds.length} professor(es)…`,
        itensStatus: prev.itensStatus.map((it) => ({
          ...it,
          status: "processando",
          resumo: "Testando permutações sem prejudicar colegas…",
        })),
      }));
      await aguardarPinturaTela(250);

      let gptNovo = opt.grade_por_turma_otimizada;
      let gppNovo = opt.grade_por_professor_otimizada;
      let aplicados = [...melhoriasOrig];
      let naoAplicados = [];
      let diasGanhos = opt.dias_folga_ganhos_total || 0;
      let janelasElim = opt.janelas_eliminadas_total || 0;

      // Se o diretor desmarcou algum professor específico, recalcula focando apenas nos selecionados
      if (selecionadosIds.length < todosIds.length && solverPayload) {
        const payloadRich = {
          ...solverPayload,
          _nomes_professores: nomesProfessores,
          _nomes_turmas: nomesTurmas,
          _nomes_disciplinas: nomesDisciplinas,
        };
        const subOpt = otimizarQualidadeDocentePos100Local(payloadRich, resultado, {
          targetProfIds: selecionadosIds,
          maxBudgetMs: 950,
        });

        if (subOpt?.aplicavel && subOpt.grade_por_turma_otimizada && Array.isArray(subOpt.melhorias)) {
          gptNovo = subOpt.grade_por_turma_otimizada;
          gppNovo = subOpt.grade_por_professor_otimizada;
          aplicados = subOpt.melhorias;
          diasGanhos = subOpt.dias_folga_ganhos_total || 0;
          janelasElim = subOpt.janelas_eliminadas_total || 0;
          const setAplic = new Set(aplicados.map((x) => Number(x.professor_id)));
          naoAplicados = selecionadosList
            .filter((m) => !setAplic.has(Number(m.professor_id)))
            .map((m) => ({
              professor_id: Number(m.professor_id),
              professor_nome: m.professor_nome,
              motivo:
                "Dependia de permutação conjunta com um professor desmarcado para manter 100% da grade sem gerar janelas.",
            }));
        } else {
          gptNovo = null;
          gppNovo = null;
          aplicados = [];
          diasGanhos = 0;
          janelasElim = 0;
          naoAplicados = selecionadosList.map((m) => ({
            professor_id: Number(m.professor_id),
            professor_nome: m.professor_nome,
            motivo:
              "Esta melhoria dependia da troca conjunta com o(s) colega(s) desmarcado(s) na seleção.",
          }));
        }
      }

      const mapAplic = new Map(aplicados.map((m) => [Number(m.professor_id), m]));
      setProgressoOtimizacaoUI({
        pct: 92,
        etapaTexto: "Auditando 0 conflitos, 0 violações de disponibilidade e 100% das turmas fechadas…",
        itensStatus: selecionadosList.map((m) => {
          const ap = mapAplic.get(Number(m.professor_id));
          return {
            professor_id: Number(m.professor_id),
            professor_nome: m.professor_nome,
            status: ap ? "sucesso" : "bloqueado",
            resumo: ap
              ? ap.dias_depois < ap.dias_antes
                ? `+${ap.dias_antes - ap.dias_depois} dia(s) livre(s) confirmado(s)`
                : `-${ap.janelas_antes - ap.janelas_depois} janela(s) eliminada(s)`
              : "Dependia de colega desmarcado",
          };
        }),
      });
      await aguardarPinturaTela(220);

      let nextOptResidual = null;
      if (aplicados.length > 0 && gptNovo && gppNovo) {
        const resumoPartes = [];
        if (diasGanhos > 0) resumoPartes.push(`+${diasGanhos} dia(s) livre(s)`);
        if (janelasElim > 0) resumoPartes.push(`-${janelasElim} janela(s) eliminada(s)`);

        atualizarGradePosEdicao(
          gptNovo,
          gppNovo,
          `✨ Agenda de ${aplicados.length} professor(es) otimizada mantendo 100% da grade${
            resumoPartes.length > 0 ? ` (${resumoPartes.join(" • ")})` : ""
          }!`,
          true
        );

        if (solverPayload) {
          try {
            const checkRes = otimizarQualidadeDocentePos100Local(
              {
                ...solverPayload,
                _nomes_professores: nomesProfessores,
                _nomes_turmas: nomesTurmas,
                _nomes_disciplinas: nomesDisciplinas,
              },
              {
                grade_por_turma: gptNovo,
                grade_por_professor: gppNovo,
                metrics: resultado.metrics,
              }
            );
            if (checkRes?.aplicavel) nextOptResidual = checkRes;
          } catch {}
        }
        setResultado((prev) => (prev ? { ...prev, otimizacao_docente_pos100: nextOptResidual } : prev));
        setViewMode("professor");
        if (somSucessoAtivo) {
          tocarFanfarraSucesso100();
        }
      }

      const relatorioFinal = {
        modo: "lote",
        horarioLabel: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
        solicitadosCount: selecionadosIds.length,
        aplicadosCount: aplicados.length,
        naoAplicadosCount: naoAplicados.length,
        diasGanhos,
        janelasElim,
        aplicados,
        naoAplicados,
        restaramOutrasOportunidades: Boolean(nextOptResidual?.aplicavel && nextOptResidual.melhorias?.length > 0),
      };

      setProgressoOtimizacaoUI((prev) => ({ ...prev, pct: 100, etapaTexto: "Concluído!" }));
      if (aplicados.length > 0) {
        setRelatorioOtimizacaoDocente(relatorioFinal);
      }
      setFaseModalOtimizacao("concluido");
      // Mantém o objeto do relatório desta execução disponível para o modal renderizar mesmo se `aplicados.length === 0`
      setRelatorioOtimizacaoDocente(relatorioFinal);
    } finally {
      setAplicandoOtimizacaoDocente(false);
    }
  }

  async function compactarAgendaProfessorIndividual(profIdNum) {
    if (!resultado || !solverPayload || profCompactandoId || aplicandoOtimizacaoDocente) return;
    const nomeProf = nomesProfessores[profIdNum] || `Professor ${profIdNum}`;

    setProfCompactandoId(profIdNum);
    setAplicandoOtimizacaoDocente(true);
    setFaseModalOtimizacao("executando");
    setProgressoOtimizacaoUI({
      pct: 25,
      etapaTexto: `Analisando dias esparsos e janelas internas de ${nomeProf}…`,
      itensStatus: [
        {
          professor_id: Number(profIdNum),
          professor_nome: nomeProf,
          status: "processando",
          resumo: "Buscando permutações em Cadeia de Kempe sem afetar colegas…",
        },
      ],
    });
    setShowModalOtimizacaoDocente(true);

    try {
      await aguardarPinturaTela(220);

      setProgressoOtimizacaoUI((prev) => ({
        ...prev,
        pct: 68,
        etapaTexto: `Validando disponibilidades (Excluir), duplas prioritárias e proteção dos demais professores…`,
      }));
      await aguardarPinturaTela(200);

      const payloadRich = {
        ...solverPayload,
        _nomes_professores: nomesProfessores,
        _nomes_turmas: nomesTurmas,
        _nomes_disciplinas: nomesDisciplinas,
      };
      const optSingle = otimizarQualidadeDocentePos100Local(payloadRich, resultado, {
        targetProfIds: [profIdNum],
        allowPartialGrid: true,
        maxBudgetMs: 950,
      });

      let aplicados = [];
      let naoAplicados = [];
      let diasGanhos = 0;
      let janelasElim = 0;

      if (optSingle?.aplicavel && optSingle.grade_por_turma_otimizada && Array.isArray(optSingle.melhorias)) {
        aplicados = optSingle.melhorias;
        diasGanhos = optSingle.dias_folga_ganhos_total || 0;
        janelasElim = optSingle.janelas_eliminadas_total || 0;
        const mProf =
          aplicados.find((x) => Number(x.professor_id) === Number(profIdNum)) || aplicados[0];

        atualizarGradePosEdicao(
          optSingle.grade_por_turma_otimizada,
          optSingle.grade_por_professor_otimizada,
          `✨ Agenda de ${nomeProf} otimizada mantendo 100% das regras: ${mProf?.resumo_curto || "horários compactados"}!`,
          true
        );

        try {
          const nextOpt =
            (resultado?.metrics?.aulas_nao_alocadas || 0) === 0
              ? otimizarQualidadeDocentePos100Local(payloadRich, {
                  grade_por_turma: optSingle.grade_por_turma_otimizada,
                  grade_por_professor: optSingle.grade_por_professor_otimizada,
                  metrics: resultado.metrics,
                })
              : null;
          setResultado((prev) =>
            prev ? { ...prev, otimizacao_docente_pos100: nextOpt?.aplicavel ? nextOpt : null } : prev
          );
        } catch {}

        if (somSucessoAtivo) {
          tocarFanfarraSucesso100();
        }
      } else {
        naoAplicados = [
          {
            professor_id: Number(profIdNum),
            professor_nome: nomeProf,
            motivo:
              "Todas as permutações possíveis foram testadas, mas qualquer troca esbarra em horários bloqueados (Excluir), duplas obrigatórias ou criaria janela na agenda de outro professor.",
          },
        ];
      }

      setProgressoOtimizacaoUI({
        pct: 100,
        etapaTexto: "Análise concluída!",
        itensStatus: [
          {
            professor_id: Number(profIdNum),
            professor_nome: nomeProf,
            status: aplicados.length > 0 ? "sucesso" : "bloqueado",
            resumo:
              aplicados.length > 0 ? "Permutação aplicada com sucesso!" : "Nenhuma troca livre sem afetar regras/colegas",
          },
        ],
      });
      await aguardarPinturaTela(150);

      setRelatorioOtimizacaoDocente({
        modo: "individual",
        horarioLabel: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
        solicitadosCount: 1,
        aplicadosCount: aplicados.length,
        naoAplicadosCount: naoAplicados.length,
        diasGanhos,
        janelasElim,
        aplicados,
        naoAplicados,
      });
      setFaseModalOtimizacao("concluido");
    } finally {
      setProfCompactandoId(null);
      setAplicandoOtimizacaoDocente(false);
    }
  }

  async function aplicarPreviewComIndisponibilidadeDestacada(diagIndisp, salvarMicroPedagogico = false) {
    if (!diagIndisp?.resultado_preview) return;
    if (salvarMicroPedagogico) {
      setAplicandoSugestoesUrania(true);
      try {
        if (
          Array.isArray(diagIndisp.patch_preferencias_professores) &&
          diagIndisp.patch_preferencias_professores.length > 0
        ) {
          try {
            await api.post("/api/preferencias/lote", {
              turno: turno.toLowerCase(),
              ano_letivo: vigencia.ano_letivo,
              itens: diagIndisp.patch_preferencias_professores,
            });
          } catch {}
        }
        if (diagIndisp.patch_regras_gerais && Object.keys(diagIndisp.patch_regras_gerais).length > 0) {
          const rgAtual =
            solverPayload?.config_pedagogica?.regras_gerais ||
            config?.regras_gerais ||
            {};
          const safePatch4 = blindarPatchRegrasGerais(diagIndisp.patch_regras_gerais, rgAtual);
          if (Object.keys(safePatch4).length > 0) {
            const novasRg = limparCachesRuntimeRegrasGerais({ ...rgAtual, ...safePatch4 });
            const novaCfg = {
              ano_letivo: vigencia.ano_letivo,
              turnos: config?.turnos || ["matutino", "vespertino"],
              dias_semana: config?.dias_semana || [1, 2, 3, 4, 5],
              periodos: config?.periodos || { matutino: 6, vespertino: 6 },
              regras_gerais: novasRg,
            };
            try {
              await api.post("/api/escola/configuracao-grade", novaCfg);
              if (typeof onAtualizarConfig === "function") onAtualizarConfig(novaCfg);
            } catch {}
          }
        }
      } finally {
        setAplicandoSugestoesUrania(false);
      }
    }

    const prevNorm = normalizeResultado({
      ...diagIndisp.resultado_preview,
      warnings_payload: resultado?.warnings_payload || [],
      payload_summary: resultado?.payload_summary || {},
      origem_carregamento: "solver",
    });
    setResultado(prevNorm);
    setUndoStack([]);
    setRedoStack([]);
    setTemAlteracoesNaoSalvas(true);
    setViewMode("professor");
    setShowModalDiagnosticoUrania(false);
    setMsgAcao(
      `👁️ Pré-visualização 100% (${diagIndisp.alocadas}/${diagIndisp.demanda} aulas) aberta em 'Por Professor': os ${diagIndisp.slots_excluir_necessarios?.length || 0} horário(s) destacados em vermelho (⛔) indicam exatamente o que liberar em 1. Disponibilidades.`
    );
  }

  // ── Aplica as sugestões selecionadas no Modal Urânia+ e regera o horário ──
  async function aplicarSugestoesERegerar() {
    setAplicandoSugestoesUrania(true);
    try {
      const rgAtual =
        solverPayload?.config_pedagogica?.regras_gerais ||
        config?.regras_gerais ||
        {};
      const turnoKey = String(turno || "matutino").toLowerCase();
      const perTurnoRef =
        Number(solverPayload?.periodos_por_dia) ||
        Number(config?.periodos?.[turnoKey]) ||
        (turnoKey.includes("noturno") ? 5 : 6);
      const govAposRef = Number(
        solverPayload?.intervalos_por_turno?.[turnoKey]?.apos_periodo ??
          rgAtual?._intervalos_governanca?.[turnoKey]?.apos_periodo ??
          0
      );
      const cfgAposRef =
        rgAtual?.recreio_apos_periodo?.[turnoKey] !== undefined
          ? Number(rgAtual.recreio_apos_periodo[turnoKey])
          : null;
      const recreioRef =
        govAposRef > 0 && govAposRef < perTurnoRef
          ? govAposRef
          : cfgAposRef !== null && cfgAposRef >= 0 && cfgAposRef < perTurnoRef
          ? turnoKey.includes("noturno") && cfgAposRef === 2 && perTurnoRef >= 5
            ? 3
            : cfgAposRef
          : turnoKey.includes("noturno")
          ? perTurnoRef >= 5 ? 3 : 2
          : 3;

      let novaListaPares = Array.isArray(rgAtual.pares_duplas_governanca)
        ? rgAtual.pares_duplas_governanca.map(p => ({ ...p }))
        : [
            { inicio: 1, fim: 2, modo: "prioritario", ordem: 1 },
            { inicio: 4, fim: 5, modo: "prioritario", ordem: 2 },
            { inicio: 2, fim: 3, modo: "permitido", ordem: 3 },
            { inicio: 5, fim: 6, modo: "permitido", ordem: 4 },
            { inicio: 3, fim: 4, modo: "bloqueado", bloqueado_por_recreio: true, ordem: 5 },
          ];

      let novoBloquearRecreio =
        rgAtual.bloquear_duplas_no_recreio !== undefined
          ? Boolean(rgAtual.bloquear_duplas_no_recreio)
          : true;

      // 1) Se marcou flexibilizar pares obrigatórios -> converte 'obrigatorio' para 'prioritario' mantendo na 1ª posição
      if (sugestoesSelecionadas.flexibilizar_obrigatorios) {
        novaListaPares = novaListaPares.map(p =>
          String(p.modo || "").toLowerCase() === "obrigatorio"
            ? { ...p, modo: "prioritario" }
            : p
        );
      }

      // 2) Se marcou blindar recreio e priorizar pós-recreio
      if (sugestoesSelecionadas.bloquear_recreio_pos_recreio) {
        novoBloquearRecreio = true;
        novaListaPares = novaListaPares.map(p => {
          if (recreioRef > 0 && Number(p.inicio) === recreioRef) {
            return { ...p, modo: "bloqueado", bloqueado_por_recreio: true };
          }
          if (recreioRef > 0 && Number(p.inicio) === recreioRef + 1 && p.modo === "permitido") {
            return { ...p, modo: "prioritario" };
          }
          return p;
        });
      }

      // Reordena colocando obrigatórios/prioritários no topo e bloqueados no fim
      const pesoModo = { obrigatorio: 0, prioritario: 1, permitido: 2, bloqueado: 3 };
      novaListaPares.sort((a, b) => {
        const pa = pesoModo[a.modo] ?? 2;
        const pb = pesoModo[b.modo] ?? 2;
        if (pa !== pb) return pa - pb;
        return (Number(a.ordem) || 99) - (Number(b.ordem) || 99);
      });
      novaListaPares = novaListaPares.map((p, idx) => ({ ...p, ordem: idx + 1 }));

      let novoInterturnoRegras = rgAtual.interturno_regras ? { ...rgAtual.interturno_regras } : undefined;
      if (sugestoesSelecionadas.flexibilizar_interturno) {
        novoInterturnoRegras = {
          ...(rgAtual.interturno_regras || {}),
          interjornada_modo: "soft",
          max_aulas_dia_modo: "soft",
          transicao_turno_modo: "soft",
        };
      }

      let novosRecursosFisicos = Array.isArray(rgAtual.recursos_fisicos)
        ? rgAtual.recursos_fisicos.map((rf) =>
            sugestoesSelecionadas.flexibilizar_salas && rf.modo === "hard"
              ? { ...rf, modo: "soft" }
              : { ...rf }
          )
        : undefined;

      const novasRegrasGerais = limparCachesRuntimeRegrasGerais({
        ...rgAtual,
        preferencia_aulas_duplas: true,
        proibir_aulas_separadas_mesmo_dia: true,
        bloquear_duplas_no_recreio: novoBloquearRecreio,
        aulas_duplas_separar_recreio: !novoBloquearRecreio,
        pares_duplas_governanca: novaListaPares,
        ...(novoInterturnoRegras ? { interturno_regras: novoInterturnoRegras } : {}),
        ...(novosRecursosFisicos ? { recursos_fisicos: novosRecursosFisicos } : {}),
      });

      // Salva no backend para que a escola já fique com a governança atualizada
      const novaConfigCompleta = {
        ano_letivo: vigencia.ano_letivo,
        turnos: config?.turnos || ["matutino", "vespertino"],
        dias_semana: config?.dias_semana || [1, 2, 3, 4, 5],
        periodos: config?.periodos || { matutino: 6, vespertino: 6 },
        regras_gerais: novasRegrasGerais,
      };

      try {
        await api.post("/api/escola/configuracao-grade", novaConfigCompleta);
        if (typeof onAtualizarConfig === "function") {
          onAtualizarConfig(novaConfigCompleta);
        }
      } catch (errSave) {
        console.warn("[Urânia+] Falha ao persistir config, aplicando em memória:", errSave?.message);
      }

      const novoTempo = sugestoesSelecionadas.busca_exaustiva_60s ? 60000 : tempoMaximoMs;
      const novoRespeitarManual = sugestoesSelecionadas.desafixar_manuais
        ? false
        : respeitarHorarioManual;

      if (sugestoesSelecionadas.busca_exaustiva_60s) setTempoMaximoMs(60000);
      if (sugestoesSelecionadas.desafixar_manuais) setRespeitarHorarioManual(false);

      setShowModalDiagnosticoUrania(false);
      await executarSolver({
        maxTimeMs: novoTempo,
        respeitarHorarioManual: novoRespeitarManual,
        customRegrasGerais: novasRegrasGerais,
      });
    } finally {
      setAplicandoSugestoesUrania(false);
    }
  }

  // ── Avaliador em tempo real de viabilidade de troca/movimento ──
  const avaliarDestino = useCallback(
    (turmaId, diaDestino, ordemDestino) => {
      if (!selecao || !resultado) return null;
      if (Number(selecao.turmaId) !== Number(turmaId)) return null;

      const tId = Number(turmaId);
      const dDest = Number(diaDestino);
      const oDest = Number(ordemDestino);
      const profA = Number(selecao.professor_id);
      const nomeProfA = nomesProfessores[profA] || `Prof. ${profA}`;

      // Se for o próprio slot de origem
      if (
        selecao.tipo === "slot" &&
        Number(selecao.dia) === dDest &&
        Number(selecao.ordem) === oDest
      ) {
        return {
          status: "origem",
          label: "Selecionada",
          motivo: "Aula selecionada para movimentação. Clique novamente para cancelar.",
        };
      }

      const gpt = resultado.grade_por_turma || {};
      const gpp = resultado.grade_por_professor || {};
      const slotDestino = gpt[tId]?.[dDest]?.[oDest] || null;

      // 1) Verifica se Prof A tem colisão em OUTRA turma no horário de destino (dDest, oDest)
      const ocupProfAEmDest = gpp[profA]?.[dDest]?.[oDest] || null;
      if (ocupProfAEmDest && Number(ocupProfAEmDest.turma_id) !== tId) {
        const outraTurmaNome =
          nomesTurmas[ocupProfAEmDest.turma_id] || `Turma ${ocupProfAEmDest.turma_id}`;
        return {
          status: "bloqueado",
          label: "Choque",
          resumoCurto: `Em ${outraTurmaNome}`,
          motivo: `🚫 Bloqueado: ${nomeProfA} já está alocado(a) na ${outraTurmaNome} em ${DIAS_CURTO[dDest]} #${oDest}ª aula.`,
        };
      }

      // 2) Verifica disponibilidade de Prof A no destino
      const statusDispoA = dispoIndex.get(`${profA}|${dDest}|${oDest}`);
      if (statusDispoA === "indisponivel") {
        return {
          status: "indisponivel",
          label: "Indisponível",
          resumoCurto: `${nomeProfA.split(" ")[0]} indisp.`,
          motivo: `🚫 Indisponibilidade: ${nomeProfA} marcou indisponibilidade em ${DIAS_CURTO[dDest]} #${oDest}ª aula.`,
        };
      }

      // Caso A: Slot de destino está VAZIO na turma
      if (!slotDestino) {
        if (statusDispoA === "evitar") {
          return {
            status: "aviso",
            label: "Evitar",
            motivo: `🟡 Horário livre, porém marcado como 'Evitar' por ${nomeProfA}. Clique para mover mesmo assim.`,
          };
        }
        return {
          status: "livre",
          label: "Mover cá",
          motivo: `🟢 Mover ${nomesDisciplinas[selecao.disciplina_id] || "aula"} (${nomeProfA}) para ${DIAS_CURTO[dDest]} #${oDest}ª aula.`,
        };
      }

      // Caso B: Slot de destino está OCUPADO por (profB, discB)
      const profB = Number(slotDestino.professor_id);
      const discB = Number(slotDestino.disciplina_id);
      const nomeProfB = nomesProfessores[profB] || `Prof. ${profB}`;
      const nomeDiscB = nomesDisciplinas[discB] || `Disc. ${discB}`;

      // Se estamos alocando uma aula pendente (nao_alocada) em cima de um slot ocupado:
      if (selecao.tipo === "nao_alocada") {
        if (slotDestino.locked) {
          return {
            status: "aviso",
            label: "Fixo 📌",
            ocupanteProfNome: nomeProfB.split(" ")[0],
            motivo: `🟡 Substituir ${nomeDiscB} (${nomeProfB} — fixado manualmente) por esta aula pendente.`,
          };
        }
        return {
          status: "aviso",
          label: "Substituir",
          ocupanteProfNome: nomeProfB.split(" ")[0],
          motivo: `🟡 Colocar esta aula aqui e devolver ${nomeDiscB} (${nomeProfB}) para a lista de pendentes.`,
        };
      }

      // Se estamos trocando 2 slots (dOrig, oOrig) <-> (dDest, oDest):
      const dOrig = Number(selecao.dia);
      const oOrig = Number(selecao.ordem);

      // Verifica se Prof B tem colisão em OUTRA turma no horário de origem (dOrig, oOrig)
      const ocupProfBEmOrig = gpp[profB]?.[dOrig]?.[oOrig] || null;
      if (ocupProfBEmOrig && Number(ocupProfBEmOrig.turma_id) !== tId) {
        const outraTurmaB =
          nomesTurmas[ocupProfBEmOrig.turma_id] || `Turma ${ocupProfBEmOrig.turma_id}`;
        return {
          status: "bloqueado",
          label: "Choque Volta",
          resumoCurto: `${nomeProfB.split(" ")[0]} em ${outraTurmaB}`,
          motivo: `🚫 Bloqueado na troca: ${nomeProfB} (${nomeDiscB}) já está na ${outraTurmaB} em ${DIAS_CURTO[dOrig]} #${oOrig}ª aula.`,
        };
      }

      // Verifica disponibilidade de Prof B no horário de origem (dOrig, oOrig)
      const statusDispoB = dispoIndex.get(`${profB}|${dOrig}|${oOrig}`);
      if (statusDispoB === "indisponivel") {
        return {
          status: "indisponivel",
          label: "Indisp. Volta",
          resumoCurto: `${nomeProfB.split(" ")[0]} indisp.`,
          motivo: `🚫 Indisponibilidade na troca: ${nomeProfB} (${nomeDiscB}) está indisponível em ${DIAS_CURTO[dOrig]} #${oOrig}ª aula.`,
        };
      }

      if (slotDestino.locked) {
        return {
          status: "aviso",
          label: "Fixo 📌",
          ocupanteProfNome: nomeProfB.split(" ")[0],
          motivo: `🟡 ${nomeDiscB} (${nomeProfB}) está fixado manualmente (📌). Clique se desejar trocar mesmo assim.`,
        };
      }

      if (slotDestino.locked_dupla_obrigatoria || selecao.locked_dupla_obrigatoria) {
        return {
          status: "aviso",
          label: "Dupla 🔒",
          ocupanteProfNome: nomeProfB.split(" ")[0],
          motivo: `🟡 Atenção: esta troca desfaz uma Aula Dupla Obrigatória (🔒). Clique se desejar trocar manualmente mesmo assim.`,
        };
      }

      if (statusDispoA === "evitar" || statusDispoB === "evitar") {
        return {
          status: "aviso",
          label: "Evitar",
          ocupanteProfNome: nomeProfB.split(" ")[0],
          motivo: `🟡 Troca sem colisão, mas envolve horário marcado como 'Evitar'. Clique para confirmar a troca.`,
        };
      }

      return {
        status: "livre",
        label: "Trocar ⇄",
        ocupanteProfNome: nomeProfB.split(" ")[0],
        motivo: `🟢 Trocar ${nomesDisciplinas[selecao.disciplina_id] || "aula"} (${nomeProfA}) ⇄ ${nomeDiscB} (${nomeProfB}).`,
      };
    },
    [selecao, resultado, nomesProfessores, nomesTurmas, nomesDisciplinas, dispoIndex]
  );

  // ── Atualiza estado da grade após edição interativa (c/ Undo/Redo) ──
  function atualizarGradePosEdicao(novoGpt, novoGpp, mensagemFeedback, registrarHistorico = true) {
    if (registrarHistorico && resultado?.grade_por_turma) {
      const snapAnterior = {
        gpt: structuredClone
          ? structuredClone(resultado.grade_por_turma)
          : JSON.parse(JSON.stringify(resultado.grade_por_turma)),
        gpp: structuredClone
          ? structuredClone(resultado.grade_por_professor || {})
          : JSON.parse(JSON.stringify(resultado.grade_por_professor || {})),
      };
      setUndoStack((prev) => [...prev.slice(-24), snapAnterior]);
      setRedoStack([]);
    }

    const {
      metrics: novasMetricas,
      nao_alocadas: novasNaoAlocadas,
      divergencias_pares_obrigatorios: novasDivergenciasObrigatorios,
      excessos_fixados: novosExcessosFixados,
      turmas_acima_capacidade: novasTurmasAcimaCapacidade,
    } = recalcularMetricasEDiagnostico(novoGpt, solverPayload, resultado?.metrics);

    const fechouUltimaPendenteAgora =
      (resultado?.metrics?.aulas_nao_alocadas || 0) > 0 &&
      (novasMetricas?.aulas_nao_alocadas || 0) === 0 &&
      (novasMetricas?.aulas_alocadas || 0) > 0 &&
      (novasMetricas?.violacoes_indisponibilidade || 0) === 0;

    setResultado((prev) => ({
      ...prev,
      grade_por_turma: novoGpt,
      grade_por_professor: novoGpp,
      metrics: novasMetricas,
      nao_alocadas: novasNaoAlocadas,
      diagnostico: {
        ...(prev?.diagnostico || {}),
        nao_alocadas_detalhado: novasNaoAlocadas,
        divergencias_pares_obrigatorios: novasDivergenciasObrigatorios || [],
        excessos_fixados: novosExcessosFixados || [],
        turmas_acima_capacidade: novasTurmasAcimaCapacidade || [],
      },
    }));
    setTemAlteracoesNaoSalvas(true);
    if (fechouUltimaPendenteAgora) {
      if (solverPayload) {
        try {
          const optManual100 = otimizarQualidadeDocentePos100Local(
            {
              ...solverPayload,
              _nomes_professores: nomesProfessores,
              _nomes_turmas: nomesTurmas,
              _nomes_disciplinas: nomesDisciplinas,
            },
            {
              grade_por_turma: novoGpt,
              grade_por_professor: novoGpp,
              metrics: novasMetricas,
            }
          );
          setResultado((prev) => (prev ? { ...prev, otimizacao_docente_pos100: optManual100 } : prev));
        } catch {}
      }
      setShowModalSucesso100(true);
      if (somSucessoAtivo) {
        tocarFanfarraSucesso100();
      }
    }
    if (mensagemFeedback) {
      setMsgAcao(mensagemFeedback);
      setTimeout(() => setMsgAcao(""), 4500);
    }
  }

  function desfazerEdicao() {
    if (!resultado || undoStack.length === 0) return;
    const ultimo = undoStack[undoStack.length - 1];
    const atualSnap = {
      gpt: structuredClone
        ? structuredClone(resultado.grade_por_turma || {})
        : JSON.parse(JSON.stringify(resultado.grade_por_turma || {})),
      gpp: structuredClone
        ? structuredClone(resultado.grade_por_professor || {})
        : JSON.parse(JSON.stringify(resultado.grade_por_professor || {})),
    };
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev.slice(-24), atualSnap]);
    setSelecao(null);
    atualizarGradePosEdicao(ultimo.gpt, ultimo.gpp, "↩️ Última alteração desfeita.", false);
  }

  function refazerEdicao() {
    if (!resultado || redoStack.length === 0) return;
    const proximo = redoStack[redoStack.length - 1];
    const atualSnap = {
      gpt: structuredClone
        ? structuredClone(resultado.grade_por_turma || {})
        : JSON.parse(JSON.stringify(resultado.grade_por_turma || {})),
      gpp: structuredClone
        ? structuredClone(resultado.grade_por_professor || {})
        : JSON.parse(JSON.stringify(resultado.grade_por_professor || {})),
    };
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev.slice(-24), atualSnap]);
    setSelecao(null);
    atualizarGradePosEdicao(proximo.gpt, proximo.gpp, "↪️ Alteração refeita.", false);
  }

  useEffect(() => {
    const onUndoRedoKey = (e) => {
      const tag = String(e.target?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        if (undoStack.length > 0 && !rodando) {
          e.preventDefault();
          desfazerEdicao();
        }
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "z")
      ) {
        if (redoStack.length > 0 && !rodando) {
          e.preventDefault();
          refazerEdicao();
        }
      }
    };
    window.addEventListener("keydown", onUndoRedoKey);
    return () => window.removeEventListener("keydown", onUndoRedoKey);
  });

  // ── Clique em qualquer célula da grade (Turma ou Professor) ───
  function handleCellClick({ turmaId, dia, ordem, slot }) {
    if (!resultado) return;
    const tId = Number(turmaId);
    const dNum = Number(dia);
    const oNum = Number(ordem);

    // 1) Se não há seleção ativa (ou clicou em outra turma diferente da selecionada):
    if (!selecao || Number(selecao.turmaId) !== tId) {
      if (!slot) return; // clicar em célula vazia sem seleção não faz nada
      setSelecao({
        tipo: "slot",
        turmaId: tId,
        dia: dNum,
        ordem: oNum,
        disciplina_id: Number(slot.disciplina_id),
        professor_id: Number(slot.professor_id),
        locked: Boolean(slot.locked),
        locked_dupla_obrigatoria: Boolean(slot.locked_dupla_obrigatoria),
      });
      return;
    }

    // 2) Se clicou no próprio slot de origem, cancela a seleção
    if (
      selecao.tipo === "slot" &&
      Number(selecao.dia) === dNum &&
      Number(selecao.ordem) === oNum
    ) {
      setSelecao(null);
      return;
    }

    // 3) Avalia a viabilidade do destino clicado
    const aval = avaliarDestino(tId, dNum, oNum);
    if (!aval) return;

    if (aval.status === "bloqueado" || aval.status === "indisponivel") {
      setMsgAcao(aval.motivo || "⚠️ Movimento bloqueado por conflito de horário.");
      setTimeout(() => setMsgAcao(""), 5000);
      return;
    }

    // 4) Executa a movimentação ou troca!
    const novoGpt = structuredClone
      ? structuredClone(resultado.grade_por_turma || {})
      : JSON.parse(JSON.stringify(resultado.grade_por_turma || {}));
    const novoGpp = structuredClone
      ? structuredClone(resultado.grade_por_professor || {})
      : JSON.parse(JSON.stringify(resultado.grade_por_professor || {}));

    const ensure = (obj, k1, k2) => {
      if (!obj[k1]) obj[k1] = {};
      if (!obj[k1][k2]) obj[k1][k2] = {};
    };

    const profA = Number(selecao.professor_id);
    const discA = Number(selecao.disciplina_id);
    const slotDest = novoGpt[tId]?.[dNum]?.[oNum] || null;

    if (selecao.tipo === "nao_alocada") {
      // Se havia aula no destino, limpa do professor B
      if (slotDest && slotDest.professor_id) {
        const profB = Number(slotDest.professor_id);
        if (novoGpp[profB]?.[dNum]) novoGpp[profB][dNum][oNum] = null;
      }
      ensure(novoGpt, tId, dNum);
      ensure(novoGpp, profA, dNum);
      novoGpt[tId][dNum][oNum] = {
        disciplina_id: discA,
        professor_id: profA,
        locked: false,
        origem: "manual",
      };
      novoGpp[profA][dNum][oNum] = {
        turma_id: tId,
        disciplina_id: discA,
        locked: false,
        origem: "manual",
      };

      setSelecao(null);
      atualizarGradePosEdicao(
        novoGpt,
        novoGpp,
        `✅ Aula de ${nomesDisciplinas[discA] || "disciplina"} alocada em ${DIAS_CURTO[dNum]} #${oNum}ª aula! Clique em 📋 Salvar Rascunho para gravar.`
      );
      return;
    }

    // Caso padrão: troca ou movimento entre (dOrig, oOrig) e (dNum, oNum) na mesma turma
    const dOrig = Number(selecao.dia);
    const oOrig = Number(selecao.ordem);
    const slotOrig = novoGpt[tId]?.[dOrig]?.[oOrig] || {
      disciplina_id: discA,
      professor_id: profA,
      locked: Boolean(selecao.locked),
    };

    // Limpa origem
    if (novoGpt[tId]?.[dOrig]) novoGpt[tId][dOrig][oOrig] = null;
    if (novoGpp[profA]?.[dOrig]) novoGpp[profA][dOrig][oOrig] = null;

    if (slotDest && slotDest.professor_id) {
      const profB = Number(slotDest.professor_id);
      const discB = Number(slotDest.disciplina_id);

      // Limpa destino de Prof B
      if (novoGpp[profB]?.[dNum]) novoGpp[profB][dNum][oNum] = null;

      // Coloca B na origem
      ensure(novoGpt, tId, dOrig);
      ensure(novoGpp, profB, dOrig);
      novoGpt[tId][dOrig][oOrig] = {
        disciplina_id: discB,
        professor_id: profB,
        locked: Boolean(slotDest.locked),
        origem: slotDest.origem || "solver",
      };
      novoGpp[profB][dOrig][oOrig] = {
        turma_id: tId,
        disciplina_id: discB,
        locked: Boolean(slotDest.locked),
        origem: slotDest.origem || "solver",
      };
    }

    // Coloca A no destino
    ensure(novoGpt, tId, dNum);
    ensure(novoGpp, profA, dNum);
    novoGpt[tId][dNum][oNum] = {
      disciplina_id: discA,
      professor_id: profA,
      locked: Boolean(slotOrig.locked),
      origem: slotOrig.origem || "solver",
    };
    novoGpp[profA][dNum][oNum] = {
      turma_id: tId,
      disciplina_id: discA,
      locked: Boolean(slotOrig.locked),
      origem: slotOrig.origem || "solver",
    };

    setSelecao(null);
    atualizarGradePosEdicao(
      novoGpt,
      novoGpp,
      slotDest
        ? `✅ Troca realizada (${DIAS_CURTO[dOrig]} #${oOrig} ⇄ ${DIAS_CURTO[dNum]} #${oNum})! Clique em 📋 Salvar Rascunho para gravar.`
        : `✅ Aula movida para ${DIAS_CURTO[dNum]} #${oNum}ª aula! Clique em 📋 Salvar Rascunho para gravar.`
    );
  }

  // ── Fixar / Desafixar (📌) um horário diretamente na grade ─────
  function handleToggleLock({ turmaId, dia, ordem, slot }) {
    if (!resultado || !slot) return;
    const tId = Number(turmaId);
    const dNum = Number(dia);
    const oNum = Number(ordem);
    const pId = Number(slot.professor_id);
    const novoLocked = !slot.locked;

    const novoGpt = structuredClone
      ? structuredClone(resultado.grade_por_turma || {})
      : JSON.parse(JSON.stringify(resultado.grade_por_turma || {}));
    const novoGpp = structuredClone
      ? structuredClone(resultado.grade_por_professor || {})
      : JSON.parse(JSON.stringify(resultado.grade_por_professor || {}));

    if (novoGpt[tId]?.[dNum]?.[oNum]) {
      novoGpt[tId][dNum][oNum].locked = novoLocked;
      novoGpt[tId][dNum][oNum].origem = novoLocked ? "manual" : "solver";
    }
    if (novoGpp[pId]?.[dNum]?.[oNum]) {
      novoGpp[pId][dNum][oNum].locked = novoLocked;
      novoGpp[pId][dNum][oNum].origem = novoLocked ? "manual" : "solver";
    }

    if (
      selecao &&
      selecao.tipo === "slot" &&
      Number(selecao.turmaId) === tId &&
      Number(selecao.dia) === dNum &&
      Number(selecao.ordem) === oNum
    ) {
      setSelecao((prev) => (prev ? { ...prev, locked: novoLocked } : null));
    }

    atualizarGradePosEdicao(
      novoGpt,
      novoGpp,
      novoLocked
        ? `📌 Aula fixada em ${DIAS_CURTO[dNum]} #${oNum}ª aula! O solver não moverá este horário.`
        : `🔓 Aula desafixada em ${DIAS_CURTO[dNum]} #${oNum}ª aula.`
    );
  }

  // ── Remover aula selecionada do slot (esvaziar horário) ───────
  function removerAulaSelecionada() {
    if (!resultado || !selecao || selecao.tipo !== "slot") return;
    const tId = Number(selecao.turmaId);
    const dNum = Number(selecao.dia);
    const oNum = Number(selecao.ordem);
    const pId = Number(selecao.professor_id);

    const novoGpt = structuredClone
      ? structuredClone(resultado.grade_por_turma || {})
      : JSON.parse(JSON.stringify(resultado.grade_por_turma || {}));
    const novoGpp = structuredClone
      ? structuredClone(resultado.grade_por_professor || {})
      : JSON.parse(JSON.stringify(resultado.grade_por_professor || {}));

    if (novoGpt[tId]?.[dNum]) novoGpt[tId][dNum][oNum] = null;
    if (novoGpp[pId]?.[dNum]) novoGpp[pId][dNum][oNum] = null;

    setSelecao(null);
    atualizarGradePosEdicao(
      novoGpt,
      novoGpp,
      `🗑️ Horário ${DIAS_CURTO[dNum]} #${oNum}ª aula esvaziado.`
    );
  }

  // ── Iniciar alocação de uma aula pendente (da lista de não-alocadas) ──
  function iniciarAlocacaoPendente(na) {
    setViewMode("turma");
    setSelecao({
      tipo: "nao_alocada",
      turmaId: Number(na.turma_id),
      disciplina_id: Number(na.disciplina_id),
      professor_id: Number(na.professor_id),
    });
    setTimeout(() => {
      const el = document.getElementById(`card-turma-${na.turma_id}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
  }

  // ── Extrai array de slots da grade em tela ───────────────────
  function extrairSlotsDaGradeAtual() {
    const slots = [];
    const gpt = resultado?.grade_por_turma || {};
    for (const [turmaId, porDia] of Object.entries(gpt)) {
      for (const [dia, porOrdem] of Object.entries(porDia || {})) {
        for (const [ordem, cell] of Object.entries(porOrdem || {})) {
          if (cell && cell.professor_id && cell.disciplina_id) {
            slots.push({
              turma_id:      Number(turmaId),
              dia:           Number(dia),
              ordem:         Number(ordem),
              dia_semana:    Number(dia),
              periodo_ordem: Number(ordem),
              professor_id:  Number(cell.professor_id),
              disciplina_id: Number(cell.disciplina_id),
              locked:        Boolean(cell.locked),
              origem:        cell.locked ? "manual" : "solver",
            });
          }
        }
      }
    }
    return slots;
  }

  // ── Salvar rascunho ──────────────────────────────────────────
  async function salvarRascunho() {
    if (!resultado) return;
    setSalvando(true);
    setMsgAcao("");
    try {
      const slots = extrairSlotsDaGradeAtual();
      await api.post("/api/grade/rascunho", {
        turno: turno.toLowerCase(),
        ano_letivo: vigencia.ano_letivo,
        turma_ids: turmas.map(t => t.id),
        slots,
      });
      setTemAlteracoesNaoSalvas(false);
      setVersaoAnteriorProtegida(null);
      setResultado((prev) => (prev ? { ...prev, origem_carregamento: "rascunho" } : prev));
      setPaywallMsg("");
      setMsgAcao("✅ Rascunho salvo com sucesso!");
    } catch (e) {
      if (e?.response?.status === 402) {
        setPaywallMsg(
          e?.response?.data?.message ||
            e?.response?.data?.error ||
            "Sua assinatura do Educa Horários está pendente ou vencida. Regularize para salvar alterações."
        );
      } else {
        setMsgAcao(`⚠️ Erro ao salvar rascunho: ${e?.response?.data?.error || "tente novamente"}`);
      }
    } finally {
      setSalvando(false);
      setTimeout(() => setMsgAcao(""), 4000);
    }
  }

  // ── Publicar grade (salva rascunho atual automaticamente antes de promover) ──
  function publicarGrade() {
    setShowModalPublicar(true);
  }

  async function executarPublicacao() {
    setShowModalPublicar(false);
    setPublicando(true);
    setMsgAcao("");
    try {
      // 1) Garante que a grade em tela está salva no rascunho antes de publicar
      const slots = extrairSlotsDaGradeAtual();
      if (slots.length > 0) {
        await api.post("/api/grade/rascunho", {
          turno: turno.toLowerCase(),
          turma_ids: turmas.map(t => t.id),
          slots,
        });
      }
      // 2) Promove o rascunho para publicado
      await api.post("/api/grade/publicar", {
        turno: turno.toLowerCase(),
        ano_letivo: vigencia.ano_letivo,
        descricao: `Grade ${turno} (${vigencia.ano_letivo}) — publicada em ${new Date().toLocaleDateString("pt-BR")}`,
      });
      setTemAlteracoesNaoSalvas(false);
      setVersaoAnteriorProtegida(null);
      setResultado((prev) => (prev ? { ...prev, origem_carregamento: "publicado" } : prev));
      setPaywallMsg("");
      setMsgAcao("🎉 Grade publicada com sucesso!");
    } catch (e) {
      if (e?.response?.status === 402) {
        setPaywallMsg(
          e?.response?.data?.message ||
            e?.response?.data?.error ||
            "Ative sua assinatura anual do Educa Horários para liberar a Publicação Oficial e a Exportação limpa em PDF/Excel."
        );
      } else {
        setMsgAcao(`⚠️ ${e?.response?.data?.error || "Erro ao publicar a grade."}`);
      }
    } finally {
      setPublicando(false);
      setTimeout(() => setMsgAcao(""), 5000);
    }
  }

  // ── ETAPA 4: Salvar a grade atualmente em tela diretamente em Cenário A, B, C ou Extra ──
  function abrirModalSalvarCenarioRapido() {
    setFormCenario({
      codigo_cenario: "A",
      nome: `Cenário A — ${turno.charAt(0).toUpperCase() + turno.slice(1)}`,
      descricao: "",
      favorito: false,
    });
    setShowModalSalvarCenario(true);
  }

  async function executarSalvarCenarioRapido(e) {
    e?.preventDefault?.();
    if (!resultado) return;
    setSalvandoCenario(true);
    try {
      const slots = extrairSlotsDaGradeAtual();
      const { data } = await api.post("/api/grade/cenarios", {
        turno: turno.toLowerCase(),
        ano_letivo: vigencia.ano_letivo,
        semestre: vigencia.semestre_atual,
        codigo_cenario: formCenario.codigo_cenario === "CUSTOM" ? null : formCenario.codigo_cenario,
        nome: formCenario.nome,
        descricao: formCenario.descricao || null,
        favorito: Boolean(formCenario.favorito),
        origem_dados: "slots_tela",
        slots,
        sobrescrever_codigo: true,
      });
      setShowModalSalvarCenario(false);
      setMsgAcao(
        `✅ "${data.nome}" salvo com Score Pedagógico ${data.score_qualidade}/100! Compare na aba Cenários & Substituições.`
      );
      setTimeout(() => setMsgAcao(""), 6000);
    } catch (err) {
      setMsgAcao(`⚠️ ${err?.response?.data?.error || "Falha ao salvar cenário."}`);
      setTimeout(() => setMsgAcao(""), 5000);
    } finally {
      setSalvandoCenario(false);
    }
  }

  // ── Métricas extraídas ───────────────────────────────────────
  const metrics = resultado?.metrics || {};
  const diag = resultado?.diagnostico || {};
  const naoAlocLista =
    diag.nao_alocadas_detalhado ||
    diag.nao_alocadas ||
    resultado?.nao_alocadas ||
    [];
  const naoAloc = metrics.aulas_nao_alocadas ?? naoAlocLista.length;
  const coberturaVal = metrics.cobertura_percentual ?? metrics.cobertura ?? 0;
  const aulasFixas = metrics.aulas_fixas_manuais ?? resultado?.payload_summary?.slots_fixos_count ?? 0;
  const telemetry = resultado?.solver_telemetry || null;

  const diasPadrao =
    Array.isArray(solverPayload?.dias_semana) && solverPayload.dias_semana.length > 0
      ? solverPayload.dias_semana.map(Number)
      : [1, 2, 3, 4, 5];
  const periodosPadrao = Number(solverPayload?.periodos_por_dia) || 6;
  const capacidadeTurnoSlots = diasPadrao.length * periodosPadrao;

  const turnoKeyRender = String(turno || "matutino").toLowerCase();
  const rgRender = solverPayload?.config_pedagogica?.regras_gerais || config?.regras_gerais || {};
  const govAposRender = Number(
    solverPayload?.intervalos_por_turno?.[turnoKeyRender]?.apos_periodo ??
      rgRender?._intervalos_governanca?.[turnoKeyRender]?.apos_periodo ??
      0
  );
  const cfgAposRender =
    rgRender?.recreio_apos_periodo?.[turnoKeyRender] !== undefined
      ? Number(rgRender.recreio_apos_periodo[turnoKeyRender])
      : null;
  const recreioModalRef =
    govAposRender > 0 && govAposRender < periodosPadrao
      ? govAposRender
      : cfgAposRender !== null && cfgAposRender >= 0 && cfgAposRender < periodosPadrao
      ? turnoKeyRender.includes("noturno") && cfgAposRender === 2 && periodosPadrao >= 5
        ? 3
        : cfgAposRender
      : turnoKeyRender.includes("noturno")
      ? periodosPadrao >= 5 ? 3 : 2
      : 3;

  const turmasAcimaCapacidadeLista = Array.isArray(diag.turmas_acima_capacidade)
    ? diag.turmas_acima_capacidade
    : [];
  const excessosFixadosLista = Array.isArray(diag.excessos_fixados)
    ? diag.excessos_fixados
    : [];
  const temExcessoFisicoOuManual =
    turmasAcimaCapacidadeLista.length > 0 || excessosFixadosLista.length > 0;

  const MOTIVO_NAO_ALOCADA_LABELS = {
    SEM_SLOT_LIVRE_TURMA: "Turma já está com 100% dos horários do turno ocupados",
    COLISAO_PROFESSOR: "Professor ocupado em outra turma nos horários vagos desta turma (grade 30/30 no limite)",
    INDISPONIBILIDADE_PROFESSOR: "Professor marcou Excluir na Disponibilidade nos horários vagos desta turma",
    SEM_DISPONIBILIDADE_PROFESSOR: "Professor sem disponibilidade compatível nos horários vagos",
    RESTRICAO_INTERTURNO_CPF: "Professor em outro turno ou em descanso de interjornada (CPF)",
    SEM_SALA_DISPONIVEL: "Capacidade máxima da Sala/Quadra/Laboratório atingida nos horários livres",
    CONFLITO_BLOCO_SIMULTANEO: "Sem horário comum simultâneo livre entre todas as turmas/professores do bloco",
    BLOQUEIO_AULAS_SEPARADAS_DIA: "Turma e professor livres, mas bloqueado pela regra de proibir aulas separadas no mesmo dia",
    LIMITE_MAX_AULAS_DIA: "Turma e professor livres, mas atingiu o limite máximo de aulas da mesma disciplina no dia",
    BLOQUEIO_DUPLA_RECREIO: "Turma e professor livres, mas bloqueado para não cortar aula dupla no recreio",
    IMPOSSIVEL_DUPLA_OBRIGATORIA_PROFESSOR: "Professor com Aula Dupla Obrigatória (🔒) sem janela livre de 2 aulas seguidas compatível com a turma",
    IMPOSSIVEL_DUPLA_OBRIGATORIA_SEM_RECREIO: "Professor com Aula Dupla Obrigatória (🔒) bloqueado pelo intervalo — autorize dupla no intervalo para este professor ou mude para Prioridade (⭐)",
    DISCIPLINA_EXCLUDENTE_DIA: "Bloqueado por par de disciplinas excludentes no mesmo dia",
    LIMITE_DIARIO_DISCIPLINA: "Limite máximo diário da disciplina atingido",
    LIMITE_CONSECUTIVAS: "Limite de aulas consecutivas atingido",
  };

  // ── Render ───────────────────────────────────────────────────
  return (
    <div style={{
      fontFamily: "'Montserrat', sans-serif",
      display: "flex", flexDirection: "column", flex: 1, minHeight: 0,
      overflowY: "auto", position: "relative",
    }}>
      {/* ── Barra superior ── */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "14px 24px", borderBottom: "1px solid #e2e8f0",
        background: "#fff", flexWrap: "wrap", gap: 12,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 22 }}>⚡</span>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, color: "#1e3a5f" }}>
                Gerar Horário
              </h2>
              {!modoGuiado && <BadgeVigenciaHorario config={config} variant="inline" showSubtext={false} />}
              {resultado && !rodando && (
                <span style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: "3px 10px",
                  borderRadius: 999,
                  background: temAlteracoesNaoSalvas
                    ? "#fef3c7"
                    : resultado.origem_carregamento === "publicado"
                      ? "#dcfce7"
                      : "#e0f2fe",
                  color: temAlteracoesNaoSalvas
                    ? "#b45309"
                    : resultado.origem_carregamento === "publicado"
                      ? "#15803d"
                      : "#0369a1",
                  border: `1px solid ${
                    temAlteracoesNaoSalvas
                      ? "#fcd34d"
                      : resultado.origem_carregamento === "publicado"
                        ? "#86efac"
                        : "#bae6fd"
                  }`,
                }}>
                  {temAlteracoesNaoSalvas
                    ? "✨ Alterações não salvas"
                    : resultado.origem_carregamento === "publicado"
                      ? `🌐 Grade Publicada${resultado.meta_persistencia?.version ? ` (v${resultado.meta_persistencia.version})` : ""}`
                      : "📝 Rascunho Salvo"}
                </span>
              )}
            </div>
            <span style={{ fontSize: 11, color: "#64748b", fontWeight: 500 }}>
              Motor Solver 2.0 • Clique em qualquer aula da grade para mover ou trocar horários
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {/* Checkbox: Respeitar Horário Manual */}
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 12px",
              borderRadius: 8,
              border: `1px solid ${respeitarHorarioManual ? "#bfdbfe" : "#e2e8f0"}`,
              background: respeitarHorarioManual ? "#eff6ff" : "#f8fafc",
              color: respeitarHorarioManual ? "#1e40af" : "#64748b",
              fontSize: 12,
              fontWeight: 600,
              cursor: rodando ? "not-allowed" : "pointer",
              userSelect: "none",
            }}
            title="Mantém intactas as aulas fixadas (📌) e gera apenas as aulas restantes"
          >
            <input
              type="checkbox"
              checked={respeitarHorarioManual}
              disabled={rodando}
              onChange={(e) => setRespeitarHorarioManual(e.target.checked)}
              style={{ accentColor: "#2563eb", cursor: "pointer" }}
            />
            📌 Respeitar Aulas Fixas
          </label>

          {/* Seletor de Tempo Limite do Motor */}
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: "#64748b" }}>⏱️ Busca:</span>
            <select
              value={tempoMaximoMs}
              disabled={rodando}
              onChange={(e) => setTempoMaximoMs(Number(e.target.value))}
              style={{
                padding: "7px 10px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: "#fff",
                color: "#1e293b",
                fontSize: 12,
                fontWeight: 600,
                cursor: rodando ? "not-allowed" : "pointer",
              }}
            >
              <option value={15000}>15s (Rápido)</option>
              <option value={30000}>30s (Profundo)</option>
              <option value={60000}>60s (Exaustivo Máximo)</option>
            </select>
          </div>

          {/* Seletor de turno (exibido apenas fora do modo guiado) */}
          {!modoGuiado && (
            <div style={{ display: "flex", gap: 0, borderRadius: 8, overflow: "hidden", border: "1px solid #e2e8f0" }}>
              {turnos.map(t => (
                <button
                  key={t}
                  disabled={rodando}
                  onClick={() => setTurno(t)}
                  style={{
                    padding: "8px 16px", border: "none", cursor: rodando ? "not-allowed" : "pointer",
                    background: turno === t ? "#2563eb" : "#fff",
                    color:      turno === t ? "#fff"    : "#64748b",
                    fontWeight: 700, fontSize: 12, textTransform: "uppercase",
                    letterSpacing: 0.5, transition: "all 0.18s",
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          {/* Botão principal: Gerar / Recalcular */}
          <button
            onClick={solicitarGeracaoHorario}
            disabled={rodando || carregandoInicial || turmas.length === 0}
            style={{
              padding: "9px 18px", borderRadius: 8, border: "none",
              background: rodando ? "#93c5fd" : "#2563eb",
              color: "#fff", fontWeight: 700, fontSize: 13,
              cursor: (rodando || turmas.length === 0) ? "not-allowed" : "pointer",
              transition: "all 0.18s",
              display: "flex", alignItems: "center", gap: 8,
            }}
          >
            {rodando ? (
              <>
                <span style={{ display: "inline-block", animation: "spin 1s linear infinite" }}>⚙️</span>
                Gerando…
              </>
            ) : resultado ? "⚡ Gerar Novamente" : "⚡ Gerar Horário"}
          </button>

          {versaoAnteriorProtegida && !rodando && (
            <button
              type="button"
              onClick={restaurarVersaoAnteriorProtegida}
              title={`Voltar em 1 clique para a versão 100% salva às ${versaoAnteriorProtegida.horarioLabel}`}
              style={{
                padding: "9px 14px",
                borderRadius: 8,
                border: "1.5px solid #16a34a",
                background: "#f0fdf4",
                color: "#15803d",
                fontWeight: 800,
                fontSize: 12.5,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 6,
                boxShadow: "0 2px 8px rgba(22, 163, 74, 0.14)",
              }}
            >
              ⏪ Voltar Versão Anterior (100%)
            </button>
          )}

          {/* Ações pós-geração */}
          {resultado && !rodando && (
            <>
              {/* Desfazer / Refazer (Ctrl+Z / Ctrl+Y) */}
              <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", border: "1px solid #cbd5e1" }}>
                <button
                  type="button"
                  onClick={desfazerEdicao}
                  disabled={undoStack.length === 0}
                  title={`Desfazer última edição manual (Ctrl+Z) — ${undoStack.length} passo(s)`}
                  style={{
                    padding: "8px 10px",
                    border: "none",
                    borderRight: "1px solid #cbd5e1",
                    background: undoStack.length > 0 ? "#fff" : "#f8fafc",
                    color: undoStack.length > 0 ? "#1e293b" : "#cbd5e1",
                    fontWeight: 800,
                    fontSize: 12.5,
                    cursor: undoStack.length > 0 ? "pointer" : "not-allowed",
                  }}
                >
                  ↩️
                </button>
                <button
                  type="button"
                  onClick={refazerEdicao}
                  disabled={redoStack.length === 0}
                  title={`Refazer edição manual (Ctrl+Y) — ${redoStack.length} passo(s)`}
                  style={{
                    padding: "8px 10px",
                    border: "none",
                    background: redoStack.length > 0 ? "#fff" : "#f8fafc",
                    color: redoStack.length > 0 ? "#1e293b" : "#cbd5e1",
                    fontWeight: 800,
                    fontSize: 12.5,
                    cursor: redoStack.length > 0 ? "pointer" : "not-allowed",
                  }}
                >
                  ↪️
                </button>
              </div>

              <button
                type="button"
                onClick={abrirModalSalvarCenarioRapido}
                style={{
                  padding: "9px 13px",
                  borderRadius: 8,
                  border: "1px solid #6d28d9",
                  background: "#f5f3ff",
                  color: "#5b21b6",
                  fontWeight: 700,
                  fontSize: 12.5,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                }}
                title="Salvar esta proposta em Cenário A, B ou C sem sobrescrever o horário oficial"
              >
                🗂️ Cenário A/B/C
              </button>

              {typeof onIrParaCenarios === "function" && (
                <button
                  type="button"
                  onClick={() => onIrParaCenarios("comparar", turno)}
                  style={{
                    padding: "9px 13px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    background: "#fff",
                    color: "#334155",
                    fontWeight: 700,
                    fontSize: 12.5,
                    cursor: "pointer",
                  }}
                  title="Abrir Painel Comparativo de Qualidade Pedagógica e Substituições"
                >
                  ⚖️ Comparar
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowModalExportar(true)}
                style={{
                  padding: "9px 15px",
                  borderRadius: 8,
                  border: "1px solid #334155",
                  background: "#f8fafc",
                  color: "#1e293b",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                  transition: "all 0.18s",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
                title="Imprimir ou exportar PDF (Quadro Geral do Turno, Por Turma ou Por Professor)"
              >
                🖨️ Imprimir / PDF
              </button>
              <button
                onClick={salvarRascunho}
                disabled={salvando || publicando}
                style={{
                  padding: "9px 16px",
                  borderRadius: 8,
                  border: temAlteracoesNaoSalvas ? "2px solid #0284c7" : "1px solid #0284c7",
                  background: temAlteracoesNaoSalvas ? "#e0f2fe" : "#f0f9ff",
                  color: "#0369a1",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                  transition: "all 0.18s",
                  boxShadow: temAlteracoesNaoSalvas ? "0 0 0 3px rgba(2,132,199,0.15)" : "none",
                }}
              >
                {salvando ? "Salvando…" : "📋 Salvar Rascunho"}
              </button>
              <button onClick={publicarGrade} disabled={salvando || publicando} style={{
                padding: "9px 16px", borderRadius: 8, border: "none",
                background: "#16a34a", color: "#fff", fontWeight: 700, fontSize: 13,
                cursor: "pointer", transition: "all 0.18s",
              }}>
                {publicando ? "Publicando…" : "🌐 Publicar Grade"}
              </button>
            </>
          )}
        </div>

        {paywallMsg && (
          <div style={{
            width: "100%",
            padding: "12px 16px",
            borderRadius: 10,
            background: "linear-gradient(90deg, #eef2ff, #f5f3ff)",
            border: "1.5px solid #818cf8",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: "#312e81" }}>
              🔒 {paywallMsg}
            </div>
            <button
              type="button"
              onClick={() => navigate("/horarios/assinatura")}
              style={{
                padding: "7px 16px",
                borderRadius: 8,
                border: "none",
                background: "#4f46e5",
                color: "#fff",
                fontWeight: 700,
                fontSize: 12.5,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              💳 Ver Planos & Ativar Agora
            </button>
          </div>
        )}

        {msgAcao && (
          <div style={{
            width: "100%",
            padding: "8px 14px",
            borderRadius: 8,
            background: msgAcao.startsWith("✅") || msgAcao.startsWith("🎉") || msgAcao.startsWith("📌")
              ? "#f0fdf4"
              : "#fffbeb",
            border: `1px solid ${
              msgAcao.startsWith("✅") || msgAcao.startsWith("🎉") || msgAcao.startsWith("📌")
                ? "#bbf7d0"
                : "#fde68a"
            }`,
            textAlign: "center",
            fontSize: 13,
            fontWeight: 600,
            color: msgAcao.startsWith("✅") || msgAcao.startsWith("🎉") || msgAcao.startsWith("📌")
              ? "#15803d"
              : "#b45309",
          }}>
            {msgAcao}
          </div>
        )}
      </div>

      {/* ── Barra Flutuante de Edição Interativa (quando uma aula está selecionada) ── */}
      {selecao && !rodando && (
        <div style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          background: "linear-gradient(90deg, #1e3a8a, #1d4ed8)",
          color: "#fff",
          padding: "10px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          boxShadow: "0 4px 12px rgba(15, 23, 42, 0.22)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span style={{
              background: "rgba(255,255,255,0.2)",
              padding: "4px 10px",
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 800,
            }}>
              {selecao.tipo === "nao_alocada" ? "🎯 ALOCANDO PENDENTE" : "🔄 MODO TROCA / MOVER"}
            </span>
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              <strong>{nomesDisciplinas[selecao.disciplina_id] || `Disc ${selecao.disciplina_id}`}</strong>
              {" • "}
              {nomesProfessores[selecao.professor_id] || `Prof ${selecao.professor_id}`}
              {" • "}
              <span style={{ opacity: 0.9 }}>
                {nomesTurmas[selecao.turmaId] || `Turma ${selecao.turmaId}`}
                {selecao.tipo === "slot" ? ` (${DIAS_LABEL[selecao.dia]} — ${selecao.ordem}ª aula)` : ""}
              </span>
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11, opacity: 0.9, marginRight: 4 }}>
              Clique em um slot <strong>🟢 Verde</strong> (livre/troca válida) ou <strong>🟡 Amarelo</strong>:
            </span>

            {selecao.tipo === "slot" && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    handleToggleLock({
                      turmaId: selecao.turmaId,
                      dia: selecao.dia,
                      ordem: selecao.ordem,
                      slot: {
                        disciplina_id: selecao.disciplina_id,
                        professor_id: selecao.professor_id,
                        locked: selecao.locked,
                      },
                    })
                  }
                  style={{
                    padding: "5px 12px",
                    borderRadius: 6,
                    border: "1px solid rgba(255,255,255,0.35)",
                    background: "rgba(255,255,255,0.15)",
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {selecao.locked ? "🔓 Desafixar" : "📌 Fixar Horário"}
                </button>
                <button
                  type="button"
                  onClick={removerAulaSelecionada}
                  style={{
                    padding: "5px 12px",
                    borderRadius: 6,
                    border: "1px solid rgba(252,165,165,0.5)",
                    background: "rgba(239,68,68,0.25)",
                    color: "#fee2e2",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  🗑️ Esvaziar Slot
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setSelecao(null)}
              style={{
                padding: "5px 12px",
                borderRadius: 6,
                border: "none",
                background: "#fff",
                color: "#1e3a8a",
                fontSize: 12,
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ✖ Cancelar (ESC)
            </button>
          </div>
        </div>
      )}

      {/* ── Conteúdo ── */}
      <div style={{ flex: 1, padding: "24px 24px 40px", overflowY: "auto" }}>

        {/* Estado inicial (quando ainda não há rascunho nem publicado no banco) */}
        {!resultado && !rodando && !erroSolver && (
          <div style={{
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
            minHeight: 340, textAlign: "center", color: "#94a3b8",
          }}>
            <div style={{ fontSize: 64, marginBottom: 20 }}>⚡</div>
            <h3 style={{ color: "#1e3a5f", fontSize: 22, marginBottom: 8, fontWeight: 700 }}>
              Motor de Geração de Horários 2.0
            </h3>
            <p style={{ color: "#64748b", fontSize: 14, maxWidth: 480, lineHeight: 1.6 }}>
              {carregandoInicial
                ? "Verificando turmas e horários salvos para este turno…"
                : turmas.length === 0
                  ? "Nenhuma turma encontrada para o turno selecionado."
                  : `${turmas.length} turmas prontas para o turno ${turno}. Clique em ⚡ Gerar Horário para calcular a grade usando Cadeias de Kempe e Busca Tabu.`}
            </p>
            {turmas.length > 0 && !carregandoInicial && (
              <button onClick={executarSolver} style={{
                marginTop: 24, padding: "12px 32px", borderRadius: 10, border: "none",
                background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
                color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer",
                boxShadow: "0 4px 15px rgba(37,99,235,0.4)",
              }}>
                ⚡ Gerar Horário — {turno}
              </button>
            )}
          </div>
        )}

        {/* Painel de Telemetria em Tempo Real (Web Worker) */}
        {rodando && (
          <div style={{
            maxWidth: 640,
            margin: "24px auto",
            background: "#fff",
            border: "1px solid #cbd5e1",
            borderRadius: 16,
            padding: "28px 32px",
            boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.08)",
            textAlign: "center",
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 24, flexWrap: "wrap", marginBottom: 20 }}>
              <CoberturaGauge cobertura={progressoSolver?.cobertura || 0} />

              <div style={{ textAlign: "left", flex: 1, minWidth: 240 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <span style={{
                    display: "inline-block", width: 10, height: 10, borderRadius: "50%",
                    background: "#2563eb", animation: "pulseDot 1s ease-in-out infinite",
                  }} />
                  <span style={{ fontSize: 16, fontWeight: 800, color: "#1e3a5f" }}>
                    Otimizando Grade Horária…
                  </span>
                </div>
                <p style={{ margin: "0 0 12px", fontSize: 12, color: "#64748b" }}>
                  Executando em Web Worker dedicado (para automaticamente ao atingir 100%).
                </p>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 12 }}>
                  <div style={{ background: "#f8fafc", padding: "8px 10px", borderRadius: 8, border: "1px solid #e2e8f0" }}>
                    <span style={{ color: "#64748b", display: "block", fontSize: 10 }}>Melhor Alocação</span>
                    <strong style={{ color: "#0f172a", fontSize: 14 }}>
                      {progressoSolver?.alocadas || 0} / {progressoSolver?.demanda || "—"} aulas
                    </strong>
                  </div>
                  <div style={{ background: "#f8fafc", padding: "8px 10px", borderRadius: 8, border: "1px solid #e2e8f0" }}>
                    <span style={{ color: "#64748b", display: "block", fontSize: 10 }}>Iterações</span>
                    <strong style={{ color: "#2563eb", fontSize: 14 }}>
                      {progressoSolver?.iter || 0} ciclos
                    </strong>
                  </div>
                  <div style={{ background: "#f8fafc", padding: "8px 10px", borderRadius: 8, border: "1px solid #e2e8f0" }}>
                    <span style={{ color: "#64748b", display: "block", fontSize: 10 }}>Estratégia Ativa</span>
                    <strong style={{ color: "#334155", fontSize: 11 }}>
                      {ESTRATEGIA_LABELS[progressoSolver?.strategy] || "DSATUR"}
                    </strong>
                  </div>
                  <div style={{ background: "#f8fafc", padding: "8px 10px", borderRadius: 8, border: "1px solid #e2e8f0" }}>
                    <span style={{ color: "#64748b", display: "block", fontSize: 10 }}>Tempo Decorrido</span>
                    <strong style={{ color: "#334155", fontSize: 13 }}>
                      {((progressoSolver?.elapsedMs || 0) / 1000).toFixed(1)}s / {(tempoMaximoMs / 1000).toFixed(0)}s
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <div style={{
              width: "100%", height: 8, background: "#e2e8f0", borderRadius: 999,
              overflow: "hidden", marginBottom: 20,
            }}>
              <div style={{
                width: `${Math.min(100, Math.round(((progressoSolver?.elapsedMs || 0) / tempoMaximoMs) * 100))}%`,
                height: "100%",
                background: "linear-gradient(90deg, #2563eb, #0ea5e9)",
                transition: "width 0.2s linear",
              }} />
            </div>

            {progressoSolver?.iter > 0 && (
              <button
                onClick={pararSolverAgora}
                style={{
                  padding: "10px 22px",
                  borderRadius: 8,
                  border: "1px solid #f59e0b",
                  background: "#fffbeb",
                  color: "#b45309",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                  transition: "all 0.15s",
                }}
              >
                ⏹️ Parar Agora e Usar Melhor Grade ({progressoSolver?.cobertura || 0}%)
              </button>
            )}
          </div>
        )}

        {/* Erro do solver */}
        {erroSolver && (
          <div style={{
            background: "#fee2e2", border: "1px solid #fca5a5", borderRadius: 12,
            padding: 20, textAlign: "center", color: "#b91c1c", fontWeight: 600,
          }}>
            <div style={{ fontSize: 36, marginBottom: 8 }}>⚠️</div>
            <p style={{ margin: "0 0 12px" }}>{erroSolver}</p>
            <button onClick={executarSolver} style={{
              padding: "8px 20px", borderRadius: 8, border: "none",
              background: "#ef4444", color: "#fff", fontWeight: 600, cursor: "pointer",
            }}>
              Tentar Novamente
            </button>
          </div>
        )}

        {/* Resultado */}
        {resultado && !rodando && (
          <>
            {/* ── Faixa Clean de Comparação & Retorno em 1 Clique para a Versão 100% Salva ── */}
            {versaoAnteriorProtegida && (
              <div
                style={{
                  background: "linear-gradient(135deg, #f0fdf4 0%, #eff6ff 100%)",
                  border: "1.5px solid #86efac",
                  borderRadius: 12,
                  padding: "13px 18px",
                  marginBottom: 18,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 12,
                  boxShadow: "0 3px 10px rgba(22, 163, 74, 0.08)",
                }}
              >
                <div style={{ flex: 1, minWidth: 260, fontSize: 12.5, color: "#1e293b", lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 800, fontSize: 13.5, color: "#14532d", marginBottom: 2 }}>
                    🔄 Nova distribuição gerada{metrics.variacao_percentual_anterior ? ` (${metrics.variacao_percentual_anterior}% das aulas em posições novas)` : ""} — Sua versão 100% anterior está protegida!
                  </div>
                  <span style={{ color: "#334155" }}>
                    <strong>Atual na tela:</strong> {coberturaVal}% • {metrics.pares_geminados ?? 0} duplas • {metrics.janelas_docentes ?? 0} janelas{" "}
                    <span style={{ color: "#94a3b8", margin: "0 6px" }}>|</span>{" "}
                    <strong>Anterior salva ({versaoAnteriorProtegida.horarioLabel}):</strong> 100% • {versaoAnteriorProtegida.paresGeminados} duplas • {versaoAnteriorProtegida.janelasDocentes} janelas
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={restaurarVersaoAnteriorProtegida}
                    style={{
                      padding: "9px 16px",
                      borderRadius: 9,
                      border: "none",
                      background: "linear-gradient(135deg, #16a34a, #15803d)",
                      color: "#fff",
                      fontWeight: 800,
                      fontSize: 12.5,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      boxShadow: "0 4px 12px rgba(22, 163, 74, 0.25)",
                    }}
                  >
                    ⏪ Voltar para Versão Anterior (1 Clique)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVersaoAnteriorProtegida(null)}
                    style={{
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      background: "#ffffff",
                      color: "#475569",
                      fontWeight: 700,
                      fontSize: 12,
                      cursor: "pointer",
                    }}
                    title="Manter esta nova versão e ocultar este aviso"
                  >
                    Manter Nova
                  </button>
                </div>
              </div>
            )}

            {/* ── Métricas ── */}
            <div style={{
              display: "flex", alignItems: "center", gap: 20,
              marginBottom: 24, flexWrap: "wrap",
            }}>
              <CoberturaGauge cobertura={coberturaVal} />
              <div style={{ display: "flex", gap: 12, flex: 1, flexWrap: "wrap" }}>
                <MetricCard
                  label="Aulas Alocadas"
                  value={metrics.aulas_alocadas}
                  sub={
                    telemetry
                      ? `em ${telemetry.iteracoes} ciclo(s) (${(telemetry.tempo_ms / 1000).toFixed(1)}s)`
                      : resultado.origem_carregamento === "publicado"
                        ? "Grade Publicada"
                        : "Grade Carregada"
                  }
                  icon="✅"
                  color="#16a34a"
                />
                <MetricCard
                  label="Demanda Total"
                  value={metrics.aulas_demanda}
                  icon="📚"
                  color="#1e3a5f"
                />
                {aulasFixas > 0 && (
                  <MetricCard
                    label="Fixas (Manual)"
                    value={aulasFixas}
                    sub="Preservadas 📌"
                    icon="📌"
                    color="#2563eb"
                  />
                )}
                <MetricCard
                  label="Não Alocadas"
                  value={naoAloc}
                  icon={naoAloc > 0 ? "⚠️" : "🎉"}
                  color={naoAloc > 0 ? "#b45309" : "#16a34a"}
                />
                {metrics.pares_geminados !== undefined && (() => {
                  const violRec = Number(metrics.violacoes_pares_bloqueados || 0);
                  const fisRec = Number(
                    metrics.duplas_fisicas_no_recreio ??
                      (violRec + Number(metrics.duplas_recreio_autorizadas || 0))
                  );
                  const subRecreio =
                    violRec > 0
                      ? `${violRec} em par bloqueado`
                      : fisRec > 0
                      ? `${fisRec} separada(s) pelo intervalo (#${recreioModalRef}–#${recreioModalRef + 1})`
                      : "0 cortadas pelo recreio";
                  return (
                    <MetricCard
                      label="Duplas Geminadas"
                      value={metrics.pares_geminados}
                      sub={subRecreio}
                      icon="🔗"
                      color={violRec > 0 ? "#d97706" : fisRec > 0 ? "#0369a1" : "#0284c7"}
                    />
                  );
                })()}
                {(metrics.pares_obrigatorios_meta || 0) > 0 && (
                  <MetricCard
                    label="Pares Obrigatórios"
                    value={`${metrics.pares_obrigatorios_atendidos || 0}/${metrics.pares_obrigatorios_meta}`}
                    sub={
                      (metrics.pares_obrigatorios_faltantes || 0) === 0
                        ? "100% atendidos 🔒"
                        : `${metrics.pares_obrigatorios_faltantes} janela(s) c/ simples`
                    }
                    icon="🔒"
                    color={(metrics.pares_obrigatorios_faltantes || 0) === 0 ? "#7c3aed" : "#dc2626"}
                  />
                )}
                {(metrics.super_aulas_alocadas || 0) > 0 && (
                  <MetricCard
                    label="Super-Aulas IFA"
                    value={metrics.super_aulas_alocadas}
                    sub="Sincronizadas 🔗"
                    icon="🧩"
                    color="#0d9488"
                  />
                )}
                <MetricCard
                  label="Turmas"
                  value={turmas.length || Object.keys(resultado.grade_por_turma || {}).length}
                  icon="🏫"
                  color="#1e3a5f"
                />
                <MetricCard
                  label="Professores"
                  value={resultado.payload_summary?.professores || Object.keys(resultado.grade_por_professor || {}).length}
                  icon="👨‍🏫"
                  color="#1e3a5f"
                />
              </div>
            </div>

            {/* ── Alerta Transparente de Governança: Avisa em 1 Clique se Travas Globais Estiverem Desligadas no Ano Letivo ── */}
            {(rgRender?.proibir_aulas_separadas_mesmo_dia === false ||
              rgRender?.bloquear_duplas_no_recreio === false ||
              (Array.isArray(rgRender?.excecoes_separadas_mesmo_dia) && rgRender.excecoes_separadas_mesmo_dia.length > 0)) && (
              <div
                style={{
                  background: "#fffbeb",
                  border: "1.5px solid #f59e0b",
                  borderRadius: 12,
                  padding: "13px 18px",
                  marginBottom: 16,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div style={{ flex: 1, minWidth: 260, fontSize: 12.5, color: "#78350f", lineHeight: 1.5 }}>
                  <strong style={{ display: "block", fontSize: 13.5, color: "#92400e", marginBottom: 2 }}>
                    ⚠️ Atenção nas Travas Pedagógicas Atuais ({vigencia.ano_letivo}):
                  </strong>
                  <span>
                    {rgRender?.proibir_aulas_separadas_mesmo_dia === false && (
                      <>
                        • A trava <strong>"Proibir aulas separadas da mesma disciplina no mesmo dia"</strong> está{" "}
                        <strong>DESATIVADA</strong>
                        {(metrics.aulas_separadas_mesmo_dia_fisicas || 0) > 0
                          ? ` (${metrics.aulas_separadas_mesmo_dia_fisicas} ocorrência(s) separada(s) no mesmo dia na grade atual)`
                          : ""}
                        .{" "}
                      </>
                    )}
                    {rgRender?.proibir_aulas_separadas_mesmo_dia !== false &&
                      Array.isArray(rgRender?.excecoes_separadas_mesmo_dia) &&
                      rgRender.excecoes_separadas_mesmo_dia.length > 0 && (
                        <>
                          • Há <strong>{rgRender.excecoes_separadas_mesmo_dia.length} micro-exceção(ões)</strong> de aula separada no mesmo dia autorizada(s).{" "}
                        </>
                      )}
                    {rgRender?.bloquear_duplas_no_recreio === false && (
                      <>
                        • O bloqueio global contra <strong>duplas cortadas pelo intervalo (#{recreioModalRef}–#{recreioModalRef + 1})</strong> está{" "}
                        <strong>DESATIVADO</strong>
                        {(metrics.duplas_fisicas_no_recreio || 0) > 0
                          ? ` (${metrics.duplas_fisicas_no_recreio} dupla(s) atravessando o intervalo na grade atual)`
                          : ""}
                        .
                      </>
                    )}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    disabled={aplicandoSugestoesUrania || rodando}
                    onClick={reativarTravasPedagogicasPadrao}
                    style={{
                      padding: "8px 15px",
                      borderRadius: 8,
                      border: "none",
                      background: "linear-gradient(135deg, #d97706, #b45309)",
                      color: "#fff",
                      fontWeight: 800,
                      fontSize: 12.5,
                      cursor: aplicandoSugestoesUrania || rodando ? "not-allowed" : "pointer",
                      whiteSpace: "nowrap",
                      boxShadow: "0 3px 10px rgba(217, 119, 6, 0.22)",
                    }}
                  >
                    🔒 Reativar Travas Padrão (1 Clique)
                  </button>
                  {typeof onAbrirReconfiguracao === "function" && (
                    <button
                      type="button"
                      onClick={onAbrirReconfiguracao}
                      style={{
                        padding: "8px 12px",
                        borderRadius: 8,
                        border: "1px solid #fcd34d",
                        background: "#ffffff",
                        color: "#92400e",
                        fontWeight: 700,
                        fontSize: 12,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      ⚙️ Configurações Gerais
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ── Banner Urânia+: Pares Obrigatórios não fechados 100% ou Divergências de Governança ── */}
            {((resultado.metrics?.violacoes_indisponibilidade || 0) > 0 ||
              (resultado.metrics?.pares_obrigatorios_faltantes || 0) > 0 ||
              (resultado.metrics?.violacoes_separadas_mesmo_dia || 0) > 0 ||
              (resultado.metrics?.violacoes_max_dia || 0) > 0 ||
              (resultado.metrics?.violacoes_pares_bloqueados || 0) > 0 ||
              (resultado.metrics?.violacoes_disciplinas_excludentes || 0) > 0 ||
              (resultado.metrics?.violacoes_interturno || 0) > 0 ||
              (resultado.metrics?.violacoes_capacidade_salas || 0) > 0 ||
              (resultado.metrics?.violacoes_blocos_simultaneos || 0) > 0) && (
              <div
                style={{
                  background: "linear-gradient(135deg, #fff1f2 0%, #fff7ed 100%)",
                  border: "1.5px solid #f97316",
                  borderRadius: 12,
                  padding: "16px 20px",
                  marginBottom: 16,
                  fontSize: 13,
                  color: "#9a3412",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 14,
                  boxShadow: "0 4px 12px rgba(249, 115, 22, 0.08)",
                }}
              >
                <div style={{ flex: 1, minWidth: 280 }}>
                  <strong style={{ display: "block", marginBottom: 4, fontSize: 14, color: "#7c2d12" }}>
                    {(resultado.metrics?.violacoes_indisponibilidade || 0) > 0
                      ? `⛔ Atenção: ${resultado.metrics.violacoes_indisponibilidade} aula(s) automática(s) estão em horários marcados como EXCLUIR na Disponibilidade!`
                      : (resultado.metrics?.pares_obrigatorios_faltantes || 0) > 0
                      ? `🔒 Atenção: ${resultado.metrics.pares_obrigatorios_atendidos}/${resultado.metrics.pares_obrigatorios_meta} janelas automáticas de Pares Obrigatórios atendidas (${resultado.metrics.pares_obrigatorios_faltantes} c/ aulas simples)`
                      : `⚠️ Grade com divergências de governança: ${resultado.metrics?.violacoes_separadas_mesmo_dia || 0} separada(s) no dia • ${resultado.metrics?.violacoes_max_dia || 0} acima do limite • ${resultado.metrics?.violacoes_pares_bloqueados || 0} dupla(s) cortada(s) pelo recreio${
                          (resultado.metrics?.violacoes_disciplinas_excludentes || 0) > 0
                            ? ` • ${resultado.metrics.violacoes_disciplinas_excludentes} par(es) excludente(s) no mesmo dia`
                            : ""
                        }`}
                  </strong>
                  <span style={{ fontSize: 12.5, color: "#9a3412", lineHeight: 1.5 }}>
                    {(resultado.metrics?.violacoes_indisponibilidade || 0) > 0
                      ? "A disponibilidade de algum professor foi alterada para 'Excluir' em aulas não fixadas. Clique em '⚡ Tentar Regerar' para realocar automaticamente respeitando os horários excluídos (aulas fixas 📌 permanecem soberanas)."
                      : (resultado.metrics?.pares_obrigatorios_faltantes || 0) > 0
                      ? `Devido à combinação de disciplinas com carga ímpar (5h/3h/1h) e professores no limite (${capacidadeTurnoSlots}/${capacidadeTurnoSlots} aulas), não foi matematicamente possível geminar 100% dos blocos automáticos sem desassistir turmas. Abra o Assistente de Fechamento para inspecionar ou flexibilizar.`
                      : "Esta grade possui divergências em aulas não fixadas em relação às regras atuais de governança. Utilize o Assistente de Fechamento ou regere a grade."}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => setShowModalDiagnosticoUrania(true)}
                    style={{
                      padding: "9px 16px",
                      borderRadius: 8,
                      border: "1.5px solid #7c3aed",
                      background: "linear-gradient(135deg, #7c3aed, #6d28d9)",
                      color: "#fff",
                      fontWeight: 700,
                      fontSize: 12.5,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      boxShadow: "0 3px 10px rgba(124, 58, 237, 0.25)",
                    }}
                  >
                    🧠 Assistente Inteligente de Fechamento
                  </button>
                  <button
                    type="button"
                    onClick={() => executarSolver()}
                    disabled={rodando}
                    style={{
                      padding: "9px 16px",
                      borderRadius: 8,
                      border: "1px solid #ea580c",
                      background: "#fff",
                      color: "#ea580c",
                      fontWeight: 700,
                      fontSize: 12.5,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    ⚡ Tentar Regerar (Fase 0 Bipartida)
                  </button>
                </div>
              </div>
            )}

            {/* ── Diagnóstico Cirúrgico: Excesso de Carga Física ou Aulas Fixadas Acima da Modulação ── */}
            {temExcessoFisicoOuManual && (
              <div
                style={{
                  background: "#fef2f2",
                  border: "1.5px solid #f87171",
                  borderRadius: 12,
                  padding: "14px 18px",
                  marginBottom: 16,
                  fontSize: 12.5,
                  color: "#7f1d1d",
                }}
              >
                <strong style={{ display: "block", fontSize: 13.5, color: "#991b1b", marginBottom: 6 }}>
                  🔎 Diagnóstico de Capacidade Física & Fixações Manuais (Causa exata das aulas pendentes)
                </strong>
                <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.55 }}>
                  {turmasAcimaCapacidadeLista.map((tc, idx) => (
                    <li key={`tc-${idx}`} style={{ marginBottom: 3 }}>
                      <strong>{nomesTurmas[tc.turma_id] || `Turma ${tc.turma_id}`}:</strong> possui{" "}
                      <strong>{tc.carga_total} aulas semanais</strong> cadastradas em <em>Cargas Horárias</em>, mas o turno comporta no máximo{" "}
                      <strong>{tc.capacidade_turno} horários físicos</strong> (+{tc.excedente} aula excedente além da grade).
                    </li>
                  ))}
                  {excessosFixadosLista.map((ex, idx) => (
                    <li key={`ex-${idx}`} style={{ marginBottom: 3 }}>
                      <strong>{nomesProfessores[ex.professor_id] || `Prof ${ex.professor_id}`}</strong> em{" "}
                      <strong>{nomesTurmas[ex.turma_id] || `Turma ${ex.turma_id}`}</strong> —{" "}
                      <strong>{nomesDisciplinas[ex.disciplina_id] || `Disc ${ex.disciplina_id}`}</strong>:{" "}
                      <strong>{ex.fixadas} aula(s) fixada(s) 📌</strong> para{" "}
                      <strong>{ex.previstas} prevista(s)</strong> na modulação (+{ex.excedente} aula fixada acima da carga, ocupando vaga na turma).
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* ── Alertas de não-alocadas (com botão interativo de Alocar na Grade!) ── */}
            {naoAloc > 0 && (
              <div style={{
                background: "#fffbeb", border: "1px solid #fcd34d", borderRadius: 10,
                padding: "14px 18px", marginBottom: 16, fontSize: 13, color: "#92400e",
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, flexWrap: "wrap", gap: 8 }}>
                  <strong>⚠️ {naoAloc} aula(s) pendente(s) de alocação</strong>
                  <span style={{ fontSize: 11, color: "#b45309" }}>
                    Dica: clique em <strong>🎯 Alocar na Grade</strong> ao lado da aula para encaixá-la ou substituir na turma.
                  </span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {naoAlocLista.slice(0, 15).map((na, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        background: "rgba(255,255,255,0.65)",
                        padding: "6px 10px",
                        borderRadius: 8,
                        border: "1px solid #fde68a",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <span>
                        <strong>
                          {String(nomesTurmas[na.turma_id] || na.turma_id).toUpperCase().includes("TURMA") ? "" : "Turma "}
                          {nomesTurmas[na.turma_id] || na.turma_id}
                        </strong>
                        {" — "}
                        {nomesDisciplinas[na.disciplina_id] || na.disciplina_id} (
                        {nomesProfessores[na.professor_id] || na.professor_id})
                        {na.motivo && na.motivo !== "PENDENTE_ALOCACAO" && (
                          <strong style={{ color: "#b71c1c", marginLeft: 6 }}>
                            — {MOTIVO_NAO_ALOCADA_LABELS[na.motivo] || na.motivo}
                          </strong>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => iniciarAlocacaoPendente(na)}
                        style={{
                          padding: "4px 10px",
                          borderRadius: 6,
                          border: "1px solid #d97706",
                          background: "#fef3c7",
                          color: "#92400e",
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        🎯 Alocar na Grade
                      </button>
                    </div>
                  ))}
                  {naoAlocLista.length > 15 && (
                    <div style={{ fontSize: 12, paddingLeft: 4 }}>
                      ... e mais {naoAlocLista.length - 15} aula(s) pendente(s)
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── Faixa Clean de Vitória 100% (Substitui qualquer parede vermelha quando o horário fechou 100% limpo!) ── */}
            {naoAloc === 0 &&
              (metrics.aulas_alocadas || 0) > 0 &&
              (resultado.metrics?.violacoes_indisponibilidade || 0) === 0 &&
              (resultado.metrics?.pares_obrigatorios_faltantes || 0) === 0 &&
              (resultado.metrics?.violacoes_separadas_mesmo_dia || 0) === 0 &&
              (resultado.metrics?.violacoes_max_dia || 0) === 0 &&
              (resultado.metrics?.violacoes_pares_bloqueados || 0) === 0 &&
              (resultado.metrics?.violacoes_disciplinas_excludentes || 0) === 0 &&
              (resultado.metrics?.violacoes_interturno || 0) === 0 &&
              (resultado.metrics?.violacoes_capacidade_salas || 0) === 0 &&
              (resultado.metrics?.violacoes_blocos_simultaneos || 0) === 0 && (
                <div
                  style={{
                    background: "linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 60%, #eff6ff 100%)",
                    border: "1.5px solid #6ee7b7",
                    borderRadius: 12,
                    padding: "12px 18px",
                    marginBottom: 18,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                    boxShadow: "0 4px 14px rgba(16, 185, 129, 0.08)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", flex: 1, minWidth: 260 }}>
                    <span
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 10,
                        background: "linear-gradient(135deg, #10b981, #059669)",
                        color: "#fff",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 18,
                        flexShrink: 0,
                        boxShadow: "0 3px 8px rgba(5, 150, 105, 0.25)",
                      }}
                    >
                      🏆
                    </span>
                    <div style={{ lineHeight: 1.45 }}>
                      <div style={{ fontSize: 14, fontWeight: 800, color: "#065f46" }}>
                        Parabéns! Horário 100% fechado com perfeição ({metrics.aulas_alocadas}/{metrics.aulas_demanda} aulas)
                      </div>
                      <div style={{ fontSize: 12.5, color: "#047857" }}>
                        Zero conflitos • 100% das disponibilidades respeitadas • {metrics.pares_geminados ?? 0} duplas geminadas
                        {Number(metrics.duplas_prioridade_disciplinas_meta || 0) > 0
                          ? ` (🏆 ${metrics.duplas_prioridade_disciplinas_atendidas ?? 0}/${metrics.duplas_prioridade_disciplinas_meta} do ranking prioritário)`
                          : ""}
                        {Number(metrics.intervalo_48h_pares_dias_meta || 0) > 0
                          ? ` • ⏱️ ${metrics.intervalo_48h_pares_dias_atendidos ?? 0}/${metrics.intervalo_48h_pares_dias_meta} intervalos 48h`
                          : ""}
                        {(resultado.warnings_payload || []).length > 0
                          ? ` • ${resultado.warnings_payload.length} docentes de carga máxima encaixados sem colisão`
                          : ""}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    {temAlteracoesNaoSalvas ? (
                      <button
                        type="button"
                        onClick={salvarRascunho}
                        disabled={salvando || publicando}
                        style={{
                          padding: "8px 15px",
                          borderRadius: 8,
                          border: "none",
                          background: "linear-gradient(135deg, #059669, #047857)",
                          color: "#fff",
                          fontWeight: 800,
                          fontSize: 12.5,
                          cursor: salvando ? "wait" : "pointer",
                          boxShadow: "0 3px 10px rgba(5, 150, 105, 0.25)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {salvando ? "Salvando…" : "💾 Salvar Rascunho Agora"}
                      </button>
                    ) : (
                      <span
                        style={{
                          padding: "6px 12px",
                          borderRadius: 999,
                          background: "#d1fae5",
                          color: "#065f46",
                          fontSize: 12,
                          fontWeight: 800,
                        }}
                      >
                        ✅ Salvo
                      </span>
                    )}
                    {relatorioOtimizacaoDocente &&
                      relatorioOtimizacaoDocente.aplicadosCount > 0 &&
                      !(
                        resultado?.otimizacao_docente_pos100?.aplicavel &&
                        (resultado.otimizacao_docente_pos100.melhorias || []).length > 0
                      ) && (
                        <button
                          type="button"
                          onClick={abrirRelatorioUltimaOtimizacao}
                          style={{
                            padding: "8px 13px",
                            borderRadius: 8,
                            border: "1.5px solid #34d399",
                            background: "#ecfdf5",
                            color: "#065f46",
                            fontWeight: 800,
                            fontSize: 12,
                            cursor: "pointer",
                            whiteSpace: "nowrap",
                          }}
                          title="Rever relatório das melhorias aplicadas na agenda dos professores"
                        >
                          ✅ {relatorioOtimizacaoDocente.aplicadosCount} Agenda(s) Otimizada(s) (Ver Relatório)
                        </button>
                      )}
                    {resultado?.otimizacao_docente_pos100?.aplicavel &&
                      (resultado.otimizacao_docente_pos100.melhorias || []).length > 0 && (
                        <button
                          type="button"
                          onClick={() => abrirModalOtimizacaoDocenteComSelecao()}
                          style={{
                            padding: "8px 14px",
                            borderRadius: 8,
                            border: "1.5px solid #6366f1",
                            background: "linear-gradient(135deg, #eef2ff, #e0e7ff)",
                            color: "#3730a3",
                            fontWeight: 800,
                            fontSize: 12.5,
                            cursor: "pointer",
                            whiteSpace: "nowrap",
                            boxShadow: "0 2px 8px rgba(99, 102, 241, 0.16)",
                          }}
                          title="Ver oportunidades de liberar dias de folga e eliminar janelas na agenda dos professores mantendo 100%"
                        >
                          ✨ Melhorar Agenda de {resultado.otimizacao_docente_pos100.melhorias.length} Prof(s)
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => setShowModalExportar(true)}
                      style={{
                        padding: "8px 13px",
                        borderRadius: 8,
                        border: "1px solid #a7f3d0",
                        background: "#ffffff",
                        color: "#065f46",
                        fontWeight: 700,
                        fontSize: 12.5,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      🖨️ Imprimir / PDF
                    </button>
                  </div>
                </div>
              )}

            {/* ── Contexto discreto de carga máxima (exibido APENAS se o horário NÃO fechou 100%, e recolhido para zero fadiga visual) ── */}
            {naoAloc > 0 && (resultado.warnings_payload || []).length > 0 && (
              <details
                style={{
                  background: "#f8fafc",
                  border: "1px solid #cbd5e1",
                  borderRadius: 10,
                  padding: "10px 14px",
                  marginBottom: 18,
                  fontSize: 12.5,
                  color: "#334155",
                }}
              >
                <summary style={{ cursor: "pointer", fontWeight: 700, color: "#475569", outline: "none" }}>
                  ℹ️ Contexto da modulação: {resultado.warnings_payload.length} professor(es) atuam com 90%–100% dos horários do turno ocupados (clique para ver)
                </summary>
                <ul style={{ margin: "8px 0 0", paddingLeft: 20, listStyleType: "disc", lineHeight: 1.55, color: "#475569" }}>
                  {(resultado.warnings_payload || []).map((w, i) => (
                    <li key={i}>
                      <strong>{w.professor_nome}</strong>: {w.aulas_demanda} aulas / {w.slots_disponiveis} slots ({w.utilization_pct}%)
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {/* ── Toggle de visão e alternância Rascunho/Publicado ── */}
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              marginBottom: 16, flexWrap: "wrap", gap: 10,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#1e3a5f" }}>
                  Grade Horária — {turno}
                </h3>
                <span style={{
                  fontSize: 11,
                  color: "#475569",
                  background: "#f1f5f9",
                  padding: "4px 10px",
                  borderRadius: 6,
                  border: "1px solid #e2e8f0",
                }}>
                  💡 <strong>Edição Rápida:</strong> Clique em qualquer aula para mover/trocar ou no pino <strong>📌</strong> para travar
                </span>

                {dadosRascunhoSalvo && dadosPublicadoSalvo && !temAlteracoesNaoSalvas && (
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      onClick={() =>
                        aplicarGradeDoBanco(dadosRascunhoSalvo, "rascunho", turmas, {
                          payload: solverPayload,
                          warnings_payload: resultado.warnings_payload,
                          payload_summary: resultado.payload_summary,
                        })
                      }
                      style={{
                        padding: "4px 10px",
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                        border: "1px solid #0284c7",
                        background: resultado.origem_carregamento === "rascunho" ? "#0284c7" : "#fff",
                        color: resultado.origem_carregamento === "rascunho" ? "#fff" : "#0284c7",
                      }}
                    >
                      Ver Rascunho
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        aplicarGradeDoBanco(dadosPublicadoSalvo, "publicado", turmas, {
                          payload: solverPayload,
                          warnings_payload: resultado.warnings_payload,
                          payload_summary: resultado.payload_summary,
                        })
                      }
                      style={{
                        padding: "4px 10px",
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                        border: "1px solid #16a34a",
                        background: resultado.origem_carregamento === "publicado" ? "#16a34a" : "#fff",
                        color: resultado.origem_carregamento === "publicado" ? "#fff" : "#16a34a",
                      }}
                    >
                      Ver Publicada
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", gap: 0, borderRadius: 8, overflow: "hidden", border: "1px solid #e2e8f0" }}>
                {[
                  { id: "turma",     label: "🏫 Por Turma" },
                  { id: "professor", label: "👨‍🏫 Por Professor" },
                ].map(v => (
                  <button key={v.id} onClick={() => setViewMode(v.id)} style={{
                    padding: "8px 18px", border: "none", cursor: "pointer",
                    background: viewMode === v.id ? "#2563eb" : "#fff",
                    color:      viewMode === v.id ? "#fff"    : "#64748b",
                    fontWeight: 700, fontSize: 12, transition: "all 0.18s",
                  }}>
                    {v.label}
                  </button>
                ))}
              </div>
            </div>

            {/* ── Grade por Turma ── */}
            {viewMode === "turma" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
                {isTrialStandaloneRestrito(config) && (
                  <div
                    style={{
                      background: "linear-gradient(135deg, #eef2ff 0%, #f8fafc 100%)",
                      border: "1.5px solid #818cf8",
                      borderRadius: 14,
                      padding: "12px 16px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 10,
                    }}
                  >
                    <div style={{ fontSize: 12.5, color: "#1e1b4b", fontWeight: 600 }}>
                      🔒 <strong>Amostra de Degustação Blindada:</strong> as <strong>2 primeiras turmas</strong> abaixo estão 100% visíveis para conferência real das regras e geminações. Ative a Licença Anual para revelar todas as células das demais turmas e liberar impressão/PDF.
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate("/horarios/assinatura")}
                      style={{
                        padding: "7px 14px",
                        borderRadius: 10,
                        border: "none",
                        background: "#4f46e5",
                        color: "#fff",
                        fontSize: 12,
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      🔓 Desbloquear Todas as Turmas →
                    </button>
                  </div>
                )}
                {Object.keys(resultado.grade_por_turma || {}).length === 0 ? (
                  <p style={{ color: "#94a3b8", textAlign: "center" }}>Nenhuma grade gerada.</p>
                ) : (
                  Object.entries(resultado.grade_por_turma)
                    .filter(([tId]) => turmas.length === 0 || turmas.some((t) => Number(t.id) === Number(tId)))
                    .sort(([idA], [idB]) => {
                      const nA = (nomesTurmas[idA] || String(idA)).toUpperCase();
                      const nB = (nomesTurmas[idB] || String(idB)).toUpperCase();
                      return nA.localeCompare(nB, "pt-BR", { numeric: true });
                    })
                    .map(([turmaId, grade], turmaIdx) => {
                      const isTurmaAtiva = selecao && Number(selecao.turmaId) === Number(turmaId);
                      const trialRestritoTurma = isTrialStandaloneRestrito(config);
                      return (
                        <div
                          key={turmaId}
                          id={`card-turma-${turmaId}`}
                          style={{
                            background: "#fff",
                            border: isTurmaAtiva ? "2px solid #2563eb" : "1px solid #e2e8f0",
                            borderRadius: 12,
                            overflow: "hidden",
                            boxShadow: isTurmaAtiva
                              ? "0 4px 20px rgba(37,99,235,0.15)"
                              : "0 1px 3px rgba(0,0,0,0.06)",
                            transition: "all 0.2s",
                          }}
                        >
                          <div style={{
                            padding: "10px 16px",
                            borderBottom: "1px solid #e2e8f0",
                            background: isTurmaAtiva ? "#eff6ff" : "#f8fafc",
                            fontWeight: 700,
                            fontSize: 14,
                            color: "#1e3a5f",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                          }}>
                            <span>
                              🏫 {String(nomesTurmas[turmaId] || turmaId).toUpperCase().includes("TURMA") ? "" : "Turma "}
                              {nomesTurmas[turmaId] || turmaId}
                            </span>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              {isTurmaAtiva && (
                                <span style={{ fontSize: 11, color: "#1d4ed8", fontWeight: 700 }}>
                                  🎯 Selecione o horário de destino nesta turma
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  if (trialRestritoTurma) {
                                    navigate("/horarios/assinatura");
                                    return;
                                  }
                                  imprimirHorarioTurmaUnica({
                                    turmaId: Number(turmaId),
                                    gradePorTurma: resultado.grade_por_turma,
                                    nomesTurmas,
                                    nomesDisciplinas,
                                    siglasDisciplinas,
                                    nomesProfessores,
                                    diasSemana: diasPadrao,
                                    periodosPorDia: periodosPadrao,
                                    turno,
                                    config,
                                    onBloqueioTrial: () => navigate("/horarios/assinatura"),
                                  });
                                }}
                                style={{
                                  padding: "4px 10px",
                                  borderRadius: 6,
                                  border: trialRestritoTurma ? "1px solid #a5b4fc" : "1px solid #cbd5e1",
                                  background: trialRestritoTurma ? "#eef2ff" : "#fff",
                                  color: trialRestritoTurma ? "#3730a3" : "#334155",
                                  fontSize: 11,
                                  fontWeight: 600,
                                  cursor: "pointer",
                                }}
                                title={trialRestritoTurma ? "Ative a Licença Anual para imprimir esta turma" : "Imprimir horário desta turma"}
                              >
                                {trialRestritoTurma ? "🔒 Ativar p/ Imprimir" : "🖨️ Imprimir Turma"}
                              </button>
                            </div>
                          </div>
                          <div style={{ padding: 12 }}>
                            <GradeTurma
                              turma={{ id: Number(turmaId), nome: nomesTurmas[turmaId] || turmaId }}
                              resultado={resultado}
                              periodosPorDia={buildPeriodosPorDia(
                                grade,
                                diasPadrao,
                                periodosPadrao,
                                config?.horarios_por_turno?.[String(turno || "").toLowerCase()]
                              )}
                              maps={{
                                disciplinaById: nomesDisciplinas,
                                siglaDisciplinaById: siglasDisciplinas,
                                professorById: nomesProfessores,
                              }}
                              dispoIndex={dispoIndex}
                              layoutMode="dias-colunas"
                              interativo={!trialRestritoTurma || turmaIdx < 2}
                              selecao={selecao}
                              avaliarDestino={avaliarDestino}
                              onCellClick={handleCellClick}
                              onToggleLock={handleToggleLock}
                              mascararSlotFn={
                                trialRestritoTurma
                                  ? (d, o) =>
                                      deveMascararSlotDegustacao({
                                        isTrialRestrito: true,
                                        itemIndex: turmaIdx,
                                        dia: d,
                                        ordem: o,
                                      })
                                  : null
                              }
                              onClickSlotBloqueadoTrial={() => navigate("/horarios/assinatura")}
                            />
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            )}

            {/* ── Grade por Professor ── */}
            {viewMode === "professor" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
                {isTrialStandaloneRestrito(config) && (
                  <div
                    style={{
                      background: "linear-gradient(135deg, #eef2ff 0%, #f8fafc 100%)",
                      border: "1.5px solid #818cf8",
                      borderRadius: 14,
                      padding: "12px 16px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: 10,
                    }}
                  >
                    <div style={{ fontSize: 12.5, color: "#1e1b4b", fontWeight: 600 }}>
                      🔒 <strong>Amostra Docente de Degustação:</strong> os <strong>2 primeiros professores</strong> estão 100% abertos para auditoria real de janelas e folgas. Ative a Licença Anual para desbloquear toda a equipe e imprimir.
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate("/horarios/assinatura")}
                      style={{
                        padding: "7px 14px",
                        borderRadius: 10,
                        border: "none",
                        background: "#4f46e5",
                        color: "#fff",
                        fontSize: 12,
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      🔓 Desbloquear Todos os Docentes →
                    </button>
                  </div>
                )}
                {Object.keys(resultado.grade_por_professor || {}).length === 0 ? (
                  <p style={{ color: "#94a3b8", textAlign: "center" }}>Nenhuma grade gerada.</p>
                ) : (
                  Object.entries(resultado.grade_por_professor)
                    .sort(([idA], [idB]) => {
                      const nA = (nomesProfessores[idA] || String(idA)).toUpperCase();
                      const nB = (nomesProfessores[idB] || String(idB)).toUpperCase();
                      return nA.localeCompare(nB, "pt-BR", { numeric: true });
                    })
                    .map(([profId, grade], profIdx) => {
                      const isProfAtivo = selecao && Number(selecao.professor_id) === Number(profId);
                      const trialRestritoProf = isTrialStandaloneRestrito(config);
                      let totalAlocadasProf = 0;
                      let totalFixasProf = 0;
                      let totalConflitosDispoProf = 0;
                      let diasAtivosProf = 0;
                      let janelasInternasProf = 0;
                      let diasLivresDispoProf = 0;
                      for (const diaKey of diasPadrao) {
                        const row = grade?.[diaKey] || grade?.[String(diaKey)] || {};
                        const ocupadosDia = [];
                        let slotsLivresDispoDia = 0;
                        for (let ord = 1; ord <= periodosPadrao; ord++) {
                          if (dispoIndex.get(`${Number(profId)}|${Number(diaKey)}|${Number(ord)}`) !== "indisponivel") {
                            slotsLivresDispoDia++;
                          }
                          const cell = row?.[ord] ?? row?.[String(ord)] ?? null;
                          if (cell && (cell.turma_id || cell.disciplina_id)) {
                            totalAlocadasProf++;
                            ocupadosDia.push(ord);
                            if (cell.locked) totalFixasProf++;
                            if (dispoIndex.get(`${Number(profId)}|${Number(diaKey)}|${Number(ord)}`) === "indisponivel") {
                              totalConflitosDispoProf++;
                            }
                          }
                        }
                        if (slotsLivresDispoDia > 0) diasLivresDispoProf++;
                        if (ocupadosDia.length > 0) {
                          diasAtivosProf++;
                          if (ocupadosDia.length >= 2) {
                            janelasInternasProf +=
                              ocupadosDia[ocupadosDia.length - 1] - ocupadosDia[0] + 1 - ocupadosDia.length;
                          }
                        }
                      }
                      const totalSlotsGradeProf = diasPadrao.length * periodosPadrao;
                      const totalVagosProf = Math.max(0, totalSlotsGradeProf - totalAlocadasProf);
                      const todasFixasProf = totalAlocadasProf > 0 && totalFixasProf === totalAlocadasProf;
                      const minDiasTeoricoProf =
                        totalAlocadasProf > 0
                          ? Math.min(diasLivresDispoProf || diasPadrao.length, Math.ceil(totalAlocadasProf / periodosPadrao))
                          : 0;
                      const podeTentarCompactarProf =
                        totalAlocadasProf > 0 &&
                        !todasFixasProf &&
                        (janelasInternasProf > 0 || diasAtivosProf > minDiasTeoricoProf);

                      const isDestacadoOtim = Number(profDestacadoOtimizacaoId) === Number(profId);
                      return (
                        <div
                          key={profId}
                          id={`card-agenda-prof-${profId}`}
                          style={{
                            background: "#fff",
                            border: isDestacadoOtim
                              ? "2.5px solid #10b981"
                              : isProfAtivo
                                ? "2px solid #2563eb"
                                : totalConflitosDispoProf > 0
                                  ? "2px solid #ef4444"
                                  : "1px solid #e2e8f0",
                            borderRadius: 12,
                            overflow: "hidden",
                            transition: "box-shadow 0.25s, border-color 0.25s",
                            boxShadow: isDestacadoOtim
                              ? "0 0 0 4px rgba(16,185,129,0.18), 0 10px 26px rgba(5,150,105,0.18)"
                              : isProfAtivo
                                ? "0 4px 20px rgba(37,99,235,0.15)"
                                : totalConflitosDispoProf > 0
                                  ? "0 4px 16px rgba(239,68,68,0.14)"
                                  : "0 1px 3px rgba(0,0,0,0.06)",
                          }}
                        >
                          <div style={{
                            padding: "10px 16px",
                            borderBottom: "1px solid #e2e8f0",
                            background: isProfAtivo
                              ? "#eff6ff"
                              : totalConflitosDispoProf > 0
                                ? "#fef2f2"
                                : "#f8fafc",
                            fontWeight: 700,
                            fontSize: 14,
                            color: "#1e3a5f",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            flexWrap: "wrap",
                            gap: 8,
                          }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <span>👨‍🏫 {nomesProfessores[profId] || `Professor ${profId}`}</span>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  padding: "2px 9px",
                                  borderRadius: 999,
                                  background: "#e0f2fe",
                                  color: "#0369a1",
                                  border: "1px solid #bae6fd",
                                }}
                              >
                                {totalAlocadasProf} aulas alocadas • {totalVagosProf} vago{totalVagosProf === 1 ? "" : "s"}
                              </span>
                              {totalAlocadasProf > 0 && (
                                <span
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: 700,
                                    padding: "2px 9px",
                                    borderRadius: 999,
                                    background: janelasInternasProf > 0 ? "#fffbeb" : "#ecfdf5",
                                    color: janelasInternasProf > 0 ? "#b45309" : "#047857",
                                    border: `1px solid ${janelasInternasProf > 0 ? "#fde68a" : "#a7f3d0"}`,
                                  }}
                                >
                                  {janelasInternasProf > 0
                                    ? `⚠️ ${janelasInternasProf} janela${janelasInternasProf > 1 ? "s" : ""} • ${diasAtivosProf} dia${diasAtivosProf > 1 ? "s" : ""}`
                                    : `✨ 0 janelas • ${diasAtivosProf} dia${diasAtivosProf > 1 ? "s" : ""}`}
                                </span>
                              )}
                              {totalFixasProf > 0 && (
                                <span
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: 800,
                                    padding: "2px 9px",
                                    borderRadius: 999,
                                    background: todasFixasProf
                                      ? "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)"
                                      : "#fef3c7",
                                    color: todasFixasProf ? "#fff" : "#92400e",
                                    border: todasFixasProf ? "1px solid #b45309" : "1px solid #fcd34d",
                                  }}
                                >
                                  📌 {todasFixasProf ? `FIXADO (${totalFixasProf}/${totalAlocadasProf})` : `${totalFixasProf} fixa(s)`}
                                </span>
                              )}
                              {totalConflitosDispoProf > 0 && (
                                <span
                                  style={{
                                    fontSize: 10.5,
                                    fontWeight: 800,
                                    padding: "2px 10px",
                                    borderRadius: 999,
                                    background: "#dc2626",
                                    color: "#fff",
                                    border: "1px solid #b91c1c",
                                  }}
                                  title="A disponibilidade deste professor foi alterada após este rascunho. Clique em '⚡ Gerar Novamente' para realocar."
                                >
                                  ⛔ {totalConflitosDispoProf} em horário EXCLUÍDO (clique em ⚡ Gerar Novamente)
                                </span>
                              )}
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              {isProfAtivo && (
                                <span style={{ fontSize: 11, color: "#1d4ed8", fontWeight: 700 }}>
                                  🎯 Clique em um horário livre (🟢) para mover/trocar a aula na turma{" "}
                                  {nomesTurmas[selecao.turmaId] || selecao.turmaId}
                                </span>
                              )}
                              {podeTentarCompactarProf && solverPayload && (
                                <button
                                  type="button"
                                  disabled={profCompactandoId === Number(profId)}
                                  onClick={() => compactarAgendaProfessorIndividual(Number(profId))}
                                  style={{
                                    padding: "4px 10px",
                                    borderRadius: 6,
                                    border: "1px solid #818cf8",
                                    background: "linear-gradient(135deg, #eef2ff, #e0e7ff)",
                                    color: "#3730a3",
                                    fontSize: 11,
                                    fontWeight: 700,
                                    cursor: profCompactandoId === Number(profId) ? "wait" : "pointer",
                                  }}
                                  title="Tentar eliminar janelas ou liberar dia extra deste professor mantendo 100% das regras"
                                >
                                  {profCompactandoId === Number(profId) ? "Otimizando…" : "✨ Compactar Agenda"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  if (trialRestritoProf) {
                                    navigate("/horarios/assinatura");
                                    return;
                                  }
                                  imprimirHorarioProfessorUnico({
                                    profId: Number(profId),
                                    gradePorProfessor: resultado.grade_por_professor,
                                    nomesTurmas,
                                    nomesDisciplinas,
                                    siglasDisciplinas,
                                    nomesProfessores,
                                    diasSemana: diasPadrao,
                                    periodosPorDia: periodosPadrao,
                                    turno,
                                    config,
                                    onBloqueioTrial: () => navigate("/horarios/assinatura"),
                                  });
                                }}
                                style={{
                                  padding: "4px 10px",
                                  borderRadius: 6,
                                  border: trialRestritoProf ? "1px solid #a5b4fc" : "1px solid #cbd5e1",
                                  background: trialRestritoProf ? "#eef2ff" : "#fff",
                                  color: trialRestritoProf ? "#3730a3" : "#334155",
                                  fontSize: 11,
                                  fontWeight: 600,
                                  cursor: "pointer",
                                }}
                                title={trialRestritoProf ? "Ative a Licença Anual para imprimir este professor" : "Imprimir horário individual deste professor"}
                              >
                                {trialRestritoProf ? "🔒 Ativar p/ Imprimir" : "🖨️ Imprimir Professor"}
                              </button>
                            </div>
                          </div>
                          <div style={{ padding: 12 }}>
                            <GradeProfessor
                              professor={{ id: Number(profId), nome: nomesProfessores[profId] || `Professor ${profId}` }}
                              resultado={resultado}
                              periodosPorDia={buildPeriodosPorDia(
                                grade,
                                diasPadrao,
                                periodosPadrao,
                                config?.horarios_por_turno?.[String(turno || "").toLowerCase()]
                              )}
                              maps={{
                                disciplinaById: nomesDisciplinas,
                                siglaDisciplinaById: siglasDisciplinas,
                                turmaById: nomesTurmas,
                              }}
                              dispoIndex={dispoIndex}
                              layoutMode="dias-colunas"
                              interativo={!trialRestritoProf || profIdx < 2}
                              selecao={selecao}
                              avaliarDestino={avaliarDestino}
                              onCellClick={handleCellClick}
                              onToggleLock={handleToggleLock}
                              mascararSlotFn={
                                trialRestritoProf
                                  ? (d, o) =>
                                      deveMascararSlotDegustacao({
                                        isTrialRestrito: true,
                                        itemIndex: profIdx,
                                        dia: d,
                                        ordem: o,
                                      })
                                  : null
                              }
                              onClickSlotBloqueadoTrial={() => navigate("/horarios/assinatura")}
                            />
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* 🖨️ Modal de Exportação e Impressão Oficial (Padrão Urânia+) */}
      <ExportarHorarioModal
        aberto={showModalExportar}
        onFechar={() => setShowModalExportar(false)}
        resultado={resultado}
        turno={turno}
        nomesTurmas={nomesTurmas}
        nomesDisciplinas={nomesDisciplinas}
        siglasDisciplinas={siglasDisciplinas}
        nomesProfessores={nomesProfessores}
        diasSemana={diasPadrao}
        periodosPorDia={periodosPadrao}
        config={config}
      />

      {/* 🧠 Modal Premium de Viabilidade e Sugestões de Ajuste para Fechamento (Padrão Urânia+) */}
      {showModalDiagnosticoUrania && resultado && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            background: "rgba(15, 23, 42, 0.72)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: 20,
          }}
        >
          <div
            style={{
              background: "#fff",
              width: "100%",
              maxWidth: 780,
              maxHeight: "90vh",
              borderRadius: 18,
              overflow: "hidden",
               display: "flex",
              flexDirection: "column",
              boxShadow: "0 25px 50px -12px rgba(15, 23, 42, 0.45)",
              animation: "modalFadeIn 0.22s ease-out forwards",
              border: "1px solid #cbd5e1",
            }}
          >
            {/* Header Urânia+ */}
            <div
              style={{
                background: "linear-gradient(135deg, #1e1b4b 0%, #312e81 55%, #4c1d95 100%)",
                padding: "20px 26px",
                color: "#fff",
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 16,
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: "rgba(255, 255, 255, 0.14)",
                    border: "1px solid rgba(255, 255, 255, 0.25)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 25,
                    flexShrink: 0,
                  }}
                >
                  🧠
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                    <span
                      style={{
                        background: "#f59e0b",
                        color: "#fff",
                        fontSize: 10,
                        fontWeight: 800,
                        padding: "2px 8px",
                        borderRadius: 999,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                      }}
                    >
                      Diagnóstico Inteligente • Educa Horários
                    </span>
                    <span style={{ fontSize: 11, color: "#c7d2fe", fontWeight: 600 }}>
                      Turno {turno}
                    </span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#fff" }}>
                    Grade Gerada ({coberturaVal}%) — Resumo de Alocação e Restrições
                  </h3>
                  <p style={{ margin: "4px 0 0", fontSize: 12.5, color: "#e0e7ff", lineHeight: 1.45 }}>
                    A melhor grade viável já está montada na tela respeitando 100% as fixações manuais soberanas (📌). Confira abaixo os itens que não puderam ser encaixados e salve o rascunho ou aplique ajustes.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModalDiagnosticoUrania(false)}
                style={{
                  background: "rgba(255,255,255,0.12)",
                  border: "none",
                  color: "#fff",
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  cursor: "pointer",
                  fontSize: 16,
                  fontWeight: 700,
                  flexShrink: 0,
                }}
                title="Fechar diagnóstico"
              >
                ✕
              </button>
            </div>

            {/* Corpo rolável */}
            <div style={{ padding: "20px 26px", overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Faixa de Confirmação Tranquilizadora */}
              <div
                style={{
                  background: "#f0fdf4",
                  border: "1.5px solid #86efac",
                  borderRadius: 10,
                  padding: "10px 14px",
                  fontSize: 12.5,
                  color: "#14532d",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <span>
                  ✅ <strong>O horário ({metrics.aulas_alocadas || 0} aulas) já foi gerado e está na tela!</strong>{" "}
                  {aulasFixas > 0
                    ? `Todas as ${aulasFixas} aulas fixadas manualmente (📌) tiveram prioridade máxima sobre as regras automáticas.`
                    : "Você pode salvá-lo como rascunho agora mesmo ou ajustar os pontos abaixo."}
                </span>
              </div>

              {/* Faixa de KPIs do Diagnóstico */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))", gap: 10 }}>
                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: "10px 12px" }}>
                  <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600 }}>Aulas Alocadas</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: naoAloc === 0 ? "#16a34a" : "#d97706", marginTop: 2 }}>
                    {metrics.aulas_alocadas || 0} / {metrics.aulas_demanda || 0} ({coberturaVal}%)
                  </div>
                  <div style={{ fontSize: 10.5, color: "#64748b", marginTop: 2 }}>
                    {naoAloc === 0 ? "✅ Zero aulas faltantes" : `⚠️ ${naoAloc} aula(s) pendente(s)`}
                  </div>
                </div>

                {(metrics.pares_obrigatorios_meta || 0) > 0 && (
                  <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "10px 12px" }}>
                    <div style={{ fontSize: 11, color: "#991b1b", fontWeight: 700 }}>🔒 Pares Obrigatórios</div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: "#dc2626", marginTop: 2 }}>
                      {metrics.pares_obrigatorios_atendidos || 0} / {metrics.pares_obrigatorios_meta} (
                      {Math.round(((metrics.pares_obrigatorios_atendidos || 0) / metrics.pares_obrigatorios_meta) * 100)}%)
                    </div>
                    <div style={{ fontSize: 10.5, color: "#b91c1c", marginTop: 2 }}>
                      {metrics.pares_obrigatorios_faltantes || 0} janela(s) automática(s) c/ simples
                    </div>
                  </div>
                )}

                <div style={{ background: "#f0f9ff", border: "1px solid #bae6fd", borderRadius: 10, padding: "10px 12px" }}>
                  <div style={{ fontSize: 11, color: "#0369a1", fontWeight: 600 }}>🔗 Total Duplas Geminadas</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: "#0284c7", marginTop: 2 }}>
                    {metrics.pares_geminados || 0} pares
                  </div>
                  <div style={{ fontSize: 10.5, color: "#0369a1", marginTop: 2 }}>
                    {(metrics.violacoes_pares_bloqueados || 0) === 0
                      ? "✅ 0 cortadas pelo recreio"
                      : `⚠️ ${metrics.violacoes_pares_bloqueados} em par bloqueado`}
                  </div>
                </div>

                <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 10, padding: "10px 12px" }}>
                  <div style={{ fontSize: 11, color: "#92400e", fontWeight: 600 }}>👨‍🏫 Professores no Limite</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: "#b45309", marginTop: 2 }}>
                    {(resultado.warnings_payload || []).length} prof(s)
                  </div>
                  <div style={{ fontSize: 10.5, color: "#92400e", marginTop: 2 }}>
                    Com 100% da grade ocupada ({capacidadeTurnoSlots}/{capacidadeTurnoSlots})
                  </div>
                </div>
              </div>

              {/* Diagnóstico Cirúrgico de Excesso Físico ou Manual */}
              {temExcessoFisicoOuManual && (
                <div
                  style={{
                    background: "#fef2f2",
                    border: "1.5px solid #f87171",
                    borderLeft: "5px solid #dc2626",
                    borderRadius: 10,
                    padding: "12px 16px",
                    fontSize: 12.5,
                    color: "#7f1d1d",
                    lineHeight: 1.55,
                  }}
                >
                  <strong style={{ color: "#991b1b", display: "block", marginBottom: 5, fontSize: 13 }}>
                    🚨 Causa Raiz Identificada: Excesso de Carga ou Fixação Manual Acima do Previsto
                  </strong>
                  <ul style={{ margin: "0 0 6px", paddingLeft: 18 }}>
                    {turmasAcimaCapacidadeLista.map((tc, idx) => (
                      <li key={`mod-tc-${idx}`} style={{ marginBottom: 3 }}>
                        <strong>{nomesTurmas[tc.turma_id] || `Turma ${tc.turma_id}`}:</strong>{" "}
                        <strong>{tc.carga_total}h previstas</strong> em <em>Cargas Horárias</em> para apenas{" "}
                        <strong>{tc.capacidade_turno} horários físicos</strong> no turno (+{tc.excedente} excedente).
                      </li>
                    ))}
                    {excessosFixadosLista.map((ex, idx) => (
                      <li key={`mod-ex-${idx}`} style={{ marginBottom: 3 }}>
                        <strong>{nomesProfessores[ex.professor_id] || `Prof ${ex.professor_id}`}</strong> em{" "}
                        <strong>{nomesTurmas[ex.turma_id] || `Turma ${ex.turma_id}`}</strong> —{" "}
                        <strong>{nomesDisciplinas[ex.disciplina_id] || `Disc ${ex.disciplina_id}`}</strong>:{" "}
                        <strong>{ex.fixadas} fixada(s) 📌</strong> para <strong>{ex.previstas} prevista(s)</strong> na modulação (+{ex.excedente} aula além da carga, tomando lugar de outra disciplina da turma).
                      </li>
                    ))}
                  </ul>
                  <div style={{ fontSize: 11.5, color: "#991b1b", background: "rgba(255,255,255,0.65)", padding: "6px 10px", borderRadius: 6 }}>
                    💡 <strong>Importante:</strong> Como as fixações manuais são soberanas e uma turma de {capacidadeTurnoSlots} horários não comporta {capacidadeTurnoSlots + 1} aulas, flexibilizar regras pedagógicas abaixo não eliminará essas pendências enquanto a carga ou a aula extra fixada não for ajustada em <em>Horário Manual</em> ou <em>Cargas Horárias</em>.
                  </div>
                </div>
              )}

              {/* Explicação Técnica do Gargalo */}
              <div
                style={{
                  background: "#f8fafc",
                  border: "1px solid #cbd5e1",
                  borderLeft: "4px solid #4f46e5",
                  borderRadius: 10,
                  padding: "12px 16px",
                  fontSize: 12.5,
                  color: "#334155",
                  lineHeight: 1.55,
                }}
              >
                <strong style={{ color: "#1e1b4b", display: "block", marginBottom: 4, fontSize: 13 }}>
                  🔍 Diagnóstico Detalhado das Restrições
                </strong>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {(metrics.pares_obrigatorios_faltantes || 0) > 0 && (
                    <li style={{ marginBottom: 4 }}>
                      <strong>Conflito entre Par Obrigatório (🔒) + Disciplinas de Carga Ímpar:</strong>{" "}
                      Em <strong>{metrics.pares_obrigatorios_faltantes} de {metrics.pares_obrigatorios_meta} janelas não-fixadas</strong> o algoritmo precisou alocar aulas simples para não deixar nenhuma turma sem aula.
                    </li>
                  )}
                  {(metrics.violacoes_pares_bloqueados || 0) > 0 && (
                    <li style={{ marginBottom: 4 }}>
                      <strong>Par do Intervalo (#{recreioModalRef}-#{recreioModalRef + 1}) desbloqueado:</strong> O par que atravessa o intervalo permitiu {metrics.violacoes_pares_bloqueados} aula(s) dupla(s) não-fixada(s) cortada(s) pelo recreio.
                    </li>
                  )}
                  {(metrics.violacoes_disciplinas_excludentes || 0) > 0 && (
                    <li style={{ marginBottom: 4 }}>
                      <strong>Disciplinas Excludentes no mesmo dia:</strong> {metrics.violacoes_disciplinas_excludentes} ocorrência(s) não-fixada(s) precisaram dividir o mesmo dia por falta de janela livre.
                    </li>
                  )}
                  {(metrics.violacoes_interturno || 0) > 0 && (
                    <li style={{ marginBottom: 4 }}>
                      <strong>Conflito Inter-Turnos / Interjornada (CPF):</strong> {metrics.violacoes_interturno} ocorrência(s) não-fixada(s) em janela de descanso ou choque entre turnos.
                    </li>
                  )}
                  {(metrics.violacoes_capacidade_salas || 0) > 0 && (
                    <li style={{ marginBottom: 4 }}>
                      <strong>Capacidade de Sala / Quadra / Laboratório excedida:</strong> {metrics.violacoes_capacidade_salas} horário(s) acima da lotação física configurada.
                    </li>
                  )}
                  {(metrics.violacoes_blocos_simultaneos || 0) > 0 && (
                    <li style={{ marginBottom: 4 }}>
                      <strong>Bloco Simultâneo / Super-Aula IFA desalinhado:</strong> {metrics.violacoes_blocos_simultaneos} ocorrência(s) sem janela comum simultânea entre todas as turmas e professores do bloco.
                    </li>
                  )}
                  {naoAloc > 0 && (
                    <li>
                      <strong>{naoAloc} aula(s) pendente(s) de encaixe:</strong>{" "}
                      {naoAlocLista.slice(0, 6).map((na, idx) => (
                        <span key={idx}>
                          {idx > 0 ? "; " : ""}
                          <strong>{nomesTurmas[na.turma_id] || na.turma_id}</strong>/{nomesDisciplinas[na.disciplina_id] || na.disciplina_id} (
                          {MOTIVO_NAO_ALOCADA_LABELS[na.motivo] || na.motivo || "sem janela livre"})
                        </span>
                      ))}
                      {naoAlocLista.length > 6 ? ` (+${naoAlocLista.length - 6} mais)` : "."}
                    </li>
                  )}
                </ul>
              </div>

              {/* Lista das janelas que não ficaram geminadas no Par Obrigatório */}
              {Array.isArray(resultado?.diagnostico?.divergencias_pares_obrigatorios) &&
                resultado.diagnostico.divergencias_pares_obrigatorios.length > 0 && (
                  <div
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: 10,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        background: "#f1f5f9",
                        padding: "8px 14px",
                        fontSize: 12,
                        fontWeight: 700,
                        color: "#334155",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span>
                        📋 Janelas Automáticas com Aulas Simples nos Pares 🔒 Obrigatórios ({resultado.diagnostico.divergencias_pares_obrigatorios.length})
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 500, color: "#64748b" }}>
                        Clique em "Ver Turma" para inspecionar na grade
                      </span>
                    </div>
                    <div
                      style={{
                        maxHeight: 135,
                        overflowY: "auto",
                        padding: "8px 12px",
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
                        gap: 6,
                        background: "#fff",
                      }}
                    >
                      {resultado.diagnostico.divergencias_pares_obrigatorios.map((div, i) => {
                        const tNome = nomesTurmas[div.turma_id] || `Turma ${div.turma_id}`;
                        const d1Nome = div.disc_inicio ? (nomesDisciplinas[div.disc_inicio] || `Disc ${div.disc_inicio}`) : "Vazio";
                        const d2Nome = div.disc_fim ? (nomesDisciplinas[div.disc_fim] || `Disc ${div.disc_fim}`) : "Vazio";
                        return (
                          <div
                            key={i}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              padding: "5px 8px",
                              borderRadius: 6,
                              background: "#f8fafc",
                              border: "1px solid #e2e8f0",
                              fontSize: 11.5,
                              gap: 8,
                            }}
                          >
                            <span style={{ color: "#1e293b" }}>
                              <strong>{tNome}</strong> • {DIAS_CURTO[div.dia] || `Dia ${div.dia}`} (#{div.inicio}-#{div.fim}):{" "}
                              <span style={{ color: "#475569" }}>
                                {d1Nome} + {d2Nome}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setShowModalDiagnosticoUrania(false);
                                setViewMode("turma");
                                setTimeout(() => {
                                  const el = document.getElementById(`card-turma-${div.turma_id}`);
                                  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                                }, 120);
                              }}
                              style={{
                                padding: "2px 7px",
                                borderRadius: 5,
                                border: "1px solid #cbd5e1",
                                background: "#fff",
                                color: "#2563eb",
                                fontSize: 10.5,
                                fontWeight: 700,
                                cursor: "pointer",
                                flexShrink: 0,
                              }}
                            >
                              Ver Turma
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* ================================================================
                  MOTOR DE DIAGNÓSTICO & SOLUÇÕES 100% CERTEIRAS — PLANO v3.0
                  Exclusividade Mútua Estrita (Zero Sugestões Parciais < 100%):
                  - Degraus 1 a 3: Solução interna 100% sem tocar em nenhum 'Excluir';
                  - Degrau 4: Receita Combinada 100% (mínimo 'Excluir' + micro-pedagógico);
                  - Degrau 5: Impossibilidade física/estrutural de cadastro ou modulação.
                 ================================================================ */}
              {(() => {
                const dc = resultado?.diagnostico_certeiro || null;
                const solucoes100 = (Array.isArray(dc?.solucoes_comprovadas) ? dc.solucoes_comprovadas : []).filter(
                  (s) => Boolean(s?.fecha_100)
                );
                const temSolucaoInterna100 = solucoes100.length > 0;
                const impossHard = Array.isArray(dc?.impossibilidades_hard)
                  ? dc.impossibilidades_hard
                  : [];
                const bloqueiosDuplasObrig = Array.isArray(dc?.bloqueios_duplas_obrigatorias)
                  ? dc.bloqueios_duplas_obrigatorias
                  : [];
                const diagIndisp100 =
                  !temSolucaoInterna100 && dc?.diagnostico_indisponibilidade?.fecha_100
                    ? dc.diagnostico_indisponibilidade
                    : null;

                // Agrupa slots 'Excluir' necessários por professor para leitura limpa no Degrau 4
                const excluirPorProf = new Map();
                if (Array.isArray(diagIndisp100?.slots_excluir_necessarios)) {
                  for (const sl of diagIndisp100.slots_excluir_necessarios) {
                    const pId = Number(sl.professor_id);
                    if (!excluirPorProf.has(pId)) excluirPorProf.set(pId, []);
                    excluirPorProf.get(pId).push(sl);
                  }
                }

                return (
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    {/* BLOCO 0: PROVA MATEMÁTICA DO MODO ESTRITO (CONTEXTO RÁPIDO) */}
                    {bloqueiosDuplasObrig.length > 0 && (
                      <div
                        style={{
                          background: "#fffbeb",
                          border: "1.5px solid #fcd34d",
                          borderLeft: "5px solid #d97706",
                          borderRadius: 12,
                          padding: "13px 16px",
                          color: "#78350f",
                        }}
                      >
                        <div style={{ fontSize: 13, fontWeight: 800, color: "#92400e", marginBottom: 4 }}>
                          🔒 Por que o modo 100% estrito parou em {metrics.aulas_alocadas}/{metrics.aulas_demanda} aulas
                        </div>
                        <div style={{ fontSize: 11.5, color: "#92400e", marginBottom: 8, lineHeight: 1.45 }}>
                          {temSolucaoInterna100
                            ? "Na tentativa estrita nenhuma dupla obrigatória foi quebrada nem cortou o intervalo. Veja a causa matemática exata e aplique abaixo a micro-exceção cirúrgica que fecha 100%:"
                            : "O motor obedeceu estritamente suas travas de aulas duplas obrigatórias. Veja o limite físico identificado:"}
                        </div>
                        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11.8, lineHeight: 1.5, color: "#451a03" }}>
                          {bloqueiosDuplasObrig.map((b, idx) => {
                            if (b.tipo === "DEFICIT_JANELAS_DUPLAS_PROFESSOR") {
                              const pNome = nomesProfessores[b.professor_id] || `Prof ${b.professor_id}`;
                              const recTxt = b.recreio_inicio > 0 ? `#${b.recreio_inicio}–#${b.recreio_fim}` : "intervalo";
                              return (
                                <li key={`bdo-prof-${idx}`} style={{ marginBottom: 5 }}>
                                  <strong>👨‍🏫 {pNome}:</strong> exige <strong>{b.pares_exigidos} dupla(s) obrigatória(s)</strong>, mas só possui{" "}
                                  <strong>{b.janelas_duplas_atuais} janela(s) dupla(s)</strong> nos dias livres{!b.autoriza_recreio_atual ? ` sem atravessar o intervalo (${recTxt})` : ""} (faltam{" "}
                                  <strong>{b.deficit_pares} dupla(s)</strong>).
                                </li>
                              );
                            }
                            if (b.tipo === "SATURACAO_PARES_TURMA_SEMANA") {
                              const tNome = nomesTurmas[b.turma_id] || `Turma ${b.turma_id}`;
                              const recTxt = b.recreio_inicio > 0 ? `#${b.recreio_inicio}–#${b.recreio_fim}` : "intervalo";
                              return (
                                <li key={`bdo-turma-${idx}`} style={{ marginBottom: 5 }}>
                                  <strong>🏫 {tNome}:</strong> concentra <strong>{b.pares_obrigatorios_exigidos} duplas obrigatórias</strong> na semana, acima do teto físico de{" "}
                                  <strong>{b.capacidade_atual_pares} duplas</strong> sem atravessar o intervalo ({recTxt}) (excedente de <strong>{b.deficit_pares} dupla(s)</strong>).
                                </li>
                              );
                            }
                            if (b.tipo === "CONGESTAO_PIVOS_DUPLAS_TURNO") {
                              const pivosTxt = (b.horarios_pivos || []).map((p) => `${p}º`).join(" e ");
                              const afetadosTxt = (b.professores_alta_carga_afetados || [])
                                .slice(0, 4)
                                .map((id) => nomesProfessores[id] || `Prof ${id}`)
                                .join(", ");
                              return (
                                <li key={`bdo-pivo-${idx}`} style={{ marginBottom: 5 }}>
                                  <strong>⚖️ Saturação dos Horários Centrais ({pivosTxt} horário):</strong> as{" "}
                                  <strong>{b.pares_obrigatorios_sem_recreio} duplas obrigatórias</strong> ocupam quase todas as vagas do {pivosTxt} horário nas turmas, faltando{" "}
                                  <strong>{b.deficit_pivos} vaga(s)</strong> para fechar a carga de {afetadosTxt || "professores 30/30"}.
                                </li>
                              );
                            }
                            return null;
                          })}
                        </ul>
                      </div>
                    )}

                    {/* DEGRAUS 1 a 3: SOLUÇÕES INTERNAS MICRO-CIRÚRGICAS 100% COMPROVADAS (ZERO TOQUE EM 'EXCLUIR') */}
                    {temSolucaoInterna100 && (
                      <div
                        style={{
                          background: "#f0fdf4",
                          border: "1.5px solid #4ade80",
                          borderRadius: 12,
                          padding: "14px 16px",
                        }}
                      >
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: "#14532d", marginBottom: 4 }}>
                          🎯 Solução Cirúrgica Comprovada para Fechar 100% Agora (Disponibilidades 100% Intactas)
                        </div>
                        <div style={{ fontSize: 12, color: "#166534", marginBottom: 12, lineHeight: 1.45 }}>
                          O motor já simulou e comprovou que {solucoes100.length > 1 ? "qualquer uma das opções cirúrgicas abaixo" : "a micro-exceção cirúrgica abaixo"} fecha{" "}
                          <strong>100% da grade ({metrics.aulas_demanda}/{metrics.aulas_demanda} aulas)</strong> sem mexer em nenhum horário marcado como <em>Excluir</em> pelos professores:
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                          {solucoes100.map((sol) => (
                            <div
                              key={sol.id}
                              style={{
                                background: "#ffffff",
                                border: "1.5px solid #16a34a",
                                borderRadius: 10,
                                padding: "12px 14px",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 12,
                                flexWrap: "wrap",
                                boxShadow: "0 2px 6px rgba(22, 163, 74, 0.08)",
                              }}
                            >
                              <div style={{ flex: 1, minWidth: 240 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 5 }}>
                                  <span
                                    style={{
                                      fontSize: 10.5,
                                      fontWeight: 800,
                                      padding: "2px 8px",
                                      borderRadius: 999,
                                      background: "#16a34a",
                                      color: "#fff",
                                    }}
                                  >
                                    ✅ COMPROVADO: {sol.alocadas}/{sol.demanda} (100%)
                                  </span>
                                  <span style={{ fontSize: 11, fontWeight: 700, color: "#0369a1" }}>
                                    🔗 {sol.pares_geminados} duplas geminadas
                                  </span>
                                  {(sol.acao_professor_tipo === "micro_recreio_dupla" ||
                                    sol.acao_professor_tipo === "autorizar_recreio_prof") && (
                                    <span
                                      style={{
                                        fontSize: 10.5,
                                        fontWeight: 800,
                                        padding: "2px 8px",
                                        borderRadius: 999,
                                        background: "#fef3c7",
                                        color: "#92400e",
                                        border: "1px solid #fcd34d",
                                      }}
                                    >
                                      ☕ 1ª Prioridade: Intervalo Cirúrgico (0 duplas perdidas)
                                    </span>
                                  )}
                                  {(sol.acao_professor_tipo === "micro_folga_dupla" ||
                                    sol.acao_professor_tipo === "relaxar_obrigatorio_prof") && (
                                    <span
                                      style={{
                                        fontSize: 10.5,
                                        fontWeight: 800,
                                        padding: "2px 8px",
                                        borderRadius: 999,
                                        background: "#eff6ff",
                                        color: "#1d4ed8",
                                        border: "1px solid #bfdbfe",
                                      }}
                                    >
                                      ⭐ Micro-Exceção por Dupla Individual
                                    </span>
                                  )}
                                  {sol.acao_professor_tipo === "micro_combo_interno" && (
                                    <span
                                      style={{
                                        fontSize: 10.5,
                                        fontWeight: 800,
                                        padding: "2px 8px",
                                        borderRadius: 999,
                                        background: "#f3e8ff",
                                        color: "#6b21a8",
                                        border: "1px solid #d8b4fe",
                                      }}
                                    >
                                      🎯 Micro-Combinação Interna
                                    </span>
                                  )}
                                  {sol.acao_professor_tipo === "estrito_sem_excecao" && (
                                    <span
                                      style={{
                                        fontSize: 10.5,
                                        fontWeight: 800,
                                        padding: "2px 8px",
                                        borderRadius: 999,
                                        background: "#dcfce7",
                                        color: "#15803d",
                                        border: "1px solid #86efac",
                                      }}
                                    >
                                      ✨ 100% Estrito Sem Exceções
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: 13, fontWeight: 800, color: "#0f172a" }}>
                                  {sol.titulo}
                                </div>
                                <div style={{ fontSize: 11.5, color: "#475569", marginTop: 3, lineHeight: 1.42 }}>
                                  {sol.descricao}
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={aplicandoSugestoesUrania}
                                onClick={() => aplicarSolucaoComprovadaUrania(sol)}
                                style={{
                                  padding: "10px 16px",
                                  borderRadius: 9,
                                  border: "none",
                                  background: "linear-gradient(135deg, #16a34a, #15803d)",
                                  color: "#fff",
                                  fontWeight: 800,
                                  fontSize: 12.5,
                                  cursor: aplicandoSugestoesUrania ? "wait" : "pointer",
                                  whiteSpace: "nowrap",
                                  boxShadow: "0 4px 12px rgba(22, 163, 74, 0.25)",
                                }}
                              >
                                ⚡ Aplicar e Fechar 100%
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* DEGRAU 4: RECEITA COMBINADA 100% (EXCLUSIVAMENTE QUANDO É IMPOSSÍVEL FECHAR 100% SEM LIBERAR HORÁRIO 'EXCLUIR') */}
                    {!temSolucaoInterna100 && diagIndisp100 && excluirPorProf.size > 0 && (
                      <div
                        style={{
                          background: "#fff7ed",
                          border: "1.5px solid #fb923c",
                          borderLeft: "5px solid #ea580c",
                          borderRadius: 12,
                          padding: "15px 17px",
                          color: "#7c2d12",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 5 }}>
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 800,
                              padding: "2px 8px",
                              borderRadius: 999,
                              background: "#ea580c",
                              color: "#fff",
                            }}
                          >
                            ✅ RECEITA 100% COMPROVADA ({diagIndisp100.alocadas}/{diagIndisp100.demanda} AULAS)
                          </span>
                          {diagIndisp100.pares_geminados > 0 && (
                            <span style={{ fontSize: 11, fontWeight: 700, color: "#9a3412" }}>
                              🔗 {diagIndisp100.pares_geminados} duplas geminadas mantidas
                            </span>
                          )}
                        </div>

                        <div style={{ fontSize: 13.5, fontWeight: 800, color: "#7c2d12", marginBottom: 4 }}>
                          🔑 Último Recurso: Ajuste Exato de Disponibilidade para Fechar 100%
                        </div>
                        <div style={{ fontSize: 12, color: "#9a3412", marginBottom: 10, lineHeight: 1.45 }}>
                          O motor esgotou todas as flexibilizações pedagógicas internas (intervalo e aulas duplas) e provou que os horários marcados como{" "}
                          <strong>Excluir</strong> impedem fisicamente o 100%. A receita mínima comprovada para fechar <strong>100%</strong> é:
                        </div>

                        <div
                          style={{
                            background: "#ffffff",
                            border: "1px solid #fed7aa",
                            borderRadius: 10,
                            padding: "12px 14px",
                          }}
                        >
                          <div style={{ fontSize: 12.2, fontWeight: 800, color: "#0f172a", marginBottom: 6 }}>
                            1️⃣ Na aba <em>1. Disponibilidades</em>, liberar apenas {diagIndisp100.slots_excluir_necessarios.length} horário(s) abaixo:
                          </div>
                          <ul style={{ margin: "0 0 10px", paddingLeft: 18, fontSize: 12, color: "#1e293b", lineHeight: 1.55 }}>
                            {Array.from(excluirPorProf.entries()).map(([pId, listaSlots]) => {
                              const pNome = nomesProfessores[pId] || `Prof ${pId}`;
                              const porDia = new Map();
                              for (const s of listaSlots) {
                                if (!porDia.has(s.dia)) porDia.set(s.dia, []);
                                porDia.get(s.dia).push(s);
                              }
                              const resumoDias = Array.from(porDia.entries())
                                .map(([d, arr]) => {
                                  const ordens = arr
                                    .map((x) => Number(x.periodo))
                                    .sort((a, b) => a - b)
                                    .map((n) => `${n}º`)
                                    .join(", ");
                                  return `${DIAS_LABEL[d] || `Dia ${d}`} (${ordens} horário)`;
                                })
                                .join(" • ");
                              return (
                                <li key={`ex-prof-${pId}`} style={{ marginBottom: 3 }}>
                                  <strong>👨‍🏫 {pNome}:</strong> liberar <strong>{resumoDias}</strong>
                                </li>
                              );
                            })}
                          </ul>

                          {(diagIndisp100.micro_quebras_total > 0 ||
                            diagIndisp100.micro_recreio_total > 0 ||
                            diagIndisp100.usou_regras_amplas) && (
                            <div
                              style={{
                                background: "#f8fafc",
                                border: "1px solid #e2e8f0",
                                borderRadius: 8,
                                padding: "8px 11px",
                                marginBottom: 10,
                                fontSize: 11.8,
                                color: "#334155",
                                lineHeight: 1.45,
                              }}
                            >
                              <strong style={{ color: "#0f172a" }}>2️⃣ Micro-ajuste pedagógico complementar incluído no fechamento 100%:</strong>
                              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                                {diagIndisp100.micro_recreio_total > 0 && (
                                  <li>
                                    ☕ Intervalo autorizado em {diagIndisp100.micro_recreio_total} dupla(s):{" "}
                                    <strong>{diagIndisp100.resumo_recreio_txt}</strong>
                                  </li>
                                )}
                                {diagIndisp100.micro_quebras_total > 0 && (
                                  <li>
                                    ⭐ Flexibilização de {diagIndisp100.micro_quebras_total} dupla(s) geminada(s):{" "}
                                    <strong>{diagIndisp100.resumo_quebras_txt}</strong>
                                  </li>
                                )}
                                {diagIndisp100.usou_regras_amplas && (
                                  <li>📐 Permissão pontual de até 3 aulas/dia onde concentrado por indisponibilidade.</li>
                                )}
                              </ul>
                            </div>
                          )}

                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <button
                              type="button"
                              disabled={aplicandoSugestoesUrania}
                              onClick={() =>
                                aplicarPreviewComIndisponibilidadeDestacada(
                                  diagIndisp100,
                                  Boolean(diagIndisp100.precisa_flex_pedagogica)
                                )
                              }
                              style={{
                                padding: "9px 15px",
                                borderRadius: 8,
                                border: "none",
                                background: "linear-gradient(135deg, #ea580c, #c2410c)",
                                color: "#ffffff",
                                fontWeight: 800,
                                fontSize: 12,
                                cursor: aplicandoSugestoesUrania ? "wait" : "pointer",
                                boxShadow: "0 3px 10px rgba(234, 88, 12, 0.22)",
                              }}
                            >
                              👁️ Abrir Grade 100% na Tela Destacando {diagIndisp100.slots_excluir_necessarios.length} Horário(s) em Vermelho (⛔)
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* DEGRAU 5: IMPOSSIBILIDADE FÍSICA DE CADASTRO / MODULAÇÃO (NEM LIBERANDO 'EXCLUIR' FECHA 100%) */}
                    {!temSolucaoInterna100 && !diagIndisp100 && (impossHard.length > 0 || naoAloc > 0) && (
                      <div
                        style={{
                          background: "#fff1f2",
                          border: "1.5px solid #fda4af",
                          borderLeft: "5px solid #e11d48",
                          borderRadius: 12,
                          padding: "14px 16px",
                          color: "#881337",
                        }}
                      >
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: "#9f1239", marginBottom: 4 }}>
                          🚫 {impossHard.length > 0
                            ? "Impossibilidade Estrutural Comprovada — Ajuste Necessário no Cadastro ou Modulação"
                            : "Limite Combinatório Atingido sob as Travas Atuais"}
                        </div>
                        <div style={{ fontSize: 12, color: "#9f1239", marginBottom: 10, lineHeight: 1.45 }}>
                          {impossHard.length > 0
                            ? "O motor comprovou matematicamente que os bloqueios estruturais abaixo impedem o fechamento em 100%:"
                            : "Todas as permutações em cadeia (Kempe e Busca Tabu) foram testadas. Verifique fixações manuais (📌), Polos Simultâneos ou tente a Busca Profunda (60s):"}
                        </div>

                        {impossHard.length > 0 && (
                          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, lineHeight: 1.55, color: "#4c0519" }}>
                            {impossHard.map((imp, idx) => {
                              if (imp.tipo === "GARGALO_COLETIVO_HALL") {
                                const diaNome = DIAS_LABEL[imp.dia] || `Dia ${imp.dia}`;
                                const perTxt =
                                  imp.periodos?.length === periodosPadrao
                                    ? `todos os horários (1º ao ${periodosPadrao}º)`
                                    : `${(imp.periodos || []).map((p) => `${p}º`).join(", ")} horário(s)`;
                                const turmasNomes = (imp.turmas_afetadas || [])
                                  .slice(0, 6)
                                  .map((id) => nomesTurmas[id] || `Turma ${id}`)
                                  .join(", ");
                                const maisT =
                                  (imp.turmas_afetadas?.length || 0) > 6
                                    ? ` (+${imp.turmas_afetadas.length - 6} turmas)`
                                    : "";
                                const profsBlq = (imp.professores_bloqueados_excluir || [])
                                  .map((id) => nomesProfessores[id] || `Prof ${id}`)
                                  .join(", ");
                                return (
                                  <li key={`imp-hall-${idx}`} style={{ marginBottom: 6 }}>
                                    <strong>Falta Coletiva de Professores na {diaNome} ({perTxt}):</strong>{" "}
                                    <strong>{imp.turmas_exigidas_simultaneas} turma(s)</strong> ({turmasNomes}{maisT}) precisam de aula ao mesmo tempo, mas há apenas{" "}
                                    <strong>{imp.professores_disponiveis} professor(es) disponível(is)</strong> para elas nesse período (faltam{" "}
                                    <strong>{imp.deficit_por_horario} professor(es) por horário</strong>).
                                    {profsBlq && (
                                      <span>
                                        {" "}Professores dessas turmas marcados com <strong>Excluir</strong> na {diaNome}:{" "}
                                        <strong>{profsBlq}</strong>.
                                      </span>
                                    )}
                                  </li>
                                );
                              }

                              if (imp.tipo === "DEFICIT_PROFESSOR_SLOTS") {
                                const pNome = nomesProfessores[imp.professor_id] || `Prof ${imp.professor_id}`;
                                const diasBlq = (imp.dias_bloqueados || []).map((d) => DIAS_LABEL[d] || `Dia ${d}`).join(", ");
                                return (
                                  <li key={`imp-prof-${idx}`} style={{ marginBottom: 6 }}>
                                    <strong>Professor com menos horários livres que aulas moduladas:</strong>{" "}
                                    <strong>{pNome}</strong> possui <strong>{imp.aulas_exigidas} aulas</strong> para lecionar, mas só tem{" "}
                                    <strong>{imp.slots_disponiveis} horários livres</strong> na semana (faltam <strong>{imp.deficit} horário(s)</strong>
                                    {diasBlq ? ` • dias bloqueados: ${diasBlq}` : ""}).
                                  </li>
                                );
                              }

                              if (imp.tipo === "SATURACAO_TURMA_DIA") {
                                const tNome = nomesTurmas[imp.turma_id] || `Turma ${imp.turma_id}`;
                                const dNome = DIAS_LABEL[imp.dia] || `Dia ${imp.dia}`;
                                const profsBlq = (imp.professores_bloqueados || [])
                                  .map((id) => nomesProfessores[id] || `Prof ${id}`)
                                  .join(", ");
                                return (
                                  <li key={`imp-sat-${idx}`} style={{ marginBottom: 6 }}>
                                    <strong>Turma sem professores suficientes na {dNome}:</strong>{" "}
                                    A turma <strong>{tNome}</strong> exige <strong>{imp.exigido_no_dia} aulas</strong> na {dNome}, mas os professores disponíveis dela somam no máximo{" "}
                                    <strong>{imp.maximo_disponivel} aulas</strong>.
                                    {profsBlq ? ` Bloqueados com Excluir na ${dNome}: ${profsBlq}.` : ""}
                                  </li>
                                );
                              }

                              if (imp.tipo === "POLO_SEM_JANELA_COMUM") {
                                const profsBlq = (imp.professores_bloqueados || [])
                                  .map((id) => nomesProfessores[id] || `Prof ${id}`)
                                  .join(", ");
                                return (
                                  <li key={`imp-polo-${idx}`} style={{ marginBottom: 6 }}>
                                    <strong>Polo Simultâneo sem janela comum livre ({imp.bloco_nome}):</strong>{" "}
                                    Exige <strong>{imp.aulas_exigidas} horário(s) simultâneos</strong>, mas só existem{" "}
                                    <strong>{imp.janelas_comuns_livres} horário(s)</strong> em que todos os professores do Polo estão livres ao mesmo tempo.
                                    {profsBlq ? ` Professores com bloqueios no Polo: ${profsBlq}.` : ""}
                                  </li>
                                );
                              }

                              if (imp.tipo === "CONFLITO_MODULACAO_POLO_SIMULTANEO") {
                                const pNome = nomesProfessores[imp.professor_id] || `Prof ${imp.professor_id}`;
                                const turmasProfTxt = (imp.turmas_professor_no_polo || [])
                                  .map((id) => nomesTurmas[id] || `Turma ${id}`)
                                  .join(", ");
                                const poloTxt = (imp.bloco_nomes || []).join(" + ") || "Polo Simultâneo";
                                return (
                                  <li key={`imp-mod-polo-${idx}`} style={{ marginBottom: 8 }}>
                                    <strong>Conflito Modulação × Polo Simultâneo ({pNome}):</strong>{" "}
                                    Possui <strong>{imp.aulas_exigidas} aulas</strong> moduladas ({imp.slots_disponiveis} horários livres), mas{" "}
                                    {imp.aulas_fora_do_polo === 0 ? (
                                      <strong>100% das turmas dele(a) ({turmasProfTxt})</strong>
                                    ) : (
                                      <span>quase todas as turmas dele(a) ({turmasProfTxt})</span>
                                    )}{" "}
                                    ficam ocupadas ao mesmo tempo durante as <strong>{imp.aulas_polo} aula(s)</strong> de <strong>{poloTxt}</strong>, deixando-o(a) obrigatoriamente sem turma livre por{" "}
                                    <strong>{imp.ociosidade_forcada} horário(s)</strong> (máximo físico possível: <strong>{imp.maximo_possivel_com_polo} aulas</strong> • faltam{" "}
                                    <strong>{imp.deficit} aula(s)</strong>).{" "}
                                    <span style={{ color: "#0f172a", fontWeight: 700 }}>
                                      👉 Como fechar 100%: na Modulação, permute pelo menos 1 turma de {pNome} com uma turma de fora desse Polo (ex.: outro ano ou outro Polo).
                                    </span>
                                  </li>
                                );
                              }

                              if (imp.tipo === "TURMA_ACIMA_CAPACIDADE") {
                                const tNome = nomesTurmas[imp.turma_id] || `Turma ${imp.turma_id}`;
                                return (
                                  <li key={`imp-cap-${idx}`} style={{ marginBottom: 6 }}>
                                    <strong>Turma acima da grade semanal ({tNome}):</strong>{" "}
                                    Possui <strong>{imp.carga_total} aulas</strong> cadastradas para um turno de <strong>{imp.capacidade_turno} horários</strong> (+{imp.deficit} excedente).
                                  </li>
                                );
                              }

                              return null;
                            })}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Rodapé Limpo de Ação do Modal Urânia+ (Zero Ciclo Infinito) */}
            <div
              style={{
                padding: "16px 26px",
                background: "#f8fafc",
                borderTop: "1px solid #e2e8f0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div>
                {typeof onAbrirReconfiguracao === "function" && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowModalDiagnosticoUrania(false);
                      onAbrirReconfiguracao();
                    }}
                    style={{
                      padding: "9px 14px",
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      background: "#fff",
                      color: "#334155",
                      fontWeight: 600,
                      fontSize: 12.5,
                      cursor: "pointer",
                    }}
                  >
                    ⚙️ Configurações Gerais
                  </button>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => setShowModalDiagnosticoUrania(false)}
                  style={{
                    padding: "10px 14px",
                    borderRadius: 9,
                    border: "1px solid #cbd5e1",
                    background: "#fff",
                    color: "#475569",
                    fontWeight: 700,
                    fontSize: 12.5,
                    cursor: "pointer",
                  }}
                >
                  👁️ Ver Grade Atual na Tela
                </button>
                <button
                  type="button"
                  disabled={salvando || aplicandoSugestoesUrania}
                  onClick={async () => {
                    await salvarRascunho();
                    setShowModalDiagnosticoUrania(false);
                  }}
                  style={{
                    padding: "10px 16px",
                    borderRadius: 9,
                    border: "1.5px solid #0284c7",
                    background: "#e0f2fe",
                    color: "#0369a1",
                    fontWeight: 800,
                    fontSize: 12.5,
                    cursor: salvando ? "wait" : "pointer",
                  }}
                >
                  {salvando ? "⏳ Salvando…" : "💾 Salvar Rascunho Atual"}
                </button>
                {tempoMaximoMs < 60000 &&
                  !(resultado?.diagnostico_certeiro?.possui_bloqueio_hard) &&
                  !(resultado?.diagnostico_certeiro?.diagnostico_indisponibilidade) &&
                  !(resultado?.diagnostico_certeiro?.solucoes_comprovadas?.some((s) => s.fecha_100)) && (
                    <button
                      type="button"
                      disabled={aplicandoSugestoesUrania}
                      onClick={() => {
                        setTempoMaximoMs(60000);
                        setShowModalDiagnosticoUrania(false);
                        executarSolver({ maxTimeMs: 60000 });
                      }}
                      style={{
                        padding: "10px 18px",
                        borderRadius: 9,
                        border: "none",
                        background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
                        color: "#fff",
                        fontWeight: 800,
                        fontSize: 12.5,
                        cursor: "pointer",
                      }}
                    >
                      ⏱️ Tentar Busca Profunda (60s)
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🛡️ Modal Clean Premium: Proteger Versão 100% Antes de Buscar Nova Combinação */}
      {showModalProtegerVersao100 && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: 20,
          }}
        >
          <div
            style={{
              background: "#ffffff",
              width: "100%",
              maxWidth: 500,
              borderRadius: 18,
              padding: "24px 28px",
              boxShadow: "0 24px 40px -10px rgba(15, 23, 42, 0.24)",
              border: "1px solid #e2e8f0",
              animation: "modalFadeIn 0.2s ease-out forwards",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 13, marginBottom: 14 }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 14,
                  background: temAlteracoesNaoSalvas ? "#dcfce7" : "#dbeafe",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 24,
                  flexShrink: 0,
                }}
              >
                {temAlteracoesNaoSalvas ? "🏆" : "🛡️"}
              </div>
              <div>
                <span
                  style={{
                    display: "inline-block",
                    fontSize: 10.5,
                    fontWeight: 800,
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                    padding: "2px 8px",
                    borderRadius: 999,
                    background: temAlteracoesNaoSalvas ? "#f0fdf4" : "#eff6ff",
                    color: temAlteracoesNaoSalvas ? "#15803d" : "#1d4ed8",
                    border: `1px solid ${temAlteracoesNaoSalvas ? "#bbf7d0" : "#bfdbfe"}`,
                    marginBottom: 4,
                  }}
                >
                  {temAlteracoesNaoSalvas ? "Horário 100% Fechado • Não Salvo" : "Horário 100% Já Salvo"}
                </span>
                <h3 style={{ margin: 0, color: "#0f172a", fontSize: 17.5, fontWeight: 800, lineHeight: 1.25 }}>
                  {temAlteracoesNaoSalvas
                    ? "Salvar esta versão 100% antes de gerar outra?"
                    : "Sua versão 100% atual já está salva!"}
                </h3>
              </div>
            </div>

            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: 12,
                padding: "10px 14px",
                marginBottom: 14,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 8,
                fontSize: 12,
                color: "#334155",
              }}
            >
              <span>
                <strong>✅ {metrics.aulas_alocadas}/{metrics.aulas_demanda} aulas</strong> (100%)
              </span>
              <span>
                <strong>🔗 {metrics.pares_geminados ?? 0}</strong> duplas geminadas
              </span>
              <span>
                <strong>⏱️ {metrics.janelas_docentes ?? 0}</strong> janelas docentes
              </span>
            </div>

            <p style={{ margin: "0 0 22px", color: "#475569", fontSize: 13.5, lineHeight: 1.55 }}>
              {temAlteracoesNaoSalvas
                ? "O motor vai explorar uma combinação inédita diferente da atual. Salvando esta versão agora, se você gostar menos da nova distribuição, volta para esta em 1 clique."
                : "Este horário atual já está salvo com segurança. O motor vai buscar uma nova combinação distinta para você comparar — e, se preferir a atual, você volta para ela em 1 clique."}
            </p>

            <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 9, flexWrap: "wrap" }}>
              <button
                type="button"
                disabled={salvandoAntesDeRegerar}
                onClick={() => setShowModalProtegerVersao100(false)}
                style={{
                  padding: "10px 14px",
                  borderRadius: 9,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  color: "#475569",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>

              {temAlteracoesNaoSalvas && (
                <button
                  type="button"
                  disabled={salvandoAntesDeRegerar}
                  onClick={gerarNovaVersaoSemSalvarNoBanco}
                  style={{
                    padding: "10px 14px",
                    borderRadius: 9,
                    border: "1px solid #cbd5e1",
                    background: "#f8fafc",
                    color: "#334155",
                    fontWeight: 700,
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  Gerar sem Salvar
                </button>
              )}

              <button
                type="button"
                disabled={salvandoAntesDeRegerar}
                onClick={confirmarSalvarEGerarNovaVersao}
                style={{
                  padding: "10px 18px",
                  borderRadius: 9,
                  border: "none",
                  background: temAlteracoesNaoSalvas
                    ? "linear-gradient(135deg, #16a34a, #15803d)"
                    : "linear-gradient(135deg, #2563eb, #1d4ed8)",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: 13,
                  cursor: salvandoAntesDeRegerar ? "wait" : "pointer",
                  boxShadow: temAlteracoesNaoSalvas
                    ? "0 4px 12px rgba(22, 163, 74, 0.25)"
                    : "0 4px 12px rgba(37, 99, 235, 0.25)",
                }}
              >
                {salvandoAntesDeRegerar
                  ? "⏳ Salvando e iniciando…"
                  : temAlteracoesNaoSalvas
                    ? "💾 Salvar Atual e Gerar Nova"
                    : "⚡ Buscar Nova Versão Distinta"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🚀 Modal Premium para Publicar Grade */}
      {showModalPublicar && (
        <div style={{
          position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh",
          background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 9999, padding: 20,
        }}>
          <div style={{
            background: "#fff", width: "100%", maxWidth: 420, borderRadius: 16,
            padding: "24px 28px", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
            animation: "modalFadeIn 0.2s ease-out forwards",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
              <div style={{
                width: 48, height: 48, borderRadius: "50%", background: "#dcfce7",
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24,
              }}>
                🌐
              </div>
              <h3 style={{ margin: 0, color: "#0f172a", fontSize: 18, fontWeight: 700 }}>
                Publicar Grade?
              </h3>
            </div>

            <p style={{ margin: "0 0 24px 0", color: "#475569", fontSize: 14, lineHeight: 1.5 }}>
              A grade atualmente exibida na tela será salva e promovida a oficial, ficando acessível a todos os professores e alunos. Deseja confirmar a publicação?
            </p>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
              <button
                onClick={() => setShowModalPublicar(false)}
                style={{
                  padding: "10px 16px", borderRadius: 8, border: "1px solid #cbd5e1",
                  background: "#fff", color: "#475569", fontWeight: 600, fontSize: 14,
                  cursor: "pointer", transition: "all 0.15s",
                }}
              >
                Cancelar
              </button>
              <button
                onClick={executarPublicacao}
                style={{
                  padding: "10px 20px", borderRadius: 8, border: "none",
                  background: "#16a34a", color: "#fff", fontWeight: 600, fontSize: 14,
                  cursor: "pointer", transition: "all 0.15s",
                }}
              >
                Sim, Publicar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🗂️ Modal Rápido ETAPA 4: Salvar Grade Atual em Cenário A, B, C ou Extra */}
      {showModalSalvarCenario && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: 20,
          }}
        >
          <form
            onSubmit={executarSalvarCenarioRapido}
            style={{
              background: "#fff",
              width: "100%",
              maxWidth: 440,
              borderRadius: 16,
              padding: "22px 26px",
              boxShadow: "0 20px 30px rgba(15, 23, 42, 0.22)",
              display: "flex",
              flexDirection: "column",
              gap: 14,
              animation: "modalFadeIn 0.2s ease-out forwards",
            }}
          >
            <div>
              <h3 style={{ margin: 0, color: "#0f172a", fontSize: 17, fontWeight: 800 }}>
                🗂️ Salvar Grade em Cenário ({turno.toUpperCase()})
              </h3>
              <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 12 }}>
                Salva exatamente os horários exibidos na tela agora para comparar lado a lado sem alterar o horário publicado oficial.
              </p>
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                Slot do Cenário
              </label>
              <select
                value={formCenario.codigo_cenario}
                onChange={(e) => {
                  const cod = e.target.value;
                  setFormCenario((prev) => ({
                    ...prev,
                    codigo_cenario: cod,
                    nome:
                      ["A", "B", "C"].includes(cod)
                        ? `Cenário ${cod} — ${turno.charAt(0).toUpperCase() + turno.slice(1)}`
                        : `Proposta Alternativa (${new Date().toLocaleDateString("pt-BR")})`,
                  }));
                }}
                style={{ width: "100%", padding: "9px 10px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
              >
                <option value="A">Cenário A (Proposta Principal)</option>
                <option value="B">Cenário B (Proposta Alternativa 2)</option>
                <option value="C">Cenário C (Proposta Alternativa 3)</option>
                <option value="CUSTOM">Cenário Extra Personalizado</option>
              </select>
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                Título do Cenário *
              </label>
              <input
                required
                type="text"
                value={formCenario.nome}
                onChange={(e) => setFormCenario((prev) => ({ ...prev, nome: e.target.value }))}
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                Observação Pedagógica (opcional)
              </label>
              <input
                type="text"
                placeholder="Ex.: Menos janelas na equipe de Matemática"
                value={formCenario.descricao}
                onChange={(e) => setFormCenario((prev) => ({ ...prev, descricao: e.target.value }))}
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 13 }}
              />
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={formCenario.favorito}
                onChange={(e) => setFormCenario((prev) => ({ ...prev, favorito: e.target.checked }))}
              />
              ⭐ Destacar como favorito para aprovação da Direção
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 4 }}>
              <button
                type="button"
                onClick={() => setShowModalSalvarCenario(false)}
                style={{
                  padding: "9px 15px",
                  borderRadius: 8,
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  color: "#475569",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvandoCenario}
                style={{
                  padding: "9px 18px",
                  borderRadius: 8,
                  border: "none",
                  background: "#6d28d9",
                  color: "#fff",
                  fontWeight: 800,
                  fontSize: 13,
                  cursor: salvandoCenario ? "wait" : "pointer",
                }}
              >
                {salvandoCenario ? "Salvando…" : "💾 Salvar Cenário"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── MODAL PREMIUM DE CELEBRAÇÃO 100% (PADRÃO ACIMA DO URÂNIA + FANFARRA WEB AUDIO) ── */}
      {showModalSucesso100 && resultado && (
        <div
          onClick={() => fecharModalSucessoEAbrirRefinamento(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1300,
            background: "rgba(15, 23, 42, 0.58)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 18,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 540,
              background: "#ffffff",
              borderRadius: 20,
              overflow: "hidden",
              boxShadow: "0 25px 60px rgba(5, 150, 105, 0.28), 0 10px 25px rgba(15, 23, 42, 0.22)",
              border: "1px solid #a7f3d0",
              animation: "modalFadeIn 0.26s cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          >
            {/* Cabeçalho Esmeralda Premium */}
            <div
              style={{
                position: "relative",
                background: "linear-gradient(135deg, #064e3b 0%, #059669 55%, #10b981 100%)",
                padding: "26px 26px 24px",
                textAlign: "center",
                color: "#ffffff",
              }}
            >
              {/* Controles discretos no topo direito (Som ON/OFF + Fechar) */}
              <div style={{ position: "absolute", top: 14, right: 14, display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !somSucessoAtivo;
                    setSomSucessoAtivo(nextVal);
                    try {
                      localStorage.setItem("educa_horarios_som_100", nextVal ? "on" : "off");
                    } catch {}
                    if (nextVal) tocarFanfarraSucesso100();
                  }}
                  title={somSucessoAtivo ? "Toque sonoro de 100% ativado (clique para silenciar)" : "Clique para ativar o toque sonoro de 100%"}
                  style={{
                    padding: "4px 9px",
                    borderRadius: 999,
                    border: "1px solid rgba(255,255,255,0.28)",
                    background: "rgba(255,255,255,0.14)",
                    color: "#ffffff",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {somSucessoAtivo ? "🔊 Som" : "🔇 Mudo"}
                </button>
                <button
                  type="button"
                  onClick={() => fecharModalSucessoEAbrirRefinamento(false)}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 999,
                    border: "none",
                    background: "rgba(255,255,255,0.16)",
                    color: "#ffffff",
                    fontSize: 14,
                    fontWeight: 800,
                    cursor: "pointer",
                  }}
                >
                  ✕
                </button>
              </div>

              <div
                style={{
                  width: 68,
                  height: 68,
                  margin: "0 auto 12px",
                  borderRadius: 20,
                  background: "rgba(255, 255, 255, 0.18)",
                  border: "2px solid rgba(255, 255, 255, 0.4)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 34,
                  boxShadow: "0 8px 24px rgba(0, 0, 0, 0.15)",
                  animation: "victoryBadgePop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1)",
                }}
              >
                🏆
              </div>

              <div
                style={{
                  display: "inline-block",
                  padding: "3px 12px",
                  borderRadius: 999,
                  background: "rgba(254, 243, 199, 0.22)",
                  border: "1px solid rgba(253, 230, 138, 0.55)",
                  color: "#fef3c7",
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: "0.05em",
                  textTransform: "uppercase",
                  marginBottom: 8,
                }}
              >
                ✨ Grade 100% Fechada com Sucesso
              </div>

              <h3 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 800, color: "#ffffff" }}>
                Parabéns! Seu horário ficou perfeito!
              </h3>
              <p style={{ margin: 0, fontSize: 13.5, color: "rgba(255,255,255,0.92)", lineHeight: 1.5 }}>
                Todas as <strong>{metrics.aulas_alocadas}</strong> aulas do turno{" "}
                <strong style={{ textTransform: "capitalize" }}>{turno}</strong> foram alocadas com zero conflitos.
              </p>
            </div>

            {/* Corpo Clean com 3 Indicadores de Excelência */}
            <div style={{ padding: "22px 24px 24px" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: 10,
                  marginBottom: 16,
                }}
              >
                <div
                  style={{
                    background: "#f0fdf4",
                    border: "1px solid #bbf7d0",
                    borderRadius: 12,
                    padding: "12px 10px",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontSize: 19, fontWeight: 800, color: "#15803d" }}>100%</div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#166534", marginTop: 2 }}>
                    {metrics.aulas_alocadas}/{metrics.aulas_demanda} Aulas
                  </div>
                </div>

                <div
                  style={{
                    background: "#f0f9ff",
                    border: "1px solid #bae6fd",
                    borderRadius: 12,
                    padding: "12px 10px",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontSize: 19, fontWeight: 800, color: "#0369a1" }}>
                    {metrics.pares_geminados ?? 0}
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#075985", marginTop: 2 }}>
                    Duplas Geminadas
                  </div>
                </div>

                <div
                  style={{
                    background: "#f5f3ff",
                    border: "1px solid #ddd6fe",
                    borderRadius: 12,
                    padding: "12px 10px",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontSize: 19, fontWeight: 800, color: "#6d28d9" }}>Zero</div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#5b21b6", marginTop: 2 }}>
                    Choques ou Pendências
                  </div>
                </div>
              </div>

              {(resultado.warnings_payload || []).length > 0 && (
                <div
                  style={{
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: 10,
                    padding: "10px 14px",
                    fontSize: 12.5,
                    color: "#334155",
                    marginBottom: 18,
                    lineHeight: 1.5,
                    textAlign: "center",
                  }}
                >
                  ⚡ <strong>Alta complexidade vencida:</strong> inclusive os{" "}
                  <strong>{resultado.warnings_payload.length} professores</strong> com carga máxima no turno foram encaixados respeitando 100% das disponibilidades.
                </div>
              )}

              {resultado.otimizacao_docente_pos100?.aplicavel &&
                (resultado.otimizacao_docente_pos100.melhorias || []).length > 0 && (
                  <div
                    style={{
                      background: "linear-gradient(135deg, #eef2ff 0%, #f5f3ff 100%)",
                      border: "1px solid #c7d2fe",
                      borderRadius: 10,
                      padding: "10px 14px",
                      fontSize: 12.5,
                      color: "#312e81",
                      marginBottom: 16,
                      lineHeight: 1.5,
                      textAlign: "center",
                    }}
                  >
                    ✨ <strong>Otimização nos bastidores pronta:</strong> encontramos melhorias extras de folga/janelas para{" "}
                    <strong>{resultado.otimizacao_docente_pos100.melhorias.length} professor(es)</strong> — você poderá revisá-las logo a seguir!
                  </div>
                )}

              {/* Ações Orientadas */}
              <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
                <button
                  type="button"
                  disabled={salvando}
                  onClick={async () => {
                    await salvarRascunho();
                    fecharModalSucessoEAbrirRefinamento(false);
                  }}
                  style={{
                    width: "100%",
                    padding: "12px 18px",
                    borderRadius: 11,
                    border: "none",
                    background: "linear-gradient(135deg, #059669, #047857)",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: 14,
                    cursor: salvando ? "wait" : "pointer",
                    boxShadow: "0 6px 16px rgba(5, 150, 105, 0.28)",
                  }}
                >
                  {salvando ? "Salvando Rascunho…" : "💾 Salvar Rascunho e Continuar"}
                </button>

                <div style={{ display: "flex", gap: 9 }}>
                  <button
                    type="button"
                    onClick={() => fecharModalSucessoEAbrirRefinamento(true)}
                    style={{
                      flex: 1,
                      padding: "10px 14px",
                      borderRadius: 10,
                      border: "1px solid #cbd5e1",
                      background: "#f8fafc",
                      color: "#1e293b",
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: "pointer",
                    }}
                  >
                    🖨️ Imprimir / Exportar PDF
                  </button>

                  <button
                    type="button"
                    onClick={() => fecharModalSucessoEAbrirRefinamento(false)}
                    style={{
                      flex: 1,
                      padding: "10px 14px",
                      borderRadius: 10,
                      border: "1px solid #e2e8f0",
                      background: "#ffffff",
                      color: "#475569",
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: "pointer",
                    }}
                  >
                    {resultado.otimizacao_docente_pos100?.aplicavel
                      ? "✨ Ver Melhorias Docentes →"
                      : "👁️ Explorar Grade na Tela"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL CLEAN PÓS-100%: 3 ESTÁGIOS (1. SELEÇÃO -> 2. BARRA DE EXECUÇÃO -> 3. RELATÓRIO DE CONQUISTAS) ── */}
      {showModalOtimizacaoDocente &&
        (faseModalOtimizacao !== "selecao" ||
          (resultado?.otimizacao_docente_pos100?.aplicavel &&
            Array.isArray(resultado.otimizacao_docente_pos100.melhorias))) && (
          <div
            onClick={() => {
              if (!aplicandoOtimizacaoDocente) setShowModalOtimizacaoDocente(false);
            }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 1310,
              background: "rgba(15, 23, 42, 0.58)",
              backdropFilter: "blur(4px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 18,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "100%",
                maxWidth: 660,
                maxHeight: "88vh",
                display: "flex",
                flexDirection: "column",
                background: "#ffffff",
                borderRadius: 20,
                overflow: "hidden",
                boxShadow: "0 25px 60px rgba(30, 27, 75, 0.32)",
                border:
                  faseModalOtimizacao === "concluido" && (relatorioOtimizacaoDocente?.aplicadosCount || 0) > 0
                    ? "1.5px solid #6ee7b7"
                    : "1px solid #c7d2fe",
                animation: "modalFadeIn 0.24s cubic-bezier(0.16, 1, 0.3, 1)",
              }}
            >
              {/* =========================================================================
                  ESTÁGIO 2: EXECUTANDO (BARRA DE CARREGAMENTO + AUDITORIA PASSO A PASSO)
                  ========================================================================= */}
              {faseModalOtimizacao === "executando" && (
                <div style={{ padding: "28px 28px 26px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: 14,
                        background: "linear-gradient(135deg, #4f46e5, #3730a3)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                        boxShadow: "0 6px 16px rgba(79, 70, 229, 0.28)",
                      }}
                    >
                      <div
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: "50%",
                          border: "3px solid rgba(255,255,255,0.32)",
                          borderTopColor: "#ffffff",
                          animation: "spin 0.75s linear infinite",
                        }}
                      />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          color: "#4f46e5",
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                        }}
                      >
                        ⚡ Motor de Refinamento Docente em Execução
                      </div>
                      <h3 style={{ margin: "3px 0 2px", fontSize: 18, fontWeight: 800, color: "#0f172a" }}>
                        Otimizando agendas sem quebrar nenhuma regra da grade 100%…
                      </h3>
                      <div style={{ fontSize: 12.5, color: "#475569", fontWeight: 600 }}>
                        {progressoOtimizacaoUI.etapaTexto || "Executando permutações validadas…"}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: 16,
                        fontWeight: 800,
                        color: "#4f46e5",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {progressoOtimizacaoUI.pct}%
                    </span>
                  </div>

                  {/* Barra de Progresso Animada */}
                  <div
                    style={{
                      width: "100%",
                      height: 11,
                      borderRadius: 999,
                      background: "#e2e8f0",
                      overflow: "hidden",
                      marginBottom: 18,
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(8, Math.min(100, progressoOtimizacaoUI.pct))}%`,
                        height: "100%",
                        borderRadius: 999,
                        background: "linear-gradient(90deg, #4f46e5 0%, #6366f1 55%, #10b981 100%)",
                        transition: "width 0.22s ease-out",
                      }}
                    />
                  </div>

                  {/* Lista ao Vivo dos Professores Sendo Processados */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      maxHeight: 260,
                      overflowY: "auto",
                      background: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      borderRadius: 12,
                      padding: "12px 14px",
                    }}
                  >
                    {(progressoOtimizacaoUI.itensStatus || []).map((it) => {
                      const isOk = it.status === "sucesso";
                      const isBloq = it.status === "bloqueado";
                      return (
                        <div
                          key={it.professor_id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 10,
                            padding: "8px 10px",
                            borderRadius: 9,
                            background: isOk ? "#ecfdf5" : isBloq ? "#fffbeb" : "#ffffff",
                            border: `1px solid ${isOk ? "#a7f3d0" : isBloq ? "#fde68a" : "#e2e8f0"}`,
                            fontSize: 12.5,
                          }}
                        >
                          <span style={{ fontWeight: 700, color: "#1e293b" }}>
                            {isOk ? "✅" : isBloq ? "⚠️" : "⏳"} 👨‍🏫 {it.professor_nome}
                          </span>
                          <span
                            style={{
                              fontSize: 11.5,
                              fontWeight: 700,
                              color: isOk ? "#047857" : isBloq ? "#b45309" : "#4f46e5",
                            }}
                          >
                            {it.resumo}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* =========================================================================
                  ESTÁGIO 3: CONCLUÍDO (RELATÓRIO EXECUTIVO DO QUE DEU CERTO / QUANTAS APLICADAS)
                  ========================================================================= */}
              {faseModalOtimizacao === "concluido" && relatorioOtimizacaoDocente && (() => {
                const rel = relatorioOtimizacaoDocente;
                const teveSucesso = rel.aplicadosCount > 0;
                const tudoCerto = rel.aplicadosCount === rel.solicitadosCount && rel.aplicadosCount > 0;

                return (
                  <>
                    {/* Cabeçalho de Resultado */}
                    <div
                      style={{
                        background: teveSucesso
                          ? "linear-gradient(135deg, #064e3b 0%, #047857 55%, #10b981 100%)"
                          : "linear-gradient(135deg, #334155 0%, #475569 100%)",
                        padding: "20px 24px",
                        color: "#ffffff",
                        display: "flex",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        gap: 14,
                      }}
                    >
                      <div>
                        <div
                          style={{
                            display: "inline-block",
                            padding: "3px 10px",
                            borderRadius: 999,
                            background: "rgba(255,255,255,0.18)",
                            border: "1px solid rgba(255,255,255,0.35)",
                            color: "#ecfdf5",
                            fontSize: 10.5,
                            fontWeight: 800,
                            letterSpacing: "0.04em",
                            textTransform: "uppercase",
                            marginBottom: 6,
                          }}
                        >
                          {teveSucesso
                            ? "✅ Refinamento Concluído • Grade 100% Intacta • 0 Conflitos"
                            : "ℹ️ Diagnóstico de Compactação Concluído • Grade 100% Mantida"}
                        </div>
                        <h3 style={{ margin: "0 0 4px", fontSize: 19, fontWeight: 800, color: "#ffffff" }}>
                          {tudoCerto
                            ? `Sucesso total! ${rel.aplicadosCount} de ${rel.solicitadosCount} melhoria(s) aplicada(s) na grade!`
                            : teveSucesso
                              ? `Concluído: ${rel.aplicadosCount} de ${rel.solicitadosCount} melhoria(s) aplicada(s) com sucesso!`
                              : `Nenhuma permutação adicional pôde ser aplicada (0 de ${rel.solicitadosCount})`}
                        </h3>
                        <p style={{ margin: 0, fontSize: 12.5, color: "rgba(255,255,255,0.9)", lineHeight: 1.45 }}>
                          {teveSucesso
                            ? "A grade abaixo já foi atualizada automaticamente na visão Por Professor, preservando 100% das aulas alocadas, disponibilidades e regras pedagógicas."
                            : "Todas as cadeias de troca foram testadas, mas a grade atual já está no limite físico imposto pelas disponibilidades e regras ativas."}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowModalOtimizacaoDocente(false)}
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 999,
                          border: "none",
                          background: "rgba(255,255,255,0.18)",
                          color: "#ffffff",
                          fontSize: 14,
                          fontWeight: 800,
                          cursor: "pointer",
                          flexShrink: 0,
                        }}
                      >
                        ✕
                      </button>
                    </div>

                    {/* Placar Resumo das Conquistas */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                        gap: 10,
                        padding: "14px 24px",
                        background: "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <div
                        style={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: 12,
                          padding: "10px 12px",
                          textAlign: "center",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 20,
                            fontWeight: 800,
                            color: teveSucesso ? "#059669" : "#64748b",
                          }}
                        >
                          {rel.aplicadosCount}/{rel.solicitadosCount}
                        </div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b" }}>
                          Agendas Otimizadas
                        </div>
                      </div>

                      <div
                        style={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: 12,
                          padding: "10px 12px",
                          textAlign: "center",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 20,
                            fontWeight: 800,
                            color: rel.diasGanhos > 0 ? "#15803d" : "#64748b",
                          }}
                        >
                          +{rel.diasGanhos}
                        </div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b" }}>
                          Dia(s) Livre(s) Ganho(s)
                        </div>
                      </div>

                      <div
                        style={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: 12,
                          padding: "10px 12px",
                          textAlign: "center",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 20,
                            fontWeight: 800,
                            color: rel.janelasElim > 0 ? "#4f46e5" : "#64748b",
                          }}
                        >
                          -{rel.janelasElim}
                        </div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b" }}>
                          Janela(s) Eliminada(s)
                        </div>
                      </div>
                    </div>

                    {/* Detalhamento Nominal: Quem Deu Certo e Eventuais Impedimentos */}
                    <div
                      style={{
                        padding: "16px 24px",
                        overflowY: "auto",
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                        flex: 1,
                      }}
                    >
                      {(rel.aplicados || []).map((m) => {
                        const ganhouDia = m.dias_depois < m.dias_antes;
                        return (
                          <div
                            key={`ok-${m.professor_id}`}
                            style={{
                              padding: "12px 14px",
                              borderRadius: 12,
                              border: "1.5px solid #86efac",
                              background: "#f0fdf4",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                flexWrap: "wrap",
                                gap: 8,
                                marginBottom: 8,
                              }}
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <span
                                  style={{
                                    padding: "2px 8px",
                                    borderRadius: 6,
                                    background: "#16a34a",
                                    color: "#ffffff",
                                    fontSize: 10.5,
                                    fontWeight: 800,
                                  }}
                                >
                                  ✅ APLICADO
                                </span>
                                <span style={{ fontSize: 13.5, fontWeight: 800, color: "#064e3b" }}>
                                  👨‍🏫 {m.professor_nome}
                                </span>
                                <span
                                  style={{
                                    padding: "2px 9px",
                                    borderRadius: 999,
                                    background: "#dcfce7",
                                    color: "#15803d",
                                    fontSize: 11,
                                    fontWeight: 800,
                                    border: "1px solid #86efac",
                                  }}
                                >
                                  {ganhouDia
                                    ? `🎉 +${m.dias_antes - m.dias_depois} dia livre (${(m.dias_liberados_nomes || []).join(", ")})`
                                    : `⚡ -${m.janelas_antes - m.janelas_depois} janela(s) eliminada(s)`}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => focarProfessorOtimizadoNaGrade(m.professor_id)}
                                style={{
                                  padding: "4px 10px",
                                  borderRadius: 7,
                                  border: "1px solid #10b981",
                                  background: "#ffffff",
                                  color: "#047857",
                                  fontSize: 11.5,
                                  fontWeight: 800,
                                  cursor: "pointer",
                                }}
                              >
                                👁️ Ver Nova Agenda →
                              </button>
                            </div>

                            <div
                              style={{
                                display: "grid",
                                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                                gap: 8,
                                fontSize: 12,
                              }}
                            >
                              <div
                                style={{
                                  padding: "6px 10px",
                                  borderRadius: 8,
                                  background: "#ffffff",
                                  border: "1px solid #cbd5e1",
                                  color: "#64748b",
                                }}
                              >
                                <strong style={{ display: "block", fontSize: 10, textTransform: "uppercase" }}>
                                  Como estava
                                </strong>
                                {m.detalhe_antes}
                              </div>
                              <div
                                style={{
                                  padding: "6px 10px",
                                  borderRadius: 8,
                                  background: "#ffffff",
                                  border: "1px solid #6ee7b7",
                                  color: "#065f46",
                                  fontWeight: 700,
                                }}
                              >
                                <strong style={{ display: "block", fontSize: 10, textTransform: "uppercase", color: "#059669" }}>
                                  Como ficou agora (100% ativo)
                                </strong>
                                {m.detalhe_depois}
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {(rel.naoAplicados || []).map((na) => (
                        <div
                          key={`na-${na.professor_id}`}
                          style={{
                            padding: "11px 14px",
                            borderRadius: 12,
                            border: "1px solid #fde68a",
                            background: "#fffbeb",
                            fontSize: 12,
                            color: "#92400e",
                          }}
                        >
                          <div style={{ fontWeight: 800, marginBottom: 3, color: "#78350f" }}>
                            ⚠️ 👨‍🏫 {na.professor_nome} — Não aplicado
                          </div>
                          <div style={{ lineHeight: 1.45 }}>{na.motivo}</div>
                        </div>
                      ))}
                    </div>

                    {/* Rodapé do Relatório Final */}
                    <div
                      style={{
                        padding: "14px 24px",
                        borderTop: "1px solid #e2e8f0",
                        background: "#f8fafc",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 10,
                      }}
                    >
                      {teveSucesso && undoStack.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            desfazerEdicao();
                            setRelatorioOtimizacaoDocente(null);
                            setShowModalOtimizacaoDocente(false);
                          }}
                          style={{
                            padding: "9px 14px",
                            borderRadius: 10,
                            border: "1px solid #cbd5e1",
                            background: "#ffffff",
                            color: "#475569",
                            fontWeight: 700,
                            fontSize: 12.5,
                            cursor: "pointer",
                          }}
                        >
                          ↩️ Desfazer Melhorias
                        </button>
                      ) : (
                        <div />
                      )}

                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        {teveSucesso && temAlteracoesNaoSalvas && (
                          <button
                            type="button"
                            disabled={salvando}
                            onClick={async () => {
                              await salvarRascunho();
                              setShowModalOtimizacaoDocente(false);
                            }}
                            style={{
                              padding: "10px 16px",
                              borderRadius: 10,
                              border: "1px solid #059669",
                              background: "#ecfdf5",
                              color: "#065f46",
                              fontWeight: 800,
                              fontSize: 13,
                              cursor: salvando ? "wait" : "pointer",
                            }}
                          >
                            {salvando ? "Salvando…" : "💾 Salvar Rascunho Otimizado"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowModalOtimizacaoDocente(false)}
                          style={{
                            padding: "10px 20px",
                            borderRadius: 10,
                            border: "none",
                            background: teveSucesso
                              ? "linear-gradient(135deg, #059669 0%, #047857 100%)"
                              : "#334155",
                            color: "#ffffff",
                            fontWeight: 800,
                            fontSize: 13.5,
                            cursor: "pointer",
                            boxShadow: teveSucesso ? "0 6px 16px rgba(5, 150, 105, 0.25)" : "none",
                          }}
                        >
                          {teveSucesso ? "✓ Concluir e Conferir Agendas" : "Entendi, Fechar"}
                        </button>
                      </div>
                    </div>
                  </>
                );
              })()}

              {/* =========================================================================
                  ESTÁGIO 1: SELEÇÃO DAS MELHORIAS PROPOSTAS (ANTES DE EXECUTAR)
                  ========================================================================= */}
              {faseModalOtimizacao === "selecao" &&
                resultado?.otimizacao_docente_pos100?.aplicavel &&
                Array.isArray(resultado.otimizacao_docente_pos100.melhorias) && (
                  <>
                    {/* Cabeçalho Índigo Clean */}
                    <div
                      style={{
                        background: "linear-gradient(135deg, #1e1b4b 0%, #3730a3 55%, #4f46e5 100%)",
                        padding: "20px 24px",
                        color: "#ffffff",
                        display: "flex",
                        alignItems: "flex-start",
                        justifyContent: "space-between",
                        gap: 14,
                      }}
                    >
                      <div>
                        <div
                          style={{
                            display: "inline-block",
                            padding: "3px 10px",
                            borderRadius: 999,
                            background: "rgba(167, 243, 208, 0.18)",
                            border: "1px solid rgba(110, 231, 183, 0.45)",
                            color: "#a7f3d0",
                            fontSize: 10.5,
                            fontWeight: 800,
                            letterSpacing: "0.04em",
                            textTransform: "uppercase",
                            marginBottom: 6,
                          }}
                        >
                          ✨ Refinamento Pós-100% nos Bastidores • 100% das Regras Preservadas
                        </div>
                        <h3 style={{ margin: "0 0 4px", fontSize: 19, fontWeight: 800, color: "#ffffff" }}>
                          Podemos melhorar a agenda de {resultado.otimizacao_docente_pos100.melhorias.length} professor(es)!
                        </h3>
                        <p style={{ margin: 0, fontSize: 12.5, color: "rgba(255,255,255,0.88)", lineHeight: 1.45 }}>
                          Sem alterar o fechamento 100% das turmas nem violar disponibilidades ou aulas duplas obrigatórias,
                          encontramos permutações que liberam dias de folga e eliminam janelas críticas:
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowModalOtimizacaoDocente(false)}
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 999,
                          border: "none",
                          background: "rgba(255,255,255,0.16)",
                          color: "#ffffff",
                          fontSize: 14,
                          fontWeight: 800,
                          cursor: "pointer",
                          flexShrink: 0,
                        }}
                      >
                        ✕
                      </button>
                    </div>

                    {/* Barra Resumo de Ganho Global */}
                    <div
                      style={{
                        background: "#f8fafc",
                        borderBottom: "1px solid #e2e8f0",
                        padding: "10px 24px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 10,
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        {(resultado.otimizacao_docente_pos100.dias_folga_ganhos_total || 0) > 0 && (
                          <span
                            style={{
                              padding: "3px 10px",
                              borderRadius: 999,
                              background: "#dcfce7",
                              color: "#166534",
                              fontWeight: 800,
                            }}
                          >
                            🎉 +{resultado.otimizacao_docente_pos100.dias_folga_ganhos_total} dia(s) inteiro(s) de folga ganho(s)
                          </span>
                        )}
                        {(resultado.otimizacao_docente_pos100.janelas_eliminadas_total || 0) > 0 && (
                          <span
                            style={{
                              padding: "3px 10px",
                              borderRadius: 999,
                              background: "#e0e7ff",
                              color: "#3730a3",
                              fontWeight: 800,
                            }}
                          >
                            ⚡ -{resultado.otimizacao_docente_pos100.janelas_eliminadas_total} janela(s) eliminada(s) no turno
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const lista = resultado.otimizacao_docente_pos100.melhorias || [];
                          const todosMarcados = lista.every((m) => Boolean(profsSelecionadosOtimizacao[m.professor_id]));
                          const next = {};
                          for (const m of lista) next[m.professor_id] = !todosMarcados;
                          setProfsSelecionadosOtimizacao(next);
                        }}
                        style={{
                          border: "none",
                          background: "transparent",
                          color: "#4f46e5",
                          fontWeight: 700,
                          fontSize: 12,
                          cursor: "pointer",
                          padding: 0,
                        }}
                      >
                        Alternar seleção
                      </button>
                    </div>

                    {/* Lista de Professores Beneficiados (Antes × Depois) */}
                    <div
                      style={{
                        padding: "16px 24px",
                        overflowY: "auto",
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                        flex: 1,
                      }}
                    >
                      {resultado.otimizacao_docente_pos100.melhorias.map((m) => {
                        const marcado = Boolean(profsSelecionadosOtimizacao[m.professor_id]);
                        const ganhouDia = m.dias_depois < m.dias_antes;
                        return (
                          <label
                            key={m.professor_id}
                            style={{
                              display: "flex",
                              alignItems: "flex-start",
                              gap: 12,
                              padding: "12px 14px",
                              borderRadius: 12,
                              border: marcado ? "1.5px solid #818cf8" : "1px solid #e2e8f0",
                              background: marcado ? "#f8faff" : "#ffffff",
                              cursor: "pointer",
                              transition: "all 0.15s",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={marcado}
                              onChange={(e) =>
                                setProfsSelecionadosOtimizacao((prev) => ({
                                  ...prev,
                                  [m.professor_id]: e.target.checked,
                                }))
                              }
                              style={{ marginTop: 3, width: 16, height: 16, accentColor: "#4f46e5", cursor: "pointer" }}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  flexWrap: "wrap",
                                  gap: 8,
                                  marginBottom: 6,
                                }}
                              >
                                <span style={{ fontSize: 13.5, fontWeight: 800, color: "#1e293b" }}>
                                  👨‍🏫 {m.professor_nome}{" "}
                                  <span style={{ fontSize: 11.5, fontWeight: 600, color: "#64748b" }}>
                                    ({m.total_aulas} aulas/sem)
                                  </span>
                                </span>
                                <span
                                  style={{
                                    padding: "2px 9px",
                                    borderRadius: 999,
                                    background: ganhouDia ? "#dcfce7" : "#e0e7ff",
                                    color: ganhouDia ? "#15803d" : "#3730a3",
                                    fontSize: 11,
                                    fontWeight: 800,
                                  }}
                                >
                                  {ganhouDia
                                    ? `🎉 +${m.dias_antes - m.dias_depois} dia livre (${(m.dias_liberados_nomes || []).join(", ")})`
                                    : `⚡ -${m.janelas_antes - m.janelas_depois} janela(s)`}
                                </span>
                              </div>

                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                                  gap: 8,
                                  fontSize: 12,
                                }}
                              >
                                <div
                                  style={{
                                    padding: "7px 10px",
                                    borderRadius: 8,
                                    background: "#fff7ed",
                                    border: "1px solid #fed7aa",
                                    color: "#9a3412",
                                  }}
                                >
                                  <strong style={{ display: "block", fontSize: 10.5, textTransform: "uppercase", opacity: 0.85 }}>
                                    Antes
                                  </strong>
                                  {m.detalhe_antes}
                                </div>
                                <div
                                  style={{
                                    padding: "7px 10px",
                                    borderRadius: 8,
                                    background: "#ecfdf5",
                                    border: "1px solid #a7f3d0",
                                    color: "#065f46",
                                    fontWeight: 600,
                                  }}
                                >
                                  <strong style={{ display: "block", fontSize: 10.5, textTransform: "uppercase", opacity: 0.85 }}>
                                    Depois (100% mantido)
                                  </strong>
                                  {m.detalhe_depois}
                                </div>
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>

                    {/* Rodapé de Decisão */}
                    <div
                      style={{
                        padding: "14px 24px",
                        borderTop: "1px solid #e2e8f0",
                        background: "#f8fafc",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 10,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setShowModalOtimizacaoDocente(false)}
                        style={{
                          padding: "10px 16px",
                          borderRadius: 10,
                          border: "1px solid #cbd5e1",
                          background: "#ffffff",
                          color: "#475569",
                          fontWeight: 700,
                          fontSize: 13,
                          cursor: "pointer",
                        }}
                      >
                        Manter Grade Atual Sem Alterar
                      </button>

                      {(() => {
                        const qtdMarcados = (resultado.otimizacao_docente_pos100.melhorias || []).filter((m) =>
                          Boolean(profsSelecionadosOtimizacao[m.professor_id])
                        ).length;
                        return (
                          <button
                            type="button"
                            disabled={aplicandoOtimizacaoDocente || qtdMarcados === 0}
                            onClick={aplicarOtimizacaoDocenteSelecionada}
                            style={{
                              padding: "10px 20px",
                              borderRadius: 10,
                              border: "none",
                              background:
                                qtdMarcados === 0
                                  ? "#94a3b8"
                                  : "linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)",
                              color: "#ffffff",
                              fontWeight: 800,
                              fontSize: 13.5,
                              cursor: aplicandoOtimizacaoDocente ? "wait" : qtdMarcados === 0 ? "not-allowed" : "pointer",
                              boxShadow: qtdMarcados > 0 ? "0 6px 16px rgba(79, 70, 229, 0.28)" : "none",
                            }}
                          >
                            {`✨ Aplicar Melhorias em ${qtdMarcados} Professor(es)`}
                          </button>
                        );
                      })()}
                    </div>
                  </>
                )}
            </div>
          </div>
        )}

      {/* Animações */}
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulseDot {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.35); opacity: 0.55; }
        }
        @keyframes modalFadeIn {
          from { opacity: 0; transform: scale(0.95) translateY(10px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes victoryBadgePop {
          0% { transform: scale(0.55) rotate(-8deg); opacity: 0; }
          70% { transform: scale(1.08) rotate(3deg); opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
