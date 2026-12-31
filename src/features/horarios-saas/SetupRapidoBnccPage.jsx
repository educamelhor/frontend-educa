// src/features/horarios-saas/SetupRapidoBnccPage.jsx
// ============================================================================
// EDUCA HORÁRIOS — Assistente Express de Estrutura BNCC (< 3 Minutos)
// Cria em 1 clique: Etapas, Disciplinas BNCC, Turmas A..Z, Cargas Horárias
// e Professores / Vagas Genéricas (Prof_1..Prof_N ou colados do Excel, sem CPF)
// ============================================================================

import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import CleanIntInput from "../../components/ui/CleanIntInput";
import { instalarInterceptorAntiRateioHorarios } from "./horariosAntiAbuseGuard";
import { garantirPortalModalProtecaoHorarios } from "./ModalProtecaoLicencaHorarios";

const TURNO_LABELS = {
  matutino: "Matutino",
  vespertino: "Vespertino",
  noturno: "Noturno",
  integral: "Integral",
};

const DISCIPLINAS_PADRAO_BNCC = [
  { codigo_canonico: "LGG_LP", nome: "Língua Portuguesa", abreviatura: "PORT", carga_fund1: 5, carga_fund2: 5, carga_medio: 4, opcional: false },
  { codigo_canonico: "MAT_MAT", nome: "Matemática", abreviatura: "MAT", carga_fund1: 5, carga_fund2: 5, carga_medio: 4, opcional: false },
  { codigo_canonico: "CNT_CIE", nome: "Ciências", abreviatura: "CIÊN", carga_fund1: 3, carga_fund2: 4, carga_medio: 0, opcional: false },
  { codigo_canonico: "CHS_HIS", nome: "História", abreviatura: "HIST", carga_fund1: 2, carga_fund2: 3, carga_medio: 2, opcional: false },
  { codigo_canonico: "CHS_GEO", nome: "Geografia", abreviatura: "GEO", carga_fund1: 2, carga_fund2: 3, carga_medio: 2, opcional: false },
  { codigo_canonico: "LGG_ING", nome: "Língua Inglesa", abreviatura: "ING", carga_fund1: 1, carga_fund2: 2, carga_medio: 2, opcional: false },
  { codigo_canonico: "LGG_ART", nome: "Arte", abreviatura: "ART", carga_fund1: 2, carga_fund2: 2, carga_medio: 1, opcional: false },
  { codigo_canonico: "LGG_EDF", nome: "Educação Física", abreviatura: "ED.F", carga_fund1: 2, carga_fund2: 2, carga_medio: 2, opcional: false },
  { codigo_canonico: "CNT_BIO", nome: "Biologia", abreviatura: "BIO", carga_fund1: 0, carga_fund2: 0, carga_medio: 2, opcional: false },
  { codigo_canonico: "CNT_FIS", nome: "Física", abreviatura: "FÍS", carga_fund1: 0, carga_fund2: 0, carga_medio: 2, opcional: false },
  { codigo_canonico: "CNT_QUI", nome: "Química", abreviatura: "QUÍ", carga_fund1: 0, carga_fund2: 0, carga_medio: 2, opcional: false },
  { codigo_canonico: "CHS_FIL", nome: "Filosofia", abreviatura: "FIL", carga_fund1: 0, carga_fund2: 0, carga_medio: 1, opcional: false },
  { codigo_canonico: "CHS_SOC", nome: "Sociologia", abreviatura: "SOC", carga_fund1: 0, carga_fund2: 0, carga_medio: 1, opcional: false },
  { codigo_canonico: "LGG_RED", nome: "Redação", abreviatura: "RED", carga_fund1: 0, carga_fund2: 1, carga_medio: 2, opcional: true },
  { codigo_canonico: "PV_VIDA", nome: "Projeto de Vida", abreviatura: "P.VID", carga_fund1: 0, carga_fund2: 0, carga_medio: 1, opcional: true },
];

const SERIES_INICIAIS = [
  { segmento: "FUND_II", serie: "6º ANO", turno: "Matutino", qtd_turmas: 2 },
  { segmento: "FUND_II", serie: "7º ANO", turno: "Matutino", qtd_turmas: 2 },
  { segmento: "FUND_II", serie: "8º ANO", turno: "Matutino", qtd_turmas: 2 },
  { segmento: "FUND_II", serie: "9º ANO", turno: "Matutino", qtd_turmas: 2 },
  { segmento: "MEDIO", serie: "1ª SÉRIE", turno: "Matutino", qtd_turmas: 0 },
  { segmento: "MEDIO", serie: "2ª SÉRIE", turno: "Matutino", qtd_turmas: 0 },
  { segmento: "MEDIO", serie: "3ª SÉRIE", turno: "Matutino", qtd_turmas: 0 },
];

export default function SetupRapidoBnccPage() {
  const navigate = useNavigate();
  const anoDefault = new Date().getMonth() >= 9 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  const isStandalone =
    typeof window !== "undefined" &&
    localStorage.getItem("modo_contratacao") === "HORARIOS_STANDALONE";

  const [anoLetivo, setAnoLetivo] = useState(anoDefault);
  const [turnos, setTurnos] = useState(["matutino"]);
  const [periodos, setPeriodos] = useState({ matutino: 6, vespertino: 6, noturno: 5, integral: 8 });
  const [series, setSeries] = useState(SERIES_INICIAIS);
  const [disciplinas, setDisciplinas] = useState(DISCIPLINAS_PADRAO_BNCC);
  const [overridesDisciplina, setOverridesDisciplina] = useState({});
  const [substituirBaseAno, setSubstituirBaseAno] = useState(false);
  const [resumoBaseExistente, setResumoBaseExistente] = useState({
    carregando: true,
    totalTurmas: 0,
    turnosComTurmas: [], // [{ turnoKey: 'matutino', label: 'Matutino', qtd: 18 }]
  });
  const [textoProfessores, setTextoProfessores] = useState("");
  const [gerarVagasAuto, setGerarVagasAuto] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    instalarInterceptorAntiRateioHorarios(api);
    garantirPortalModalProtecaoHorarios();
  }, []);

  // Detecta automaticamente se a escola já possui turmas/turnos montados no ano letivo:
  // - Se já houver turmas (ex.: Matutino pronto), DESMARCA `substituirBaseAno` por padrão
  //   e já pré-seleciona o próximo turno livre (ex.: Vespertino) para evitar apagar o turno pronto!
  useEffect(() => {
    let cancelado = false;
    async function checarBaseExistente() {
      setResumoBaseExistente((prev) => ({ ...prev, carregando: true }));
      try {
        const { data } = await api.get("/api/turmas", { params: { ano: anoLetivo } });
        if (cancelado) return;
        const lista = Array.isArray(data)
          ? data
          : Array.isArray(data?.turmas)
          ? data.turmas
          : [];

        const contagemTurno = {};
        for (const t of lista) {
          const k = String(t?.turno || "").trim().toLowerCase();
          if (k) contagemTurno[k] = (contagemTurno[k] || 0) + 1;
        }

        const ordemTurnos = ["matutino", "vespertino", "noturno", "integral"];
        const turnosComTurmas = ordemTurnos
          .filter((k) => contagemTurno[k] > 0)
          .map((k) => ({
            turnoKey: k,
            label: TURNO_LABELS[k] || k,
            qtd: contagemTurno[k],
          }));

        setResumoBaseExistente({
          carregando: false,
          totalTurmas: lista.length,
          turnosComTurmas,
        });

        if (lista.length > 0) {
          // Proteção crítica: NUNCA vir marcado para apagar quando já existem turmas no ano!
          setSubstituirBaseAno(false);

          // Pré-seleciona automaticamente o próximo turno ainda vazio (ex.: Matutino pronto -> sugere Vespertino)
          const proximoTurnoLivre =
            ordemTurnos.find((k) => !contagemTurno[k]) || null;
          if (proximoTurnoLivre) {
            const labelProx = TURNO_LABELS[proximoTurnoLivre] || "Vespertino";
            setTurnos([proximoTurnoLivre]);
            setSeries((prev) => prev.map((s) => ({ ...s, turno: labelProx })));
          }
        } else {
          setSubstituirBaseAno(false);
        }
      } catch {
        if (!cancelado) {
          setResumoBaseExistente({
            carregando: false,
            totalTurmas: 0,
            turnosComTurmas: [],
          });
          setSubstituirBaseAno(false);
        }
      }
    }
    checarBaseExistente();
    return () => {
      cancelado = true;
    };
  }, [anoLetivo]);

  // Contagem viva por segmento (6º ao 9º vs 1ª à 3ª Série) para auto-seleção inteligente das disciplinas BNCC
  const { qtdFund2, qtdMedio, temFund2, temMedio } = useMemo(() => {
    let f2 = 0;
    let med = 0;
    for (const s of series) {
      const q = Number(s.qtd_turmas) || 0;
      if (s.segmento === "MEDIO") med += q;
      else f2 += q;
    }
    return {
      qtdFund2: f2,
      qtdMedio: med,
      temFund2: f2 > 0,
      temMedio: med > 0,
    };
  }, [series]);

  const isDisciplinaAtiva = (d) => {
    if (Object.prototype.hasOwnProperty.call(overridesDisciplina, d.codigo_canonico)) {
      return Boolean(overridesDisciplina[d.codigo_canonico]);
    }
    if (d.opcional) return false;
    if (temFund2 && !temMedio) return Number(d.carga_fund2 || 0) > 0;
    if (!temFund2 && temMedio) return Number(d.carga_medio || 0) > 0;
    return Number(d.carga_fund2 || 0) > 0 || Number(d.carga_medio || 0) > 0;
  };

  const toggleTurno = (t) => {
    setTurnos((prev) => {
      const prox = prev.includes(t)
        ? prev.length > 1
          ? prev.filter((x) => x !== t)
          : prev
        : [...prev, t];

      // Sincroniza imediatamente o turno das séries no Passo 2 para nunca deixar série presa em turno desmarcado!
      const turnoPadraoLabel = TURNO_LABELS[prox[0]] || "Matutino";
      setSeries((seriesAntigas) =>
        seriesAntigas.map((s) => {
          const sLow = String(s.turno || "").toLowerCase();
          if (prox.length === 1 || !prox.includes(sLow)) {
            return { ...s, turno: turnoPadraoLabel };
          }
          return s;
        })
      );

      return prox;
    });
  };

  const parseLinhasProfessores = () => {
    const linhas = String(textoProfessores || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const out = [];
    for (const linha of linhas) {
      const partes = linha.split(/\t|;|,|\|/).map((p) => p.trim());
      if (!partes[0]) continue;
      out.push({
        nome: partes[0],
        disciplina_nome: partes[1] || "",
        turno: partes[2] || (turnos[0] ? turnos[0][0].toUpperCase() + turnos[0].slice(1) : "Matutino"),
        aulas: Number(partes[3]) || 16,
      });
    }
    return out;
  };

  const handleExecutarSetup = async () => {
    setErro("");
    const totalTurmas = series.reduce((acc, s) => acc + (Number(s.qtd_turmas) || 0), 0);
    if (totalTurmas === 0) {
      setErro("Defina ao menos 1 turma em alguma série/ano antes de gerar a estrutura.");
      return;
    }

    const discsAtivas = disciplinas
      .filter((d) => isDisciplinaAtiva(d))
      .map((d) => ({ ...d, ativa: true }));
    let profs = parseLinhasProfessores();

    // Garante que nenhuma série seja enviada em um turno que não está marcado no Passo 1
    const turnoFallbackLabel = TURNO_LABELS[turnos[0]] || "Matutino";
    const seriesNormalizadas = series.map((s) => {
      const sLow = String(s.turno || "").toLowerCase();
      return turnos.includes(sLow) ? s : { ...s, turno: turnoFallbackLabel };
    });

    // Se marcou gerar vagas automáticas e não digitou lista manual, deixa o backend dimensionar automaticamente PROF_<DISC>_1..N com folga ideal para fechar 100%!
    const periodosAjustados = { ...periodos };
    for (const t of turnos) {
      const tLow = String(t).toLowerCase();
      let maxCargaTurmaNoTurno = 0;
      for (const s of seriesNormalizadas) {
        if (Number(s.qtd_turmas) <= 0 || String(s.turno || "").toLowerCase() !== tLow) continue;
        const somaCargaSerie = discsAtivas.reduce((acc, d) => {
          const c =
            s.segmento === "FUND_I"
              ? Number(d.carga_fund1 || 0)
              : s.segmento === "MEDIO"
              ? Number(d.carga_medio || 0)
              : Number(d.carga_fund2 || 0);
          return acc + (c > 0 ? c : 0);
        }, 0);
        if (somaCargaSerie > maxCargaTurmaNoTurno) maxCargaTurmaNoTurno = somaCargaSerie;
      }
      const minPeriodosDiaNecessarios = Math.ceil(maxCargaTurmaNoTurno / 5);
      if (minPeriodosDiaNecessarios > (Number(periodosAjustados[tLow]) || 5)) {
        periodosAjustados[tLow] = minPeriodosDiaNecessarios;
      }
    }

    if (isStandalone && substituirBaseAno && resumoBaseExistente.totalTurmas > 0) {
      const descTurnos = resumoBaseExistente.turnosComTurmas
        .map((t) => `${t.label.toUpperCase()} (${t.qtd} turmas)`)
        .join(", ");
      const confirmouApagar = window.confirm(
        `⚠️ ATENÇÃO — EXCLUSÃO DE TURNOS JÁ MONTADOS EM ${anoLetivo}!\n\n` +
          `Sua escola já possui ${resumoBaseExistente.totalTurmas} turma(s) estruturada(s) em ${descTurnos || anoLetivo}.\n\n` +
          `Como você marcou a opção de SUBSTITUIR/LIMPAR a base, TODAS as turmas e grades já geradas em ${anoLetivo} serão APAGADAS.\n\n` +
          `• Para MANTER os turnos atuais e apenas ACRESCENTAR o novo turno, clique em CANCELAR.\n` +
          `• Clique em OK apenas se quiser realmente apagar tudo e recomeçar do zero.`
      );
      if (!confirmouApagar) {
        setSubstituirBaseAno(false);
        return;
      }
    }

    setSalvando(true);
    try {
      const { data } = await api.post("/api/horarios-assinatura/setup-rapido-bncc", {
        ano_letivo: anoLetivo,
        turnos,
        periodos_por_turno: periodosAjustados,
        series_turmas: seriesNormalizadas,
        disciplinas: discsAtivas,
        professores: profs,
        auto_modular: gerarVagasAuto || profs.length > 0,
        substituir_base_ano: Boolean(isStandalone && substituirBaseAno),
      });
      setResultado(data?.resumo || {});
    } catch (err) {
      setErro(err?.response?.data?.message || "Erro ao criar estrutura rápida BNCC.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="p-6 bg-slate-50 min-h-screen">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="bg-gradient-to-r from-indigo-900 via-blue-900 to-indigo-800 text-white p-6 rounded-3xl shadow-lg flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
              ⚡ ASSISTENTE EXPRESS BNCC (OPCIONAL • 1 CLIQUE)
            </span>
            <h1 className="text-2xl font-extrabold mt-1">
              Monte toda a base da escola em 2 minutos
            </h1>
            <p className="text-xs text-blue-100/90 mt-1">
              Cria automaticamente Etapas, Disciplinas BNCC, Turmas (A, B, C...), Cargas Horárias e Professores/Vagas sem exigir CPF.
            </p>
          </div>
          <div className="flex items-center gap-2 bg-white/10 px-4 py-2 rounded-2xl border border-white/20">
            <span className="text-xs font-bold">Ano Letivo:</span>
            <select
              value={anoLetivo}
              onChange={(e) => setAnoLetivo(Number(e.target.value))}
              className="bg-white text-slate-900 font-extrabold text-sm px-3 py-1 rounded-xl outline-none"
            >
              {[new Date().getFullYear(), new Date().getFullYear() + 1].map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>

        {erro && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold">
            {erro}
          </div>
        )}

        {!resultado && resumoBaseExistente.totalTurmas > 0 && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div className="space-y-0.5">
              <div className="font-extrabold text-sm text-emerald-900">
                🛡️ Modo Seguro Ativo — Acrescentar Novo Turno (Preservando Turnos Já Montados)
              </div>
              <div className="text-emerald-800">
                Detectamos{" "}
                <strong>
                  {resumoBaseExistente.turnosComTurmas
                    .map((t) => `${t.label} (${t.qtd} turmas)`)
                    .join(" + ")}
                </strong>{" "}
                já estruturado(s) em <strong>{anoLetivo}</strong>. Suas turmas, professores e horários já gerados serão{" "}
                <strong>100% mantidos</strong>, acrescentando apenas o novo turno selecionado abaixo.
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-700 text-white font-extrabold text-[11px]">
              ✓ {resumoBaseExistente.totalTurmas} turmas protegidas
            </span>
          </div>
        )}

        {resultado ? (
          <div className="bg-white p-8 rounded-3xl border border-emerald-200 shadow-lg text-center space-y-4">
            <div className="text-4xl">✅</div>
            <h2 className="text-2xl font-extrabold text-slate-900">
              Estrutura Escolar {resultado.ano_letivo} Pronta e Pré-Modulada!
            </h2>
            <p className="text-sm text-slate-600 max-w-lg mx-auto">
              Criamos <strong>{resultado.disciplinas_criadas}</strong> disciplinas,{" "}
              <strong>{resultado.turmas_criadas}</strong> turmas com{" "}
              <strong>{resultado.cargas_aplicadas}</strong> cargas curriculares,{" "}
              <strong>{resultado.professores_criados}</strong> professores/vagas dimensionadas e{" "}
              <strong>{resultado.modulacoes_aplicadas || 0}</strong> alocações já pré-moduladas nas turmas.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-3">
              <button
                type="button"
                onClick={() => navigate("/secretaria/horarios")}
                className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-md cursor-pointer"
              >
                ⚡ Ir Direto para Gerar Meu Horário Agora →
              </button>
              <button
                type="button"
                onClick={() => navigate("/secretaria/modulacao")}
                className="px-6 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm cursor-pointer"
              >
                Revisar Modulação (Opcional)
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Passo 1: Turnos e Aulas por Dia */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
              <h2 className="text-base font-extrabold text-slate-900">
                1. Turnos de Funcionamento & Aulas por Dia
              </h2>
              <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { id: "matutino", label: "☀️ Matutino" },
                  { id: "vespertino", label: "🌤️ Vespertino" },
                  { id: "noturno", label: "🌙 Noturno" },
                  { id: "integral", label: "🏫 Integral" },
                ].map((t) => {
                  const ativo = turnos.includes(t.id);
                  return (
                    <div
                      key={t.id}
                      className={`p-3.5 rounded-2xl border transition ${
                        ativo ? "bg-indigo-50 border-indigo-400" : "bg-slate-50 border-slate-200 opacity-70"
                      }`}
                    >
                      <label className="flex items-center justify-between cursor-pointer font-bold text-sm text-slate-800">
                        <span>{t.label}</span>
                        <input
                          type="checkbox"
                          checked={ativo}
                          onChange={() => toggleTurno(t.id)}
                          className="w-4 h-4"
                        />
                      </label>
                      {ativo && (
                        <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                          <span>Aulas/dia:</span>
                          <CleanIntInput
                            min={3}
                            max={12}
                            fallback={6}
                            value={periodos[t.id]}
                            onChangeValue={(num) =>
                              setPeriodos({ ...periodos, [t.id]: num })
                            }
                            className="w-16 px-2 py-1 rounded-lg border border-indigo-300 bg-white font-extrabold text-center text-indigo-800 outline-none focus:border-indigo-600"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Passo 2: Quantidade de Turmas por Série */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900">
                  2. Quantas turmas sua escola possui em cada série? (Gera A, B, C... automaticamente)
                </h2>
                <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full">
                  Total: {series.reduce((a, b) => a + (Number(b.qtd_turmas) || 0), 0)} turmas
                </span>
              </div>
              <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                {series.map((s, idx) => (
                  <div
                    key={s.serie}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                      s.qtd_turmas > 0 ? "bg-emerald-50/50 border-emerald-300" : "bg-slate-50 border-slate-200"
                    }`}
                  >
                    <div>
                      <div className="font-extrabold text-xs text-slate-800">{s.serie}</div>
                      {turnos.length === 1 ? (
                        <div className="mt-1 inline-block text-[11px] bg-indigo-50 border border-indigo-200 rounded px-2 py-0.5 font-extrabold text-indigo-700">
                          {TURNO_LABELS[turnos[0]] || "Matutino"}
                        </div>
                      ) : (
                        <select
                          value={
                            turnos.includes(String(s.turno || "").toLowerCase())
                              ? s.turno
                              : TURNO_LABELS[turnos[0]] || "Matutino"
                          }
                          onChange={(e) => {
                            const next = [...series];
                            next[idx] = { ...s, turno: e.target.value };
                            setSeries(next);
                          }}
                          className="mt-1 text-[11px] bg-white border border-slate-200 rounded px-1.5 py-0.5 font-semibold text-slate-600"
                        >
                          {turnos.map((tId) => {
                            const lbl = TURNO_LABELS[tId] || tId;
                            return (
                              <option key={tId} value={lbl}>
                                {lbl}
                              </option>
                            );
                          })}
                        </select>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">Qtd:</span>
                      <CleanIntInput
                        min={0}
                        max={20}
                        fallback={0}
                        value={s.qtd_turmas}
                        onChangeValue={(num) => {
                          const next = [...series];
                          next[idx] = { ...s, qtd_turmas: num };
                          setSeries(next);
                        }}
                        className="w-14 px-2 py-1 rounded-xl border border-slate-300 bg-white text-center font-extrabold text-sm text-slate-900 outline-none focus:border-indigo-600"
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 pt-1">
                💡 Possui também aulas de especialistas (ex.: Educação Física, Inglês ou Arte) em turmas do 1º ao 5º Ano? Você poderá adicioná-las livremente depois em <strong>Cadastros da Base → Turmas</strong>.
              </p>
            </div>

            {/* Passo 3: Matriz Curricular BNCC Auto-Inteligente por Segmento */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900">
                  3. Matriz Curricular Base BNCC (Aulas semanais por turma — editável)
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                    {temFund2 && !temMedio
                      ? `✨ Auto-selecionado: Ensino Fundamental II (${qtdFund2} turmas)`
                      : !temFund2 && temMedio
                      ? `✨ Auto-selecionado: Ensino Médio (${qtdMedio} turmas)`
                      : temFund2 && temMedio
                      ? `✨ Auto-selecionado: Fund. II (${qtdFund2}t) + Ensino Médio (${qtdMedio}t)`
                      : "✨ Selecione as turmas acima para auto-ajustar a matriz"}
                  </span>
                  {Object.keys(overridesDisciplina).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setOverridesDisciplina({})}
                      className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                    >
                      ↺ Restaurar seleção automática
                    </button>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="p-2 text-left">Usar</th>
                      <th className="p-2 text-left">Disciplina</th>
                      <th className="p-2 text-center">Sigla</th>
                      <th
                        className={`p-2 text-center ${
                          !temFund2 && temMedio ? "opacity-40" : ""
                        }`}
                      >
                        Aulas Fund. II (6º ao 9º)
                      </th>
                      <th
                        className={`p-2 text-center ${
                          temFund2 && !temMedio ? "opacity-40" : ""
                        }`}
                      >
                        Aulas Ensino Médio (1ª à 3ª)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {disciplinas.map((d, idx) => {
                      const ativa = isDisciplinaAtiva(d);
                      return (
                        <tr
                          key={d.codigo_canonico}
                          className={`border-b border-slate-100 transition ${
                            ativa ? "bg-white" : "bg-slate-50/70 opacity-55"
                          }`}
                        >
                          <td className="p-2">
                            <input
                              type="checkbox"
                              checked={ativa}
                              onChange={(e) => {
                                setOverridesDisciplina((prev) => ({
                                  ...prev,
                                  [d.codigo_canonico]: e.target.checked,
                                }));
                              }}
                            />
                          </td>
                          <td className="p-2 font-bold text-slate-800">
                            {d.nome}
                            {!ativa && !d.opcional && (
                              <span className="ml-2 text-[10px] font-semibold text-slate-400">
                                ({temFund2 && !temMedio ? "Ensino Médio" : "Fundamental II"})
                              </span>
                            )}
                          </td>
                          <td className="p-2 text-center font-mono text-slate-500">{d.abreviatura}</td>
                          {["carga_fund2", "carga_medio"].map((campo) => {
                            const colInativaSegmento =
                              (campo === "carga_fund2" && !temFund2 && temMedio) ||
                              (campo === "carga_medio" && temFund2 && !temMedio);
                            return (
                              <td
                                key={campo}
                                className={`p-2 text-center ${colInativaSegmento ? "opacity-40" : ""}`}
                              >
                                <CleanIntInput
                                  min={0}
                                  max={15}
                                  fallback={0}
                                  disabled={!ativa}
                                  value={d[campo]}
                                  onChangeValue={(num) => {
                                    const next = [...disciplinas];
                                    next[idx] = { ...d, [campo]: num };
                                    setDisciplinas(next);
                                  }}
                                  className="w-14 px-1.5 py-1 border rounded-lg text-center font-bold outline-none focus:border-indigo-600 disabled:opacity-45"
                                />
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Passo 4: Professores Rápidos ou Vagas Prof_1 */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <h2 className="text-base font-extrabold text-slate-900">
                4. Professores Iniciais (Sem precisar de CPF!)
              </h2>
              <label className="flex items-center gap-2 text-xs font-bold text-indigo-800 bg-indigo-50 p-3 rounded-xl border border-indigo-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gerarVagasAuto}
                  onChange={(e) => setGerarVagasAuto(e.target.checked)}
                />
                <span>
                  Gerar automaticamente vagas genéricas (ex.: <strong>Prof_PORT_1, Prof_MAT_2</strong>) caso eu ainda não queira digitar os nomes dos professores agora
                </span>
              </label>

              <p className="text-xs text-slate-500">
                Ou cole direto do Excel (1 professor por linha: <code>Nome ; Disciplina ; Turno ; Aulas</code>):
              </p>
              <textarea
                rows={4}
                placeholder={"Exemplo opcional:\nCarlos ; Matemática ; Matutino ; 20\nProf_2 ; Língua Portuguesa ; Matutino ; 15"}
                value={textoProfessores}
                onChange={(e) => setTextoProfessores(e.target.value)}
                className="w-full p-3 rounded-2xl border border-slate-300 text-xs font-mono outline-none focus:border-indigo-500"
              />
            </div>

            {isStandalone && resumoBaseExistente.totalTurmas > 0 && (
              <label
                className={`flex items-start gap-2.5 p-4 rounded-2xl border text-xs cursor-pointer transition ${
                  substituirBaseAno
                    ? "bg-rose-50 border-rose-300 text-rose-950"
                    : "bg-slate-100 border-slate-200 text-slate-700"
                }`}
              >
                <input
                  type="checkbox"
                  checked={substituirBaseAno}
                  onChange={(e) => {
                    const querApagar = e.target.checked;
                    if (querApagar) {
                      const desc = resumoBaseExistente.turnosComTurmas
                        .map((t) => `${t.label} (${t.qtd} turmas)`)
                        .join(", ");
                      const ok = window.confirm(
                        `⚠️ Tem certeza que deseja marcar a exclusão de ${desc}?\n\n` +
                          `Deixe DESMARCADO para apenas acrescentar um novo turno (ex.: Vespertino) mantendo o que já está pronto!`
                      );
                      if (!ok) return;
                    }
                    setSubstituirBaseAno(querApagar);
                  }}
                  className="mt-0.5 w-4 h-4 shrink-0"
                />
                <span>
                  <strong className="font-extrabold">
                    🧹 Opção Avançada — Apagar estrutura existente de {anoLetivo} ({resumoBaseExistente.totalTurmas} turmas) e recriar do zero:
                  </strong>{" "}
                  mantenha <strong>DESMARCADO</strong> para preservar seus turnos e horários já montados e apenas acrescentar o novo turno acima.
                </span>
              </label>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={salvando}
                onClick={handleExecutarSetup}
                className="px-8 py-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-sm shadow-xl cursor-pointer disabled:opacity-50"
              >
                {salvando ? "Gerando toda a estrutura da escola..." : "⚡ Criar Estrutura Completa em 1 Clique →"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
