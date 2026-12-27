// src/features/secretaria/horarios/DiagnosticoPreGeracaoPage.jsx
// ============================================================================
// Diagnóstico Anti-Urânia — Pré-Geração de Horários
// Exibe Índice de Prontidão (0–100%) + 3 módulos de análise por turno:
//   1) Cobertura (demanda vs oferta de disciplinas)
//   2) Disponibilidade vs Carga Modulada
//   3) Turmas sem Professor Modulado
// Bloqueia o botão "Gerar Horário" se score < 50%.
// ============================================================================

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../../services/api";
import BadgeVigenciaHorario, { resolverVigenciaFrontend } from "./BadgeVigenciaHorario";
import { auditarImpossibilidadeMatematicaLocal } from "./solverEngine";

const DIAS_LABEL_DIAG = { 1: "Segunda-feira", 2: "Terça-feira", 3: "Quarta-feira", 4: "Quinta-feira", 5: "Sexta-feira", 6: "Sábado" };

// ─── Paleta por severidade ───────────────────────────────────────────────────
const SEV = {
  OK:                 { bg: "#dcfce7", border: "#4ade80", text: "#15803d", icon: "✅" },
  ATENCAO:           { bg: "#fef9c3", border: "#facc15", text: "#854d0e", icon: "⚠️" },
  CRITICO:           { bg: "#fee2e2", border: "#f87171", text: "#b91c1c", icon: "🔴" },
  SEM_DISPONIBILIDADE: { bg: "#f3e8ff", border: "#c084fc", text: "#7e22ce", icon: "📅" },
  DEFICIT:           { bg: "#fee2e2", border: "#f87171", text: "#b91c1c", icon: "🔴" },
  SOBRA:             { bg: "#dbeafe", border: "#60a5fa", text: "#1e40af", icon: "🔵" },
};

// ─── Score → zona (100% coerente com bloqueios matemáticos coletivos e de duplas) ───
function scoreZona(s, ctx = {}) {
  if (ctx?.temConflitoPolo) {
    return { label: "🚫 Conflito físico em Polo", color: "#dc2626", ring: "#f87171", bg: "#fef2f2" };
  }
  if (s < 50) {
    return { label: "🚫 Não é possível gerar ainda", color: "#dc2626", ring: "#f87171", bg: "#fef2f2" };
  }
  if (ctx?.temBloqueioHard) {
    return { label: "⚠️ Gargalo impede fechar 100%", color: "#c2410c", ring: "#fb923c", bg: "#fff7ed" };
  }
  if (ctx?.temBloqueioDuplas) {
    return { label: "⚠️ Limite em duplas p/ 100%", color: "#b45309", ring: "#fbbf24", bg: "#fffbeb" };
  }
  if (s >= 91) {
    return { label: "✅ Pronto para fechar 100%", color: "#16a34a", ring: "#4ade80", bg: "#f0fdf4" };
  }
  if (s >= 76) {
    return { label: "⚡ Quase pronto", color: "#d97706", ring: "#fbbf24", bg: "#fffbeb" };
  }
  return { label: "⚠️ Gerar com advertências", color: "#ea580c", ring: "#fb923c", bg: "#fff7ed" };
}

// ─── Gauge circular SVG ───────────────────────────────────────────────────────
function Gauge({ score, contextoBloqueio }) {
  const zona = scoreZona(score, contextoBloqueio);
  const R = 54;
  const circ = 2 * Math.PI * R;
  const dash = (score / 100) * circ;

  return (
    <div
      className="flex flex-col items-center justify-center p-5 rounded-2xl shadow-sm"
      style={{ background: zona.bg, border: `2px solid ${zona.ring}` }}
    >
      <svg width="140" height="140" viewBox="0 0 140 140">
        {/* Track */}
        <circle cx="70" cy="70" r={R} fill="none" stroke="#e5e7eb" strokeWidth="12" />
        {/* Progress */}
        <circle
          cx="70" cy="70" r={R}
          fill="none"
          stroke={zona.ring}
          strokeWidth="12"
          strokeDasharray={`${dash} ${circ - dash}`}
          strokeLinecap="round"
          transform="rotate(-90 70 70)"
          style={{ transition: "stroke-dasharray 0.8s ease" }}
        />
        <text x="70" y="66" textAnchor="middle" fontSize="28" fontWeight="bold" fill={zona.color}>
          {score}%
        </text>
        <text x="70" y="86" textAnchor="middle" fontSize="11" fill="#6b7280">
          Prontidão
        </text>
      </svg>
      <p className="mt-2 text-sm font-semibold text-center" style={{ color: zona.color }}>
        {zona.label}
      </p>
    </div>
  );
}

// ─── Card genérico ────────────────────────────────────────────────────────────
function Card({ title, icon, children, loading }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 bg-slate-50 border-b border-gray-100">
        <span className="text-xl">{icon}</span>
        <h3 className="font-semibold text-slate-700 text-sm">{title}</h3>
      </div>
      <div className="p-4 max-h-72 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center py-8 text-slate-400 text-sm gap-2">
            <div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
            Carregando...
          </div>
        ) : children}
      </div>
    </div>
  );
}

// ─── Linha de professor (Módulo 2) ───────────────────────────────────────────
function LinhaProf({ p, onIrParaDisponibilidade }) {
  const sev = SEV[p.severidade] || SEV.OK;
  const defLabel = p.deficit_slots === null
    ? "sem dados"
    : p.deficit_slots < 0
      ? `faltam ${Math.abs(p.deficit_slots)} slots`
      : `${p.deficit_slots} slots sobrando`;

  const clicavel = p.severidade === "CRITICO" || p.severidade === "SEM_DISPONIBILIDADE";

  return (
    <div
      className="flex items-center gap-2 py-1.5 px-2 rounded-lg mb-1 text-xs"
      style={{
        background: sev.bg,
        border: `1px solid ${sev.border}`,
        cursor: clicavel && onIrParaDisponibilidade ? "pointer" : "default",
        transition: "opacity 0.15s",
      }}
      onClick={clicavel && onIrParaDisponibilidade ? () => onIrParaDisponibilidade(p.professor_id) : undefined}
      title={clicavel ? "Clique para ir à aba de Disponibilidade e corrigir" : undefined}
    >
      <span>{sev.icon}</span>
      <div className="flex-1 min-w-0">
        <p className="font-semibold truncate flex items-center gap-1.5" style={{ color: sev.text }}>
          <span className="truncate">{p.professor_nome}</span>
          {p.multiturno && (
            <span
              className="shrink-0 px-1.5 py-0.5 rounded text-[9px] font-bold"
              style={{ background: "#ede9fe", color: "#6d28d9", border: "1px solid #c4b5fd" }}
              title={`Atua também em outro(s) turno(s): ${(p.multiturno.outros_turnos || []).join(", ")} (${p.multiturno.aulas_outros_turnos || 0}h)`}
            >
              🔄 Multi-Turno
            </span>
          )}
          {clicavel && onIrParaDisponibilidade && (
            <span style={{ marginLeft: 4, fontSize: 10, opacity: 0.75 }}>→ corrigir</span>
          )}
        </p>
        <p className="text-gray-500">
          {p.disciplina_nome} · {p.turmas_count} turma(s) · {p.aulas_moduladas} aulas/sem
          {Number(p.desconto_turmas_unidas) > 0 && (
            <span className="text-teal-700 font-semibold">
              {` (${p.aulas_fisicas}h físicas · -${p.desconto_turmas_unidas}h unidas 🔗)`}
            </span>
          )}
          {p.slots_livres !== null && ` · ${p.slots_livres} slots livres`}
        </p>
      </div>
      <span
        className="shrink-0 font-semibold"
        style={{ color: sev.text }}
      >{defLabel}</span>
    </div>
  );
}

// ─── Turmas agrupadas (Módulo 3) ──────────────────────────────────────────────
function TurmasDescobertasLista({ lacunas }) {
  if (!lacunas || lacunas.length === 0) {
    return <p className="text-sm text-green-700 py-2">✅ Todas as turmas estão cobertas!</p>;
  }

  // Agrupa por turma
  const byTurma = {};
  for (const l of lacunas) {
    if (!byTurma[l.turma_nome]) byTurma[l.turma_nome] = [];
    byTurma[l.turma_nome].push(l);
  }

  return (
    <div className="space-y-2">
      {Object.entries(byTurma).map(([turma, discs]) => (
        <div
          key={turma}
          className="p-2 rounded-lg text-xs"
          style={{ background: "#fee2e2", border: "1px solid #f87171" }}
        >
          <p className="font-bold text-red-800 mb-1">🏫 {turma}</p>
          <div className="flex flex-wrap gap-1">
            {discs.map((d) => (
              <span
                key={d.disciplina_id}
                className="px-2 py-0.5 rounded-full font-medium text-white"
                style={{ background: "#ef4444" }}
              >
                {d.disciplina_nome} ({d.carga}h)
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Cobertura (Módulo 1) ─────────────────────────────────────────────────────
function CoberturaLista({ resumo }) {
  if (!resumo || resumo.length === 0) {
    return (
      <p className="text-sm text-slate-400 py-2">
        Nenhuma disciplina com carga definida para este turno.
      </p>
    );
  }

  const comGap = resumo.filter((r) => r.gap < 0);
  const semGap = resumo.filter((r) => r.gap >= 0);

  return (
    <div className="space-y-1">
      {comGap.map((r) => (
        <div
          key={r.disciplina_id}
          className="flex items-center gap-2 py-1.5 px-2 rounded-lg text-xs"
          style={{ background: SEV.CRITICO.bg, border: `1px solid ${SEV.CRITICO.border}` }}
        >
          <span>🔴</span>
          <span className="flex-1 font-semibold text-red-800">{r.disciplina_nome}</span>
          <span className="text-red-700">
            precisa {r.carga_necessaria}h · tem {r.aulas_ofertadas}h
            <strong> (déficit {Math.abs(r.gap)}h)</strong>
          </span>
        </div>
      ))}
      {semGap.map((r) => (
        <div
          key={r.disciplina_id}
          className="flex items-center gap-2 py-1.5 px-2 rounded-lg text-xs"
          style={{ background: SEV.OK.bg, border: `1px solid ${SEV.OK.border}` }}
        >
          <span>✅</span>
          <span className="flex-1 font-semibold text-green-800">{r.disciplina_nome}</span>
          <span className="text-green-700">
            {r.carga_necessaria}h cobertos
            {r.gap > 0 && ` (+${r.gap} sobra)`}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Componente de Diagnóstico por Turno ──────────────────────────────────────
function DiagnosticoTurno({ turno, semestre, vigencia, onIrParaDisponibilidade, onIrParaGerar }) {
  const [cobertura, setCobertura] = useState(null);
  const [disponib, setDisponib] = useState(null);
  const [turmasDiscRaw, setTurmasDiscRaw] = useState(null);
  const [modTurno, setModTurno] = useState(null);
  const [agrResumo, setAgrResumo] = useState(null);
  const [solverPl, setSolverPl] = useState(null);
  const [loadC, setLoadC] = useState(true);
  const [loadD, setLoadD] = useState(true);
  const [loadT, setLoadT] = useState(true);
  const [loadPl, setLoadPl] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchAll() {
      setLoadC(true); setLoadD(true); setLoadT(true); setLoadPl(true);
      const anoParam = vigencia?.ano_letivo;

      // Cobertura (inclui detalhe_por_turma filtrado estritamente pelo semestre e ano ativo)
      api.get("/api/modulacao/diagnostico", { params: { turno, semestre, ano: anoParam } })
        .then(({ data }) => { if (!cancelled) { setCobertura(data); setLoadC(false); } })
        .catch(() => { if (!cancelled) { setCobertura(null); setLoadC(false); } });

      // Disponibilidade
      api.get("/api/modulacao/diagnostico/disponibilidade", { params: { turno, semestre, ano: anoParam } })
        .then(({ data }) => { if (!cancelled) { setDisponib(data); setLoadD(false); } })
        .catch(() => { if (!cancelled) { setDisponib(null); setLoadD(false); } });

      // Payload matemático completo do turno para auditoria antecipada (Teorema de Hall + Polos × 30/30 + Duplas Obrigatórias)
      Promise.all([
        api.get("/api/grade/solver-payload", { params: { turno: String(turno || "").toLowerCase(), semestre, ano: anoParam } }).catch(() => ({ data: null })),
        api.get("/api/professores", { params: { turno: String(turno || "").toLowerCase(), ano_letivo: anoParam } }).catch(() => ({ data: [] })),
      ]).then(([resPl, resProfs]) => {
        if (cancelled) return;
        const pl = resPl?.data?.payload || null;
        if (pl) {
          const profList = Array.isArray(resProfs?.data) ? resProfs.data : [];
          if (profList.length > 0 && (!Array.isArray(pl.professores) || pl.professores.length === 0)) {
            pl.professores = profList;
          }
        }
        setSolverPl(pl);
        setLoadPl(false);
      }).catch(() => {
        if (!cancelled) {
          setSolverPl(null);
          setLoadPl(false);
        }
      });

      // Turmas descobertas + cruzamento com Modulação do semestre e Agrupamentos (IFA/Eletivas)
      Promise.all([
        api.get("/api/modulacao/diagnostico/turmas-descobertas", { params: { turno, semestre, ano: anoParam } }).catch(() => ({ data: null })),
        api.get("/api/modulacao", { params: { turno, semestre, ano: anoParam } }).catch(() => ({ data: null })),
        api.get("/api/agrupamentos/modulacao/resumo", { params: { turno, semestre, ano: anoParam } }).catch(() => ({ data: null })),
      ]).then(([resTurmasDisc, resMod, resAgr]) => {
        if (cancelled) return;
        setTurmasDiscRaw(resTurmasDisc?.data || null);
        setModTurno(resMod?.data || null);
        setAgrResumo(resAgr?.data || null);
        setLoadT(false);
      });
    }

    fetchAll();
    return () => { cancelled = true; };
  }, [turno, semestre, vigencia?.ano_letivo]);

  // ── Reconciliação inteligente de Semestralidade (Blocos) + Agrupamentos (IFA) ──
  const turmasDisc = React.useMemo(() => {
    if (!turmasDiscRaw && !cobertura) return null;

    const semNum = Number(semestre) === 2 ? 2 : 1;
    const detalheAtivo = Array.isArray(cobertura?.detalhe_por_turma)
      ? cobertura.detalhe_por_turma
      : [];

    // 1) Matriz curricular vigente no semestre atual (ex.: bloco de Exatas ou Humanas da turma no semestre)
    const validosNoSemestreSet = new Set();
    const turmasAtivasSet = new Set();
    for (const d of detalheAtivo) {
      const tid = Number(d.turma_id);
      const did = Number(d.disciplina_id);
      if (tid && did) {
        validosNoSemestreSet.add(`${tid}|${did}`);
        turmasAtivasSet.add(tid);
      }
    }

    // 2) Alocações já moduladas nas turmas regulares para o semestre ativo
    const cobertosModSet = new Set();
    const alocs = Array.isArray(modTurno?.alocacoes) ? modTurno.alocacoes : [];
    for (const a of alocs) {
      if (Number(a.aulas) > 0 && a.turma_id != null && a.disciplina_id != null) {
        cobertosModSet.add(`${Number(a.turma_id)}|${Number(a.disciplina_id)}`);
      }
    }

    // 3) Disciplinas moduladas via Turmas de Agrupamento / Itinerários Formativos (IFA / Eletivas)
    const cobertosAgrupDiscSet = new Set();
    const agrItens = Array.isArray(agrResumo?.itens) ? agrResumo.itens : [];
    for (const item of agrItens) {
      const aulasAgr = Number(item.aulas_agrupamento ?? item.aulas ?? 1);
      if (aulasAgr > 0 && item.disciplina_id != null) {
        cobertosAgrupDiscSet.add(Number(item.disciplina_id));
      }
    }

    // 4) Filtra lacunas descartando disciplinas do outro bloco semestral e IFAs já cobertos em agrupamentos
    const rawLacunas = Array.isArray(turmasDiscRaw?.lacunas) ? turmasDiscRaw.lacunas : [];
    let filtradasPorSemestralidade = 0;

    const lacunasFiltradas = rawLacunas.filter((l) => {
      const tid = Number(l.turma_id);
      const did = Number(l.disciplina_id);
      const key = `${tid}|${did}`;

      // Se o registro vier com semestre explícito de outro bloco semestral, descarta
      if (
        String(l.regime || "").toLowerCase() === "semestral" &&
        l.semestre != null &&
        Number(l.semestre) !== 0 &&
        Number(l.semestre) !== semNum
      ) {
        filtradasPorSemestralidade++;
        return false;
      }

      // Se a matriz ativa do semestre (detalhe_por_turma) já carregou e não contém este par (turma, disciplina),
      // trata-se de disciplina vinculada exclusivamente ao outro semestre (ex.: bloco Humanas vs Exatas)
      if (validosNoSemestreSet.size > 0 && !validosNoSemestreSet.has(key)) {
        filtradasPorSemestralidade++;
        return false;
      }

      // Se já está coberta na modulação regular do semestre ou em Turma de Agrupamento (IFA)
      if (cobertosModSet.has(key) || cobertosAgrupDiscSet.has(did)) {
        filtradasPorSemestralidade++;
        return false;
      }

      return true;
    });

    const totalTurmas =
      turmasAtivasSet.size > 0
        ? turmasAtivasSet.size
        : Number(turmasDiscRaw?.total_turmas) || 0;
    const turmasComGap = new Set(lacunasFiltradas.map((l) => Number(l.turma_id))).size;
    const turmasCompletas = Math.max(0, totalTurmas - turmasComGap);

    const possuiTurmasSemestrais =
      Boolean(vigencia?.possui_semestral) ||
      filtradasPorSemestralidade > 0 ||
      (Array.isArray(modTurno?.turmas) &&
        modTurno.turmas.some((t) => String(t?.regime || "").toLowerCase() === "semestral")) ||
      detalheAtivo.some((d) => String(d?.regime || "").toLowerCase() === "semestral");

    return {
      ...(turmasDiscRaw || {}),
      total_turmas: totalTurmas,
      turmas_completas: turmasCompletas,
      turmas_com_gap: turmasComGap,
      lacunas: lacunasFiltradas,
      possui_semestralidade: possuiTurmasSemestrais,
      filtradas_outro_semestre: filtradasPorSemestralidade,
    };
  }, [turmasDiscRaw, cobertura, modTurno, agrResumo, semestre, vigencia]);

  const conflitosPolosSimultaneos =
    disponib?.conflitos_polos_simultaneos ||
    disponib?.etapa3_resumo?.conflitos_polos_simultaneos ||
    [];

  const auditoriaMatematica = React.useMemo(() => {
    if (!solverPl) return null;
    try {
      const aud = auditarImpossibilidadeMatematicaLocal(solverPl);
      const tMap = {};
      for (const t of solverPl.turmas || []) tMap[t.id] = t.nome || `Turma ${t.id}`;
      const pMap = {};
      for (const p of solverPl.professores || []) pMap[p.id] = p.apelido || p.nome || `Prof ${p.id}`;
      for (const m of solverPl.modulacao || []) {
        if (m.professor_id && m.professor_nome && !pMap[m.professor_id]) {
          pMap[m.professor_id] = m.professor_nome;
        }
      }
      return { ...aud, tMap, pMap, periodosPorDia: Number(solverPl.periodos_por_dia) || 6 };
    } catch {
      return null;
    }
  }, [solverPl]);

  const contextoBloqueio = React.useMemo(() => {
    const qtdPolos = conflitosPolosSimultaneos.length;
    const hardList = auditoriaMatematica?.impossibilidades_hard || [];
    const duplasList = auditoriaMatematica?.bloqueios_duplas_obrigatorias || [];
    return {
      temConflitoPolo: qtdPolos > 0,
      temBloqueioHard: hardList.length > 0,
      temBloqueioDuplas: duplasList.length > 0,
      qtdBloqueiosPara100: qtdPolos + hardList.length + duplasList.length,
    };
  }, [conflitosPolosSimultaneos.length, auditoriaMatematica]);

  // ── Calcular score unificado do turno (nunca exibe 100% se houver bloqueio coletivo, de Polo ou de duplas!) ──
  const score = React.useMemo(() => {
    if (loadC || loadD || loadT || loadPl) return null;

    // Componente 1: disciplinas cobertas (40%)
    const totalDisc = cobertura?.resumo_por_disciplina?.length || 0;
    const discOk = cobertura?.resumo_por_disciplina?.filter((d) => d.gap >= 0).length || 0;
    const scoreDisc = totalDisc > 0 ? (discOk / totalDisc) * 40 : 40;

    // Componente 2: professores sem conflito individual de disponibilidade (40%)
    const totalProf = disponib?.total_modulados || 0;
    const profComConflito = disponib?.conflitos?.length || 0;
    const profSemConflito = Math.max(0, totalProf - profComConflito);
    const scoreDisp = totalProf > 0
      ? (profSemConflito / totalProf) * 40
      : 40;

    // Componente 3: turmas completas (20%)
    const totalTurmas = turmasDisc?.total_turmas || 0;
    const turmasOk = turmasDisc?.turmas_completas || 0;
    const scoreTurmas = totalTurmas > 0 ? (turmasOk / totalTurmas) * 20 : 20;

    let s = Math.round(scoreDisc + scoreDisp + scoreTurmas);

    if (conflitosPolosSimultaneos.length > 0) {
      return Math.min(s, 40);
    }

    const hardList = auditoriaMatematica?.impossibilidades_hard || [];
    const duplasList = auditoriaMatematica?.bloqueios_duplas_obrigatorias || [];

    if (hardList.length > 0) {
      const hardColetivosOuPolo = hardList.filter((imp) => imp.tipo !== "DEFICIT_PROFESSOR_SLOTS");
      if (hardColetivosOuPolo.length > 0) {
        const demandaTotal = Math.max(
          1,
          (solverPl?.demanda || []).reduce((acc, d) => acc + (Number(d.carga) || 0), 0)
        );
        let aulasBloqueadas = 0;
        for (const imp of hardColetivosOuPolo) {
          if (imp.tipo === "GARGALO_COLETIVO_HALL") {
            aulasBloqueadas +=
              Math.max(1, imp.periodos?.length || 1) *
              Math.max(1, Number(imp.deficit_por_horario) || 1);
          } else {
            aulasBloqueadas += Math.max(1, Number(imp.deficit) || 2);
          }
        }
        const penalidadeHard =
          13 +
          Math.min(
            25,
            (hardColetivosOuPolo.length - 1) * 6 +
              Math.ceil((aulasBloqueadas / demandaTotal) * 200)
          );
        s = s >= 65 ? Math.max(52, s - penalidadeHard) : Math.max(0, s - penalidadeHard);
      }
      // Jamais permite zona verde (91-100%) quando existe bloqueio matemático rígido
      s = Math.min(s, 85);
    } else if (duplasList.length > 0) {
      const penalidadeDuplas = 12 + Math.min(14, (duplasList.length - 1) * 3);
      s = s >= 65 ? Math.max(55, s - penalidadeDuplas) : Math.max(0, s - penalidadeDuplas);
      s = Math.min(s, 88);
    }

    return Math.max(0, Math.min(100, Math.round(s)));
  }, [
    loadC,
    loadD,
    loadT,
    loadPl,
    cobertura,
    disponib,
    turmasDisc,
    conflitosPolosSimultaneos.length,
    auditoriaMatematica,
    solverPl,
  ]);

  const podereGerar =
    score !== null && score >= 50 && conflitosPolosSimultaneos.length === 0;

  const navigate = useNavigate();

  return (
    <div className="space-y-4">
      {/* Score + Gauge */}
      <div className="flex flex-col md:flex-row gap-4 items-start">
        <div className="shrink-0">
          {score === null ? (
            <div className="w-36 h-36 rounded-2xl bg-slate-100 animate-pulse" />
          ) : (
            <Gauge score={score} contextoBloqueio={contextoBloqueio} />
          )}
        </div>

        <div className="flex-1 bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
          <h3 className="font-bold text-slate-800 mb-3 text-sm uppercase tracking-wide">
            Resumo do Turno — {turno}
          </h3>

          {score === null ? (
            <div className="text-sm text-slate-400">Calculando...</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
              <div className="text-center">
                <p className="text-2xl font-bold text-slate-800">
                  {cobertura?.resumo_por_disciplina?.filter((d) => d.gap < 0).length ?? "—"}
                </p>
                <p className="text-xs text-slate-500">Disciplinas c/ déficit</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-slate-800">
                  {disponib?.conflitos?.length ?? "—"}
                </p>
                <p className="text-xs text-slate-500">Conflitos individuais</p>
              </div>
              <div className="text-center">
                <p
                  className={`text-2xl font-bold ${
                    contextoBloqueio.qtdBloqueiosPara100 > 0 ? "text-orange-600" : "text-slate-800"
                  }`}
                >
                  {contextoBloqueio.qtdBloqueiosPara100}
                </p>
                <p
                  className={`text-xs ${
                    contextoBloqueio.qtdBloqueiosPara100 > 0
                      ? "text-orange-700 font-semibold"
                      : "text-slate-500"
                  }`}
                >
                  Bloqueios p/ fechar 100%
                </p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-slate-800">
                  {turmasDisc?.turmas_com_gap ?? "—"}
                </p>
                <p className="text-xs text-slate-500">Turmas descobertas</p>
              </div>
            </div>
          )}

          <button
            onClick={() => onIrParaGerar?.(turno)}
            disabled={!podereGerar}
            className={`w-full py-2.5 rounded-xl font-bold text-sm transition-all ${
              !podereGerar
                ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                : contextoBloqueio.qtdBloqueiosPara100 > 0
                ? "bg-amber-600 hover:bg-amber-700 text-white shadow-md"
                : "bg-blue-600 hover:bg-blue-700 text-white shadow-md"
            }`}
          >
            {score === null
              ? "Calculando..."
              : conflitosPolosSimultaneos.length > 0
                ? "🚫 Bloqueado: corrija o conflito físico de Polo Simultâneo abaixo"
                : !podereGerar
                  ? `🚫 Corrija os problemas antes (score: ${score}%)`
                  : contextoBloqueio.qtdBloqueiosPara100 > 0
                    ? `⚠️ Gerar Rascunho Parcial — ${turno} (corrija ${contextoBloqueio.qtdBloqueiosPara100} bloqueio${contextoBloqueio.qtdBloqueiosPara100 > 1 ? "s" : ""} abaixo p/ 100%)`
                    : `🚀 Gerar Horário — ${turno}`}
          </button>
          {!podereGerar && score !== null && conflitosPolosSimultaneos.length === 0 && (
            <p className="text-xs text-center text-red-500 mt-1">
              Score mínimo para gerar: 50%. Atual: {score}%
            </p>
          )}
        </div>
      </div>

      {/* Trava Fail-Closed: Professor duplicado em >= 2 agrupamentos simultâneos do mesmo Polo */}
      {conflitosPolosSimultaneos.length > 0 && (
        <div className="bg-red-50 rounded-2xl border-2 border-red-300 p-4 text-xs text-red-900 space-y-2 shadow-sm">
          <div className="font-extrabold text-sm text-red-800 flex items-center gap-2">
            <span>🚨</span>
            <span>Auditoria Fail-Closed — Conflito Físico em Polo Simultâneo de Agrupamentos</span>
          </div>
          <ul className="list-disc pl-5 space-y-1.5 leading-relaxed font-medium">
            {conflitosPolosSimultaneos.map((cp, idx) => (
              <li key={`${cp.polo_cluster_id}-${cp.professor_id}-${idx}`}>
                {cp.mensagem}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Auditoria Matemática Antecipada (Teorema de Hall Coletivo + Modulação 30/30 × Polo Simultâneo) */}
      {auditoriaMatematica?.impossibilidades_hard?.length > 0 && (
        <div className="bg-rose-50 rounded-2xl border-2 border-rose-300 p-4 text-xs text-rose-950 space-y-2 shadow-sm">
          <div className="font-extrabold text-sm text-rose-800 flex items-center gap-2">
            <span>🔎</span>
            <span>Diagnóstico Inteligente Educa — Bloqueios Rígidos que Impedem Fechar 100%</span>
          </div>
          <p className="text-rose-800 leading-relaxed">
            Você ainda pode gerar um rascunho parcial, mas matematicamente o horário <strong>não fechará 100%</strong> enquanto os pontos abaixo persistirem:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 leading-relaxed">
            {auditoriaMatematica.impossibilidades_hard.map((imp, idx) => {
              const { tMap, pMap, periodosPorDia } = auditoriaMatematica;
              if (imp.tipo === "CONFLITO_MODULACAO_POLO_SIMULTANEO") {
                const pNome = pMap[imp.professor_id] || `Prof ${imp.professor_id}`;
                const turmasTxt = (imp.turmas_professor_no_polo || []).map((id) => tMap[id] || `Turma ${id}`).join(", ");
                const poloTxt = (imp.bloco_nomes || []).join(" + ") || "Polo Simultâneo";
                return (
                  <li key={`pre-mp-${idx}`}>
                    <strong>Conflito Modulação × Polo ({pNome}):</strong> possui <strong>{imp.aulas_exigidas} aulas</strong> ({imp.slots_disponiveis} horários livres), mas suas turmas ({turmasTxt}) ficam todas ocupadas durante as <strong>{imp.aulas_polo} aula(s)</strong> de <strong>{poloTxt}</strong> (máximo possível: <strong>{imp.maximo_possivel_com_polo} aulas</strong> • faltam <strong>{imp.deficit}</strong>). <strong>Solução:</strong> permute na Modulação pelo menos 1 turma de {pNome} com uma turma de fora desse Polo.
                  </li>
                );
              }
              if (imp.tipo === "GARGALO_COLETIVO_HALL") {
                const dNome = DIAS_LABEL_DIAG[imp.dia] || `Dia ${imp.dia}`;
                const perTxt = imp.periodos?.length === periodosPorDia
                  ? `1º ao ${periodosPorDia}º horário`
                  : `${(imp.periodos || []).map((p) => `${p}º`).join(", ")} horário`;
                const idsBlq = Array.isArray(imp.professores_bloqueados_excluir)
                  ? imp.professores_bloqueados_excluir
                  : [];
                const profsBlq = idsBlq.map((id) => pMap[id] || `Prof ${id}`).join(", ");
                return (
                  <li key={`pre-hall-${idx}`}>
                    <strong>Falta Coletiva de Professores na {dNome} ({perTxt}):</strong>{" "}
                    <strong>{imp.turmas_exigidas_simultaneas} turmas</strong> precisam de aula ao mesmo tempo, mas só há{" "}
                    <strong>{imp.professores_disponiveis} professores disponíveis</strong> (faltam{" "}
                    <strong>{imp.deficit_por_horario} por horário</strong>).
                    {profsBlq ? ` Marcados com Excluir na ${dNome}: ${profsBlq}.` : ""}
                    {onIrParaDisponibilidade && idsBlq.length > 0 && (
                      <span className="inline-flex flex-wrap gap-1.5 ml-2 align-middle">
                        {idsBlq.map((pid) => (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => onIrParaDisponibilidade(pid)}
                            className="px-2 py-0.5 rounded-full font-bold bg-rose-200/90 text-rose-950 hover:bg-rose-300 transition-colors cursor-pointer"
                          >
                            → Ajustar {pMap[pid] || `Prof ${pid}`}
                          </button>
                        ))}
                      </span>
                    )}
                  </li>
                );
              }
              if (imp.tipo === "POLO_SEM_JANELA_COMUM") {
                const idsBlq = Array.isArray(imp.professores_bloqueados) ? imp.professores_bloqueados : [];
                const profsBlq = idsBlq.map((id) => pMap[id] || `Prof ${id}`).join(", ");
                return (
                  <li key={`pre-polo-${idx}`}>
                    <strong>Polo sem janela comum ({imp.bloco_nome}):</strong> exige <strong>{imp.aulas_exigidas} horários simultâneos</strong>, mas só há <strong>{imp.janelas_comuns_livres}</strong> livres para todos os professores.{profsBlq ? ` Com bloqueios: ${profsBlq}.` : ""}
                    {onIrParaDisponibilidade && idsBlq.length > 0 && (
                      <span className="inline-flex flex-wrap gap-1.5 ml-2 align-middle">
                        {idsBlq.map((pid) => (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => onIrParaDisponibilidade(pid)}
                            className="px-2 py-0.5 rounded-full font-bold bg-rose-200/90 text-rose-950 hover:bg-rose-300 transition-colors cursor-pointer"
                          >
                            → Ajustar {pMap[pid] || `Prof ${pid}`}
                          </button>
                        ))}
                      </span>
                    )}
                  </li>
                );
              }
              if (imp.tipo === "DEFICIT_PROFESSOR_SLOTS") {
                const pNome = pMap[imp.professor_id] || `Prof ${imp.professor_id}`;
                return (
                  <li key={`pre-def-${idx}`}>
                    <strong>Déficit de disponibilidade ({pNome}):</strong> possui <strong>{imp.aulas_exigidas} aulas</strong> para apenas <strong>{imp.slots_disponiveis} horários livres</strong> (faltam <strong>{imp.deficit}</strong>).
                    {onIrParaDisponibilidade && imp.professor_id && (
                      <button
                        type="button"
                        onClick={() => onIrParaDisponibilidade(imp.professor_id)}
                        className="ml-2 px-2 py-0.5 rounded-full font-bold bg-rose-200/90 text-rose-950 hover:bg-rose-300 transition-colors cursor-pointer"
                      >
                        → Ajustar {pNome}
                      </button>
                    )}
                  </li>
                );
              }
              return null;
            })}
          </ul>
        </div>
      )}

      {/* Auditoria Matemática de Aulas Duplas Obrigatórias por Professor (Teorema 3+3 do Recreio + Pivôs #2/#5) */}
      {auditoriaMatematica?.bloqueios_duplas_obrigatorias?.length > 0 && (
        <div className="bg-amber-50 rounded-2xl border-2 border-amber-300 p-4 text-xs text-amber-950 space-y-2 shadow-sm">
          <div className="font-extrabold text-sm text-amber-900 flex items-center gap-2">
            <span>🔒</span>
            <span>Governança de Aulas Duplas Obrigatórias — Limite Matemático Detectado</span>
          </div>
          <p className="text-amber-800 leading-relaxed">
            O motor respeitará a regra <strong>Obrigatório Duplas</strong> sem quebrar pares em aulas avulsas, mas matematicamente <strong>não fechará 100%</strong> sem ajustar os itens abaixo (ou em 1 clique após gerar):
          </p>
          <ul className="list-disc pl-5 space-y-1.5 leading-relaxed">
            {auditoriaMatematica.bloqueios_duplas_obrigatorias.map((b, idx) => {
              const { tMap, pMap } = auditoriaMatematica;
              if (b.tipo === "DEFICIT_JANELAS_DUPLAS_PROFESSOR") {
                const pNome = pMap[b.professor_id] || `Prof ${b.professor_id}`;
                const recTxt = b.recreio_inicio > 0 ? `#${b.recreio_inicio}–#${b.recreio_fim}` : "intervalo";
                return (
                  <li key={`pre-bdo-p-${idx}`}>
                    <strong>Déficit de janelas duplas ({pNome}):</strong> exige <strong>{b.pares_exigidos} dupla(s) obrigatória(s)</strong>, mas só possui{" "}
                    <strong>{b.janelas_duplas_atuais} janela(s) de 2 aulas seguidas</strong>{!b.autoriza_recreio_atual ? ` sem cortar o intervalo (${recTxt})` : ""} (faltam{" "}
                    <strong>{b.deficit_pares} dupla(s)</strong>).{" "}
                    {b.resolve_com_recreio
                      ? `Autorizar dupla separada pelo intervalo (${recTxt}) para ${pNome} amplia para ${b.janelas_duplas_com_recreio} janelas e resolve (ou mude para ⭐ Prioridade).`
                      : `Mesmo com intervalo há apenas ${b.janelas_duplas_com_recreio} janelas devido aos bloqueios Excluir — mude para ⭐ Prioridade ou libere horários.`}
                    {onIrParaDisponibilidade && (
                      <button
                        type="button"
                        onClick={() => onIrParaDisponibilidade(b.professor_id)}
                        className="ml-2 px-2 py-0.5 rounded-full font-bold bg-amber-200 text-amber-950 hover:bg-amber-300 transition-colors"
                      >
                        → Ajustar {pNome}
                      </button>
                    )}
                  </li>
                );
              }
              if (b.tipo === "SATURACAO_PARES_TURMA_SEMANA") {
                const tNome = tMap[b.turma_id] || `Turma ${b.turma_id}`;
                const recTxt = b.recreio_inicio > 0 ? `#${b.recreio_inicio}–#${b.recreio_fim}` : "intervalo";
                const cands = (b.professores_candidatos_recreio || []).map((id) => pMap[id] || `Prof ${id}`).join(", ");
                return (
                  <li key={`pre-bdo-t-${idx}`}>
                    <strong>Excesso de duplas obrigatórias na turma ({tNome}):</strong> concentra <strong>{b.pares_obrigatorios_exigidos} duplas obrigatórias</strong> para capacidade atual de{" "}
                    <strong>{b.capacidade_atual_pares} duplas/semana</strong> sem atravessar o intervalo ({recTxt}) (faltam <strong>{b.deficit_pares}</strong>).
                    {cands ? ` Autorize intervalo ou mude para ⭐ Prioridade em: ${cands}.` : ""}
                  </li>
                );
              }
              if (b.tipo === "CONGESTAO_PIVOS_DUPLAS_TURNO") {
                const pivosTxt = (b.horarios_pivos || []).map((p) => `${p}º`).join(" e ");
                const afetados = (b.professores_alta_carga_afetados || []).map((id) => pMap[id] || `Prof ${id}`).join(", ");
                return (
                  <li key={`pre-bdo-pv-${idx}`}>
                    <strong>Congestão nos horários centrais ({pivosTxt} horário):</strong> as <strong>{b.pares_obrigatorios_sem_recreio} duplas obrigatórias</strong> travam o {pivosTxt} horário simultaneamente nas turmas, faltando{" "}
                    <strong>{b.deficit_pivos} vaga(s)</strong> para fechar a carga de {afetados || "professores 30/30"}. Flexibilize alguns professores de 🔒 Obrigatório para ⭐ Prioridade ou autorize intervalo.
                  </li>
                );
              }
              return null;
            })}
          </ul>
        </div>
      )}

      {/* Faixa de Governança Avançada (ETAPA 3: Super-Aulas IFA, Interjornada CPF e Capacidade Física de Salas) */}
      {disponib?.etapa3_resumo &&
        ((disponib.etapa3_resumo.blocos_simultaneos?.length || 0) > 0 ||
          (disponib.etapa3_resumo.professores_multiturno?.length || 0) > 0 ||
          (disponib.etapa3_resumo.recursos_fisicos?.length || 0) > 0) && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-3.5 flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-extrabold text-slate-700 uppercase tracking-wide text-[11px] mr-1">
              🛡️ Governança Avançada:
            </span>

            {(disponib.etapa3_resumo.blocos_simultaneos?.length || 0) > 0 && (
              <span
                className="px-2.5 py-1 rounded-full font-semibold flex items-center gap-1"
                style={{ background: "#f0fdfa", color: "#0f766e", border: "1px solid #99f6e4" }}
                title={disponib.etapa3_resumo.blocos_simultaneos.map((b) => `${b.nome} (${b.turmas_count} turmas)`).join(" • ")}
              >
                🔗 {disponib.etapa3_resumo.blocos_simultaneos.length} Bloco(s) Simultâneo(s) IFA/Unidas
              </span>
            )}

            {(disponib.etapa3_resumo.professores_multiturno?.length || 0) > 0 && (
              <span
                className="px-2.5 py-1 rounded-full font-semibold flex items-center gap-1"
                style={{ background: "#f5f3ff", color: "#5b21b6", border: "1px solid #ddd6fe" }}
                title={disponib.etapa3_resumo.professores_multiturno
                  .map((pm) => `${pm.professor_nome} (${(pm.outros_turnos || []).join("/")})`)
                  .join(" • ")}
              >
                🔄 {disponib.etapa3_resumo.professores_multiturno.length} Prof(s) Multi-Turno (Interjornada CPF ativa)
              </span>
            )}

            {(disponib.etapa3_resumo.recursos_fisicos || []).map((rf) => (
              <span
                key={rf.id}
                className="px-2.5 py-1 rounded-full font-semibold flex items-center gap-1"
                style={
                  rf.gargalo_critico
                    ? { background: "#fef2f2", color: "#b91c1c", border: "1px solid #fca5a5" }
                    : { background: "#eff6ff", color: "#1d4ed8", border: "1px solid #bfdbfe" }
                }
                title={`${rf.nome}: demanda de ${rf.aulas_exigidas} aulas/sem para capacidade máxima de ${rf.capacidade_semanal} aulas/sem (${rf.capacidade} espaço(s) simultâneo(s))`}
              >
                {rf.gargalo_critico ? "⚠️" : "🏟️"} {rf.nome}: {rf.aulas_exigidas}/{rf.capacidade_semanal}h ({rf.ocupacao_pct}%)
              </span>
            ))}
          </div>
        )}

      {/* 3 Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Cobertura */}
        <Card title="Cobertura de Disciplinas" icon="📚" loading={loadC}>
          <CoberturaLista resumo={cobertura?.resumo_por_disciplina} />
        </Card>

        {/* Card 2: Disponibilidade */}
        <Card title="Disponibilidade vs Carga" icon="📅" loading={loadD}>
          {disponib ? (
            <div>
              {disponib.conflitos.length === 0 && disponib.sem_disponibilidade.length === 0 ? (
                <p className="text-sm text-green-700 py-2">✅ Todos os professores têm disponibilidade suficiente!</p>
              ) : (
                <>
                  {disponib.conflitos.map((p) => (
                    <LinhaProf key={p.professor_id} p={p} onIrParaDisponibilidade={onIrParaDisponibilidade} />
                  ))}
                  {disponib.sem_disponibilidade.map((p) => (
                    <LinhaProf key={p.professor_id} p={p} onIrParaDisponibilidade={onIrParaDisponibilidade} />
                  ))}
                  {disponib.ok.length > 0 && (
                    <details className="mt-2">
                      <summary className="text-xs text-green-700 cursor-pointer hover:underline">
                        ✅ Ver {disponib.ok.length} professor(es) sem conflito
                      </summary>
                      <div className="mt-1">
                        {disponib.ok.map((p) => (
                          <LinhaProf key={p.professor_id} p={p} />
                        ))}
                      </div>
                    </details>
                  )}
                </>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-400">Nenhum dado disponível.</p>
          )}
        </Card>

        {/* Card 3: Turmas descobertas */}
        <Card title="Turmas sem Professor" icon="🏫" loading={loadT}>
          {turmasDisc?.possui_semestralidade && (
            <div className="mb-2.5 px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-100 text-[11px] text-indigo-700 flex items-center gap-1.5">
              <span>📅</span>
              <span>
                <strong>Semestralidade por blocos ({semestre || 1}º Semestre):</strong> disciplinas exclusivas do outro bloco semestral são filtradas automaticamente.
              </span>
            </div>
          )}
          <TurmasDescobertasLista lacunas={turmasDisc?.lacunas} />
          {turmasDisc && turmasDisc.total_turmas > 0 && (
            <p className="text-xs text-slate-400 mt-2 pt-2 border-t">
              {turmasDisc.turmas_completas}/{turmasDisc.total_turmas} turmas 100% cobertas
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}

// ─── Página Principal ─────────────────────────────────────────────────────────
const TURNOS = ["Matutino", "Vespertino", "Noturno"];

function capitalizarTurno(t) {
  const s = String(t || "").trim().toLowerCase();
  if (!s) return "Matutino";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function DiagnosticoPreGeracaoPage({
  config,
  turnoInicial = null,
  modoGuiado = false,
  onIrParaDisponibilidade,
  onIrParaGerar,
}) {
  const [abaAtiva, setAbaAtiva] = useState(() => capitalizarTurno(turnoInicial || "Matutino"));
  const [turnos, setTurnos] = useState(TURNOS);
  const vigencia = resolverVigenciaFrontend(config);

  useEffect(() => {
    if (turnoInicial) {
      setAbaAtiva(capitalizarTurno(turnoInicial));
    }
  }, [turnoInicial]);

  // Opcional: buscar turnos reais da API para o ano letivo selecionado
  useEffect(() => {
    api.get("/api/turnos", { params: { ano_letivo: vigencia.ano_letivo } })
      .then(({ data }) => {
        if (Array.isArray(data) && data.length > 0) {
          const nomes = data.map((t) =>
            typeof t === "string" ? t : (t.nome || t.label || String(t))
          ).filter(Boolean);
          if (nomes.length > 0) {
            setTurnos(nomes);
            if (!turnoInicial) {
              setAbaAtiva(nomes[0]);
            }
          }
        }
      })
      .catch(() => {}); // fallback para TURNOS padrão
  }, [vigencia.ano_letivo, turnoInicial]);

  return (
    <div className="p-6 bg-slate-50 min-h-screen">
      {/* Cabeçalho */}
      <div className="mb-5">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-xl font-bold text-slate-800">
            🔍 Diagnóstico de Prontidão do Turno
          </h1>
          {!modoGuiado && <BadgeVigenciaHorario config={config} variant="inline" />}
        </div>
        <p className="text-xs text-slate-500 mt-1">
          Confirme se cargas, professores e disponibilidades fecham matematicamente antes de rodar o motor (mínimo de <strong>50%</strong> de prontidão).
        </p>
      </div>

      {/* Abas por Turno (exibidas apenas fora do modo guiado) */}
      {!modoGuiado && (
        <div className="flex gap-2 mb-6 flex-wrap">
          {turnos.map((t) => (
            <button
              key={t}
              onClick={() => setAbaAtiva(t)}
              className={`px-5 py-2 rounded-xl font-semibold text-sm transition-all border ${
                abaAtiva === t
                  ? "bg-blue-600 text-white border-blue-600 shadow-md"
                  : "bg-white text-slate-600 border-slate-200 hover:border-blue-300 hover:text-blue-600"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      {/* Conteúdo da aba */}
      <DiagnosticoTurno 
        key={`${abaAtiva}-${vigencia.ano_letivo}-${vigencia.semestre_atual}`} 
        turno={abaAtiva} 
        semestre={vigencia.semestre_atual}
        vigencia={vigencia}
        onIrParaDisponibilidade={onIrParaDisponibilidade} 
        onIrParaGerar={onIrParaGerar}
      />

      {/* Botão Revisar quando há callback */}
      {onIrParaDisponibilidade && (
        <div className="mt-6 flex justify-center">
          <button
            onClick={() => onIrParaDisponibilidade(null)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-blue-200 text-blue-700 text-sm font-semibold hover:bg-blue-50 transition-all"
          >
            ← Revisar Disponibilidade dos Professores
          </button>
        </div>
      )}
    </div>
  );
}
