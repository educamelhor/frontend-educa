// src/features/frequencia/ConselhoTutelar.jsx
// ============================================================================
// Módulo FREQUÊNCIA — Notificações e Ofícios ao Conselho Tutelar
// Fundamento Legal:
// Art. 12, inciso VIII da Lei nº 9.394/1996 (redação dada pela Lei nº 15.231/2025)
// c/c Art. 56 do ECA (Lei nº 8.069/1990) e Sigilo LGPD Arts. 11 e 14 (Lei nº 13.709/2018).
// ============================================================================

import React, { useState, useEffect, useMemo, useCallback } from "react";
import api from "../../services/api";

const ANO_LETIVO = String(new Date().getFullYear());

const FUNDAMENTO_LEGAL_CABECALHO =
  "Fundamento Legal: Art. 12, inciso VIII da Lei nº 9.394/1996 (redação dada pela Lei nº 15.231/2025) c/c Art. 56 do ECA (Lei nº 8.069/1990)";

const PERFIS_SIGILO_SAUDE_MENTAL = [
  "diretor",
  "vice_diretor",
  "orientador",
  "psicologo",
];

const MODALIDADES_NOTIFICACAO = [
  {
    value: "INFREQUENCIA_LDB_30PCT",
    label: "Infrequência Escolar (> 30% do limite legal — Lei nº 15.231/2025)",
    curto: "Infrequência (> 30% LDB)",
    cor: "#dc2626",
    bg: "#fef2f2",
    border: "#fecaca",
    sigiloso: false,
    descricao:
      "Notificação obrigatória quando as faltas não justificadas ultrapassam 30% do limite permitido em lei (> 7,5% da carga anual no EF/EM ou > 12,0% na Pré-Escola).",
  },
  {
    value: "EVASAO_ECA",
    label: "Evasão Escolar / Esgotamento de Recursos Escolares (Art. 56, II do ECA)",
    curto: "Evasão / Busca Ativa (ECA)",
    cor: "#b45309",
    bg: "#fffbeb",
    border: "#fde68a",
    sigiloso: false,
    descricao:
      "Reiteração de faltas injustificadas e evasão escolar após esgotados os recursos de busca ativa familiar pela unidade de ensino.",
  },
  {
    value: "VIOLENCIA_ESCOLAR",
    label: "Ocorrência de Violência Envolvendo Estudante (Lei nº 15.231/2025 c/c Art. 56, I do ECA)",
    curto: "Violência Escolar",
    cor: "#7c2d12",
    bg: "#fff7ed",
    border: "#fdba74",
    sigiloso: false,
    descricao:
      "Comunicação institucional de episódios de violência envolvendo crianças ou adolescentes no contexto escolar ou maus-tratos identificados.",
  },
  {
    value: "PROTECAO_SAUDE_MENTAL_AUTOMUTILACAO",
    label: "🔒 [SIGILO LGPD Arts. 11 e 14] Proteção à Saúde Mental / Automutilação / Risco Autolesivo",
    curto: "🔒 Saúde Mental / Automutilação (Sigiloso)",
    cor: "#581c87",
    bg: "#faf5ff",
    border: "#d8b4fe",
    sigiloso: true,
    descricao:
      "Canal sob sigilo estrito (Arts. 11 e 14 da LGPD) restrito à Direção, Orientação Educacional e Psicologia Escolar para notificação protetiva prevista na Lei nº 15.231/2025.",
  },
];

// Formata YYYY-MM-DD ou ISO sem deslocamento de fuso UTC-3
function fmtDataBR(str) {
  if (!str) return "—";
  const s = String(str).split("T")[0];
  const [y, m, d] = s.split("-");
  if (y && m && d && y.length === 4) return `${d}/${m}/${y}`;
  const dt = new Date(str);
  return Number.isNaN(dt.getTime()) ? String(str) : dt.toLocaleDateString("pt-BR");
}

function fmtPct(val, casas = 2) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "—";
  return `${Number(val).toFixed(casas).replace(".", ",")}%`;
}

export default function ConselhoTutelar() {
  const escolaId = localStorage.getItem("escola_id");
  const perfilLocal = String(localStorage.getItem("perfil") || "").toLowerCase().trim();

  const [turnos, setTurnos] = useState([]);
  const [turno, setTurno] = useState("");
  const [turmas, setTurmas] = useState([]);
  const [turmasFiltradas, setTurmasFiltradas] = useState([]);
  const [turmaId, setTurmaId] = useState("");
  const [alunos, setAlunos] = useState([]);
  const [alunoId, setAlunoId] = useState("");
  const [relatorio, setRelatorio] = useState(null);
  const [loading, setLoading] = useState(false);
  const [registrando, setRegistrando] = useState(false);
  const [encaminhamentos, setEncaminhamentos] = useState([]);
  const [tipoNotificacao, setTipoNotificacao] = useState("INFREQUENCIA_LDB_30PCT");
  const [motivoRelato, setMotivoRelato] = useState("");
  const [aviso, setAviso] = useState(null);

  const canSigiloSaudeMental = Boolean(
    relatorio?.pode_acessar_sigilo_saude_mental ??
      PERFIS_SIGILO_SAUDE_MENTAL.includes(perfilLocal)
  );

  const modalidadesDisponiveis = useMemo(
    () =>
      MODALIDADES_NOTIFICACAO.filter(
        (m) => !m.sigiloso || canSigiloSaudeMental
      ),
    [canSigiloSaudeMental]
  );

  const modalidadeAtual = useMemo(
    () =>
      MODALIDADES_NOTIFICACAO.find((m) => m.value === tipoNotificacao) ||
      MODALIDADES_NOTIFICACAO[0],
    [tipoNotificacao]
  );

  const carregarEncaminhamentos = useCallback(() => {
    if (!escolaId) return;
    api
      .get("/frequencia/conselho-tutelar/encaminhamentos", {
        params: { escola_id: escolaId },
      })
      .then((r) => setEncaminhamentos(Array.isArray(r.data) ? r.data : []))
      .catch(() => setEncaminhamentos([]));
  }, [escolaId]);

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
    setAlunoId("");
  }, [turno, turmas]);

  useEffect(() => {
    if (!turmaId) {
      setAlunos([]);
      return;
    }
    api
      .get(`/turmas/${turmaId}/alunos`)
      .then((r) => setAlunos(r.data?.alunos || r.data || []))
      .catch(() => setAlunos([]));
  }, [turmaId]);

  useEffect(() => {
    carregarEncaminhamentos();
  }, [carregarEncaminhamentos]);

  useEffect(() => {
    if (!canSigiloSaudeMental && tipoNotificacao === "PROTECAO_SAUDE_MENTAL_AUTOMUTILACAO") {
      setTipoNotificacao("INFREQUENCIA_LDB_30PCT");
    }
  }, [canSigiloSaudeMental, tipoNotificacao]);

  const gerarRelatorio = async () => {
    if (!alunoId) return;
    setLoading(true);
    setAviso(null);
    try {
      const r = await api.get("/frequencia/conselho-tutelar/relatorio", {
        params: { escola_id: escolaId, aluno_id: alunoId },
      });
      const data = r.data || null;
      setRelatorio(data);
      if (data && !motivoRelato.trim() && tipoNotificacao === "INFREQUENCIA_LDB_30PCT") {
        const pct = fmtPct(data.percentual_faltas_nao_justificadas_ano, 2);
        const limiar = fmtPct(data.limiar_ct_percentual, 1);
        setMotivoRelato(
          `Estudante contabiliza ${data.nao_justificadas || 0} falta(s) não justificada(s) (${pct} da carga anual de ${data.carga_anual_referencia_aulas || 1000} aulas; limiar legal de notificação: ${limiar}), com ${data.busca_ativa_total || 0} registro(s) prévio(s) de busca ativa familiar.`
        );
      }
    } catch (err) {
      setRelatorio(null);
      setAviso({
        tipo: "erro",
        texto: err.response?.data?.message || err.response?.data?.error || "Erro ao carregar relatório.",
      });
    } finally {
      setLoading(false);
    }
  };

  const registrarEncaminhamento = async () => {
    if (!alunoId) return;
    const exigeRelato =
      tipoNotificacao === "VIOLENCIA_ESCOLAR" ||
      tipoNotificacao === "PROTECAO_SAUDE_MENTAL_AUTOMUTILACAO";

    if (exigeRelato && !motivoRelato.trim()) {
      setAviso({
        tipo: "erro",
        texto:
          "Para notificações de Violência Escolar ou Proteção à Saúde Mental, preencha a síntese objetiva dos fatos e providências adotadas.",
      });
      return;
    }

    setRegistrando(true);
    setAviso(null);
    try {
      await api.post("/frequencia/conselho-tutelar/encaminhamentos", {
        escola_id: escolaId,
        aluno_id: alunoId,
        turma_id: turmaId || relatorio?.turma_id || null,
        tipo_notificacao: tipoNotificacao,
        motivo: motivoRelato.trim() || modalidadeAtual.curto,
      });
      setAviso({
        tipo: "sucesso",
        texto: "Encaminhamento ao Conselho Tutelar registrado com rastreabilidade completa.",
      });
      carregarEncaminhamentos();
    } catch (err) {
      setAviso({
        tipo: "erro",
        texto:
          err.response?.data?.message ||
          err.response?.data?.error ||
          err.message ||
          "Erro ao registrar encaminhamento.",
      });
    } finally {
      setRegistrando(false);
    }
  };

  const aluno = alunos.find((a) => String(a.id) === String(alunoId));
  const getModalidadeInfo = (tipo) =>
    MODALIDADES_NOTIFICACAO.find((m) => m.value === tipo) || MODALIDADES_NOTIFICACAO[0];

  return (
    <div style={{ maxWidth: 1220, margin: "0 auto" }}>
      {/* Regras de impressão para gerar Ofício Institucional limpo */}
      <style>{`
        @media print {
          .ct-no-print { display: none !important; }
          .ct-print-sheet {
            box-shadow: none !important;
            border: 1.5px solid #1e293b !important;
            padding: 20px !important;
            margin: 0 !important;
          }
        }
      `}</style>

      {/* Header */}
      <div
        className="ct-no-print"
        style={{
          background: "linear-gradient(135deg, #7f1d1d 0%, #991b1b 55%, #dc2626 100%)",
          borderRadius: 16,
          padding: "28px 32px",
          marginBottom: 24,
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
            ⚖️
          </div>
          <div>
            <h1 style={{ fontSize: "1.5rem", fontWeight: 800, margin: 0 }}>
              Conselho Tutelar — Notificações Obrigatórias
            </h1>
            <p style={{ margin: "4px 0 0", opacity: 0.9, fontSize: "0.84rem" }}>
              {FUNDAMENTO_LEGAL_CABECALHO}
            </p>
          </div>
        </div>
      </div>

      {/* Seleção do aluno */}
      <div
        className="ct-no-print"
        style={{
          background: "#fff",
          borderRadius: 14,
          padding: "20px 24px",
          marginBottom: 22,
          boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
          border: "1px solid #e5e7eb",
        }}
      >
        <h3
          style={{
            fontSize: "0.95rem",
            fontWeight: 700,
            color: "#1e293b",
            marginBottom: 16,
            marginTop: 0,
          }}
        >
          📋 1. Selecionar Estudante e Modalidade Legal
        </h3>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "flex-end" }}>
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
              onChange={(e) => {
                setTurno(e.target.value);
                setTurmaId("");
                setAlunoId("");
                setRelatorio(null);
              }}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                border: "1.5px solid #d1d5db",
                background: "#f8fafc",
                fontSize: "0.88rem",
                fontWeight: 600,
                minWidth: 155,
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
              onChange={(e) => {
                setTurmaId(e.target.value);
                setAlunoId("");
                setRelatorio(null);
              }}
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
              <option value="">Selecione a turma ({turmasFiltradas.length})</option>
              {turmasFiltradas.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.turma || t.nome}
                </option>
              ))}
            </select>
          </div>

          <div style={{ flex: 1, minWidth: 260 }}>
            <label
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                color: "#374151",
                marginBottom: 6,
                display: "block",
              }}
            >
              Estudante
            </label>
            <select
              value={alunoId}
              onChange={(e) => {
                setAlunoId(e.target.value);
                setRelatorio(null);
                setMotivoRelato("");
                setAviso(null);
              }}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 10,
                border: "1.5px solid #d1d5db",
                background: "#f8fafc",
                fontSize: "0.88rem",
                fontWeight: 600,
              }}
            >
              <option value="">Selecione o estudante</option>
              {alunos.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome || a.estudante}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={gerarRelatorio}
            disabled={!alunoId || loading}
            style={{
              padding: "10px 24px",
              borderRadius: 10,
              border: "none",
              background: !alunoId
                ? "#94a3b8"
                : "linear-gradient(135deg, #991b1b, #dc2626)",
              color: "#fff",
              fontWeight: 700,
              fontSize: "0.88rem",
              cursor: !alunoId ? "not-allowed" : "pointer",
              boxShadow: alunoId ? "0 2px 8px rgba(220,38,38,0.3)" : "none",
            }}
          >
            {loading ? "Carregando..." : "⚖️ Carregar Dossiê & Ofício"}
          </button>
        </div>
      </div>

      {/* Feedback de operação */}
      {aviso && (
        <div
          className="ct-no-print"
          style={{
            background: aviso.tipo === "sucesso" ? "#ecfdf5" : "#fef2f2",
            border: `1.5px solid ${aviso.tipo === "sucesso" ? "#6ee7b7" : "#fca5a5"}`,
            color: aviso.tipo === "sucesso" ? "#065f46" : "#991b1b",
            borderRadius: 12,
            padding: "12px 18px",
            marginBottom: 18,
            fontWeight: 700,
            fontSize: "0.86rem",
          }}
        >
          {aviso.tipo === "sucesso" ? "✅ " : "⚠️ "}
          {aviso.texto}
        </div>
      )}

      {/* Relatório / Ofício gerado */}
      {relatorio && (
        <div
          className="ct-print-sheet"
          style={{
            background: "#fff",
            borderRadius: 14,
            padding: "28px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
            border: "1px solid #e5e7eb",
            marginBottom: 24,
          }}
        >
          {/* Tarja de Sigilo LGPD quando modalidade sensível */}
          {modalidadeAtual.sigiloso && (
            <div
              style={{
                background: "#581c87",
                color: "#fff",
                borderRadius: 10,
                padding: "12px 18px",
                marginBottom: 18,
                fontSize: "0.8rem",
                fontWeight: 800,
                letterSpacing: "0.02em",
              }}
            >
              🔒 CARÁTER SIGILOSO — PROTEÇÃO DE DADOS PESSOAIS SENSÍVEIS DE CRIANÇA E ADOLESCENTE (Arts. 11 e 14 da Lei nº 13.709/2018 - LGPD). ACESSO RESTRITO À DIREÇÃO, ORIENTAÇÃO EDUCACIONAL, PSICOLOGIA ESCOLAR E CONSELHO TUTELAR.
            </div>
          )}

          {/* Cabeçalho Oficial do Ofício */}
          <div
            style={{
              background: modalidadeAtual.bg,
              borderRadius: 12,
              padding: "20px 24px",
              border: `1.5px solid ${modalidadeAtual.border}`,
              marginBottom: 22,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 16,
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    color: modalidadeAtual.cor,
                    letterSpacing: "0.06em",
                    marginBottom: 4,
                  }}
                >
                  Ofício de Notificação Obrigatória ao Conselho Tutelar · Ano Letivo {ANO_LETIVO}
                </div>
                <h3
                  style={{
                    margin: 0,
                    fontSize: "1.15rem",
                    fontWeight: 800,
                    color: "#1e293b",
                  }}
                >
                  {modalidadeAtual.curto}
                </h3>
                <p style={{ margin: "6px 0 0", fontSize: "0.88rem", color: "#334155" }}>
                  Estudante:{" "}
                  <strong>{aluno?.nome || aluno?.estudante || relatorio.aluno_nome || "—"}</strong>{" "}
                  | Turma: <strong>{relatorio.turma_nome || "—"}</strong> | Carga Anual Ref.:{" "}
                  <strong>{relatorio.carga_anual_referencia_aulas || 1000} aulas</strong>
                </p>
                <p
                  style={{
                    margin: "6px 0 0",
                    fontSize: "0.8rem",
                    fontWeight: 700,
                    color: modalidadeAtual.cor,
                  }}
                >
                  {relatorio.fundamento_legal || FUNDAMENTO_LEGAL_CABECALHO}
                </p>
              </div>

              <div className="ct-no-print" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  onClick={registrarEncaminhamento}
                  disabled={registrando}
                  style={{
                    padding: "9px 18px",
                    borderRadius: 10,
                    border: "none",
                    background: registrando
                      ? "#94a3b8"
                      : `linear-gradient(135deg, ${modalidadeAtual.cor}, #991b1b)`,
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: "0.83rem",
                    cursor: registrando ? "wait" : "pointer",
                  }}
                >
                  {registrando ? "Registrando..." : "📤 Registrar Encaminhamento"}
                </button>
                <button
                  onClick={() => window.print()}
                  style={{
                    padding: "9px 18px",
                    borderRadius: 10,
                    border: "1.5px solid #cbd5e1",
                    background: "#fff",
                    color: "#1e293b",
                    fontWeight: 700,
                    fontSize: "0.83rem",
                    cursor: "pointer",
                  }}
                >
                  🖨️ Imprimir Ofício
                </button>
              </div>
            </div>
          </div>

          {/* Alerta automático de enquadramento legal da Lei 15.231/2025 e Pé-de-Meia */}
          {(relatorio.alerta_conselho_tutelar_obrigatorio ||
            relatorio.risco_reprovacao_infrequencia ||
            relatorio.alerta_pe_de_meia_abaixo_80) && (
            <div
              style={{
                background: relatorio.risco_reprovacao_infrequencia ? "#fef2f2" : "#fff1f2",
                border: "1.5px solid #fda4af",
                borderRadius: 12,
                padding: "14px 18px",
                marginBottom: 20,
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              {relatorio.alerta_conselho_tutelar_obrigatorio && (
                <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#991b1b" }}>
                  ⚖️ GATILHO OBRIGATÓRIO ATINGIDO (Lei nº 15.231/2025): O estudante acumula{" "}
                  {fmtPct(relatorio.percentual_faltas_nao_justificadas_ano, 2)} de faltas não
                  justificadas sobre a carga horária anual ({relatorio.carga_anual_referencia_aulas}{" "}
                  aulas), superando o teto legal de notificação de{" "}
                  {fmtPct(relatorio.limiar_ct_percentual, 1)}.
                </div>
              )}
              {relatorio.risco_reprovacao_infrequencia && (
                <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#7f1d1d" }}>
                  🚨 RISCO DE RETENÇÃO POR INFREQUÊNCIA (LDB): Percentual superior ao limite máximo
                  anual de {fmtPct(relatorio.limite_reprovacao_percentual, 1)}.
                </div>
              )}
              {relatorio.alerta_pe_de_meia_abaixo_80 && (
                <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#c2410c" }}>
                  ⚠️ ALERTA PROGRAMA PÉ-DE-MEIA (Lei nº 14.818/2024): Frequência mensal atual em{" "}
                  {fmtPct(relatorio.frequencia_mes_atual_percentual, 1)} (abaixo do mínimo de 80%
                  para manutenção do incentivo financeiro).
                </div>
              )}
            </div>
          )}

          {/* Configuração da Modalidade Legal e Relato Técnico */}
          <div
            style={{
              background: "#f8fafc",
              borderRadius: 12,
              padding: "18px 20px",
              border: "1px solid #e2e8f0",
              marginBottom: 24,
            }}
          >
            <div className="ct-no-print" style={{ marginBottom: 14 }}>
              <label
                style={{
                  fontSize: "0.76rem",
                  fontWeight: 800,
                  color: "#334155",
                  textTransform: "uppercase",
                  display: "block",
                  marginBottom: 6,
                }}
              >
                Categoria Legal da Notificação (Art. 12, VIII da LDB / Lei nº 15.231/2025)
              </label>
              <select
                value={tipoNotificacao}
                onChange={(e) => setTipoNotificacao(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: 10,
                  border: `1.5px solid ${modalidadeAtual.border}`,
                  background: "#fff",
                  fontSize: "0.88rem",
                  fontWeight: 700,
                  color: "#1e293b",
                }}
              >
                {modalidadesDisponiveis.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <div style={{ fontSize: "0.76rem", color: "#475569", marginTop: 6 }}>
                {modalidadeAtual.descricao}
              </div>
            </div>

            <div>
              <label
                style={{
                  fontSize: "0.76rem",
                  fontWeight: 800,
                  color: "#334155",
                  textTransform: "uppercase",
                  display: "block",
                  marginBottom: 6,
                }}
              >
                Síntese Fática e Providências Adotadas pela Escola
              </label>
              <textarea
                rows={3}
                value={motivoRelato}
                onChange={(e) => setMotivoRelato(e.target.value)}
                placeholder={
                  modalidadeAtual.sigiloso
                    ? "Descreva de forma objetiva e protetiva os fatos observados e o acolhimento inicial realizado, observando o princípio da minimização de dados sensíveis (Arts. 6º, III, 11 e 14 da LGPD)..."
                    : "Descreva o motivo do encaminhamento, tentativas de contato com os responsáveis e encaminhamentos pedagógicos prévios..."
                }
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: 10,
                  border: "1.5px solid #cbd5e1",
                  background: "#fff",
                  fontSize: "0.86rem",
                  color: "#1e293b",
                  resize: "vertical",
                  boxSizing: "border-box",
                }}
              />
            </div>
          </div>

          {/* Indicadores de Frequência e Busca Ativa */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
              gap: 14,
              marginBottom: 24,
            }}
          >
            {[
              {
                label: "Faltas Totais (Ano)",
                value: relatorio.total_faltas || 0,
                sub: `Carga ref.: ${relatorio.carga_anual_referencia_aulas || 1000} aulas`,
                icon: "📊",
                cor: "#475569",
              },
              {
                label: "Aulas Justificadas",
                value: relatorio.justificadas || 0,
                sub: `${relatorio.dias_atestado || 0} dia(s) de atestado`,
                icon: "📋",
                cor: "#16a34a",
              },
              {
                label: "Faltas Não Justificadas",
                value: relatorio.nao_justificadas || 0,
                sub: `${fmtPct(relatorio.percentual_faltas_nao_justificadas_ano, 2)} da carga anual`,
                icon: "⚠️",
                cor: relatorio.alerta_conselho_tutelar_obrigatorio ? "#dc2626" : "#d97706",
              },
              {
                label: "Limiar Legal CT",
                value: fmtPct(relatorio.limiar_ct_percentual, 1),
                sub: relatorio.alerta_conselho_tutelar_obrigatorio
                  ? "Gatilho Lei 15.231 ATIVO"
                  : "Abaixo do gatilho legal",
                icon: "⚖️",
                cor: relatorio.alerta_conselho_tutelar_obrigatorio ? "#991b1b" : "#0f766e",
              },
              {
                label: "Busca Ativa Familiar",
                value: relatorio.busca_ativa_total || 0,
                sub: "Tentativas registradas",
                icon: "📞",
                cor: "#2563eb",
              },
              ...(relatorio.elegivel_pe_de_meia
                ? [
                    {
                      label: "Pé-de-Meia (Mês Atual)",
                      value:
                        typeof relatorio.frequencia_mes_atual_percentual === "number"
                          ? fmtPct(relatorio.frequencia_mes_atual_percentual, 1)
                          : "S/ chamada",
                      sub: relatorio.alerta_pe_de_meia_abaixo_80
                        ? "Abaixo de 80% (Risco benefício)"
                        : "Mínimo legal: 80%/mês",
                      icon: "🎓",
                      cor: relatorio.alerta_pe_de_meia_abaixo_80 ? "#c2410c" : "#15803d",
                    },
                  ]
                : []),
            ].map((item, i) => (
              <div
                key={i}
                style={{
                  background: `${item.cor}08`,
                  borderRadius: 12,
                  padding: "14px 16px",
                  border: `1px solid ${item.cor}25`,
                }}
              >
                <div
                  style={{
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    color: item.cor,
                    marginBottom: 4,
                  }}
                >
                  {item.icon} {item.label}
                </div>
                <div style={{ fontSize: "1.55rem", fontWeight: 900, color: item.cor }}>
                  {item.value}
                </div>
                <div style={{ fontSize: "0.71rem", color: "#64748b", marginTop: 3 }}>
                  {item.sub}
                </div>
              </div>
            ))}
          </div>

          {/* Histórico de Justificativas */}
          {relatorio.justificativas?.length > 0 && (
            <div style={{ marginBottom: 24 }}>
              <h4
                style={{
                  fontSize: "0.9rem",
                  fontWeight: 700,
                  color: "#1e293b",
                  marginBottom: 12,
                }}
              >
                📋 Histórico de Justificativas e Atestados
              </h4>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc" }}>
                      {["Tipo", "Período", "Dias", "Observação"].map((h) => (
                        <th
                          key={h}
                          style={{
                            padding: "10px 14px",
                            textAlign: "left",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            color: "#475569",
                            borderBottom: "2px solid #e2e8f0",
                          }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {relatorio.justificativas.map((j, i) => (
                      <tr key={j.id || i} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "10px 14px", fontSize: "0.85rem", fontWeight: 600 }}>
                          {j.tipo_label || j.tipo}
                        </td>
                        <td style={{ padding: "10px 14px", fontSize: "0.85rem", color: "#475569" }}>
                          {fmtDataBR(j.data_inicio)} — {fmtDataBR(j.data_fim)}
                        </td>
                        <td style={{ padding: "10px 14px", fontSize: "0.85rem", fontWeight: 700 }}>
                          {j.dias}
                        </td>
                        <td style={{ padding: "10px 14px", fontSize: "0.82rem", color: "#64748b" }}>
                          {j.observacao || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Histórico de Busca Ativa */}
          {relatorio.busca_ativa?.length > 0 && (
            <div style={{ marginBottom: 24 }}>
              <h4
                style={{
                  fontSize: "0.9rem",
                  fontWeight: 700,
                  color: "#1e293b",
                  marginBottom: 12,
                }}
              >
                🔍 Histórico de Busca Ativa Escolar
              </h4>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc" }}>
                      {["Data", "Meio", "Resultado", "Observação"].map((h) => (
                        <th
                          key={h}
                          style={{
                            padding: "10px 14px",
                            textAlign: "left",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            color: "#475569",
                            borderBottom: "2px solid #e2e8f0",
                          }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {relatorio.busca_ativa.map((b, i) => (
                      <tr key={b.id || i} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "10px 14px", fontSize: "0.85rem" }}>
                          {fmtDataBR(b.data_contato)}
                        </td>
                        <td style={{ padding: "10px 14px", fontSize: "0.85rem" }}>
                          {b.meio_contato}
                        </td>
                        <td style={{ padding: "10px 14px", fontSize: "0.85rem", fontWeight: 600 }}>
                          {b.resultado}
                        </td>
                        <td style={{ padding: "10px 14px", fontSize: "0.82rem", color: "#64748b" }}>
                          {b.observacao || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Rodapé de assinatura para impressão do ofício */}
          <div
            style={{
              marginTop: 28,
              paddingTop: 18,
              borderTop: "1px dashed #cbd5e1",
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 24,
              fontSize: "0.78rem",
              color: "#475569",
            }}
          >
            <div>
              Documento emitido em {new Date().toLocaleDateString("pt-BR")} ·{" "}
              {FUNDAMENTO_LEGAL_CABECALHO}
            </div>
            <div style={{ minWidth: 240, textAlign: "center" }}>
              _______________________________________________
              <div style={{ marginTop: 4, fontWeight: 700 }}>
                Dirigente Escolar / Responsável Institucional
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Encaminhamentos anteriores */}
      {encaminhamentos.length > 0 && (
        <div
          className="ct-no-print"
          style={{
            background: "#fff",
            borderRadius: 14,
            padding: "24px 28px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
            border: "1px solid #e5e7eb",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
              marginBottom: 16,
            }}
          >
            <h3 style={{ fontSize: "0.95rem", fontWeight: 700, color: "#1e293b", margin: 0 }}>
              📤 Histórico Auditável de Encaminhamentos ao Conselho Tutelar
            </h3>
            {!canSigiloSaudeMental && (
              <span style={{ fontSize: "0.74rem", color: "#64748b" }}>
                🔒 Registros sob sigilo de saúde mental (LGPD Arts. 11 e 14) são restritos à Direção/Orientação/Psicologia.
              </span>
            )}
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0" }}>
                  {[
                    "Estudante",
                    "Turma",
                    "Modalidade Legal",
                    "Síntese / Motivo",
                    "Data",
                    "Registrado por",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "12px 14px",
                        textAlign: "left",
                        fontSize: "0.73rem",
                        fontWeight: 700,
                        color: "#475569",
                        textTransform: "uppercase",
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {encaminhamentos.map((e, i) => {
                  const mod = getModalidadeInfo(e.tipo_notificacao);
                  return (
                    <tr key={e.id || i} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "13px 14px", fontWeight: 700, color: "#1e293b", fontSize: "0.86rem" }}>
                        {e.aluno_nome || "—"}
                      </td>
                      <td style={{ padding: "13px 14px", color: "#64748b", fontSize: "0.84rem" }}>
                        {e.turma_nome || "—"}
                      </td>
                      <td style={{ padding: "13px 14px" }}>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            padding: "3px 9px",
                            borderRadius: 7,
                            fontSize: "0.73rem",
                            fontWeight: 800,
                            background: mod.bg,
                            color: mod.cor,
                            border: `1px solid ${mod.border}`,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {mod.curto}
                        </span>
                      </td>
                      <td
                        style={{
                          padding: "13px 14px",
                          color: "#475569",
                          fontSize: "0.81rem",
                          maxWidth: 320,
                        }}
                      >
                        {e.motivo || "—"}
                      </td>
                      <td style={{ padding: "13px 14px", color: "#475569", fontSize: "0.83rem", whiteSpace: "nowrap" }}>
                        {fmtDataBR(e.criado_em)}
                      </td>
                      <td style={{ padding: "13px 14px", color: "#334155", fontWeight: 600, fontSize: "0.83rem" }}>
                        {e.registrado_por_nome || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
