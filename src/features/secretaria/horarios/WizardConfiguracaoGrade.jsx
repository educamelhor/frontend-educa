// src/features/secretaria/horarios/WizardConfiguracaoGrade.jsx
import React, { useState, useEffect } from "react";
import api from "../../../services/api";

const TURNOS_CONFIG = [
  { id: "matutino",   label: "Matutino",   emoji: "☀️",  desc: "Manhã",          periodos_default: 5 },
  { id: "vespertino", label: "Vespertino", emoji: "🌤️", desc: "Tarde",          periodos_default: 5 },
  { id: "noturno",    label: "Noturno",    emoji: "🌙",  desc: "Noite",          periodos_default: 4 },
  { id: "integral",   label: "Integral",   emoji: "🏫",  desc: "Tempo Integral", periodos_default: 8 },
];

const DIAS_SEMANA = [
  { num: 1, label: "Seg", nome: "Segunda" },
  { num: 2, label: "Ter", nome: "Terça"   },
  { num: 3, label: "Qua", nome: "Quarta"  },
  { num: 4, label: "Qui", nome: "Quinta"  },
  { num: 5, label: "Sex", nome: "Sexta"   },
  { num: 6, label: "Sáb", nome: "Sábado"  },
];

const BLOCOS_WIZARD = [
  { num: 1, label: "Turnos & Aulas",      sub: "Funcionamento da escola" },
  { num: 2, label: "Recreio & Duplas",    sub: "Preferências pedagógicas" },
  { num: 3, label: "Avançado (Opcional)", sub: "Salas, CPF e Super-Aulas" },
  { num: 4, label: "Revisão",             sub: "Confirmar configurações" },
];

const S = {
  outer: {
    flex: 1,
    background: "#f8fafc",
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "center",
    padding: "28px 16px 48px",
    fontFamily: "'Montserrat', sans-serif",
    minHeight: "100%",
    overflowY: "auto",
  },
  card: {
    width: "100%",
    maxWidth: 880,
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: 24,
    padding: "28px 32px",
    boxShadow: "0 10px 30px rgba(15, 23, 42, 0.05)",
    color: "#0f172a",
  },
  sectionBox: {
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    borderRadius: 16,
    padding: "18px 20px",
  },
  inputLight: {
    background: "#ffffff",
    border: "1px solid #cbd5e1",
    borderRadius: 10,
    padding: "8px 12px",
    color: "#0f172a",
    fontSize: 12.5,
    fontWeight: 600,
    outline: "none",
  },
};

function Pill({ children, color = "#2563eb", bg = null }) {
  return (
    <span
      style={{
        background: bg || `${color}14`,
        border: `1px solid ${color}40`,
        borderRadius: 999,
        padding: "4px 12px",
        fontSize: 12,
        color,
        fontWeight: 700,
        display: "inline-block",
      }}
    >
      {children}
    </span>
  );
}

function ResumoCard({ icon, titulo, children }) {
  return (
    <div
      style={{
        background: "#f8fafc",
        border: "1px solid #e2e8f0",
        borderRadius: 14,
        padding: "14px 18px",
        marginBottom: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 16 }}>{icon}</span>
        <span
          style={{
            color: "#475569",
            fontSize: 11,
            fontWeight: 800,
            textTransform: "uppercase",
            letterSpacing: 0.8,
          }}
        >
          {titulo}
        </span>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{children}</div>
    </div>
  );
}

function gerarParesGovernancaPadrao(maxPeriodos = 6, recreioApos = 3, bloquearRecreio = true, existentes = []) {
  const totalP = Math.max(2, Number(maxPeriodos) || 6);
  const rec = Number(recreioApos) || 3;

  const defaultStarts = [];
  if (totalP >= 2) defaultStarts.push(1);
  if (rec > 0 && rec + 1 < totalP && !defaultStarts.includes(rec + 1)) {
    defaultStarts.push(rec + 1);
  }
  for (let p = 1; p < totalP; p++) {
    if (p === rec) continue;
    if (!defaultStarts.includes(p)) defaultStarts.push(p);
  }
  if (rec > 0 && rec < totalP && !defaultStarts.includes(rec)) {
    defaultStarts.push(rec);
  }

  const mapExistentes = new Map();
  const ordered = [];

  if (Array.isArray(existentes)) {
    for (const it of existentes) {
      const ini = Number(it?.inicio ?? it?.p1 ?? 0);
      if (ini >= 1 && ini < totalP && !mapExistentes.has(ini)) {
        let modo = String(it?.modo || "prioritario").toLowerCase();
        if (!["obrigatorio", "prioritario", "permitido", "bloqueado"].includes(modo)) {
          modo = "prioritario";
        }
        if (bloquearRecreio && rec > 0 && ini === rec) {
          modo = "bloqueado";
        }
        const obj = {
          inicio: ini,
          fim: ini + 1,
          modo,
          bloqueado_por_recreio: Boolean(rec > 0 && ini === rec && modo === "bloqueado"),
        };
        mapExistentes.set(ini, obj);
        ordered.push(obj);
      }
    }
  }

  for (const ini of defaultStarts) {
    if (!mapExistentes.has(ini)) {
      const cortaRecreio = rec > 0 && ini === rec;
      const modo = cortaRecreio && bloquearRecreio
        ? "bloqueado"
        : ordered.length < 2
        ? "prioritario"
        : "permitido";
      const obj = {
        inicio: ini,
        fim: ini + 1,
        modo,
        bloqueado_por_recreio: Boolean(cortaRecreio && modo === "bloqueado"),
      };
      mapExistentes.set(ini, obj);
      ordered.push(obj);
    }
  }

  return ordered;
}

export default function WizardConfiguracaoGrade({
  onConcluir,
  onCancelar,
  configInicial,
  anoLetivo: anoLetivoProp,
  opcoesAnoLetivo = [],
  onChangeAnoLetivo,
}) {
  const anoPadrao = (() => {
    const h = new Date();
    return h.getMonth() === 0 ? h.getFullYear() - 1 : h.getFullYear();
  })();
  const anoRef = Number(
    anoLetivoProp || configInicial?.ano_letivo || configInicial?.vigencia?.ano_letivo || anoPadrao
  );
  const jaConfigurado = Boolean(configInicial && Array.isArray(configInicial.turnos) && configInicial.turnos.length > 0);

  const [passo, setPasso]       = useState(1);
  const [turnos, setTurnos]     = useState(configInicial?.turnos || ["matutino", "vespertino"]);
  const [dias, setDias]         = useState(configInicial?.dias_semana || [1, 2, 3, 4, 5]);
  const [periodos, setPeriodos] = useState(configInicial?.periodos || { matutino: 5, vespertino: 5, noturno: 4 });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro]         = useState("");
  const [disciplinasDisponiveis, setDisciplinasDisponiveis] = useState([]);

  // Acordeões do Bloco 3 (Avançado Opcional — fechados por padrão para zero fadiga visual)
  const [secaoAvancadaAberta, setSecaoAvancadaAberta] = useState(null); // "cpf" | "salas" | "simultaneos" | "excludentes" | "intervalo48h" | null

  // Regras Gerais
  const rg = configInicial?.regras_gerais || {};
  const initPrioDiscs = Array.isArray(rg.prioridade_geminacao_disciplinas)
    ? Array.from(
        new Set(
          rg.prioridade_geminacao_disciplinas
            .map((x) => Number(typeof x === "object" && x !== null ? x.disciplina_id ?? x.id : x))
            .filter((n) => Number.isFinite(n) && n > 0)
        )
      )
    : [];
  const initIntervalo48h = Array.isArray(rg.disciplinas_intervalo_48h)
    ? Array.from(
        new Set(
          rg.disciplinas_intervalo_48h
            .map((x) => Number(typeof x === "object" && x !== null ? x.disciplina_id ?? x.id : x))
            .filter((n) => Number.isFinite(n) && n > 0)
        )
      ).slice(0, 4)
    : [];
  const [camposIntervalo48h, setCamposIntervalo48h] = useState(
    initIntervalo48h.length > 0 ? initIntervalo48h.map(String) : [""]
  );
  const [painelPrioDiscAberto, setPainelPrioDiscAberto] = useState(initPrioDiscs.length > 0);
  const initTurnos = configInicial?.turnos || ["matutino", "vespertino"];
  const initPeriodos = configInicial?.periodos || { matutino: 5, vespertino: 5, noturno: 4 };
  const initMaxPeriodos = Math.max(4, ...initTurnos.map(t => Number(initPeriodos[t]) || 6));
  const govIntervalos = configInicial?.intervalos_por_turno || {};
  const initRecreioMap = rg.recreio_apos_periodo || {
    matutino: govIntervalos?.matutino?.apos_periodo ?? 3,
    vespertino: govIntervalos?.vespertino?.apos_periodo ?? 3,
    noturno: govIntervalos?.noturno?.apos_periodo ?? ((Number(initPeriodos.noturno) || 4) >= 5 ? 3 : 2),
  };
  const initRecreioRef = Number(initRecreioMap[initTurnos[0]] ?? initRecreioMap.matutino ?? 3);

  const initBloquearRecreio =
    rg.bloquear_duplas_no_recreio !== undefined
      ? Boolean(rg.bloquear_duplas_no_recreio)
      : rg.aulas_duplas_separar_recreio !== undefined
      ? !rg.aulas_duplas_separar_recreio
      : true;

  const [regrasGerais, setRegrasGerais] = useState({
    preferencia_aulas_duplas: rg.preferencia_aulas_duplas !== undefined ? rg.preferencia_aulas_duplas : true,
    proibir_aulas_separadas_mesmo_dia: rg.proibir_aulas_separadas_mesmo_dia !== undefined ? rg.proibir_aulas_separadas_mesmo_dia : true,
    bloquear_duplas_no_recreio: initBloquearRecreio,
    aulas_duplas_separar_recreio: !initBloquearRecreio,
    max_aulas_mesmo_dia: rg.max_aulas_mesmo_dia || 2,
    recreio_apos_periodo: initRecreioMap,
    pares_duplas_governanca: gerarParesGovernancaPadrao(
      initMaxPeriodos,
      initRecreioRef,
      initBloquearRecreio,
      rg.pares_duplas_governanca
    ),
    prioridade_geminacao_disciplinas: initPrioDiscs,
    disciplinas_intervalo_48h: initIntervalo48h,
    disciplinas_excludentes: rg.disciplinas_excludentes || [],
    blocos_simultaneos: Array.isArray(rg.blocos_simultaneos) ? rg.blocos_simultaneos : [],
    recursos_fisicos: Array.isArray(rg.recursos_fisicos) ? rg.recursos_fisicos : [],
    interturno_regras: {
      ativo: rg.interturno_regras?.ativo !== false,
      interjornada_min_horas:
        rg.interturno_regras?.interjornada_min_horas !== undefined
          ? Number(rg.interturno_regras.interjornada_min_horas)
          : 11,
      interjornada_modo: rg.interturno_regras?.interjornada_modo === "soft" ? "soft" : "hard",
      transicao_turno_min_minutos:
        rg.interturno_regras?.transicao_turno_min_minutos !== undefined
          ? Number(rg.interturno_regras.transicao_turno_min_minutos)
          : 30,
      transicao_turno_modo: rg.interturno_regras?.transicao_turno_modo === "hard" ? "hard" : "soft",
      max_aulas_dia_cpf:
        rg.interturno_regras?.max_aulas_dia_cpf !== undefined
          ? Number(rg.interturno_regras.max_aulas_dia_cpf)
          : 12,
      max_aulas_dia_modo: rg.interturno_regras?.max_aulas_dia_modo === "soft" ? "soft" : "hard",
    },
  });

  const [selDisc1, setSelDisc1] = useState("");
  const [selDisc2, setSelDisc2] = useState("");
  const [turmasDisponiveis, setTurmasDisponiveis] = useState([]);
  const [agrupamentosAtivosCount, setAgrupamentosAtivosCount] = useState(0);
  const [feedbackEtapa3, setFeedbackEtapa3] = useState("");

  // Estado do criador de Bloco Simultâneo
  const [novoBlocoNome, setNovoBlocoNome] = useState("");
  const [novoBlocoTurno, setNovoBlocoTurno] = useState(initTurnos[0] || "matutino");
  const [novoBlocoTurmaIds, setNovoBlocoTurmaIds] = useState([]);
  const [novoBlocoDiscIds, setNovoBlocoDiscIds] = useState([]);
  const [novoBlocoMesmoProf, setNovoBlocoMesmoProf] = useState(true);

  // Estado do criador de Sala / Recurso Físico
  const [novaSalaIcone, setNovaSalaIcone] = useState("🏛️");
  const [novaSalaNome, setNovaSalaNome] = useState("");
  const [novaSalaCap, setNovaSalaCap] = useState(1);
  const [novaSalaModo, setNovaSalaModo] = useState("hard");
  const [novaSalaDiscIds, setNovaSalaDiscIds] = useState([]);

  useEffect(() => {
    api.get("/api/disciplinas").then(res => {
      setDisciplinasDisponiveis(Array.isArray(res.data) ? res.data : (res.data?.disciplinas || []));
    }).catch(err => console.error("Erro ao carregar disciplinas:", err));

    api.get("/api/turmas", { params: { ano: anoRef } }).then(res => {
      const lista = Array.isArray(res.data) ? res.data : (res.data?.turmas || []);
      setTurmasDisponiveis(lista);
    }).catch(() => {});

    api.get("/api/agrupamentos", { params: { ano: anoRef } }).then(res => {
      const ags = Array.isArray(res.data) ? res.data : (res.data?.agrupamentos || []);
      const validos = ags.filter(a => a && a.ativo !== false && Array.isArray(a.turmas_ids || a.turmas) && (a.turmas_ids || a.turmas).length >= 2);
      setAgrupamentosAtivosCount(validos.length);
    }).catch(() => {});
  }, [anoRef]);

  const maxPeriodosAtivos = Math.max(4, ...turnos.map(t => Number(periodos[t]) || 6));
  const turnoPrincipal = turnos[0] || "matutino";
  const recreioPrincipal = Number(regrasGerais.recreio_apos_periodo?.[turnoPrincipal] ?? 3);

  useEffect(() => {
    setRegrasGerais(prev => ({
      ...prev,
      pares_duplas_governanca: gerarParesGovernancaPadrao(
        maxPeriodosAtivos,
        recreioPrincipal,
        prev.bloquear_duplas_no_recreio !== false,
        prev.pares_duplas_governanca
      ),
    }));
  }, [maxPeriodosAtivos, recreioPrincipal]);

  const toggleBloqueioRecreio = (bloquear) => {
    setRegrasGerais(prev => {
      const rec = Number(prev.recreio_apos_periodo?.[turnoPrincipal] ?? 3);
      const novaLista = (prev.pares_duplas_governanca || []).map(p => {
        if (rec > 0 && p.inicio === rec) {
          return { ...p, modo: bloquear ? "bloqueado" : (p.modo === "bloqueado" ? "permitido" : p.modo) };
        }
        return p;
      });
      return {
        ...prev,
        bloquear_duplas_no_recreio: bloquear,
        aulas_duplas_separar_recreio: !bloquear,
        pares_duplas_governanca: novaLista,
      };
    });
  };

  const moverParPrioridade = (idx, direcao) => {
    setRegrasGerais(prev => {
      const lista = [...(prev.pares_duplas_governanca || [])];
      const novoIdx = idx + direcao;
      if (novoIdx < 0 || novoIdx >= lista.length) return prev;
      const temp = lista[idx];
      lista[idx] = lista[novoIdx];
      lista[novoIdx] = temp;
      return { ...prev, pares_duplas_governanca: lista };
    });
  };

  const alterarModoPar = (inicio, novoModo) => {
    setRegrasGerais(prev => {
      const rec = Number(prev.recreio_apos_periodo?.[turnoPrincipal] ?? 3);
      const lista = (prev.pares_duplas_governanca || []).map(p =>
        p.inicio === inicio ? { ...p, modo: novoModo } : p
      );
      const cortaRecreio = rec > 0 && inicio === rec;
      const novoBloquearRecreio = cortaRecreio
        ? novoModo === "bloqueado"
        : prev.bloquear_duplas_no_recreio;
      return {
        ...prev,
        bloquear_duplas_no_recreio: novoBloquearRecreio,
        aulas_duplas_separar_recreio: !novoBloquearRecreio,
        pares_duplas_governanca: lista,
      };
    });
  };

  const aplicarPresetPares = (preset) => {
    setRegrasGerais(prev => {
      const rec = Number(prev.recreio_apos_periodo?.[turnoPrincipal] ?? 3);
      const base = gerarParesGovernancaPadrao(maxPeriodosAtivos, rec, true, []);
      const ajustada = base.map(p => {
        if (rec > 0 && p.inicio === rec) return { ...p, modo: "bloqueado" };
        if (preset === "obrigatorio_1_2") {
          if (p.inicio === 1) return { ...p, modo: "obrigatorio" };
          if (p.inicio === rec + 1) return { ...p, modo: "prioritario" };
          return { ...p, modo: "permitido" };
        }
        if (preset === "obrigatorio_1_2_e_pos_recreio") {
          if (p.inicio === 1 || p.inicio === rec + 1) return { ...p, modo: "obrigatorio" };
          return { ...p, modo: "permitido" };
        }
        return p;
      });
      return {
        ...prev,
        bloquear_duplas_no_recreio: true,
        aulas_duplas_separar_recreio: false,
        pares_duplas_governanca: ajustada,
      };
    });
  };

  const toggleTurno = (id) =>
    setTurnos(prev => prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]);

  const toggleDia = (num) =>
    setDias(prev =>
      prev.includes(num) ? prev.filter(d => d !== num) : [...prev, num].sort((a, b) => a - b)
    );

  const setPeriodoTurno = (turnoId, n) =>
    setPeriodos(prev => ({ ...prev, [turnoId]: n }));

  const setRecreioTurno = (turnoId, n) =>
    setRegrasGerais(prev => ({ ...prev, recreio_apos_periodo: { ...prev.recreio_apos_periodo, [turnoId]: n } }));

  const addExcludente = () => {
    if (selDisc1 && selDisc2 && selDisc1 !== selDisc2) {
      const par = [selDisc1, selDisc2].sort();
      const jahExiste = regrasGerais.disciplinas_excludentes.some(p => p[0] === par[0] && p[1] === par[1]);
      if (!jahExiste) {
        setRegrasGerais(prev => ({ ...prev, disciplinas_excludentes: [...prev.disciplinas_excludentes, par] }));
      }
      setSelDisc1(""); setSelDisc2("");
    }
  };

  const removeExcludente = (idx) => {
    setRegrasGerais(prev => ({
      ...prev,
      disciplinas_excludentes: prev.disciplinas_excludentes.filter((_, i) => i !== idx)
    }));
  };

  // ── Governança Avançada: Espaçamento Pedagógico / Intervalo 48 Horas (Máx. 4 disciplinas) ──
  const LIMITE_INTERVALO_48H = 4;

  const sincronizarCamposIntervalo48h = (novosCampos) => {
    const cortados = novosCampos.slice(0, LIMITE_INTERVALO_48H);
    setCamposIntervalo48h(cortados.length > 0 ? cortados : [""]);
    const idsLimpos = Array.from(
      new Set(
        cortados
          .map((v) => Number(v))
          .filter((n) => Number.isFinite(n) && n > 0)
      )
    ).slice(0, LIMITE_INTERVALO_48H);
    setRegrasGerais((prev) => ({
      ...prev,
      disciplinas_intervalo_48h: idsLimpos,
    }));
  };

  const selecionarDisciplinaIntervalo48h = (idx, valorRaw) => {
    const idNum = Number(valorRaw);
    const copia = [...camposIntervalo48h];
    if (idNum > 0 && copia.some((v, i) => i !== idx && Number(v) === idNum)) {
      return;
    }
    copia[idx] = idNum > 0 ? String(idNum) : "";
    sincronizarCamposIntervalo48h(copia);
  };

  const adicionarCampoIntervalo48h = () => {
    if (camposIntervalo48h.length >= LIMITE_INTERVALO_48H) return;
    sincronizarCamposIntervalo48h([...camposIntervalo48h, ""]);
  };

  const removerCampoIntervalo48h = (idx) => {
    if (camposIntervalo48h.length <= 1) {
      sincronizarCamposIntervalo48h([""]);
      return;
    }
    sincronizarCamposIntervalo48h(camposIntervalo48h.filter((_, i) => i !== idx));
  };

  const getDiscNome = (idStr) => {
    const idNum = parseInt(idStr, 10);
    const d = disciplinasDisponiveis.find(x => x.id === idNum || String(x.id) === String(idStr));
    return d ? (d.nome || d.descricao || String(idStr)) : String(idStr);
  };

  const getTurmaNome = (idVal) => {
    const idNum = Number(idVal);
    const t = turmasDisponiveis.find(x => Number(x.id ?? x.turma_id) === idNum);
    return t ? String(t.nome || t.turma || t.sigla || `Turma ${idNum}`) : `Turma ${idVal}`;
  };

  const normAscii = (str) =>
    String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase();

  // ── Governança de Prioridade de Geminação por Disciplina (Bloco 2) ──
  const adicionarDisciplinaPrioridade = (discIdRaw) => {
    const idNum = Number(discIdRaw);
    if (!Number.isFinite(idNum) || idNum <= 0) return;
    setRegrasGerais((prev) => {
      const atual = Array.isArray(prev.prioridade_geminacao_disciplinas)
        ? prev.prioridade_geminacao_disciplinas.map(Number).filter((n) => n > 0)
        : [];
      if (atual.includes(idNum)) return prev;
      return {
        ...prev,
        prioridade_geminacao_disciplinas: [...atual, idNum],
      };
    });
  };

  const moverDisciplinaPrioridade = (idx, direcao) => {
    setRegrasGerais((prev) => {
      const lista = [...(prev.prioridade_geminacao_disciplinas || [])];
      const novoIdx = idx + direcao;
      if (novoIdx < 0 || novoIdx >= lista.length) return prev;
      const tmp = lista[idx];
      lista[idx] = lista[novoIdx];
      lista[novoIdx] = tmp;
      return { ...prev, prioridade_geminacao_disciplinas: lista };
    });
  };

  const removerDisciplinaPrioridade = (discIdRaw) => {
    const idNum = Number(discIdRaw);
    setRegrasGerais((prev) => ({
      ...prev,
      prioridade_geminacao_disciplinas: (prev.prioridade_geminacao_disciplinas || []).filter(
        (x) => Number(x) !== idNum
      ),
    }));
  };

  const limparPrioridadeDisciplinas = () => {
    setRegrasGerais((prev) => ({
      ...prev,
      prioridade_geminacao_disciplinas: [],
    }));
  };

  const aplicarOrdemClassicaDisciplinas = () => {
    if (!Array.isArray(disciplinasDisponiveis) || disciplinasDisponiveis.length === 0) return;

    const classificarPesoSugestao = (d) => {
      const tipoUpper = normAscii(d?.tipo || "");
      const modoUpper = normAscii(d?.modo_oferta || "");
      if (modoUpper === "AGRUPAMENTO" || ["IFA", "ELETIVA"].includes(tipoUpper)) return 999;
      if (Number(d?.carga) === 1) return 999;

      const cod = normAscii(d?.codigo_canonico || "");
      const nm = normAscii(d?.nome || d?.descricao || "");

      if (cod.includes("PORTUGUES") || /\b(LINGUA\s+PORTUGUESA|PORTUGUES)\b/.test(nm)) return 10;
      if (cod.includes("MATEMATICA") || /\b(MATEMATICA)\b/.test(nm)) return 20;
      if (cod.includes("REDACAO") || /\b(REDACAO|PRODUCAO\s+DE\s+TEXTO)\b/.test(nm)) return 30;
      if (cod.includes("FISICA") && !cod.includes("EDUCACAO_FISICA") && /\bFISICA\b/.test(nm) && !/EDUCACAO\s+FISICA|ED\.?\s*FISICA/.test(nm)) return 40;
      if (cod.includes("QUIMICA") || /\bQUIMICA\b/.test(nm)) return 42;
      if (cod.includes("BIOLOGIA") || /\bBIOLOGIA\b/.test(nm)) return 44;
      if (cod.includes("CIENCIAS") || /\bCIENCIAS\b/.test(nm)) return 46;
      if (cod.includes("HISTORIA") || /\bHISTORIA\b/.test(nm)) return 60;
      if (cod.includes("GEOGRAFIA") || /\bGEOGRAFIA\b/.test(nm)) return 62;
      if (cod.includes("INGLES") || /\b(LINGUA\s+INGLESA|INGLES)\b/.test(nm)) return 75;
      return 999;
    };

    const sugeridas = [...disciplinasDisponiveis]
      .map((d) => ({
        id: Number(d.id),
        nome: String(d.nome || d.descricao || ""),
        tier: classificarPesoSugestao(d),
      }))
      .filter((x) => x.id > 0 && x.tier < 999)
      .sort((a, b) => a.tier - b.tier || a.nome.localeCompare(b.nome, "pt-BR"))
      .map((x) => x.id);

    if (sugeridas.length > 0) {
      setRegrasGerais((prev) => ({
        ...prev,
        prioridade_geminacao_disciplinas: Array.from(new Set(sugeridas)),
      }));
      setPainelPrioDiscAberto(true);
    }
  };

  const autoDetectarBlocosIfa = () => {
    const regexIfa = /(IFA|ELETIV|ITINER|TRILHA|PROJETO DE VIDA|SEGREDO|APROFUND|OFICINA)/i;
    const discsIfa = disciplinasDisponiveis.filter(d => regexIfa.test(normAscii(d.nome || d.descricao)));
    if (discsIfa.length === 0) {
      setFeedbackEtapa3("ℹ️ Nenhuma disciplina com nomenclatura IFA / Eletiva / Trilha encontrada. Você pode criar blocos manualmente abaixo.");
      setTimeout(() => setFeedbackEtapa3(""), 5000);
      return;
    }

    const grupos = new Map();
    for (const t of turmasDisponiveis) {
      const tId = Number(t.id ?? t.turma_id);
      const tNome = String(t.nome || t.turma || "");
      const tTurno = String(t.turno || "").trim().toLowerCase();
      if (!tId || !tTurno || !turnos.includes(tTurno)) continue;
      const matchSerie = normAscii(tNome).match(/\b([1236789])\s*(?:O|º|ª)?\s*(ANO|SERIE)\b/) || normAscii(tNome).match(/\b([123])\b/);
      const serieKey = matchSerie ? matchSerie[1] : "GERAL";
      if (!["1", "2", "3"].includes(serieKey)) continue;
      const gKey = `${tTurno}|${serieKey}`;
      if (!grupos.has(gKey)) grupos.set(gKey, { turno: tTurno, serie: serieKey, turmaIds: [] });
      grupos.get(gKey).turmaIds.push(tId);
    }

    const novosBlocos = [];
    const discIdsIfa = discsIfa.map(d => Number(d.id)).filter(Boolean);
    for (const [, g] of grupos.entries()) {
      if (g.turmaIds.length < 2) continue;
      const bId = `auto_ifa_${g.turno}_${g.serie}serie`;
      novosBlocos.push({
        id: bId,
        nome: `IFA / Eletivas — ${g.serie}ª Série (${g.turno})`,
        turno: g.turno,
        turma_ids: g.turmaIds,
        disciplina_ids: discIdsIfa,
        permitir_mesmo_prof_simultaneo: true,
        modo: "hard",
        ativo: true,
      });
    }

    if (novosBlocos.length === 0) {
      setFeedbackEtapa3("ℹ️ Não há 2+ turmas da mesma série de Ensino Médio nos turnos ativos para agrupar automaticamente.");
      setTimeout(() => setFeedbackEtapa3(""), 5000);
      return;
    }

    setRegrasGerais(prev => {
      const existentes = Array.isArray(prev.blocos_simultaneos) ? prev.blocos_simultaneos : [];
      const idsExistentes = new Set(existentes.map(b => b.id));
      const mesclados = [...existentes, ...novosBlocos.filter(b => !idsExistentes.has(b.id))];
      return { ...prev, blocos_simultaneos: mesclados };
    });
    setFeedbackEtapa3(`✨ ${novosBlocos.length} bloco(s) simultâneo(s) de IFA detectado(s) com ${discIdsIfa.length} disciplina(s)!`);
    setTimeout(() => setFeedbackEtapa3(""), 5000);
  };

  const adicionarBlocoSimultaneoManual = () => {
    if (novoBlocoTurmaIds.length < 2 || novoBlocoDiscIds.length < 1) return;
    const nomeLimpo =
      String(novoBlocoNome || "").trim() ||
      `Super-Aula (${novoBlocoTurmaIds.length} turmas • ${novoBlocoTurno})`;
    const novo = {
      id: `bloco_${Date.now()}`,
      nome: nomeLimpo,
      turno: novoBlocoTurno,
      turma_ids: [...novoBlocoTurmaIds],
      disciplina_ids: [...novoBlocoDiscIds],
      permitir_mesmo_prof_simultaneo: Boolean(novoBlocoMesmoProf),
      modo: "hard",
      ativo: true,
    };
    setRegrasGerais(prev => ({
      ...prev,
      blocos_simultaneos: [...(prev.blocos_simultaneos || []), novo],
    }));
    setNovoBlocoNome("");
    setNovoBlocoTurmaIds([]);
    setNovoBlocoDiscIds([]);
  };

  const removerBlocoSimultaneo = (id) => {
    setRegrasGerais(prev => ({
      ...prev,
      blocos_simultaneos: (prev.blocos_simultaneos || []).filter(b => b.id !== id),
    }));
  };

  const toggleMesmoProfBloco = (id) => {
    setRegrasGerais(prev => ({
      ...prev,
      blocos_simultaneos: (prev.blocos_simultaneos || []).map(b =>
        b.id === id ? { ...b, permitir_mesmo_prof_simultaneo: !b.permitir_mesmo_prof_simultaneo } : b
      ),
    }));
  };

  const adicionarPresetRecursoFisico = (tipo) => {
    const presets = {
      quadra: {
        id: "preset_quadra",
        icone: "🏀",
        nome: "Quadra Poliesportiva",
        regex: /(EDUCACAO FISICA|ED\.?\s*FISICA|ESPORTE)/i,
      },
      lab_ciencias: {
        id: "preset_lab_ciencias",
        icone: "🔬",
        nome: "Lab. Ciências / Química / Física / Biologia",
        regex: /(CIENCIA|QUIMICA|FISICA|BIOLOGIA|LABORATORIO)/i,
      },
      lab_info: {
        id: "preset_lab_info",
        icone: "💻",
        nome: "Laboratório de Informática",
        regex: /(INFORMATICA|COMPUTACAO|ROBOTICA|TECNOLOGIA)/i,
      },
      sala_artes: {
        id: "preset_sala_artes",
        icone: "🎭",
        nome: "Sala de Artes / Auditório",
        regex: /(ARTE|MUSICA|TEATRO|DANCA)/i,
      },
    };
    const cfg = presets[tipo];
    if (!cfg) return;

    const matchedIds = disciplinasDisponiveis
      .filter(d => {
        const nm = normAscii(d.nome || d.descricao);
        if (tipo === "lab_ciencias" && /EDUCACAO FISICA|ED\.?\s*FISICA/.test(nm)) return false;
        return cfg.regex.test(nm);
      })
      .map(d => Number(d.id))
      .filter(Boolean);

    if (matchedIds.length === 0) {
      setNovaSalaIcone(cfg.icone);
      setNovaSalaNome(cfg.nome);
      setFeedbackEtapa3(`ℹ️ Selecione abaixo qual disciplina utiliza "${cfg.nome}" e clique em + Adicionar.`);
      setTimeout(() => setFeedbackEtapa3(""), 4500);
      return;
    }

    setRegrasGerais(prev => {
      const lista = Array.isArray(prev.recursos_fisicos) ? prev.recursos_fisicos : [];
      if (lista.some(r => r.id === cfg.id || normAscii(r.nome) === normAscii(cfg.nome))) {
        return prev;
      }
      return {
        ...prev,
        recursos_fisicos: [
          ...lista,
          {
            id: `${cfg.id}_${Date.now()}`,
            icone: cfg.icone,
            nome: cfg.nome,
            capacidade: 1,
            disciplina_ids: matchedIds,
            modo: "hard",
            ativo: true,
          },
        ],
      };
    });
  };

  const adicionarSalaManual = () => {
    if (!String(novaSalaNome || "").trim() || novaSalaDiscIds.length === 0) return;
    const novo = {
      id: `rec_${Date.now()}`,
      icone: novaSalaIcone || "🏛️",
      nome: String(novaSalaNome).trim(),
      capacidade: Math.max(1, Number(novaSalaCap) || 1),
      disciplina_ids: [...novaSalaDiscIds],
      modo: novaSalaModo === "soft" ? "soft" : "hard",
      ativo: true,
    };
    setRegrasGerais(prev => ({
      ...prev,
      recursos_fisicos: [...(prev.recursos_fisicos || []), novo],
    }));
    setNovaSalaNome("");
    setNovaSalaDiscIds([]);
    setNovaSalaCap(1);
  };

  const atualizarRecursoFisico = (id, patch) => {
    setRegrasGerais(prev => ({
      ...prev,
      recursos_fisicos: (prev.recursos_fisicos || []).map(r => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  const removerRecursoFisico = (id) => {
    setRegrasGerais(prev => ({
      ...prev,
      recursos_fisicos: (prev.recursos_fisicos || []).filter(r => r.id !== id),
    }));
  };

  const baseValida =
    turnos.length > 0 &&
    dias.length > 0 &&
    turnos.every(t => (periodos[t] || 0) > 0);

  const podeAvancar = passo === 1 ? baseValida : true;

  async function confirmar() {
    if (!baseValida) {
      setErro("Selecione ao menos 1 turno, 1 dia letivo e a quantidade de aulas por dia.");
      setPasso(1);
      return;
    }
    setSalvando(true); setErro("");
    try {
      const periodosAtivos = {};
      turnos.forEach(t => { periodosAtivos[t] = periodos[t] || 5; });
      const validDiscIdsSet = new Set(
        (disciplinasDisponiveis || []).map((d) => Number(d.id)).filter((n) => n > 0)
      );
      const prioDiscsClean = Array.from(
        new Set(
          (Array.isArray(regrasGerais.prioridade_geminacao_disciplinas)
            ? regrasGerais.prioridade_geminacao_disciplinas
            : []
          )
            .map(Number)
            .filter((n) => n > 0 && (validDiscIdsSet.size === 0 || validDiscIdsSet.has(n)))
        )
      );
      const intervalo48hClean = Array.from(
        new Set(
          (Array.isArray(regrasGerais.disciplinas_intervalo_48h)
            ? regrasGerais.disciplinas_intervalo_48h
            : []
          )
            .map(Number)
            .filter((n) => n > 0 && (validDiscIdsSet.size === 0 || validDiscIdsSet.has(n)))
        )
      ).slice(0, LIMITE_INTERVALO_48H);
      const payloadRegrasBruto = {
        ...regrasGerais,
        aulas_duplas_separar_recreio: !regrasGerais.bloquear_duplas_no_recreio,
        prioridade_geminacao_disciplinas: prioDiscsClean,
        disciplinas_intervalo_48h: intervalo48hClean,
      };
      const payloadRegras = Object.fromEntries(
        Object.entries(payloadRegrasBruto).filter(([k]) => !k.startsWith("_") || k === "_intervalos_governanca")
      );
      await api.post("/api/escola/configuracao-grade", {
        ano_letivo: anoRef,
        turnos,
        dias_semana: dias,
        periodos: periodosAtivos,
        regras_gerais: payloadRegras,
      });
      onConcluir({
        ano_letivo: anoRef,
        turnos,
        dias_semana: dias,
        periodos: periodosAtivos,
        regras_gerais: payloadRegras,
      });
    } catch {
      setErro("Não foi possível salvar a configuração. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  const toggleSecaoAvancada = (id) => {
    setSecaoAvancadaAberta((prev) => (prev === id ? null : id));
  };

  return (
    <div style={S.outer}>
      <div style={S.card}>
        {/* Topo Clean com retorno opcional (quando já configurado) e seletor de Ano Letivo */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {typeof onCancelar === "function" && (
              <button
                type="button"
                onClick={onCancelar}
                style={{
                  padding: "7px 14px",
                  borderRadius: 10,
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  color: "#334155",
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                ← Voltar
              </button>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 20,
              }}>
                ⚙️
              </div>
              <div>
                <h1 style={{ fontSize: 19, fontWeight: 800, color: "#0f172a", margin: 0 }}>
                  Configurações Gerais dos Horários ({anoRef})
                </h1>
                <p style={{ color: "#64748b", fontSize: 12.5, margin: "2px 0 0" }}>
                  {jaConfigurado
                    ? "Ajuste turnos, aulas por dia, intervalo e preferências globais da escola."
                    : "Primeiro acesso do ano letivo: defina os turnos e as preferências principais para liberar a montagem."}
                </p>
              </div>
            </div>
          </div>

          {Array.isArray(opcoesAnoLetivo) && opcoesAnoLetivo.length > 1 && typeof onChangeAnoLetivo === "function" && (
            <div style={{
              display: "inline-flex",
              gap: 3,
              padding: 3,
              borderRadius: 999,
              background: "#f1f5f9",
              border: "1px solid #cbd5e1",
            }}>
              {opcoesAnoLetivo.map((a) => {
                const ativo = Number(a) === Number(anoRef);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => onChangeAnoLetivo(a)}
                    style={{
                      padding: "5px 14px",
                      borderRadius: 999,
                      border: "none",
                      background: ativo ? "#2563eb" : "transparent",
                      color: ativo ? "#fff" : "#475569",
                      fontSize: 12,
                      fontWeight: 800,
                      cursor: "pointer",
                    }}
                  >
                    Ano {a}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Navegação Orientada em 4 Badges Limpos */}
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 10,
          marginBottom: 24,
        }}>
          {BLOCOS_WIZARD.map((b) => {
            const ativo = b.num === passo;
            const concluido = b.num < passo;
            return (
              <button
                key={b.num}
                type="button"
                onClick={() => baseValida && setPasso(b.num)}
                style={{
                  textAlign: "left",
                  padding: "12px 14px",
                  borderRadius: 14,
                  border: ativo
                    ? "2px solid #2563eb"
                    : concluido
                    ? "1px solid #86efac"
                    : "1px solid #e2e8f0",
                  background: ativo ? "#eff6ff" : concluido ? "#f0fdf4" : "#f8fafc",
                  cursor: baseValida ? "pointer" : "not-allowed",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  transition: "all 0.18s",
                }}
              >
                <div style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  flexShrink: 0,
                  background: ativo ? "#2563eb" : concluido ? "#16a34a" : "#e2e8f0",
                  color: ativo || concluido ? "#fff" : "#475569",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 12,
                  fontWeight: 800,
                }}>
                  {concluido ? "✓" : b.num}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{
                    fontSize: 12.5,
                    fontWeight: 800,
                    color: ativo ? "#1d4ed8" : concluido ? "#15803d" : "#1e293b",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}>
                    {b.label}
                  </div>
                  <div style={{
                    fontSize: 10.5,
                    color: "#64748b",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}>
                    {b.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Conteúdo dos 4 Blocos */}
        <div style={{ minHeight: 280 }}>
          {/* =================================================================
              BLOCO 1: TURNOS, DIAS LETIVOS E AULAS POR DIA
              ================================================================= */}
          {passo === 1 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              {/* 1.1 Turnos */}
              <div style={S.sectionBox}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a", marginBottom: 4 }}>
                  1. Quais turnos a escola oferece?
                </div>
                <div style={{ fontSize: 12, color: "#64748b", marginBottom: 14 }}>
                  Selecione todos os turnos ativos neste ano letivo.
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
                  {TURNOS_CONFIG.map((t) => {
                    const sel = turnos.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleTurno(t.id)}
                        style={{
                          padding: "16px 14px",
                          borderRadius: 16,
                          border: sel ? "2px solid #2563eb" : "1px solid #cbd5e1",
                          background: sel ? "#eff6ff" : "#ffffff",
                          cursor: "pointer",
                          color: "#0f172a",
                          transition: "all 0.18s",
                          boxShadow: sel ? "0 4px 12px rgba(37, 99, 235, 0.12)" : "none",
                          textAlign: "center",
                        }}
                      >
                        <div style={{ fontSize: 28, marginBottom: 6 }}>{t.emoji}</div>
                        <div style={{ fontWeight: 800, fontSize: 14, color: sel ? "#1d4ed8" : "#1e293b" }}>
                          {t.label}
                        </div>
                        <div style={{ fontSize: 11, color: sel ? "#2563eb" : "#64748b", marginTop: 3, fontWeight: sel ? 700 : 500 }}>
                          {sel ? "✓ Selecionado" : t.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1.2 Dias da semana */}
              <div style={S.sectionBox}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a", marginBottom: 4 }}>
                  2. Dias letivos da semana
                </div>
                <div style={{ fontSize: 12, color: "#64748b", marginBottom: 12 }}>
                  Marque os dias em que ocorrem aulas regulares.
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {DIAS_SEMANA.map((d) => {
                    const sel = dias.includes(d.num);
                    return (
                      <button
                        key={d.num}
                        type="button"
                        onClick={() => toggleDia(d.num)}
                        style={{
                          minWidth: 82,
                          padding: "10px 14px",
                          borderRadius: 12,
                          border: sel ? "2px solid #16a34a" : "1px solid #cbd5e1",
                          background: sel ? "#f0fdf4" : "#ffffff",
                          cursor: "pointer",
                          transition: "all 0.15s",
                          textAlign: "center",
                        }}
                      >
                        <div style={{ fontWeight: 800, fontSize: 14, color: sel ? "#15803d" : "#334155" }}>
                          {d.label}
                        </div>
                        <div style={{ color: sel ? "#16a34a" : "#64748b", fontSize: 10.5, marginTop: 2, fontWeight: 600 }}>
                          {d.nome}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 1.3 Quantidade de aulas por turno */}
              {turnos.length > 0 && (
                <div style={S.sectionBox}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a", marginBottom: 4 }}>
                    3. Quantidade de aulas por dia em cada turno
                  </div>
                  <div style={{ fontSize: 12, color: "#64748b", marginBottom: 12 }}>
                    Defina quantos horários (períodos) compõem o dia de cada turno selecionado.
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {TURNOS_CONFIG.filter((t) => turnos.includes(t.id)).map((t) => (
                      <div
                        key={t.id}
                        style={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: 12,
                          padding: "12px 16px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 10,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span style={{ fontSize: 22 }}>{t.emoji}</span>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: 13.5, color: "#0f172a" }}>{t.label}</div>
                            <div style={{ fontSize: 11, color: "#64748b" }}>
                              {periodos[t.id] || t.periodos_default} aulas/dia × {dias.length} dias ={" "}
                              <strong>{(periodos[t.id] || t.periodos_default) * dias.length} aulas/semana</strong>
                            </div>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {(t.id === "noturno" ? [3, 4, 5, 6] : t.id === "integral" ? [6, 7, 8, 9, 10, 12] : [4, 5, 6, 7]).map((n) => {
                            const ativoN = periodos[t.id] === n;
                            return (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setPeriodoTurno(t.id, n)}
                                style={{
                                  width: 40,
                                  height: 38,
                                  borderRadius: 10,
                                  border: ativoN ? "2px solid #2563eb" : "1px solid #cbd5e1",
                                  background: ativoN ? "#eff6ff" : "#f8fafc",
                                  color: ativoN ? "#1d4ed8" : "#475569",
                                  fontWeight: 800,
                                  fontSize: 14,
                                  cursor: "pointer",
                                }}
                              >
                                {n}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =================================================================
              BLOCO 2: RECREIO & PREFERÊNCIAS DE AULAS DUPLAS
              ================================================================= */}
          {passo === 2 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              {/* 2.1 Posição do Recreio por Turno */}
              <div style={S.sectionBox}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a", marginBottom: 4 }}>
                  ☕ Horário do Intervalo (Recreio) por Turno
                </div>
                <div style={{ fontSize: 12, color: "#64748b", marginBottom: 12 }}>
                  Informe após qual aula ocorre o recreio para evitar que aulas duplas sejam partidas ao meio.
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10 }}>
                  {TURNOS_CONFIG.filter((t) => turnos.includes(t.id)).map((t) => {
                    const maxP = periodos[t.id] || 5;
                    const atuais = regrasGerais.recreio_apos_periodo || {};
                    return (
                      <div
                        key={t.id}
                        style={{
                          background: "#ffffff",
                          border: "1px solid #e2e8f0",
                          borderRadius: 12,
                          padding: "12px 14px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ fontSize: 20 }}>{t.emoji}</span>
                          <span style={{ fontWeight: 700, fontSize: 13.5, color: "#0f172a" }}>{t.label}</span>
                        </div>
                        <select
                          value={atuais[t.id] ?? 3}
                          onChange={(e) => setRecreioTurno(t.id, parseInt(e.target.value, 10))}
                          style={S.inputLight}
                        >
                          <option value={0}>Sem intervalo</option>
                          {Array.from({ length: Math.max(1, maxP - 1) }).map((_, i) => (
                            <option key={i + 1} value={i + 1}>
                              Após a {i + 1}ª aula
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 2.2 Regras Pedagógicas Principais */}
              <div style={S.sectionBox}>
                <div style={{ fontSize: 14, fontWeight: 800, color: "#0f172a", marginBottom: 12 }}>
                  📐 Preferências de Aulas Duplas e Limite Diário
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <label style={{
                    display: "flex", alignItems: "center", gap: 12, cursor: "pointer",
                    background: "#ffffff", padding: "12px 14px", borderRadius: 12, border: "1px solid #e2e8f0",
                  }}>
                    <input
                      type="checkbox"
                      checked={regrasGerais.preferencia_aulas_duplas}
                      onChange={(e) => setRegrasGerais({ ...regrasGerais, preferencia_aulas_duplas: e.target.checked })}
                      style={{ width: 18, height: 18, accentColor: "#2563eb" }}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: "#0f172a" }}>
                        Padrão Geral da Escola: Priorizar Aulas Duplas (Geminadas)
                      </div>
                      <div style={{ fontSize: 11.5, color: "#64748b" }}>
                        Define o padrão inicial do turno. Na etapa <strong>1. Disponibilidades</strong> você pode individualizar cada professor como <em>Aula Simples</em>, <em>Prioridade Duplas</em> ou <em>Obrigatório Duplas</em>.
                      </div>
                    </div>
                  </label>

                  <label style={{
                    display: "flex", alignItems: "center", gap: 12, cursor: "pointer",
                    background: "#f0fdf4", padding: "12px 14px", borderRadius: 12, border: "1px solid #bbf7d0",
                  }}>
                    <input
                      type="checkbox"
                      checked={regrasGerais.proibir_aulas_separadas_mesmo_dia !== false}
                      onChange={(e) => setRegrasGerais({ ...regrasGerais, proibir_aulas_separadas_mesmo_dia: e.target.checked })}
                      style={{ width: 18, height: 18, accentColor: "#16a34a" }}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: "#14532d" }}>
                        Proibir aulas separadas da mesma disciplina no mesmo dia
                      </div>
                      <div style={{ fontSize: 11.5, color: "#166534" }}>
                        Impede que a turma tenha a mesma matéria no 1º e no 5º horário do mesmo dia.
                      </div>
                    </div>
                  </label>

                  <label style={{
                    display: "flex", alignItems: "center", gap: 12, cursor: "pointer",
                    background: "#fffbeb", padding: "12px 14px", borderRadius: 12, border: "1px solid #fde68a",
                  }}>
                    <input
                      type="checkbox"
                      checked={regrasGerais.bloquear_duplas_no_recreio !== false}
                      onChange={(e) => toggleBloqueioRecreio(e.target.checked)}
                      style={{ width: 18, height: 18, accentColor: "#d97706" }}
                    />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: "#78350f" }}>
                        Proibir que o Recreio corte Aulas Duplas ao meio{" "}
                        {recreioPrincipal > 0 ? `(bloqueia par #${recreioPrincipal}–#${recreioPrincipal + 1})` : ""}
                      </div>
                      <div style={{ fontSize: 11.5, color: "#92400e" }}>
                        Evita que uma aula dupla comece antes do recreio e termine depois (você ainda poderá autorizar exceções individuais para professores com <em>Dupla Obrigatória</em> na etapa <strong>1. Disponibilidades</strong>).
                      </div>
                    </div>
                  </label>

                  <div style={{
                    display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10,
                    background: "#ffffff", padding: "12px 14px", borderRadius: 12, border: "1px solid #e2e8f0",
                  }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: "#0f172a" }}>
                        Máximo de aulas da mesma disciplina por dia na turma
                      </div>
                      <div style={{ fontSize: 11.5, color: "#64748b" }}>
                        Limite diário da mesma matéria em uma mesma turma.
                      </div>
                    </div>
                    <select
                      value={regrasGerais.max_aulas_mesmo_dia}
                      onChange={(e) => setRegrasGerais({ ...regrasGerais, max_aulas_mesmo_dia: parseInt(e.target.value, 10) })}
                      style={S.inputLight}
                    >
                      <option value={1}>1 aula (apenas simples)</option>
                      <option value={2}>2 aulas (dupla no máximo)</option>
                      <option value={3}>3 aulas no dia</option>
                      <option value={4}>4 aulas no dia</option>
                    </select>
                  </div>
                </div>

                {/* Ordem de Prioridade de Pares de Aulas Duplas */}
                {regrasGerais.preferencia_aulas_duplas && (
                  <div style={{
                    marginTop: 14,
                    background: "#ffffff",
                    padding: "14px 16px",
                    borderRadius: 14,
                    border: "1px solid #cbd5e1",
                  }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 13, color: "#1e3a8a" }}>
                          🎯 Ordem de Prioridade das Janelas de Aulas Duplas
                        </div>
                        <div style={{ fontSize: 11.5, color: "#64748b" }}>
                          Defina quais pares de horários o gerador deve priorizar ao formar aulas geminadas.
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          onClick={() => aplicarPresetPares("padrao")}
                          style={{
                            padding: "5px 10px", borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: "pointer",
                            background: "#eff6ff", border: "1px solid #93c5fd", color: "#1d4ed8",
                          }}
                        >
                          ⚡ Padrão
                        </button>
                        <button
                          type="button"
                          onClick={() => aplicarPresetPares("obrigatorio_1_2")}
                          style={{
                            padding: "5px 10px", borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: "pointer",
                            background: "#f0fdf4", border: "1px solid #86efac", color: "#15803d",
                          }}
                        >
                          🔒 Exigir (#1–#2)
                        </button>
                        <button
                          type="button"
                          onClick={() => aplicarPresetPares("obrigatorio_1_2_e_pos_recreio")}
                          style={{
                            padding: "5px 10px", borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: "pointer",
                            background: "#f5f3ff", border: "1px solid #c4b5fd", color: "#6d28d9",
                          }}
                        >
                          🔒 Exigir (#1–#2) e Pós-Recreio
                        </button>
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {(regrasGerais.pares_duplas_governanca || [])
                        .filter((par) => par.inicio < maxPeriodosAtivos)
                        .map((par, idx, arr) => {
                          const cortaRecreio = recreioPrincipal > 0 && par.inicio === recreioPrincipal;
                          const isBlocked = par.modo === "bloqueado";
                          const isMandatory = par.modo === "obrigatorio";
                          const isPriority = par.modo === "prioritario";
                          const activeRank = arr.slice(0, idx).filter((x) => x.modo !== "bloqueado").length + 1;

                          return (
                            <div
                              key={`${par.inicio}-${par.fim}`}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                                padding: "7px 10px",
                                borderRadius: 10,
                                background: isBlocked ? "#fef2f2" : isMandatory ? "#f0fdf4" : isPriority ? "#eff6ff" : "#f8fafc",
                                border: `1px solid ${isBlocked ? "#fecaca" : isMandatory ? "#86efac" : isPriority ? "#bfdbfe" : "#e2e8f0"}`,
                                flexWrap: "wrap",
                              }}
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <span style={{
                                  minWidth: 74,
                                  textAlign: "center",
                                  padding: "3px 8px",
                                  borderRadius: 6,
                                  fontSize: 10.5,
                                  fontWeight: 800,
                                  background: isBlocked ? "#fee2e2" : isMandatory ? "#16a34a" : isPriority ? "#2563eb" : "#e2e8f0",
                                  color: isBlocked ? "#b91c1c" : isMandatory || isPriority ? "#fff" : "#475569",
                                }}>
                                  {isBlocked ? "🚫 BLOQUEADO" : `${activeRank}ª OPÇÃO`}
                                </span>
                                <span style={{ fontWeight: 800, fontSize: 13, color: isBlocked ? "#b91c1c" : "#0f172a" }}>
                                  (#{par.inicio}–#{par.fim})
                                </span>
                                {cortaRecreio ? (
                                  <span style={{ fontSize: 10.5, fontWeight: 700, color: "#b45309", background: "#fef3c7", padding: "2px 7px", borderRadius: 6 }}>
                                    ☕ Corta o Recreio
                                  </span>
                                ) : par.inicio === 1 ? (
                                  <span style={{ fontSize: 11, color: "#1d4ed8", fontWeight: 600 }}>🌅 Início do Turno</span>
                                ) : par.inicio === recreioPrincipal + 1 ? (
                                  <span style={{ fontSize: 11, color: "#15803d", fontWeight: 600 }}>🔔 Pós-Recreio</span>
                                ) : null}
                              </div>

                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <select
                                  value={par.modo}
                                  onChange={(e) => alterarModoPar(par.inicio, e.target.value)}
                                  style={{ ...S.inputLight, padding: "5px 8px", fontSize: 11.5 }}
                                >
                                  <option value="obrigatorio">🔒 Obrigatório</option>
                                  <option value="prioritario">⭐ Prioritário</option>
                                  <option value="permitido">✅ Permitido</option>
                                  <option value="bloqueado">🚫 Bloqueado</option>
                                </select>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moverParPrioridade(idx, -1)}
                                  style={{
                                    width: 26, height: 26, borderRadius: 6, border: "1px solid #cbd5e1",
                                    background: "#fff", color: idx === 0 ? "#cbd5e1" : "#334155",
                                    cursor: idx === 0 ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 800,
                                  }}
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === arr.length - 1}
                                  onClick={() => moverParPrioridade(idx, 1)}
                                  style={{
                                    width: 26, height: 26, borderRadius: 6, border: "1px solid #cbd5e1",
                                    background: "#fff", color: idx === arr.length - 1 ? "#cbd5e1" : "#334155",
                                    cursor: idx === arr.length - 1 ? "not-allowed" : "pointer", fontSize: 11, fontWeight: 800,
                                  }}
                                >
                                  ▼
                                </button>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* Prioridade de Geminação por Disciplina (Revelação Progressiva Clean) */}
                {regrasGerais.preferencia_aulas_duplas && (() => {
                  const prioDiscs = Array.isArray(regrasGerais.prioridade_geminacao_disciplinas)
                    ? regrasGerais.prioridade_geminacao_disciplinas
                        .map(Number)
                        .filter((idNum) =>
                          idNum > 0 &&
                          (disciplinasDisponiveis.length === 0 ||
                            disciplinasDisponiveis.some((d) => Number(d.id) === idNum))
                        )
                    : [];
                  const restantesParaAdicionar = [...disciplinasDisponiveis]
                    .filter((d) => Number(d.id) > 0 && !prioDiscs.includes(Number(d.id)))
                    .sort((a, b) =>
                      String(a.nome || a.descricao || "").localeCompare(
                        String(b.nome || b.descricao || ""),
                        "pt-BR"
                      )
                    );
                  const previewTop = prioDiscs
                    .slice(0, 2)
                    .map((id, i) => `${i + 1}º ${getDiscNome(id)}`)
                    .join(" • ");

                  return (
                    <div
                      style={{
                        marginTop: 12,
                        background: "#ffffff",
                        borderRadius: 14,
                        border: prioDiscs.length > 0 ? "1px solid #93c5fd" : "1px solid #cbd5e1",
                        overflow: "hidden",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setPainelPrioDiscAberto((prev) => !prev)}
                        style={{
                          width: "100%",
                          padding: "13px 16px",
                          border: "none",
                          background: prioDiscs.length > 0 ? "#eff6ff" : "#f8fafc",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 10,
                          cursor: "pointer",
                          textAlign: "left",
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 800, fontSize: 13, color: "#1e3a8a" }}>
                            🏆 Ordem de Prioridade de Geminação por Disciplina (Opcional)
                          </div>
                          <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 2 }}>
                            Escolha quais matérias têm preferência nas janelas de aulas duplas (ex.: 1º Português, 2º Matemática).
                          </div>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                          <Pill color={prioDiscs.length > 0 ? "#1d4ed8" : "#64748b"}>
                            {prioDiscs.length > 0
                              ? `${previewTop}${prioDiscs.length > 2 ? ` (+${prioDiscs.length - 2})` : ""}`
                              : "Equilibrado (todas iguais)"}
                          </Pill>
                          <span style={{ color: "#475569", fontWeight: 800, fontSize: 13 }}>
                            {painelPrioDiscAberto ? "▴" : "▾"}
                          </span>
                        </div>
                      </button>

                      {painelPrioDiscAberto && (
                        <div style={{ padding: "14px 16px", borderTop: "1px solid #e2e8f0" }}>
                          {disciplinasDisponiveis.length === 0 ? (
                            <div
                              style={{
                                background: "#f8fafc",
                                border: "1px solid #e2e8f0",
                                borderRadius: 10,
                                padding: "10px 14px",
                                fontSize: 12,
                                color: "#475569",
                              }}
                            >
                              ℹ️ Suas disciplinas aparecerão aqui assim que forem cadastradas. Por padrão, todas as disciplinas com 2+ aulas já geminam de forma equilibrada.
                            </div>
                          ) : (
                            <>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  flexWrap: "wrap",
                                  gap: 8,
                                  marginBottom: 12,
                                }}
                              >
                                <select
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      adicionarDisciplinaPrioridade(e.target.value);
                                    }
                                  }}
                                  style={{ ...S.inputLight, flex: 1, minWidth: 230 }}
                                >
                                  <option value="">
                                    {restantesParaAdicionar.length > 0
                                      ? "+ Adicionar disciplina à lista de prioridade..."
                                      : "✓ Todas as disciplinas já foram adicionadas"}
                                  </option>
                                  {restantesParaAdicionar.map((d) => {
                                    const abrev = d.abreviatura ? ` (${d.abreviatura})` : "";
                                    const info1h = Number(d.carga) === 1 ? " — 1h/sem" : "";
                                    return (
                                      <option key={d.id} value={d.id}>
                                        {d.nome || d.descricao}{abrev}{info1h}
                                      </option>
                                    );
                                  })}
                                </select>

                                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                  <button
                                    type="button"
                                    onClick={aplicarOrdemClassicaDisciplinas}
                                    style={{
                                      padding: "7px 11px",
                                      borderRadius: 9,
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      background: "#eff6ff",
                                      border: "1px solid #93c5fd",
                                      color: "#1d4ed8",
                                    }}
                                  >
                                    ✨ Sugerir Ordem Clássica (Port → Mat → Ciências → Humanas)
                                  </button>
                                  {prioDiscs.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={limparPrioridadeDisciplinas}
                                      style={{
                                        padding: "7px 11px",
                                        borderRadius: 9,
                                        fontSize: 11.5,
                                        fontWeight: 700,
                                        cursor: "pointer",
                                        background: "#fff",
                                        border: "1px solid #cbd5e1",
                                        color: "#64748b",
                                      }}
                                    >
                                      Limpar
                                    </button>
                                  )}
                                </div>
                              </div>

                              {prioDiscs.length === 0 ? (
                                <div
                                  style={{
                                    textAlign: "center",
                                    padding: "12px 10px",
                                    borderRadius: 10,
                                    background: "#f8fafc",
                                    border: "1px dashed #cbd5e1",
                                    fontSize: 12,
                                    color: "#64748b",
                                  }}
                                >
                                  Nenhuma prioridade específica definida — todas as disciplinas disputam aulas duplas com peso igual. Selecione acima ou use a sugestão em 1 clique.
                                </div>
                              ) : (
                                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                  {prioDiscs.map((discId, idx) => {
                                    const discObj = disciplinasDisponiveis.find((x) => Number(x.id) === Number(discId));
                                    const isTop1 = idx === 0;
                                    const isTop3 = idx <= 2;
                                    const medal = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : "⭐";
                                    return (
                                      <div
                                        key={discId}
                                        style={{
                                          display: "flex",
                                          alignItems: "center",
                                          justifyContent: "space-between",
                                          gap: 8,
                                          padding: "7px 10px",
                                          borderRadius: 10,
                                          background: isTop1 ? "#fffbeb" : isTop3 ? "#eff6ff" : "#f8fafc",
                                          border: `1px solid ${isTop1 ? "#fcd34d" : isTop3 ? "#bfdbfe" : "#e2e8f0"}`,
                                        }}
                                      >
                                        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, flexWrap: "wrap" }}>
                                          <span
                                            style={{
                                              minWidth: 86,
                                              textAlign: "center",
                                              padding: "3px 8px",
                                              borderRadius: 6,
                                              fontSize: 10.5,
                                              fontWeight: 800,
                                              background: isTop1 ? "#d97706" : isTop3 ? "#2563eb" : "#e2e8f0",
                                              color: isTop3 ? "#fff" : "#334155",
                                            }}
                                          >
                                            {medal} PRIORIDADE {idx + 1}
                                          </span>
                                          <span style={{ fontWeight: 800, fontSize: 13, color: "#0f172a" }}>
                                            {discObj ? discObj.nome || discObj.descricao : getDiscNome(discId)}
                                          </span>
                                          {discObj?.abreviatura && (
                                            <span
                                              style={{
                                                fontSize: 10.5,
                                                fontWeight: 700,
                                                color: "#475569",
                                                background: "#e2e8f0",
                                                padding: "2px 6px",
                                                borderRadius: 5,
                                              }}
                                            >
                                              {discObj.abreviatura}
                                            </span>
                                          )}
                                        </div>

                                        <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
                                          <button
                                            type="button"
                                            disabled={idx === 0}
                                            onClick={() => moverDisciplinaPrioridade(idx, -1)}
                                            title="Subir prioridade"
                                            style={{
                                              width: 26,
                                              height: 26,
                                              borderRadius: 6,
                                              border: "1px solid #cbd5e1",
                                              background: "#fff",
                                              color: idx === 0 ? "#cbd5e1" : "#334155",
                                              cursor: idx === 0 ? "not-allowed" : "pointer",
                                              fontSize: 11,
                                              fontWeight: 800,
                                            }}
                                          >
                                            ▲
                                          </button>
                                          <button
                                            type="button"
                                            disabled={idx === prioDiscs.length - 1}
                                            onClick={() => moverDisciplinaPrioridade(idx, 1)}
                                            title="Descer prioridade"
                                            style={{
                                              width: 26,
                                              height: 26,
                                              borderRadius: 6,
                                              border: "1px solid #cbd5e1",
                                              background: "#fff",
                                              color: idx === prioDiscs.length - 1 ? "#cbd5e1" : "#334155",
                                              cursor: idx === prioDiscs.length - 1 ? "not-allowed" : "pointer",
                                              fontSize: 11,
                                              fontWeight: 800,
                                            }}
                                          >
                                            ▼
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => removerDisciplinaPrioridade(discId)}
                                            title="Remover da lista de prioridade"
                                            style={{
                                              width: 26,
                                              height: 26,
                                              borderRadius: 6,
                                              border: "1px solid #fecaca",
                                              background: "#fef2f2",
                                              color: "#dc2626",
                                              cursor: "pointer",
                                              fontSize: 14,
                                              fontWeight: 800,
                                              lineHeight: 1,
                                            }}
                                          >
                                            ×
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              <div style={{ marginTop: 10, fontSize: 11, color: "#64748b", lineHeight: 1.45 }}>
                                💡 As demais disciplinas com 2+ aulas continuam geminando normalmente nas janelas restantes. Exceções individuais por docente na etapa <strong>1. Disponibilidades</strong> (como <em>Aula Simples</em> ou <em>Dupla Obrigatória</em>) permanecem respeitadas.
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* =================================================================
              BLOCO 3: REGRAS AVANÇADAS (OPCIONAL — ACORDEÕES CLEAN)
              ================================================================= */}
          {passo === 3 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{
                padding: "10px 14px",
                borderRadius: 12,
                background: "#eff6ff",
                border: "1px solid #bfdbfe",
                color: "#1e40af",
                fontSize: 12.5,
                fontWeight: 600,
              }}>
                💡 Estas regras são <strong>opcionais</strong>. Clique apenas no recurso que sua escola precisar ativar ou ajustar.
              </div>

              {feedbackEtapa3 && (
                <div style={{
                  background: "#f0fdf4",
                  border: "1px solid #86efac",
                  borderRadius: 10,
                  padding: "10px 14px",
                  fontSize: 12,
                  fontWeight: 600,
                  color: "#15803d",
                }}>
                  {feedbackEtapa3}
                </div>
              )}

              {/* Acordeão 1: Interjornada CPF */}
              <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={() => toggleSecaoAvancada("cpf")}
                  style={{
                    width: "100%", padding: "14px 18px", border: "none", background: "#f8fafc",
                    display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer",
                  }}
                >
                  <div style={{ textAlign: "left" }}>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: "#0f172a" }}>
                      🔄 Cruzamento entre Turnos & Descanso por CPF
                    </div>
                    <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 2 }}>
                      Protege professores que lecionam em dois turnos na escola (descanso Noite → Manhã e transição).
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Pill color={regrasGerais.interturno_regras?.ativo !== false ? "#16a34a" : "#64748b"}>
                      {regrasGerais.interturno_regras?.ativo !== false
                        ? `Ativo (${regrasGerais.interturno_regras?.interjornada_min_horas ?? 11}h)`
                        : "Desativado"}
                    </Pill>
                    <span style={{ color: "#64748b", fontWeight: 800 }}>{secaoAvancadaAberta === "cpf" ? "▴" : "▾"}</span>
                  </div>
                </button>
                {secaoAvancadaAberta === "cpf" && (
                  <div style={{ padding: "16px 18px", borderTop: "1px solid #e2e8f0" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: "#0f172a", cursor: "pointer", marginBottom: 14 }}>
                      <input
                        type="checkbox"
                        checked={regrasGerais.interturno_regras?.ativo !== false}
                        onChange={(e) =>
                          setRegrasGerais((prev) => ({
                            ...prev,
                            interturno_regras: { ...(prev.interturno_regras || {}), ativo: e.target.checked },
                          }))
                        }
                        style={{ accentColor: "#16a34a", width: 17, height: 17 }}
                      />
                      Ativar proteção automática entre turnos pelo CPF do professor
                    </label>

                    {regrasGerais.interturno_regras?.ativo !== false && (
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                        <div>
                          <div style={{ fontSize: 11.5, color: "#475569", fontWeight: 700, marginBottom: 6 }}>
                            🌙 Descanso Noite → Manhã
                          </div>
                          <div style={{ display: "flex", gap: 6 }}>
                            <select
                              value={regrasGerais.interturno_regras?.interjornada_min_horas ?? 11}
                              onChange={(e) =>
                                setRegrasGerais((prev) => ({
                                  ...prev,
                                  interturno_regras: { ...(prev.interturno_regras || {}), interjornada_min_horas: Number(e.target.value) },
                                }))
                              }
                              style={{ ...S.inputLight, flex: 1 }}
                            >
                              <option value={0}>Desativado (0h)</option>
                              <option value={9}>Mínimo 9h</option>
                              <option value={10}>Mínimo 10h</option>
                              <option value={11}>11h (Padrão Legal)</option>
                              <option value={12}>Mínimo 12h</option>
                            </select>
                            <select
                              value={regrasGerais.interturno_regras?.interjornada_modo || "hard"}
                              onChange={(e) =>
                                setRegrasGerais((prev) => ({
                                  ...prev,
                                  interturno_regras: { ...(prev.interturno_regras || {}), interjornada_modo: e.target.value },
                                }))
                              }
                              style={S.inputLight}
                            >
                              <option value="hard">🔒 Estrito</option>
                              <option value="soft">⭐ Evitar</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <div style={{ fontSize: 11.5, color: "#475569", fontWeight: 700, marginBottom: 6 }}>
                            ⏱️ Intervalo entre Turnos Seguidos
                          </div>
                          <div style={{ display: "flex", gap: 6 }}>
                            <select
                              value={regrasGerais.interturno_regras?.transicao_turno_min_minutos ?? 30}
                              onChange={(e) =>
                                setRegrasGerais((prev) => ({
                                  ...prev,
                                  interturno_regras: { ...(prev.interturno_regras || {}), transicao_turno_min_minutos: Number(e.target.value) },
                                }))
                              }
                              style={{ ...S.inputLight, flex: 1 }}
                            >
                              <option value={0}>Sem folga (0 min)</option>
                              <option value={20}>Mín. 20 min</option>
                              <option value={30}>Mín. 30 min</option>
                              <option value={45}>Mín. 45 min</option>
                              <option value={60}>Mín. 60 min</option>
                            </select>
                            <select
                              value={regrasGerais.interturno_regras?.transicao_turno_modo || "soft"}
                              onChange={(e) =>
                                setRegrasGerais((prev) => ({
                                  ...prev,
                                  interturno_regras: { ...(prev.interturno_regras || {}), transicao_turno_modo: e.target.value },
                                }))
                              }
                              style={S.inputLight}
                            >
                              <option value="soft">⭐ Evitar</option>
                              <option value="hard">🔒 Estrito</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <div style={{ fontSize: 11.5, color: "#475569", fontWeight: 700, marginBottom: 6 }}>
                            📊 Teto Diário por CPF
                          </div>
                          <div style={{ display: "flex", gap: 6 }}>
                            <select
                              value={regrasGerais.interturno_regras?.max_aulas_dia_cpf ?? 12}
                              onChange={(e) =>
                                setRegrasGerais((prev) => ({
                                  ...prev,
                                  interturno_regras: { ...(prev.interturno_regras || {}), max_aulas_dia_cpf: Number(e.target.value) },
                                }))
                              }
                              style={{ ...S.inputLight, flex: 1 }}
                            >
                              <option value={0}>Sem limite</option>
                              <option value={8}>Máx. 8 aulas/dia</option>
                              <option value={10}>Máx. 10 aulas/dia</option>
                              <option value={12}>Máx. 12 aulas/dia</option>
                              <option value={15}>Máx. 15 aulas/dia</option>
                            </select>
                            <select
                              value={regrasGerais.interturno_regras?.max_aulas_dia_modo || "hard"}
                              onChange={(e) =>
                                setRegrasGerais((prev) => ({
                                  ...prev,
                                  interturno_regras: { ...(prev.interturno_regras || {}), max_aulas_dia_modo: e.target.value },
                                }))
                              }
                              style={S.inputLight}
                            >
                              <option value="hard">🔒 Estrito</option>
                              <option value="soft">⭐ Evitar</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Acordeão 2: Salas Especiais, Quadras e Laboratórios */}
              <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={() => toggleSecaoAvancada("salas")}
                  style={{
                    width: "100%", padding: "14px 18px", border: "none", background: "#f8fafc",
                    display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer",
                  }}
                >
                  <div style={{ textAlign: "left" }}>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: "#0f172a" }}>
                      🏛️ Capacidade de Quadras, Salas Especiais & Laboratórios
                    </div>
                    <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 2 }}>
                      Limita quantas turmas podem usar a mesma quadra ou laboratório simultaneamente.
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Pill color={(regrasGerais.recursos_fisicos || []).length > 0 ? "#2563eb" : "#64748b"}>
                      {(regrasGerais.recursos_fisicos || []).length} espaço(s)
                    </Pill>
                    <span style={{ color: "#64748b", fontWeight: 800 }}>{secaoAvancadaAberta === "salas" ? "▴" : "▾"}</span>
                  </div>
                </button>
                {secaoAvancadaAberta === "salas" && (
                  <div style={{ padding: "16px 18px", borderTop: "1px solid #e2e8f0" }}>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
                      <button type="button" onClick={() => adicionarPresetRecursoFisico("quadra")} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #fcd34d", background: "#fffbeb", color: "#92400e", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}>
                        + 🏀 Quadra (Ed. Física)
                      </button>
                      <button type="button" onClick={() => adicionarPresetRecursoFisico("lab_ciencias")} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #86efac", background: "#f0fdf4", color: "#15803d", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}>
                        + 🔬 Lab. Ciências/Exatas
                      </button>
                      <button type="button" onClick={() => adicionarPresetRecursoFisico("lab_info")} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #93c5fd", background: "#eff6ff", color: "#1d4ed8", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}>
                        + 💻 Lab. Informática
                      </button>
                      <button type="button" onClick={() => adicionarPresetRecursoFisico("sala_artes")} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #d8b4fe", background: "#faf5ff", color: "#6b21a8", fontSize: 11.5, fontWeight: 700, cursor: "pointer" }}>
                        + 🎭 Sala de Artes
                      </button>
                    </div>

                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                      <input
                        value={novaSalaNome}
                        onChange={(e) => setNovaSalaNome(e.target.value)}
                        placeholder="Outro espaço (ex.: Piscina, Auditório)..."
                        style={{ ...S.inputLight, flex: 2, minWidth: 180 }}
                      />
                      <select value={novaSalaCap} onChange={(e) => setNovaSalaCap(Number(e.target.value))} style={S.inputLight}>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>Cap: {n} turma(s)</option>
                        ))}
                      </select>
                      <select value={novaSalaModo} onChange={(e) => setNovaSalaModo(e.target.value)} style={S.inputLight}>
                        <option value="hard">🔒 Estrito</option>
                        <option value="soft">⭐ Preferencial</option>
                      </select>
                      <button
                        type="button"
                        disabled={!String(novaSalaNome || "").trim() || novaSalaDiscIds.length === 0}
                        onClick={adicionarSalaManual}
                        style={{
                          padding: "8px 14px", borderRadius: 10, border: "none",
                          background: String(novaSalaNome || "").trim() && novaSalaDiscIds.length > 0 ? "#2563eb" : "#e2e8f0",
                          color: String(novaSalaNome || "").trim() && novaSalaDiscIds.length > 0 ? "#fff" : "#94a3b8",
                          fontSize: 12, fontWeight: 700, cursor: String(novaSalaNome || "").trim() && novaSalaDiscIds.length > 0 ? "pointer" : "not-allowed",
                        }}
                      >
                        + Adicionar
                      </button>
                    </div>

                    {String(novaSalaNome || "").trim() && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5, maxHeight: 84, overflowY: "auto", marginBottom: 12 }}>
                        {disciplinasDisponiveis.map((d) => {
                          const dId = Number(d.id);
                          const sel = novaSalaDiscIds.includes(dId);
                          return (
                            <button
                              key={dId}
                              type="button"
                              onClick={() => setNovaSalaDiscIds((prev) => (prev.includes(dId) ? prev.filter((x) => x !== dId) : [...prev, dId]))}
                              style={{
                                padding: "4px 10px", borderRadius: 999,
                                border: sel ? "1px solid #2563eb" : "1px solid #cbd5e1",
                                background: sel ? "#eff6ff" : "#f8fafc",
                                color: sel ? "#1d4ed8" : "#334155",
                                fontSize: 11, fontWeight: 700, cursor: "pointer",
                              }}
                            >
                              {sel ? "✓ " : ""}{d.nome || d.descricao}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {(regrasGerais.recursos_fisicos || []).map((r) => (
                        <div
                          key={r.id}
                          style={{
                            display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8,
                            background: "#f8fafc", border: "1px solid #e2e8f0", padding: "8px 12px", borderRadius: 10,
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0f172a" }}>
                              {r.icone || "🏛️"} {r.nome}
                            </div>
                            <div style={{ fontSize: 11, color: "#64748b", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                              {(r.disciplina_ids || []).map(getDiscNome).join(", ")}
                            </div>
                          </div>
                          <select
                            value={r.capacidade || 1}
                            onChange={(e) => atualizarRecursoFisico(r.id, { capacidade: Number(e.target.value) })}
                            style={{ ...S.inputLight, padding: "5px 8px", fontSize: 11.5 }}
                          >
                            {[1, 2, 3, 4, 5].map((n) => (
                              <option key={n} value={n}>{n} turma(s)/horário</option>
                            ))}
                          </select>
                          <select
                            value={r.modo || "hard"}
                            onChange={(e) => atualizarRecursoFisico(r.id, { modo: e.target.value })}
                            style={{ ...S.inputLight, padding: "5px 8px", fontSize: 11.5 }}
                          >
                            <option value="hard">🔒 Estrito</option>
                            <option value="soft">⭐ Evitar</option>
                          </select>
                          <button type="button" onClick={() => removerRecursoFisico(r.id)} style={{ background: "transparent", border: "none", color: "#dc2626", cursor: "pointer", fontSize: 17, fontWeight: 800 }}>
                            ×
                          </button>
                        </div>
                      ))}
                      {(regrasGerais.recursos_fisicos || []).length === 0 && (
                        <div style={{ textAlign: "center", fontSize: 12, color: "#94a3b8", padding: "4px 0" }}>
                          Nenhum limite físico de sala configurado.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Acordeão 3: Super-Aulas Simultâneas / Polos */}
              <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={() => toggleSecaoAvancada("simultaneos")}
                  style={{
                    width: "100%", padding: "14px 18px", border: "none", background: "#f8fafc",
                    display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer",
                  }}
                >
                  <div style={{ textAlign: "left" }}>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: "#0f172a" }}>
                      🔗 Super-Aulas Simultâneas & Turmas Unidas
                    </div>
                    <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 2 }}>
                      Turmas de Reagrupamento / Eletivas da Modulação já sincronizam automaticamente; adicione blocos manuais se desejar.
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Pill color={(agrupamentosAtivosCount + (regrasGerais.blocos_simultaneos || []).length) > 0 ? "#16a34a" : "#64748b"}>
                      {agrupamentosAtivosCount + (regrasGerais.blocos_simultaneos || []).length} ativo(s)
                    </Pill>
                    <span style={{ color: "#64748b", fontWeight: 800 }}>{secaoAvancadaAberta === "simultaneos" ? "▴" : "▾"}</span>
                  </div>
                </button>
                {secaoAvancadaAberta === "simultaneos" && (
                  <div style={{ padding: "16px 18px", borderTop: "1px solid #e2e8f0" }}>
                    {agrupamentosAtivosCount > 0 && (
                      <div style={{
                        background: "#f0fdf4", border: "1px solid #86efac", borderRadius: 10,
                        padding: "10px 14px", marginBottom: 12, fontSize: 12, color: "#15803d",
                      }}>
                        ✅ <strong>Polos Automáticos Ativos:</strong> {agrupamentosAtivosCount} turma(s) de agrupamento cadastradas já são sincronizadas automaticamente no mesmo dia e horário.
                      </div>
                    )}

                    <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
                      <button
                        type="button"
                        onClick={autoDetectarBlocosIfa}
                        style={{
                          padding: "6px 12px", borderRadius: 8, border: "1px solid #93c5fd",
                          background: "#eff6ff", color: "#1d4ed8", fontSize: 11.5, fontWeight: 700, cursor: "pointer",
                        }}
                      >
                        ✨ Auto-Detectar IFAs / Eletivas por Série
                      </button>
                    </div>

                    <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 12, padding: 14, marginBottom: 12 }}>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                        <input
                          value={novoBlocoNome}
                          onChange={(e) => setNovoBlocoNome(e.target.value)}
                          placeholder="Nome do bloco (ex.: Ed. Física Unida)"
                          style={{ ...S.inputLight, flex: 2, minWidth: 200 }}
                        />
                        <select
                          value={novoBlocoTurno}
                          onChange={(e) => {
                            setNovoBlocoTurno(e.target.value);
                            setNovoBlocoTurmaIds([]);
                          }}
                          style={{ ...S.inputLight, flex: 1, minWidth: 130 }}
                        >
                          {TURNOS_CONFIG.filter((t) => turnos.includes(t.id)).map((t) => (
                            <option key={t.id} value={t.id}>{t.emoji} {t.label}</option>
                          ))}
                        </select>
                      </div>

                      <div style={{ fontSize: 11.5, color: "#475569", fontWeight: 700, marginBottom: 6 }}>
                        1) Selecione 2 ou mais Turmas ({novoBlocoTurno}):
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxHeight: 92, overflowY: "auto", marginBottom: 10 }}>
                        {turmasDisponiveis
                          .filter((t) => String(t.turno || "").trim().toLowerCase() === novoBlocoTurno)
                          .map((t) => {
                            const tId = Number(t.id ?? t.turma_id);
                            const sel = novoBlocoTurmaIds.includes(tId);
                            return (
                              <button
                                key={tId}
                                type="button"
                                onClick={() => setNovoBlocoTurmaIds((prev) => (prev.includes(tId) ? prev.filter((x) => x !== tId) : [...prev, tId]))}
                                style={{
                                  padding: "4px 10px", borderRadius: 999,
                                  border: sel ? "1px solid #2563eb" : "1px solid #cbd5e1",
                                  background: sel ? "#eff6ff" : "#ffffff",
                                  color: sel ? "#1d4ed8" : "#334155",
                                  fontSize: 11, fontWeight: 700, cursor: "pointer",
                                }}
                              >
                                {sel ? "✓ " : ""}{t.nome || t.turma}
                              </button>
                            );
                          })}
                      </div>

                      <div style={{ fontSize: 11.5, color: "#475569", fontWeight: 700, marginBottom: 6 }}>
                        2) Selecione a(s) Disciplina(s):
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxHeight: 96, overflowY: "auto", marginBottom: 10 }}>
                        {disciplinasDisponiveis.map((d) => {
                          const dId = Number(d.id);
                          const sel = novoBlocoDiscIds.includes(dId);
                          return (
                            <button
                              key={dId}
                              type="button"
                              onClick={() => setNovoBlocoDiscIds((prev) => (prev.includes(dId) ? prev.filter((x) => x !== dId) : [...prev, dId]))}
                              style={{
                                padding: "4px 10px", borderRadius: 999,
                                border: sel ? "1px solid #16a34a" : "1px solid #cbd5e1",
                                background: sel ? "#f0fdf4" : "#ffffff",
                                color: sel ? "#15803d" : "#334155",
                                fontSize: 11, fontWeight: 700, cursor: "pointer",
                              }}
                            >
                              {sel ? "✓ " : ""}{d.nome || d.descricao}
                            </button>
                          );
                        })}
                      </div>

                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: "#334155", cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={novoBlocoMesmoProf}
                            onChange={(e) => setNovoBlocoMesmoProf(e.target.checked)}
                            style={{ accentColor: "#16a34a" }}
                          />
                          🤝 Permitir <strong>Turmas Unidas</strong> (mesmo professor na mesma sala)
                        </label>
                        <button
                          type="button"
                          disabled={novoBlocoTurmaIds.length < 2 || novoBlocoDiscIds.length < 1}
                          onClick={adicionarBlocoSimultaneoManual}
                          style={{
                            padding: "7px 14px", borderRadius: 8, border: "none",
                            background: novoBlocoTurmaIds.length >= 2 && novoBlocoDiscIds.length >= 1 ? "#16a34a" : "#e2e8f0",
                            color: novoBlocoTurmaIds.length >= 2 && novoBlocoDiscIds.length >= 1 ? "#fff" : "#94a3b8",
                            fontSize: 12, fontWeight: 700, cursor: novoBlocoTurmaIds.length >= 2 && novoBlocoDiscIds.length >= 1 ? "pointer" : "not-allowed",
                          }}
                        >
                          + Adicionar Bloco
                        </button>
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {(regrasGerais.blocos_simultaneos || []).map((b) => (
                        <div
                          key={b.id}
                          style={{
                            display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10,
                            background: "#f8fafc", border: "1px solid #e2e8f0", padding: "9px 12px", borderRadius: 10,
                          }}
                        >
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0f172a" }}>
                              🔗 {b.nome} <span style={{ fontSize: 11, color: "#2563eb" }}>({b.turno || "todos"})</span>
                            </div>
                            <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>
                              Turmas: {(b.turma_ids || []).map(getTurmaNome).join(", ")} • Disc.: {(b.disciplina_ids || []).map(getDiscNome).join(", ")}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleMesmoProfBloco(b.id)}
                            style={{
                              padding: "4px 10px", borderRadius: 8, border: "1px solid #cbd5e1",
                              background: b.permitir_mesmo_prof_simultaneo ? "#f0fdf4" : "#fff",
                              color: b.permitir_mesmo_prof_simultaneo ? "#15803d" : "#475569",
                              fontSize: 11, fontWeight: 700, cursor: "pointer",
                            }}
                          >
                            {b.permitir_mesmo_prof_simultaneo ? "🤝 Unidas OK" : "Profs Distintos"}
                          </button>
                          <button type="button" onClick={() => removerBlocoSimultaneo(b.id)} style={{ background: "transparent", border: "none", color: "#dc2626", cursor: "pointer", fontSize: 17, fontWeight: 800 }}>
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Acordeão 4: Disciplinas Excludentes */}
              <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={() => toggleSecaoAvancada("excludentes")}
                  style={{
                    width: "100%", padding: "14px 18px", border: "none", background: "#f8fafc",
                    display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer",
                  }}
                >
                  <div style={{ textAlign: "left" }}>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: "#0f172a" }}>
                      ⚔️ Disciplinas Excludentes no Mesmo Dia
                    </div>
                    <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 2 }}>
                      Impede que uma turma tenha duas matérias específicas no mesmo dia da semana.
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Pill color={(regrasGerais.disciplinas_excludentes || []).length > 0 ? "#dc2626" : "#64748b"}>
                      {(regrasGerais.disciplinas_excludentes || []).length} par(es)
                    </Pill>
                    <span style={{ color: "#64748b", fontWeight: 800 }}>{secaoAvancadaAberta === "excludentes" ? "▴" : "▾"}</span>
                  </div>
                </button>
                {secaoAvancadaAberta === "excludentes" && (
                  <div style={{ padding: "16px 18px", borderTop: "1px solid #e2e8f0" }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
                      <select value={selDisc1} onChange={(e) => setSelDisc1(e.target.value)} style={{ ...S.inputLight, flex: 1, minWidth: 160 }}>
                        <option value="">1ª Disciplina...</option>
                        {disciplinasDisponiveis.map((d) => (
                          <option key={d.id} value={d.id}>{d.nome || d.descricao}</option>
                        ))}
                      </select>
                      <span style={{ fontWeight: 800, color: "#94a3b8" }}>×</span>
                      <select value={selDisc2} onChange={(e) => setSelDisc2(e.target.value)} style={{ ...S.inputLight, flex: 1, minWidth: 160 }}>
                        <option value="">2ª Disciplina...</option>
                        {disciplinasDisponiveis.map((d) => (
                          <option key={d.id} value={d.id}>{d.nome || d.descricao}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={addExcludente}
                        disabled={!selDisc1 || !selDisc2 || selDisc1 === selDisc2}
                        style={{
                          padding: "8px 16px", borderRadius: 10, border: "none",
                          background: selDisc1 && selDisc2 && selDisc1 !== selDisc2 ? "#2563eb" : "#e2e8f0",
                          color: selDisc1 && selDisc2 && selDisc1 !== selDisc2 ? "#fff" : "#94a3b8",
                          fontWeight: 800, fontSize: 12.5, cursor: selDisc1 && selDisc2 && selDisc1 !== selDisc2 ? "pointer" : "not-allowed",
                        }}
                      >
                        + Adicionar Par
                      </button>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {regrasGerais.disciplinas_excludentes.map((par, idx) => (
                        <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", border: "1px solid #e2e8f0", padding: "8px 12px", borderRadius: 8 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: "#0f172a" }}>
                            {getDiscNome(par[0])} <span style={{ color: "#dc2626" }}>⚔️</span> {getDiscNome(par[1])}
                          </span>
                          <button type="button" onClick={() => removeExcludente(idx)} style={{ background: "transparent", border: "none", color: "#dc2626", cursor: "pointer", fontSize: 16, fontWeight: 800 }}>
                            ×
                          </button>
                        </div>
                      ))}
                      {regrasGerais.disciplinas_excludentes.length === 0 && (
                        <div style={{ textAlign: "center", fontSize: 12, color: "#94a3b8" }}>
                          Nenhum par conflitante cadastrado.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Acordeão 5: Espaçamento Pedagógico / Intervalo 48 Horas (Máx. 4 Disciplinas) */}
              <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 14, overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={() => toggleSecaoAvancada("intervalo48h")}
                  style={{
                    width: "100%", padding: "14px 18px", border: "none", background: "#f8fafc",
                    display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer",
                  }}
                >
                  <div style={{ textAlign: "left" }}>
                    <div style={{ fontSize: 13.5, fontWeight: 800, color: "#0f172a" }}>
                      ⏱️ Espaçamento Pedagógico entre Aulas (Intervalo 48h)
                    </div>
                    <div style={{ fontSize: 11.5, color: "#64748b", marginTop: 2 }}>
                      Prioriza pular pelo menos 1 dia da semana antes de repetir a mesma matéria na turma (tempo hábil para tarefas e entregas).
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                    <Pill color={(regrasGerais.disciplinas_intervalo_48h || []).length > 0 ? "#0d9488" : "#64748b"}>
                      {(regrasGerais.disciplinas_intervalo_48h || []).length > 0
                        ? `${(regrasGerais.disciplinas_intervalo_48h || []).length} de ${LIMITE_INTERVALO_48H} • INTERVALO 48H`
                        : `0 de ${LIMITE_INTERVALO_48H}`}
                    </Pill>
                    <span style={{ color: "#64748b", fontWeight: 800 }}>{secaoAvancadaAberta === "intervalo48h" ? "▴" : "▾"}</span>
                  </div>
                </button>
                {secaoAvancadaAberta === "intervalo48h" && (
                  <div style={{ padding: "16px 18px", borderTop: "1px solid #e2e8f0" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {camposIntervalo48h.map((val, idx) => {
                        const selId = Number(val) || 0;
                        const usadosNosOutros = new Set(
                          camposIntervalo48h
                            .map((v, i) => (i !== idx ? Number(v) : 0))
                            .filter((n) => n > 0)
                        );
                        const opcoesLinha = [...disciplinasDisponiveis]
                          .filter((d) => Number(d.id) > 0 && (!usadosNosOutros.has(Number(d.id)) || Number(d.id) === selId))
                          .sort((a, b) =>
                            String(a.nome || a.descricao || "").localeCompare(
                              String(b.nome || b.descricao || ""),
                              "pt-BR"
                            )
                          );

                        return (
                          <div
                            key={`i48-${idx}`}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              flexWrap: "wrap",
                              padding: "9px 12px",
                              borderRadius: 11,
                              background: selId > 0 ? "#f0fdfa" : "#f8fafc",
                              border: selId > 0 ? "1px solid #99f6e4" : "1px solid #e2e8f0",
                            }}
                          >
                            <span
                              style={{
                                minWidth: 28,
                                height: 26,
                                borderRadius: 7,
                                background: selId > 0 ? "#0d9488" : "#e2e8f0",
                                color: selId > 0 ? "#fff" : "#475569",
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 11.5,
                                fontWeight: 800,
                                flexShrink: 0,
                              }}
                            >
                              {idx + 1}ª
                            </span>

                            <select
                              value={selId > 0 ? String(selId) : ""}
                              onChange={(e) => selecionarDisciplinaIntervalo48h(idx, e.target.value)}
                              style={{ ...S.inputLight, flex: 1, minWidth: 210 }}
                            >
                              <option value="">Selecione a disciplina...</option>
                              {opcoesLinha.map((d) => {
                                const abrev = d.abreviatura ? ` (${d.abreviatura})` : "";
                                return (
                                  <option key={d.id} value={d.id}>
                                    {d.nome || d.descricao}{abrev}
                                  </option>
                                );
                              })}
                            </select>

                            {selId > 0 && (
                              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                <span
                                  style={{
                                    padding: "5px 11px",
                                    borderRadius: 999,
                                    background: "#ccfbf1",
                                    border: "1px solid #5eead4",
                                    color: "#115e59",
                                    fontSize: 11,
                                    fontWeight: 800,
                                    letterSpacing: "0.03em",
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  ⏱️ INTERVALO 48 HORAS
                                </span>
                                <span
                                  style={{
                                    padding: "4px 9px",
                                    borderRadius: 999,
                                    background: "#eff6ff",
                                    border: "1px solid #bfdbfe",
                                    color: "#1d4ed8",
                                    fontSize: 10.5,
                                    fontWeight: 700,
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  Prioridade
                                </span>
                              </div>
                            )}

                            {(selId > 0 || camposIntervalo48h.length > 1) && (
                              <button
                                type="button"
                                onClick={() => removerCampoIntervalo48h(idx)}
                                title="Remover disciplina"
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: 7,
                                  border: "1px solid #fecaca",
                                  background: "#fef2f2",
                                  color: "#dc2626",
                                  cursor: "pointer",
                                  fontSize: 15,
                                  fontWeight: 800,
                                  lineHeight: 1,
                                  flexShrink: 0,
                                }}
                              >
                                ×
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 10,
                        marginTop: 12,
                      }}
                    >
                      {camposIntervalo48h.length < LIMITE_INTERVALO_48H ? (
                        <button
                          type="button"
                          onClick={adicionarCampoIntervalo48h}
                          style={{
                            padding: "7px 14px",
                            borderRadius: 9,
                            border: "1px solid #5eead4",
                            background: "#f0fdfa",
                            color: "#0f766e",
                            fontSize: 12,
                            fontWeight: 800,
                            cursor: "pointer",
                          }}
                        >
                          + Adicionar disciplina ({camposIntervalo48h.length}/{LIMITE_INTERVALO_48H})
                        </button>
                      ) : (
                        <span style={{ fontSize: 11.5, fontWeight: 700, color: "#0f766e" }}>
                          ✓ Limite máximo de {LIMITE_INTERVALO_48H} disciplinas prioritárias configurado
                        </span>
                      )}

                      <span style={{ fontSize: 11, color: "#64748b" }}>
                        💡 Prioridade inteligente (não impeditiva): pula ao menos 1 dia na semana (ex.: Seg → Qua) sem travar o fechamento em 100%.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =================================================================
              BLOCO 4: REVISÃO GERAL & CONFIRMAÇÃO
              ================================================================= */}
          {passo === 4 && (
            <div>
              <ResumoCard icon="🔄" titulo="Turnos, Dias & Aulas por Dia">
                {turnos.map((t) => (
                  <Pill key={t} color="#2563eb">
                    {t.toUpperCase()} ({periodos[t] || 5} aulas/dia)
                  </Pill>
                ))}
                <div style={{ width: "100%", height: 2 }} />
                {DIAS_SEMANA.filter((d) => dias.includes(d.num)).map((d) => (
                  <Pill key={d.num} color="#15803d">
                    {d.nome}
                  </Pill>
                ))}
              </ResumoCard>

              <ResumoCard icon="⚙️" titulo="Recreio & Regras Pedagógicas">
                <Pill color={regrasGerais.preferencia_aulas_duplas ? "#15803d" : "#64748b"}>
                  {regrasGerais.preferencia_aulas_duplas ? "Aulas Duplas Ativas" : "Aulas Simples"}
                </Pill>
                <Pill color="#2563eb">Máx. {regrasGerais.max_aulas_mesmo_dia} aula(s)/dia</Pill>
                {regrasGerais.bloquear_duplas_no_recreio !== false && (
                  <Pill color="#b45309">Recreio protegido (sem cortar duplas)</Pill>
                )}
                {regrasGerais.disciplinas_excludentes.length > 0 && (
                  <Pill color="#dc2626">{regrasGerais.disciplinas_excludentes.length} par(es) excludente(s)</Pill>
                )}
              </ResumoCard>

              <ResumoCard icon="🚀" titulo="Governança Avançada">
                <Pill color={regrasGerais.interturno_regras?.ativo !== false ? "#15803d" : "#64748b"}>
                  {regrasGerais.interturno_regras?.ativo !== false
                    ? `CPF Inter-Turnos (${regrasGerais.interturno_regras?.interjornada_min_horas ?? 11}h descanso)`
                    : "CPF Inter-Turnos Desativado"}
                </Pill>
                {(agrupamentosAtivosCount > 0 || (regrasGerais.blocos_simultaneos || []).length > 0) && (
                  <Pill color="#2563eb">
                    🔗 {(regrasGerais.blocos_simultaneos || []).length + agrupamentosAtivosCount} Bloco(s) Simultâneo(s)
                  </Pill>
                )}
                {(regrasGerais.recursos_fisicos || []).length > 0 && (
                  <Pill color="#b45309">
                    🏛️ {(regrasGerais.recursos_fisicos || []).length} Espaço(s) c/ Capacidade
                  </Pill>
                )}
                {(regrasGerais.disciplinas_intervalo_48h || []).length > 0 && (
                  <Pill color="#0d9488">
                    ⏱️ {(regrasGerais.disciplinas_intervalo_48h || []).length} disc. c/ Intervalo 48h
                  </Pill>
                )}
              </ResumoCard>

              {Array.isArray(regrasGerais.disciplinas_intervalo_48h) &&
                regrasGerais.disciplinas_intervalo_48h.length > 0 && (
                  <ResumoCard icon="⏱️" titulo="Espaçamento Pedagógico (Intervalo 48 Horas)">
                    {regrasGerais.disciplinas_intervalo_48h.map((discId, idx) => (
                      <Pill key={`rev48-${discId}`} color="#0d9488">
                        {idx + 1}ª {getDiscNome(discId)} • INTERVALO 48 HORAS
                      </Pill>
                    ))}
                  </ResumoCard>
                )}

              {regrasGerais.preferencia_aulas_duplas && (
                <ResumoCard icon="🎯" titulo="Prioridade de Pares de Aulas Duplas">
                  {(regrasGerais.pares_duplas_governanca || [])
                    .filter((p) => p.inicio < maxPeriodosAtivos)
                    .map((p, idx) => {
                      const cor =
                        p.modo === "obrigatorio"
                          ? "#15803d"
                          : p.modo === "prioritario"
                          ? "#2563eb"
                          : p.modo === "permitido"
                          ? "#475569"
                          : "#dc2626";
                      const icone =
                        p.modo === "obrigatorio"
                          ? "🔒"
                          : p.modo === "prioritario"
                          ? "⭐"
                          : p.modo === "permitido"
                          ? "✅"
                          : "🚫";
                      return (
                        <Pill key={`${p.inicio}-${p.fim}`} color={cor}>
                          {p.modo === "bloqueado"
                            ? `${icone} (#${p.inicio}–#${p.fim}) Bloqueado`
                            : `${idx + 1}º ${icone} (#${p.inicio}–#${p.fim})`}
                        </Pill>
                      );
                    })}
                </ResumoCard>
              )}

              {regrasGerais.preferencia_aulas_duplas &&
                Array.isArray(regrasGerais.prioridade_geminacao_disciplinas) &&
                regrasGerais.prioridade_geminacao_disciplinas.length > 0 && (
                  <ResumoCard icon="🏆" titulo="Prioridade de Geminação por Disciplina">
                    {regrasGerais.prioridade_geminacao_disciplinas.map((discId, idx) => (
                      <Pill
                        key={discId}
                        color={idx === 0 ? "#b45309" : idx <= 2 ? "#1d4ed8" : "#475569"}
                      >
                        {idx + 1}º {getDiscNome(discId)}
                      </Pill>
                    ))}
                  </ResumoCard>
                )}
            </div>
          )}
        </div>

        {erro && (
          <div style={{
            marginTop: 16,
            padding: "10px 14px",
            borderRadius: 10,
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#b91c1c",
            fontSize: 13,
            fontWeight: 700,
            textAlign: "center",
          }}>
            {erro}
          </div>
        )}

        {/* Rodapé de Navegação + Salvamento Rápido 1-Clique quando já configurado */}
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginTop: 26,
          paddingTop: 18,
          borderTop: "1px solid #e2e8f0",
          flexWrap: "wrap",
          gap: 10,
        }}>
          <button
            type="button"
            onClick={() => (passo > 1 ? setPasso((p) => p - 1) : typeof onCancelar === "function" ? onCancelar() : null)}
            disabled={passo === 1 && typeof onCancelar !== "function"}
            style={{
              padding: "10px 20px",
              borderRadius: 10,
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: passo === 1 && typeof onCancelar !== "function" ? "#cbd5e1" : "#334155",
              cursor: passo === 1 && typeof onCancelar !== "function" ? "not-allowed" : "pointer",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            ← {passo > 1 ? "Anterior" : "Voltar"}
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {jaConfigurado && passo < 4 && (
              <button
                type="button"
                onClick={confirmar}
                disabled={salvando || !baseValida}
                style={{
                  padding: "10px 18px",
                  borderRadius: 10,
                  border: "1px solid #16a34a",
                  background: "#f0fdf4",
                  color: "#15803d",
                  cursor: salvando || !baseValida ? "not-allowed" : "pointer",
                  fontSize: 13,
                  fontWeight: 800,
                }}
              >
                {salvando ? "Salvando…" : "💾 Salvar Agora"}
              </button>
            )}

            {passo < 4 ? (
              <button
                type="button"
                onClick={() => podeAvancar && setPasso((p) => p + 1)}
                disabled={!podeAvancar}
                style={{
                  padding: "10px 24px",
                  borderRadius: 10,
                  background: podeAvancar ? "#2563eb" : "#e2e8f0",
                  border: "none",
                  color: podeAvancar ? "#fff" : "#94a3b8",
                  cursor: podeAvancar ? "pointer" : "not-allowed",
                  fontSize: 13,
                  fontWeight: 800,
                  boxShadow: podeAvancar ? "0 4px 12px rgba(37, 99, 235, 0.25)" : "none",
                }}
              >
                Próximo →
              </button>
            ) : (
              <button
                type="button"
                onClick={confirmar}
                disabled={salvando || !baseValida}
                style={{
                  padding: "10px 26px",
                  borderRadius: 10,
                  background: salvando || !baseValida ? "#e2e8f0" : "#16a34a",
                  border: "none",
                  color: "#fff",
                  cursor: salvando || !baseValida ? "not-allowed" : "pointer",
                  fontSize: 13,
                  fontWeight: 800,
                  boxShadow: salvando || !baseValida ? "none" : "0 4px 14px rgba(22, 163, 74, 0.28)",
                }}
              >
                {salvando ? "Salvando…" : "✓ Confirmar Configurações"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
