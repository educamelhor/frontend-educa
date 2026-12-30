// src/features/frequencia/Relatorios.jsx
// ============================================================================
// Módulo FREQUÊNCIA — Relatórios de Frequência & Gatilhos Legais
// - Carga anual dinâmica por turma (SUM(turma_cargas.carga) * 40 ou fallback de etapa)
// - Gatilho obrigatório ao Conselho Tutelar: Lei nº 15.231/2025 (Art. 12, VIII da LDB)
//   (> 7,5% EF/EM | > 12,0% Pré-Escola) e Risco de Retenção (> 25% EF/EM | > 40% Pré-Escola)
// - Alerta Mensal do Programa Pé-de-Meia (< 80% no mês para Ensino Médio Público)
// ============================================================================

import React, { useState, useEffect, useMemo } from "react";
import api from "../../services/api";

const ANO_LETIVO = String(new Date().getFullYear());

function fmtPct(val, casas = 1) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
  return `${Number(val).toFixed(casas).replace(".", ",")}%`;
}

export default function Relatorios() {
  const escolaId = localStorage.getItem("escola_id");
  const [turnos, setTurnos] = useState([]);
  const [turno, setTurno] = useState("");
  const [turmas, setTurmas] = useState([]);
  const [turmasFiltradas, setTurmasFiltradas] = useState([]);
  const [turmaId, setTurmaId] = useState("");
  const [periodo, setPeriodo] = useState("ano_letivo");
  const [dados, setDados] = useState([]);
  const [loading, setLoading] = useState(false);
  const [gerado, setGerado] = useState(false);

  useEffect(() => {
    api
      .get("/turnos")
      .then((r) => setTurnos(Array.isArray(r.data) ? r.data : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!escolaId) return;
    api
      .get("/turmas")
      .then((r) => {
        const all = (r.data || []).filter((t) => String(t.ano) === ANO_LETIVO);
        setTurmas(all);
        setTurmasFiltradas(all);
      })
      .catch(() => {});
  }, [escolaId]);

  useEffect(() => {
    if (turno) {
      setTurmasFiltradas(
        turmas.filter((t) => (t.turno || "").toLowerCase() === turno.toLowerCase())
      );
    } else {
      setTurmasFiltradas(turmas);
    }
    setTurmaId("");
  }, [turno, turmas]);

  const gerarRelatorio = async () => {
    setLoading(true);
    try {
      const params = { escola_id: escolaId, periodo };
      if (turmaId) params.turma_id = turmaId;
      const r = await api.get("/frequencia/relatorios/faltosos", { params });
      setDados(Array.isArray(r.data) ? r.data : []);
      setGerado(true);
    } catch {
      setDados([]);
      setGerado(true);
    } finally {
      setLoading(false);
    }
  };

  // Limiares visuais estritamente conectados ao percentual legal sobre a carga anual da turma
  const getAlertLevel = (d) => {
    const percNaoJustAno = Number(d?.percentual_faltas_nao_justificadas_ano ?? 0);
    const limiarCt = Number(d?.limiar_ct_percentual ?? 7.5);
    const limiteReprov = Number(d?.limite_reprovacao_percentual ?? 25.0);
    const alertaCt = Boolean(
      d?.alerta_conselho_tutelar_obrigatorio ?? percNaoJustAno > limiarCt
    );
    const riscoReprov = Boolean(
      d?.risco_reprovacao_infrequencia ?? percNaoJustAno > limiteReprov
    );
    const alertaPeDeMeia = Boolean(d?.alerta_pe_de_meia_abaixo_80);

    if (riscoReprov) {
      return {
        bg: "#fef2f2",
        border: "#f87171",
        color: "#991b1b",
        label: `RETENÇÃO LDB (> ${String(limiteReprov).replace(".", ",")}%)`,
        emoji: "🚨",
      };
    }
    if (alertaCt) {
      return {
        bg: "#fff1f2",
        border: "#fda4af",
        color: "#dc2626",
        label: `NOTIFICAR CT (> ${String(limiarCt).replace(".", ",")}%)`,
        emoji: "⚖️",
      };
    }
    if (alertaPeDeMeia) {
      return {
        bg: "#fff7ed",
        border: "#fdba74",
        color: "#c2410c",
        label: "PÉ-DE-MEIA (< 80% MÊS)",
        emoji: "⚠️",
      };
    }
    if (percNaoJustAno >= limiarCt * 0.7) {
      return {
        bg: "#fefce8",
        border: "#fde047",
        color: "#b45309",
        label: "ATENÇÃO PRÉ-CT",
        emoji: "🟡",
      };
    }
    return {
      bg: "#f0fdf4",
      border: "#bbf7d0",
      color: "#15803d",
      label: "DENTRO DO LIMITE",
      emoji: "🟢",
    };
  };

  const kpis = useMemo(() => {
    let gatilhoCt = 0;
    let riscoRetencao = 0;
    let alertaPeDeMeia = 0;
    let temPeDeMeia = false;

    for (const d of dados) {
      if (d.alerta_conselho_tutelar_obrigatorio) gatilhoCt++;
      if (d.risco_reprovacao_infrequencia) riscoRetencao++;
      if (d.elegivel_pe_de_meia) temPeDeMeia = true;
      if (d.alerta_pe_de_meia_abaixo_80) alertaPeDeMeia++;
    }
    return {
      total: dados.length,
      gatilhoCt,
      riscoRetencao,
      alertaPeDeMeia,
      temPeDeMeia,
    };
  }, [dados]);

  return (
    <div style={{ maxWidth: 1260, margin: "0 auto" }}>
      {/* Header */}
      <div
        style={{
          background: "linear-gradient(135deg, #312e81 0%, #4338ca 55%, #4f46e5 100%)",
          borderRadius: 16,
          padding: "28px 32px",
          marginBottom: 20,
          color: "#fff",
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: -40,
            right: -40,
            width: 180,
            height: 180,
            background: "radial-gradient(circle, rgba(255,255,255,0.08) 0%, transparent 70%)",
            borderRadius: "50%",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 16, position: "relative" }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 14,
              background: "rgba(255,255,255,0.15)",
              backdropFilter: "blur(8px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 26,
            }}
          >
            📊
          </div>
          <div>
            <h1 style={{ fontSize: "1.5rem", fontWeight: 800, margin: 0 }}>
              Relatórios de Frequência & Gatilhos Legais
            </h1>
            <p style={{ margin: 0, opacity: 0.88, fontSize: "0.86rem", marginTop: 4 }}>
              Monitoramento proporcional à carga horária anual da turma — Lei nº 15.231/2025 (Art. 12, VIII da LDB: &gt; 7,5% EF/EM e &gt; 12% Pré-Escola) e Programa Pé-de-Meia (&lt; 80% mensal)
            </p>
          </div>
        </div>
      </div>

      {/* Filtros */}
      <div
        style={{
          background: "#fff",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 20,
          boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
          border: "1px solid #e5e7eb",
          display: "flex",
          flexWrap: "wrap",
          gap: 14,
          alignItems: "flex-end",
        }}
      >
        <div>
          <label
            style={{
              fontSize: "0.75rem",
              fontWeight: 700,
              color: "#374151",
              marginBottom: 6,
              display: "block",
            }}
          >
            Turno
          </label>
          <select
            value={turno}
            onChange={(e) => setTurno(e.target.value)}
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1.5px solid #d1d5db",
              background: "#f8fafc",
              fontSize: "0.88rem",
              fontWeight: 600,
              minWidth: 160,
            }}
          >
            <option value="">Todos os turnos</option>
            {turnos.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            style={{
              fontSize: "0.75rem",
              fontWeight: 700,
              color: "#374151",
              marginBottom: 6,
              display: "block",
            }}
          >
            Turma
          </label>
          <select
            value={turmaId}
            onChange={(e) => setTurmaId(e.target.value)}
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1.5px solid #d1d5db",
              background: "#f8fafc",
              fontSize: "0.88rem",
              fontWeight: 600,
              minWidth: 210,
            }}
          >
            <option value="">Todas as turmas ({turmasFiltradas.length})</option>
            {turmasFiltradas.map((t) => (
              <option key={t.id} value={t.id}>
                {t.turma || t.nome}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            style={{
              fontSize: "0.75rem",
              fontWeight: 700,
              color: "#374151",
              marginBottom: 6,
              display: "block",
            }}
          >
            Recorte de Faltas
          </label>
          <select
            value={periodo}
            onChange={(e) => setPeriodo(e.target.value)}
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1.5px solid #d1d5db",
              background: "#f8fafc",
              fontSize: "0.88rem",
              fontWeight: 600,
              minWidth: 200,
            }}
          >
            <option value="ano_letivo">Ano Letivo Acumulado</option>
            <option value="bimestre_atual">Bimestre Atual</option>
            <option value="semestre">Semestre Atual</option>
          </select>
        </div>

        <button
          onClick={gerarRelatorio}
          disabled={loading}
          style={{
            padding: "10px 24px",
            borderRadius: 10,
            border: "none",
            background: loading
              ? "#94a3b8"
              : "linear-gradient(135deg, #4338ca, #6366f1)",
            color: "#fff",
            fontWeight: 700,
            fontSize: "0.88rem",
            cursor: loading ? "wait" : "pointer",
            boxShadow: "0 2px 8px rgba(67,56,202,0.3)",
          }}
        >
          {loading ? "Calculando..." : "📊 Gerar Relatório Legal"}
        </button>
      </div>

      {/* KPIs Legais quando gerado */}
      {gerado && dados.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 14,
            marginBottom: 20,
          }}
        >
          <div
            style={{
              background: "#fff",
              borderRadius: 12,
              padding: "16px 18px",
              border: "1px solid #e2e8f0",
            }}
          >
            <div style={{ fontSize: "0.73rem", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
              Estudantes com Faltas
            </div>
            <div style={{ fontSize: "1.65rem", fontWeight: 900, color: "#1e293b", marginTop: 4 }}>
              {kpis.total}
            </div>
          </div>

          <div
            style={{
              background: kpis.gatilhoCt > 0 ? "#fff1f2" : "#fff",
              borderRadius: 12,
              padding: "16px 18px",
              border: `1.5px solid ${kpis.gatilhoCt > 0 ? "#fda4af" : "#e2e8f0"}`,
            }}
          >
            <div style={{ fontSize: "0.73rem", fontWeight: 800, color: "#be123c", textTransform: "uppercase" }}>
              ⚖️ Gatilho Conselho Tutelar (Lei 15.231)
            </div>
            <div style={{ fontSize: "1.65rem", fontWeight: 900, color: "#be123c", marginTop: 4 }}>
              {kpis.gatilhoCt}
            </div>
            <div style={{ fontSize: "0.72rem", color: "#9f1239", marginTop: 2 }}>
              Acima de 30% do limite legal (&gt; 7,5% ou &gt; 12%)
            </div>
          </div>

          <div
            style={{
              background: kpis.riscoRetencao > 0 ? "#fef2f2" : "#fff",
              borderRadius: 12,
              padding: "16px 18px",
              border: `1.5px solid ${kpis.riscoRetencao > 0 ? "#f87171" : "#e2e8f0"}`,
            }}
          >
            <div style={{ fontSize: "0.73rem", fontWeight: 800, color: "#991b1b", textTransform: "uppercase" }}>
              🚨 Risco de Retenção por Infrequência
            </div>
            <div style={{ fontSize: "1.65rem", fontWeight: 900, color: "#991b1b", marginTop: 4 }}>
              {kpis.riscoRetencao}
            </div>
            <div style={{ fontSize: "0.72rem", color: "#7f1d1d", marginTop: 2 }}>
              Acima de 25% (EF/EM) ou 40% (Pré-Escola)
            </div>
          </div>

          {kpis.temPeDeMeia && (
            <div
              style={{
                background: kpis.alertaPeDeMeia > 0 ? "#fff7ed" : "#fff",
                borderRadius: 12,
                padding: "16px 18px",
                border: `1.5px solid ${kpis.alertaPeDeMeia > 0 ? "#fdba74" : "#e2e8f0"}`,
              }}
            >
              <div style={{ fontSize: "0.73rem", fontWeight: 800, color: "#c2410c", textTransform: "uppercase" }}>
                ⚠️ Alerta Pé-de-Meia (&lt; 80% no Mês)
              </div>
              <div style={{ fontSize: "1.65rem", fontWeight: 900, color: "#c2410c", marginTop: 4 }}>
                {kpis.alertaPeDeMeia}
              </div>
              <div style={{ fontSize: "0.72rem", color: "#9a3412", marginTop: 2 }}>
                Ensino Médio Público (Lei nº 14.818/2024)
              </div>
            </div>
          )}
        </div>
      )}

      {/* Resultado */}
      {gerado && (
        <div
          style={{
            background: "#fff",
            borderRadius: 14,
            overflow: "hidden",
            boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
            border: "1px solid #e5e7eb",
          }}
        >
          {dados.length === 0 ? (
            <div style={{ padding: 60, textAlign: "center", color: "#94a3b8" }}>
              <div style={{ fontSize: 48, marginBottom: 12, opacity: 0.4 }}>📊</div>
              <p style={{ fontWeight: 600 }}>Nenhum estudante com faltas encontrado para o filtro selecionado</p>
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0" }}>
                    {[
                      "#",
                      "Estudante",
                      "Turma / Carga Anual",
                      "Faltas (Período)",
                      "Justif.",
                      "Não Justif. (Ano)",
                      "% Faltas Ano (LDB)",
                      ...(kpis.temPeDeMeia ? ["Pé-de-Meia (Mês)"] : []),
                      "Status Legal",
                    ].map((h) => (
                      <th
                        key={h}
                        style={{
                          padding: "12px 14px",
                          textAlign: "left",
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          color: "#475569",
                          textTransform: "uppercase",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dados.map((d, i) => {
                    const level = getAlertLevel(d);
                    const cargaRef = Number(d.carga_anual_referencia_aulas || 1000);
                    const limiarCt = Number(d.limiar_ct_percentual ?? 7.5);
                    const naoJustAno = Number(
                      d.faltas_nao_justificadas_ano ?? d.nao_justificadas ?? 0
                    );
                    const percFaltasAno = Number(
                      d.percentual_faltas_nao_justificadas_ano ?? 0
                    );

                    return (
                      <tr
                        key={d.aluno_id || i}
                        style={{
                          borderBottom: "1px solid #f1f5f9",
                          background: level.bg,
                          transition: "all 0.15s",
                        }}
                      >
                        <td
                          style={{
                            padding: "13px 14px",
                            fontWeight: 700,
                            color: "#94a3b8",
                            fontSize: "0.84rem",
                          }}
                        >
                          {i + 1}
                        </td>
                        <td
                          style={{
                            padding: "13px 14px",
                            fontWeight: 700,
                            color: "#1e293b",
                            fontSize: "0.87rem",
                          }}
                        >
                          {d.aluno_nome}
                        </td>
                        <td style={{ padding: "13px 14px", fontSize: "0.83rem" }}>
                          <div style={{ fontWeight: 700, color: "#334155" }}>{d.turma_nome}</div>
                          <div style={{ fontSize: "0.71rem", color: "#64748b", marginTop: 2 }}>
                            Ref.: {cargaRef} aulas/ano · Limiar CT: {String(limiarCt).replace(".", ",")}%
                          </div>
                        </td>
                        <td style={{ padding: "13px 14px" }}>
                          <span
                            style={{
                              background: level.color,
                              color: "#fff",
                              padding: "3px 11px",
                              borderRadius: 8,
                              fontWeight: 800,
                              fontSize: "0.85rem",
                            }}
                          >
                            {d.total_faltas || 0}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: "13px 14px",
                            fontWeight: 600,
                            color: "#16a34a",
                            fontSize: "0.85rem",
                          }}
                        >
                          {d.justificadas || 0}
                        </td>
                        <td
                          style={{
                            padding: "13px 14px",
                            fontWeight: 700,
                            color: "#dc2626",
                            fontSize: "0.86rem",
                          }}
                        >
                          {naoJustAno}
                        </td>
                        <td style={{ padding: "13px 14px" }}>
                          <div style={{ fontWeight: 800, color: level.color, fontSize: "0.88rem" }}>
                            {fmtPct(percFaltasAno, 2)}
                          </div>
                          <div style={{ fontSize: "0.71rem", color: "#64748b" }}>
                            Freq. anual: {fmtPct(d.percentual_frequencia_ano ?? d.percentual_frequencia, 1)}
                          </div>
                        </td>

                        {kpis.temPeDeMeia && (
                          <td style={{ padding: "13px 14px" }}>
                            {!d.elegivel_pe_de_meia ? (
                              <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>N/A</span>
                            ) : typeof d.frequencia_mes_atual_percentual !== "number" ? (
                              <span
                                style={{ fontSize: "0.74rem", color: "#64748b" }}
                                title="Sem aulas confirmadas na Chamada Digital neste mês"
                              >
                                Sem chamada mês
                              </span>
                            ) : (
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                  padding: "3px 9px",
                                  borderRadius: 8,
                                  fontSize: "0.76rem",
                                  fontWeight: 800,
                                  background: d.alerta_pe_de_meia_abaixo_80
                                    ? "#ffedd5"
                                    : "#dcfce7",
                                  color: d.alerta_pe_de_meia_abaixo_80
                                    ? "#c2410c"
                                    : "#15803d",
                                  border: `1px solid ${
                                    d.alerta_pe_de_meia_abaixo_80 ? "#fdba74" : "#86efac"
                                  }`,
                                }}
                              >
                                {d.alerta_pe_de_meia_abaixo_80 ? "⚠️" : "✅"}{" "}
                                {fmtPct(d.frequencia_mes_atual_percentual, 1)}
                              </span>
                            )}
                          </td>
                        )}

                        <td style={{ padding: "13px 14px" }}>
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 5,
                              padding: "4px 10px",
                              borderRadius: 8,
                              fontSize: "0.73rem",
                              fontWeight: 800,
                              background: "#fff",
                              color: level.color,
                              border: `1.5px solid ${level.border}`,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {level.emoji} {level.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
