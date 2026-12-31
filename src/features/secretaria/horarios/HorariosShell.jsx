// src/features/secretaria/horarios/HorariosShell.jsx
// ============================================================
// Shell principal do módulo Horários (Clean UI + Navegação Orientada)
// - 1º acesso sem configuração → abre WizardConfiguracaoGrade obrigatório
// - Configurado e sem turno selecionado → Hub Inicial Clean:
//     • Badge/Card de Configurações Gerais (reconfiguração sob demanda)
//     • Card de Status da Base Curricular (Turmas & Professores)
//     • Cards de Seleção do Turno (Matutino, Vespertino, Noturno, Integral)
// - Turno selecionado → Barra única orientada:
//     1. Disponibilidades → 2. Diagnóstico → 3. Gerar Horário | Manual & Cenários
// ============================================================
import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../../services/api";
import WizardConfiguracaoGrade from "./WizardConfiguracaoGrade";
import DisponibilidadePage from "./DisponibilidadePage";
import DiagnosticoPreGeracaoPage from "./DiagnosticoPreGeracaoPage";
import GerarHorarioPage from "./GerarHorarioPage";
import HorarioManualPage from "./HorarioManualPage";
import GestaoAvancadaHorariosPage from "./GestaoAvancadaHorariosPage";
import BadgeVigenciaHorario from "./BadgeVigenciaHorario";
import {
  isTrialStandaloneRestrito,
  instalarInterceptorAntiRateioHorarios,
  obterDeviceFingerprintCached,
  dispararModalBloqueioAntiRateio,
} from "../../horarios-saas/horariosAntiAbuseGuard.js";
import { garantirPortalModalProtecaoHorarios } from "../../horarios-saas/ModalProtecaoLicencaHorarios.jsx";

const TRILHA_PRINCIPAL = [
  { id: "disponibilidade", num: 1, label: "Disponibilidades", desc: "Restrições e folgas dos professores" },
  { id: "diagnostico",     num: 2, label: "Diagnóstico",      desc: "Índice de prontidão antes de gerar" },
  { id: "gerar",           num: 3, label: "Gerar Horário",    desc: "Motor automático, ajustes e publicação" },
];

const FERRAMENTAS_APOIO = [
  { id: "manual",   icon: "✍️", label: "Horário Manual", desc: "Fixar aulas (📌) ou lançar grade manual por professor" },
  { id: "cenarios", icon: "🗂️", label: "Cenários",       desc: "Comparar cenários A/B/C e substituir professores" },
];

const TURNO_META = {
  matutino:   { label: "Matutino",   emoji: "☀️",  cor: "#2563eb", bg: "#eff6ff", border: "#bfdbfe" },
  vespertino: { label: "Vespertino", emoji: "🌤️", cor: "#d97706", bg: "#fffbeb", border: "#fde68a" },
  noturno:    { label: "Noturno",    emoji: "🌙",  cor: "#4f46e5", bg: "#eef2ff", border: "#c7d2fe" },
  integral:   { label: "Integral",   emoji: "🏫",  cor: "#059669", bg: "#ecfdf5", border: "#a7f3d0" },
};

const DIAS_NOMES_CURTOS = { 1: "Seg", 2: "Ter", 3: "Qua", 4: "Qui", 5: "Sex", 6: "Sáb" };

function anoLetivoPadrao() {
  const hoje = new Date();
  const isStandalone =
    typeof window !== "undefined" &&
    localStorage.getItem("modo_contratacao") === "HORARIOS_STANDALONE";
  // Exclusivo para escolas em teste/licença HORARIOS_STANDALONE: a partir de outubro abre direto no próximo ano letivo (ex.: dez/2026 -> 2027)
  if (isStandalone) {
    return hoje.getMonth() >= 9 ? hoje.getFullYear() + 1 : hoje.getFullYear();
  }
  const isPriv =
    typeof window !== "undefined" &&
    localStorage.getItem("escola_origem") === "particular";
  if (!isPriv && hoje.getMonth() === 0) {
    return hoje.getFullYear() - 1;
  }
  return hoje.getFullYear();
}

export default function HorariosShell() {
  const navigate = useNavigate();
  const isStandalone =
    typeof window !== "undefined" &&
    localStorage.getItem("modo_contratacao") === "HORARIOS_STANDALONE";

  const anoPadrao = anoLetivoPadrao();
  const anoCalendarioAtual = new Date().getFullYear();
  const opcoesAnoLetivo =
    isStandalone && anoPadrao > anoCalendarioAtual
      ? [anoCalendarioAtual, anoPadrao]
      : [anoPadrao, anoPadrao + 1];

  const [anoLetivo, setAnoLetivo]           = useState(anoPadrao);
  const [config, setConfig]                 = useState(null);   // null = carregando, false = não configurado
  const [erroConexaoConfig, setErroConexaoConfig] = useState("");
  const [reconfigurando, setReconfigurando] = useState(false);
  const [carregando, setCarregando]         = useState(true);

  // null = Hub Inicial Orientado; string ("matutino", etc.) = Ambiente Focado do Turno
  const [turnoAtivo, setTurnoAtivo]         = useState(null);
  const [abaAtiva, setAbaAtiva]             = useState("disponibilidade");
  const [highlightProf, setHighlightProf]   = useState(null);
  const [subAbaCenarios, setSubAbaCenarios] = useState("comparar");
  const [trialBanner, setTrialBanner]       = useState(false);

  // Resumo leve para os cards do Hub Inicial
  const [resumoHub, setResumoHub] = useState({
    carregando: false,
    totalTurmas: 0,
    totalProfs: 0,
    turmasPorTurno: {},
    statusGradePorTurno: {}, // { matutino: "publicado" | "rascunho" | "novo" }
  });

  useEffect(() => {
    instalarInterceptorAntiRateioHorarios(api);
    garantirPortalModalProtecaoHorarios();
    if (!isStandalone) return;
    api
      .get("/api/horarios-assinatura/status")
      .then(async (r) => {
        const liberado = Boolean(r.data?.liberado_publicar_exportar);
        setTrialBanner(!liberado);
        if (liberado) {
          const fp = await obterDeviceFingerprintCached();
          if (fp) {
            api
              .post("/api/horarios-assinatura/dispositivos/verificar", { device_fp: fp })
              .catch((err) => {
                const errData = err?.response?.data;
                if (errData?.code) dispararModalBloqueioAntiRateio(errData);
              });
          }
        }
      })
      .catch(() => {});
  }, [isStandalone]);

  // Bloqueia impressão direta da tela bruta via Ctrl+P no modo HORARIOS_STANDALONE,
  // direcionando sempre para o portão oficial auditado ("Imprimir / PDF").
  useEffect(() => {
    if (!isStandalone || typeof document === "undefined") return;
    const styleId = "educa-horarios-ctrl-p-guard";
    if (document.getElementById(styleId)) return;
    const st = document.createElement("style");
    st.id = styleId;
    st.textContent = `
      @media print {
        body > #root {
          display: none !important;
        }
        body::after {
          content: "EDUCA HORÁRIOS — Para emissão oficial A4 com formatação milimétrica e chancela institucional da escola, utilize o botão 'Imprimir / PDF' dentro do sistema.";
          display: block !important;
          padding: 48px 32px;
          font-family: 'Segoe UI', Arial, sans-serif;
          font-size: 16px;
          font-weight: 700;
          color: #0f172a;
          text-align: center;
          border: 2px solid #1e3a8a;
          border-radius: 12px;
          margin: 32px;
        }
      }
    `;
    document.head.appendChild(st);
    return () => {
      try {
        st.remove();
      } catch {}
    };
  }, [isStandalone]);

  const carregarConfig = useCallback(async (anoAlvo = anoLetivo) => {
    setCarregando(true);
    setErroConexaoConfig("");
    try {
      const { data } = await api.get("/api/escola/configuracao-grade", {
        params: { ano_letivo: anoAlvo },
      });
      setConfig(data ? { ...data, ano_letivo: Number(data.ano_letivo || anoAlvo) } : false);
    } catch (err) {
      const statusHttp = err?.response?.status;
      if (statusHttp === 404) {
        setConfig(false);
      } else {
        setErroConexaoConfig(
          err?.response?.data?.message ||
            "Não foi possível carregar as configurações da escola no momento. Seus dados e horários salvos permanecem intactos no servidor."
        );
      }
    } finally {
      setCarregando(false);
    }
  }, [anoLetivo]);

  useEffect(() => {
    carregarConfig(anoLetivo);
  }, [carregarConfig, anoLetivo]);

  // Carrega indicadores leves dos cards do Hub sempre que estiver no Hub com config pronta
  useEffect(() => {
    if (!config || reconfigurando || turnoAtivo) return;
    let cancelado = false;
    const turnosCfg = Array.isArray(config.turnos) && config.turnos.length > 0
      ? config.turnos
      : ["matutino", "vespertino"];

    async function fetchResumoHub() {
      setResumoHub((prev) => ({ ...prev, carregando: true }));
      try {
        const [rTurmas, rProfs, ...rStatusTurnos] = await Promise.all([
          api.get("/api/turmas", { params: { ano: anoLetivo } }).catch(() => ({ data: [] })),
          api.get("/api/professores", { params: { ano_letivo: anoLetivo } }).catch(() => ({ data: [] })),
          ...turnosCfg.map(async (t) => {
            const tLow = String(t).toLowerCase();
            const [pub, rasc] = await Promise.all([
              api.get("/api/grade/publicado", { params: { turno: tLow, ano_letivo: anoLetivo } }).catch(() => ({ data: null })),
              api.get("/api/grade/rascunho", { params: { turno: tLow, ano_letivo: anoLetivo } }).catch(() => ({ data: null })),
            ]);
            const temPub = Array.isArray(pub?.data?.slots) && pub.data.slots.length > 0;
            const temRasc = Array.isArray(rasc?.data?.slots) && rasc.data.slots.length > 0;
            return [tLow, temPub ? "publicado" : temRasc ? "rascunho" : "novo"];
          }),
        ]);

        if (cancelado) return;

        const listaTurmas = Array.isArray(rTurmas.data)
          ? rTurmas.data
          : Array.isArray(rTurmas.data?.turmas)
          ? rTurmas.data.turmas
          : [];
        const listaProfs = Array.isArray(rProfs.data)
          ? rProfs.data
          : Array.isArray(rProfs.data?.professores)
          ? rProfs.data.professores
          : [];

        const turmasPorTurno = {};
        for (const t of listaTurmas) {
          const k = String(t?.turno || "").trim().toLowerCase();
          if (k) turmasPorTurno[k] = (turmasPorTurno[k] || 0) + 1;
        }

        setResumoHub({
          carregando: false,
          totalTurmas: listaTurmas.length,
          totalProfs: listaProfs.filter((p) => String(p?.status || "ativo").toLowerCase() !== "inativo").length,
          turmasPorTurno,
          statusGradePorTurno: Object.fromEntries(rStatusTurnos),
        });
      } catch {
        if (!cancelado) setResumoHub((prev) => ({ ...prev, carregando: false }));
      }
    }

    fetchResumoHub();
    return () => {
      cancelado = true;
    };
  }, [config, reconfigurando, turnoAtivo, anoLetivo]);

  function handleTrocarAnoLetivo(novoAno) {
    const n = Number(novoAno);
    if (n === Number(anoLetivo)) return;
    setTurnoAtivo(null);
    setReconfigurando(false);
    setAnoLetivo(n);
  }

  function handleWizardConcluir(novaConfig) {
    setConfig(novaConfig ? { ...novaConfig, ano_letivo: anoLetivo } : novaConfig);
    setReconfigurando(false);
    carregarConfig(anoLetivo);
  }

  function selecionarTurnoNoHub(turnoId, abaInicial = "disponibilidade") {
    const tLow = String(turnoId || "").trim().toLowerCase();
    if (!tLow) return;
    setHighlightProf(null);
    setTurnoAtivo(tLow);
    setAbaAtiva(abaInicial);
  }

  function irParaDisponibilidade(profId = null) {
    setHighlightProf(profId);
    setAbaAtiva("disponibilidade");
  }

  function irParaCenarios(subAba = "comparar", turnoAlvo = null) {
    if (turnoAlvo) setTurnoAtivo(String(turnoAlvo).toLowerCase());
    setSubAbaCenarios(subAba || "comparar");
    setAbaAtiva("cenarios");
  }

  function irParaGerarComTurno(turnoAlvo = null) {
    if (turnoAlvo && typeof turnoAlvo === "string") {
      setTurnoAtivo(turnoAlvo.toLowerCase());
    }
    setAbaAtiva("gerar");
  }

  if (carregando) {
    return (
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        minHeight: 320, color: "#64748b", fontSize: 14,
        fontFamily: "'Montserrat', sans-serif",
      }}>
        <span style={{ marginRight: 10, fontSize: 20 }}>⏳</span>
        Carregando módulo Horários…
      </div>
    );
  }

  if (erroConexaoConfig && !config) {
    return (
      <div
        style={{
          maxWidth: 560,
          margin: "48px auto",
          padding: "28px 24px",
          borderRadius: 18,
          background: "#ffffff",
          border: "1px solid #cbd5e1",
          boxShadow: "0 10px 25px -10px rgba(15, 23, 42, 0.12)",
          textAlign: "center",
          fontFamily: "'Montserrat', sans-serif",
        }}
      >
        <div style={{ fontSize: 28, marginBottom: 8 }}>🔄</div>
        <h3 style={{ margin: "0 0 8px 0", fontSize: 16, fontWeight: 800, color: "#0f172a" }}>
          Falha temporária de comunicação com o servidor
        </h3>
        <p style={{ margin: "0 0 18px 0", fontSize: 13, color: "#475569", lineHeight: 1.5 }}>
          {erroConexaoConfig}
        </p>
        <button
          type="button"
          onClick={() => carregarConfig(anoLetivo)}
          style={{
            padding: "10px 20px",
            borderRadius: 10,
            border: "none",
            background: "#2563eb",
            color: "#ffffff",
            fontWeight: 800,
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          Tentar Novamente
        </button>
      </div>
    );
  }

  // ── 1º Acesso Obrigatório (!config) ou Reconfiguração sob demanda ──
  if (!config || reconfigurando) {
    return (
      <WizardConfiguracaoGrade
        configInicial={config || undefined}
        anoLetivo={anoLetivo}
        opcoesAnoLetivo={opcoesAnoLetivo}
        onChangeAnoLetivo={(novoAno) => {
          setReconfigurando(false);
          setTurnoAtivo(null);
          setAnoLetivo(Number(novoAno));
        }}
        onCancelar={config ? () => setReconfigurando(false) : undefined}
        onConcluir={handleWizardConcluir}
      />
    );
  }

  const turnosConfigurados = Array.isArray(config.turnos) && config.turnos.length > 0
    ? config.turnos.map((t) => String(t).toLowerCase())
    : ["matutino", "vespertino"];
  const diasCfg = Array.isArray(config.dias_semana) && config.dias_semana.length > 0
    ? config.dias_semana
    : [1, 2, 3, 4, 5];
  const labelDiasResumo =
    diasCfg.length === 5 && diasCfg[0] === 1 && diasCfg[4] === 5
      ? "Segunda a Sexta"
      : diasCfg.map((d) => DIAS_NOMES_CURTOS[d] || d).join(", ");
  const rg = config.regras_gerais || {};
  const recreioPadrao = rg.recreio_apos_periodo?.[turnosConfigurados[0]] ?? 3;

  // ── Faixa de Avaliação + Bloqueio @media print (Ctrl+P) para HORARIOS_STANDALONE não licenciado ──
  const isTrialRestritoEfetivo = trialBanner || isTrialStandaloneRestrito(config);
  const renderTrialBanner = () =>
    isTrialRestritoEfetivo ? (
      <>
        <style>{`
          @media print {
            body * {
              visibility: hidden !important;
            }
            #eh-trial-print-block, #eh-trial-print-block * {
              visibility: visible !important;
            }
            #eh-trial-print-block {
              display: block !important;
              position: fixed !important;
              inset: 0 !important;
              background: #ffffff !important;
              color: #0f172a !important;
              padding: 40px !important;
              text-align: center !important;
              font-family: Arial, sans-serif !important;
              z-index: 999999 !important;
            }
          }
        `}</style>
        <div id="eh-trial-print-block" style={{ display: "none" }}>
          <h2>MODO DEMONSTRAÇÃO — EDUCA HORÁRIOS</h2>
          <p>Ative a Licença Anual da sua escola em Assinatura &amp; Faturas para desbloquear a impressão e exportação oficial em PDF A4 e Excel.</p>
        </div>
        <div
          style={{
            background: "linear-gradient(90deg, #1e1b4b 0%, #312e81 60%, #4338ca 100%)",
            color: "#fff",
            padding: "8px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            fontSize: 12,
          }}
        >
          <span>
            ✨ <strong>Modo Degustação Ativo:</strong> teste toda a capacidade do motor com amostra completa nas 2 primeiras turmas/docentes. Para desbloquear toda a grade, publicar e imprimir PDFs A4 e Excel, ative a Licença Anual.
          </span>
          <button
            type="button"
            onClick={() => navigate("/horarios/assinatura")}
            style={{
              background: "#10b981",
              color: "#fff",
              border: "none",
              borderRadius: 8,
              padding: "5px 14px",
              fontWeight: 800,
              fontSize: 11.5,
              cursor: "pointer",
            }}
          >
            🔓 Ativar Licença Anual →
          </button>
        </div>
      </>
    ) : null;

  // ============================================================================
  // NÍVEL 1 — HUB INICIAL CLEAN DE NAVEGAÇÃO ORIENTADA (turnoAtivo === null)
  // ============================================================================
  if (!turnoAtivo) {
    return (
      <div
        style={{
          fontFamily: "'Montserrat', sans-serif",
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minHeight: 0,
          background: "#f8fafc",
          overflowY: "auto",
        }}
      >
        {renderTrialBanner()}

        <div style={{ width: "100%", maxWidth: 980, margin: "0 auto", padding: "28px 20px 48px" }}>
          {/* Topo Único Clean: Título + Seletor de Ano Letivo */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 14,
              marginBottom: 24,
            }}
          >
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: "#0f172a" }}>
                Horários Escolares
              </h1>
              <p style={{ margin: "4px 0 0", fontSize: 13, color: "#64748b", fontWeight: 500 }}>
                Revise as configurações gerais se necessário e selecione o turno que deseja montar.
              </p>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div
                title="Alternar ano letivo da grade horária"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  borderRadius: 999,
                  border: "1px solid #cbd5e1",
                  background: "#ffffff",
                  padding: 3,
                  gap: 2,
                }}
              >
                {opcoesAnoLetivo.map((ano) => {
                  const ativoAno = Number(anoLetivo) === Number(ano);
                  return (
                    <button
                      key={ano}
                      type="button"
                      onClick={() => handleTrocarAnoLetivo(ano)}
                      style={{
                        padding: "5px 14px",
                        borderRadius: 999,
                        border: "none",
                        background: ativoAno ? "#2563eb" : "transparent",
                        color: ativoAno ? "#fff" : "#475569",
                        fontSize: 12,
                        fontWeight: 800,
                        cursor: "pointer",
                        fontFamily: "inherit",
                      }}
                    >
                      {ano}
                    </button>
                  );
                })}
              </div>
              <BadgeVigenciaHorario config={config} variant="shell" />
            </div>
          </div>

          {/* Linha 1: Badge/Card de Configurações Gerais + Status da Base Curricular */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))",
              gap: 16,
              marginBottom: 28,
            }}
          >
            {/* Card 1: CONFIGURAÇÕES GERAIS (Sempre visível como badge nobre de reconfiguração) */}
            <div
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: 20,
                padding: "20px 22px",
                boxShadow: "0 4px 14px rgba(15, 23, 42, 0.04)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 14,
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 12,
                        background: "#eff6ff",
                        color: "#2563eb",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 19,
                      }}
                    >
                      ⚙️
                    </div>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: "#0f172a" }}>
                        Configurações Gerais
                      </div>
                      <div style={{ fontSize: 11.5, color: "#64748b" }}>
                        Turnos, aulas por dia, recreio e preferências
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: "4px 10px",
                      borderRadius: 999,
                      background: "#dcfce7",
                      color: "#15803d",
                      border: "1px solid #86efac",
                      whiteSpace: "nowrap",
                    }}
                  >
                    ✓ Configurado
                  </span>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: "#f1f5f9", color: "#334155" }}>
                    {labelDiasResumo}
                  </span>
                  {recreioPadrao > 0 && (
                    <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: "#f1f5f9", color: "#334155" }}>
                      Recreio após {recreioPadrao}ª aula
                    </span>
                  )}
                  <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: "#f1f5f9", color: "#334155" }}>
                    {rg.preferencia_aulas_duplas !== false ? "Aulas Duplas" : "Aulas Simples"}
                  </span>
                  {rg.preferencia_aulas_duplas !== false &&
                    Array.isArray(rg.prioridade_geminacao_disciplinas) &&
                    rg.prioridade_geminacao_disciplinas.length > 0 && (
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 800,
                          padding: "3px 10px",
                          borderRadius: 999,
                          background: "#eff6ff",
                          color: "#1d4ed8",
                          border: "1px solid #bfdbfe",
                        }}
                      >
                        🏆 Prioridade Duplas ({rg.prioridade_geminacao_disciplinas.length} disc.)
                      </span>
                    )}
                  {Array.isArray(rg.disciplinas_intervalo_48h) &&
                    rg.disciplinas_intervalo_48h.length > 0 && (
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 800,
                          padding: "3px 10px",
                          borderRadius: 999,
                          background: "#f0fdfa",
                          color: "#0f766e",
                          border: "1px solid #99f6e4",
                        }}
                      >
                        ⏱️ Intervalo 48h ({rg.disciplinas_intervalo_48h.length} disc.)
                      </span>
                    )}
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  onClick={() => setReconfigurando(true)}
                  style={{
                    padding: "8px 16px",
                    borderRadius: 10,
                    border: "1px solid #cbd5e1",
                    background: "#f8fafc",
                    color: "#1e293b",
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  ⚙️ Reconfigurar Regras
                </button>
              </div>
            </div>

            {/* Card 2: STATUS DA BASE CURRICULAR (Guia tanto escolas ERP quanto Teste Grátis) */}
            <div
              style={{
                background: "#ffffff",
                border:
                  !resumoHub.carregando && resumoHub.totalTurmas === 0
                    ? "1.5px solid #f59e0b"
                    : "1px solid #e2e8f0",
                borderRadius: 20,
                padding: "20px 22px",
                boxShadow: "0 4px 14px rgba(15, 23, 42, 0.04)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 14,
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 12,
                        background:
                          !resumoHub.carregando && resumoHub.totalTurmas === 0 ? "#fffbeb" : "#f0fdf4",
                        color:
                          !resumoHub.carregando && resumoHub.totalTurmas === 0 ? "#d97706" : "#16a34a",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 19,
                      }}
                    >
                      📚
                    </div>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: "#0f172a" }}>
                        Turmas & Modulação ({anoLetivo})
                      </div>
                      <div style={{ fontSize: 11.5, color: "#64748b" }}>
                        Insumos vinculados à geração de horários
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: "4px 10px",
                      borderRadius: 999,
                      background:
                        resumoHub.carregando
                          ? "#f1f5f9"
                          : resumoHub.totalTurmas > 0
                          ? "#dcfce7"
                          : "#fef3c7",
                      color:
                        resumoHub.carregando
                          ? "#64748b"
                          : resumoHub.totalTurmas > 0
                          ? "#15803d"
                          : "#b45309",
                      border:
                        resumoHub.carregando
                          ? "1px solid #e2e8f0"
                          : resumoHub.totalTurmas > 0
                          ? "1px solid #86efac"
                          : "1px solid #fcd34d",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {resumoHub.carregando
                      ? "Verificando…"
                      : resumoHub.totalTurmas > 0
                      ? "✓ Base Ativa"
                      : "Atenção"}
                  </span>
                </div>

                {!resumoHub.carregando && resumoHub.totalTurmas === 0 ? (
                  <p style={{ margin: 0, fontSize: 12, color: "#92400e", lineHeight: 1.45 }}>
                    Ainda não há turmas cadastradas para <strong>{anoLetivo}</strong>.{" "}
                    {isStandalone
                      ? "Use o Assistente Express BNCC para criar turmas, cargas e vagas em 2 minutos."
                      : "Cadastre as turmas e a modulação antes de gerar o quadro."}
                  </p>
                ) : (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: "#f1f5f9", color: "#334155" }}>
                      🏫 {resumoHub.totalTurmas} turma(s)
                    </span>
                    <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: "#f1f5f9", color: "#334155" }}>
                      👨‍🏫 {resumoHub.totalProfs} professor(es)
                    </span>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                {!resumoHub.carregando && resumoHub.totalTurmas === 0 && isStandalone ? (
                  <button
                    type="button"
                    onClick={() => navigate("/horarios/setup")}
                    style={{
                      padding: "8px 16px",
                      borderRadius: 10,
                      border: "none",
                      background: "#2563eb",
                      color: "#fff",
                      fontSize: 12.5,
                      fontWeight: 800,
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    ⚡ Setup Rápido BNCC →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate("/secretaria/modulacao")}
                    style={{
                      padding: "8px 16px",
                      borderRadius: 10,
                      border: "1px solid #cbd5e1",
                      background: "#f8fafc",
                      color: "#1e293b",
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}
                  >
                    Ver Modulação →
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Linha 2: SELEÇÃO ORIENTADA DO TURNO */}
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#2563eb", textTransform: "uppercase", letterSpacing: 0.8 }}>
              Passo Seguinte
            </div>
            <h2 style={{ margin: "2px 0 0", fontSize: 18, fontWeight: 800, color: "#0f172a" }}>
              Selecione o Turno para Trabalhar
            </h2>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 16,
            }}
          >
            {turnosConfigurados.map((tId) => {
              const meta = TURNO_META[tId] || {
                label: tId.charAt(0).toUpperCase() + tId.slice(1),
                emoji: "🕒",
                cor: "#2563eb",
                bg: "#eff6ff",
                border: "#bfdbfe",
              };
              const nAulas = config?.periodos?.[tId] || 5;
              const qtdTurmasTurno = resumoHub.turmasPorTurno?.[tId] || 0;
              const stGrade = resumoHub.statusGradePorTurno?.[tId] || "novo";

              const badgeGrade =
                stGrade === "publicado"
                  ? { label: "🌐 Grade Publicada", bg: "#dcfce7", color: "#15803d", border: "#86efac" }
                  : stGrade === "rascunho"
                  ? { label: "📝 Rascunho Salvo", bg: "#e0f2fe", color: "#0369a1", border: "#bae6fd" }
                  : { label: "✨ Pronto para Iniciar", bg: "#f1f5f9", color: "#475569", border: "#e2e8f0" };

              return (
                <div
                  key={tId}
                  onClick={() => selecionarTurnoNoHub(tId, "disponibilidade")}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") selecionarTurnoNoHub(tId, "disponibilidade");
                  }}
                  style={{
                    background: "#ffffff",
                    border: "1.5px solid #e2e8f0",
                    borderRadius: 22,
                    padding: "22px 22px 18px",
                    cursor: "pointer",
                    boxShadow: "0 4px 16px rgba(15, 23, 42, 0.04)",
                    transition: "all 0.18s ease",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    gap: 18,
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = "#2563eb";
                    e.currentTarget.style.transform = "translateY(-2px)";
                    e.currentTarget.style.boxShadow = "0 10px 24px rgba(37, 99, 235, 0.10)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = "#e2e8f0";
                    e.currentTarget.style.transform = "translateY(0)";
                    e.currentTarget.style.boxShadow = "0 4px 16px rgba(15, 23, 42, 0.04)";
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 14 }}>
                      <div
                        style={{
                          width: 48,
                          height: 48,
                          borderRadius: 16,
                          background: meta.bg,
                          border: `1px solid ${meta.border}`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 24,
                        }}
                      >
                        {meta.emoji}
                      </div>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          padding: "4px 10px",
                          borderRadius: 999,
                          background: badgeGrade.bg,
                          color: badgeGrade.color,
                          border: `1px solid ${badgeGrade.border}`,
                        }}
                      >
                        {badgeGrade.label}
                      </span>
                    </div>

                    <div style={{ fontSize: 18, fontWeight: 800, color: "#0f172a" }}>
                      Turno {meta.label}
                    </div>
                    <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 4, fontWeight: 600 }}>
                      {nAulas} aulas/dia • {qtdTurmasTurno} turma(s) em {anoLetivo}
                    </div>
                  </div>

                  <div
                    style={{
                      paddingTop: 12,
                      borderTop: "1px solid #f1f5f9",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 800, color: "#2563eb" }}>
                      Iniciar pelo Passo 1 →
                    </span>

                    {(stGrade === "publicado" || stGrade === "rascunho") && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          selecionarTurnoNoHub(tId, "gerar");
                        }}
                        style={{
                          padding: "5px 10px",
                          borderRadius: 8,
                          border: "1px solid #cbd5e1",
                          background: "#f8fafc",
                          color: "#334155",
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: "pointer",
                          fontFamily: "inherit",
                        }}
                        title="Abrir diretamente o quadro de horários salvo deste turno"
                      >
                        Abrir Grade
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // NÍVEL 2 — AMBIENTE FOCADO DO TURNO SELECIONADO (Barra Única Clean)
  // ============================================================================
  const metaTurnoAtivo = TURNO_META[turnoAtivo] || {
    label: turnoAtivo.charAt(0).toUpperCase() + turnoAtivo.slice(1),
    emoji: "🕒",
    cor: "#2563eb",
    bg: "#eff6ff",
    border: "#bfdbfe",
  };

  return (
    <div
      style={{
        fontFamily: "'Montserrat', sans-serif",
        display: "flex",
        flexDirection: "column",
        flex: 1,
        minHeight: 0,
      }}
    >
      {renderTrialBanner()}

      {/* Barra Superior Única: Contexto do Turno + Trilha 1→2→3 + Ferramentas de Apoio */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "10px 20px",
          borderBottom: "1px solid #e2e8f0",
          background: "#ffffff",
          zIndex: 20,
          flexWrap: "wrap",
        }}
      >
        {/* Bloco Esquerdo: Retorno ao Hub + Badge do Turno Ativo */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setTurnoAtivo(null)}
            title="Voltar para a seleção de turnos e Configurações Gerais"
            style={{
              padding: "7px 12px",
              borderRadius: 10,
              border: "1px solid #cbd5e1",
              background: "#f8fafc",
              color: "#334155",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: "inherit",
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
            }}
          >
            ← Turnos
          </button>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "5px 12px",
              borderRadius: 999,
              background: metaTurnoAtivo.bg,
              border: `1px solid ${metaTurnoAtivo.border}`,
              color: metaTurnoAtivo.cor,
              fontSize: 12.5,
              fontWeight: 800,
            }}
          >
            <span>{metaTurnoAtivo.emoji}</span>
            {turnosConfigurados.length > 1 ? (
              <select
                value={turnoAtivo}
                onChange={(e) => setTurnoAtivo(e.target.value)}
                title="Alternar turno ativo"
                style={{
                  border: "none",
                  background: "transparent",
                  color: "inherit",
                  fontWeight: 800,
                  fontSize: 12.5,
                  cursor: "pointer",
                  outline: "none",
                  fontFamily: "inherit",
                }}
              >
                {turnosConfigurados.map((t) => {
                  const m = TURNO_META[t];
                  const nome = m ? m.label : t.toUpperCase();
                  return (
                    <option key={t} value={t} style={{ color: "#0f172a" }}>
                      {nome} • {anoLetivo}
                    </option>
                  );
                })}
              </select>
            ) : (
              <span>
                {metaTurnoAtivo.label} • {anoLetivo}
              </span>
            )}
          </div>
        </div>

        {/* Bloco Central: Trilha Principal Guiada (1 → 2 → 3) */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {TRILHA_PRINCIPAL.map((etapa, idx) => {
            const ativo = abaAtiva === etapa.id;
            return (
              <React.Fragment key={etapa.id}>
                <button
                  type="button"
                  onClick={() => setAbaAtiva(etapa.id)}
                  title={etapa.desc}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 999,
                    border: ativo ? "1.5px solid #2563eb" : "1px solid #e2e8f0",
                    background: ativo ? "#2563eb" : "#f8fafc",
                    color: ativo ? "#ffffff" : "#475569",
                    fontWeight: 700,
                    fontSize: 12.5,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 7,
                    transition: "all 0.15s",
                  }}
                >
                  <span
                    style={{
                      width: 19,
                      height: 19,
                      borderRadius: "50%",
                      background: ativo ? "rgba(255,255,255,0.22)" : "#e2e8f0",
                      color: ativo ? "#fff" : "#334155",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 11,
                      fontWeight: 800,
                    }}
                  >
                    {etapa.num}
                  </span>
                  <span>{etapa.label}</span>
                </button>
                {idx < TRILHA_PRINCIPAL.length - 1 && (
                  <span style={{ color: "#cbd5e1", fontSize: 13, fontWeight: 700, userSelect: "none" }}>
                    ›
                  </span>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Bloco Direito: Ferramentas Complementares + Configurações Gerais */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {FERRAMENTAS_APOIO.map((f) => {
            const ativo = abaAtiva === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setAbaAtiva(f.id)}
                title={f.desc}
                style={{
                  padding: "7px 12px",
                  borderRadius: 10,
                  border: ativo ? "1.5px solid #2563eb" : "1px solid #e2e8f0",
                  background: ativo ? "#eff6ff" : "#ffffff",
                  color: ativo ? "#1d4ed8" : "#475569",
                  fontWeight: 700,
                  fontSize: 12,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  whiteSpace: "nowrap",
                }}
              >
                {f.icon} {f.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setReconfigurando(true)}
            title="Abrir Configurações Gerais da escola"
            style={{
              padding: "7px 10px",
              borderRadius: 10,
              border: "1px solid #e2e8f0",
              background: "#f8fafc",
              color: "#475569",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            ⚙️
          </button>
        </div>
      </div>

      {/* Conteúdo da etapa (isolado por anoLetivo e sincronizado com turnoAtivo) */}
      <div
        key={`horarios-ano-${anoLetivo}`}
        style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}
      >
        {abaAtiva === "disponibilidade" && (
          <DisponibilidadePage
            config={config}
            turnoInicial={turnoAtivo}
            modoGuiado={true}
            highlightProfId={highlightProf}
            onAvancarDiagnostico={() => setAbaAtiva("diagnostico")}
          />
        )}
        {abaAtiva === "diagnostico" && (
          <DiagnosticoPreGeracaoPage
            config={config}
            turnoInicial={turnoAtivo}
            modoGuiado={true}
            onIrParaDisponibilidade={irParaDisponibilidade}
            onIrParaGerar={irParaGerarComTurno}
          />
        )}
        {abaAtiva === "gerar" && (
          <GerarHorarioPage
            config={config}
            turnoInicial={turnoAtivo}
            modoGuiado={true}
            onAtualizarConfig={setConfig}
            onAbrirReconfiguracao={() => setReconfigurando(true)}
            onIrParaCenarios={irParaCenarios}
          />
        )}
        {abaAtiva === "manual" && (
          <HorarioManualPage
            config={config}
            turnoInicial={turnoAtivo}
            modoGuiado={true}
          />
        )}
        {abaAtiva === "cenarios" && (
          <GestaoAvancadaHorariosPage
            config={config}
            turnoInicial={turnoAtivo}
            modoGuiado={true}
            subAbaInicial={subAbaCenarios}
            onIrParaGerar={irParaGerarComTurno}
          />
        )}
      </div>
    </div>
  );
}
