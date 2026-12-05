// features/pedagogico/conselho/ModalMapaNota.jsx
// ============================================================================
// Modal "Mapa de Nota" — versão PEDAGÓGICA (coordenação / direção)
//
// Governança de Edição em Conselho de Classe:
//  • Coordenadores / Orientadores / demais perfis: 100% somente leitura.
//  • Diretor / Vice-Diretor (`pode_editar_conselho === true` validado no backend):
//    pode clicar e editar células SOMENTE das disciplinas cujo diário já esteja
//    fechado/bloqueado (`bloqueios_disciplinas[disc.id]?.bloqueado === true`),
//    sincronizando atomicamente Diário (`notas_diario`) + Boletim (`notas`).
// ============================================================================

import React, { useState, useEffect, useCallback } from "react";
import api from "../../../services/api";
import ModalAjusteNotaConselho from "./ModalAjusteNotaConselho";

// ── Lógica de bimestre atual ────────────────────────────────────────────────
// Calendário escolar:
// Abr-Mai → 1  |  Jun-Ago → 2  |  Set-Out → 3  |  Nov-Dez → 4
function bimestreAtual() {
  const m = new Date().getMonth() + 1;
  if (m === 4 || m === 5) return 1;
  if (m === 6 || m === 7 || m === 8) return 2;
  if (m === 9 || m === 10) return 3;
  if (m === 11 || m === 12) return 4;
  return 1; // Jan-Mar
}

const BIMESTRES = [
  { valor: 1, label: "1º Bimestre" },
  { valor: 2, label: "2º Bimestre" },
  { valor: 3, label: "3º Bimestre" },
  { valor: 4, label: "4º Bimestre" },
];

// ── Cor da célula de nota ───────────────────────────────────────────────────
function corCelula(nota, flagged) {
  if (nota === null || nota === undefined) return { bg: "#f8fafc", text: "#94a3b8", border: "#e2e8f0" };
  if (flagged) return { bg: "#fef3c7", text: "#92400e", border: "#f59e0b" }; // amarelo = sinalizado por professor
  if (nota >= 7) return { bg: "#dcfce7", text: "#15803d", border: "#86efac" }; // verde
  if (nota < 5) return { bg: "#fee2e2", text: "#b91c1c", border: "#fca5a5" }; // vermelho
  return { bg: "#f8fafc", text: "#374151", border: "#e2e8f0" }; // neutro
}

export default function ModalMapaNotaPedagogico({ turma, anoLetivo, onClose }) {
  const [bimestre, setBimestre] = useState(bimestreAtual);
  const [loading, setLoading] = useState(false);
  const [alunos, setAlunos] = useState([]);
  const [disciplinas, setDisciplinas] = useState([]);
  const [notas, setNotas] = useState({});
  const [flags, setFlags] = useState(new Set());
  const [erro, setErro] = useState(null);

  // Governança Zero-Trust (fail-closed: inicia desabilitado até resposta da API)
  const [podeEditarConselho, setPodeEditarConselho] = useState(false);
  const [bloqueiosDisciplinas, setBloqueiosDisciplinas] = useState({});
  const [celulaEmEdicao, setCelulaEmEdicao] = useState(null);
  const [feedbackConselho, setFeedbackConselho] = useState(null);

  const carregar = useCallback(async () => {
    if (!turma?.id) return;
    setLoading(true);
    setErro(null);
    setCelulaEmEdicao(null);
    try {
      const { data } = await api.get(`/notas/turmas/${turma.id}/mapa-nota`, {
        params: { bimestre, ano: anoLetivo },
      });
      if (data?.ok) {
        setAlunos(data.alunos || []);
        setDisciplinas(data.disciplinas || []);
        setNotas(data.notas || {});
        setFlags(new Set(data.flags || []));
        setPodeEditarConselho(Boolean(data.pode_editar_conselho));
        setBloqueiosDisciplinas(data.bloqueios_disciplinas || {});
      } else {
        setErro("Não foi possível carregar o mapa de notas.");
      }
    } catch (err) {
      console.error("[ModalMapaNotaPedagogico]", err);
      setErro("Erro ao carregar dados. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }, [turma?.id, bimestre, anoLetivo]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const mostrarFeedback = (texto) => {
    setFeedbackConselho(texto);
    setTimeout(() => {
      setFeedbackConselho((atual) => (atual === texto ? null : atual));
    }, 3500);
  };

  const turmaNome = turma?.nome || turma?.turma || "";
  const totalDisciplinasBloqueadas = disciplinas.filter(
    (d) => Boolean(bloqueiosDisciplinas?.[d.id]?.bloqueado)
  ).length;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <>
      <style>{`
        @keyframes pulse-gold-ped {
          0%, 100% { filter: drop-shadow(0 0 3px rgba(234,179,8,0.6)); transform: scale(1); }
          50%       { filter: drop-shadow(0 0 7px rgba(234,179,8,1));   transform: scale(1.15); }
        }
        .celula-conselho-editavel:hover {
          outline: 2px solid #2563eb;
          outline-offset: -2px;
          filter: brightness(0.96);
        }
      `}</style>
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 200,
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
          padding: "24px 12px",
          backgroundColor: "rgba(15,23,42,0.6)",
          backdropFilter: "blur(4px)",
          overflowY: "auto",
        }}
      >
        <div
          style={{
            position: "relative",
            backgroundColor: "#fff",
            borderRadius: "16px",
            width: "100%",
            maxWidth: "1200px",
            boxShadow: "0 25px 60px rgba(0,0,0,0.25)",
            display: "flex",
            flexDirection: "column",
            maxHeight: "calc(100vh - 48px)",
          }}
        >
          {/* ── Cabeçalho ─────────────────────────────────────────────────── */}
          <div
            style={{
              padding: "20px 24px 16px",
              borderBottom: "1px solid #e2e8f0",
              background: "linear-gradient(135deg, #1e3a8a, #3b82f6)",
              borderRadius: "16px 16px 0 0",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div>
              <div
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 700,
                  color: "#bfdbfe",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                }}
              >
                Mapa de Nota
              </div>
              <h2 style={{ margin: 0, color: "#fff", fontSize: "1.35rem", fontWeight: 800 }}>
                Turma {turmaNome}
              </h2>
              <div style={{ fontSize: "0.78rem", color: "#93c5fd", marginTop: 2 }}>
                Boletim coletivo · Ano Letivo {anoLetivo}
              </div>
            </div>

            {/* Seletor de Bimestre */}
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <label style={{ color: "#bfdbfe", fontSize: "0.8rem", fontWeight: 600 }}>Bimestre:</label>
              <div style={{ display: "flex", gap: 6 }}>
                {BIMESTRES.map((b) => (
                  <button
                    key={b.valor}
                    onClick={() => setBimestre(b.valor)}
                    style={{
                      padding: "5px 12px",
                      borderRadius: "6px",
                      fontWeight: 700,
                      fontSize: "0.75rem",
                      cursor: "pointer",
                      border: "2px solid",
                      borderColor: bimestre === b.valor ? "#fff" : "rgba(255,255,255,0.3)",
                      backgroundColor: bimestre === b.valor ? "#fff" : "rgba(255,255,255,0.1)",
                      color: bimestre === b.valor ? "#1e3a8a" : "#e0f2fe",
                      transition: "all 0.15s",
                    }}
                  >
                    {b.label}
                  </button>
                ))}
              </div>

              {/* Botão fechar */}
              <button
                onClick={onClose}
                style={{
                  marginLeft: 8,
                  background: "rgba(255,255,255,0.15)",
                  border: "1px solid rgba(255,255,255,0.3)",
                  borderRadius: "8px",
                  color: "#fff",
                  fontSize: "1.1rem",
                  width: 34,
                  height: 34,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
                title="Fechar"
              >
                ✕
              </button>
            </div>
          </div>

          {/* ── Legenda + Indicador de Governança do Conselho ──────────────── */}
          <div
            style={{
              padding: "8px 24px",
              background: "#f8fafc",
              borderBottom: "1px solid #e2e8f0",
              display: "flex",
              gap: 16,
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            {[
              { cor: "#dcfce7", borda: "#86efac", label: "Nota ≥ 7,0 — destaque" },
              { cor: "#fef3c7", borda: "#f59e0b", label: "Boas notas, comportamento sinalizado" },
              { cor: "#fee2e2", borda: "#fca5a5", label: "Nota < 5,0 — atenção" },
              { cor: "#f8fafc", borda: "#e2e8f0", label: "5,0 ≤ nota < 7,0" },
            ].map(({ cor, borda, label }) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span
                  style={{
                    display: "inline-block",
                    width: 16,
                    height: 16,
                    borderRadius: 4,
                    backgroundColor: cor,
                    border: `2px solid ${borda}`,
                  }}
                />
                <span style={{ fontSize: "0.7rem", color: "#475569", fontWeight: 600 }}>{label}</span>
              </div>
            ))}

            {podeEditarConselho ? (
              <span
                style={{
                  fontSize: "0.68rem",
                  fontWeight: 700,
                  marginLeft: "auto",
                  padding: "3px 10px",
                  borderRadius: "999px",
                  backgroundColor: totalDisciplinasBloqueadas > 0 ? "#eff6ff" : "#f1f5f9",
                  color: totalDisciplinasBloqueadas > 0 ? "#1d4ed8" : "#64748b",
                  border:
                    totalDisciplinasBloqueadas > 0
                      ? "1px solid #93c5fd"
                      : "1px solid #cbd5e1",
                }}
              >
                {totalDisciplinasBloqueadas > 0
                  ? `🔒 Conselho (Direção): clique na nota de disciplina bloqueada (${totalDisciplinasBloqueadas}/${disciplinas.length}) para editar`
                  : "🔓 Diários abertos — bloqueie em Secretaria → Diários para habilitar edição no Conselho"}
              </span>
            ) : (
              <span style={{ fontSize: "0.68rem", color: "#94a3b8", marginLeft: "auto", fontStyle: "italic" }}>
                👁️ Visão consolidada — somente leitura
              </span>
            )}
          </div>

          {/* ── Feedback rápido após salvar ajuste do Conselho ─────────────── */}
          {feedbackConselho && (
            <div
              style={{
                padding: "8px 24px",
                backgroundColor: "#ecfdf5",
                borderBottom: "1px solid #a7f3d0",
                color: "#065f46",
                fontSize: "0.78rem",
                fontWeight: 700,
              }}
            >
              ✅ {feedbackConselho}
            </div>
          )}

          {/* ── Corpo — Tabela ─────────────────────────────────────────────── */}
          <div style={{ flex: 1, overflowY: "auto", overflowX: "auto", padding: "0 0 8px" }}>
            {loading ? (
              <div style={{ padding: 60, textAlign: "center", color: "#64748b" }}>
                <div style={{ fontSize: "2rem", marginBottom: 12 }}>⏳</div>
                <div style={{ fontWeight: 600 }}>Carregando notas...</div>
              </div>
            ) : erro ? (
              <div style={{ padding: 40, textAlign: "center", color: "#b91c1c" }}>
                <div style={{ fontSize: "1.5rem", marginBottom: 8 }}>⚠️</div>
                <div style={{ fontWeight: 600 }}>{erro}</div>
                <button
                  onClick={carregar}
                  style={{
                    marginTop: 12,
                    padding: "6px 16px",
                    borderRadius: 6,
                    backgroundColor: "#3b82f6",
                    color: "#fff",
                    border: "none",
                    cursor: "pointer",
                    fontWeight: 700,
                  }}
                >
                  Tentar novamente
                </button>
              </div>
            ) : alunos.length === 0 ? (
              <div style={{ padding: 60, textAlign: "center", color: "#64748b" }}>
                <div style={{ fontSize: "2rem", marginBottom: 12 }}>📋</div>
                <div style={{ fontWeight: 600 }}>Nenhum aluno matriculado encontrado nesta turma.</div>
              </div>
            ) : disciplinas.length === 0 ? (
              <div style={{ padding: 50, textAlign: "center", color: "#64748b" }}>
                <div style={{ fontSize: "2.5rem", marginBottom: 14 }}>📭</div>
                <div style={{ fontWeight: 700, fontSize: "1rem", color: "#374151", marginBottom: 8 }}>
                  Nenhuma nota encontrada no {BIMESTRES.find((b) => b.valor === bimestre)?.label}
                </div>
                <div style={{ fontSize: "0.82rem", color: "#6b7280", marginBottom: 20, maxWidth: 380, margin: "0 auto 20px" }}>
                  As notas só aparecem aqui após os professores <strong>exportarem o diário</strong> (fechar o boletim) para o bimestre selecionado.
                  Tente outro bimestre:
                </div>
                <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
                  {BIMESTRES.filter((b) => b.valor !== bimestre).map((b) => (
                    <button
                      key={b.valor}
                      onClick={() => setBimestre(b.valor)}
                      style={{
                        padding: "8px 18px",
                        borderRadius: "8px",
                        fontWeight: 700,
                        fontSize: "0.82rem",
                        cursor: "pointer",
                        border: "2px solid #3b82f6",
                        backgroundColor: "#eff6ff",
                        color: "#1d4ed8",
                        transition: "all 0.15s",
                      }}
                      onMouseEnter={(e) => {
                        e.target.style.backgroundColor = "#3b82f6";
                        e.target.style.color = "#fff";
                      }}
                      onMouseLeave={(e) => {
                        e.target.style.backgroundColor = "#eff6ff";
                        e.target.style.color = "#1d4ed8";
                      }}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem" }}>
                <thead>
                  <tr style={{ background: "#1e3a8a", color: "#fff", position: "sticky", top: 0, zIndex: 10 }}>
                    <th
                      style={{
                        padding: "10px 16px",
                        textAlign: "left",
                        fontWeight: 800,
                        position: "sticky",
                        left: 0,
                        background: "#1e3a8a",
                        zIndex: 11,
                        minWidth: 240,
                        borderRight: "2px solid rgba(255,255,255,0.2)",
                      }}
                    >
                      Estudante
                    </th>
                    {disciplinas.map((disc) => {
                      const discBloqueada = Boolean(bloqueiosDisciplinas?.[disc.id]?.bloqueado);
                      const tooltipHeader = podeEditarConselho
                        ? discBloqueada
                          ? `${disc.nome} — Diário bloqueado (clique em uma nota desta coluna para editar no Conselho)`
                          : `${disc.nome} — Diário aberto para o professor (bloqueie em Secretaria → Diários para editar no Conselho)`
                        : disc.nome;

                      return (
                        <th
                          key={disc.id}
                          title={tooltipHeader}
                          style={{
                            padding: "10px 8px",
                            textAlign: "center",
                            fontWeight: 700,
                            minWidth: 80,
                            borderRight: "1px solid rgba(255,255,255,0.12)",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            maxWidth: 110,
                            fontSize: "0.7rem",
                          }}
                        >
                          <span>{disc.abreviatura || disc.nome}</span>
                          {podeEditarConselho && (
                            <span
                              style={{
                                marginLeft: 4,
                                fontSize: "0.62rem",
                                opacity: discBloqueada ? 1 : 0.45,
                              }}
                            >
                              {discBloqueada ? "🔒" : "🔓"}
                            </span>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {alunos.map((aluno, rowIdx) => {
                    // ── Destaque: todas as notas existentes >= 7,0 e nenhuma sinalizada
                    const notasDoAluno = disciplinas
                      .map((d) => ({
                        nota: notas[`${aluno.id}_${d.id}`],
                        flagged: flags.has(`${aluno.id}_${d.id}`),
                      }))
                      .filter((x) => x.nota !== undefined && x.nota !== null);
                    const isDestaque =
                      notasDoAluno.length > 0 &&
                      notasDoAluno.every((x) => x.nota >= 7 && !x.flagged);

                    const rowBg = rowIdx % 2 === 0 ? "#fff" : "#f8fafc";
                    return (
                      <tr
                        key={aluno.id}
                        style={{ backgroundColor: isDestaque ? "#f0fdf4" : rowBg }}
                      >
                        {/* Nome — fixo à esquerda */}
                        <td
                          style={{
                            padding: "8px 16px",
                            fontWeight: 600,
                            color: isDestaque ? "#15803d" : "#1e293b",
                            position: "sticky",
                            left: 0,
                            backgroundColor: isDestaque ? "#f0fdf4" : rowBg,
                            zIndex: 5,
                            borderRight: "2px solid #e2e8f0",
                            borderBottom: "1px solid #f1f5f9",
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          {isDestaque && (
                            <span
                              title="Aluno destaque: todas as notas ≥ 7,0"
                              style={{
                                fontSize: "1rem",
                                lineHeight: 1,
                                animation: "pulse-gold-ped 2s infinite",
                                flexShrink: 0,
                              }}
                            >
                              🏅
                            </span>
                          )}
                          {aluno.nome}
                        </td>

                        {/* Células de nota por disciplina */}
                        {disciplinas.map((disc) => {
                          const nota = notas[`${aluno.id}_${disc.id}`];
                          const key = `${aluno.id}_${disc.id}`;
                          const flagged = flags.has(key);
                          const cor = corCelula(nota, flagged);
                          const discBloqueada = Boolean(bloqueiosDisciplinas?.[disc.id]?.bloqueado);
                          const celulaEditavel = podeEditarConselho && discBloqueada;

                          const notaFmt = nota !== undefined && nota !== null
                            ? Number(nota).toFixed(2).replace(".", ",")
                            : null;

                          const baseNotaTexto =
                            notaFmt === null
                              ? "Sem nota"
                              : flagged
                              ? `${notaFmt} — comportamento sinalizado pelo professor`
                              : notaFmt;

                          const tooltipCelula = celulaEditavel
                            ? `${baseNotaTexto} · Clique para ajustar no Conselho de Classe (${disc.nome})`
                            : podeEditarConselho && !discBloqueada
                            ? `${baseNotaTexto} · Diário aberto (bloqueie em Secretaria → Diários para editar no Conselho)`
                            : baseNotaTexto;

                          return (
                            <td
                              key={disc.id}
                              className={celulaEditavel ? "celula-conselho-editavel" : ""}
                              onClick={
                                celulaEditavel
                                  ? () =>
                                      setCelulaEmEdicao({
                                        aluno,
                                        disciplina: disc,
                                        notaAtualMapa: nota ?? null,
                                      })
                                  : undefined
                              }
                              title={tooltipCelula}
                              style={{
                                padding: "7px 6px",
                                textAlign: "center",
                                fontWeight: 700,
                                fontSize: "0.82rem",
                                borderBottom: "1px solid #f1f5f9",
                                borderRight: "1px solid #f1f5f9",
                                backgroundColor: cor.bg,
                                color: cor.text,
                                cursor: celulaEditavel ? "pointer" : "default",
                                transition: "filter 0.12s ease",
                              }}
                            >
                              {notaFmt !== null ? (
                                <>
                                  {notaFmt}
                                  {flagged && (
                                    <span style={{ fontSize: "0.55rem", display: "block", lineHeight: 1 }}>
                                      ⚠️
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span style={{ color: "#cbd5e1", fontSize: "0.7rem" }}>—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* ── Rodapé ─────────────────────────────────────────────────────── */}
          <div
            style={{
              padding: "10px 24px",
              borderTop: "1px solid #e2e8f0",
              background: "#f8fafc",
              borderRadius: "0 0 16px 16px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "0.72rem",
              color: "#64748b",
            }}
          >
            <span>
              {alunos.length > 0 &&
                `${alunos.length} estudante${alunos.length !== 1 ? "s" : ""} · ${disciplinas.length} disciplina${
                  disciplinas.length !== 1 ? "s" : ""
                }`}
            </span>
            <button
              onClick={onClose}
              style={{
                padding: "8px 22px",
                backgroundColor: "#3b82f6",
                color: "#fff",
                border: "none",
                borderRadius: "8px",
                fontWeight: 800,
                cursor: "pointer",
                fontSize: "0.85rem",
                boxShadow: "0 4px 12px rgba(59,130,246,0.3)",
              }}
              onMouseEnter={(e) => (e.target.style.backgroundColor = "#2563eb")}
              onMouseLeave={(e) => (e.target.style.backgroundColor = "#3b82f6")}
            >
              Fechar
            </button>
          </div>
        </div>
      </div>

      {/* ── Mini-Modal de Ajuste Sincronizado (Conselho de Classe — Direção) ── */}
      {celulaEmEdicao && podeEditarConselho && (
        <ModalAjusteNotaConselho
          turma={turma}
          anoLetivo={anoLetivo}
          bimestre={bimestre}
          aluno={celulaEmEdicao.aluno}
          disciplina={celulaEmEdicao.disciplina}
          notaAtualMapa={celulaEmEdicao.notaAtualMapa}
          onClose={() => setCelulaEmEdicao(null)}
          onSaved={({ aluno_id, disciplina_id, nota_nova, message }) => {
            setNotas((prev) => ({
              ...prev,
              [`${aluno_id}_${disciplina_id}`]: nota_nova,
            }));
            mostrarFeedback(
              message ||
                `Nota de ${celulaEmEdicao.aluno.nome} em ${celulaEmEdicao.disciplina.nome} atualizada para ${Number(
                  nota_nova
                ).toFixed(2).replace(".", ",")}.`
            );
          }}
        />
      )}
    </>
  );
}
