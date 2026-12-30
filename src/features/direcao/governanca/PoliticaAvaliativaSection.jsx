// src/features/direcao/governanca/PoliticaAvaliativaSection.jsx
// ============================================================================
// GOVERNANÇA — Política Avaliativa, Temporal e de Progressão por Etapa
// Adequação Normativa: Resolução nº 2/2023–CEDF (c/c Res. nº 1 e 4/2025–CEDF)
// 100% White-Label para Escolas Particulares (sem vocabulário BIA/SEEDF)
// ============================================================================

import React, { useState, useEffect, useCallback } from "react";

const REGIMES_TEMPORAIS = [
  { value: "BIMESTRAL", label: "Bimestral (4 Períodos)", qtd: 4 },
  { value: "TRIMESTRAL", label: "Trimestral (3 Períodos)", qtd: 3 },
  { value: "SEMESTRAL", label: "Semestral (2 Períodos)", qtd: 2 },
  { value: "ANUAL", label: "Anual (1 Período)", qtd: 1 },
  { value: "ETAPAS_CUSTOMIZADAS", label: "Etapas Customizadas", qtd: 4 },
];

const FORMULAS_CALCULO = [
  { value: "MEDIA_ARITMETICA", label: "Média Aritmética" },
  { value: "MEDIA_PONDERADA", label: "Média Ponderada" },
  { value: "SOMA", label: "Somatório Acumulado" },
];

const REGIMES_PROGRESSAO = [
  { value: "SERIADO", label: "Seriado (Retenção ao Final da Série)" },
  { value: "CICLOS", label: "Ciclos (Progressão Continuada entre Anos do Bloco)" },
];

export default function PoliticaAvaliativaSection({
  apiBase,
  escolaId,
  token,
  perfil,
  anoLetivo,
  showToast,
}) {
  const [loading, setLoading] = useState(false);
  const [savingChave, setSavingChave] = useState(null);
  const [ehPublicaSeedf, setEhPublicaSeedf] = useState(false);
  const [ehPrivada, setEhPrivada] = useState(false);
  const [etapas, setEtapas] = useState([]);
  const [politicas, setPoliticas] = useState({});

  const carregar = useCallback(async () => {
    if (!escolaId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `${apiBase}/api/governanca/politica-avaliativa?escola_id=${escolaId}&ano_letivo=${anoLetivo}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "x-escola-id": escolaId,
            "x-perfil": perfil,
          },
        }
      );
      const data = await res.json();
      if (data?.ok) {
        setEhPublicaSeedf(Boolean(data.eh_publica_seedf));
        setEhPrivada(Boolean(data.eh_privada));
        setEtapas(data.etapas_canonicas || []);
        setPoliticas(data.politicas_por_etapa || {});
      }
    } catch {
      // silencioso na carga inicial
    } finally {
      setLoading(false);
    }
  }, [apiBase, escolaId, token, perfil, anoLetivo]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const atualizarCampo = (chave, patch) => {
    setPoliticas((prev) => {
      const atual = prev[chave] || {};
      const prox = { ...atual, ...patch };
      if (patch.regime_temporal) {
        const meta = REGIMES_TEMPORAIS.find((r) => r.value === patch.regime_temporal);
        if (meta && patch.regime_temporal !== "ETAPAS_CUSTOMIZADAS") {
          prox.quantidade_periodos = meta.qtd;
        }
      }
      return { ...prev, [chave]: prox };
    });
  };

  const handleSalvarEtapa = async (chave) => {
    const pol = politicas[chave];
    if (!pol || savingChave) return;
    setSavingChave(chave);
    try {
      const usuarioNome =
        localStorage.getItem("userName") ||
        localStorage.getItem("usuario_nome") ||
        localStorage.getItem("nome") ||
        "Direção";

      const res = await fetch(`${apiBase}/api/governanca/politica-avaliativa`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "x-escola-id": escolaId,
          "x-perfil": perfil,
        },
        body: JSON.stringify({
          escola_id: escolaId,
          ano_letivo: anoLetivo,
          etapa_chave: chave,
          regime_temporal: pol.regime_temporal,
          quantidade_periodos: pol.quantidade_periodos,
          media_aprovacao: pol.media_aprovacao,
          media_destaque: pol.media_destaque,
          formula_calculo: pol.formula_calculo,
          regime_progressao: pol.regime_progressao,
          permite_progressao_parcial: pol.permite_progressao_parcial,
          max_dependencias: pol.max_dependencias,
          usuario_nome: usuarioNome,
        }),
      });
      const data = await res.json();
      if (data?.ok) {
        if (data.politicas_por_etapa) setPoliticas(data.politicas_por_etapa);
        if (showToast) showToast(data.message || "Política avaliativa salva!", "success");
      } else if (showToast) {
        showToast(data?.message || "Erro ao salvar política avaliativa.", "error");
      }
    } catch {
      if (showToast) showToast("Erro de comunicação ao salvar política avaliativa.", "error");
    } finally {
      setSavingChave(null);
    }
  };

  return (
    <div
      style={{
        margin: "0 20px 20px",
        padding: "20px",
        borderRadius: "14px",
        background: "linear-gradient(135deg, #f8fafc 0%, #f5f3ff 100%)",
        border: "1.5px solid #ddd6fe",
        boxShadow: "0 4px 14px rgba(139, 92, 246, 0.08)",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: "linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)",
              color: "#fff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 20,
              flexShrink: 0,
            }}
          >
            ⚖️
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontWeight: 800, fontSize: 16, color: "#2e1065" }}>
                Política Avaliativa &amp; Regime de Progressão ({anoLetivo})
              </span>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  textTransform: "uppercase",
                  padding: "3px 9px",
                  borderRadius: 20,
                  background: "#ede9fe",
                  color: "#5b21b6",
                }}
              >
                Resolução nº 2/2023–CEDF
              </span>
            </div>
            <div style={{ fontSize: 12.5, color: "#475569", marginTop: 3, lineHeight: 1.4 }}>
              {ehPrivada
                ? "Parametrize o regime temporal (Bimestral, Trimestral ou Semestral), média mínima de aprovação, fórmula de cálculo e limite de dependências por etapa."
                : ehPublicaSeedf
                ? "Parâmetros pré-alinhados às diretrizes da rede pública do DF (média 5,0, Ciclos no EF e Seriado com até 2 dependências no EM), ajustáveis conforme regimento."
                : "Configure os parâmetros avaliativos, fórmula de média e progressão parcial de cada etapa de ensino."}
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: 20, textAlign: "center", color: "#64748b", fontSize: 13 }}>
          Carregando políticas avaliativas...
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {etapas.map((et) => {
            const pol = politicas[et.chave] || {};
            const isInfantil = et.chave === "EDUCACAO_INFANTIL";
            const isSaving = savingChave === et.chave;

            return (
              <div
                key={et.chave}
                style={{
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: 12,
                  padding: "14px 16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <div style={{ fontWeight: 800, fontSize: 13.5, color: "#1e293b" }}>
                    {et.rotulo}
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: pol.origem_politica === "CUSTOM_ESCOLA" ? "#dcfce7" : "#f1f5f9",
                      color: pol.origem_politica === "CUSTOM_ESCOLA" ? "#166534" : "#475569",
                    }}
                  >
                    {pol.origem_politica === "CUSTOM_ESCOLA" ? "Configurado pela Direção" : "Padrão Institucional"}
                  </span>
                </div>

                {isInfantil ? (
                  <div style={{ fontSize: 12, color: "#0f766e", background: "#f0fdfa", border: "1px solid #99f6e4", borderRadius: 8, padding: "8px 12px", fontWeight: 600 }}>
                    Art. 31, I da LDB + Res. nº 2/2023–CEDF: Avaliação exclusivamente por acompanhamento e <strong>Relatórios Descritivos</strong>, sem nota reprovativa ou retenção.
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 10, alignItems: "end" }}>
                    <div>
                      <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 4 }}>
                        Regime Temporal
                      </label>
                      <select
                        value={pol.regime_temporal || "BIMESTRAL"}
                        onChange={(e) => atualizarCampo(et.chave, { regime_temporal: e.target.value })}
                        style={{ width: "100%", padding: "7px 8px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 12.5, fontWeight: 700 }}
                      >
                        {REGIMES_TEMPORAIS.map((rt) => (
                          <option key={rt.value} value={rt.value}>
                            {rt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 4 }}>
                        Média de Aprovação
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        max="10"
                        value={pol.media_aprovacao ?? 5.0}
                        onChange={(e) => atualizarCampo(et.chave, { media_aprovacao: Number(e.target.value) })}
                        style={{ width: "100%", padding: "7px 10px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 12.5, fontWeight: 700 }}
                      />
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 4 }}>
                        Fórmula de Cálculo
                      </label>
                      <select
                        value={pol.formula_calculo || "MEDIA_ARITMETICA"}
                        onChange={(e) => atualizarCampo(et.chave, { formula_calculo: e.target.value })}
                        style={{ width: "100%", padding: "7px 8px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 12.5, fontWeight: 700 }}
                      >
                        {FORMULAS_CALCULO.map((fc) => (
                          <option key={fc.value} value={fc.value}>
                            {fc.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 4 }}>
                        Regime de Progressão
                      </label>
                      <select
                        value={pol.regime_progressao || "SERIADO"}
                        onChange={(e) => atualizarCampo(et.chave, { regime_progressao: e.target.value })}
                        style={{ width: "100%", padding: "7px 8px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 12.5, fontWeight: 700 }}
                      >
                        {REGIMES_PROGRESSAO.map((rp) => (
                          <option key={rp.value} value={rp.value}>
                            {rp.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: "#64748b", marginBottom: 4 }}>
                        Máx. Dependências
                      </label>
                      <select
                        value={pol.permite_progressao_parcial ? Number(pol.max_dependencias || 2) : 0}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          atualizarCampo(et.chave, {
                            permite_progressao_parcial: v > 0,
                            max_dependencias: v,
                          });
                        }}
                        style={{ width: "100%", padding: "7px 8px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 12.5, fontWeight: 700 }}
                      >
                        <option value={0}>Sem Dependência (0)</option>
                        <option value={1}>Até 1 Dependência</option>
                        <option value={2}>Até 2 Dependências</option>
                        <option value={3}>Até 3 Dependências</option>
                        <option value={4}>Até 4 Dependências</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSalvarEtapa(et.chave)}
                      style={{
                        padding: "8px 14px",
                        borderRadius: 8,
                        border: "none",
                        background: "linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)",
                        color: "#fff",
                        fontWeight: 800,
                        fontSize: 12.5,
                        cursor: isSaving ? "not-allowed" : "pointer",
                      }}
                    >
                      {isSaving ? "Salvando..." : "Salvar Etapa"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
