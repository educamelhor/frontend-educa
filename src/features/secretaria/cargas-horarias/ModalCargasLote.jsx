// src/features/secretaria/cargas-horarias/ModalCargasLote.jsx
// ============================================================================
// Modal Premium Executivo — Cadastrar Cargas Horárias em Lote
// ----------------------------------------------------------------------------
// Fluxo guiado em 3 etapas:
//   Etapa 1 — Seleção inteligente de turmas (com atalhos 1-clique por Série/Ano
//             e opção de copiar matriz de uma turma modelo já configurada)
//   Etapa 2 — Composição ampla da matriz curricular e cargas (zero truncamento,
//             stepper -/+, adição/remoção rápida e totalizador ao vivo)
//   Etapa 3 — Revisão executiva pré-gravação + Comprovante de conclusão
// ============================================================================

import React, { useEffect, useMemo, useState } from "react";
import ReactDOM from "react-dom";
import {
  XMarkIcon,
  Square3Stack3DIcon,
  AcademicCapIcon,
  ClockIcon,
  SparklesIcon,
  TrashIcon,
  PlusIcon,
  MinusIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  DocumentDuplicateIcon,
  CheckIcon,
} from "@heroicons/react/24/solid";
import api from "../../../services/api";

const asId = (v) => (v == null ? "" : String(v));

function extrairSerieRotulo(t) {
  if (t?.serie && String(t.serie).trim()) {
    return String(t.serie).trim().toUpperCase();
  }
  const nome = String(t?.turma ?? t?.nome ?? "").trim().toUpperCase();
  const m = nome.match(/^(\d+[ºª°]?\s*(?:ANO|S[EÉ]RIE|PER[IÍ]ODO|SEGMENTO)|INFANTIL\s+[IVX\d]+|MATERNAL\s*[IVX\d]*)/i);
  if (m) return m[1].replace(/\s+/g, " ").trim().toUpperCase();
  return "GERAL";
}

function getNomeTurma(t) {
  return String(t?.turma ?? t?.nome ?? `Turma #${t?.id}`).trim();
}

export default function ModalCargasLote({
  open = true,
  turno,
  anoLetivo,
  semestre = 1,
  turmas = [],
  onClose,
  onSaved,
}) {
  // ── Controle de Etapas: 1 = Turmas | 2 = Matriz/Cargas | 3 = Revisão/Recibo ──
  const [etapa, setEtapa] = useState(1);

  // ── Etapa 1: Seleção de Turmas + Modelo Opcional ──────────────────────────
  const [turmasSelecionadas, setTurmasSelecionadas] = useState(new Set());
  const [turmaModeloId, setTurmaModeloId] = useState("");
  const [carregandoModelo, setCarregandoModelo] = useState(false);

  // ── Etapa 2: Catálogo de Disciplinas + Linhas da Matriz ───────────────────
  const [qtd, setQtd] = useState(11);
  const [disciplinas, setDisciplinas] = useState([]);
  const [loadingDiscs, setLoadingDiscs] = useState(false);
  const [erro, setErro] = useState("");
  const [selecionadas, setSelecionadas] = useState(() =>
    Array.from({ length: 11 }, () => ({ disciplina_id: "", carga: 2 }))
  );

  // ── Etapa 3: Gravação e Comprovante Executivo ─────────────────────────────
  const [saving, setSaving] = useState(false);
  const [reciboSalvo, setReciboSalvo] = useState(null);

  const escola_id = useMemo(() => localStorage.getItem("escola_id") || 1, []);

  // Reset limpo ao abrir o modal
  useEffect(() => {
    if (!open) return;
    setEtapa(1);
    setTurmasSelecionadas(new Set());
    setTurmaModeloId("");
    setErro("");
    setReciboSalvo(null);
    setQtd(11);
    setSelecionadas(Array.from({ length: 11 }, () => ({ disciplina_id: "", carga: 2 })));
  }, [open, turno, anoLetivo]);

  // Carrega catálogo completo de disciplinas da escola (Regulares + Parte Diversificada / Agrupamentos)
  useEffect(() => {
    if (!open) return;
    let ativo = true;
    async function loadDisciplinas() {
      setLoadingDiscs(true);
      try {
        const { data } = await api.get("/api/disciplinas", {
          params: { escola_id },
        });
        if (!ativo) return;
        const arr = Array.isArray(data) ? data : [];
        const norm = arr
          .filter((d) => !d.mesclada_em)
          .map((d, i) => ({
            ...d,
            id: asId(d.id ?? `disc-${i}`),
            nome: String(d.nome ?? d.disciplina ?? `Disciplina ${i + 1}`).trim(),
          }))
          .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
        setDisciplinas(norm);
      } catch {
        if (ativo) setErro("Não foi possível carregar o catálogo de disciplinas da escola.");
      } finally {
        if (ativo) setLoadingDiscs(false);
      }
    }
    loadDisciplinas();
    return () => {
      ativo = false;
    };
  }, [open, escola_id]);

  // Agrupamento inteligente das turmas por Série/Ano Escolar (ex.: 8º ANO, 9º ANO)
  const gruposPorSerie = useMemo(() => {
    const mapa = new Map();
    for (const t of turmas) {
      const serieKey = extrairSerieRotulo(t);
      if (!mapa.has(serieKey)) mapa.set(serieKey, []);
      mapa.get(serieKey).push(t);
    }
    return Array.from(mapa.entries()).map(([serie, lista]) => ({
      serie,
      turmas: [...lista].sort((a, b) =>
        getNomeTurma(a).localeCompare(getNomeTurma(b), "pt-BR", { numeric: true })
      ),
    }));
  }, [turmas]);

  const seriesSelecionadasDistintas = useMemo(() => {
    const set = new Set();
    for (const t of turmas) {
      if (turmasSelecionadas.has(t.id)) {
        set.add(extrairSerieRotulo(t));
      }
    }
    return Array.from(set);
  }, [turmas, turmasSelecionadas]);

  const toggleTurma = (id) => {
    setTurmasSelecionadas((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleTodas = () => {
    if (turmas.length > 0 && turmasSelecionadas.size === turmas.length) {
      setTurmasSelecionadas(new Set());
    } else {
      setTurmasSelecionadas(new Set(turmas.map((t) => t.id)));
    }
  };

  const selecionarSerieExclusiva = (serieAlvo) => {
    const grupo = gruposPorSerie.find((g) => g.serie === serieAlvo);
    if (!grupo) return;
    const idsGrupo = grupo.turmas.map((t) => t.id);
    const todasDoGrupoMarcadas =
      idsGrupo.length > 0 &&
      idsGrupo.every((id) => turmasSelecionadas.has(id)) &&
      turmasSelecionadas.size === idsGrupo.length;

    if (todasDoGrupoMarcadas) {
      setTurmasSelecionadas(new Set());
    } else {
      setTurmasSelecionadas(new Set(idsGrupo));
    }
  };

  const toggleSerieAditiva = (serieAlvo) => {
    const grupo = gruposPorSerie.find((g) => g.serie === serieAlvo);
    if (!grupo) return;
    const idsGrupo = grupo.turmas.map((t) => t.id);
    const todasMarcadasNoGrupo = idsGrupo.every((id) => turmasSelecionadas.has(id));
    setTurmasSelecionadas((prev) => {
      const next = new Set(prev);
      if (todasMarcadasNoGrupo) {
        idsGrupo.forEach((id) => next.delete(id));
      } else {
        idsGrupo.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  // Copia matriz já cadastrada de uma turma modelo (1 clique)
  const handleAplicarTurmaModelo = async (modeloId) => {
    setTurmaModeloId(modeloId);
    if (!modeloId) return;
    setCarregandoModelo(true);
    setErro("");
    try {
      const { data } = await api.get("/api/cargas-horarias", {
        params: { turma_id: Number(modeloId), semestre },
      });
      const itensModelo = Array.isArray(data?.itens) ? data.itens : [];
      if (itensModelo.length > 0) {
        setQtd(itensModelo.length);
        setSelecionadas(
          itensModelo.map((it) => ({
            disciplina_id: asId(it.disciplina_id),
            carga: Number(it.carga) > 0 ? Number(it.carga) : 2,
          }))
        );
      } else {
        setErro("A turma escolhida como modelo ainda não possui cargas cadastradas.");
      }
    } catch {
      setErro("Não foi possível importar as cargas da turma modelo.");
    } finally {
      setCarregandoModelo(false);
    }
  };

  // Controle de linhas de disciplinas na Etapa 2
  const handleQtdChange = (novaQtd) => {
    if (novaQtd === "") {
      setQtd("");
      return;
    }
    const n = Math.max(1, Math.min(35, Number(novaQtd) || 1));
    setQtd(n);
    setSelecionadas((prev) => {
      const arr = [...prev];
      if (n > arr.length) {
        for (let i = arr.length; i < n; i++) {
          arr.push({ disciplina_id: "", carga: 2 });
        }
      } else if (n < arr.length) {
        arr.splice(n);
      }
      return arr;
    });
  };

  const handleRemoverLinha = (idx) => {
    if (selecionadas.length <= 1) {
      setSelecionadas([{ disciplina_id: "", carga: 2 }]);
      setQtd(1);
      return;
    }
    setSelecionadas((prev) => {
      const novo = [...prev];
      novo.splice(idx, 1);
      return novo;
    });
    setQtd((prev) => Math.max(1, (Number(prev) || 1) - 1));
  };

  const handleSelectDisciplina = (idx, idDisc) => {
    const idStr = asId(idDisc);
    const discObj = disciplinas.find((d) => asId(d.id) === idStr);
    const cargaSugerida =
      Number(discObj?.carga) > 0 ? Number(discObj.carga) : null;

    setSelecionadas((prev) => {
      const arr = [...prev];
      const atual = arr[idx] || { disciplina_id: "", carga: 2 };
      const manterCarga =
        atual.disciplina_id && Number(atual.carga) > 0
          ? atual.carga
          : cargaSugerida || atual.carga || 2;
      arr[idx] = {
        disciplina_id: idStr || "",
        carga: manterCarga,
      };
      return arr;
    });
  };

  const handleCargaChange = (idx, valorCarga) => {
    const val =
      valorCarga === "" ? "" : Math.max(1, Math.min(30, Number(valorCarga) || 1));
    setSelecionadas((prev) => {
      const arr = [...prev];
      const atual = arr[idx] || { disciplina_id: "", carga: 2 };
      arr[idx] = { ...atual, carga: val };
      return arr;
    });
  };

  const linhas = useMemo(() => {
    const n = Math.max(0, Math.min(35, Number(qtd) || 0));
    return Array.from({ length: n }, (_, i) => i);
  }, [qtd]);

  const escolhidasSet = useMemo(
    () =>
      new Set(
        linhas
          .map((i) => asId(selecionadas[i]?.disciplina_id))
          .filter(Boolean)
      ),
    [linhas, selecionadas]
  );

  const linhasPreenchidas = useMemo(() => {
    return linhas
      .map((i) => {
        const it = selecionadas[i];
        if (!it?.disciplina_id) return null;
        const dObj = disciplinas.find((d) => asId(d.id) === asId(it.disciplina_id));
        return {
          idx: i,
          disciplina_id: Number(it.disciplina_id),
          nome: dObj?.nome || `Disciplina #${it.disciplina_id}`,
          tipo: dObj?.tipo || "REGULAR",
          carga: Math.max(1, Number(it.carga) || 1),
        };
      })
      .filter(Boolean);
  }, [linhas, selecionadas, disciplinas]);

  const totalCarga = useMemo(
    () => linhasPreenchidas.reduce((acc, it) => acc + it.carga, 0),
    [linhasPreenchidas]
  );

  const linhasIncompletas = useMemo(() => {
    const totalLinhas = linhas.length;
    return Math.max(0, totalLinhas - linhasPreenchidas.length);
  }, [linhas.length, linhasPreenchidas.length]);

  const turmasMarcadasLista = useMemo(
    () => turmas.filter((t) => turmasSelecionadas.has(t.id)),
    [turmas, turmasSelecionadas]
  );

  const todasMarcadas =
    turmas.length > 0 && turmasSelecionadas.size === turmas.length;

  const handleAvancarParaRevisao = () => {
    if (linhasPreenchidas.length === 0) {
      setErro("Selecione ao menos uma disciplina e informe sua carga semanal.");
      return;
    }
    setErro("");
    setEtapa(3);
  };

  const handleSalvarLote = async () => {
    try {
      setSaving(true);
      setErro("");
      const turma_ids = turmasMarcadasLista.map((t) => t.id);
      const itens = linhasPreenchidas.map((it) => ({
        disciplina_id: it.disciplina_id,
        carga: it.carga,
      }));

      const { data } = await api.post("/api/cargas-horarias/definir-lote", {
        escola_id,
        turma_ids,
        semestre,
        itens,
      });

      setReciboSalvo({
        message: data?.message || "Matriz de cargas horárias aplicada com sucesso!",
        totalTurmas: turma_ids.length,
        nomesTurmas: turmasMarcadasLista.map(getNomeTurma),
        totalDisciplinas: itens.length,
        totalAulas: totalCarga,
      });
      onSaved?.();
    } catch (err) {
      setErro(
        err?.response?.data?.message ||
          "Não foi possível salvar as cargas em lote. Tente novamente."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfigurarOutroLote = () => {
    setReciboSalvo(null);
    setTurmasSelecionadas(new Set());
    setErro("");
    setEtapa(1);
  };

  if (!open) return null;

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-6 bg-slate-900/65 backdrop-blur-sm transition-all animate-fadeIn"
      onClick={() => !saving && onClose()}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ================================================================= */}
        {/* CABEÇALHO EXECUTIVO PREMIUM                                       */}
        {/* ================================================================= */}
        <div className="bg-gradient-to-r from-blue-800 via-indigo-700 to-cyan-800 px-6 py-5 text-white relative overflow-hidden flex-shrink-0">
          <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full translate-x-24 -translate-y-24 blur-3xl pointer-events-none" />

          <div className="flex items-center justify-between gap-4 relative z-10">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-md border border-white/25 shadow-inner flex-shrink-0">
                <Square3Stack3DIcon className="w-7 h-7 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                    Cadastrar Cargas Horárias em Lote
                  </h2>
                  {anoLetivo && (
                    <span className="px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30 text-[11px] font-extrabold uppercase tracking-wider">
                      Ano Letivo {anoLetivo}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-blue-100 mt-1">
                  <span>
                    Turno: <strong className="text-white uppercase">{turno}</strong>
                  </span>
                  <span className="text-blue-300">•</span>
                  <span>
                    Aplique a matriz curricular completa para uma série inteira de uma só vez
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="bg-white/10 hover:bg-white/20 p-2.5 rounded-full transition-all text-white cursor-pointer flex-shrink-0"
              title="Fechar"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>

          {/* Stepper Visual de 3 Etapas */}
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3.5 border-t border-white/15 relative z-10">
            {[
              { n: 1, titulo: "Selecionar Turmas", sub: `${turmasSelecionadas.size} marcada(s)` },
              { n: 2, titulo: "Compor Matriz e Cargas", sub: `${linhasPreenchidas.length} disc. · ${totalCarga}h` },
              { n: 3, titulo: "Revisão e Gravação", sub: reciboSalvo ? "Concluído" : "Confirmação" },
            ].map((s) => {
              const ativa = etapa === s.n;
              const concluida = etapa > s.n || (s.n === 3 && Boolean(reciboSalvo));
              return (
                <div
                  key={s.n}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-2xl border transition-all ${
                    ativa
                      ? "bg-white text-indigo-950 border-white shadow-md"
                      : concluida
                      ? "bg-emerald-500/25 text-white border-emerald-300/40"
                      : "bg-white/10 text-blue-100 border-white/10"
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-extrabold flex-shrink-0 ${
                      ativa
                        ? "bg-indigo-600 text-white"
                        : concluida
                        ? "bg-emerald-400 text-emerald-950"
                        : "bg-white/15 text-white"
                    }`}
                  >
                    {concluida ? "✓" : s.n}
                  </div>
                  <div className="min-w-0 leading-tight">
                    <div className="text-xs font-extrabold truncate">{s.titulo}</div>
                    <div
                      className={`text-[10px] font-semibold truncate ${
                        ativa ? "text-indigo-600" : "text-blue-100/90"
                      }`}
                    >
                      {s.sub}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Banner de Erro */}
        {erro && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm rounded-2xl flex items-center gap-2.5 flex-shrink-0 font-medium">
            <ExclamationTriangleIcon className="w-5 h-5 text-red-500 flex-shrink-0" />
            <span>{erro}</span>
          </div>
        )}

        {/* ================================================================= */}
        {/* ETAPA 1: SELEÇÃO INTELIGENTE DE TURMAS POR SÉRIE                  */}
        {/* ================================================================= */}
        {etapa === 1 && (
          <>
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-slate-50/50">
              {turmas.length === 0 ? (
                <div className="p-10 bg-white rounded-2xl border border-slate-200 text-center text-slate-500 text-sm">
                  Nenhuma turma disponível para o turno <strong>{turno}</strong> neste ano letivo.
                </div>
              ) : (
                <>
                  {/* Barra de Atalhos Rápidos por Série */}
                  <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-2xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                          Seleção Rápida por Série / Ano Escolar
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Clique em uma série para marcar todas as turmas daquela matriz com 1 clique
                        </p>
                      </div>

                      <div className="px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-extrabold">
                        {turmasSelecionadas.size} de {turmas.length} selecionada(s)
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {gruposPorSerie.map((g) => {
                        const qtdMarcadasNoGrupo = g.turmas.filter((t) =>
                          turmasSelecionadas.has(t.id)
                        ).length;
                        const grupoInteiroExclusivo =
                          qtdMarcadasNoGrupo === g.turmas.length &&
                          turmasSelecionadas.size === g.turmas.length;
                        return (
                          <button
                            key={g.serie}
                            type="button"
                            onClick={() => selecionarSerieExclusiva(g.serie)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer flex items-center gap-2 ${
                              grupoInteiroExclusivo
                                ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                                : qtdMarcadasNoGrupo > 0
                                ? "bg-indigo-50 text-indigo-800 border-indigo-300"
                                : "bg-slate-50 text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40"
                            }`}
                          >
                            <span>⚡ Só {g.serie}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] ${
                                grupoInteiroExclusivo
                                  ? "bg-white/20 text-white"
                                  : "bg-white text-slate-600 border border-slate-200"
                              }`}
                            >
                              {g.turmas.length}
                            </span>
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={toggleTodas}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          todasMarcadas
                            ? "bg-slate-800 text-white border-slate-900"
                            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        {todasMarcadas ? "Desmarcar Todas" : `Selecionar Todas (${turmas.length})`}
                      </button>
                    </div>

                    {/* Alerta preventivo caso misture séries distintas (ex.: 8º ANO + 9º ANO) */}
                    {seriesSelecionadasDistintas.length > 1 && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                        <ExclamationTriangleIcon className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                        <span>
                          <strong>Atenção:</strong> você selecionou turmas de séries diferentes (
                          <strong>{seriesSelecionadasDistintas.join(" + ")}</strong>). Só prossiga
                          juntas se ambas possuírem exatamente a mesma quantidade de aulas em todas
                          as disciplinas.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Grade de Cards de Turmas agrupada por Série (sem quebrar texto em 3 linhas!) */}
                  <div className="space-y-4">
                    {gruposPorSerie.map((g) => {
                      const qtdNoGrupo = g.turmas.filter((t) =>
                        turmasSelecionadas.has(t.id)
                      ).length;
                      const todasDoGrupo = qtdNoGrupo === g.turmas.length;
                      return (
                        <div
                          key={g.serie}
                          className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-2xs space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-950">
                                {g.serie}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-400">
                                ({qtdNoGrupo}/{g.turmas.length} selecionadas)
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleSerieAditiva(g.serie)}
                              className="text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                            >
                              {todasDoGrupo ? "Desmarcar série" : "Marcar toda a série"}
                            </button>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                            {g.turmas.map((t) => {
                              const marcada = turmasSelecionadas.has(t.id);
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => toggleTurma(t.id)}
                                  className={`px-3 py-2.5 rounded-xl border-2 font-extrabold text-xs sm:text-sm flex items-center justify-between gap-2 transition-all cursor-pointer select-none ${
                                    marcada
                                      ? "bg-gradient-to-r from-blue-600 to-indigo-600 border-indigo-600 text-white shadow-md shadow-indigo-100"
                                      : "bg-slate-50/70 border-slate-200 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40"
                                  }`}
                                >
                                  <span className="truncate whitespace-nowrap">
                                    {getNomeTurma(t)}
                                  </span>
                                  <span
                                    className={`w-4 h-4 rounded-md flex items-center justify-center flex-shrink-0 border ${
                                      marcada
                                        ? "bg-white text-indigo-700 border-white"
                                        : "bg-white border-slate-300"
                                    }`}
                                  >
                                    {marcada && <CheckIcon className="w-3 h-3 stroke-[3]" />}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Rodapé Etapa 1 */}
            <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3 flex-shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold uppercase tracking-wider transition cursor-pointer"
              >
                Cancelar
              </button>

              <button
                type="button"
                disabled={turmasSelecionadas.size === 0}
                onClick={() => {
                  setErro("");
                  setEtapa(2);
                }}
                className={`px-6 py-2.5 rounded-xl text-white text-xs font-extrabold uppercase tracking-wider transition shadow-md cursor-pointer ${
                  turmasSelecionadas.size > 0
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 shadow-indigo-100"
                    : "bg-slate-300 text-slate-500 cursor-not-allowed shadow-none"
                }`}
              >
                Próximo: Definir Disciplinas ({turmasSelecionadas.size}) →
              </button>
            </div>
          </>
        )}

        {/* ================================================================= */}
        {/* ETAPA 2: COMPOSIÇÃO AMPLA DA MATRIZ CURRICULAR E CARGAS           */}
        {/* ================================================================= */}
        {etapa === 2 && (
          <>
            {/* Faixa Superior de Controle da Matriz */}
            <div className="px-6 py-3.5 bg-gradient-to-r from-slate-50 via-indigo-50/50 to-slate-50 border-b border-slate-200 flex flex-col gap-3 flex-shrink-0">
              {/* Chips das turmas-alvo */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-extrabold text-indigo-950 uppercase tracking-wide">
                    Aplicando em {turmasMarcadasLista.length} turma(s):
                  </span>
                  {turmasMarcadasLista.slice(0, 10).map((t) => (
                    <span
                      key={t.id}
                      className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 font-bold text-[11px] border border-indigo-200"
                    >
                      {getNomeTurma(t)}
                    </span>
                  ))}
                  {turmasMarcadasLista.length > 10 && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-bold text-[11px]">
                      +{turmasMarcadasLista.length - 10} mais
                    </span>
                  )}
                </div>

                {/* Copiar matriz de turma modelo */}
                <div className="flex items-center gap-1.5">
                  <DocumentDuplicateIcon className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                  <select
                    value={turmaModeloId}
                    disabled={carregandoModelo}
                    onChange={(e) => handleAplicarTurmaModelo(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border border-indigo-200 bg-white text-xs font-bold text-indigo-900 outline-none focus:ring-2 focus:ring-indigo-200"
                  >
                    <option value="">Copiar matriz de uma turma modelo (opcional)…</option>
                    {turmas.map((t) => (
                      <option key={t.id} value={t.id}>
                        Copiar de: {getNomeTurma(t)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Controle de Quantidade de Disciplinas + Atalhos */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 bg-indigo-100 text-indigo-700 rounded-lg">
                    <SparklesIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                      Quantas disciplinas por turma?
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Inclua os componentes da Base Comum e da Parte Diversificada / Agrupamentos
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1">
                    {[8, 10, 11, 12, 13].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleQtdChange(preset)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                          Number(qtd) === preset
                            ? "bg-indigo-600 text-white border-indigo-700"
                            : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-xl border border-slate-300 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => handleQtdChange(Math.max(1, (Number(qtd) || 1) - 1))}
                      disabled={Number(qtd) <= 1}
                      className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <MinusIcon className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={35}
                      value={qtd}
                      onChange={(e) => handleQtdChange(e.target.value)}
                      className="w-11 text-center font-extrabold text-sm text-indigo-950 bg-transparent outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleQtdChange(Math.min(35, (Number(qtd) || 0) + 1))}
                      disabled={Number(qtd) >= 35}
                      className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <PlusIcon className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] font-bold text-slate-500 uppercase pr-1">
                      disc.
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Lista Rolável Ampla de Disciplinas e Cargas */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-2.5 flex-1 bg-slate-50/40">
              {loadingDiscs ? (
                <div className="p-10 bg-white border border-slate-200 rounded-2xl text-center text-sm text-slate-500 flex flex-col items-center gap-3">
                  <div className="w-7 h-7 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                  <span>Carregando catálogo de disciplinas…</span>
                </div>
              ) : (
                <>
                  {linhas.map((i) => {
                    const item = selecionadas[i] || { disciplina_id: "", carga: 2 };
                    const valorId = asId(item.disciplina_id);
                    const preenchida = Boolean(valorId);

                    return (
                      <div
                        key={i}
                        className={`p-3 rounded-2xl border transition-all flex flex-col sm:flex-row items-stretch sm:items-center gap-3 ${
                          preenchida
                            ? "bg-white border-indigo-200/90 shadow-2xs"
                            : "bg-white/80 border-slate-200 hover:border-indigo-300"
                        }`}
                      >
                        {/* Ordem */}
                        <div className="flex items-center gap-2 sm:w-24 flex-shrink-0">
                          <span
                            className={`w-7 h-7 rounded-xl font-extrabold flex items-center justify-center text-xs border ${
                              preenchida
                                ? "bg-indigo-600 text-white border-indigo-700"
                                : "bg-slate-100 text-slate-600 border-slate-200"
                            }`}
                          >
                            {i + 1}º
                          </span>
                          <span className="text-xs font-bold text-slate-500 uppercase">
                            Disc.
                          </span>
                        </div>

                        {/* Seletor Amplo de Disciplina (Zero Truncamento) */}
                        <div className="flex-1 min-w-0">
                          <select
                            value={valorId}
                            onChange={(e) => handleSelectDisciplina(i, e.target.value)}
                            className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold outline-none uppercase transition ${
                              preenchida
                                ? "border-indigo-300 bg-indigo-50/25 text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                                : "border-slate-300 bg-white text-slate-600 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                            }`}
                          >
                            <option value="">— Selecione o componente curricular —</option>
                            {disciplinas.map((d) => {
                              const idStr = asId(d.id);
                              const jaUsada = escolhidasSet.has(idStr) && valorId !== idStr;
                              const tagTipo =
                                d.tipo && String(d.tipo).toUpperCase() !== "REGULAR"
                                  ? " • [Parte Diversificada / Agrup.]"
                                  : "";
                              return (
                                <option key={idStr} value={idStr} disabled={jaUsada}>
                                  {d.nome}
                                  {tagTipo}
                                  {jaUsada ? " (já selecionada)" : ""}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        {/* Stepper de Aulas Semanais */}
                        <div className="flex items-center justify-between sm:justify-start gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-xl flex-shrink-0">
                          <span className="text-[11px] font-bold text-slate-500 uppercase mr-1">
                            Carga:
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCargaChange(i, Math.max(1, (Number(item.carga) || 1) - 1))
                            }
                            className="w-6 h-6 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                          >
                            <MinusIcon className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={item.carga ?? ""}
                            onChange={(e) => handleCargaChange(i, e.target.value)}
                            className="w-12 px-1 py-0.5 text-center font-black text-indigo-950 bg-white border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-400"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleCargaChange(i, Math.min(30, (Number(item.carga) || 0) + 1))
                            }
                            className="w-6 h-6 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                          >
                            <PlusIcon className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-bold text-slate-600 ml-0.5">
                            aulas
                          </span>
                        </div>

                        {/* Remover Linha */}
                        <button
                          type="button"
                          onClick={() => handleRemoverLinha(i)}
                          title="Remover linha"
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition cursor-pointer flex-shrink-0 self-end sm:self-center"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}

                  {/* Botão Pontilhado + Adicionar Disciplina */}
                  <button
                    type="button"
                    onClick={() => handleQtdChange(Math.min(35, (Number(qtd) || 0) + 1))}
                    disabled={Number(qtd) >= 35}
                    className="w-full py-3 px-4 rounded-2xl border-2 border-dashed border-indigo-200 hover:border-indigo-400 hover:bg-indigo-50/50 text-indigo-700 text-xs font-extrabold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
                  >
                    <PlusIcon className="w-4 h-4" />
                    <span>Adicionar mais uma disciplina</span>
                  </button>
                </>
              )}
            </div>

            {/* Rodapé Etapa 2 com Totalizador Executivo */}
            <div className="px-6 py-4 bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 flex-shrink-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs uppercase font-extrabold tracking-wider text-slate-500">
                  Total por Turma:
                </span>
                <div
                  className={`px-3.5 py-1.5 rounded-xl border font-extrabold text-sm flex items-center gap-2 ${
                    totalCarga === 30
                      ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                      : totalCarga > 0
                      ? "bg-indigo-50 text-indigo-900 border-indigo-200"
                      : "bg-slate-100 text-slate-500 border-slate-200"
                  }`}
                >
                  <ClockIcon className="w-4 h-4" />
                  <span>
                    {totalCarga} {totalCarga === 1 ? "aula semanal" : "aulas semanais"}
                  </span>
                </div>
                {linhasIncompletas > 0 && (
                  <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                    {linhasIncompletas} linha(s) em branco serão ignoradas
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2.5 justify-end">
                <button
                  type="button"
                  onClick={() => setEtapa(1)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold uppercase tracking-wider transition cursor-pointer"
                >
                  ← Voltar às Turmas
                </button>
                <button
                  type="button"
                  disabled={linhasPreenchidas.length === 0}
                  onClick={handleAvancarParaRevisao}
                  className={`px-6 py-2.5 rounded-xl text-white text-xs font-extrabold uppercase tracking-wider transition shadow-md cursor-pointer ${
                    linhasPreenchidas.length > 0
                      ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-emerald-100"
                      : "bg-slate-300 text-slate-500 cursor-not-allowed shadow-none"
                  }`}
                >
                  Revisar Lote ({turmasMarcadasLista.length} Turmas) →
                </button>
              </div>
            </div>
          </>
        )}

        {/* ================================================================= */}
        {/* ETAPA 3: REVISÃO EXECUTIVA & COMPROVANTE DE GRAVAÇÃO              */}
        {/* ================================================================= */}
        {etapa === 3 && (
          <>
            {!reciboSalvo ? (
              <>
                <div className="p-6 overflow-y-auto space-y-4 flex-1 bg-slate-50/50">
                  {/* Cards de Resumo Executivo */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                        Turmas Selecionadas
                      </span>
                      <span className="text-xl font-black text-indigo-900">
                        {turmasMarcadasLista.length} turma(s)
                      </span>
                      <span className="text-xs text-slate-500 block mt-0.5">
                        Turno {turno} {anoLetivo ? `· ${anoLetivo}` : ""}
                      </span>
                    </div>

                    <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                        Componentes na Matriz
                      </span>
                      <span className="text-xl font-black text-slate-800">
                        {linhasPreenchidas.length} disciplinas
                      </span>
                      <span className="text-xs text-slate-500 block mt-0.5">
                        Aplicadas igualmente ao lote
                      </span>
                    </div>

                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 shadow-2xs">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block">
                        Carga Semanal por Turma
                      </span>
                      <span className="text-xl font-black text-emerald-800">
                        {totalCarga} aulas/semana
                      </span>
                      <span className="text-xs text-emerald-700 font-semibold block mt-0.5">
                        {totalCarga === 30 ? "✓ Matriz 30h fechada" : "Total configurado"}
                      </span>
                    </div>
                  </div>

                  {/* Turmas que receberão a matriz */}
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Turmas que receberão esta Matriz Curricular:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {turmasMarcadasLista.map((t) => (
                        <span
                          key={t.id}
                          className="px-3 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 font-extrabold text-xs"
                        >
                          {getNomeTurma(t)}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Tabela Executiva das Disciplinas Configuradas */}
                  <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Resumo dos Componentes e Cargas Semanais:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                      {linhasPreenchidas.map((it, idx) => (
                        <div
                          key={it.disciplina_id}
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-5 h-5 rounded-md bg-indigo-100 text-indigo-800 font-extrabold flex items-center justify-center text-[10px] flex-shrink-0">
                              {idx + 1}
                            </span>
                            <span className="font-bold text-slate-800 truncate">
                              {it.nome}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-extrabold text-indigo-700 flex-shrink-0 ml-2">
                            {it.carga}h
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Rodapé Confirmação */}
                <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3 flex-shrink-0">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setEtapa(2)}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold uppercase tracking-wider transition cursor-pointer"
                  >
                    ← Ajustar Disciplinas
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSalvarLote}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-extrabold uppercase tracking-wider shadow-md cursor-pointer flex items-center gap-2"
                  >
                    {saving ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Gravando Matriz em Lote…</span>
                      </>
                    ) : (
                      <>
                        <CheckCircleIcon className="w-4 h-4" />
                        <span>
                          Confirmar e Salvar para {turmasMarcadasLista.length} Turma(s)
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </>
            ) : (
              /* Comprovante Executivo Pós-Gravação */
              <div className="p-8 text-center space-y-5 flex-1 flex flex-col items-center justify-center bg-gradient-to-b from-emerald-50/50 to-white">
                <div className="w-16 h-16 rounded-3xl bg-emerald-100 border border-emerald-200 text-emerald-600 flex items-center justify-center shadow-sm">
                  <CheckCircleIcon className="w-10 h-10" />
                </div>

                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-700">
                    Matriz Curricular Gravada com Sucesso
                  </span>
                  <h3 className="text-2xl font-black text-slate-900 mt-1">
                    {reciboSalvo.totalTurmas} Turma(s) Configurada(s) com{" "}
                    {reciboSalvo.totalAulas}h Semanais!
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {reciboSalvo.totalDisciplinas} componentes curriculares vinculados em cada turma selecionada.
                  </p>
                </div>

                <div className="flex flex-wrap justify-center gap-1.5 max-w-xl">
                  {reciboSalvo.nomesTurmas.map((n) => (
                    <span
                      key={n}
                      className="px-3 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-800 font-bold text-xs shadow-2xs"
                    >
                      ✓ {n}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
                  <button
                    type="button"
                    onClick={handleConfigurarOutroLote}
                    className="px-5 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-extrabold uppercase tracking-wider cursor-pointer"
                  >
                    + Configurar Outra Série deste Turno
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold uppercase tracking-wider shadow-md cursor-pointer"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
