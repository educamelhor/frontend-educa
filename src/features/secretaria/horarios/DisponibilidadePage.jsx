// src/features/secretaria/horarios/DisponibilidadePage.jsx
// ============================================================
// Layout redesenhado: painel esquerdo de professores + cards de dias
// ============================================================
import React, { useState, useEffect, useCallback } from "react";
import api from "../../../services/api";
import BadgeVigenciaHorario, {
  resolverVigenciaFrontend,
  filtrarProfessoresVigentesNoTurno,
  filtrarVinculosVigentesNoTurno,
} from "./BadgeVigenciaHorario";

// ── Constantes ────────────────────────────────────────────────
const DIAS = [
  { num: 1, nome: "Segunda" },
  { num: 2, nome: "Terça"   },
  { num: 3, nome: "Quarta"  },
  { num: 4, nome: "Quinta"  },
  { num: 5, nome: "Sexta"   },
  { num: 6, nome: "Sábado"  },
];

const STATUS_CICLO = ["livre", "evitar", "indisponivel"];

const STATUS_STYLE = {
  livre:        { bg: "#22c55e", hover: "#16a34a", label: "Livre",         text: "#fff" },
  evitar:       { bg: "#f59e0b", hover: "#d97706", label: "Evitar",        text: "#fff" },
  indisponivel: { bg: "#ef4444", hover: "#dc2626", label: "Excluir",       text: "#fff" },
};

const MODOS_AULAS_DUPLAS = [
  {
    id: "simples",
    icon: "1️⃣",
    shortBadge: "1x Simples",
    titulo: "Aula Simples",
    subtitulo: "Distribui 1 aula por dia em dias separados.",
    activeBg: "#fffbeb",
    activeBorder: "#f59e0b",
    activeText: "#92400e",
    badgeBg: "#fef3c7",
    badgeText: "#92400e",
  },
  {
    id: "prioritario",
    icon: "⭐",
    shortBadge: "⭐ 2x",
    titulo: "Prioridade Aulas Duplas",
    subtitulo: "Prioriza duplas geminadas, flexibilizando se necessário.",
    activeBg: "#eff6ff",
    activeBorder: "#2563eb",
    activeText: "#1e3a8a",
    badgeBg: "#e0f2fe",
    badgeText: "#0369a1",
  },
  {
    id: "obrigatorio",
    icon: "🔒",
    shortBadge: "🔒 2x",
    titulo: "Obrigatório Aulas Duplas",
    subtitulo: "Exige aulas duplas geminadas ou informa impossibilidade.",
    activeBg: "#f0fdf4",
    activeBorder: "#16a34a",
    activeText: "#14532d",
    badgeBg: "#dcfce7",
    badgeText: "#15803d",
  },
];

function normalizarPreferenciaProf(raw, escolaPrefereDuplas = true) {
  let regrasObj = {};
  try {
    regrasObj =
      typeof raw?.regras_json === "string"
        ? JSON.parse(raw.regras_json || "{}") || {}
        : raw?.regras_json && typeof raw.regras_json === "object"
        ? { ...raw.regras_json }
        : {};
  } catch {
    regrasObj = {};
  }

  const modoRaw = String(regrasObj.modo_aulas_duplas || raw?.modo_aulas_duplas || "").toLowerCase();
  let modo_aulas_duplas = "prioritario";
  if (["simples", "prioritario", "obrigatorio"].includes(modoRaw)) {
    modo_aulas_duplas = modoRaw;
  } else if (raw?.prefere_aula_unica) {
    modo_aulas_duplas = "simples";
  } else {
    modo_aulas_duplas = escolaPrefereDuplas ? "prioritario" : "simples";
  }

  const autorizar_dupla_recreio =
    modo_aulas_duplas === "obrigatorio"
      ? Boolean(regrasObj.autorizar_dupla_recreio ?? raw?.autorizar_dupla_recreio ?? false)
      : false;

  const folga_pares_obrigatorios =
    modo_aulas_duplas === "obrigatorio"
      ? Math.max(0, Number(regrasObj.folga_pares_obrigatorios ?? raw?.folga_pares_obrigatorios ?? 0) || 0)
      : 0;
  const turmas_folga_dupla =
    modo_aulas_duplas === "obrigatorio" && Array.isArray(regrasObj.turmas_folga_dupla ?? raw?.turmas_folga_dupla)
      ? (regrasObj.turmas_folga_dupla ?? raw?.turmas_folga_dupla).map(Number).filter((x) => x > 0)
      : [];
  const max_duplas_recreio =
    modo_aulas_duplas === "obrigatorio" && autorizar_dupla_recreio
      ? Math.max(0, Number(regrasObj.max_duplas_recreio ?? raw?.max_duplas_recreio ?? 0) || 0)
      : 0;
  const turmas_dupla_recreio =
    modo_aulas_duplas === "obrigatorio" &&
    autorizar_dupla_recreio &&
    Array.isArray(regrasObj.turmas_dupla_recreio ?? raw?.turmas_dupla_recreio)
      ? (regrasObj.turmas_dupla_recreio ?? raw?.turmas_dupla_recreio).map(Number).filter((x) => x > 0)
      : [];

  return {
    modo_aulas_duplas,
    autorizar_dupla_recreio,
    folga_pares_obrigatorios,
    turmas_folga_dupla,
    max_duplas_recreio,
    turmas_dupla_recreio,
    prefere_aula_unica: modo_aulas_duplas === "simples" ? 1 : 0,
    prefere_aula_dupla: modo_aulas_duplas !== "simples" ? 1 : 0,
    evitar_janela_interna: raw?.evitar_janela_interna ? 1 : 0,
    janela_no_inicio_ok: raw?.janela_no_inicio_ok !== undefined ? (raw.janela_no_inicio_ok ? 1 : 0) : 1,
    janela_no_fim_ok: raw?.janela_no_fim_ok !== undefined ? (raw.janela_no_fim_ok ? 1 : 0) : 1,
    max_slots_mesma_turma_dia: Number(raw?.max_slots_mesma_turma_dia ?? 2),
    regras_json: {
      ...regrasObj,
      modo_aulas_duplas,
      autorizar_dupla_recreio,
      folga_pares_obrigatorios,
      turmas_folga_dupla,
      max_duplas_recreio,
      turmas_dupla_recreio,
    },
  };
}

function montarPayloadUpsertPref(professorId, turnoRef, anoLetivoRef, prefObj) {
  const modo = prefObj.modo_aulas_duplas || "prioritario";
  const autorizarRecreio = modo === "obrigatorio" ? Boolean(prefObj.autorizar_dupla_recreio) : false;
  const regrasMerged = {
    ...(prefObj.regras_json || {}),
    modo_aulas_duplas: modo,
    autorizar_dupla_recreio: autorizarRecreio,
  };
  return {
    professor_id: Number(professorId),
    turno: String(turnoRef || "").toLowerCase(),
    ano_letivo: anoLetivoRef,
    modo_aulas_duplas: modo,
    autorizar_dupla_recreio: autorizarRecreio,
    prefere_aula_unica: modo === "simples" ? 1 : 0,
    prefere_aula_dupla: modo !== "simples" ? 1 : 0,
    evitar_janela_interna: prefObj.evitar_janela_interna ? 1 : 0,
    janela_no_inicio_ok: prefObj.janela_no_inicio_ok ?? 1,
    janela_no_fim_ok: prefObj.janela_no_fim_ok ?? 1,
    max_slots_mesma_turma_dia: prefObj.max_slots_mesma_turma_dia ?? 2,
    regras_json: regrasMerged,
  };
}

function proxStatus(s) {
  const idx = STATUS_CICLO.indexOf(s);
  return STATUS_CICLO[(idx + 1) % STATUS_CICLO.length];
}

// ── Componente principal ───────────────────────────────────────
export default function DisponibilidadePage({
  config,
  turnoInicial,
  modoGuiado = false,
  highlightProfId = null,
  onAvancarDiagnostico = null,
}) {
  const turnos           = config?.turnos      || ["matutino", "vespertino"];
  const diasLetivos      = config?.dias_semana || [1, 2, 3, 4, 5];
  const periodosPorTurno = config?.periodos    || { matutino: 5, vespertino: 5 };

  const [turno, setTurno]             = useState(turnoInicial || turnos[0] || "matutino");

  useEffect(() => {
    if (turnoInicial && turnoInicial !== turno) {
      setTurno(turnoInicial);
    }
  }, [turnoInicial]); // eslint-disable-line react-hooks/exhaustive-deps
  const [professores, setProfessores] = useState([]);
  const [profSel, setProfSel]         = useState(null);   // professor selecionado
  const [grid, setGrid]               = useState({});     // { profId: { dia: { ordem: status } } }
  const [dirty, setDirty]             = useState({});
  const [salvando, setSalvando]       = useState(false);
  const [msg, setMsg]                 = useState("");
  const [carregando, setCarregando]   = useState(true);
  const [busca, setBusca]             = useState("");
  const [showModalLimpar, setShowModalLimpar] = useState(false);
  
  // Preferências dos Professores do Turno + Professor Selecionado
  const escolaPrefereDuplas = config?.regras_gerais?.preferencia_aulas_duplas !== false;
  const recreioLiberadoGlobal = config?.regras_gerais?.bloquear_duplas_no_recreio === false;
  const [prefsPorProf, setPrefsPorProf] = useState({});
  const [prefAtual, setPrefAtual] = useState(() => normalizarPreferenciaProf({}, escolaPrefereDuplas));
  const [salvandoPref, setSalvandoPref] = useState(false);
  const [mostrarLotePref, setMostrarLotePref] = useState(false);
  const [aplicandoLotePref, setAplicandoLotePref] = useState(false);

  const nPeriodos = periodosPorTurno[turno] || 5;
  const dias      = DIAS.filter(d => diasLetivos.includes(d.num));
  const vigencia  = resolverVigenciaFrontend(config);

  // ── Carga de dados ───────────────────────────────────────────
  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [resProfs, resDisp] = await Promise.all([
        api.get("/api/professores", { params: { turno, ano_letivo: vigencia.ano_letivo } }),
        api.get("/api/disponibilidades", { params: { turno, ano_letivo: vigencia.ano_letivo } }),
      ]);

      const lista = Array.isArray(resProfs.data)
        ? resProfs.data
        : (resProfs.data?.professores || []);

      // Filtra professores com vínculo ativo no turno e no semestre vigente (Anual ou Semestre Atual)
      const ativos = filtrarProfessoresVigentesNoTurno(lista, turno, vigencia.semestre_atual);
      setProfessores(ativos);

      // monta grid zerado (tudo livre)
      const g = {};
      for (const p of ativos) {
        g[p.id] = {};
        for (const d of dias) {
          g[p.id][d.num] = {};
          for (let o = 1; o <= nPeriodos; o++) g[p.id][d.num][o] = "livre";
        }
      }

      // preenche com dados salvos
      const disp = Array.isArray(resDisp.data) ? resDisp.data : [];
      for (const item of disp) {
        if (g[item.professor_id]?.[item.dia]) {
          g[item.professor_id][item.dia][item.ordem] = item.status || "livre";
        }
      }

      setGrid(g);
      setDirty({});

      // seleciona highlight ou primeiro
      if (highlightProfId && ativos.find(p => p.id === highlightProfId)) {
        setProfSel(highlightProfId);
      } else if (ativos.length > 0 && (!profSel || !ativos.find(p => p.id === profSel))) {
        setProfSel(ativos[0].id);
      }

      // Hidrata preferências do turno em lote (com fallback paralelo seguro caso endpoint batch ainda não esteja ativo)
      carregarPreferenciasDoTurno(ativos);
    } catch (e) {
      console.error("Erro ao carregar disponibilidades", e);
    } finally {
      setCarregando(false);
    }
  }, [turno, vigencia.ano_letivo]); // eslint-disable-line

  const carregarPreferenciasDoTurno = useCallback(async (listaProfs) => {
    if (!Array.isArray(listaProfs) || listaProfs.length === 0) {
      setPrefsPorProf({});
      return;
    }
    const turnoNorm = String(turno || "").toLowerCase();
    try {
      const resBatch = await api.get("/api/preferencias/turno", {
        params: { turno: turnoNorm, ano_letivo: vigencia.ano_letivo },
      });
      const rawMap = resBatch?.data?.preferencias || null;
      if (rawMap && typeof rawMap === "object") {
        const nextMap = {};
        for (const p of listaProfs) {
          nextMap[p.id] = normalizarPreferenciaProf(rawMap[p.id] || rawMap[String(p.id)] || {}, escolaPrefereDuplas);
        }
        setPrefsPorProf(nextMap);
        return;
      }
    } catch {
      // Fallback individual em chunks de 8 professores (zero impacto na renderização)
    }

    const nextMap = {};
    const chunkSize = 8;
    for (let i = 0; i < listaProfs.length; i += chunkSize) {
      const slice = listaProfs.slice(i, i + chunkSize);
      const results = await Promise.all(
        slice.map((p) =>
          api
            .get("/api/preferencias", {
              params: { professor_id: p.id, turno: turnoNorm, ano_letivo: vigencia.ano_letivo },
            })
            .then((r) => [p.id, normalizarPreferenciaProf(r.data, escolaPrefereDuplas)])
            .catch(() => [p.id, normalizarPreferenciaProf({}, escolaPrefereDuplas)])
        )
      );
      for (const [id, prefNorm] of results) {
        nextMap[id] = prefNorm;
      }
    }
    setPrefsPorProf(nextMap);
  }, [turno, vigencia.ano_letivo, escolaPrefereDuplas]);

  useEffect(() => { carregar(); }, [carregar]);

  // ── Sincroniza Preferências do Professor Selecionado ───────────────────
  useEffect(() => {
    if (!profSel) return;
    if (prefsPorProf[profSel]) {
      setPrefAtual(prefsPorProf[profSel]);
      return;
    }
    api.get("/api/preferencias", { params: { professor_id: profSel, turno, ano_letivo: vigencia.ano_letivo } })
      .then(res => {
        const normPref = normalizarPreferenciaProf(res.data, escolaPrefereDuplas);
        setPrefAtual(normPref);
        setPrefsPorProf(prev => ({ ...prev, [profSel]: normPref }));
      })
      .catch(err => console.error("Erro ao carregar preferências do professor:", err));
  }, [profSel, turno, vigencia.ano_letivo, prefsPorProf, escolaPrefereDuplas]);

  // ── Persistir Preferência Individual (Não-Destrutiva em regras_json) ───
  async function salvarPreferenciaProf(patch) {
    if (!profSel) return;
    const anterior = prefAtual;
    const proximoModo = patch.modo_aulas_duplas ?? anterior.modo_aulas_duplas ?? "prioritario";
    const proximoRecreio =
      proximoModo === "obrigatorio"
        ? Boolean(patch.autorizar_dupla_recreio ?? anterior.autorizar_dupla_recreio)
        : false;

    const clicouModoManual = patch.modo_aulas_duplas !== undefined;
    const clicouRecreioManual = patch.autorizar_dupla_recreio !== undefined;

    const novaFolgaPares =
      proximoModo !== "obrigatorio" || clicouModoManual
        ? 0
        : Math.max(0, Number(anterior.folga_pares_obrigatorios ?? anterior.regras_json?.folga_pares_obrigatorios ?? 0) || 0);
    const novasTurmasFolga =
      proximoModo !== "obrigatorio" || clicouModoManual
        ? []
        : Array.isArray(anterior.turmas_folga_dupla ?? anterior.regras_json?.turmas_folga_dupla)
        ? anterior.turmas_folga_dupla ?? anterior.regras_json?.turmas_folga_dupla
        : [];
    const novoMaxDuplasRecreio =
      proximoModo !== "obrigatorio" || !proximoRecreio || clicouRecreioManual
        ? 0
        : Math.max(0, Number(anterior.max_duplas_recreio ?? anterior.regras_json?.max_duplas_recreio ?? 0) || 0);
    const novasTurmasRecreio =
      proximoModo !== "obrigatorio" || !proximoRecreio || clicouRecreioManual
        ? []
        : Array.isArray(anterior.turmas_dupla_recreio ?? anterior.regras_json?.turmas_dupla_recreio)
        ? anterior.turmas_dupla_recreio ?? anterior.regras_json?.turmas_dupla_recreio
        : [];

    const novaPref = normalizarPreferenciaProf(
      {
        ...anterior,
        ...patch,
        modo_aulas_duplas: proximoModo,
        autorizar_dupla_recreio: proximoRecreio,
        folga_pares_obrigatorios: novaFolgaPares,
        turmas_folga_dupla: novasTurmasFolga,
        max_duplas_recreio: novoMaxDuplasRecreio,
        turmas_dupla_recreio: novasTurmasRecreio,
        regras_json: {
          ...(anterior.regras_json || {}),
          modo_aulas_duplas: proximoModo,
          autorizar_dupla_recreio: proximoRecreio,
          folga_pares_obrigatorios: novaFolgaPares,
          turmas_folga_dupla: novasTurmasFolga,
          max_duplas_recreio: novoMaxDuplasRecreio,
          turmas_dupla_recreio: novasTurmasRecreio,
        },
      },
      escolaPrefereDuplas
    );

    setPrefAtual(novaPref);
    setPrefsPorProf(prev => ({ ...prev, [profSel]: novaPref }));
    setSalvandoPref(true);
    try {
      await api.post(
        "/api/preferencias/upsert",
        montarPayloadUpsertPref(profSel, turno, vigencia.ano_letivo, novaPref)
      );
    } catch (e) {
      console.error("Erro ao salvar preferência:", e);
      setPrefAtual(anterior);
      setPrefsPorProf(prev => ({ ...prev, [profSel]: anterior }));
      setMsg("⚠️ Não foi possível salvar a preferência deste professor. Tente novamente.");
      setTimeout(() => setMsg(""), 4000);
    } finally {
      setSalvandoPref(false);
    }
  }

  // ── Aplicar Regime de Aulas Duplas em Lote para Todo o Turno ───────────
  async function aplicarModoDuplasEmLote(novoModo) {
    if (!professores.length || aplicandoLotePref) return;
    setAplicandoLotePref(true);
    const snapshotAnterior = { ...prefsPorProf };

    const novoMapa = {};
    for (const p of professores) {
      const baseP = prefsPorProf[p.id] || normalizarPreferenciaProf({}, escolaPrefereDuplas);
      novoMapa[p.id] = normalizarPreferenciaProf(
        {
          ...baseP,
          modo_aulas_duplas: novoModo,
          autorizar_dupla_recreio: false,
          folga_pares_obrigatorios: 0,
          turmas_folga_dupla: [],
          max_duplas_recreio: 0,
          turmas_dupla_recreio: [],
          regras_json: {
            ...(baseP.regras_json || {}),
            modo_aulas_duplas: novoModo,
            autorizar_dupla_recreio: false,
            folga_pares_obrigatorios: 0,
            turmas_folga_dupla: [],
            max_duplas_recreio: 0,
            turmas_dupla_recreio: [],
          },
        },
        escolaPrefereDuplas
      );
    }

    setPrefsPorProf(novoMapa);
    if (profSel && novoMapa[profSel]) {
      setPrefAtual(novoMapa[profSel]);
    }

    try {
      let loteOk = false;
      try {
        await api.post("/api/preferencias/lote", {
          turno: String(turno || "").toLowerCase(),
          ano_letivo: vigencia.ano_letivo,
          professor_ids: professores.map((p) => p.id),
          modo_aulas_duplas: novoModo,
          autorizar_dupla_recreio: false,
          limpar_micro_excecoes: true,
        });
        loteOk = true;
      } catch {
        loteOk = false;
      }

      if (!loteOk) {
        const chunkSize = 8;
        for (let i = 0; i < professores.length; i += chunkSize) {
          const slice = professores.slice(i, i + chunkSize);
          await Promise.all(
            slice.map((p) =>
              api.post(
                "/api/preferencias/upsert",
                montarPayloadUpsertPref(p.id, turno, vigencia.ano_letivo, novoMapa[p.id])
              )
            )
          );
        }
      }

      const labelModo = MODOS_AULAS_DUPLAS.find((m) => m.id === novoModo)?.titulo || novoModo;
      setMostrarLotePref(false);
      setMsg(`✅ Padrão "${labelModo}" aplicado aos ${professores.length} professores do turno!`);
      setTimeout(() => setMsg(""), 4000);
    } catch (e) {
      console.error("Erro ao aplicar padrão em lote:", e);
      setPrefsPorProf(snapshotAnterior);
      if (profSel && snapshotAnterior[profSel]) {
        setPrefAtual(snapshotAnterior[profSel]);
      }
      setMsg("⚠️ Falha ao aplicar configuração em lote. Tente novamente.");
      setTimeout(() => setMsg(""), 4000);
    } finally {
      setAplicandoLotePref(false);
    }
  }

  // ── Toggle de slot ────────────────────────────────────────────
  function toggle(dia, ordem) {
    if (!profSel) return;
    setGrid(prev => {
      const cur = prev[profSel]?.[dia]?.[ordem] || "livre";
      return {
        ...prev,
        [profSel]: {
          ...prev[profSel],
          [dia]: { ...prev[profSel][dia], [ordem]: proxStatus(cur) },
        },
      };
    });
    setDirty(prev => ({ ...prev, [profSel]: true }));
  }

  // ── Próximo status em lote do dia inteiro (Amarelo=Evitar → Vermelho=Excluir → Verde=Livre) ──
  function getProxStatusDia(dia) {
    if (!profSel) return "evitar";
    const slotsDia = grid[profSel]?.[dia] || {};
    let todosEvitar = true;
    let todosIndisponivel = true;
    for (let o = 1; o <= nPeriodos; o++) {
      const st = slotsDia[o] || "livre";
      if (st !== "evitar") todosEvitar = false;
      if (st !== "indisponivel") todosIndisponivel = false;
    }
    if (todosEvitar) return "indisponivel";
    if (todosIndisponivel) return "livre";
    return "evitar";
  }

  function toggleDiaInteiro(dia) {
    if (!profSel) return;
    const novoStatus = getProxStatusDia(dia);
    setGrid(prev => {
      const novoDia = {};
      for (let o = 1; o <= nPeriodos; o++) {
        novoDia[o] = novoStatus;
      }
      return {
        ...prev,
        [profSel]: {
          ...(prev[profSel] || {}),
          [dia]: novoDia,
        },
      };
    });
    setDirty(prev => ({ ...prev, [profSel]: true }));
  }

  // ── Salvar ────────────────────────────────────────────────────
  async function salvarTudo() {
    const ids = Object.keys(dirty).map(Number);
    if (ids.length === 0) {
      setMsg("Nada para salvar.");
      setTimeout(() => setMsg(""), 2500);
      return;
    }
    setSalvando(true);
    setMsg("");
    let erros = 0;
    const profsComErro = {};
    for (const profId of ids) {
      for (const d of dias) {
        const periodos = [];
        for (let o = 1; o <= nPeriodos; o++) {
          periodos.push({ ordem: o, status: grid[profId]?.[d.num]?.[o] || "livre" });
        }
        try {
          await api.post("/api/disponibilidades/upsert", {
            professor_id: profId,
            turno:        turno.toLowerCase(),
            ano_letivo:   vigencia.ano_letivo,
            dia_semana:   d.num,
            status_padrao: "livre",
            periodos,
          });
        } catch {
          erros++;
          profsComErro[profId] = true;
        }
      }
    }
    setSalvando(false);
    setDirty(profsComErro);
    if (erros > 0) {
      setMsg(`⚠️ Falha ao salvar ${erros} registro(s). O botão "Salvar Tudo" permanece ativo para nova tentativa.`);
    } else {
      setMsg("✅ Salvo com sucesso!");
      setTimeout(() => setMsg(""), 3000);
    }
  }

  // ── Limpar Tudo ───────────────────────────────────────────────
  // Reseta TODOS os professores para "livre" em todos os slots e salva no BD.
  // Útil para: inicializar professores sem dados ou limpar restrições antigas.
  async function executarLimparTudo() {
    const total = professores.length;
    if (total === 0) return;
    
    setShowModalLimpar(false);

    // 1) Monta grid zerado (tudo livre) para todos os professores
    const novoGrid = {};
    const novoDirty = {};
    for (const p of professores) {
      novoGrid[p.id] = {};
      novoDirty[p.id] = true;
      for (const d of dias) {
        novoGrid[p.id][d.num] = {};
        for (let o = 1; o <= nPeriodos; o++) novoGrid[p.id][d.num][o] = "livre";
      }
    }
    setGrid(novoGrid);
    setDirty(novoDirty);

    // 2) Salva todos no BD imediatamente
    setSalvando(true);
    setMsg("🧹 Limpando e salvando todos os professores…");
    let erros = 0;
    let salvos = 0;
    const profsComErro = {};
    for (const p of professores) {
      for (const d of dias) {
        const periodos = [];
        for (let o = 1; o <= nPeriodos; o++) periodos.push({ ordem: o, status: "livre" });
        try {
          await api.post("/api/disponibilidades/upsert", {
            professor_id:  p.id,
            turno:         turno.toLowerCase(),
            ano_letivo:    vigencia.ano_letivo,
            dia_semana:    d.num,
            status_padrao: "livre",
            periodos,
          });
          salvos++;
        } catch {
          erros++;
          profsComErro[p.id] = true;
        }
      }
    }
    setSalvando(false);
    setDirty(profsComErro);
    const msg = erros > 0
      ? `⚠️ Concluído com ${erros} erro(s) (${salvos} registros salvos). Clique em "Salvar Tudo" para reenviar os pendentes.`
      : `✅ ${total} professores inicializados como Livre!`;
    setMsg(msg);
    if (erros === 0) {
      setTimeout(() => setMsg(""), 4000);
    }
  }

  // ── Helpers ───────────────────────────────────────────────────
  // Helper para extrair disciplinas únicas do professor no turno e semestre vigente
  const getDisciplinas = (p) => {
    if (!p) return [];
    const vincSource = Array.isArray(p.vinculos_vigentes) && p.vinculos_vigentes.length > 0
      ? p.vinculos_vigentes
      : filtrarVinculosVigentesNoTurno(p.vinculos, turno, vigencia.semestre_atual);
    if (vincSource.length > 0) {
      const d = vincSource
        .filter(v => v.disciplina_nome)
        .map(v => v.disciplina_nome);
      if (d.length > 0) return [...new Set(d)];
    }
    const fallback = p.disciplina_nome || p.disciplina;
    return fallback ? [fallback] : ["—"];
  };

  const profsFiltrados = professores.filter(p =>
    !busca || `${p.nome} ${getDisciplinas(p).join(" ")}`.toLowerCase().includes(busca.toLowerCase())
  );

  const profAtual = professores.find(p => p.id === profSel);

  const temDirty = Object.keys(dirty).length > 0;

  // ordinal
  const ord = n => `${n}º`;

  // ── Render ────────────────────────────────────────────────────
  return (
    <div style={{ fontFamily: "'Montserrat', sans-serif", display: "flex", flexDirection: "column", gap: 0, flex: 1, minHeight: 0 }}>

      {/* ── Barra superior ── */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "14px 24px", borderBottom: "1px solid #e2e8f0",
        background: "#fff", flexWrap: "wrap", gap: 12,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 20 }}>📅</span>
            <div>
              <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, color: "#1e3a5f" }}>
                Disponibilidade dos Professores
              </h2>
              {modoGuiado && (
                <div style={{ fontSize: 11.5, color: "#64748b", fontWeight: 500 }}>
                  Clique nos horários para alternar entre Livre (verde), Evitar (laranja) e Excluir (vermelho)
                </div>
              )}
            </div>
          </div>
          {!modoGuiado && <BadgeVigenciaHorario config={config} variant="inline" />}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {/* Seletor de turno (exibido apenas fora do modo guiado) */}
          {!modoGuiado && (
            <div style={{ display: "flex", gap: 0, borderRadius: 8, overflow: "hidden", border: "1px solid #e2e8f0" }}>
              {turnos.map(t => (
                <button key={t} onClick={() => setTurno(t)} style={{
                  padding: "8px 18px", border: "none", cursor: "pointer",
                  background: turno === t ? "#2563eb" : "#fff",
                  color:      turno === t ? "#fff"    : "#64748b",
                  fontWeight: 700, fontSize: 12, textTransform: "uppercase",
                  letterSpacing: 0.5, transition: "all 0.18s",
                }}>
                  {t}
                </button>
              ))}
            </div>
          )}

          {/* Limpar Tudo */}
          <button onClick={() => setShowModalLimpar(true)} disabled={salvando} title="Apaga todas as marcações e inicializa todos os professores como Livre" style={{
            padding: "8px 16px", borderRadius: 8,
            border: "1px solid #fca5a5",
            background: salvando ? "#e2e8f0" : "#fff1f2",
            color: salvando ? "#94a3b8" : "#dc2626",
            fontWeight: 700, fontSize: 12.5,
            cursor: salvando ? "not-allowed" : "pointer",
            transition: "all 0.18s",
          }}
            onMouseEnter={e => { if (!salvando) { e.currentTarget.style.background = "#fecdd3"; } }}
            onMouseLeave={e => { if (!salvando) { e.currentTarget.style.background = "#fff1f2"; } }}
          >
            🧹 Limpar Tudo
          </button>

          {/* Salvar */}
          <button onClick={salvarTudo} disabled={salvando || !temDirty} style={{
            padding: "8px 18px", borderRadius: 8, border: "none",
            background: temDirty ? "#2563eb" : "#e2e8f0",
            color: temDirty ? "#fff" : "#94a3b8",
            fontWeight: 700, fontSize: 12.5, cursor: temDirty ? "pointer" : "not-allowed",
            transition: "all 0.18s",
          }}>
            {salvando ? "Salvando…" : "💾 Salvar Tudo"}
          </button>

          {/* Avanço Guiado para Etapa 2 (Diagnóstico) */}
          {typeof onAvancarDiagnostico === "function" && (
            <button
              type="button"
              onClick={() => {
                if (temDirty) {
                  setMsg("⚠️ Salve as alterações de disponibilidade antes de avançar para o Diagnóstico.");
                  return;
                }
                onAvancarDiagnostico();
              }}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: temDirty ? "#f8fafc" : "#0f172a",
                color: temDirty ? "#64748b" : "#ffffff",
                fontWeight: 700,
                fontSize: 12.5,
                cursor: "pointer",
                transition: "all 0.18s",
              }}
              title="Seguir para a Etapa 2: Diagnóstico de Prontidão"
            >
              Diagnóstico →
            </button>
          )}
        </div>

        {msg && (
          <div style={{
            width: "100%", textAlign: "center", fontSize: 13, fontWeight: 600,
            color: msg.startsWith("✅") ? "#15803d" : msg.startsWith("⚠️") ? "#b45309" : "#64748b",
          }}>{msg}</div>
        )}
      </div>

      {/* ── Corpo: painel esquerdo + área de dias ── */}
      <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>

        {/* ── Painel esquerdo — Lista de professores ── */}
        <div style={{
          width: 240, flexShrink: 0,
          borderRight: "1px solid #e2e8f0",
          background: "#f8fafc",
          display: "flex", flexDirection: "column",
        }}>
          {/* Header do painel */}
          <div style={{ padding: "14px 14px 10px", borderBottom: "1px solid #e2e8f0" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, marginBottom: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 0.8 }}>
                👤 Professores
              </div>
              {professores.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMostrarLotePref(prev => !prev)}
                  title="Definir formato de aulas padrão para todos os professores deste turno"
                  style={{
                    padding: "2px 8px",
                    borderRadius: 999,
                    border: mostrarLotePref ? "1px solid #2563eb" : "1px solid #cbd5e1",
                    background: mostrarLotePref ? "#eff6ff" : "#ffffff",
                    color: mostrarLotePref ? "#1d4ed8" : "#475569",
                    fontSize: 10,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  ⚙️ Em Lote
                </button>
              )}
            </div>

            {mostrarLotePref && (
              <div
                style={{
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  borderRadius: 10,
                  padding: "8px 9px",
                  marginBottom: 8,
                  boxShadow: "0 4px 12px rgba(15, 23, 42, 0.06)",
                }}
              >
                <div style={{ fontSize: 10.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  Aplicar a todos ({professores.length}):
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {MODOS_AULAS_DUPLAS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={aplicandoLotePref}
                      onClick={() => aplicarModoDuplasEmLote(m.id)}
                      style={{
                        textAlign: "left",
                        padding: "5px 8px",
                        borderRadius: 7,
                        border: `1px solid ${m.activeBorder}55`,
                        background: m.activeBg,
                        color: m.activeText,
                        fontSize: 10.5,
                        fontWeight: 700,
                        cursor: aplicandoLotePref ? "wait" : "pointer",
                      }}
                    >
                      {m.icon} {m.titulo}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <input
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Buscar…"
              style={{
                width: "100%", padding: "7px 10px", borderRadius: 7,
                border: "1px solid #e2e8f0", fontSize: 12,
                background: "#fff", outline: "none", boxSizing: "border-box",
              }}
            />
          </div>

          {/* Lista */}
          <div style={{ flex: 1, overflowY: "auto", padding: "8px 8px" }}>
            {carregando ? (
              <div style={{ textAlign: "center", color: "#94a3b8", fontSize: 13, padding: 24 }}>Carregando…</div>
            ) : profsFiltrados.length === 0 ? (
              <div style={{ textAlign: "center", color: "#94a3b8", fontSize: 12, padding: 20 }}>Nenhum professor</div>
            ) : profsFiltrados.map(p => {
              const sel     = p.id === profSel;
              const isDirty = dirty[p.id];
              return (
                <button
                  key={p.id}
                  onClick={() => setProfSel(p.id)}
                  style={{
                    width: "100%", textAlign: "left",
                    padding: "10px 12px", borderRadius: 9, marginBottom: 4,
                    border: sel ? "2px solid #2563eb" : "2px solid transparent",
                    background: sel ? "#eff6ff" : "transparent",
                    cursor: "pointer", transition: "all 0.15s",
                    position: "relative",
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: sel ? 700 : 600, color: sel ? "#1d4ed8" : "#1e293b", lineHeight: 1.3 }}>
                    {p.nome}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 4, marginTop: 4 }}>
                    {getDisciplinas(p).map(d => (
                      <span key={d} style={{
                        background: sel ? "#bfdbfe" : "#e2e8f0",
                        color: sel ? "#1d4ed8" : "#475569",
                        padding: "2px 6px",
                        borderRadius: 4,
                        fontSize: 10,
                        fontWeight: 700
                      }}>
                        {d}
                      </span>
                    ))}
                    {(() => {
                      const pPref = prefsPorProf[p.id];
                      if (!pPref) return null;
                      const mInfo = MODOS_AULAS_DUPLAS.find(m => m.id === pPref.modo_aulas_duplas) || MODOS_AULAS_DUPLAS[1];
                      const badgeTxt =
                        pPref.modo_aulas_duplas === "obrigatorio" && pPref.autorizar_dupla_recreio
                          ? "🔒 2x ☕"
                          : mInfo.shortBadge;
                      return (
                        <span
                          style={{
                            background: mInfo.badgeBg,
                            color: mInfo.badgeText,
                            padding: "2px 6px",
                            borderRadius: 999,
                            fontSize: 9.5,
                            fontWeight: 800,
                          }}
                          title={`Regime: ${mInfo.titulo}${pPref.autorizar_dupla_recreio ? " (autoriza dupla no intervalo)" : ""}`}
                        >
                          {badgeTxt}
                        </span>
                      );
                    })()}
                  </div>
                  {isDirty && (
                    <span style={{
                      position: "absolute", top: 8, right: 8,
                      width: 8, height: 8, borderRadius: "50%",
                      background: "#f59e0b",
                    }} />
                  )}
                </button>
              );
            })}
          </div>

          {/* Legenda */}
          <div style={{ padding: "12px 14px", borderTop: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: 6 }}>
            {Object.entries(STATUS_STYLE).map(([s, c]) => (
              <div key={s} style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <div style={{ width: 14, height: 14, borderRadius: 4, background: c.bg, flexShrink: 0 }} />
                <span style={{ fontSize: 11, color: "#64748b" }}>{c.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Área principal — Cards dos dias ── */}
        <div style={{ flex: 1, overflowX: "auto", overflowY: "auto", background: "#f1f5f9", padding: "20px 16px" }}>

          {/* Badge do professor selecionado */}
          {profAtual ? (
            <div style={{
              display: "flex", justifyContent: "center", marginBottom: 20,
            }}>
              <div style={{
                display: "inline-flex", alignItems: "center", gap: 10,
                background: "#1e3a5f", color: "#fff",
                padding: "10px 22px", borderRadius: 40,
                boxShadow: "0 4px 16px rgba(30,58,95,0.25)",
              }}>
                <div style={{
                  width: 34, height: 34, borderRadius: "50%",
                  background: "#2563eb", display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 15, fontWeight: 800,
                }}>
                  {profAtual.nome?.[0] || "?"}
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{profAtual.nome}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                    {getDisciplinas(profAtual).map(d => (
                      <span key={d} style={{
                        background: "rgba(255,255,255,0.25)",
                        color: "#fff",
                        padding: "2px 8px",
                        borderRadius: 4,
                        fontSize: 11,
                        fontWeight: 700
                      }}>
                        {d}
                      </span>
                    ))}
                    <span style={{
                      background: "rgba(0,0,0,0.15)",
                      color: "#93c5fd",
                      padding: "2px 8px",
                      borderRadius: 4,
                      fontSize: 11,
                      fontWeight: 700
                    }}>
                      {turno.charAt(0).toUpperCase() + turno.slice(1)}
                    </span>
                  </div>
                </div>
                <div style={{
                  background: "rgba(255,255,255,0.15)", borderRadius: 20, padding: "3px 12px", fontSize: 11, fontWeight: 600,
                }}>
                  {nPeriodos} aulas/dia
                </div>
              </div>
            </div>
          ) : (
            <div style={{
              textAlign: "center", color: "#94a3b8", fontSize: 14, marginBottom: 20,
              background: "#fff", borderRadius: 12, padding: "16px 24px",
              border: "2px dashed #e2e8f0",
            }}>
              ← Selecione um professor na lista para configurar a disponibilidade
            </div>
          )}

          {/* Cards dos dias */}
          {carregando ? (
            <div style={{ textAlign: "center", color: "#94a3b8", padding: 40 }}>Carregando…</div>
          ) : (
            <div style={{ display: "flex", gap: 12, flexWrap: "nowrap", justifyContent: "stretch", width: "100%" }}>
              {dias.map(d => (
                <div key={d.num} style={{
                  flex: 1,
                  background: "#fff",
                  borderRadius: 16,
                  boxShadow: "0 2px 12px rgba(0,0,0,0.07)",
                  border: "1px solid #e2e8f0",
                  padding: "14px 12px",
                  display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
                  minWidth: 0,
                }}>
                  {/* Nome do dia + Badge rápido de alternância do dia inteiro */}
                  {(() => {
                    const proxDia = getProxStatusDia(d.num);
                    const scDia   = STATUS_STYLE[proxDia];
                    const ativo   = !!profSel;
                    return (
                      <div style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        paddingBottom: 8, borderBottom: "2px solid #e2e8f0", width: "100%",
                      }}>
                        <span style={{ width: 22, flexShrink: 0 }} />
                        <span style={{
                          fontSize: 12, fontWeight: 800, color: "#1e3a5f",
                          textTransform: "uppercase", letterSpacing: 0.8, textAlign: "center",
                        }}>
                          {d.nome}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleDiaInteiro(d.num)}
                          disabled={!ativo}
                          style={{
                            width: 22,
                            height: 14,
                            borderRadius: 999,
                            border: "none",
                            padding: 0,
                            flexShrink: 0,
                            background: ativo ? scDia.bg : "#cbd5e1",
                            cursor: ativo ? "pointer" : "not-allowed",
                            boxShadow: ativo ? `0 1px 5px ${scDia.bg}88` : "none",
                            transition: "all 0.15s ease",
                          }}
                          onMouseEnter={e => {
                            if (ativo) {
                              e.currentTarget.style.background = scDia.hover;
                              e.currentTarget.style.transform = "scale(1.12)";
                            }
                          }}
                          onMouseLeave={e => {
                            if (ativo) {
                              e.currentTarget.style.background = scDia.bg;
                              e.currentTarget.style.transform = "scale(1)";
                            }
                          }}
                        />
                      </div>
                    );
                  })()}

                  {/* Botões de slot */}
                  {Array.from({ length: nPeriodos }, (_, i) => i + 1).map(ordem => {
                    const status  = (profSel && grid[profSel]?.[d.num]?.[ordem]) || "livre";
                    const sc      = STATUS_STYLE[status];
                    const ativo   = !!profSel;
                    const hTurno  = config?.horarios_por_turno?.[String(turno || "").toLowerCase()] || {};
                    const hSlot   = hTurno[ordem] || hTurno[String(ordem)] || null;
                    const hIni    = hSlot?.inicio || "";
                    const hRange  = hSlot?.inicio && hSlot?.fim ? ` (${hSlot.inicio}–${hSlot.fim})` : "";
                    const labelBase = hIni ? `${ord(ordem)} · ${hIni}` : ord(ordem);
                    return (
                      <button
                        key={ordem}
                        onClick={() => toggle(d.num, ordem)}
                        disabled={!ativo}
                        title={ativo ? `${d.nome} · ${ord(ordem)} aula${hRange} · ${sc.label}` : "Selecione um professor"}
                        style={{
                          width: "100%", height: 38, borderRadius: 20,
                          border: "none",
                          background: ativo ? sc.bg : "#e2e8f0",
                          color: ativo ? sc.text : "#94a3b8",
                          fontWeight: 700, fontSize: hIni && status !== "livre" ? 12 : 13,
                          cursor: ativo ? "pointer" : "not-allowed",
                          transition: "all 0.15s",
                          boxShadow: ativo ? `0 2px 8px ${sc.bg}88` : "none",
                        }}
                        onMouseEnter={e => { if (ativo) e.currentTarget.style.background = sc.hover; }}
                        onMouseLeave={e => { if (ativo) e.currentTarget.style.background = sc.bg; }}
                      >
                        {status === "livre" ? labelBase : `${labelBase} - ${sc.label}`}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}

          {/* Painel Clean de Regras Individuais do Professor (com Revelação Progressiva) */}
          {profAtual && !carregando && (() => {
            const turnoKey = String(turno || "matutino").toLowerCase();
            const recAposRaw =
              config?.regras_gerais?.recreio_apos_periodo?.[turnoKey] ??
              config?.intervalos_por_turno?.[turnoKey]?.apos_periodo ??
              (turnoKey.includes("noturno") ? (nPeriodos >= 5 ? 3 : 2) : 3);
            const recApos = Number(recAposRaw) || 0;
            const parRecreioTxt =
              recApos > 0 && recApos < nPeriodos
                ? ` (${recApos}ª e ${recApos + 1}ª aula)`
                : "";
            const ehObrigatorio = prefAtual.modo_aulas_duplas === "obrigatorio";
            const autorizaRecreioAtivo = Boolean(prefAtual.autorizar_dupla_recreio);

            return (
              <div style={{
                marginTop: 22, background: "#fff", padding: "20px 24px",
                borderRadius: 16, border: "1px solid #e2e8f0", boxShadow: "0 2px 12px rgba(0,0,0,0.04)"
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: "#1e3a5f", display: "flex", alignItems: "center", gap: 8 }}>
                    <span>⚙️</span> Formato de Aulas e Exceções para {profAtual.nome.split(" ")[0]}
                  </h3>
                  {salvandoPref && (
                    <span style={{ fontSize: 11.5, color: "#2563eb", fontWeight: 700 }}>
                      Salvando preferência…
                    </span>
                  )}
                </div>

                {/* Seletor Clean de 3 Opções (Simples | Prioridade Duplas | Obrigatório Duplas) */}
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))",
                  gap: 10,
                }}>
                  {MODOS_AULAS_DUPLAS.map((m) => {
                    const ativo = prefAtual.modo_aulas_duplas === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => salvarPreferenciaProf({ modo_aulas_duplas: m.id })}
                        style={{
                          textAlign: "left",
                          padding: "13px 15px",
                          borderRadius: 13,
                          border: ativo ? `2px solid ${m.activeBorder}` : "1px solid #e2e8f0",
                          background: ativo ? m.activeBg : "#f8fafc",
                          cursor: "pointer",
                          transition: "all 0.16s ease",
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                          <span style={{ fontSize: 13.5, fontWeight: 800, color: ativo ? m.activeText : "#1e293b" }}>
                            {m.icon} {m.titulo}
                          </span>
                          {ativo && (
                            <span style={{
                              fontSize: 10,
                              fontWeight: 800,
                              padding: "2px 7px",
                              borderRadius: 999,
                              background: m.activeBorder,
                              color: "#ffffff",
                            }}>
                              Ativo
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: 11.5, color: ativo ? m.activeText : "#64748b", lineHeight: 1.35 }}>
                          {m.subtitulo}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Revelação Progressiva: Micro-exceção cirúrgica aplicada pelo Diagnóstico 100% (quando ativa) */}
                {ehObrigatorio &&
                  (Number(prefAtual.folga_pares_obrigatorios || 0) > 0 ||
                    Number(prefAtual.max_duplas_recreio || 0) > 0) && (
                    <div
                      style={{
                        marginTop: 10,
                        padding: "8px 13px",
                        borderRadius: 10,
                        background: "#eff6ff",
                        border: "1px solid #bfdbfe",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 8,
                        fontSize: 11.8,
                        color: "#1e3a8a",
                      }}
                    >
                      <span>
                        🎯 <strong>Micro-exceção cirúrgica ativa (Fechamento 100%):</strong>{" "}
                        {Number(prefAtual.folga_pares_obrigatorios || 0) > 0 &&
                          `até ${prefAtual.folga_pares_obrigatorios} dupla(s) pode(m) virar aulas simples se necessário`}
                        {Number(prefAtual.folga_pares_obrigatorios || 0) > 0 &&
                          Number(prefAtual.max_duplas_recreio || 0) > 0 &&
                          " • "}
                        {Number(prefAtual.max_duplas_recreio || 0) > 0 &&
                          `até ${prefAtual.max_duplas_recreio} dupla(s) autorizada(s) no intervalo`}
                        {" (todas as demais duplas continuam 🔒 Obrigatórias)."}
                      </span>
                      <button
                        type="button"
                        onClick={() => salvarPreferenciaProf({ modo_aulas_duplas: "obrigatorio", autorizar_dupla_recreio: false })}
                        style={{
                          padding: "3px 9px",
                          borderRadius: 6,
                          border: "1px solid #93c5fd",
                          background: "#ffffff",
                          color: "#1d4ed8",
                          fontWeight: 700,
                          fontSize: 11,
                          cursor: "pointer",
                        }}
                      >
                        Restaurar 100% Estrito
                      </button>
                    </div>
                  )}

                {/* Revelação Progressiva: Abre automaticamente APENAS quando "Obrigatório Aulas Duplas" está marcado */}
                {ehObrigatorio && (
                  <div style={{
                    marginTop: 12,
                    padding: "12px 16px",
                    borderRadius: 12,
                    background: recreioLiberadoGlobal
                      ? "#f0fdf4"
                      : autorizaRecreioAtivo
                        ? "#ecfdf5"
                        : "#fffbeb",
                    border: `1.5px solid ${
                      recreioLiberadoGlobal
                        ? "#86efac"
                        : autorizaRecreioAtivo
                          ? "#34d399"
                          : "#fcd34d"
                    }`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 12,
                    transition: "all 0.2s ease",
                  }}>
                    {recreioLiberadoGlobal ? (
                      <div style={{ fontSize: 12.5, color: "#166534", fontWeight: 600 }}>
                        ☕ <strong>Aulas duplas separadas pelo intervalo{parRecreioTxt}:</strong> já estão autorizadas globalmente para a escola em <em>Configurações Gerais</em>.
                      </div>
                    ) : (
                      <>
                        <div style={{ flex: 1, minWidth: 240 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 800, color: autorizaRecreioAtivo ? "#065f46" : "#78350f", display: "flex", alignItems: "center", gap: 6 }}>
                            <span>☕</span>
                            <span>Autorizo aulas duplas separadas pelo intervalo{parRecreioTxt}</span>
                          </div>
                          <div style={{ fontSize: 11.5, color: autorizaRecreioAtivo ? "#047857" : "#92400e", marginTop: 2 }}>
                            Usado apenas em último caso, quando não houver par livre antes ou depois do recreio para fechar a dupla obrigatória.
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => salvarPreferenciaProf({ autorizar_dupla_recreio: !autorizaRecreioAtivo })}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "7px 14px",
                            borderRadius: 999,
                            border: autorizaRecreioAtivo ? "1.5px solid #059669" : "1px solid #d97706",
                            background: autorizaRecreioAtivo ? "#10b981" : "#ffffff",
                            color: autorizaRecreioAtivo ? "#ffffff" : "#92400e",
                            fontWeight: 800,
                            fontSize: 12,
                            cursor: "pointer",
                            transition: "all 0.18s ease",
                          }}
                        >
                          <span style={{
                            width: 34,
                            height: 18,
                            borderRadius: 999,
                            background: autorizaRecreioAtivo ? "rgba(255,255,255,0.32)" : "#cbd5e1",
                            position: "relative",
                            display: "inline-block",
                          }}>
                            <span style={{
                              position: "absolute",
                              top: 2,
                              left: autorizaRecreioAtivo ? 18 : 2,
                              width: 14,
                              height: 14,
                              borderRadius: "50%",
                              background: "#ffffff",
                              transition: "left 0.18s ease",
                              boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
                            }} />
                          </span>
                          <span>{autorizaRecreioAtivo ? "ON • Autorizado" : "OFF • Não cortar recreio"}</span>
                        </button>
                      </>
                    )}
                  </div>
                )}

                {/* Exceção Complementar Clean: Sem Janelas */}
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #f1f5f9" }}>
                  <label style={{
                    display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, cursor: "pointer",
                    background: prefAtual.evitar_janela_interna ? "#eff6ff" : "#f8fafc",
                    padding: "11px 15px", borderRadius: 12,
                    border: prefAtual.evitar_janela_interna ? "1px solid #bfdbfe" : "1px solid #e2e8f0",
                    transition: "all 0.18s ease",
                  }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: prefAtual.evitar_janela_interna ? "#1e3a5f" : "#334155" }}>
                        Sem Janelas (Horários Vagos no Meio do Turno)
                      </div>
                      <div style={{ fontSize: 11.5, color: "#64748b" }}>
                        Concentra os horários vagos deste professor apenas no início ou no fim do turno.
                      </div>
                    </div>
                    <div style={{ position: "relative", width: 44, height: 24, borderRadius: 12, background: prefAtual.evitar_janela_interna ? "#2563eb" : "#cbd5e1", transition: "0.25s", flexShrink: 0 }}>
                      <div style={{ position: "absolute", top: 2, left: prefAtual.evitar_janela_interna ? 22 : 2, width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "0.25s", boxShadow: "0 2px 4px rgba(0,0,0,0.2)" }} />
                    </div>
                    <input
                      type="checkbox"
                      checked={!!prefAtual.evitar_janela_interna}
                      onChange={() => salvarPreferenciaProf({ evitar_janela_interna: prefAtual.evitar_janela_interna ? 0 : 1 })}
                      style={{ display: "none" }}
                    />
                  </label>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* ── Modal Limpar Tudo ── */}
      {showModalLimpar && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)",
          zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center"
        }}>
          <div style={{
            background: "#fff", width: 420, borderRadius: 16, padding: 32,
            boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
            textAlign: "center"
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: "50%", background: "#fee2e2",
              color: "#dc2626", fontSize: 28, display: "flex", alignItems: "center", justifyContent: "center",
              margin: "0 auto 20px"
            }}>
              ⚠️
            </div>
            <h3 style={{ margin: "0 0 12px", fontSize: 20, color: "#1e293b", fontWeight: 700 }}>
              Confirmar Limpeza Total
            </h3>
            <p style={{ margin: "0 0 24px", color: "#64748b", fontSize: 14, lineHeight: 1.5 }}>
              Isso vai apagar <strong>todas as marcações</strong> de Evitar/Excluir de <strong>{professores.length} professores</strong> e salvar tudo como Livre.
              <br /><br />Esta ação não pode ser desfeita. Deseja continuar?
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
              <button
                onClick={() => setShowModalLimpar(false)}
                style={{
                  padding: "10px 24px", borderRadius: 8, border: "1px solid #e2e8f0",
                  background: "#fff", color: "#64748b", fontWeight: 600, cursor: "pointer",
                  transition: "background 0.2s"
                }}
                onMouseEnter={e => e.currentTarget.style.background = "#f8fafc"}
                onMouseLeave={e => e.currentTarget.style.background = "#fff"}
              >
                Cancelar
              </button>
              <button
                onClick={executarLimparTudo}
                style={{
                  padding: "10px 24px", borderRadius: 8, border: "none",
                  background: "#ef4444", color: "#fff", fontWeight: 600, cursor: "pointer",
                  transition: "background 0.2s"
                }}
                onMouseEnter={e => e.currentTarget.style.background = "#dc2626"}
                onMouseLeave={e => e.currentTarget.style.background = "#ef4444"}
              >
                Sim, Limpar Tudo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
