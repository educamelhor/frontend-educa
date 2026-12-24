// src/features/pedagogico/conteudos/ConteudosProgramaticos.jsx
// ============================================================================
// EDUCA.MELHOR — Vitrine Guiada de Conteúdos Curriculares
// Experiência progressiva em 3 passos, sem fadiga visual:
//   1) Disciplinas (cards estilo vitrine/badge com cores e bordas distintas)
//   2) Ano / Série (organizados por etapa: Fundamental II e Ensino Médio)
//   3) Conteúdos Curriculares (filtráveis por período e palavra-chave)
// ============================================================================

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Atom,
  Bookmark,
  BookOpen,
  Brain,
  Calculator,
  ChevronRight,
  Clock,
  Dna,
  Dumbbell,
  FlaskConical,
  FolderOpen,
  Globe,
  GraduationCap,
  Landmark,
  Languages,
  Layers,
  Microscope,
  Palette,
  Search,
  Users,
} from "lucide-react";
import api from "../../../services/api";
import {
  AREAS_BNCC,
  CONTEUDOS_CURRICULARES,
  DISCIPLINAS_VITRINE,
  ETAPAS_CATALOGO,
  getSeriesPorDisciplina,
  normalizarRegistroApi,
  normalizarTexto,
} from "./conteudosCatalogo";
import "./ConteudosProgramaticos.css";

const ICON_MAP = {
  BookOpen,
  Calculator,
  Microscope,
  Landmark,
  Globe,
  Languages,
  Palette,
  Dumbbell,
  Atom,
  FlaskConical,
  Dna,
  Brain,
  Users,
};

function DisciplinaIcon({ name, size = 22, strokeWidth = 2 }) {
  const IconComp = ICON_MAP[name] || BookOpen;
  return <IconComp size={size} strokeWidth={strokeWidth} />;
}

// ── Error Boundary para blindagem de renderização ───────────────────────────
class VitrineErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("[ConteudosVitrine] Erro de renderização:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="cpv-root">
          <div className="cpv-container">
            <div className="cpv-empty-card" style={{ "--accent-soft": "#eff6ff", "--accent-text": "#1d4ed8" }}>
              <div className="cpv-empty-icon">
                <BookOpen size={30} />
              </div>
              <h2 className="cpv-empty-title">Não foi possível exibir a vitrine</h2>
              <p className="cpv-empty-desc">
                Ocorreu uma instabilidade momentânea ao montar esta visualização.
              </p>
              <div className="cpv-empty-actions">
                <button
                  type="button"
                  className="cpv-btn-ghost"
                  onClick={() => this.setState({ hasError: false })}
                >
                  Recarregar vitrine
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function ConteudosProgramaticos() {
  return (
    <VitrineErrorBoundary>
      <ConteudosVitrinePage />
    </VitrineErrorBoundary>
  );
}

function ConteudosVitrinePage() {
  // Navegação guiada: null -> Passo 1 | disciplina -> Passo 2 | disciplina + serie -> Passo 3
  const [disciplinaAtiva, setDisciplinaAtiva] = useState(null);
  const [serieAtiva, setSerieAtiva] = useState(null);

  // Filtros leves do Passo 1 (Disciplinas)
  const [areaFiltro, setAreaFiltro] = useState("TODAS");
  const [etapaFiltro, setEtapaFiltro] = useState("TODAS");
  const [buscaDisciplina, setBuscaDisciplina] = useState("");

  // Filtros leves do Passo 3 (Conteúdos)
  const [periodoFiltro, setPeriodoFiltro] = useState("TODOS");
  const [buscaConteudo, setBuscaConteudo] = useState("");

  // Hidratação silenciosa opcional de conteúdos existentes no backend
  const [apiIndex, setApiIndex] = useState({});
  const [carregandoApi, setCarregandoApi] = useState(false);

  useEffect(() => {
    let ativo = true;
    const hidratarConteudosExistentes = async () => {
      try {
        setCarregandoApi(true);
        const { data } = await api.get("/conteudos/admin/lista");
        if (!ativo || !data?.ok || !Array.isArray(data.registros)) return;

        const mapa = {};
        for (const reg of data.registros) {
          const item = normalizarRegistroApi(reg);
          if (!item) continue;
          const chave = `${item.disciplinaCodigo}::${item.serieId}`;
          if (!mapa[chave]) mapa[chave] = [];
          mapa[chave].push(item);
        }
        setApiIndex(mapa);
      } catch {
        // Vitrine funciona de forma autônoma mesmo sem dados na API ou sem permissão admin
      } finally {
        if (ativo) setCarregandoApi(false);
      }
    };

    hidratarConteudosExistentes();
    return () => {
      ativo = false;
    };
  }, []);

  // Índice unificado (Catálogo curado + registros da escola)
  const getConteudosPara = (disciplinaCodigo, serieId) => {
    const chave = `${disciplinaCodigo}::${serieId}`;
    const estaticos = Array.isArray(CONTEUDOS_CURRICULARES[chave])
      ? CONTEUDOS_CURRICULARES[chave]
      : [];
    const daApi = Array.isArray(apiIndex[chave]) ? apiIndex[chave] : [];
    return [...estaticos, ...daApi];
  };

  // Disciplinas filtradas no Passo 1
  const disciplinasVisiveis = useMemo(() => {
    const q = normalizarTexto(buscaDisciplina);
    return DISCIPLINAS_VITRINE.filter((disc) => {
      if (areaFiltro !== "TODAS" && disc.area !== areaFiltro) return false;
      if (etapaFiltro !== "TODAS" && !disc.etapas.includes(etapaFiltro)) return false;
      if (q) {
        const alvo = normalizarTexto(`${disc.nome} ${disc.areaLabel} ${disc.tagline} ${disc.abreviatura}`);
        if (!alvo.includes(q)) return false;
      }
      return true;
    });
  }, [areaFiltro, etapaFiltro, buscaDisciplina]);

  // Séries disponíveis para a disciplina selecionada (Passo 2 & troca rápida do Passo 3)
  const seriesDisponiveis = useMemo(
    () => getSeriesPorDisciplina(disciplinaAtiva),
    [disciplinaAtiva]
  );

  const seriesFundII = useMemo(
    () => seriesDisponiveis.filter((s) => s.etapa === "FUND_II"),
    [seriesDisponiveis]
  );

  const seriesMedio = useMemo(
    () => seriesDisponiveis.filter((s) => s.etapa === "MEDIO"),
    [seriesDisponiveis]
  );

  // Conteúdos do par (Disciplina × Série) no Passo 3
  const conteudosDaSerie = useMemo(() => {
    if (!disciplinaAtiva || !serieAtiva) return [];
    return getConteudosPara(disciplinaAtiva.codigo, serieAtiva.id);
  }, [disciplinaAtiva, serieAtiva, apiIndex]);

  // Períodos únicos presentes nos conteúdos carregados (agnóstico: bimestre, semestre, módulo...)
  const periodosDisponiveis = useMemo(() => {
    const vistos = new Map();
    for (const item of conteudosDaSerie) {
      const label = item.periodo || "Geral";
      if (!vistos.has(label)) {
        vistos.set(label, Number(item.periodoOrdem) || 99);
      }
    }
    return Array.from(vistos.entries())
      .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
      .map(([label]) => label);
  }, [conteudosDaSerie]);

  // Conteúdos filtrados e agrupados por período
  const gruposPorPeriodo = useMemo(() => {
    const q = normalizarTexto(buscaConteudo);
    const filtrados = conteudosDaSerie.filter((item) => {
      if (periodoFiltro !== "TODOS" && (item.periodo || "Geral") !== periodoFiltro) {
        return false;
      }
      if (q) {
        const textoTopicos = (item.topicos || [])
          .map((t) => `${t.titulo} ${(t.subitens || []).join(" ")}`)
          .join(" ");
        const alvo = normalizarTexto(
          `${item.unidadeTematica} ${item.titulo} ${(item.habilidades || []).join(" ")} ${textoTopicos} ${item.descricao || ""}`
        );
        if (!alvo.includes(q)) return false;
      }
      return true;
    });

    const grupos = new Map();
    for (const item of filtrados) {
      const p = item.periodo || "Geral";
      if (!grupos.has(p)) {
        grupos.set(p, {
          periodo: p,
          ordem: Number(item.periodoOrdem) || 99,
          itens: [],
        });
      }
      grupos.get(p).itens.push(item);
    }

    return Array.from(grupos.values()).sort(
      (a, b) => a.ordem - b.ordem || a.periodo.localeCompare(b.periodo)
    );
  }, [conteudosDaSerie, periodoFiltro, buscaConteudo]);

  // Ações de navegação com rolagem suave
  const rolarTopo = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const selecionarDisciplina = (disc) => {
    setDisciplinaAtiva(disc);
    setSerieAtiva(null);
    setPeriodoFiltro("TODOS");
    setBuscaConteudo("");
    rolarTopo();
  };

  const selecionarSerie = (serie) => {
    setSerieAtiva(serie);
    setPeriodoFiltro("TODOS");
    setBuscaConteudo("");
    rolarTopo();
  };

  const voltarParaDisciplinas = () => {
    setDisciplinaAtiva(null);
    setSerieAtiva(null);
    setPeriodoFiltro("TODOS");
    setBuscaConteudo("");
    rolarTopo();
  };

  const voltarParaSeries = () => {
    setSerieAtiva(null);
    setPeriodoFiltro("TODOS");
    setBuscaConteudo("");
    rolarTopo();
  };

  const passoAtual = !disciplinaAtiva ? 1 : !serieAtiva ? 2 : 3;

  // Variáveis CSS dinâmicas do tema da disciplina selecionada
  const discThemeVars = disciplinaAtiva
    ? {
        "--hero-gradient": disciplinaAtiva.gradient,
        "--hero-shadow": disciplinaAtiva.shadow,
        "--accent-gradient": disciplinaAtiva.gradient,
        "--accent-color": disciplinaAtiva.accent,
        "--accent-soft": disciplinaAtiva.accentSoft,
        "--accent-text": disciplinaAtiva.accentText,
        "--accent-shadow": disciplinaAtiva.shadow,
      }
    : {};

  return (
    <div className="cpv-root" style={discThemeVars}>
      <div className="cpv-container">
        {/* ── Cabeçalho Editorial & Trilha Guiada ───────────────────────── */}
        <header className="cpv-topbar">
          <div className="cpv-brand">
            <div className="cpv-brand-badge">
              <Layers size={22} strokeWidth={2.2} />
            </div>
            <div>
              <h1 className="cpv-title">Conteúdos Curriculares</h1>
              <p className="cpv-subtitle">
                {passoAtual === 1 && "Selecione uma disciplina para explorar os anos e séries disponíveis."}
                {passoAtual === 2 && `Escolha o ano ou série de ${disciplinaAtiva.nome}.`}
                {passoAtual === 3 && `Vitrine curricular de ${disciplinaAtiva.nome} — ${serieAtiva.label}.`}
              </p>
            </div>
          </div>

          <nav className="cpv-stepper" aria-label="Navegação guiada de conteúdos">
            <button
              type="button"
              onClick={voltarParaDisciplinas}
              className={`cpv-step-pill ${passoAtual === 1 ? "is-active" : "is-clickable"}`}
            >
              <span className="cpv-step-num">1</span>
              <span>{disciplinaAtiva ? disciplinaAtiva.nome : "Disciplina"}</span>
            </button>

            <span className="cpv-step-sep" aria-hidden="true">
              <ChevronRight size={14} />
            </span>

            <button
              type="button"
              disabled={!disciplinaAtiva}
              onClick={disciplinaAtiva ? voltarParaSeries : undefined}
              className={`cpv-step-pill ${
                passoAtual === 2 ? "is-active" : disciplinaAtiva ? "is-clickable" : ""
              }`}
            >
              <span className="cpv-step-num">2</span>
              <span>{serieAtiva ? serieAtiva.label : "Ano / Série"}</span>
            </button>

            <span className="cpv-step-sep" aria-hidden="true">
              <ChevronRight size={14} />
            </span>

            <span className={`cpv-step-pill ${passoAtual === 3 ? "is-active" : ""}`}>
              <span className="cpv-step-num">3</span>
              <span>Conteúdos</span>
            </span>
          </nav>
        </header>

        {/* ════════════════════════════════════════════════════════════════
            PASSO 1 — VITRINE DE DISCIPLINAS (ESTILO NETFLIX / BADGE)
           ════════════════════════════════════════════════════════════════ */}
        {passoAtual === 1 && (
          <section key="stage-disciplinas" className="cpv-stage">
            <div className="cpv-toolbar">
              <div className="cpv-area-pills" role="tablist" aria-label="Filtrar por área do conhecimento">
                {AREAS_BNCC.map((area) => (
                  <button
                    key={area.id}
                    type="button"
                    role="tab"
                    aria-selected={areaFiltro === area.id}
                    onClick={() => setAreaFiltro(area.id)}
                    className={`cpv-pill-btn ${areaFiltro === area.id ? "is-active" : ""}`}
                  >
                    {area.label}
                  </button>
                ))}
              </div>

              <div className="cpv-toolbar-right">
                <div className="cpv-segmented" role="group" aria-label="Filtrar por etapa">
                  {ETAPAS_CATALOGO.map((etapa) => (
                    <button
                      key={etapa.id}
                      type="button"
                      onClick={() => setEtapaFiltro(etapa.id)}
                      className={`cpv-seg-btn ${etapaFiltro === etapa.id ? "is-active" : ""}`}
                    >
                      {etapa.label}
                    </button>
                  ))}
                </div>

                <div className="cpv-search-wrap">
                  <Search size={15} className="cpv-search-icon" />
                  <input
                    type="text"
                    value={buscaDisciplina}
                    onChange={(e) => setBuscaDisciplina(e.target.value)}
                    placeholder="Buscar disciplina..."
                    className="cpv-search-input"
                  />
                </div>
              </div>
            </div>

            {disciplinasVisiveis.length === 0 ? (
              <div
                className="cpv-empty-card"
                style={{ "--accent-soft": "#eff6ff", "--accent-text": "#1d4ed8" }}
              >
                <div className="cpv-empty-icon">
                  <Search size={28} />
                </div>
                <h2 className="cpv-empty-title">Nenhuma disciplina encontrada</h2>
                <p className="cpv-empty-desc">
                  Ajuste os filtros de área, etapa ou busca para visualizar novamente as disciplinas.
                </p>
                <div className="cpv-empty-actions">
                  <button
                    type="button"
                    className="cpv-btn-ghost"
                    onClick={() => {
                      setAreaFiltro("TODAS");
                      setEtapaFiltro("TODAS");
                      setBuscaDisciplina("");
                    }}
                  >
                    Limpar filtros
                  </button>
                </div>
              </div>
            ) : (
              <div className="cpv-disc-grid">
                {disciplinasVisiveis.map((disc) => {
                  const temFundII = disc.etapas.includes("FUND_II");
                  const temMedio = disc.etapas.includes("MEDIO");
                  return (
                    <button
                      key={disc.codigo}
                      type="button"
                      className="cpv-disc-card"
                      onClick={() => selecionarDisciplina(disc)}
                      style={{
                        "--card-gradient": disc.gradient,
                        "--card-shadow": disc.shadow,
                        "--card-border-hi": disc.borderHighlight,
                      }}
                    >
                      <span className="cpv-disc-watermark" aria-hidden="true">
                        <DisciplinaIcon name={disc.icon} size={116} strokeWidth={1.35} />
                      </span>

                      <div className="cpv-disc-top">
                        <span className="cpv-disc-area-badge">{disc.areaLabel}</span>
                        <span className="cpv-disc-code">{disc.abreviatura}</span>
                      </div>

                      <div className="cpv-disc-body">
                        <div className="cpv-disc-icon-box">
                          <DisciplinaIcon name={disc.icon} size={23} strokeWidth={2} />
                        </div>
                        <div>
                          <h2 className="cpv-disc-name">{disc.nome}</h2>
                          <p className="cpv-disc-tagline">{disc.tagline}</p>
                        </div>
                      </div>

                      <div className="cpv-disc-footer">
                        <div className="cpv-disc-stages">
                          {temFundII && <span className="cpv-stage-chip">6º–9º Ano</span>}
                          {temMedio && <span className="cpv-stage-chip">1ª–3ª Série</span>}
                        </div>
                        <span className="cpv-disc-cta">
                          Explorar <ArrowRight size={14} />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ════════════════════════════════════════════════════════════════
            PASSO 2 — SELEÇÃO GUIADA DE ANO / SÉRIE
           ════════════════════════════════════════════════════════════════ */}
        {passoAtual === 2 && disciplinaAtiva && (
          <section key={`stage-series-${disciplinaAtiva.codigo}`} className="cpv-stage">
            <div className="cpv-hero">
              <span className="cpv-hero-watermark" aria-hidden="true">
                <DisciplinaIcon name={disciplinaAtiva.icon} size={150} strokeWidth={1.2} />
              </span>

              <div className="cpv-hero-left">
                <div className="cpv-hero-icon">
                  <DisciplinaIcon name={disciplinaAtiva.icon} size={28} strokeWidth={2} />
                </div>
                <div>
                  <div className="cpv-hero-badges">
                    <span className="cpv-hero-pill">{disciplinaAtiva.areaLabel}</span>
                    <span className="cpv-hero-pill">
                      {seriesDisponiveis.length}{" "}
                      {seriesDisponiveis.length === 1 ? "série" : "séries"}
                    </span>
                  </div>
                  <h2 className="cpv-hero-title">{disciplinaAtiva.nome}</h2>
                  <p className="cpv-hero-desc">{disciplinaAtiva.tagline}</p>
                </div>
              </div>

              <div className="cpv-hero-actions">
                <button
                  type="button"
                  className="cpv-glass-btn"
                  onClick={voltarParaDisciplinas}
                >
                  <ArrowLeft size={16} />
                  <span>Trocar disciplina</span>
                </button>
              </div>
            </div>

            {seriesFundII.length > 0 && (
              <div className="cpv-etapa-section">
                <div className="cpv-etapa-header">
                  <span className="cpv-etapa-label">Ensino Fundamental — Anos Finais</span>
                  <div className="cpv-etapa-line" />
                </div>
                <div className="cpv-series-grid">
                  {seriesFundII.map((serie) => {
                    const qtd = getConteudosPara(disciplinaAtiva.codigo, serie.id).length;
                    return (
                      <button
                        key={serie.id}
                        type="button"
                        className="cpv-serie-card"
                        onClick={() => selecionarSerie(serie)}
                      >
                        <div>
                          <div className="cpv-serie-top">
                            <div className="cpv-serie-medal">{serie.numero}</div>
                            <span className={`cpv-serie-tag ${qtd > 0 ? "has-content" : ""}`}>
                              {qtd > 0
                                ? `${qtd} ${qtd === 1 ? "conteúdo" : "conteúdos"}`
                                : serie.etapaCurta}
                            </span>
                          </div>
                          <h3 className="cpv-serie-title">{serie.label}</h3>
                          <p className="cpv-serie-desc">{serie.descricao}</p>
                        </div>

                        <div className="cpv-serie-footer">
                          <span>Ver conteúdos</span>
                          <ArrowRight size={16} className="cpv-serie-arrow" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {seriesMedio.length > 0 && (
              <div className="cpv-etapa-section">
                <div className="cpv-etapa-header">
                  <span className="cpv-etapa-label">Ensino Médio</span>
                  <div className="cpv-etapa-line" />
                </div>
                <div className="cpv-series-grid">
                  {seriesMedio.map((serie) => {
                    const qtd = getConteudosPara(disciplinaAtiva.codigo, serie.id).length;
                    return (
                      <button
                        key={serie.id}
                        type="button"
                        className="cpv-serie-card"
                        onClick={() => selecionarSerie(serie)}
                      >
                        <div>
                          <div className="cpv-serie-top">
                            <div className="cpv-serie-medal">{serie.numero}</div>
                            <span className={`cpv-serie-tag ${qtd > 0 ? "has-content" : ""}`}>
                              {qtd > 0
                                ? `${qtd} ${qtd === 1 ? "conteúdo" : "conteúdos"}`
                                : serie.etapaCurta}
                            </span>
                          </div>
                          <h3 className="cpv-serie-title">{serie.label}</h3>
                          <p className="cpv-serie-desc">{serie.descricao}</p>
                        </div>

                        <div className="cpv-serie-footer">
                          <span>Ver conteúdos</span>
                          <ArrowRight size={16} className="cpv-serie-arrow" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ════════════════════════════════════════════════════════════════
            PASSO 3 — VITRINE DE CONTEÚDOS (DISCIPLINA × ANO / SÉRIE)
           ════════════════════════════════════════════════════════════════ */}
        {passoAtual === 3 && disciplinaAtiva && serieAtiva && (
          <section
            key={`stage-conteudos-${disciplinaAtiva.codigo}-${serieAtiva.id}`}
            className="cpv-stage"
          >
            <div className="cpv-hero">
              <span className="cpv-hero-watermark" aria-hidden="true">
                <DisciplinaIcon name={disciplinaAtiva.icon} size={150} strokeWidth={1.2} />
              </span>

              <div className="cpv-hero-left">
                <div className="cpv-hero-icon">
                  <DisciplinaIcon name={disciplinaAtiva.icon} size={28} strokeWidth={2} />
                </div>
                <div>
                  <div className="cpv-hero-badges">
                    <span className="cpv-hero-pill">{disciplinaAtiva.areaLabel}</span>
                    <span className="cpv-hero-pill">{serieAtiva.etapaLabel}</span>
                  </div>
                  <h2 className="cpv-hero-title">
                    {disciplinaAtiva.nome} • {serieAtiva.label}
                  </h2>
                  <p className="cpv-hero-desc">{serieAtiva.descricao}</p>
                </div>
              </div>

              <div className="cpv-hero-actions">
                <button
                  type="button"
                  className="cpv-glass-btn"
                  onClick={voltarParaSeries}
                >
                  <ArrowLeft size={16} />
                  <span>Trocar série</span>
                </button>
                <button
                  type="button"
                  className="cpv-glass-btn"
                  onClick={voltarParaDisciplinas}
                >
                  <Layers size={15} />
                  <span>Disciplinas</span>
                </button>
              </div>
            </div>

            {/* Navegação rápida entre séries da mesma disciplina */}
            <div className="cpv-quick-series" aria-label="Alternar série rapidamente">
              <span className="cpv-quick-label">Alternar série:</span>
              {seriesDisponiveis.map((serie) => (
                <button
                  key={serie.id}
                  type="button"
                  onClick={() => selecionarSerie(serie)}
                  className={`cpv-quick-chip ${serieAtiva.id === serie.id ? "is-active" : ""}`}
                >
                  {serie.label}
                </button>
              ))}
            </div>

            {carregandoApi && conteudosDaSerie.length === 0 ? (
              <div className="cpv-skeleton-grid" aria-busy="true">
                <div className="cpv-skeleton-card" />
                <div className="cpv-skeleton-card" />
                <div className="cpv-skeleton-card" />
              </div>
            ) : conteudosDaSerie.length === 0 ? (
              <div className="cpv-empty-card">
                <div className="cpv-empty-icon">
                  <FolderOpen size={30} strokeWidth={1.8} />
                </div>
                <h3 className="cpv-empty-title">
                  Conteúdos de {disciplinaAtiva.nome} ({serieAtiva.label}) em preparação
                </h3>
                <p className="cpv-empty-desc">
                  Esta vitrine já está estruturada e pronta para exibir a matriz curricular
                  desta série assim que os conteúdos forem disponibilizados.
                </p>
                <div className="cpv-empty-actions">
                  <button
                    type="button"
                    className="cpv-btn-solid"
                    onClick={voltarParaSeries}
                  >
                    <GraduationCap size={16} />
                    <span>Escolher outra série</span>
                  </button>
                  <button
                    type="button"
                    className="cpv-btn-ghost"
                    onClick={voltarParaDisciplinas}
                  >
                    <ArrowLeft size={15} />
                    <span>Voltar às disciplinas</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="cpv-content-bar">
                  <div className="cpv-period-pills">
                    <button
                      type="button"
                      onClick={() => setPeriodoFiltro("TODOS")}
                      className={`cpv-period-pill ${periodoFiltro === "TODOS" ? "is-active" : ""}`}
                    >
                      Todos os períodos ({conteudosDaSerie.length})
                    </button>
                    {periodosDisponiveis.map((periodo) => (
                      <button
                        key={periodo}
                        type="button"
                        onClick={() => setPeriodoFiltro(periodo)}
                        className={`cpv-period-pill ${periodoFiltro === periodo ? "is-active" : ""}`}
                      >
                        {periodo}
                      </button>
                    ))}
                  </div>

                  <div className="cpv-search-wrap">
                    <Search size={15} className="cpv-search-icon" />
                    <input
                      type="text"
                      value={buscaConteudo}
                      onChange={(e) => setBuscaConteudo(e.target.value)}
                      placeholder="Filtrar tópicos ou BNCC..."
                      className="cpv-search-input"
                    />
                  </div>
                </div>

                {gruposPorPeriodo.length === 0 ? (
                  <div className="cpv-empty-card">
                    <div className="cpv-empty-icon">
                      <Search size={28} />
                    </div>
                    <h3 className="cpv-empty-title">Nenhum tópico encontrado</h3>
                    <p className="cpv-empty-desc">
                      Tente limpar o termo de busca ou selecionar todos os períodos.
                    </p>
                    <div className="cpv-empty-actions">
                      <button
                        type="button"
                        className="cpv-btn-ghost"
                        onClick={() => {
                          setPeriodoFiltro("TODOS");
                          setBuscaConteudo("");
                        }}
                      >
                        Limpar filtro
                      </button>
                    </div>
                  </div>
                ) : (
                  gruposPorPeriodo.map((grupo) => (
                    <div key={grupo.periodo} className="cpv-period-group">
                      <div className="cpv-period-heading">
                        <span className="cpv-period-badge">
                          <Clock size={13} />
                          {grupo.periodo}
                        </span>
                        <span className="cpv-period-count">
                          {grupo.itens.length}{" "}
                          {grupo.itens.length === 1 ? "bloco curricular" : "blocos curriculares"}
                        </span>
                      </div>

                      <div className="cpv-content-grid">
                        {grupo.itens.map((item) => (
                          <article key={item.id} className="cpv-content-card">
                            {item.unidadeTematica && (
                              <span className="cpv-content-ut">
                                <Bookmark size={12} />
                                {item.unidadeTematica}
                              </span>
                            )}

                            <h3 className="cpv-content-title">{item.titulo}</h3>

                            {Array.isArray(item.habilidades) && item.habilidades.length > 0 && (
                              <div className="cpv-bncc-codes">
                                {item.habilidades.map((hab) => (
                                  <span key={hab} className="cpv-bncc-chip">
                                    {hab}
                                  </span>
                                ))}
                              </div>
                            )}

                            {Array.isArray(item.topicos) && item.topicos.length > 0 && (
                              <ul className="cpv-topics-list">
                                {item.topicos.map((topico, idx) => (
                                  <li key={`${item.id}-t-${idx}`} className="cpv-topic-item">
                                    <div className="cpv-topic-main">
                                      <span className="cpv-topic-dot" />
                                      <span>{topico.titulo}</span>
                                    </div>
                                    {Array.isArray(topico.subitens) && topico.subitens.length > 0 && (
                                      <ul className="cpv-subtopics">
                                        {topico.subitens.map((sub, sIdx) => (
                                          <li key={`${item.id}-t-${idx}-s-${sIdx}`}>{sub}</li>
                                        ))}
                                      </ul>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            )}

                            {item.descricao && (
                              <p className="cpv-serie-desc" style={{ margin: 0 }}>
                                {item.descricao}
                              </p>
                            )}
                          </article>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
