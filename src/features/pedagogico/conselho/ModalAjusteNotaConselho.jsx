// features/pedagogico/conselho/ModalAjusteNotaConselho.jsx
// ============================================================================
// Mini-Modal Cirúrgico — Ajuste de Nota em Conselho de Classe (Diretor / Vice)
//
// Sincronização Total (Zero Divergência):
//  • Modo DIARIO_SINCRONIZADO: exibe as colunas reais do Plano de Avaliação
//    do professor no bimestre, calcula a nota final em tempo real com a mesma
//    regra canônica do Diário/EDUCADF e salva atomicamente em `notas_diario` + `notas`.
//  • Modo DIRETO_BOLETIM (fallback sem plano): edita a nota final bimestral (0..10)
//    diretamente em `notas` com blindagem `editado_conselho = 1`.
// ============================================================================

import React, { useState, useEffect, useMemo } from "react";
import api from "../../../services/api";

function parseNumeroPt(val) {
  if (val === "" || val === null || val === undefined) return null;
  const limpo = String(val).trim().replace(",", ".");
  if (limpo === "" || limpo === ".") return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : NaN;
}

function formatarNotaPt(val, casas = 2) {
  if (val === null || val === undefined || val === "") return "";
  const n = Number(val);
  if (!Number.isFinite(n)) return "";
  return n.toFixed(casas).replace(".", ",");
}

function corResumoNota(nota) {
  if (nota === null || nota === undefined || Number.isNaN(nota)) {
    return { bg: "#f8fafc", text: "#64748b", border: "#cbd5e1" };
  }
  if (nota >= 7) return { bg: "#dcfce7", text: "#15803d", border: "#86efac" };
  if (nota < 5) return { bg: "#fee2e2", text: "#b91c1c", border: "#fca5a5" };
  return { bg: "#eff6ff", text: "#1e40af", border: "#93c5fd" };
}

/**
 * Mesma regra canônica de `calcularTotalDiarioAluno` no backend (`utils/disciplinasHelper.js`)
 */
function calcularTotalLocal(itens, inputsMap, coresMap) {
  if (!Array.isArray(itens) || itens.length === 0) return null;

  let totalRegular = 0;
  let totalExtra = 0;
  let algumPreenchido = false;

  itens.forEach((item, itemIdx) => {
    const isExtra = Boolean(item.ponto_extra);
    const isFixo = Boolean(item.fixo_direcao);

    if (isFixo) {
      const n = parseNumeroPt(inputsMap[`${itemIdx}_0`]);
      if (n !== null && !Number.isNaN(n) && coresMap[`${itemIdx}_0`] !== "ausente") {
        totalRegular += n;
        algumPreenchido = true;
      } else if (coresMap[`${itemIdx}_0`] === "ausente") {
        algumPreenchido = true;
      }
      return;
    }

    if (isExtra) {
      const n = parseNumeroPt(inputsMap[`${itemIdx}_0`]);
      if (n !== null && !Number.isNaN(n)) {
        totalExtra += n;
        algumPreenchido = true;
      }
      return;
    }

    const freq = Math.max(1, Number(item.oportunidades) || 1);
    for (let opIdx = 0; opIdx < freq; opIdx++) {
      const kOrig = `${itemIdx}_${opIdx}`;
      const isAusente = coresMap[kOrig] === "ausente";
      const nOrig = !isAusente ? parseNumeroPt(inputsMap[kOrig]) : null;

      const rcOpIdx = freq > 1 ? 100 + opIdx : 1;
      const nRC =
        parseNumeroPt(inputsMap[`${itemIdx}_${rcOpIdx}`]) ??
        (freq === 1 ? parseNumeroPt(inputsMap[`${itemIdx}_100`]) : null);

      const rcpOpIdx = freq > 1 ? 200 + opIdx : 2;
      const nRCp =
        parseNumeroPt(inputsMap[`${itemIdx}_${rcpOpIdx}`]) ??
        (freq === 1 ? parseNumeroPt(inputsMap[`${itemIdx}_200`]) : null);

      if (isAusente) {
        algumPreenchido = true;
        if (nRCp !== null && !Number.isNaN(nRCp)) {
          totalRegular += nRCp;
        }
        continue;
      }

      const candidatos = [nOrig, nRC, nRCp].filter((v) => v !== null && !Number.isNaN(v));
      if (candidatos.length > 0) {
        algumPreenchido = true;
        totalRegular += Math.max(...candidatos);
      }
    }
  });

  if (!algumPreenchido) return null;
  const soma = Math.min(10, Math.max(0, Math.round((totalRegular + totalExtra) * 100) / 100));
  return soma;
}

export default function ModalAjusteNotaConselho({
  turma,
  anoLetivo,
  bimestre,
  aluno,
  disciplina,
  notaAtualMapa,
  onClose,
  onSaved,
}) {
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(null);

  const [dadosCelula, setDadosCelula] = useState(null);
  const [inputsDiario, setInputsDiario] = useState({});
  const [coresDiario, setCoresDiario] = useState({});
  const [rcVisivelPorItem, setRcVisivelPorItem] = useState({});
  const [notaDiretaInput, setNotaDiretaInput] = useState("");
  const [observacao, setObservacao] = useState("");

  // ── Carrega colunas do diário e histórico da célula ────────────────────────
  useEffect(() => {
    if (!turma?.id || !aluno?.id || !disciplina?.id) return;
    let cancelado = false;

    async function carregarCelula() {
      setLoading(true);
      setErro(null);
      try {
        const { data } = await api.get(`/notas/turmas/${turma.id}/conselho-celula`, {
          params: {
            aluno_id: aluno.id,
            disciplina_id: disciplina.id,
            bimestre,
            ano: anoLetivo,
          },
        });

        if (cancelado) return;
        if (!data?.ok) {
          setErro(data?.error || "Não foi possível carregar os dados desta nota.");
          return;
        }

        setDadosCelula(data);

        if (data.modo === "DIARIO_SINCRONIZADO") {
          const mapaStr = {};
          const rcMap = {};
          const itensArr = data.itens || [];

          Object.entries(data.notas_diario || {}).forEach(([k, v]) => {
            if (v !== null && v !== undefined) {
              mapaStr[k] = formatarNotaPt(v, 2);
              const parts = k.split("_");
              const itemIdx = parseInt(parts[0], 10);
              const opIdx = parseInt(parts[1], 10);
              const freq = Math.max(1, Number(itensArr[itemIdx]?.oportunidades) || 1);
              if (freq > 1) {
                if (opIdx >= 100) rcMap[itemIdx] = true;
              } else if (opIdx === 1 || opIdx === 2 || opIdx >= 100) {
                rcMap[itemIdx] = true;
              }
            }
          });

          setInputsDiario(mapaStr);
          setCoresDiario(data.cores_diario || {});
          setRcVisivelPorItem(rcMap);
        } else {
          const refNota =
            data.nota_boletim_atual !== null && data.nota_boletim_atual !== undefined
              ? data.nota_boletim_atual
              : notaAtualMapa;
          setNotaDiretaInput(refNota !== null && refNota !== undefined ? formatarNotaPt(refNota, 1) : "");
        }
      } catch (err) {
        if (cancelado) return;
        setErro(
          err?.response?.data?.error ||
            err?.response?.data?.message ||
            "Erro ao consultar detalhes do diário para edição no Conselho."
        );
      } finally {
        if (!cancelado) setLoading(false);
      }
    }

    carregarCelula();
    return () => {
      cancelado = true;
    };
  }, [turma?.id, aluno?.id, disciplina?.id, bimestre, anoLetivo, notaAtualMapa]);

  // Atalho Esc para fechar
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !salvando) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, salvando]);

  // ── Cálculos em tempo real e validação de limites ─────────────────────────
  const modo = dadosCelula?.modo || "DIARIO_SINCRONIZADO";
  const itens = dadosCelula?.itens || [];

  const errosPorCampo = useMemo(() => {
    const mapaErros = {};
    if (modo !== "DIARIO_SINCRONIZADO") return mapaErros;

    itens.forEach((item, itemIdx) => {
      const maxVal = Number(item.max_por_oportunidade || 0);
      const freq = Math.max(1, Number(item.oportunidades) || 1);

      const checarChave = (k) => {
        const raw = inputsDiario[k];
        if (raw === undefined || raw === "") return;
        const n = parseNumeroPt(raw);
        if (Number.isNaN(n) || n < 0) {
          mapaErros[k] = "Valor inválido";
        } else if (n > maxVal + 0.001) {
          mapaErros[k] = `Máx ${formatarNotaPt(maxVal, 2)}`;
        }
      };

      for (let opIdx = 0; opIdx < freq; opIdx++) {
        checarChave(`${itemIdx}_${opIdx}`);
        const rcOpIdx = freq > 1 ? 100 + opIdx : 1;
        const rcpOpIdx = freq > 1 ? 200 + opIdx : 2;
        checarChave(`${itemIdx}_${rcOpIdx}`);
        checarChave(`${itemIdx}_${rcpOpIdx}`);
      }
    });

    return mapaErros;
  }, [modo, itens, inputsDiario]);

  const notaNovaCalculada = useMemo(() => {
    if (modo === "DIARIO_SINCRONIZADO") {
      return calcularTotalLocal(itens, inputsDiario, coresDiario);
    }
    const n = parseNumeroPt(notaDiretaInput);
    if (n === null || Number.isNaN(n)) return null;
    return Math.min(10, Math.max(0, Math.round(n * 100) / 100));
  }, [modo, itens, inputsDiario, coresDiario, notaDiretaInput]);

  const notaAnteriorExibicao =
    dadosCelula?.nota_boletim_atual !== undefined && dadosCelula?.nota_boletim_atual !== null
      ? dadosCelula.nota_boletim_atual
      : notaAtualMapa ?? null;

  const handleAlterarCampoDiario = (chave, valorTexto) => {
    // Se editar diretamente uma célula que estava como ausente, remove marcação de ausente
    if (coresDiario[chave] === "ausente") {
      setCoresDiario((prev) => {
        const next = { ...prev };
        delete next[chave];
        return next;
      });
    }
    setInputsDiario((prev) => ({
      ...prev,
      [chave]: valorTexto,
    }));
  };

  const handleNormalizarBlur = (chave, maxVal) => {
    const raw = inputsDiario[chave];
    if (raw === undefined || String(raw).trim() === "") return;
    const n = parseNumeroPt(raw);
    if (n === null || Number.isNaN(n)) return;
    const clamped = Math.min(maxVal, Math.max(0, Math.round(n * 100) / 100));
    setInputsDiario((prev) => ({
      ...prev,
      [chave]: formatarNotaPt(clamped, 2),
    }));
  };

  const handleRemoverAusencia = (chave) => {
    setCoresDiario((prev) => {
      const next = { ...prev };
      delete next[chave];
      return next;
    });
    setInputsDiario((prev) => {
      const next = { ...prev };
      delete next[chave];
      return next;
    });
  };

  const handleSalvar = async (e) => {
    if (e) e.preventDefault();
    if (salvando || loading) return;

    if (modo === "DIARIO_SINCRONIZADO") {
      if (Object.keys(errosPorCampo).length > 0) {
        setErro("Corrija os campos destacados que excedem a pontuação máxima da atividade.");
        return;
      }
      if (notaNovaCalculada === null) {
        setErro("Informe ao menos uma nota nas colunas avaliativas antes de salvar.");
        return;
      }
    } else {
      const n = parseNumeroPt(notaDiretaInput);
      if (n === null || Number.isNaN(n) || n < 0 || n > 10) {
        setErro("Informe uma nota final válida entre 0,0 e 10,0.");
        return;
      }
    }

    setSalvando(true);
    setErro(null);

    try {
      const payload = {
        aluno_id: aluno.id,
        disciplina_id: disciplina.id,
        bimestre,
        ano: anoLetivo,
        observacao: observacao.trim() || undefined,
      };

      if (modo === "DIARIO_SINCRONIZADO") {
        const notasLimpo = {};
        Object.entries(inputsDiario).forEach(([k, raw]) => {
          if (raw === undefined || String(raw).trim() === "") return;
          const n = parseNumeroPt(raw);
          if (n !== null && !Number.isNaN(n)) {
            notasLimpo[k] = Math.round(n * 100) / 100;
          }
        });
        // Preserva nota 0 das células explicitamente marcadas como ausentes
        Object.entries(coresDiario).forEach(([k, cor]) => {
          if (cor === "ausente" && notasLimpo[k] === undefined) {
            notasLimpo[k] = 0;
          }
        });
        payload.notas_diario = notasLimpo;
        payload.cores_diario = coresDiario;
      } else {
        payload.nota_direta = Math.round(parseNumeroPt(notaDiretaInput) * 100) / 100;
      }

      const { data } = await api.put(`/notas/turmas/${turma.id}/conselho-celula`, payload);
      if (data?.ok) {
        if (onSaved) {
          onSaved({
            aluno_id: aluno.id,
            disciplina_id: disciplina.id,
            nota_nova: data.nota_nova,
            message: data.message,
          });
        }
        onClose();
      } else {
        setErro(data?.error || "Não foi possível salvar o ajuste de nota.");
      }
    } catch (err) {
      setErro(
        err?.response?.data?.error ||
          err?.response?.data?.message ||
          "Erro ao salvar ajuste de nota no Conselho de Classe."
      );
    } finally {
      setSalvando(false);
    }
  };

  const corAntiga = corResumoNota(notaAnteriorExibicao);
  const corNova = corResumoNota(notaNovaCalculada);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        backgroundColor: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(3px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !salvando) onClose();
      }}
    >
      <form
        onSubmit={handleSalvar}
        style={{
          width: "100%",
          maxWidth: "660px",
          maxHeight: "calc(100vh - 32px)",
          backgroundColor: "#ffffff",
          borderRadius: "16px",
          boxShadow: "0 25px 60px rgba(15, 23, 42, 0.35)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* ── Cabeçalho Institucional ─────────────────────────────────── */}
        <div
          style={{
            padding: "16px 22px",
            background: "linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)",
            color: "#ffffff",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            <div
              style={{
                fontSize: "0.68rem",
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "#bfdbfe",
              }}
            >
              🔒 Ajuste de Conselho de Classe · {bimestre}º Bimestre / {anoLetivo}
            </div>
            <h3 style={{ margin: "4px 0 2px", fontSize: "1.1rem", fontWeight: 800, color: "#fff" }}>
              {aluno?.nome}
            </h3>
            <div style={{ fontSize: "0.78rem", color: "#dbeafe" }}>
              <strong>{disciplina?.nome}</strong> · Turma {turma?.nome || turma?.turma}
              {dadosCelula?.plano?.professor_nome
                ? ` · Prof(a). ${dadosCelula.plano.professor_nome}`
                : ""}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={salvando}
            style={{
              background: "rgba(255,255,255,0.15)",
              border: "1px solid rgba(255,255,255,0.3)",
              borderRadius: "8px",
              color: "#fff",
              width: 32,
              height: 32,
              cursor: "pointer",
              fontSize: "1rem",
              flexShrink: 0,
            }}
            title="Fechar (Esc)"
          >
            ✕
          </button>
        </div>

        {/* ── Barra Comparativa (Nota Anterior → Nova Nota Calculada) ──── */}
        <div
          style={{
            padding: "12px 22px",
            backgroundColor: "#f8fafc",
            borderBottom: "1px solid #e2e8f0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div>
              <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                Nota Atual
              </div>
              <div
                style={{
                  marginTop: 2,
                  display: "inline-block",
                  padding: "3px 10px",
                  borderRadius: "8px",
                  fontWeight: 800,
                  fontSize: "0.95rem",
                  backgroundColor: corAntiga.bg,
                  color: corAntiga.text,
                  border: `1px solid ${corAntiga.border}`,
                }}
              >
                {notaAnteriorExibicao !== null && notaAnteriorExibicao !== undefined
                  ? Number(notaAnteriorExibicao).toFixed(1).replace(".", ",")
                  : "—"}
              </div>
            </div>

            <span style={{ fontSize: "1.1rem", color: "#94a3b8", fontWeight: 800 }}>→</span>

            <div>
              <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "#1e3a8a", textTransform: "uppercase" }}>
                Nova Nota Final
              </div>
              <div
                style={{
                  marginTop: 2,
                  display: "inline-block",
                  padding: "3px 12px",
                  borderRadius: "8px",
                  fontWeight: 800,
                  fontSize: "1rem",
                  backgroundColor: corNova.bg,
                  color: corNova.text,
                  border: `2px solid ${corNova.border}`,
                }}
              >
                {notaNovaCalculada !== null
                  ? (Math.round((notaNovaCalculada + Number.EPSILON) * 10) / 10)
                      .toFixed(1)
                      .replace(".", ",")
                  : "—"}
              </div>
            </div>
          </div>

          <span
            style={{
              fontSize: "0.7rem",
              fontWeight: 700,
              padding: "4px 10px",
              borderRadius: "999px",
              backgroundColor: modo === "DIARIO_SINCRONIZADO" ? "#ecfdf5" : "#eff6ff",
              color: modo === "DIARIO_SINCRONIZADO" ? "#047857" : "#1d4ed8",
              border:
                modo === "DIARIO_SINCRONIZADO" ? "1px solid #a7f3d0" : "1px solid #bfdbfe",
            }}
          >
            {modo === "DIARIO_SINCRONIZADO"
              ? "✓ Sincronizado: Diário + Boletim + EDUCADF"
              : "✓ Ajuste Direto no Boletim"}
          </span>
        </div>

        {/* ── Corpo Rolável ────────────────────────────────────────────── */}
        <div style={{ flex: 1, overflowY: "auto", padding: "18px 22px" }}>
          {loading ? (
            <div style={{ padding: "36px 0", textAlign: "center", color: "#64748b", fontWeight: 600 }}>
              Carregando colunas do diário da disciplina...
            </div>
          ) : (
            <>
              {erro && (
                <div
                  style={{
                    marginBottom: "14px",
                    padding: "10px 14px",
                    borderRadius: "10px",
                    backgroundColor: "#fef2f2",
                    border: "1px solid #fecaca",
                    color: "#b91c1c",
                    fontSize: "0.8rem",
                    fontWeight: 600,
                  }}
                >
                  ⚠️ {erro}
                </div>
              )}

              {dadosCelula && modo === "DIARIO_SINCRONIZADO" && (
                <div>
                  <p style={{ margin: "0 0 12px", fontSize: "0.78rem", color: "#475569" }}>
                    Altere a(s) coluna(s) avaliativa(s) conforme autorizado pelo professor no Conselho de Classe:
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {itens.map((item, itemIdx) => {
                      const freq = Math.max(1, Number(item.oportunidades) || 1);
                      const maxOp = Number(item.max_por_oportunidade || 0);
                      const isExtra = Boolean(item.ponto_extra);
                      const isFixo = Boolean(item.fixo_direcao);
                      const mostrarRc = !isExtra && !isFixo && Boolean(rcVisivelPorItem[itemIdx]);

                      return (
                        <div
                          key={item.id || itemIdx}
                          style={{
                            border: isExtra ? "1px solid #fcd34d" : "1px solid #e2e8f0",
                            backgroundColor: isExtra ? "#fffbeb" : "#ffffff",
                            borderRadius: "12px",
                            padding: "12px 14px",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: "8px",
                              marginBottom: "8px",
                              flexWrap: "wrap",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                              <span style={{ fontWeight: 700, fontSize: "0.85rem", color: "#0f172a" }}>
                                {item.atividade}
                              </span>
                              {isExtra && (
                                <span
                                  style={{
                                    fontSize: "0.65rem",
                                    fontWeight: 800,
                                    padding: "2px 7px",
                                    borderRadius: "999px",
                                    backgroundColor: "#fef3c7",
                                    color: "#b45309",
                                    border: "1px solid #f59e0b",
                                  }}
                                >
                                  ★ Ponto Extra
                                </span>
                              )}
                              {isFixo && (
                                <span
                                  style={{
                                    fontSize: "0.65rem",
                                    fontWeight: 700,
                                    padding: "2px 7px",
                                    borderRadius: "999px",
                                    backgroundColor: "#e0e7ff",
                                    color: "#3730a3",
                                  }}
                                >
                                  Prova Padronizada
                                </span>
                              )}
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              {!isExtra && !isFixo && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRcVisivelPorItem((prev) => ({
                                      ...prev,
                                      [itemIdx]: !prev[itemIdx],
                                    }))
                                  }
                                  style={{
                                    fontSize: "0.68rem",
                                    fontWeight: 700,
                                    padding: "2px 8px",
                                    borderRadius: "6px",
                                    border: "1px solid #bae6fd",
                                    backgroundColor: mostrarRc ? "#0284c7" : "#f0f9ff",
                                    color: mostrarRc ? "#ffffff" : "#0369a1",
                                    cursor: "pointer",
                                  }}
                                  title="Exibir/ocultar campo de Recuperação Contínua (RC)"
                                >
                                  {mostrarRc ? "RC visível" : "+ Recuperação (RC)"}
                                </button>
                              )}
                              <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#64748b" }}>
                                Máx: {formatarNotaPt(item.nota_total, 2)} pts
                              </span>
                            </div>
                          </div>

                          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                            {Array.from({ length: freq }, (_, opIdx) => {
                              const kOrig = `${itemIdx}_${opIdx}`;
                              const isAusente = coresDiario[kOrig] === "ausente";
                              const rcOpIdx = freq > 1 ? 100 + opIdx : 1;
                              const rcpOpIdx = freq > 1 ? 200 + opIdx : 2;
                              const kRC = `${itemIdx}_${rcOpIdx}`;
                              const kRCp = `${itemIdx}_${rcpOpIdx}`;
                              const erroOrig = errosPorCampo[kOrig];
                              const erroRC = errosPorCampo[kRC];
                              const erroRCp = errosPorCampo[kRCp];

                              return (
                                <div
                                  key={kOrig}
                                  style={{
                                    display: "flex",
                                    alignItems: "flex-end",
                                    gap: "8px",
                                    backgroundColor: "#f8fafc",
                                    padding: "8px 10px",
                                    borderRadius: "10px",
                                    border: "1px solid #e2e8f0",
                                  }}
                                >
                                  {/* Campo Nota Original (ou indicador de Ausente) */}
                                  <div>
                                    <label
                                      style={{
                                        display: "block",
                                        fontSize: "0.68rem",
                                        fontWeight: 700,
                                        color: "#475569",
                                        marginBottom: 4,
                                      }}
                                    >
                                      {freq > 1 ? `Aval. #${opIdx + 1}` : "Nota"} (máx{" "}
                                      {formatarNotaPt(maxOp, 2)})
                                    </label>
                                    {isAusente ? (
                                      <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                        <span
                                          style={{
                                            padding: "6px 10px",
                                            borderRadius: "8px",
                                            backgroundColor: "#fee2e2",
                                            color: "#b91c1c",
                                            border: "1px solid #fca5a5",
                                            fontSize: "0.72rem",
                                            fontWeight: 800,
                                          }}
                                        >
                                          ✕ Ausente
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoverAusencia(kOrig)}
                                          style={{
                                            fontSize: "0.68rem",
                                            color: "#2563eb",
                                            background: "none",
                                            border: "none",
                                            cursor: "pointer",
                                            textDecoration: "underline",
                                            fontWeight: 600,
                                          }}
                                        >
                                          Lançar nota
                                        </button>
                                      </div>
                                    ) : (
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="0,00"
                                        value={inputsDiario[kOrig] ?? ""}
                                        onChange={(e) => handleAlterarCampoDiario(kOrig, e.target.value)}
                                        onBlur={() => handleNormalizarBlur(kOrig, maxOp)}
                                        style={{
                                          width: "92px",
                                          padding: "6px 10px",
                                          borderRadius: "8px",
                                          border: erroOrig ? "2px solid #dc2626" : "1px solid #cbd5e1",
                                          fontWeight: 700,
                                          fontSize: "0.88rem",
                                          textAlign: "center",
                                          color: "#0f172a",
                                          backgroundColor: "#ffffff",
                                        }}
                                      />
                                    )}
                                    {erroOrig && (
                                      <div style={{ fontSize: "0.65rem", color: "#dc2626", fontWeight: 700, marginTop: 2 }}>
                                        {erroOrig}
                                      </div>
                                    )}
                                  </div>

                                  {/* Campo RCp quando aluno estava ausente */}
                                  {isAusente && !isExtra && !isFixo && (
                                    <div>
                                      <label
                                        style={{
                                          display: "block",
                                          fontSize: "0.68rem",
                                          fontWeight: 700,
                                          color: "#0369a1",
                                          marginBottom: 4,
                                        }}
                                      >
                                        RCp (máx {formatarNotaPt(maxOp, 2)})
                                      </label>
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="0,00"
                                        value={inputsDiario[kRCp] ?? ""}
                                        onChange={(e) => handleAlterarCampoDiario(kRCp, e.target.value)}
                                        onBlur={() => handleNormalizarBlur(kRCp, maxOp)}
                                        style={{
                                          width: "92px",
                                          padding: "6px 10px",
                                          borderRadius: "8px",
                                          border: erroRCp ? "2px solid #dc2626" : "1px solid #7dd3fc",
                                          fontWeight: 700,
                                          fontSize: "0.88rem",
                                          textAlign: "center",
                                          color: "#0c4a6e",
                                          backgroundColor: "#f0f9ff",
                                        }}
                                      />
                                      {erroRCp && (
                                        <div style={{ fontSize: "0.65rem", color: "#dc2626", fontWeight: 700, marginTop: 2 }}>
                                          {erroRCp}
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {/* Campo RC quando visível */}
                                  {!isAusente && mostrarRc && (
                                    <div>
                                      <label
                                        style={{
                                          display: "block",
                                          fontSize: "0.68rem",
                                          fontWeight: 700,
                                          color: "#0369a1",
                                          marginBottom: 4,
                                        }}
                                      >
                                        RC (máx {formatarNotaPt(maxOp, 2)})
                                      </label>
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        placeholder="—"
                                        value={inputsDiario[kRC] ?? ""}
                                        onChange={(e) => handleAlterarCampoDiario(kRC, e.target.value)}
                                        onBlur={() => handleNormalizarBlur(kRC, maxOp)}
                                        style={{
                                          width: "92px",
                                          padding: "6px 10px",
                                          borderRadius: "8px",
                                          border: erroRC ? "2px solid #dc2626" : "1px solid #7dd3fc",
                                          fontWeight: 700,
                                          fontSize: "0.88rem",
                                          textAlign: "center",
                                          color: "#0c4a6e",
                                          backgroundColor: "#f0f9ff",
                                        }}
                                      />
                                      {erroRC && (
                                        <div style={{ fontSize: "0.65rem", color: "#dc2626", fontWeight: 700, marginTop: 2 }}>
                                          {erroRC}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {dadosCelula && modo === "DIRETO_BOLETIM" && (
                <div
                  style={{
                    padding: "16px",
                    borderRadius: "12px",
                    backgroundColor: "#f8fafc",
                    border: "1px solid #e2e8f0",
                  }}
                >
                  <p style={{ margin: "0 0 12px", fontSize: "0.8rem", color: "#475569" }}>
                    Esta disciplina não possui colunas avaliativas cadastradas no diário desta turma no{" "}
                    {bimestre}º Bimestre (ex.: estudante transferido). Informe diretamente a nota final bimestral:
                  </p>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      color: "#1e293b",
                      marginBottom: 6,
                    }}
                  >
                    Nota Final Bimestral (0,0 a 10,0)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    autoFocus
                    placeholder="Ex.: 5,0"
                    value={notaDiretaInput}
                    onChange={(e) => setNotaDiretaInput(e.target.value)}
                    style={{
                      width: "140px",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid #94a3b8",
                      fontWeight: 800,
                      fontSize: "1rem",
                      textAlign: "center",
                      color: "#0f172a",
                      backgroundColor: "#ffffff",
                    }}
                  />
                </div>
              )}

              {/* Observação opcional para registro em auditoria */}
              {dadosCelula && (
                <div style={{ marginTop: "14px" }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      color: "#475569",
                      marginBottom: 4,
                    }}
                  >
                    Registro / observação do Conselho (opcional):
                  </label>
                  <input
                    type="text"
                    maxLength={255}
                    placeholder="Ex.: Ajuste autorizado pelo(a) professor(a) em Conselho de Classe"
                    value={observacao}
                    onChange={(e) => setObservacao(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid #cbd5e1",
                      fontSize: "0.8rem",
                      color: "#1e293b",
                      backgroundColor: "#ffffff",
                    }}
                  />
                </div>
              )}

              {/* Histórico de ajustes anteriores nesta célula */}
              {Array.isArray(dadosCelula?.historico_ajustes) &&
                dadosCelula.historico_ajustes.length > 0 && (
                  <div
                    style={{
                      marginTop: "14px",
                      padding: "10px 12px",
                      borderRadius: "10px",
                      backgroundColor: "#f8fafc",
                      border: "1px solid #e2e8f0",
                    }}
                  >
                    <div
                      style={{
                        fontSize: "0.68rem",
                        fontWeight: 800,
                        color: "#64748b",
                        textTransform: "uppercase",
                        marginBottom: "6px",
                      }}
                    >
                      Últimos registros de Conselho nesta disciplina
                    </div>
                    {dadosCelula.historico_ajustes.map((h) => (
                      <div
                        key={h.id}
                        style={{
                          fontSize: "0.72rem",
                          color: "#475569",
                          padding: "3px 0",
                          borderTop: "1px dashed #e2e8f0",
                        }}
                      >
                        <strong>{h.data_fmt}</strong> ·{" "}
                        {h.nota_anterior !== null ? formatarNotaPt(h.nota_anterior, 1) : "—"} →{" "}
                        <strong>{formatarNotaPt(h.nota_nova, 1)}</strong> por{" "}
                        {h.usuario_nome || h.usuario_perfil || "Direção"}
                        {h.observacao ? ` ("${h.observacao}")` : ""}
                      </div>
                    ))}
                  </div>
                )}
            </>
          )}
        </div>

        {/* ── Rodapé de Ações ──────────────────────────────────────────── */}
        <div
          style={{
            padding: "12px 22px",
            backgroundColor: "#f8fafc",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "flex-end",
            gap: "10px",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={salvando}
            style={{
              padding: "8px 18px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              backgroundColor: "#ffffff",
              color: "#475569",
              fontWeight: 700,
              fontSize: "0.82rem",
              cursor: "pointer",
            }}
          >
            Cancelar
          </button>
          {dadosCelula && (
            <button
              type="submit"
              disabled={salvando || loading}
              style={{
                padding: "8px 22px",
                borderRadius: "8px",
                border: "none",
                backgroundColor: salvando ? "#93c5fd" : "#16a34a",
                color: "#ffffff",
                fontWeight: 800,
                fontSize: "0.82rem",
                cursor: salvando ? "wait" : "pointer",
                boxShadow: "0 4px 12px rgba(22, 163, 74, 0.25)",
              }}
            >
              {salvando ? "Salvando..." : "Salvar Ajuste do Conselho"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
