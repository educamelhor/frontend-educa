// features/secretaria/diarios/DiarioSecretaria.jsx
// ============================================================================
// Tela principal — SECRETARIA → Diários
//
// Navegação progressiva (padrão visual Conselho de Classe):
//  1. Tela inicial: Seletor de Ano Letivo + Cards de Turno
//  2. Ao selecionar Turno: Seletor de Bimestre + Cards de Turmas do turno:
//     - Verde: todos ou pelo menos 1 diário desbloqueado
//     - Vermelho: todos os diários bloqueados
//  3. Ao clicar na Turma: Chave ON/OFF da Direção + Lista de Professores/Disciplinas
// ============================================================================

import React, { useState, useEffect, useMemo, useRef } from "react";
import api from "../../../services/api";
import ModalDiarioSecretaria from "./ModalDiarioSecretaria";
import {
  ArrowPathIcon,
  EyeIcon,
  LockClosedIcon,
  LockOpenIcon,
  ClipboardDocumentListIcon,
} from "@heroicons/react/24/outline";

function normalizaTexto(str) {
  if (!str) return "";
  return String(str)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

// ── Ano letivo padrão (corte 31/jan — espelha ConselhoClasse e backend) ──────
function anoLetivoPadrao() {
  const hoje = new Date();
  const mes = hoje.getMonth() + 1;
  return mes <= 1 ? hoje.getFullYear() - 1 : hoje.getFullYear();
}

// ── Bimestre padrão pelo calendário (ajustado pela Governança se houver) ─────
function bimestrePadraoCalendario() {
  const hoje = new Date();
  const mes = hoje.getMonth() + 1;
  if (mes <= 1 || mes >= 10) return "4";
  if (mes >= 8) return "3";
  if (mes >= 5) return "2";
  return "1";
}

function dataLocalIsoHoje() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// ── Verifica se o perfil local é Diretor ou Vice-Diretor ─────────────────────
function ehPerfilDiretorOuViceLocal() {
  const p = String(localStorage.getItem("perfil") || "").toLowerCase().trim();
  return ["diretor", "vice_diretor", "vice-diretor", "vicediretor"].includes(p);
}

// ── Normalizar bimestre para exibição ────────────────────────────────────────
function labelBimestre(raw) {
  if (!raw) return "—";
  const match = String(raw).match(/\d/);
  return match ? `${match[0]}º Bimestre` : raw;
}

// ── Pill de Status do Plano ──────────────────────────────────────────────────
function PillStatus({ status }) {
  const styles = {
    APROVADO:  { bg: "rgba(16,185,129,0.15)", text: "#059669", border: "rgba(16,185,129,0.35)" },
    ENVIADO:   { bg: "rgba(59,130,246,0.15)", text: "#2563eb", border: "rgba(59,130,246,0.35)" },
    RASCUNHO:  { bg: "rgba(148,163,184,0.18)", text: "#475569", border: "rgba(148,163,184,0.4)" },
    PENDENTE:  { bg: "rgba(245,158,11,0.15)", text: "#b45309", border: "rgba(245,158,11,0.35)" },
    REPROVADO: { bg: "rgba(239,68,68,0.15)",  text: "#dc2626", border: "rgba(239,68,68,0.35)" },
  };
  const s = styles[status] || styles.RASCUNHO;
  return (
    <span
      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold"
      style={{ background: s.bg, color: s.text, border: `1px solid ${s.border}` }}
    >
      {status || "—"}
    </span>
  );
}

export default function DiarioSecretaria() {
  // ── Navegação progressiva (Ano Letivo → Turno → Turma) ─────────────────────
  const [anosLetivos, setAnosLetivos] = useState([anoLetivoPadrao()]);
  const [filtroAno, setFiltroAno] = useState(anoLetivoPadrao());
  const [turnoSelecionado, setTurnoSelecionado] = useState(null);
  const [turmaSelecionada, setTurmaSelecionada] = useState(null);
  const [filtroBimestre, setFiltroBimestre] = useState(bimestrePadraoCalendario);
  const bimestreManualRef = useRef(false);

  // ── Dados de turmas e diários do turno ─────────────────────────────────────
  const [turmas, setTurmas] = useState([]);
  const [loadingTurmas, setLoadingTurmas] = useState(false);
  const [diariosTurno, setDiariosTurno] = useState([]);
  const [loadingDiarios, setLoadingDiarios] = useState(false);
  const [erro, setErro] = useState(null);
  const [buscaProfessor, setBuscaProfessor] = useState("");
  const fetchSeqRef = useRef(0);

  // ── Governança de Bloqueio de Edição (Diretor / Vice-Diretor) ──────────────
  const [podeGerenciarBloqueio, setPodeGerenciarBloqueio] = useState(ehPerfilDiretorOuViceLocal);
  const [turmasVaziasBloqueadasMap, setTurmasVaziasBloqueadasMap] = useState({});
  const [processandoTurmaBloqueio, setProcessandoTurmaBloqueio] = useState(false);
  const [processandoLinhaMap, setProcessandoLinhaMap] = useState({});
  const [feedbackBloqueio, setFeedbackBloqueio] = useState(null);

  // ── Modal de visualização do diário ────────────────────────────────────────
  const [modalPlano, setModalPlano] = useState(null);

  const exibirFeedback = (tipo, texto) => {
    setFeedbackBloqueio({ tipo, texto });
    setTimeout(() => {
      setFeedbackBloqueio((atual) => (atual?.texto === texto ? null : atual));
    }, 3500);
  };

  // ── Carregar anos letivos, turmas e bimestre vigente no boot ───────────────
  useEffect(() => {
    async function init() {
      setLoadingTurmas(true);
      try {
        const escola_id = localStorage.getItem("escola_id") || 1;
        const [resAnosMat, resAnosRel, resTurmas, resGov] = await Promise.all([
          api.get("/api/matriculas/anos").catch(() => ({ data: [] })),
          api.get("/api/secretaria/relatorios/anos-letivos").catch(() => ({ data: [] })),
          api.get("/api/turmas", { params: { escola_id } }).catch(() => ({ data: [] })),
          api
            .get("/api/governanca/ano-letivo-config", {
              params: { escola_id, ano: anoLetivoPadrao() },
            })
            .catch(() => null),
        ]);

        const anosSet = new Set([
          anoLetivoPadrao(),
          ...(Array.isArray(resAnosMat?.data) ? resAnosMat.data.map(Number) : []),
          ...(Array.isArray(resAnosRel?.data) ? resAnosRel.data.map(Number) : []),
        ]);
        const listaAnos = Array.from(anosSet)
          .filter((n) => Number.isFinite(n) && n > 2000)
          .sort((a, b) => b - a);

        if (listaAnos.length > 0) {
          setAnosLetivos(listaAnos);
        }

        setTurmas(Array.isArray(resTurmas?.data) ? resTurmas.data : []);

        // Detecta bimestre corrente pelos períodos configurados pela Direção
        if (!bimestreManualRef.current && Array.isArray(resGov?.data?.periodos)) {
          const bimestres = resGov.data.periodos
            .filter((p) => p.tipo === "bimestre" && p.data_inicio && p.data_fim)
            .sort((a, b) => Number(a.numero) - Number(b.numero));

          if (bimestres.length > 0) {
            const hojeIso = dataLocalIsoHoje();
            const emAndamento = bimestres.find(
              (b) => hojeIso >= b.data_inicio && hojeIso <= b.data_fim
            );
            if (emAndamento) {
              setFiltroBimestre(String(emAndamento.numero));
            } else {
              const iniciados = bimestres.filter((b) => b.data_inicio <= hojeIso);
              if (iniciados.length > 0) {
                setFiltroBimestre(String(iniciados[iniciados.length - 1].numero));
              }
            }
          }
        }
      } finally {
        setLoadingTurmas(false);
      }
    }
    init();
  }, []);

  // ── Turnos exibidos (padrão Conselho de Classe + Integral se existir) ──────
  const turnosDisponiveis = useMemo(() => {
    const base = ["Matutino", "Vespertino", "Noturno"];
    const possuiIntegral = turmas.some(
      (t) => Number(t.ano) === Number(filtroAno) && normalizaTexto(t.turno) === "integral"
    );
    if (possuiIntegral) base.push("Integral");
    return base;
  }, [turmas, filtroAno]);

  // ── Turmas do turno e ano selecionados ─────────────────────────────────────
  const turmasDoTurno = useMemo(
    () =>
      turmas.filter(
        (t) =>
          turnoSelecionado &&
          normalizaTexto(t.turno) === normalizaTexto(turnoSelecionado) &&
          Number(t.ano) === Number(filtroAno)
      ),
    [turmas, turnoSelecionado, filtroAno]
  );

  // ── Buscar diários de todo o turno selecionado (alimenta cores dos cards e tabela) ──
  async function fetchDiariosDoTurno({ silencioso = false } = {}) {
    if (!turnoSelecionado) {
      setDiariosTurno([]);
      setErro(null);
      return;
    }

    const seq = ++fetchSeqRef.current;
    if (!silencioso) setLoadingDiarios(true);
    setErro(null);

    try {
      const res = await api.get("/api/secretaria/relatorios/diarios", {
        params: {
          ano_letivo: filtroAno,
          turno: normalizaTexto(turnoSelecionado),
          bimestre: filtroBimestre,
        },
      });

      if (seq !== fetchSeqRef.current) return;

      setDiariosTurno(Array.isArray(res.data?.diarios) ? res.data.diarios : []);
      if (typeof res.data?.pode_gerenciar_bloqueio === "boolean") {
        setPodeGerenciarBloqueio(res.data.pode_gerenciar_bloqueio);
      }
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      console.error("[DiarioSecretaria] fetchDiariosDoTurno:", err);
      setErro("Não foi possível carregar os diários deste turno. Verifique sua conexão.");
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoadingDiarios(false);
      }
    }
  }

  useEffect(() => {
    fetchDiariosDoTurno();
    // eslint-disable-next-line
  }, [filtroAno, turnoSelecionado, filtroBimestre]);

  // ── Agrupamento de diários por turma_id (cálculo instantâneo das cores) ────
  const diariosPorTurmaMap = useMemo(() => {
    const mapa = new Map();
    for (const d of diariosTurno) {
      const tid = Number(d.turma_id);
      if (!mapa.has(tid)) mapa.set(tid, []);
      mapa.get(tid).push(d);
    }
    return mapa;
  }, [diariosTurno]);

  const obterResumoTurma = (turmaId) => {
    const lista = diariosPorTurmaMap.get(Number(turmaId)) || [];
    const total = lista.length;
    const bloqueados = lista.filter((d) => Boolean(Number(d.diario_fechado))).length;
    const emptyKey = `${filtroAno}_${filtroBimestre}_${turmaId}`;
    // Regra 3b: Vermelho quando TODOS os diários estão bloqueados
    // Regra 3a: Verde quando todos ou pelo menos 1 diário está desbloqueado
    const todosBloqueados =
      total > 0 ? bloqueados === total : Boolean(turmasVaziasBloqueadasMap[emptyKey]);
    const parcialmenteBloqueada = total > 0 && bloqueados > 0 && bloqueados < total;
    return { lista, total, bloqueados, todosBloqueados, parcialmenteBloqueada };
  };

  // ── Sincroniza status de bloqueio caso a turma clicada ainda não tenha planos ──
  useEffect(() => {
    if (!turmaSelecionada) return;
    const lista = diariosPorTurmaMap.get(Number(turmaSelecionada.id)) || [];
    if (lista.length > 0) return;

    const emptyKey = `${filtroAno}_${filtroBimestre}_${turmaSelecionada.id}`;
    let cancelado = false;
    api
      .get("/api/secretaria/relatorios/diarios", {
        params: {
          ano_letivo: filtroAno,
          bimestre: filtroBimestre,
          turma_id: turmaSelecionada.id,
        },
      })
      .then((res) => {
        if (cancelado) return;
        if (res.data?.turma_bloqueio) {
          setTurmasVaziasBloqueadasMap((prev) => ({
            ...prev,
            [emptyKey]: Boolean(res.data.turma_bloqueio.turma_bloqueada),
          }));
        }
      })
      .catch(() => {});

    return () => {
      cancelado = true;
    };
  }, [turmaSelecionada, filtroAno, filtroBimestre, diariosPorTurmaMap]);

  // ── Handlers de navegação ──────────────────────────────────────────────────
  const handleClickTurno = (turno) => {
    if (turno !== turnoSelecionado) {
      setDiariosTurno([]);
    }
    setTurnoSelecionado(turno);
    setTurmaSelecionada(null);
    setBuscaProfessor("");
    setFeedbackBloqueio(null);
  };

  const handleClickTurma = (turma) => {
    setTurmaSelecionada(turma);
    setBuscaProfessor("");
    setFeedbackBloqueio(null);
  };

  const handleChangeBimestre = (novoBimestre) => {
    bimestreManualRef.current = true;
    setFiltroBimestre(String(novoBimestre));
    setFeedbackBloqueio(null);
  };

  // ── Diários da turma clicada + busca local ─────────────────────────────────
  const resumoTurmaSelecionada = turmaSelecionada
    ? obterResumoTurma(turmaSelecionada.id)
    : { lista: [], total: 0, bloqueados: 0, todosBloqueados: false, parcialmenteBloqueada: false };

  const diariosFiltrados = useMemo(() => {
    const base = resumoTurmaSelecionada.lista;
    if (!buscaProfessor.trim()) return base;
    const q = buscaProfessor.toLowerCase();
    return base.filter(
      (d) =>
        d.professor_nome?.toLowerCase().includes(q) ||
        d.disciplina_nome?.toLowerCase().includes(q)
    );
  }, [resumoTurmaSelecionada.lista, buscaProfessor]);

  const totalDiariosTurma = resumoTurmaSelecionada.total;
  const totalDiariosBloqueados = resumoTurmaSelecionada.bloqueados;
  const turmaTotalmenteBloqueada = resumoTurmaSelecionada.todosBloqueados;
  const turmaParcialmenteBloqueada = resumoTurmaSelecionada.parcialmenteBloqueada;

  // ── Bloquear / Desbloquear todos os diários da turma selecionada (ON/OFF) ──
  async function handleToggleBloqueioTurma(forcarBloquear) {
    if (!podeGerenciarBloqueio || !turmaSelecionada || processandoTurmaBloqueio) return;
    const novoBloquear =
      typeof forcarBloquear === "boolean" ? forcarBloquear : !turmaTotalmenteBloqueada;

    setProcessandoTurmaBloqueio(true);
    try {
      const res = await api.post("/api/secretaria/relatorios/diarios/toggle-turma", {
        ano_letivo: filtroAno,
        bimestre: filtroBimestre,
        turma_id: Number(turmaSelecionada.id),
        bloquear: novoBloquear,
      });

      if (res.data?.ok) {
        const flagNum = novoBloquear ? 1 : 0;
        const emptyKey = `${filtroAno}_${filtroBimestre}_${turmaSelecionada.id}`;
        setDiariosTurno((prev) =>
          prev.map((d) =>
            Number(d.turma_id) === Number(turmaSelecionada.id)
              ? { ...d, diario_fechado: flagNum, bloqueado_pela_direcao: flagNum }
              : d
          )
        );
        setTurmasVaziasBloqueadasMap((prev) => ({
          ...prev,
          [emptyKey]: novoBloquear,
        }));
        exibirFeedback(
          "sucesso",
          res.data.message ||
            (novoBloquear
              ? "Edição bloqueada para todos os diários da turma."
              : "Edição desbloqueada para todos os diários da turma.")
        );
      } else {
        exibirFeedback("erro", res.data?.error || "Não foi possível alterar o bloqueio da turma.");
      }
    } catch (err) {
      console.error("[DiarioSecretaria] toggle-turma:", err);
      exibirFeedback(
        "erro",
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          "Erro ao alterar o bloqueio de edição da turma."
      );
    } finally {
      setProcessandoTurmaBloqueio(false);
    }
  }

  // ── Bloquear / Desbloquear 1 disciplina/professor individualmente ──────────
  async function handleToggleCadeadoLinha(diarioItem) {
    if (!podeGerenciarBloqueio) return;
    const rowKey = `${diarioItem.plano_id}_${diarioItem.turma_id}`;
    if (processandoLinhaMap[rowKey] || processandoTurmaBloqueio) return;

    const estavaFechado = Boolean(Number(diarioItem.diario_fechado));
    const acao = estavaFechado ? "abrir" : "fechar";

    setProcessandoLinhaMap((prev) => ({ ...prev, [rowKey]: true }));
    try {
      const res = await api.post("/api/secretaria/relatorios/diarios/toggle-status", {
        plano_id: diarioItem.plano_id,
        turma_id: diarioItem.turma_id,
        acao,
      });

      if (res.data?.ok) {
        const novoStatus = acao === "fechar" ? 1 : 0;
        setDiariosTurno((prev) =>
          prev.map((d) =>
            d.plano_id === diarioItem.plano_id && Number(d.turma_id) === Number(diarioItem.turma_id)
              ? { ...d, diario_fechado: novoStatus, bloqueado_pela_direcao: novoStatus }
              : d
          )
        );
        if (
          modalPlano &&
          modalPlano.plano_id === diarioItem.plano_id &&
          Number(modalPlano.turma_id) === Number(diarioItem.turma_id)
        ) {
          setModalPlano((prev) =>
            prev ? { ...prev, diario_fechado: novoStatus, bloqueado_pela_direcao: novoStatus } : prev
          );
        }
        exibirFeedback(
          "sucesso",
          res.data.message ||
            (novoStatus
              ? `Edição bloqueada: ${diarioItem.disciplina_nome}.`
              : `Edição desbloqueada: ${diarioItem.disciplina_nome}.`)
        );
      } else {
        exibirFeedback("erro", res.data?.error || "Não foi possível alterar o bloqueio da disciplina.");
      }
    } catch (err) {
      console.error("[DiarioSecretaria] toggle-status:", err);
      exibirFeedback(
        "erro",
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          "Erro ao alterar o bloqueio desta disciplina."
      );
    } finally {
      setProcessandoLinhaMap((prev) => {
        const next = { ...prev };
        delete next[rowKey];
        return next;
      });
    }
  }

  return (
    <div className="p-6">
      {/* ── Título Principal (Padrão Conselho de Classe) ─────────────── */}
      <h1
        className="text-5xl font-bold text-center text-blue-900 mb-6"
        style={{ fontFamily: "'Montserrat', sans-serif" }}
      >
        Diários
      </h1>

      {/* ── Seletor de Ano Letivo ────────────────────────────────────── */}
      <div className="flex justify-center mb-8">
        <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-lg shadow-sm border border-blue-200">
          <label htmlFor="filtro-ano-diarios" className="text-sm font-semibold text-gray-700">
            Ano Letivo:
          </label>
          <select
            id="filtro-ano-diarios"
            value={filtroAno}
            onChange={(e) => {
              setFiltroAno(Number(e.target.value));
              setTurnoSelecionado(null);
              setTurmaSelecionada(null);
              setBuscaProfessor("");
              setFeedbackBloqueio(null);
            }}
            className="border rounded px-2 py-1 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {anosLetivos.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Cards de Turnos ──────────────────────────────────────────── */}
      <div className={`flex flex-wrap justify-center gap-4 ${turnoSelecionado ? "mb-6" : "mb-10"}`}>
        {turnosDisponiveis.map((turno) => (
          <button
            key={turno}
            type="button"
            onClick={() => handleClickTurno(turno)}
            className={`px-8 py-4 text-xl font-semibold rounded-xl shadow-md transition transform hover:scale-105 ${
              turnoSelecionado === turno
                ? "bg-green-600 text-white"
                : "bg-white text-blue-800 border border-blue-400 hover:bg-blue-100"
            }`}
          >
            {turno}
          </button>
        ))}
      </div>

      {/* ── Seletor de Bimestre + Cards de Turmas do Turno ───────────── */}
      {turnoSelecionado && (
        <>
          {/* Seletor compacto de Bimestre */}
          <div className="flex justify-center mb-6">
            <div className="inline-flex flex-wrap items-center justify-center gap-1.5 bg-white p-1.5 rounded-xl shadow-sm border border-blue-200">
              {[1, 2, 3, 4].map((bim) => {
                const ativo = String(filtroBimestre) === String(bim);
                return (
                  <button
                    key={bim}
                    type="button"
                    onClick={() => handleChangeBimestre(bim)}
                    className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition ${
                      ativo
                        ? "bg-blue-800 text-white shadow-sm"
                        : "text-blue-900 hover:bg-blue-50"
                    }`}
                  >
                    {bim}º Bimestre
                  </button>
                );
              })}
            </div>
          </div>

          {/* Grid de Cards de Turmas (Verde = desbloqueado/parcial | Vermelho = 100% bloqueado) */}
          <div
            className={`flex flex-wrap justify-center gap-4 mb-8 transition-opacity ${
              loadingDiarios && diariosTurno.length > 0 ? "opacity-60 pointer-events-none" : ""
            }`}
          >
            {loadingTurmas || (loadingDiarios && diariosTurno.length === 0) ? (
              <p className="w-full text-center text-gray-500">
                Turmas sendo carregadas...
              </p>
            ) : turmasDoTurno.length > 0 ? (
              turmasDoTurno.map((turma) => {
                const resumo = obterResumoTurma(turma.id);
                const selecionada = Number(turmaSelecionada?.id) === Number(turma.id);
                const nomeTurma = turma.turma || turma.nome;

                const classesCorCard = resumo.todosBloqueados
                  ? "bg-gradient-to-b from-red-200 to-red-50 text-red-900 border border-red-300"
                  : "bg-gradient-to-b from-green-200 to-green-50 text-green-900 border border-green-300";

                const classesSelecao = selecionada
                  ? "ring-2 ring-blue-800 ring-offset-2 shadow-lg scale-105"
                  : "";

                const tooltipCard = resumo.todosBloqueados
                  ? `${nomeTurma} — Todos os diários bloqueados (${resumo.bloqueados}/${resumo.total})`
                  : resumo.parcialmenteBloqueada
                  ? `${nomeTurma} — Edição parcialmente liberada (${resumo.bloqueados}/${resumo.total} bloqueados)`
                  : `${nomeTurma} — Edição desbloqueada (0/${resumo.total} bloqueados)`;

                return (
                  <button
                    key={turma.id}
                    type="button"
                    onClick={() => handleClickTurma(turma)}
                    title={tooltipCard}
                    className={`${classesCorCard} ${classesSelecao} rounded-lg px-6 py-3 shadow-md cursor-pointer hover:shadow-xl transition-transform hover:scale-105 text-center font-bold text-base flex items-center justify-center whitespace-nowrap min-w-[120px]`}
                  >
                    {nomeTurma}
                  </button>
                );
              })
            ) : (
              <p className="w-full text-center text-gray-500">
                Nenhuma turma encontrada para {turnoSelecionado} no ano {filtroAno}.
              </p>
            )}
          </div>
        </>
      )}

      {/* ── Erro de comunicação no carregamento do turno ─────────────── */}
      {turnoSelecionado && erro && !loadingDiarios && (
        <div className="mb-6 flex items-center justify-between gap-3 px-5 py-3.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
          <span>⚠️ {erro}</span>
          <button
            type="button"
            onClick={() => fetchDiariosDoTurno()}
            className="px-3 py-1.5 bg-white border border-red-200 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-100 transition"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {/* ── Conteúdo da Turma Selecionada ────────────────────────────── */}
      {turnoSelecionado && turmaSelecionada && (
        <div className="space-y-4">
          {/* ── Controle ON/OFF da Turma (Exclusivo Diretor / Vice-Diretor) ── */}
          {podeGerenciarBloqueio && (
            <div className="space-y-2">
              <div
                className={`rounded-2xl border px-5 py-3.5 shadow-sm transition-all flex flex-wrap items-center justify-between gap-4 ${
                  turmaTotalmenteBloqueada
                    ? "bg-red-50/90 border-red-200"
                    : turmaParcialmenteBloqueada
                    ? "bg-amber-50/90 border-amber-200"
                    : "bg-white border-emerald-200"
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 border ${
                      turmaTotalmenteBloqueada
                        ? "bg-red-100 border-red-200 text-red-600"
                        : turmaParcialmenteBloqueada
                        ? "bg-amber-100 border-amber-200 text-amber-700"
                        : "bg-emerald-100 border-emerald-200 text-emerald-600"
                    }`}
                  >
                    {turmaTotalmenteBloqueada || turmaParcialmenteBloqueada ? (
                      <LockClosedIcon className="h-5 w-5" />
                    ) : (
                      <LockOpenIcon className="h-5 w-5" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-gray-800">
                        Bloqueio de Edição da Turma —{" "}
                        {turmaSelecionada.turma || turmaSelecionada.nome} ({filtroBimestre}º Bimestre)
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                          turmaTotalmenteBloqueada
                            ? "bg-red-100 text-red-700 border-red-200"
                            : turmaParcialmenteBloqueada
                            ? "bg-amber-100 text-amber-800 border-amber-200"
                            : "bg-emerald-100 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {turmaTotalmenteBloqueada
                          ? `BLOQUEADA (${totalDiariosBloqueados}/${totalDiariosTurma})`
                          : turmaParcialmenteBloqueada
                          ? `PARCIAL (${totalDiariosBloqueados}/${totalDiariosTurma} bloqueados)`
                          : `LIBERADA (0/${totalDiariosTurma} bloqueados)`}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 mt-0.5">
                      {turmaTotalmenteBloqueada
                        ? "Todos os professores e disciplinas desta turma estão impedidos de editar notas em qualquer coluna do diário."
                        : turmaParcialmenteBloqueada
                        ? "Algumas disciplinas estão bloqueadas individualmente. Acione a chave para bloquear todas ou liberar toda a turma."
                        : "Edição liberada para os professores desta turma. Ative o bloqueio para travar todas as disciplinas."}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-shrink-0">
                  {turmaParcialmenteBloqueada && (
                    <button
                      type="button"
                      onClick={() => handleToggleBloqueioTurma(false)}
                      disabled={processandoTurmaBloqueio}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50 transition disabled:opacity-50"
                    >
                      Desbloquear todas
                    </button>
                  )}

                  {/* Botão estilo Switch ON / OFF */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={turmaTotalmenteBloqueada}
                    onClick={() => handleToggleBloqueioTurma(!turmaTotalmenteBloqueada)}
                    disabled={processandoTurmaBloqueio || loadingDiarios}
                    className={`group inline-flex items-center gap-3 px-3.5 py-2 rounded-xl border font-semibold text-xs transition-all shadow-sm disabled:opacity-60 ${
                      turmaTotalmenteBloqueada
                        ? "bg-red-600 border-red-700 text-white hover:bg-red-700"
                        : "bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700"
                    }`}
                    title={
                      turmaTotalmenteBloqueada
                        ? "Clique para desbloquear a edição de todos os diários desta turma"
                        : "Clique para bloquear a edição de todos os diários desta turma"
                    }
                  >
                    <span
                      className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors ${
                        turmaTotalmenteBloqueada ? "bg-red-900/50" : "bg-emerald-900/40"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                          turmaTotalmenteBloqueada ? "translate-x-5" : "translate-x-1"
                        }`}
                      />
                    </span>
                    <span className="tracking-wide uppercase">
                      {processandoTurmaBloqueio
                        ? "Processando..."
                        : turmaTotalmenteBloqueada
                        ? "Bloqueio ON (Trancado)"
                        : "Bloqueio OFF (Liberado)"}
                    </span>
                  </button>
                </div>
              </div>

              {feedbackBloqueio && (
                <div
                  className={`rounded-xl px-4 py-2 text-xs font-semibold border transition-all ${
                    feedbackBloqueio.tipo === "erro"
                      ? "bg-red-50 text-red-700 border-red-200"
                      : "bg-emerald-50 text-emerald-800 border-emerald-200"
                  }`}
                >
                  {feedbackBloqueio.tipo === "erro" ? "⚠️ " : "✅ "}
                  {feedbackBloqueio.texto}
                </div>
              )}
            </div>
          )}

          {/* ── Barra rápida de pesquisa + Atualizar ──────────────────── */}
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              placeholder="🔍 Pesquisar por professor ou disciplina..."
              value={buscaProfessor}
              onChange={(e) => setBuscaProfessor(e.target.value)}
              className="flex-1 min-w-[220px] px-4 py-2 border border-gray-200 rounded-xl text-sm bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-400 transition"
            />
            <button
              type="button"
              onClick={() => fetchDiariosDoTurno({ silencioso: true })}
              className="px-4 py-2 border border-gray-200 rounded-xl hover:bg-gray-50 transition shadow-sm text-sm font-semibold flex items-center gap-2 h-[38px] text-gray-700 bg-white"
              title="Recarregar diários"
            >
              <ArrowPathIcon className={`w-4 h-4 ${loadingDiarios ? "animate-spin" : ""}`} />
              Atualizar
            </button>
          </div>

          {/* ── Tabela de Disciplinas / Professores ───────────────────── */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div
              className="grid text-xs font-bold uppercase tracking-wider text-white px-4 py-3"
              style={{
                background: "linear-gradient(90deg, #1e3a5f 0%, #0f172a 100%)",
                gridTemplateColumns: "1fr 1fr 1fr 110px 110px 100px",
                gap: "8px",
              }}
            >
              <span>Professor</span>
              <span>Disciplina</span>
              <span>Turma / Turno</span>
              <span className="text-center">Bimestre</span>
              <span className="text-center">Status Plano</span>
              <span className="text-center">Ações</span>
            </div>

            {loadingDiarios && diariosFiltrados.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <div className="w-8 h-8 rounded-full border-4 border-blue-600 border-t-transparent animate-spin" />
                <p className="text-gray-500 text-sm">Carregando diários...</p>
              </div>
            )}

            {!loadingDiarios && !erro && diariosFiltrados.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 gap-2 text-center">
                <ClipboardDocumentListIcon className="h-10 w-10 text-gray-300" />
                <p className="text-gray-500 text-sm font-medium">
                  Nenhum diário encontrado para {turmaSelecionada.turma || turmaSelecionada.nome} no{" "}
                  {filtroBimestre}º Bimestre.
                </p>
              </div>
            )}

            {!erro &&
              diariosFiltrados.map((d, i) => (
                <div
                  key={`${d.plano_id}_${d.turma_id}_${i}`}
                  className="grid items-center px-4 py-3 hover:bg-blue-50/30 transition-colors"
                  style={{
                    gridTemplateColumns: "1fr 1fr 1fr 110px 110px 100px",
                    gap: "8px",
                    borderBottom: "1px solid #f1f5f9",
                  }}
                >
                  {/* Professor */}
                  <div>
                    <p className="font-semibold text-sm text-gray-800 leading-tight">
                      {d.professor_nome || "—"}
                    </p>
                  </div>

                  {/* Disciplina */}
                  <div>
                    <span className="text-sm text-gray-700">{d.disciplina_nome}</span>
                  </div>

                  {/* Turma / Turno */}
                  <div>
                    <p className="text-sm text-gray-700 font-medium">{d.turma_nome}</p>
                    <p className="text-xs text-gray-400">{d.turno}</p>
                  </div>

                  {/* Bimestre */}
                  <div className="text-center">
                    <span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2 py-0.5 rounded-full">
                      {labelBimestre(d.bimestre)}
                    </span>
                  </div>

                  {/* Status Plano */}
                  <div className="text-center">
                    <PillStatus status={d.plano_status} />
                  </div>

                  {/* Ações */}
                  <div className="flex items-center justify-center gap-2">
                    {(() => {
                      const estaFechado = Boolean(Number(d.diario_fechado));
                      const rowLockKey = `${d.plano_id}_${d.turma_id}`;
                      const salvandoLinha = Boolean(processandoLinhaMap[rowLockKey]);

                      if (!podeGerenciarBloqueio) {
                        return (
                          <span
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border ${
                              estaFechado
                                ? "bg-red-50 border-red-200 text-red-600"
                                : "bg-emerald-50 border-emerald-200 text-emerald-600"
                            }`}
                            title={estaFechado ? "Diário Bloqueado para Edição" : "Diário Aberto para Edição"}
                          >
                            {estaFechado ? (
                              <LockClosedIcon className="h-4 w-4 text-red-600 stroke-[2.2]" />
                            ) : (
                              <LockOpenIcon className="h-4 w-4 text-emerald-600 stroke-[2]" />
                            )}
                          </span>
                        );
                      }

                      return (
                        <button
                          type="button"
                          onClick={() => handleToggleCadeadoLinha(d)}
                          disabled={salvandoLinha || processandoTurmaBloqueio}
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-all active:scale-95 disabled:opacity-50 ${
                            estaFechado
                              ? "bg-red-50 border-red-300 text-red-600 hover:bg-red-100 shadow-sm"
                              : "bg-emerald-50 border-emerald-200 text-emerald-600 hover:bg-emerald-100"
                          }`}
                          title={
                            estaFechado
                              ? "Edição bloqueada (clique para desbloquear esta disciplina)"
                              : "Edição liberada (clique para bloquear esta disciplina)"
                          }
                        >
                          {salvandoLinha ? (
                            <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                          ) : estaFechado ? (
                            <LockClosedIcon className="h-4 w-4 text-red-600 stroke-[2.2]" />
                          ) : (
                            <LockOpenIcon className="h-4 w-4 text-emerald-600 stroke-[2]" />
                          )}
                        </button>
                      );
                    })()}

                    {/* Visualizar */}
                    <button
                      type="button"
                      onClick={() => setModalPlano(d)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white transition-all"
                      style={{ background: "linear-gradient(135deg, #2563eb, #0891b2)" }}
                      title="Visualizar Diário"
                    >
                      <EyeIcon className="h-3.5 w-3.5" />
                      Ver
                    </button>
                  </div>
                </div>
              ))}
          </div>

          {!loadingDiarios && !erro && diariosFiltrados.length > 0 && (
            <p className="text-xs text-gray-400 text-right">
              {diariosFiltrados.length} registro{diariosFiltrados.length !== 1 ? "s" : ""} encontrado
              {diariosFiltrados.length !== 1 ? "s" : ""}.
            </p>
          )}
        </div>
      )}

      {/* ── Modal de Visualização do Diário ──────────────────────────── */}
      {modalPlano && (
        <ModalDiarioSecretaria
          plano={modalPlano}
          podeGerenciarBloqueio={podeGerenciarBloqueio}
          onClose={() => setModalPlano(null)}
          onToggleStatus={(novoStatus) => {
            setDiariosTurno((prev) =>
              prev.map((d) =>
                d.plano_id === modalPlano.plano_id && Number(d.turma_id) === Number(modalPlano.turma_id)
                  ? { ...d, diario_fechado: novoStatus, bloqueado_pela_direcao: novoStatus }
                  : d
              )
            );
            setModalPlano((prev) =>
              prev ? { ...prev, diario_fechado: novoStatus, bloqueado_pela_direcao: novoStatus } : prev
            );
          }}
        />
      )}
    </div>
  );
}
