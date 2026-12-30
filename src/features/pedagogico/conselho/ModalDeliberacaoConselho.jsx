// features/pedagogico/conselho/ModalDeliberacaoConselho.jsx
// ============================================================================
// Modal de Deliberação Soberana & Ata do Conselho de Classe
// Adequação Normativa: Resolução nº 2/2023–CEDF (c/c Res. 1/2025 e 4/2025–CEDF),
// Portarias SEEDF nº 180/2019 e nº 38/2020, e Art. 31, I da LDB.
// 100% White-Label para escolas particulares (sem vocabulário BIA/SEEDF).
// ============================================================================

import React, { useState, useEffect, useCallback } from "react";
import api from "../../../services/api";

const STATUS_BADGE_MAP = {
  APROVADO: { label: "Aprovado", bg: "#dcfce7", text: "#166534", border: "#86efac" },
  APROVADO_CONSELHO: { label: "Aprovado pelo Conselho", bg: "#d1fae5", text: "#065f46", border: "#6ee7b7" },
  PROGRESSAO_CONTINUADA_CICLO: { label: "Progressão Continuada (Ciclo)", bg: "#ccfbf1", text: "#115e59", border: "#5eead4" },
  APROVADO_COM_DEPENDENCIA: { label: "Progressão Parcial / Dependência", bg: "#fef3c7", text: "#92400e", border: "#fcd34d" },
  RETIDO_RENDIMENTO: { label: "Retido por Rendimento", bg: "#fee2e2", text: "#991b1b", border: "#fca5a5" },
  RETIDO_INFREQUENCIA: { label: "Retido por Infrequência", bg: "#ffe4e6", text: "#9f1239", border: "#fda4af" },
  PROMOVIDO_RELATORIO_DESCRITIVO: { label: "Promovido (Relatório Descritivo)", bg: "#dcfce7", text: "#166534", border: "#86efac" },
  RECLASSIFICADO: { label: "Reclassificado", bg: "#dbeafe", text: "#1e40af", border: "#93c5fd" },
};

export function obterEstiloDeliberacao(status) {
  return (
    STATUS_BADGE_MAP[status] || {
      label: status || "Pendente",
      bg: "#f1f5f9",
      text: "#475569",
      border: "#cbd5e1",
    }
  );
}

const fmtPt = (v) => Number(v || 0).toFixed(1).replace(".", ",");

export default function ModalDeliberacaoConselho({
  open,
  turma,
  anoLetivo,
  alunoFocoId = null,
  onClose,
  onSaved,
}) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fechandoAta, setFechandoAta] = useState(false);
  const [confirmarFecharAta, setConfirmarFecharAta] = useState(false);
  const [reabrindoAta, setReabrindoAta] = useState(false);
  const [motivoReabertura, setMotivoReabertura] = useState("");
  const [mostrarReabrirBox, setMostrarReabrirBox] = useState(false);

  const [erro, setErro] = useState(null);
  const [msgSucesso, setMsgSucesso] = useState(null);

  const [politica, setPolitica] = useState(null);
  const [ata, setAta] = useState({ fechada: false });
  const [podeDeliberar, setPodeDeliberar] = useState(false);
  const [podeReabrirAta, setPodeReabrirAta] = useState(false);
  const [disciplinas, setDisciplinas] = useState([]);
  const [alunos, setAlunos] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [busca, setBusca] = useState("");

  const carregar = useCallback(async () => {
    if (!open || !turma?.id) return;
    setLoading(true);
    setErro(null);
    try {
      const { data } = await api.get("/api/conselho/deliberacoes", {
        params: { turma_id: turma.id, ano_letivo: anoLetivo, periodo: "FINAL" },
      });
      if (data?.ok) {
        setPolitica(data.politica_avaliativa || null);
        setAta(data.ata || { fechada: false });
        setPodeDeliberar(Boolean(data.pode_deliberar));
        setPodeReabrirAta(Boolean(data.pode_reabrir_ata));
        setDisciplinas(data.disciplinas || []);
        const lista = data.alunos || [];
        setAlunos(lista);

        const novoDraft = {};
        for (const al of lista) {
          if (al.deliberacao) {
            novoDraft[al.aluno_id] = {
              deliberacao_status: al.deliberacao.deliberacao_status,
              disciplinas_dependencia: al.deliberacao.disciplinas_dependencia || [],
              fundamentacao_pedagogica: al.deliberacao.fundamentacao_pedagogica || "",
              salvo: true,
            };
          } else {
            const sug = al.sugestao_automatica || {};
            novoDraft[al.aluno_id] = {
              deliberacao_status: sug.status_sugerido || "APROVADO",
              disciplinas_dependencia:
                sug.status_sugerido === "APROVADO_COM_DEPENDENCIA"
                  ? (sug.disciplinas_abaixo_media || []).map((d) => ({
                      disciplina_id: d.disciplina_id,
                      nome: d.nome,
                    }))
                  : [],
              fundamentacao_pedagogica: "",
              salvo: false,
            };
          }
        }
        setDrafts(novoDraft);
      } else {
        setErro(data?.error || "Não foi possível carregar as deliberações da turma.");
      }
    } catch (err) {
      setErro(err?.response?.data?.error || "Erro de comunicação ao carregar deliberações.");
    } finally {
      setLoading(false);
    }
  }, [open, turma?.id, anoLetivo]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  if (!open) return null;

  const bloqueadoEdicao = Boolean(ata?.fechada) || !podeDeliberar;
  const maxDeps = Number(politica?.max_dependencias || 0);
  const opcoesPermitidas = politica?.opcoes_deliberacao || [];

  const atualizarDraft = (alunoId, patch) => {
    if (bloqueadoEdicao) return;
    setDrafts((prev) => {
      const atual = prev[alunoId] || {
        deliberacao_status: "APROVADO",
        disciplinas_dependencia: [],
        fundamentacao_pedagogica: "",
      };
      const prox = { ...atual, ...patch };
      if (prox.deliberacao_status !== "APROVADO_COM_DEPENDENCIA") {
        prox.disciplinas_dependencia = [];
      }
      return { ...prev, [alunoId]: prox };
    });
  };

  const toggleDependencia = (alunoId, disc) => {
    if (bloqueadoEdicao) return;
    const atual = drafts[alunoId]?.disciplinas_dependencia || [];
    const jaTem = atual.some((d) => Number(d.disciplina_id) === Number(disc.id));
    if (jaTem) {
      atualizarDraft(alunoId, {
        disciplinas_dependencia: atual.filter((d) => Number(d.disciplina_id) !== Number(disc.id)),
      });
    } else {
      if (maxDeps > 0 && atual.length >= maxDeps) {
        setErro(`Limite legal atingido: esta etapa permite no máximo ${maxDeps} dependência(s).`);
        return;
      }
      setErro(null);
      atualizarDraft(alunoId, {
        disciplinas_dependencia: [...atual, { disciplina_id: Number(disc.id), nome: disc.nome }],
      });
    }
  };

  const handleSalvarLote = async () => {
    if (bloqueadoEdicao || saving) return;
    setSaving(true);
    setErro(null);
    setMsgSucesso(null);
    try {
      const payloadItens = alunos.map((al) => {
        const d = drafts[al.aluno_id] || {};
        return {
          aluno_id: al.aluno_id,
          aluno_codigo: al.aluno_codigo,
          deliberacao_status: d.deliberacao_status,
          disciplinas_dependencia: d.disciplinas_dependencia || [],
          fundamentacao_pedagogica: d.fundamentacao_pedagogica || "",
        };
      });

      const { data } = await api.put("/api/conselho/deliberacoes/lote", {
        turma_id: turma.id,
        ano_letivo: anoLetivo,
        periodo: "FINAL",
        deliberacoes: payloadItens,
      });

      if (data?.ok) {
        setMsgSucesso(data.message || "Deliberações salvas com sucesso!");
        await carregar();
        if (onSaved) onSaved();
      } else {
        setErro(data?.error || "Erro ao salvar deliberações.");
      }
    } catch (err) {
      setErro(err?.response?.data?.error || "Não foi possível gravar as deliberações.");
    } finally {
      setSaving(false);
    }
  };

  const handleFecharAta = async () => {
    if (fechandoAta) return;
    setFechandoAta(true);
    setErro(null);
    setMsgSucesso(null);
    try {
      const { data } = await api.post("/api/conselho/ata/fechar", {
        turma_id: turma.id,
        ano_letivo: anoLetivo,
        periodo: "FINAL",
      });
      if (data?.ok) {
        setConfirmarFecharAta(false);
        setMsgSucesso(data.message || "Ata encerrada com sucesso!");
        await carregar();
        if (onSaved) onSaved();
      } else {
        setErro(data?.error || "Erro ao encerrar Ata.");
      }
    } catch (err) {
      setErro(err?.response?.data?.error || "Falha ao encerrar Ata do Conselho.");
    } finally {
      setFechandoAta(false);
    }
  };

  const handleReabrirAta = async () => {
    if (!motivoReabertura.trim() || reabrindoAta) return;
    setReabrindoAta(true);
    setErro(null);
    try {
      const { data } = await api.post("/api/conselho/ata/reabrir", {
        turma_id: turma.id,
        ano_letivo: anoLetivo,
        periodo: "FINAL",
        motivo: motivoReabertura.trim(),
      });
      if (data?.ok) {
        setMostrarReabrirBox(false);
        setMotivoReabertura("");
        setMsgSucesso(data.message || "Ata reaberta.");
        await carregar();
        if (onSaved) onSaved();
      } else {
        setErro(data?.error || "Não foi possível reabrir a Ata.");
      }
    } catch (err) {
      setErro(err?.response?.data?.error || "Erro ao reabrir Ata.");
    } finally {
      setReabrindoAta(false);
    }
  };

  const alunosVisiveis = alunos.filter((al) => {
    if (alunoFocoId && !busca && Number(al.aluno_id) !== Number(alunoFocoId)) {
      return true; // mantém todos visíveis mas destaca o aluno em foco no topo
    }
    if (!busca.trim()) return true;
    return String(al.nome || "").toLowerCase().includes(busca.trim().toLowerCase());
  });

  if (alunoFocoId && !busca.trim()) {
    alunosVisiveis.sort((a, b) => {
      const aF = Number(a.aluno_id) === Number(alunoFocoId) ? -1 : 0;
      const bF = Number(b.aluno_id) === Number(alunoFocoId) ? -1 : 0;
      return aF - bF;
    });
  }

  const turmaNome = turma?.turma || turma?.nome || "";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 220,
        backgroundColor: "rgba(15, 23, 42, 0.72)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        padding: "20px 12px",
        overflowY: "auto",
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        style={{
          backgroundColor: "#ffffff",
          borderRadius: 16,
          width: "100%",
          maxWidth: 1180,
          maxHeight: "calc(100vh - 40px)",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 25px 60px rgba(0,0,0,0.3)",
          overflow: "hidden",
        }}
      >
        {/* Cabeçalho */}
        <div
          style={{
            padding: "18px 24px",
            background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)",
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: "0.7rem", fontWeight: 800, color: "#93c5fd", letterSpacing: "0.08em", textTransform: "uppercase" }}>
              Conselho de Classe Soberano · Resolução nº 2/2023–CEDF
            </div>
            <h2 style={{ margin: "2px 0 0", fontSize: "1.3rem", fontWeight: 800 }}>
              Deliberação Final &amp; Ata — Turma {turmaNome} ({anoLetivo})
            </h2>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {ata?.fechada ? (
              <span
                style={{
                  background: "#dcfce7",
                  color: "#166534",
                  border: "1px solid #86efac",
                  padding: "5px 12px",
                  borderRadius: 999,
                  fontSize: "0.75rem",
                  fontWeight: 800,
                }}
              >
                🔒 Ata Assinada ({ata.presidente_nome || "Presidente"})
              </span>
            ) : (
              <span
                style={{
                  background: "rgba(254, 243, 199, 0.2)",
                  color: "#fde68a",
                  border: "1px solid rgba(252, 211, 77, 0.4)",
                  padding: "5px 12px",
                  borderRadius: 999,
                  fontSize: "0.75rem",
                  fontWeight: 800,
                }}
              >
                ✍️ Ata em Aberto ({ata?.total_deliberados || 0}/{alunos.length} gravados)
              </span>
            )}
            <button
              onClick={onClose}
              style={{
                background: "rgba(255,255,255,0.14)",
                border: "1px solid rgba(255,255,255,0.28)",
                color: "#fff",
                width: 34,
                height: 34,
                borderRadius: 8,
                cursor: "pointer",
                fontWeight: 800,
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Faixa de Política Legal Ativa da Etapa */}
        {politica && (
          <div
            style={{
              padding: "10px 24px",
              background: politica.ano_intermediario_ciclo ? "#fffbeb" : "#f8fafc",
              borderBottom: "1px solid #e2e8f0",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 10,
              fontSize: "0.78rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", color: "#1e293b" }}>
              <strong>Política Vigente:</strong>
              <span style={{ background: "#e0e7ff", color: "#1e40af", padding: "2px 8px", borderRadius: 6, fontWeight: 700 }}>
                {politica.regime_progressao === "RELATORIO_DESCRITIVO"
                  ? "Educação Infantil — Relatório Descritivo (Art. 31, I LDB)"
                  : politica.regime_progressao === "CICLOS"
                  ? politica.bloco_ciclo_rotulo || "Progressão por Ciclos"
                  : `Regime Seriado · Média ${fmtPt(politica.media_aprovacao)}`}
              </span>
              {politica.permite_progressao_parcial && maxDeps > 0 && (
                <span style={{ background: "#fef3c7", color: "#92400e", padding: "2px 8px", borderRadius: 6, fontWeight: 700 }}>
                  Progressão Parcial: até {maxDeps} dependência(s)
                </span>
              )}
              {!politica.permite_retencao_rendimento && (
                <span style={{ background: "#fee2e2", color: "#991b1b", padding: "2px 8px", borderRadius: 6, fontWeight: 700 }}>
                  ⚖️ Vedada retenção por rendimento nesta etapa
                </span>
              )}
            </div>

            <input
              type="text"
              placeholder="Filtrar estudante..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              style={{
                padding: "5px 12px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                fontSize: "0.78rem",
                minWidth: 210,
              }}
            />
          </div>
        )}

        {/* Mensagens de erro / sucesso */}
        {erro && (
          <div style={{ margin: "10px 24px 0", padding: "10px 14px", borderRadius: 8, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "0.82rem", fontWeight: 700 }}>
            ⚠️ {erro}
          </div>
        )}
        {msgSucesso && (
          <div style={{ margin: "10px 24px 0", padding: "10px 14px", borderRadius: 8, background: "#f0fdf4", border: "1px solid #bbf7d0", color: "#15803d", fontSize: "0.82rem", fontWeight: 700 }}>
            {msgSucesso}
          </div>
        )}

        {/* Confirmação inline de fechamento ou reabertura da Ata */}
        {confirmarFecharAta && !ata?.fechada && (
          <div style={{ margin: "10px 24px 0", padding: "12px 16px", borderRadius: 10, background: "#fffbeb", border: "1.5px solid #f59e0b", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div style={{ fontSize: "0.82rem", color: "#78350f", fontWeight: 600 }}>
              <strong>Confirmar encerramento da Ata?</strong> Após assinada, as deliberações ficam bloqueadas para alteração (exceto reabertura formal pela Direção).
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => setConfirmarFecharAta(false)}
                style={{ padding: "6px 12px", borderRadius: 7, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontWeight: 700, fontSize: "0.78rem" }}
              >
                Cancelar
              </button>
              <button
                onClick={handleFecharAta}
                disabled={fechandoAta}
                style={{ padding: "6px 14px", borderRadius: 7, border: "none", background: "#059669", color: "#fff", cursor: "pointer", fontWeight: 800, fontSize: "0.78rem" }}
              >
                {fechandoAta ? "Assinando Ata..." : "✓ Assinar e Encerrar Ata"}
              </button>
            </div>
          </div>
        )}

        {mostrarReabrirBox && ata?.fechada && podeReabrirAta && (
          <div style={{ margin: "10px 24px 0", padding: "12px 16px", borderRadius: 10, background: "#fef2f2", border: "1.5px solid #f87171", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <input
              type="text"
              placeholder="Informe o motivo institucional para reabertura da Ata..."
              value={motivoReabertura}
              onChange={(e) => setMotivoReabertura(e.target.value)}
              style={{ flex: 1, minWidth: 260, padding: "7px 12px", borderRadius: 7, border: "1px solid #fca5a5", fontSize: "0.8rem" }}
            />
            <button
              onClick={() => setMostrarReabrirBox(false)}
              style={{ padding: "6px 12px", borderRadius: 7, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontWeight: 700, fontSize: "0.78rem" }}
            >
              Cancelar
            </button>
            <button
              onClick={handleReabrirAta}
              disabled={reabrindoAta || !motivoReabertura.trim()}
              style={{ padding: "6px 14px", borderRadius: 7, border: "none", background: "#dc2626", color: "#fff", cursor: "pointer", fontWeight: 800, fontSize: "0.78rem" }}
            >
              {reabrindoAta ? "Reabrindo..." : "🔓 Confirmar Reabertura"}
            </button>
          </div>
        )}

        {/* Corpo da tabela de estudantes */}
        <div style={{ flex: 1, overflowY: "auto", padding: "12px 24px" }}>
          {loading ? (
            <div style={{ padding: 50, textAlign: "center", color: "#64748b", fontWeight: 600 }}>
              Carregando consolidação anual e política do Conselho...
            </div>
          ) : alunosVisiveis.length === 0 ? (
            <div style={{ padding: 50, textAlign: "center", color: "#64748b", fontWeight: 600 }}>
              Nenhum estudante ativo encontrado.
            </div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
              <thead>
                <tr style={{ background: "#f1f5f9", color: "#1e293b", borderBottom: "2px solid #cbd5e1" }}>
                  <th style={{ padding: "9px 10px", textAlign: "left" }}>Estudante</th>
                  <th style={{ padding: "9px 10px", textAlign: "left", width: 220 }}>Componentes Abaixo da Média</th>
                  <th style={{ padding: "9px 10px", textAlign: "left", width: 270 }}>Deliberação Soberana</th>
                  <th style={{ padding: "9px 10px", textAlign: "left" }}>Dependências / Fundamentação em Ata</th>
                </tr>
              </thead>
              <tbody>
                {alunosVisiveis.map((al) => {
                  const d = drafts[al.aluno_id] || {};
                  const sug = al.sugestao_automatica || {};
                  const abaixo = sug.disciplinas_abaixo_media || [];
                  const isFoco = alunoFocoId && Number(al.aluno_id) === Number(alunoFocoId);
                  const isDep = d.deliberacao_status === "APROVADO_COM_DEPENDENCIA";
                  const exigeFund =
                    d.deliberacao_status === "APROVADO_CONSELHO" ||
                    d.deliberacao_status === "RECLASSIFICADO";

                  return (
                    <tr
                      key={al.aluno_id}
                      style={{
                        borderBottom: "1px solid #e2e8f0",
                        background: isFoco ? "#eff6ff" : "#ffffff",
                      }}
                    >
                      <td style={{ padding: "10px" }}>
                        <div style={{ fontWeight: 700, color: "#0f172a" }}>{al.nome}</div>
                        <div style={{ fontSize: "0.7rem", color: "#64748b" }}>
                          Código: {al.aluno_codigo} {d.salvo ? "· ✓ Gravado" : "· Sugestão automática"}
                        </div>
                      </td>

                      <td style={{ padding: "10px" }}>
                        {abaixo.length === 0 ? (
                          <span style={{ color: "#15803d", fontWeight: 700, fontSize: "0.75rem" }}>
                            ✓ Nenhum abaixo da média
                          </span>
                        ) : (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                            {abaixo.map((ab) => (
                              <span
                                key={ab.disciplina_id}
                                style={{
                                  background: "#fee2e2",
                                  color: "#991b1b",
                                  border: "1px solid #fca5a5",
                                  borderRadius: 5,
                                  padding: "1px 6px",
                                  fontSize: "0.7rem",
                                  fontWeight: 700,
                                }}
                              >
                                {ab.nome}: {fmtPt(ab.media)}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: "10px" }}>
                        <select
                          disabled={bloqueadoEdicao}
                          value={d.deliberacao_status || "APROVADO"}
                          onChange={(e) =>
                            atualizarDraft(al.aluno_id, { deliberacao_status: e.target.value })
                          }
                          style={{
                            width: "100%",
                            padding: "6px 8px",
                            borderRadius: 8,
                            border: "1px solid #94a3b8",
                            fontWeight: 700,
                            fontSize: "0.78rem",
                            backgroundColor: bloqueadoEdicao ? "#f1f5f9" : "#fff",
                          }}
                        >
                          {opcoesPermitidas.map((op) => (
                            <option key={op.codigo} value={op.codigo}>
                              {op.rotulo}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td style={{ padding: "10px" }}>
                        {isDep && (
                          <div style={{ marginBottom: 6 }}>
                            <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "#92400e", marginBottom: 3 }}>
                              Selecione até {maxDeps} disciplina(s) em dependência:
                            </div>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                              {disciplinas.map((disc) => {
                                const sel = (d.disciplinas_dependencia || []).some(
                                  (x) => Number(x.disciplina_id) === Number(disc.id)
                                );
                                return (
                                  <button
                                    key={disc.id}
                                    type="button"
                                    disabled={bloqueadoEdicao}
                                    onClick={() => toggleDependencia(al.aluno_id, disc)}
                                    style={{
                                      padding: "2px 7px",
                                      borderRadius: 6,
                                      fontSize: "0.68rem",
                                      fontWeight: 700,
                                      cursor: bloqueadoEdicao ? "not-allowed" : "pointer",
                                      border: sel ? "1.5px solid #d97706" : "1px solid #cbd5e1",
                                      background: sel ? "#fef3c7" : "#f8fafc",
                                      color: sel ? "#92400e" : "#475569",
                                    }}
                                  >
                                    {disc.abreviatura || disc.nome}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <input
                          type="text"
                          disabled={bloqueadoEdicao}
                          placeholder={
                            exigeFund
                              ? "Fundamentação pedagógica em Ata (obrigatória)..."
                              : "Observação / fundamentação em Ata (opcional)..."
                          }
                          value={d.fundamentacao_pedagogica || ""}
                          onChange={(e) =>
                            atualizarDraft(al.aluno_id, { fundamentacao_pedagogica: e.target.value })
                          }
                          style={{
                            width: "100%",
                            padding: "6px 10px",
                            borderRadius: 7,
                            border: exigeFund && !String(d.fundamentacao_pedagogica || "").trim()
                              ? "1.5px solid #f59e0b"
                              : "1px solid #cbd5e1",
                            fontSize: "0.76rem",
                          }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Rodapé de Ações */}
        <div
          style={{
            padding: "12px 24px",
            background: "#f8fafc",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
          }}
        >
          <div style={{ fontSize: "0.74rem", color: "#64748b" }}>
            {!podeDeliberar
              ? "Modo leitura: apenas Direção e Coordenação Pedagógica deliberam e encerram a Ata."
              : ata?.fechada
              ? `Ata encerrada em ${new Date(ata.ata_fechada_em).toLocaleString("pt-BR")}.`
              : "Revise as sugestões automáticas e salve antes de assinar e encerrar a Ata oficial."}
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {ata?.fechada && podeReabrirAta && !mostrarReabrirBox && (
              <button
                type="button"
                onClick={() => setMostrarReabrirBox(true)}
                style={{
                  padding: "8px 14px",
                  borderRadius: 8,
                  border: "1px solid #fca5a5",
                  background: "#fef2f2",
                  color: "#b91c1c",
                  fontWeight: 800,
                  fontSize: "0.8rem",
                  cursor: "pointer",
                }}
              >
                🔓 Reabrir Ata (Direção)
              </button>
            )}

            {!ata?.fechada && podeDeliberar && (
              <>
                <button
                  type="button"
                  disabled={saving || loading || alunos.length === 0}
                  onClick={handleSalvarLote}
                  style={{
                    padding: "8px 18px",
                    borderRadius: 8,
                    border: "none",
                    background: "#2563eb",
                    color: "#fff",
                    fontWeight: 800,
                    fontSize: "0.82rem",
                    cursor: saving ? "not-allowed" : "pointer",
                  }}
                >
                  {saving ? "Salvando..." : "💾 Salvar Deliberações"}
                </button>

                <button
                  type="button"
                  disabled={saving || loading || alunos.length === 0}
                  onClick={() => setConfirmarFecharAta(true)}
                  style={{
                    padding: "8px 18px",
                    borderRadius: 8,
                    border: "none",
                    background: "#059669",
                    color: "#fff",
                    fontWeight: 800,
                    fontSize: "0.82rem",
                    cursor: "pointer",
                  }}
                >
                  ⚖️ Encerrar Ata do Conselho
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: "#fff",
                color: "#334155",
                fontWeight: 700,
                fontSize: "0.82rem",
                cursor: "pointer",
              }}
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
