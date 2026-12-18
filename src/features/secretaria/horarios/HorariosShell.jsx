// src/features/secretaria/horarios/HorariosShell.jsx
// ============================================================
// Shell principal do módulo Horários.
// - Verifica se escola tem configuração de grade
// - Se não → exibe WizardConfiguracaoGrade
// - Se sim → exibe 3 abas: Disponibilidade | Diagnóstico | Gerar Horário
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

const ABAS = [
  { id: "disponibilidade", label: "📅 Disponibilidade",          desc: "Configure a disponibilidade dos professores" },
  { id: "diagnostico",     label: "🔍 Diagnóstico",              desc: "Verifique o Índice de Prontidão antes de gerar" },
  { id: "gerar",           label: "⚡ Gerar Horário",            desc: "Motor de geração automática do quadro" },
  { id: "manual",          label: "✍️ Horário Manual",           desc: "Registre manualmente a grade horária de cada professor" },
  { id: "cenarios",        label: "🗂️ Cenários & Substituições", desc: "Compare cenários A/B/C, audite qualidade pedagógica e substitua professores preservando diários" },
];

function anoLetivoPadrao() {
  const hoje = new Date();
  const isStandaloneOrPriv =
    typeof window !== "undefined" &&
    (localStorage.getItem("modo_contratacao") === "HORARIOS_STANDALONE" ||
      localStorage.getItem("escola_origem") === "particular");
  if (!isStandaloneOrPriv && hoje.getMonth() === 0) {
    return hoje.getFullYear() - 1;
  }
  return hoje.getFullYear();
}

export default function HorariosShell() {
  const navigate = useNavigate();
  const anoPadrao = anoLetivoPadrao();
  const opcoesAnoLetivo = [anoPadrao, anoPadrao + 1];
  const [anoLetivo, setAnoLetivo]   = useState(anoPadrao);
  const [config, setConfig]         = useState(null);   // null = carregando, false = não configurado
  const [reconfigurando, setReconfigurando] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [abaAtiva, setAbaAtiva]     = useState("disponibilidade");
  const [highlightProf, setHighlightProf] = useState(null); // prof destacado ao vir do diagnóstico
  const [turnoCompartilhado, setTurnoCompartilhado] = useState(null);
  const [subAbaCenarios, setSubAbaCenarios] = useState("comparar");
  const [trialBanner, setTrialBanner] = useState(false);

  useEffect(() => {
    if (localStorage.getItem("modo_contratacao") !== "HORARIOS_STANDALONE") return;
    api
      .get("/api/horarios-assinatura/status")
      .then((r) => setTrialBanner(!r.data?.liberado_publicar_exportar))
      .catch(() => {});
  }, []);

  const carregarConfig = useCallback(async (anoAlvo = anoLetivo) => {
    setCarregando(true);
    try {
      const { data } = await api.get("/api/escola/configuracao-grade", {
        params: { ano_letivo: anoAlvo },
      });
      setConfig(data ? { ...data, ano_letivo: Number(data.ano_letivo || anoAlvo) } : false);
    } catch {
      setConfig(false);
    } finally {
      setCarregando(false);
    }
  }, [anoLetivo]);

  useEffect(() => { carregarConfig(anoLetivo); }, [carregarConfig, anoLetivo]);

  function handleWizardConcluir(novaConfig) {
    setConfig(novaConfig ? { ...novaConfig, ano_letivo: anoLetivo } : novaConfig);
    setReconfigurando(false);
    carregarConfig(anoLetivo);
  }

  function irParaDisponibilidade(profId = null) {
    setHighlightProf(profId);
    setAbaAtiva("disponibilidade");
  }

  function irParaCenarios(subAba = "comparar", turnoAlvo = null) {
    if (turnoAlvo) setTurnoCompartilhado(turnoAlvo);
    setSubAbaCenarios(subAba || "comparar");
    setAbaAtiva("cenarios");
  }

  function irParaGerarComTurno(turnoAlvo = null) {
    if (turnoAlvo) setTurnoCompartilhado(turnoAlvo);
    setAbaAtiva("gerar");
  }

  if (carregando) {
    return (
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        minHeight: 320, color: "#64748b", fontSize: 14,
        fontFamily: "'Montserrat', sans-serif",
      }}>
        <span style={{ marginRight: 10, fontSize: 20, animation: "spin 1s linear infinite" }}>⏳</span>
        Carregando módulo Horários…
      </div>
    );
  }

  // ── Escola sem configuração ou Reconfigurando → Wizard ──
  if (!config || reconfigurando) {
    return (
      <WizardConfiguracaoGrade
        configInicial={config || undefined}
        anoLetivo={anoLetivo}
        opcoesAnoLetivo={opcoesAnoLetivo}
        onChangeAnoLetivo={(novoAno) => {
          setReconfigurando(false);
          setAnoLetivo(Number(novoAno));
        }}
        onConcluir={handleWizardConcluir}
      />
    );
  }

  // ── Escola com configuração → 5 Abas ──
  return (
    <div style={{ fontFamily: "'Montserrat', sans-serif", display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      {trialBanner && (
        <div
          style={{
            background: "linear-gradient(90deg, #1e1b4b 0%, #312e81 60%, #4338ca 100%)",
            color: "#fff",
            padding: "8px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            fontSize: 12,
          }}
        >
          <span>
            ✨ <strong>Modo Avaliação Ativo:</strong> gere e edite seus horários livremente na tela. Para publicar oficialmente e baixar os PDFs Vetoriais e Excel, ative a Licença Anual da escola.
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
      )}
      {/* Tab bar */}
      <div style={{
        display: "flex", alignItems: "stretch", gap: 0,
        borderBottom: "2px solid #e2e8f0",
        background: "#fff",
        zIndex: 20,
        overflowX: "auto",
      }}>
        {ABAS.map(aba => {
          const ativo = abaAtiva === aba.id;
          return (
            <button
              key={aba.id}
              onClick={() => setAbaAtiva(aba.id)}
              title={aba.desc}
              style={{
                padding: "15px 20px", border: "none", background: "transparent",
                borderBottom: ativo ? "3px solid #2563eb" : "3px solid transparent",
                color: ativo ? "#2563eb" : "#64748b",
                fontWeight: ativo ? 700 : 500, fontSize: 13.5,
                cursor: "pointer", transition: "all 0.2s",
                fontFamily: "inherit", whiteSpace: "nowrap",
                marginBottom: -2,
              }}
            >
              {aba.label}
            </button>
          );
        })}
        <div style={{ flex: 1, minWidth: 8 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 10, paddingRight: 16, flexShrink: 0 }}>
          {/* Seletor de Ano Letivo da Grade (2026 / 2027) */}
          <div
            title="Alternar ano letivo da grade horária, disponibilidades e cenários"
            style={{
              display: "inline-flex",
              alignItems: "center",
              borderRadius: 999,
              border: "1px solid #cbd5e1",
              background: "#f8fafc",
              padding: 2,
              gap: 2,
            }}
          >
            {opcoesAnoLetivo.map((ano) => {
              const ativoAno = Number(anoLetivo) === Number(ano);
              return (
                <button
                  key={ano}
                  type="button"
                  onClick={() => setAnoLetivo(ano)}
                  style={{
                    padding: "4px 11px",
                    borderRadius: 999,
                    border: "none",
                    background: ativoAno ? "#2563eb" : "transparent",
                    color: ativoAno ? "#fff" : "#475569",
                    fontSize: 11.5,
                    fontWeight: 800,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    transition: "all 0.15s",
                  }}
                >
                  {ano}
                </button>
              );
            })}
          </div>
          <BadgeVigenciaHorario config={config} variant="shell" />
          {/* Link discreto de reconfiguração */}
          <button
            onClick={() => setReconfigurando(true)}
            title="Reconfigurar grade horária da escola"
            style={{
              padding: "15px 8px", border: "none", background: "transparent",
              color: "#94a3b8", fontSize: 12, cursor: "pointer",
              fontFamily: "inherit", marginBottom: -2, whiteSpace: "nowrap",
            }}
          >⚙️ Reconfigurar</button>
        </div>
      </div>

      {/* Conteúdo da aba (isolado por anoLetivo para garantir estado limpo ao alternar 2026 <-> 2027) */}
      <div key={`horarios-ano-${anoLetivo}`} style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
        {abaAtiva === "disponibilidade" && (
          <DisponibilidadePage
            config={config}
            turnoInicial={turnoCompartilhado || config?.turnos?.[0] || "matutino"}
            highlightProfId={highlightProf}
            onVoltar={() => {}}
          />
        )}
        {abaAtiva === "diagnostico" && (
          <DiagnosticoPreGeracaoPage
            config={config}
            onIrParaDisponibilidade={irParaDisponibilidade}
            onIrParaGerar={() => setAbaAtiva("gerar")}
          />
        )}
        {abaAtiva === "gerar" && (
          <GerarHorarioPage
            config={config}
            turnoInicial={turnoCompartilhado || config?.turnos?.[0] || "matutino"}
            onAtualizarConfig={setConfig}
            onAbrirReconfiguracao={() => setReconfigurando(true)}
            onIrParaCenarios={irParaCenarios}
          />
        )}
        {abaAtiva === "manual" && (
          <HorarioManualPage
            config={config}
            turnoInicial={turnoCompartilhado || config?.turnos?.[0] || "matutino"}
          />
        )}
        {abaAtiva === "cenarios" && (
          <GestaoAvancadaHorariosPage
            config={config}
            turnoInicial={turnoCompartilhado || config?.turnos?.[0] || "matutino"}
            subAbaInicial={subAbaCenarios}
            onIrParaGerar={irParaGerarComTurno}
          />
        )}
      </div>
    </div>
  );
}
