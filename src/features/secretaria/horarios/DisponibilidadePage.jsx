// src/features/secretaria/horarios/DisponibilidadePage.jsx
// ============================================================
// Layout redesenhado: painel esquerdo de professores + cards de dias
// ============================================================
import React, { useState, useEffect, useCallback } from "react";
import api from "../../../services/api";
import BadgeVigenciaHorario, {
  resolverVigenciaFrontend,
  filtrarProfessoresVigentesNoTurno,
  filtrarVinculosVigentesNoTurno,
} from "./BadgeVigenciaHorario";

// ── Constantes ────────────────────────────────────────────────
const DIAS = [
  { num: 1, nome: "Segunda" },
  { num: 2, nome: "Terça"   },
  { num: 3, nome: "Quarta"  },
  { num: 4, nome: "Quinta"  },
  { num: 5, nome: "Sexta"   },
  { num: 6, nome: "Sábado"  },
];

const STATUS_CICLO = ["livre", "evitar", "indisponivel"];

const STATUS_STYLE = {
  livre:        { bg: "#22c55e", hover: "#16a34a", label: "Livre",         text: "#fff" },
  evitar:       { bg: "#f59e0b", hover: "#d97706", label: "Evitar",        text: "#fff" },
  indisponivel: { bg: "#ef4444", hover: "#dc2626", label: "Excluir",       text: "#fff" },
};

function proxStatus(s) {
  const idx = STATUS_CICLO.indexOf(s);
  return STATUS_CICLO[(idx + 1) % STATUS_CICLO.length];
}

// ── Componente principal ───────────────────────────────────────
export default function DisponibilidadePage({
  config,
  turnoInicial,
  modoGuiado = false,
  highlightProfId = null,
  onAvancarDiagnostico = null,
}) {
  const turnos           = config?.turnos      || ["matutino", "vespertino"];
  const diasLetivos      = config?.dias_semana || [1, 2, 3, 4, 5];
  const periodosPorTurno = config?.periodos    || { matutino: 5, vespertino: 5 };

  const [turno, setTurno]             = useState(turnoInicial || turnos[0] || "matutino");

  useEffect(() => {
    if (turnoInicial && turnoInicial !== turno) {
      setTurno(turnoInicial);
    }
  }, [turnoInicial]); // eslint-disable-line react-hooks/exhaustive-deps
  const [professores, setProfessores] = useState([]);
  const [profSel, setProfSel]         = useState(null);   // professor selecionado
  const [grid, setGrid]               = useState({});     // { profId: { dia: { ordem: status } } }
  const [dirty, setDirty]             = useState({});
  const [salvando, setSalvando]       = useState(false);
  const [msg, setMsg]                 = useState("");
  const [carregando, setCarregando]   = useState(true);
  const [busca, setBusca]             = useState("");
  const [showModalLimpar, setShowModalLimpar] = useState(false);
  
  // Preferências do Professor Selecionado
  const [prefAtual, setPrefAtual] = useState({ prefere_aula_unica: 0, evitar_janela_interna: 1 });
  const [salvandoPref, setSalvandoPref] = useState(false);

  const nPeriodos = periodosPorTurno[turno] || 5;
  const dias      = DIAS.filter(d => diasLetivos.includes(d.num));
  const vigencia  = resolverVigenciaFrontend(config);

  // ── Carga de dados ───────────────────────────────────────────
  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [resProfs, resDisp] = await Promise.all([
        api.get("/api/professores", { params: { turno, ano_letivo: vigencia.ano_letivo } }),
        api.get("/api/disponibilidades", { params: { turno, ano_letivo: vigencia.ano_letivo } }),
      ]);

      const lista = Array.isArray(resProfs.data)
        ? resProfs.data
        : (resProfs.data?.professores || []);

      // Filtra professores com vínculo ativo no turno e no semestre vigente (Anual ou Semestre Atual)
      const ativos = filtrarProfessoresVigentesNoTurno(lista, turno, vigencia.semestre_atual);
      setProfessores(ativos);

      // monta grid zerado (tudo livre)
      const g = {};
      for (const p of ativos) {
        g[p.id] = {};
        for (const d of dias) {
          g[p.id][d.num] = {};
          for (let o = 1; o <= nPeriodos; o++) g[p.id][d.num][o] = "livre";
        }
      }

      // preenche com dados salvos
      const disp = Array.isArray(resDisp.data) ? resDisp.data : [];
      for (const item of disp) {
        if (g[item.professor_id]?.[item.dia]) {
          g[item.professor_id][item.dia][item.ordem] = item.status || "livre";
        }
      }

      setGrid(g);
      setDirty({});

      // seleciona highlight ou primeiro
      if (highlightProfId && ativos.find(p => p.id === highlightProfId)) {
        setProfSel(highlightProfId);
      } else if (ativos.length > 0 && !profSel) {
        setProfSel(ativos[0].id);
      }
    } catch (e) {
      console.error("Erro ao carregar disponibilidades", e);
    } finally {
      setCarregando(false);
    }
  }, [turno, vigencia.ano_letivo]); // eslint-disable-line

  useEffect(() => { carregar(); }, [carregar]);

  // ── Carga de Preferências Individuais ──────────────────────────
  useEffect(() => {
    if (!profSel) return;
    api.get("/api/preferencias", { params: { professor_id: profSel, turno, ano_letivo: vigencia.ano_letivo } })
      .then(res => {
        setPrefAtual({
          prefere_aula_unica: res.data?.prefere_aula_unica || 0,
          evitar_janela_interna: res.data?.evitar_janela_interna !== undefined ? res.data.evitar_janela_interna : 0,
        });
      })
      .catch(err => console.error("Erro ao carregar preferências do professor:", err));
  }, [profSel, turno, vigencia.ano_letivo]);

  // ── Atualizar Preferência ──────────────────────────────────────
  async function togglePref(key) {
    if (!profSel) return;
    const newVal = prefAtual[key] ? 0 : 1;
    const novaPref = { ...prefAtual, [key]: newVal };
    setPrefAtual(novaPref); // otimista
    setSalvandoPref(true);
    try {
      await api.post("/api/preferencias/upsert", {
        professor_id: profSel,
        turno: turno,
        ano_letivo: vigencia.ano_letivo,
        ...novaPref,
      });
    } catch (e) {
      console.error("Erro ao salvar preferência:", e);
      setPrefAtual(prefAtual); // rollback em erro
    } finally {
      setSalvandoPref(false);
    }
  }

  // ── Toggle de slot ────────────────────────────────────────────
  function toggle(dia, ordem) {
    if (!profSel) return;
    setGrid(prev => {
      const cur = prev[profSel]?.[dia]?.[ordem] || "livre";
      return {
        ...prev,
        [profSel]: {
          ...prev[profSel],
          [dia]: { ...prev[profSel][dia], [ordem]: proxStatus(cur) },
        },
      };
    });
    setDirty(prev => ({ ...prev, [profSel]: true }));
  }

  // ── Próximo status em lote do dia inteiro (Amarelo=Evitar → Vermelho=Excluir → Verde=Livre) ──
  function getProxStatusDia(dia) {
    if (!profSel) return "evitar";
    const slotsDia = grid[profSel]?.[dia] || {};
    let todosEvitar = true;
    let todosIndisponivel = true;
    for (let o = 1; o <= nPeriodos; o++) {
      const st = slotsDia[o] || "livre";
      if (st !== "evitar") todosEvitar = false;
      if (st !== "indisponivel") todosIndisponivel = false;
    }
    if (todosEvitar) return "indisponivel";
    if (todosIndisponivel) return "livre";
    return "evitar";
  }

  function toggleDiaInteiro(dia) {
    if (!profSel) return;
    const novoStatus = getProxStatusDia(dia);
    setGrid(prev => {
      const novoDia = {};
      for (let o = 1; o <= nPeriodos; o++) {
        novoDia[o] = novoStatus;
      }
      return {
        ...prev,
        [profSel]: {
          ...(prev[profSel] || {}),
          [dia]: novoDia,
        },
      };
    });
    setDirty(prev => ({ ...prev, [profSel]: true }));
  }

  // ── Salvar ────────────────────────────────────────────────────
  async function salvarTudo() {
    const ids = Object.keys(dirty).map(Number);
    if (ids.length === 0) {
      setMsg("Nada para salvar.");
      setTimeout(() => setMsg(""), 2500);
      return;
    }
    setSalvando(true);
    setMsg("");
    let erros = 0;
    const profsComErro = {};
    for (const profId of ids) {
      for (const d of dias) {
        const periodos = [];
        for (let o = 1; o <= nPeriodos; o++) {
          periodos.push({ ordem: o, status: grid[profId]?.[d.num]?.[o] || "livre" });
        }
        try {
          await api.post("/api/disponibilidades/upsert", {
            professor_id: profId,
            turno:        turno.toLowerCase(),
            ano_letivo:   vigencia.ano_letivo,
            dia_semana:   d.num,
            status_padrao: "livre",
            periodos,
          });
        } catch {
          erros++;
          profsComErro[profId] = true;
        }
      }
    }
    setSalvando(false);
    setDirty(profsComErro);
    if (erros > 0) {
      setMsg(`⚠️ Falha ao salvar ${erros} registro(s). O botão "Salvar Tudo" permanece ativo para nova tentativa.`);
    } else {
      setMsg("✅ Salvo com sucesso!");
      setTimeout(() => setMsg(""), 3000);
    }
  }

  // ── Limpar Tudo ───────────────────────────────────────────────
  // Reseta TODOS os professores para "livre" em todos os slots e salva no BD.
  // Útil para: inicializar professores sem dados ou limpar restrições antigas.
  async function executarLimparTudo() {
    const total = professores.length;
    if (total === 0) return;
    
    setShowModalLimpar(false);

    // 1) Monta grid zerado (tudo livre) para todos os professores
    const novoGrid = {};
    const novoDirty = {};
    for (const p of professores) {
      novoGrid[p.id] = {};
      novoDirty[p.id] = true;
      for (const d of dias) {
        novoGrid[p.id][d.num] = {};
        for (let o = 1; o <= nPeriodos; o++) novoGrid[p.id][d.num][o] = "livre";
      }
    }
    setGrid(novoGrid);
    setDirty(novoDirty);

    // 2) Salva todos no BD imediatamente
    setSalvando(true);
    setMsg("🧹 Limpando e salvando todos os professores…");
    let erros = 0;
    let salvos = 0;
    const profsComErro = {};
    for (const p of professores) {
      for (const d of dias) {
        const periodos = [];
        for (let o = 1; o <= nPeriodos; o++) periodos.push({ ordem: o, status: "livre" });
        try {
          await api.post("/api/disponibilidades/upsert", {
            professor_id:  p.id,
            turno:         turno.toLowerCase(),
            ano_letivo:    vigencia.ano_letivo,
            dia_semana:    d.num,
            status_padrao: "livre",
            periodos,
          });
          salvos++;
        } catch {
          erros++;
          profsComErro[p.id] = true;
        }
      }
    }
    setSalvando(false);
    setDirty(profsComErro);
    const msg = erros > 0
      ? `⚠️ Concluído com ${erros} erro(s) (${salvos} registros salvos). Clique em "Salvar Tudo" para reenviar os pendentes.`
      : `✅ ${total} professores inicializados como Livre!`;
    setMsg(msg);
    if (erros === 0) {
      setTimeout(() => setMsg(""), 4000);
    }
  }

  // ── Helpers ───────────────────────────────────────────────────
  // Helper para extrair disciplinas únicas do professor no turno e semestre vigente
  const getDisciplinas = (p) => {
    if (!p) return [];
    const vincSource = Array.isArray(p.vinculos_vigentes) && p.vinculos_vigentes.length > 0
      ? p.vinculos_vigentes
      : filtrarVinculosVigentesNoTurno(p.vinculos, turno, vigencia.semestre_atual);
    if (vincSource.length > 0) {
      const d = vincSource
        .filter(v => v.disciplina_nome)
        .map(v => v.disciplina_nome);
      if (d.length > 0) return [...new Set(d)];
    }
    const fallback = p.disciplina_nome || p.disciplina;
    return fallback ? [fallback] : ["—"];
  };

  const profsFiltrados = professores.filter(p =>
    !busca || `${p.nome} ${getDisciplinas(p).join(" ")}`.toLowerCase().includes(busca.toLowerCase())
  );

  const profAtual = professores.find(p => p.id === profSel);

  const temDirty = Object.keys(dirty).length > 0;

  // ordinal
  const ord = n => `${n}º`;

  // ── Render ────────────────────────────────────────────────────
  return (
    <div style={{ fontFamily: "'Montserrat', sans-serif", display: "flex", flexDirection: "column", gap: 0, flex: 1, minHeight: 0 }}>

      {/* ── Barra superior ── */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "14px 24px", borderBottom: "1px solid #e2e8f0",
        background: "#fff", flexWrap: "wrap", gap: 12,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontSize: 20 }}>📅</span>
            <div>
              <h2 style={{ margin: 0, fontSize: 16.5, fontWeight: 700, color: "#1e3a5f" }}>
                Disponibilidade dos Professores
              </h2>
              {modoGuiado && (
                <div style={{ fontSize: 11.5, color: "#64748b", fontWeight: 500 }}>
                  Clique nos horários para alternar entre Livre (verde), Evitar (laranja) e Excluir (vermelho)
                </div>
              )}
            </div>
          </div>
          {!modoGuiado && <BadgeVigenciaHorario config={config} variant="inline" />}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {/* Seletor de turno (exibido apenas fora do modo guiado) */}
          {!modoGuiado && (
            <div style={{ display: "flex", gap: 0, borderRadius: 8, overflow: "hidden", border: "1px solid #e2e8f0" }}>
              {turnos.map(t => (
                <button key={t} onClick={() => setTurno(t)} style={{
                  padding: "8px 18px", border: "none", cursor: "pointer",
                  background: turno === t ? "#2563eb" : "#fff",
                  color:      turno === t ? "#fff"    : "#64748b",
                  fontWeight: 700, fontSize: 12, textTransform: "uppercase",
                  letterSpacing: 0.5, transition: "all 0.18s",
                }}>
                  {t}
                </button>
              ))}
            </div>
          )}

          {/* Limpar Tudo */}
          <button onClick={() => setShowModalLimpar(true)} disabled={salvando} title="Apaga todas as marcações e inicializa todos os professores como Livre" style={{
            padding: "8px 16px", borderRadius: 8,
            border: "1px solid #fca5a5",
            background: salvando ? "#e2e8f0" : "#fff1f2",
            color: salvando ? "#94a3b8" : "#dc2626",
            fontWeight: 700, fontSize: 12.5,
            cursor: salvando ? "not-allowed" : "pointer",
            transition: "all 0.18s",
          }}
            onMouseEnter={e => { if (!salvando) { e.currentTarget.style.background = "#fecdd3"; } }}
            onMouseLeave={e => { if (!salvando) { e.currentTarget.style.background = "#fff1f2"; } }}
          >
            🧹 Limpar Tudo
          </button>

          {/* Salvar */}
          <button onClick={salvarTudo} disabled={salvando || !temDirty} style={{
            padding: "8px 18px", borderRadius: 8, border: "none",
            background: temDirty ? "#2563eb" : "#e2e8f0",
            color: temDirty ? "#fff" : "#94a3b8",
            fontWeight: 700, fontSize: 12.5, cursor: temDirty ? "pointer" : "not-allowed",
            transition: "all 0.18s",
          }}>
            {salvando ? "Salvando…" : "💾 Salvar Tudo"}
          </button>

          {/* Avanço Guiado para Etapa 2 (Diagnóstico) */}
          {typeof onAvancarDiagnostico === "function" && (
            <button
              type="button"
              onClick={() => {
                if (temDirty) {
                  setMsg("⚠️ Salve as alterações de disponibilidade antes de avançar para o Diagnóstico.");
                  return;
                }
                onAvancarDiagnostico();
              }}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                background: temDirty ? "#f8fafc" : "#0f172a",
                color: temDirty ? "#64748b" : "#ffffff",
                fontWeight: 700,
                fontSize: 12.5,
                cursor: "pointer",
                transition: "all 0.18s",
              }}
              title="Seguir para a Etapa 2: Diagnóstico de Prontidão"
            >
              Diagnóstico →
            </button>
          )}
        </div>

        {msg && (
          <div style={{
            width: "100%", textAlign: "center", fontSize: 13, fontWeight: 600,
            color: msg.startsWith("✅") ? "#15803d" : msg.startsWith("⚠️") ? "#b45309" : "#64748b",
          }}>{msg}</div>
        )}
      </div>

      {/* ── Corpo: painel esquerdo + área de dias ── */}
      <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>

        {/* ── Painel esquerdo — Lista de professores ── */}
        <div style={{
          width: 240, flexShrink: 0,
          borderRight: "1px solid #e2e8f0",
          background: "#f8fafc",
          display: "flex", flexDirection: "column",
        }}>
          {/* Header do painel */}
          <div style={{ padding: "14px 16px 10px", borderBottom: "1px solid #e2e8f0" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>
              👤 Professores
            </div>
            <input
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Buscar…"
              style={{
                width: "100%", padding: "7px 10px", borderRadius: 7,
                border: "1px solid #e2e8f0", fontSize: 12,
                background: "#fff", outline: "none", boxSizing: "border-box",
              }}
            />
          </div>

          {/* Lista */}
          <div style={{ flex: 1, overflowY: "auto", padding: "8px 8px" }}>
            {carregando ? (
              <div style={{ textAlign: "center", color: "#94a3b8", fontSize: 13, padding: 24 }}>Carregando…</div>
            ) : profsFiltrados.length === 0 ? (
              <div style={{ textAlign: "center", color: "#94a3b8", fontSize: 12, padding: 20 }}>Nenhum professor</div>
            ) : profsFiltrados.map(p => {
              const sel     = p.id === profSel;
              const isDirty = dirty[p.id];
              return (
                <button
                  key={p.id}
                  onClick={() => setProfSel(p.id)}
                  style={{
                    width: "100%", textAlign: "left",
                    padding: "10px 12px", borderRadius: 9, marginBottom: 4,
                    border: sel ? "2px solid #2563eb" : "2px solid transparent",
                    background: sel ? "#eff6ff" : "transparent",
                    cursor: "pointer", transition: "all 0.15s",
                    position: "relative",
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: sel ? 700 : 600, color: sel ? "#1d4ed8" : "#1e293b", lineHeight: 1.3 }}>
                    {p.nome}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
                    {getDisciplinas(p).map(d => (
                      <span key={d} style={{
                        background: sel ? "#bfdbfe" : "#e2e8f0",
                        color: sel ? "#1d4ed8" : "#475569",
                        padding: "2px 6px",
                        borderRadius: 4,
                        fontSize: 10,
                        fontWeight: 700
                      }}>
                        {d}
                      </span>
                    ))}
                  </div>
                  {isDirty && (
                    <span style={{
                      position: "absolute", top: 8, right: 8,
                      width: 8, height: 8, borderRadius: "50%",
                      background: "#f59e0b",
                    }} />
                  )}
                </button>
              );
            })}
          </div>

          {/* Legenda */}
          <div style={{ padding: "12px 14px", borderTop: "1px solid #e2e8f0", display: "flex", flexDirection: "column", gap: 6 }}>
            {Object.entries(STATUS_STYLE).map(([s, c]) => (
              <div key={s} style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <div style={{ width: 14, height: 14, borderRadius: 4, background: c.bg, flexShrink: 0 }} />
                <span style={{ fontSize: 11, color: "#64748b" }}>{c.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Área principal — Cards dos dias ── */}
        <div style={{ flex: 1, overflowX: "auto", overflowY: "auto", background: "#f1f5f9", padding: "20px 16px" }}>

          {/* Badge do professor selecionado */}
          {profAtual ? (
            <div style={{
              display: "flex", justifyContent: "center", marginBottom: 20,
            }}>
              <div style={{
                display: "inline-flex", alignItems: "center", gap: 10,
                background: "#1e3a5f", color: "#fff",
                padding: "10px 22px", borderRadius: 40,
                boxShadow: "0 4px 16px rgba(30,58,95,0.25)",
              }}>
                <div style={{
                  width: 34, height: 34, borderRadius: "50%",
                  background: "#2563eb", display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 15, fontWeight: 800,
                }}>
                  {profAtual.nome?.[0] || "?"}
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{profAtual.nome}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                    {getDisciplinas(profAtual).map(d => (
                      <span key={d} style={{
                        background: "rgba(255,255,255,0.25)",
                        color: "#fff",
                        padding: "2px 8px",
                        borderRadius: 4,
                        fontSize: 11,
                        fontWeight: 700
                      }}>
                        {d}
                      </span>
                    ))}
                    <span style={{
                      background: "rgba(0,0,0,0.15)",
                      color: "#93c5fd",
                      padding: "2px 8px",
                      borderRadius: 4,
                      fontSize: 11,
                      fontWeight: 700
                    }}>
                      {turno.charAt(0).toUpperCase() + turno.slice(1)}
                    </span>
                  </div>
                </div>
                <div style={{
                  background: "rgba(255,255,255,0.15)", borderRadius: 20, padding: "3px 12px", fontSize: 11, fontWeight: 600,
                }}>
                  {nPeriodos} aulas/dia
                </div>
              </div>
            </div>
          ) : (
            <div style={{
              textAlign: "center", color: "#94a3b8", fontSize: 14, marginBottom: 20,
              background: "#fff", borderRadius: 12, padding: "16px 24px",
              border: "2px dashed #e2e8f0",
            }}>
              ← Selecione um professor na lista para configurar a disponibilidade
            </div>
          )}

          {/* Cards dos dias */}
          {carregando ? (
            <div style={{ textAlign: "center", color: "#94a3b8", padding: 40 }}>Carregando…</div>
          ) : (
            <div style={{ display: "flex", gap: 12, flexWrap: "nowrap", justifyContent: "stretch", width: "100%" }}>
              {dias.map(d => (
                <div key={d.num} style={{
                  flex: 1,
                  background: "#fff",
                  borderRadius: 16,
                  boxShadow: "0 2px 12px rgba(0,0,0,0.07)",
                  border: "1px solid #e2e8f0",
                  padding: "14px 12px",
                  display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
                  minWidth: 0,
                }}>
                  {/* Nome do dia + Badge rápido de alternância do dia inteiro */}
                  {(() => {
                    const proxDia = getProxStatusDia(d.num);
                    const scDia   = STATUS_STYLE[proxDia];
                    const ativo   = !!profSel;
                    return (
                      <div style={{
                        display: "flex", alignItems: "center", justifyContent: "space-between",
                        paddingBottom: 8, borderBottom: "2px solid #e2e8f0", width: "100%",
                      }}>
                        <span style={{ width: 22, flexShrink: 0 }} />
                        <span style={{
                          fontSize: 12, fontWeight: 800, color: "#1e3a5f",
                          textTransform: "uppercase", letterSpacing: 0.8, textAlign: "center",
                        }}>
                          {d.nome}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleDiaInteiro(d.num)}
                          disabled={!ativo}
                          style={{
                            width: 22,
                            height: 14,
                            borderRadius: 999,
                            border: "none",
                            padding: 0,
                            flexShrink: 0,
                            background: ativo ? scDia.bg : "#cbd5e1",
                            cursor: ativo ? "pointer" : "not-allowed",
                            boxShadow: ativo ? `0 1px 5px ${scDia.bg}88` : "none",
                            transition: "all 0.15s ease",
                          }}
                          onMouseEnter={e => {
                            if (ativo) {
                              e.currentTarget.style.background = scDia.hover;
                              e.currentTarget.style.transform = "scale(1.12)";
                            }
                          }}
                          onMouseLeave={e => {
                            if (ativo) {
                              e.currentTarget.style.background = scDia.bg;
                              e.currentTarget.style.transform = "scale(1)";
                            }
                          }}
                        />
                      </div>
                    );
                  })()}

                  {/* Botões de slot */}
                  {Array.from({ length: nPeriodos }, (_, i) => i + 1).map(ordem => {
                    const status  = (profSel && grid[profSel]?.[d.num]?.[ordem]) || "livre";
                    const sc      = STATUS_STYLE[status];
                    const ativo   = !!profSel;
                    const hTurno  = config?.horarios_por_turno?.[String(turno || "").toLowerCase()] || {};
                    const hSlot   = hTurno[ordem] || hTurno[String(ordem)] || null;
                    const hIni    = hSlot?.inicio || "";
                    const hRange  = hSlot?.inicio && hSlot?.fim ? ` (${hSlot.inicio}–${hSlot.fim})` : "";
                    const labelBase = hIni ? `${ord(ordem)} · ${hIni}` : ord(ordem);
                    return (
                      <button
                        key={ordem}
                        onClick={() => toggle(d.num, ordem)}
                        disabled={!ativo}
                        title={ativo ? `${d.nome} · ${ord(ordem)} aula${hRange} · ${sc.label}` : "Selecione um professor"}
                        style={{
                          width: "100%", height: 38, borderRadius: 20,
                          border: "none",
                          background: ativo ? sc.bg : "#e2e8f0",
                          color: ativo ? sc.text : "#94a3b8",
                          fontWeight: 700, fontSize: hIni && status !== "livre" ? 12 : 13,
                          cursor: ativo ? "pointer" : "not-allowed",
                          transition: "all 0.15s",
                          boxShadow: ativo ? `0 2px 8px ${sc.bg}88` : "none",
                        }}
                        onMouseEnter={e => { if (ativo) e.currentTarget.style.background = sc.hover; }}
                        onMouseLeave={e => { if (ativo) e.currentTarget.style.background = sc.bg; }}
                      >
                        {status === "livre" ? labelBase : `${labelBase} - ${sc.label}`}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}

          {/* Painel de Exceções do Professor (Opcional) */}
          {profAtual && !carregando && (
            <div style={{
              marginTop: 24, background: "#fff", padding: "20px 24px",
              borderRadius: 16, border: "1px solid #e2e8f0", boxShadow: "0 2px 12px rgba(0,0,0,0.04)"
            }}>
              <h3 style={{ margin: "0 0 16px", fontSize: 15, fontWeight: 700, color: "#1e3a5f", display: "flex", alignItems: "center", gap: 8 }}>
                <span>⚙️</span> Exceções para {profAtual.nome.split(" ")[0]}
                {salvandoPref && <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600 }}>Salvando...</span>}
              </h3>
              
              <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
                {/* Toggle: Aula Simples */}
                <label style={{
                  display: "flex", alignItems: "center", gap: 12, cursor: "pointer",
                  background: prefAtual.prefere_aula_unica ? "#eff6ff" : "#f8fafc",
                  padding: "12px 16px", borderRadius: 12, border: prefAtual.prefere_aula_unica ? "1px solid #bfdbfe" : "1px solid #e2e8f0",
                  transition: "all 0.2s", flex: "1 1 300px"
                }}>
                  <div style={{ position: "relative", width: 44, height: 24, borderRadius: 12, background: prefAtual.prefere_aula_unica ? "#3b82f6" : "#cbd5e1", transition: "0.3s" }}>
                    <div style={{ position: "absolute", top: 2, left: prefAtual.prefere_aula_unica ? 22 : 2, width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "0.3s", boxShadow: "0 2px 4px rgba(0,0,0,0.2)" }} />
                  </div>
                  <input type="checkbox" checked={!!prefAtual.prefere_aula_unica} onChange={() => togglePref("prefere_aula_unica")} style={{ display: "none" }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: prefAtual.prefere_aula_unica ? "#1e3a5f" : "#475569" }}>Preferência por Aula Simples</div>
                    <div style={{ fontSize: 11, color: "#64748b" }}>Evita agrupar aulas em duplas (germinadas).</div>
                  </div>
                </label>

                {/* Toggle: Sem Janelas */}
                <label style={{
                  display: "flex", alignItems: "center", gap: 12, cursor: "pointer",
                  background: prefAtual.evitar_janela_interna ? "#eff6ff" : "#f8fafc",
                  padding: "12px 16px", borderRadius: 12, border: prefAtual.evitar_janela_interna ? "1px solid #bfdbfe" : "1px solid #e2e8f0",
                  transition: "all 0.2s", flex: "1 1 300px"
                }}>
                  <div style={{ position: "relative", width: 44, height: 24, borderRadius: 12, background: prefAtual.evitar_janela_interna ? "#3b82f6" : "#cbd5e1", transition: "0.3s" }}>
                    <div style={{ position: "absolute", top: 2, left: prefAtual.evitar_janela_interna ? 22 : 2, width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "0.3s", boxShadow: "0 2px 4px rgba(0,0,0,0.2)" }} />
                  </div>
                  <input type="checkbox" checked={!!prefAtual.evitar_janela_interna} onChange={() => togglePref("evitar_janela_interna")} style={{ display: "none" }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: prefAtual.evitar_janela_interna ? "#1e3a5f" : "#475569" }}>Sem Janelas (Horários Vagos)</div>
                    <div style={{ fontSize: 11, color: "#64748b" }}>Obriga que os horários vagos sejam apenas no início ou no fim do turno.</div>
                  </div>
                </label>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Modal Limpar Tudo ── */}
      {showModalLimpar && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)",
          zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center"
        }}>
          <div style={{
            background: "#fff", width: 420, borderRadius: 16, padding: 32,
            boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
            textAlign: "center"
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: "50%", background: "#fee2e2",
              color: "#dc2626", fontSize: 28, display: "flex", alignItems: "center", justifyContent: "center",
              margin: "0 auto 20px"
            }}>
              ⚠️
            </div>
            <h3 style={{ margin: "0 0 12px", fontSize: 20, color: "#1e293b", fontWeight: 700 }}>
              Confirmar Limpeza Total
            </h3>
            <p style={{ margin: "0 0 24px", color: "#64748b", fontSize: 14, lineHeight: 1.5 }}>
              Isso vai apagar <strong>todas as marcações</strong> de Evitar/Excluir de <strong>{professores.length} professores</strong> e salvar tudo como Livre.
              <br /><br />Esta ação não pode ser desfeita. Deseja continuar?
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
              <button
                onClick={() => setShowModalLimpar(false)}
                style={{
                  padding: "10px 24px", borderRadius: 8, border: "1px solid #e2e8f0",
                  background: "#fff", color: "#64748b", fontWeight: 600, cursor: "pointer",
                  transition: "background 0.2s"
                }}
                onMouseEnter={e => e.currentTarget.style.background = "#f8fafc"}
                onMouseLeave={e => e.currentTarget.style.background = "#fff"}
              >
                Cancelar
              </button>
              <button
                onClick={executarLimparTudo}
                style={{
                  padding: "10px 24px", borderRadius: 8, border: "none",
                  background: "#ef4444", color: "#fff", fontWeight: 600, cursor: "pointer",
                  transition: "background 0.2s"
                }}
                onMouseEnter={e => e.currentTarget.style.background = "#dc2626"}
                onMouseLeave={e => e.currentTarget.style.background = "#ef4444"}
              >
                Sim, Limpar Tudo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
