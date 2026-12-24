// src/features/pedagogico/conteudos/ConteudosProgramaticos.jsx
// ============================================================================
// EDUCA.MELHOR — Vitrine Curricular Oficial Congelada v3.0
// Experiência guiada em 3 etapas, modo 100% consulta limpa, zero fadiga visual:
//   Passo 1: 13 Disciplinas Oficiais BNCC (cards estilo vitrine/badge Netflix)
//   Passo 2: Ano / Série (Fundamental Anos Finais 6º–9º | Ensino Médio 1ª–3ª)
//   Passo 3: Capítulos, Tópicos/Subtópicos, Códigos BNCC, Descritores SAEB/ENEM,
//            Transversalidade Afro/Indígena (Leis 10.639/03 e 11.645/08) e Matriz BNCC
// ============================================================================

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Atom,
  Award,
  BookMarked,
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
  Lock,
  Microscope,
  Palette,
  Printer,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import api from "../../../services/api";
import useEscolaLogos from "../../../hooks/useEscolaLogos";
import {
  AREAS_BNCC,
  DISCIPLINAS_VITRINE,
  ETAPAS_CATALOGO,
  getSeriesPorDisciplina,
  mesclarDisciplinasApiComVisual,
  normalizarTexto,
} from "./conteudosCatalogo";
import ModalDossieCurricular from "./ModalDossieCurricular";
import ModalImprimirConteudos from "./ModalImprimirConteudos";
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

const BIMESTRE_THEMES = {
  1: {
    color: "#1d4ed8",
    gradient: "linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)",
    soft: "#eff6ff",
    surface: "rgba(239, 246, 255, 0.55)",
    border: "#bfdbfe",
    text: "#1e40af",
    shadow: "rgba(37, 99, 235, 0.14)",
  },
  2: {
    color: "#d97706",
    gradient: "linear-gradient(135deg, #92400e 0%, #d97706 100%)",
    soft: "#fffbeb",
    surface: "rgba(255, 251, 235, 0.65)",
    border: "#fde68a",
    text: "#b45309",
    shadow: "rgba(217, 119, 6, 0.14)",
  },
  3: {
    color: "#7c3aed",
    gradient: "linear-gradient(135deg, #5b21b6 0%, #7c3aed 100%)",
    soft: "#f5f3ff",
    surface: "rgba(245, 243, 255, 0.58)",
    border: "#ddd6fe",
    text: "#6d28d9",
    shadow: "rgba(124, 58, 237, 0.14)",
  },
  4: {
    color: "#059669",
    gradient: "linear-gradient(135deg, #065f46 0%, #059669 100%)",
    soft: "#ecfdf5",
    surface: "rgba(236, 253, 245, 0.58)",
    border: "#a7f3d0",
    text: "#047857",
    shadow: "rgba(5, 150, 105, 0.14)",
  },
};

function limparPrefixoBimestre(tituloVolume) {
  return String(tituloVolume || "")
    .replace(/^\s*[1-4][º°]?\s*bimestre\s*[:\-–—]?\s*/i, "")
    .trim();
}

function DisciplinaIcon({ name, size = 22, strokeWidth = 2 }) {
  const IconComp = ICON_MAP[name] || BookOpen;
  return <IconComp size={size} strokeWidth={strokeWidth} />;
}

/**
 * Executa GET no namespace oficial (`/conteudos/oficial/...`) com fallback
 * transparente para o espelho docente (`/conteudos/professor/oficial/...`)
 * quando o usuário autenticado é professor sem permissão admin RBAC.
 */
async function getCurriculoOficial(subpath, params = {}, preferProfessor = false) {
  const primaria = preferProfessor
    ? `/conteudos/professor/oficial/${subpath}`
    : `/conteudos/oficial/${subpath}`;
  const secundaria = preferProfessor
    ? `/conteudos/oficial/${subpath}`
    : `/conteudos/professor/oficial/${subpath}`;

  try {
    const { data } = await api.get(primaria, { params });
    return data;
  } catch (err) {
    const status = err?.response?.status;
    if (status === 403 || status === 404) {
      const { data } = await api.get(secundaria, { params });
      return data;
    }
    throw err;
  }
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
            <div
              className="cpv-empty-card"
              style={{ "--accent-soft": "#eff6ff", "--accent-text": "#1d4ed8" }}
            >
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

export default function ConteudosProgramaticos({ modoProfessor = false }) {
  return (
    <VitrineErrorBoundary>
      <ConteudosVitrinePage modoProfessor={modoProfessor} />
    </VitrineErrorBoundary>
  );
}

function ConteudosVitrinePage({ modoProfessor = false }) {
  const { logoEsquerda, logoDireita } = useEscolaLogos();

  // Navegação guiada: Passo 1 (Disciplinas) -> Passo 2 (Séries) -> Passo 3 (Conteúdos)
  const [disciplinaAtiva, setDisciplinaAtiva] = useState(null);
  const [serieAtiva, setSerieAtiva] = useState(null);

  // Catálogo oficial vindo do MySQL
  const [disciplinasOficiais, setDisciplinasOficiais] = useState(DISCIPLINAS_VITRINE);
  const [totaisCatalogo, setTotaisCatalogo] = useState({
    disciplinas: 13,
    volumes: 272,
    capitulos: 549,
    topicos: 1113,
    subtopicos: 1521,
    registros_bncc: 1115,
  });

  // Passo 1 — filtros leves
  const [areaFiltro, setAreaFiltro] = useState("TODAS");
  const [etapaFiltro, setEtapaFiltro] = useState("TODAS");
  const [buscaDisciplina, setBuscaDisciplina] = useState("");

  // Passo 3 — conteúdo da série selecionada
  const [abaConteudo, setAbaConteudo] = useState("capitulos"); // "capitulos" | "bncc"
  const [capitulos, setCapitulos] = useState([]);
  const [loadingCapitulos, setLoadingCapitulos] = useState(false);
  const [erroCapitulos, setErroCapitulos] = useState("");

  const [bnccRegistros, setBnccRegistros] = useState([]);
  const [loadingBncc, setLoadingBncc] = useState(false);

  const [bimestreFiltro, setBimestreFiltro] = useState("TODOS");
  const [transvFiltro, setTransvFiltro] = useState("TODOS"); // "TODOS" | "AFRO" | "INDIGENA"
  const [buscaConteudo, setBuscaConteudo] = useState("");

  // Modal Dossiê de Blindagem Curricular & Modal de Impressão
  const [dossieOpen, setDossieOpen] = useState(false);
  const [imprimirOpen, setImprimirOpen] = useState(false);

  // 1) Carrega as 13 disciplinas oficiais do MySQL na abertura
  useEffect(() => {
    let ativo = true;
    const carregarDisciplinas = async () => {
      try {
        const data = await getCurriculoOficial("disciplinas", {}, modoProfessor);
        if (!ativo || !data?.ok) return;
        if (Array.isArray(data.disciplinas) && data.disciplinas.length > 0) {
          setDisciplinasOficiais(mesclarDisciplinasApiComVisual(data.disciplinas));
        }
        if (data.totais) {
          setTotaisCatalogo(data.totais);
        }
      } catch {
        // Mantém fallback visual local das 13 disciplinas canônicas
      }
    };
    carregarDisciplinas();
    return () => {
      ativo = false;
    };
  }, [modoProfessor]);

  // 2) Ao escolher (Disciplina × Série), busca os capítulos oficiais no MySQL
  useEffect(() => {
    if (!disciplinaAtiva || !serieAtiva) {
      setCapitulos([]);
      setBnccRegistros([]);
      setErroCapitulos("");
      return;
    }

    let ativo = true;
    const carregarEstrutura = async () => {
      try {
        setLoadingCapitulos(true);
        setErroCapitulos("");
        const data = await getCurriculoOficial(
          "estrutura",
          {
            slug: disciplinaAtiva.slug,
            serie: serieAtiva.codigo,
          },
          modoProfessor
        );
        if (!ativo) return;
        setCapitulos(Array.isArray(data?.capitulos) ? data.capitulos : []);
      } catch {
        if (!ativo) return;
        setCapitulos([]);
        setErroCapitulos("Não foi possível consultar o catálogo oficial no momento.");
      } finally {
        if (ativo) setLoadingCapitulos(false);
      }
    };

    carregarEstrutura();
    return () => {
      ativo = false;
    };
  }, [disciplinaAtiva, serieAtiva, modoProfessor]);

  // 3) Carrega a Matriz BNCC (12 colunas) quando o usuário abre a aba BNCC
  useEffect(() => {
    if (abaConteudo !== "bncc" || !disciplinaAtiva || !serieAtiva) return;

    let ativo = true;
    const carregarBncc = async () => {
      try {
        setLoadingBncc(true);
        const data = await getCurriculoOficial(
          "bncc",
          {
            slug: disciplinaAtiva.slug,
            serie: serieAtiva.codigo,
          },
          modoProfessor
        );
        if (!ativo) return;
        setBnccRegistros(Array.isArray(data?.registros) ? data.registros : []);
      } catch {
        if (!ativo) return;
        setBnccRegistros([]);
      } finally {
        if (ativo) setLoadingBncc(false);
      }
    };

    carregarBncc();
    return () => {
      ativo = false;
    };
  }, [abaConteudo, disciplinaAtiva, serieAtiva, modoProfessor]);

  // Disciplinas filtradas no Passo 1
  const disciplinasVisiveis = useMemo(() => {
    const q = normalizarTexto(buscaDisciplina);
    return disciplinasOficiais.filter((disc) => {
      if (areaFiltro !== "TODAS" && disc.area !== areaFiltro) return false;
      if (etapaFiltro !== "TODAS") {
        const seriesSet = disc.series || [];
        const temEF = seriesSet.some((s) => s.endsWith("ano"));
        const temEM = seriesSet.some((s) => s.endsWith("em"));
        if (etapaFiltro === "EF" && !temEF) return false;
        if (etapaFiltro === "EM" && !temEM) return false;
      }
      if (q) {
        const alvo = normalizarTexto(
          `${disc.nome} ${disc.areaLabel} ${disc.tagline} ${disc.abreviatura}`
        );
        if (!alvo.includes(q)) return false;
      }
      return true;
    });
  }, [disciplinasOficiais, areaFiltro, etapaFiltro, buscaDisciplina]);

  // Séries da disciplina selecionada
  const seriesDisponiveis = useMemo(
    () => getSeriesPorDisciplina(disciplinaAtiva),
    [disciplinaAtiva]
  );

  const seriesFundII = useMemo(
    () => seriesDisponiveis.filter((s) => s.etapa === "EF"),
    [seriesDisponiveis]
  );

  const seriesMedio = useMemo(
    () => seriesDisponiveis.filter((s) => s.etapa === "EM"),
    [seriesDisponiveis]
  );

  // Bimestres disponíveis nos capítulos da série
  const bimestresDisponiveis = useMemo(() => {
    const set = new Set(capitulos.map((c) => Number(c.bimestre)).filter(Boolean));
    return Array.from(set).sort((a, b) => a - b);
  }, [capitulos]);

  // Capítulos filtrados e agrupados por bimestre/volume
  const gruposBimestre = useMemo(() => {
    const q = normalizarTexto(buscaConteudo);

    const filtrados = capitulos.filter((cap) => {
      if (bimestreFiltro !== "TODOS" && Number(cap.bimestre) !== Number(bimestreFiltro)) {
        return false;
      }
      if (transvFiltro === "AFRO" && !cap.transversalidade_afro) return false;
      if (transvFiltro === "INDIGENA" && !cap.transversalidade_indigena) return false;

      if (q) {
        const blob = normalizarTexto(
          [
            cap.titulo,
            cap.volume_titulo,
            ...(cap.codigos_bncc || []),
            ...(cap.descritores_saeb_enem || []),
            ...(cap.topicos || []).flatMap((t) => [
              t.codigo,
              t.texto,
              ...(t.subtopicos || []).map((s) => `${s.codigo} ${s.texto}`),
            ]),
          ].join(" ")
        );
        if (!blob.includes(q)) return false;
      }
      return true;
    });

    const grupos = new Map();
    for (const cap of filtrados) {
      const b = Number(cap.bimestre) || 1;
      if (!grupos.has(b)) {
        grupos.set(b, {
          bimestre: b,
          volumeTitulo: cap.volume_titulo || `${b}º Bimestre`,
          capitulos: [],
        });
      }
      grupos.get(b).capitulos.push(cap);
    }

    return Array.from(grupos.values()).sort((a, b) => a.bimestre - b.bimestre);
  }, [capitulos, bimestreFiltro, transvFiltro, buscaConteudo]);

  // Registros BNCC filtrados pela busca
  const bnccVisiveis = useMemo(() => {
    const q = normalizarTexto(buscaConteudo);
    if (!q) return bnccRegistros;
    return bnccRegistros.filter((b) =>
      normalizarTexto(
        `${b.codigo} ${b.unidade_ou_competencia} ${b.objeto_conhecimento} ${b.descricao} ${b.descritores_saeb_enem || ""}`
      ).includes(q)
    );
  }, [bnccRegistros, buscaConteudo]);

  // Navegação suave
  const rolarTopo = () => window.scrollTo({ top: 0, behavior: "smooth" });

  const selecionarDisciplina = (disc) => {
    setDisciplinaAtiva(disc);
    setSerieAtiva(null);
    setAbaConteudo("capitulos");
    setBimestreFiltro("TODOS");
    setTransvFiltro("TODOS");
    setBuscaConteudo("");
    rolarTopo();
  };

  const selecionarSerie = (serie) => {
    setSerieAtiva(serie);
    setAbaConteudo("capitulos");
    setBimestreFiltro("TODOS");
    setTransvFiltro("TODOS");
    setBuscaConteudo("");
    rolarTopo();
  };

  const voltarParaDisciplinas = () => {
    setDisciplinaAtiva(null);
    setSerieAtiva(null);
    setAbaConteudo("capitulos");
    setBimestreFiltro("TODOS");
    setTransvFiltro("TODOS");
    setBuscaConteudo("");
    rolarTopo();
  };

  const voltarParaSeries = () => {
    setSerieAtiva(null);
    setAbaConteudo("capitulos");
    setBimestreFiltro("TODOS");
    setTransvFiltro("TODOS");
    setBuscaConteudo("");
    rolarTopo();
  };

  const passoAtual = !disciplinaAtiva ? 1 : !serieAtiva ? 2 : 3;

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
                {passoAtual === 1 &&
                  "Catálogo oficial nacional (6º Ano EF à 3ª Série EM). Escolha uma disciplina."}
                {passoAtual === 2 && `Escolha o ano ou série de ${disciplinaAtiva.nome}.`}
                {passoAtual === 3 &&
                  `Grade oficial de ${disciplinaAtiva.nome} — ${serieAtiva.label}.`}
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

        {/* ── Selo de Congelamento Curricular v3.0 + Impressão + Dossiê ── */}
        <div className="cpv-top-meta">
          <span className="cpv-freeze-badge">
            <Lock size={13} />
            Grade Oficial BNCC Congelada v3.0
          </span>
          <span className="cpv-freeze-stats">
            {totaisCatalogo.disciplinas} disciplinas · {totaisCatalogo.capitulos} capítulos ·{" "}
            {totaisCatalogo.registros_bncc.toLocaleString("pt-BR")} habilidades BNCC
          </span>
          <div className="cpv-top-meta-actions">
            <button
              type="button"
              className="cpv-print-top-btn"
              onClick={() => setImprimirOpen(true)}
            >
              <Printer size={15} />
              <span>Imprimir / PDF</span>
            </button>
            <button
              type="button"
              className="cpv-dossie-btn"
              onClick={() => setDossieOpen(true)}
            >
              <ShieldCheck size={15} />
              <span>Dossiê de Blindagem Curricular</span>
            </button>
          </div>
        </div>

        {/* ════════════════════════════════════════════════════════════════
            PASSO 1 — VITRINE DE DISCIPLINAS (ESTILO NETFLIX / BADGE)
           ════════════════════════════════════════════════════════════════ */}
        {passoAtual === 1 && (
          <section key="stage-disciplinas" className="cpv-stage">
            <div className="cpv-toolbar">
              <div
                className="cpv-area-pills"
                role="tablist"
                aria-label="Filtrar por área do conhecimento"
              >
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
                  Ajuste os filtros de área, etapa ou busca para visualizar as 13 disciplinas oficiais.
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
                  const seriesSet = disc.series || [];
                  const temFundII = seriesSet.some((s) => s.endsWith("ano"));
                  const temMedio = seriesSet.some((s) => s.endsWith("em"));
                  return (
                    <button
                      key={disc.slug}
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
                          <div className="cpv-disc-metrics">
                            {disc.capitulos_total} capítulos · {disc.bncc_total} BNCC
                          </div>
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
          <section key={`stage-series-${disciplinaAtiva.slug}`} className="cpv-stage">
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
                      {disciplinaAtiva.capitulos_total} capítulos · {disciplinaAtiva.bncc_total} BNCC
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
                  {seriesFundII.map((serie) => (
                    <button
                      key={serie.codigo}
                      type="button"
                      className="cpv-serie-card"
                      onClick={() => selecionarSerie(serie)}
                    >
                      <div>
                        <div className="cpv-serie-top">
                          <div className="cpv-serie-medal">{serie.numero}</div>
                          <span className="cpv-serie-tag has-content">4 bimestres · BNCC</span>
                        </div>
                        <h3 className="cpv-serie-title">{serie.label}</h3>
                        <p className="cpv-serie-desc">{serie.descricao}</p>
                      </div>

                      <div className="cpv-serie-footer">
                        <span>Abrir capítulos</span>
                        <ArrowRight size={16} className="cpv-serie-arrow" />
                      </div>
                    </button>
                  ))}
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
                  {seriesMedio.map((serie) => (
                    <button
                      key={serie.codigo}
                      type="button"
                      className="cpv-serie-card"
                      onClick={() => selecionarSerie(serie)}
                    >
                      <div>
                        <div className="cpv-serie-top">
                          <div className="cpv-serie-medal">{serie.numero}</div>
                          <span className="cpv-serie-tag has-content">4 bimestres · ENEM</span>
                        </div>
                        <h3 className="cpv-serie-title">{serie.label}</h3>
                        <p className="cpv-serie-desc">{serie.descricao}</p>
                      </div>

                      <div className="cpv-serie-footer">
                        <span>Abrir capítulos</span>
                        <ArrowRight size={16} className="cpv-serie-arrow" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ════════════════════════════════════════════════════════════════
            PASSO 3 — VITRINE DE CONTEÚDOS OFICIAIS v3.0 (DISCIPLINA × SÉRIE)
           ════════════════════════════════════════════════════════════════ */}
        {passoAtual === 3 && disciplinaAtiva && serieAtiva && (
          <section
            key={`stage-conteudos-${disciplinaAtiva.slug}-${serieAtiva.codigo}`}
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
                    <span className="cpv-hero-pill">Grade Congelada v3.0</span>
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
                  className="cpv-glass-btn cpv-glass-btn-print"
                  onClick={() => setImprimirOpen(true)}
                >
                  <Printer size={15} />
                  <span>Imprimir</span>
                </button>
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

            {/* Alternador rápido de série em 1 clique */}
            <div className="cpv-quick-series" aria-label="Alternar série rapidamente">
              <span className="cpv-quick-label">Alternar série:</span>
              {seriesDisponiveis.map((serie) => (
                <button
                  key={serie.codigo}
                  type="button"
                  onClick={() => selecionarSerie(serie)}
                  className={`cpv-quick-chip ${serieAtiva.codigo === serie.codigo ? "is-active" : ""}`}
                >
                  {serie.label}
                </button>
              ))}
            </div>

            {/* Alternador Capítulos & Tópicos vs Matriz BNCC */}
            <div className="cpv-view-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={abaConteudo === "capitulos"}
                onClick={() => setAbaConteudo("capitulos")}
                className={`cpv-view-tab ${abaConteudo === "capitulos" ? "is-active" : ""}`}
              >
                <BookMarked size={15} />
                <span>Capítulos e Tópicos ({capitulos.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={abaConteudo === "bncc"}
                onClick={() => setAbaConteudo("bncc")}
                className={`cpv-view-tab ${abaConteudo === "bncc" ? "is-active" : ""}`}
              >
                <Award size={15} />
                <span>Matriz BNCC / SAEB / ENEM</span>
              </button>
            </div>

            {/* Barra de filtros leves */}
            <div className="cpv-content-bar">
              {abaConteudo === "capitulos" ? (
                <div className="cpv-period-pills">
                  <button
                    type="button"
                    onClick={() => setBimestreFiltro("TODOS")}
                    className={`cpv-period-pill ${bimestreFiltro === "TODOS" ? "is-active" : ""}`}
                  >
                    Todos os bimestres
                  </button>
                  {bimestresDisponiveis.map((b) => {
                    const bt = BIMESTRE_THEMES[b] || BIMESTRE_THEMES[1];
                    const ativo = String(bimestreFiltro) === String(b);
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBimestreFiltro(String(b))}
                        className={`cpv-period-pill cpv-bim-filter-pill ${ativo ? "is-active" : ""}`}
                        style={{
                          "--bim-color": bt.color,
                          "--bim-soft": bt.soft,
                          "--bim-border": bt.border,
                          "--bim-text": bt.text,
                        }}
                      >
                        <span className="cpv-bim-dot" />
                        <span>{b}º Bimestre</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() =>
                      setTransvFiltro((prev) => (prev === "AFRO" ? "TODOS" : "AFRO"))
                    }
                    className={`cpv-period-pill ${transvFiltro === "AFRO" ? "is-active" : ""}`}
                  >
                    🌍 Afro-Brasileira
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTransvFiltro((prev) => (prev === "INDIGENA" ? "TODOS" : "INDIGENA"))
                    }
                    className={`cpv-period-pill ${transvFiltro === "INDIGENA" ? "is-active" : ""}`}
                  >
                    🪶 Indígena
                  </button>
                </div>
              ) : (
                <div className="cpv-period-pills">
                  <span className="cpv-period-count">
                    {bnccVisiveis.length}{" "}
                    {bnccVisiveis.length === 1
                      ? "habilidade BNCC mapeada"
                      : "habilidades BNCC mapeadas"}{" "}
                    para {disciplinaAtiva.nome} ({serieAtiva.label})
                  </span>
                </div>
              )}

              <div className="cpv-search-wrap">
                <Search size={15} className="cpv-search-icon" />
                <input
                  type="text"
                  value={buscaConteudo}
                  onChange={(e) => setBuscaConteudo(e.target.value)}
                  placeholder="Filtrar tópico, código BNCC ou SAEB..."
                  className="cpv-search-input"
                />
              </div>
            </div>

            {/* ── ABA 1: CAPÍTULOS & TÓPICOS ─────────────────────────────── */}
            {abaConteudo === "capitulos" && (
              <>
                {loadingCapitulos ? (
                  <div className="cpv-skeleton-grid" aria-busy="true">
                    <div className="cpv-skeleton-card" />
                    <div className="cpv-skeleton-card" />
                    <div className="cpv-skeleton-card" />
                  </div>
                ) : erroCapitulos ? (
                  <div className="cpv-empty-card">
                    <div className="cpv-empty-icon">
                      <FolderOpen size={30} />
                    </div>
                    <h3 className="cpv-empty-title">{erroCapitulos}</h3>
                    <p className="cpv-empty-desc">
                      Verifique sua conexão ou tente selecionar a série novamente.
                    </p>
                  </div>
                ) : gruposBimestre.length === 0 ? (
                  <div className="cpv-empty-card">
                    <div className="cpv-empty-icon">
                      <Search size={28} />
                    </div>
                    <h3 className="cpv-empty-title">Nenhum capítulo encontrado</h3>
                    <p className="cpv-empty-desc">
                      Limpe o filtro de bimestre, transversalidade ou busca para ver todos os
                      capítulos desta série.
                    </p>
                    <div className="cpv-empty-actions">
                      <button
                        type="button"
                        className="cpv-btn-ghost"
                        onClick={() => {
                          setBimestreFiltro("TODOS");
                          setTransvFiltro("TODOS");
                          setBuscaConteudo("");
                        }}
                      >
                        Limpar filtros
                      </button>
                    </div>
                  </div>
                ) : (
                  gruposBimestre.map((grupo) => {
                    const bt = BIMESTRE_THEMES[grupo.bimestre] || BIMESTRE_THEMES[1];
                    const tituloLimpo = limparPrefixoBimestre(grupo.volumeTitulo);
                    const totalBnccGrupo = new Set(
                      grupo.capitulos.flatMap((c) => c.codigos_bncc || [])
                    ).size;

                    return (
                      <section
                        key={grupo.bimestre}
                        className="cpv-bim-section"
                        style={{
                          "--bim-color": bt.color,
                          "--bim-gradient": bt.gradient,
                          "--bim-soft": bt.soft,
                          "--bim-surface": bt.surface,
                          "--bim-border": bt.border,
                          "--bim-text": bt.text,
                          "--bim-shadow": bt.shadow,
                        }}
                      >
                        <div className="cpv-bim-banner">
                          <div className="cpv-bim-banner-left">
                            <span className="cpv-bim-badge-solid">
                              <Clock size={14} />
                              <span>{grupo.bimestre}º Bimestre</span>
                            </span>
                            <div className="cpv-bim-heading-text">
                              <span className="cpv-bim-eyebrow">
                                Volume {grupo.bimestre} • Unidade Bimestral
                              </span>
                              <h3 className="cpv-bim-title">
                                {tituloLimpo || `${grupo.bimestre}º Bimestre`}
                              </h3>
                            </div>
                          </div>

                          <div className="cpv-bim-stats">
                            <span>
                              {grupo.capitulos.length}{" "}
                              {grupo.capitulos.length === 1 ? "capítulo" : "capítulos"}
                            </span>
                            {totalBnccGrupo > 0 && (
                              <span>
                                · {totalBnccGrupo}{" "}
                                {totalBnccGrupo === 1 ? "código BNCC" : "códigos BNCC"}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="cpv-content-grid">
                          {grupo.capitulos.map((cap) => (
                            <article key={cap.id_canonico} className="cpv-content-card cpv-bim-card">
                              <div className="cpv-cap-head-row">
                                <span className="cpv-content-ut cpv-bim-cap-ut">
                                  <Bookmark size={12} />
                                  Capítulo {String(cap.capitulo_numero).padStart(2, "0")}
                                </span>

                                <div className="cpv-transv-row">
                                  {cap.transversalidade_afro && (
                                    <span
                                      className="cpv-transv-pill is-afro"
                                      title="Lei Federal nº 10.639/2003 — História e Cultura Afro-Brasileira e Africana"
                                    >
                                      🌍 Afro-Brasileira
                                    </span>
                                  )}
                                  {cap.transversalidade_indigena && (
                                    <span
                                      className="cpv-transv-pill is-indigena"
                                      title="Lei Federal nº 11.645/2008 — História e Cultura Indígena"
                                    >
                                      🪶 Indígena
                                    </span>
                                  )}
                                </div>
                              </div>

                              <h4 className="cpv-content-title">{cap.titulo}</h4>

                              {Array.isArray(cap.codigos_bncc) && cap.codigos_bncc.length > 0 && (
                                <div className="cpv-bncc-codes">
                                  {cap.codigos_bncc.map((cod) => (
                                    <span key={cod} className="cpv-bncc-chip">
                                      {cod}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {Array.isArray(cap.descritores_saeb_enem) &&
                                cap.descritores_saeb_enem.length > 0 && (
                                  <div className="cpv-saeb-row">
                                    {cap.descritores_saeb_enem.map((desc, dIdx) => (
                                      <span key={dIdx} className="cpv-saeb-chip">
                                        {desc}
                                      </span>
                                    ))}
                                  </div>
                                )}

                              {Array.isArray(cap.topicos) && cap.topicos.length > 0 && (
                                <ul className="cpv-topics-list">
                                  {cap.topicos.map((topico, tIdx) => (
                                    <li
                                      key={`${cap.id_canonico}-t-${tIdx}`}
                                      className="cpv-topic-item"
                                    >
                                      <div className="cpv-topic-main">
                                        <span className="cpv-topic-code cpv-bim-topic-code">
                                          {topico.codigo}
                                        </span>
                                        <span>{topico.texto}</span>
                                      </div>
                                      {Array.isArray(topico.subtopicos) &&
                                        topico.subtopicos.length > 0 && (
                                          <ul className="cpv-subtopics-clean">
                                            {topico.subtopicos.map((sub, sIdx) => (
                                              <li key={`${cap.id_canonico}-s-${tIdx}-${sIdx}`}>
                                                <span className="cpv-sub-code">{sub.codigo}</span>
                                                <span>
                                                  {sub.texto}
                                                  {sub.transversalidade_afro && (
                                                    <span className="cpv-inline-tag is-afro">
                                                      🌍 10.639/03
                                                    </span>
                                                  )}
                                                  {sub.transversalidade_indigena && (
                                                    <span className="cpv-inline-tag is-indigena">
                                                      🪶 11.645/08
                                                    </span>
                                                  )}
                                                </span>
                                              </li>
                                            ))}
                                          </ul>
                                        )}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </article>
                          ))}
                        </div>
                      </section>
                    );
                  })
                )}
              </>
            )}

            {/* ── ABA 2: MATRIZ BNCC (12 COLUNAS OFICIAIS) ───────────────── */}
            {abaConteudo === "bncc" && (
              <>
                {loadingBncc ? (
                  <div className="cpv-skeleton-grid" aria-busy="true">
                    <div className="cpv-skeleton-card" />
                    <div className="cpv-skeleton-card" />
                    <div className="cpv-skeleton-card" />
                  </div>
                ) : bnccVisiveis.length === 0 ? (
                  <div className="cpv-empty-card">
                    <div className="cpv-empty-icon">
                      <GraduationCap size={28} />
                    </div>
                    <h3 className="cpv-empty-title">Nenhum registro BNCC encontrado</h3>
                    <p className="cpv-empty-desc">
                      Limpe o campo de busca para visualizar todas as habilidades BNCC desta série.
                    </p>
                  </div>
                ) : (
                  <div className="cpv-bncc-grid">
                    {bnccVisiveis.map((reg) => (
                      <article key={`${reg.disciplina_slug}-${reg.codigo}`} className="cpv-bncc-card">
                        <div className="cpv-bncc-card-head">
                          <span className="cpv-bncc-code-lg">{reg.codigo}</span>
                          <span className="cpv-bncc-status">{reg.status_normativo}</span>
                        </div>

                        <span className="cpv-content-ut">{reg.unidade_ou_competencia}</span>
                        <h3 className="cpv-bncc-obj">{reg.objeto_conhecimento}</h3>
                        <p className="cpv-bncc-desc">{reg.descricao}</p>

                        <div className="cpv-bncc-meta">
                          {reg.capitulo && (
                            <div>
                              <strong>Vínculo na Coleção:</strong> {reg.capitulo}
                            </div>
                          )}
                          {reg.descritores_saeb_enem && (
                            <div>
                              <strong>SAEB / ENEM:</strong> {reg.descritores_saeb_enem}
                            </div>
                          )}
                          {reg.prerequisitos_interdisciplinares && (
                            <div>
                              <strong>Pré-requisitos:</strong> {reg.prerequisitos_interdisciplinares}
                            </div>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>

      <ModalDossieCurricular open={dossieOpen} onClose={() => setDossieOpen(false)} />

      <ModalImprimirConteudos
        open={imprimirOpen}
        onClose={() => setImprimirOpen(false)}
        disciplinas={disciplinasOficiais}
        disciplinaContexto={disciplinaAtiva}
        serieContexto={serieAtiva}
        bimestreContexto={bimestreFiltro}
        buscarEstruturaOficial={(params) =>
          getCurriculoOficial("estrutura", params, modoProfessor)
        }
        logoEsquerda={logoEsquerda}
        logoDireita={logoDireita}
      />
    </div>
  );
}
