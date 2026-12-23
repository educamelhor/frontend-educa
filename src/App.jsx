import React, { useState, useCallback, useEffect } from "react";
import { Toaster } from "react-hot-toast";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import Sidebar from "./components/layout/Sidebar";
import { PERFIS_MILITARES_SET } from "./components/layout/SidebarGuards";
import HeaderGlobal from "./components/layout/HeaderGlobal";
import Home from "./features/home/Home.jsx";
import Alunos from "./features/secretaria/alunos";
import AlunosDisciplinar from "./features/disciplinar/alunos";
import AjustesDisciplinar from "./features/disciplinar/ajustes";
import FOColetivo from "./features/disciplinar/fo-coletivo/FOColetivo";
import ResponsaveisDisciplinar from "./features/disciplinar/responsaveis/index.jsx";
import MetadadosDisciplinar from "./features/disciplinar/metadados";
import RegimentosDisciplinar from "./features/disciplinar/regimentos";
import ManualDisciplinar from "./features/disciplinar/manual";
import SuporteSAC from "./features/disciplinar/suporte";
import HistoricoDisciplinar from "./features/disciplinar/historico";
import AtasDisciplinar from "./features/disciplinar/atas/AtasPage.jsx";
import LiberacaoDisciplinar from "./features/disciplinar/liberacao/LiberacaoPage.jsx";
import AphCbmdfPage from "./features/disciplinar/aph-cbmdf/AphCbmdfPage.jsx";
import AphPage from "./features/disciplinar/aph/AphPage.jsx";
import Boletim from "./features/boletim/Boletim";
import BoletimAnual from "./features/boletim/BoletimAnual";
import FichaAlunoDirecao from "./features/direcao/FichaAlunoDirecao";
import FotoAluno from "./features/alunos/FotoAluno";
import Professores from "./features/secretaria/professores";
import FichaProfessor from "./features/secretaria/professores/FichaProfessor";
import BancoQuestoes from "./features/questoes/BancoQuestoes";
import Secretaria from "./features/secretaria";
import Modulacao from "./features/secretaria/modulacao/Modulacao";
import Redacao from "./features/pedagogico/correcoes/Redacao";
import Gabarito from "./features/pedagogico/correcoes/Gabarito";
import GabaritoModule from "./features/gabarito";
import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/600.css";
import Login from "./features/login/Login.jsx";
import AtivarDiretor from "./features/login/AtivarDiretor.jsx";
import GerarGabaritos from "./features/impressao/GerarGabaritos";
import ConselhoClasse from "./features/pedagogico/conselho/ConselhoClasse";
import ConselhoClasseProfessor from "./features/professores/conselho/ConselhoClasseProfessor";
import ConteudosAdmin from "./features/pedagogico/conteudos/ConteudosAdmin.jsx";
import ConteudosProgramaticos from "./features/pedagogico/conteudos/ConteudosProgramaticos.jsx";
import Planos from "./features/professores/planos/Planos";
import Avaliacoes from "./features/professores/avaliacoes/Avaliacoes";
import ConteudosProfessor from "./features/professores/conteudos/Conteudos";
import ChamadaProfessor from "./features/professores/chamada/Chamada";
import ProvasEmBreve from "./features/pedagogico/ProvasEmBreve";
import CapasProvas from "./features/gabarito/capas/CapasProvas";
import BoletimManual from "./features/professores/boletim/BoletimManual";
import SalaRecursoProfessor from "./features/professores/sala_recurso";
import SolicitacoesConteudos from "./features/pedagogico/coordenacao/SolicitacoesConteudos.jsx";
import LandingPage from "./features/landing/LandingPage";
import PrivacidadePage from "./pages/PrivacidadePage";
import ExcluirContaPage from "./pages/ExcluirContaPage";
import CapturePrivacidadePage from "./pages/CapturePrivacidadePage";
import SuportePage from "./pages/SuportePage";
import VerificarCarteirinha from "./pages/VerificarCarteirinha.jsx";
import Ferramentas from "./features/ferramentas";

// ✅ MÓDULO BIBLIOTECA
import BibliotecaAcervo from "./features/biblioteca/acervo/AcervoPage";
import BibliotecaEmprestimos from "./features/biblioteca/emprestimos/EmprestimosPage";
import BibliotecaAlunos from "./features/biblioteca/alunos/AlunosLeitorPage";
import LeitorDestaque from "./features/biblioteca/leitor-destaque/LeitorDestaquePage";
import VitrinePage from "./features/biblioteca/leitor-destaque/VitrinePage.jsx";
import BibliotecaConcurso from "./features/biblioteca/concurso/ConcursoPage";
import BancoPerguntasPage from "./features/biblioteca/resenhas/BancoPerguntasPage.jsx";
import BibliotecaMetadados from "./features/biblioteca/metadados/MetadadosPage";

// ✅ Direção (Diretor) — Devices EDUCA-CAPTURE
import DiretorPedagogico from "./features/direcao/diretor/DiretorPedagogico.jsx";
import GestaoEquipe from "./features/direcao/gestao-acessos/GestaoEquipe.jsx";
import CadastroMembros from "./features/direcao/cadastro/CadastroMembros.jsx";
import Governanca from "./features/direcao/governanca/Governanca.jsx";

// ✅ PLATAFORMA (CEO) — v1
import PlataformaEscolas from "./features/plataforma/PlataformaEscolas.jsx";
import PlataformaDiretores from "./features/plataforma/PlataformaDiretores.jsx";
import PlataformaRegionais from "./features/plataforma/PlataformaRegionais.jsx";
import PlataformaChefes from "./features/plataforma/PlataformaChefes.jsx";
import PlataformaAuditoriaRBAC from "./features/plataforma/PlataformaAuditoriaRBAC.jsx";
import PlataformaUsageInsights from "./features/plataforma/PlataformaUsageInsights.jsx";
import UsageEscolaDetalhe from "./features/plataforma/UsageEscolaDetalhe.jsx";
import PlataformaSuporte from "./features/plataforma/PlataformaSuporte.jsx";
import PlataformaGovernanca from "./features/plataforma/PlataformaGovernanca.jsx";
import PlataformaDashboard from "./features/plataforma/PlataformaDashboard.jsx";
import PlataformaModulos from "./features/plataforma/PlataformaModulos.jsx";
import PlataformaContadores from "./features/plataforma/PlataformaContadores.jsx";
import PlataformaFaturamento from "./features/plataforma/PlataformaFaturamento.jsx";
import BancoMaster from "./features/plataforma/BancoMaster.jsx";
import MobileResponsaveisDashboard from "./features/plataforma/mobile/MobileResponsaveisDashboard.jsx";
import MobileEstudantesDashboard from "./features/plataforma/mobile/MobileEstudantesDashboard.jsx";
import BoletimTurmas from "./features/impressao/BoletimTurmas";
import ListasImpressao from "./features/impressao/ListasImpressao";
import DocumentosImpressao from "./features/impressao/DocumentosImpressao";
import PrintBoletinsTurma from "./features/impressao/PrintBoletinsTurma";
import LoginProfessor from "./features/login/LoginProfessor";
import CadastroUsuario from "./features/login/CadastroUsuario.jsx";
import HorariosLandingPage from "./features/horarios-saas/HorariosLandingPage.jsx";
import CadastroEscolaHorariosPage from "./features/horarios-saas/CadastroEscolaHorariosPage.jsx";
import SetupRapidoBnccPage from "./features/horarios-saas/SetupRapidoBnccPage.jsx";
import HorariosAssinaturaPage from "./features/horarios-saas/HorariosAssinaturaPage.jsx";
import TabelaCodigos from "./features/secretaria/tabela-codigos";
import HorariosPage from "./features/secretaria/horarios/index.jsx";
import DiagnosticoPreGeracaoPage from "./features/secretaria/horarios/DiagnosticoPreGeracaoPage.jsx";
import LayoutGrade from "./features/secretaria/horarios/LayoutGrade.jsx";
import ExecutarMock from "./features/secretaria/horarios/ExecutarMock.jsx";
import AgenteCredenciais from "./features/agente-educa/Credenciais";
import AgentePlanos from "./features/agente-educa/AgentePlanos";
import ListaEtapas from "./features/secretaria/etapas/ListaEtapas";
import PainelConflitosNotas from "./features/secretaria/conflitos/PainelConflitosNotas";
import AgenteNotas from "./features/agente-educa/AgenteNotas";

// ✅ MÓDULO FREQUÊNCIA
import Atestados from "./features/frequencia/Atestados.jsx";
import Relatorios from "./features/frequencia/Relatorios.jsx";
import BuscaAtiva from "./features/frequencia/BuscaAtiva.jsx";
import ConselhoTutelar from "./features/frequencia/ConselhoTutelar.jsx";
import LiberacaoFrequencia from "./features/frequencia/liberacao/LiberacaoPage.jsx";

// ✅ MÓDULO MONITORAMENTO — Visitantes
import VisitantesRegistrar from "./features/monitoramento/Visitantes/VisitantesRegistrar.jsx";
import VisitantesHistorico from "./features/monitoramento/Visitantes/VisitantesHistorico.jsx";

// ✅ SECRETARIA — Agente e Sincronizar SEEDF
import AgenteSecretaria from "./features/secretaria/agente/index.jsx";
import SincronizarSEEDF from "./features/secretaria/sincronizar-seedf/index.jsx";
import MatriculasModule from "./features/secretaria/matriculas/index.jsx";

// ✅ NOVO IMPORT — Configurações Pedagógicas
import ConfiguracoesPedagogicas from "./features/secretaria/horarios/ConfiguracoesPedagogicas.jsx";

// ✅ NOVO IMPORT — EscopoStep (página inicial do módulo Horários)
import EscopoStep from "./features/secretaria/horarios/EscopoStep.jsx";
import MeuHorarioProfessor from "./features/professores/horario/MeuHorarioProfessor.jsx";

import MonitoramentoAlertasTeste from "./features/monitoramento/MonitoramentoAlertasTeste.jsx";

// >>> NOVO IMPORT: Monitoramento
import Monitoramento from "./features/monitoramento/Monitoramento.jsx";
import MonitoramentoPainel from "./features/monitoramento/MonitoramentoPainel.jsx";

// ⭐️ NOVO IMPORT: Embeddings — Gerar
import EmbeddingsGerar from "./features/monitoramento/EmbeddingsGerar.jsx";

// ⭐️ NOVO IMPORT: Boletim → Secretaria (Edição)
import BoletimEdicao from "./features/secretaria/boletim/BoletimEdicao.jsx";

// ✅ NOVO IMPORT: Diários → Secretaria
import DiarioSecretaria from "./features/secretaria/diarios/DiarioSecretaria.jsx";

// ✅ NOVO IMPORT: Relatórios da Secretaria
import RelatoriosSecretaria from "./features/secretaria/relatorios/RelatoriosSecretaria.jsx";

// ✅ NOVO IMPORT: Faltas → Secretaria
import FaltasPage from "./features/secretaria/faltas/index.jsx";

// ✅ NOVO IMPORT: Relatórios Pedagógicos
import RelatoriosPedagogicos from "./features/pedagogico/relatorios/RelatoriosPedagogicos.jsx";
import PlanoAvaliacaoPage from "./features/pedagogico/relatorios/PlanoAvaliacaoPage.jsx";
import ConselhoClasseResumo from "./features/pedagogico/relatorios/ConselhoClasseResumo.jsx";
import MapaNotaRelatorio from "./features/pedagogico/relatorios/MapaNotaRelatorio.jsx";
import MediaAnualRelatorio from "./features/pedagogico/relatorios/MediaAnualRelatorio.jsx";
import AgendaPedagogica from "./features/pedagogico/agenda/AgendaPedagogica.jsx";

// ✅ MÓDULO MERENDA
import MerendaCadastroPage from "./features/merenda/cadastro";
import MerendaCardapioPage from "./features/merenda/cardapio/MerendaCardapioPage";

// ✅ MÓDULO COMUNICAÇÃO
import AvisosPage from "./features/comunicacao/avisos/AvisosPage";
import ComunicadosPage from "./features/comunicacao/comunicados/ComunicadosPage";
import MuralPage from "./features/comunicacao/mural/MuralPage";

// ✅ MÓDULO SALA DE RECURSOS (AEE)
import {
  PainelSalaRecursos,
  ProntuarioAlunoAEE,
  AdequacoesCurriculares,
  ImpressaoSalaRecursos,
} from "./features/sala-recursos";

// ✅ MÓDULO ADMINISTRATIVO
import AdministrativoModule from "./features/administrativo";
import MemorandoPage from "./features/administrativo/MemorandoPage";

// ✅ MÓDULO FINANCEIRO
import FinanceiroModule from "./features/financeiro";
import PdafPage from "./features/financeiro/PdafPage";
import PddePage from "./features/financeiro/PddePage";

// ✅ MÓDULO CRE — Coordenações Regionais de Ensino (Gabinete & UNIAG)
import { CreGabinetePage, CreUniagPage, CreUniagEquipePage } from "./features/cre";

// ✅ PORTAL CONTABILIDADE MULTI-UNIDADE (PDAF: Escolas UExL + Regionais UExR)
import ContabilidadeCarteira from "./features/contabilidade/ContabilidadeCarteira.jsx";
import ContabilidadePdafWrapper from "./features/contabilidade/ContabilidadePdafWrapper.jsx";

// Layout protegido para rotas autenticadas
function ProtectedLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  // Rotas que precisam ocupar 100% da área sem padding (ex: wizard de horários)
  const isFullBleed = location.pathname.startsWith("/secretaria/horarios");

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const toggleSidebar = useCallback(() => setSidebarOpen((v) => !v), []);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  return (
    <div className="flex h-screen relative">
      {sidebarOpen && (
        <div className="sidebar-overlay" onClick={closeSidebar} />
      )}
      <Sidebar isOpen={sidebarOpen} onClose={closeSidebar} />
      <main
        className={`flex-1 bg-blue-50 overflow-auto w-full ${isFullBleed ? "" : "p-3 md:p-6"}`}
        style={isFullBleed ? { display: "flex", flexDirection: "column" } : {}}
      >
        <HeaderGlobal onToggleSidebar={toggleSidebar} sidebarOpen={sidebarOpen} />
        <Outlet />
      </main>
    </div>
  );
}

function parseJwtPayload(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length < 2) return null;
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(
      atob(b64).split("").map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)).join("")
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function RequireAuth({ children }) {
  const token = localStorage.getItem("token");
  if (!token) return <Navigate to="/login" replace />;
  const payload = parseJwtPayload(token);
  const scope = String(payload?.scope || "").toLowerCase();
  const escolaId = Number(payload?.escola_id ?? payload?.escolaId ?? 0);
  if (scope !== "escola" || !escolaId || Number.isNaN(escolaId) || escolaId <= 0) {
    try {
      localStorage.removeItem("token");
      localStorage.removeItem("escola_id");
      localStorage.removeItem("nome_escola");
      localStorage.removeItem("perfil");
      localStorage.removeItem("userName");
      localStorage.removeItem("modulos_ativos");
      localStorage.removeItem("scope");
    } catch { }
    return <Navigate to="/login" replace />;
  }
  return children;
}

function RequirePlatformAuth({ children }) {
  const token = localStorage.getItem("token");
  if (!token) return <Navigate to="/login" replace />;
  const payload = parseJwtPayload(token);
  const scope = String(payload?.scope || "").toLowerCase();
  if (scope !== "plataforma") return <Navigate to="/login" replace />;
  return children;
}

function RequireCreAuth({ children }) {
  const token = localStorage.getItem("token");
  if (!token) return <Navigate to="/login" replace />;
  const payload = parseJwtPayload(token);
  const scope = String(payload?.scope || "").toLowerCase();
  const regionalId = Number(payload?.regional_id || 0);
  if (scope !== "cre" || !regionalId || regionalId <= 0) {
    try { localStorage.removeItem("token"); } catch { }
    return <Navigate to="/login" replace />;
  }
  return children;
}

function RequireContabilidadeAuth({ children }) {
  const token = localStorage.getItem("token");
  if (!token) return <Navigate to="/login" replace />;
  const payload = parseJwtPayload(token);
  const scope = String(payload?.scope || "").toLowerCase();
  const escritorioId = Number(payload?.escritorio_id || 0);
  if (scope !== "contabilidade" || !escritorioId || escritorioId <= 0) {
    try { localStorage.removeItem("token"); } catch { }
    return <Navigate to="/login" replace />;
  }
  return children;
}

function getCargoRegionalSessao() {
  const payload = parseJwtPayload(localStorage.getItem("token"));
  return String(
    payload?.cargo_regional || localStorage.getItem("cargo_regional") || "coordenador_regional"
  )
    .toLowerCase()
    .trim();
}

function RequireCreUniag({ children }) {
  const cargo = getCargoRegionalSessao();
  if (cargo === "coordenador_regional" || cargo === "chefe_uniag" || cargo === "servidor_uniag") {
    return children;
  }
  return <Navigate to="/cre/gabinete" replace />;
}

// Equipe & carteiras: exclusivo da Chefia da UNIAG (o backend também bloqueia)
function RequireCreChefiaUniag({ children }) {
  const cargo = getCargoRegionalSessao();
  if (cargo === "coordenador_regional" || cargo === "chefe_uniag") return children;
  return <Navigate to="/cre/uniag" replace />;
}

// Servidor(a) da UNIAG não possui Gabinete: vai direto para a própria carteira
function RequireCreGabinete({ children }) {
  if (getCargoRegionalSessao() === "servidor_uniag") return <Navigate to="/cre/uniag" replace />;
  return children;
}

function getHomeFallbackPath() {
  return localStorage.getItem("modo_contratacao") === "HORARIOS_STANDALONE"
    ? "/secretaria/horarios"
    : "/home";
}

function RequireDiretor({ children }) {
  const p = String(localStorage.getItem('perfil') || '').toLowerCase().trim();
  if (p === 'diretor' || p === 'vice_diretor') return children;
  return <Navigate to={getHomeFallbackPath()} replace />;
}

// Banco de Questões — restrito a Direção + Coordenação (módulo em aprovação)
function RequireBancoQuestoes({ children }) {
  const p = String(localStorage.getItem('perfil') || '').toLowerCase().trim();
  if (p === 'diretor' || p === 'vice_diretor' || p === 'coordenador') return children;
  return <Navigate to={getHomeFallbackPath()} replace />;
}

// ✅ [GOVERNANÇA v2] RequireDiretorDisciplinar — renomeado de RequireDiretorMilitar
function RequireDiretorDisciplinar({ children }) {
  const p = String(localStorage.getItem('perfil') || '').toLowerCase().trim();
  if (p === 'diretor' || p === 'diretor_disciplinar') return children;
  return <Navigate to="/disciplinar/alunos" replace />;
}

function RequireCeo({ children }) {
  const perfil = String(localStorage.getItem("perfil") || "").toUpperCase();
  let permissoes = [];
  try {
    const raw = localStorage.getItem("permissoes");
    const arr = raw ? JSON.parse(raw) : [];
    permissoes = Array.isArray(arr) ? arr : [];
  } catch { permissoes = []; }
  const ok = perfil === "SUPER_ADMIN" || perfil === "ADMIN_GLOBAL" || permissoes.includes("plataforma.visualizar");
  if (ok) return children;
  return (
    <div className="bg-white rounded-xl shadow p-6 border border-red-200">
      <h2 className="text-xl font-bold text-red-700">Acesso restrito</h2>
      <p className="mt-2 text-gray-700">A área <b>Plataforma (CEO)</b> só pode ser acessada por <b>SUPER_ADMIN</b> / <b>ADMIN_GLOBAL</b>.</p>
      <p className="mt-2 text-gray-700">Seu perfil atual é: <b>{perfil || "N/D"}</b>.</p>
    </div>
  );
}

function RequirePerm({ perm, children }) {
  let permissoes = [];
  try {
    const raw = localStorage.getItem("permissoes");
    const arr = raw ? JSON.parse(raw) : [];
    permissoes = Array.isArray(arr) ? arr : [];
  } catch { permissoes = []; }
  return permissoes.includes(perm) ? children : <Navigate to={getHomeFallbackPath()} replace />;
}

// ✅ [GOVERNANÇA v2] Módulos: bloqueia rota se módulo não está ativo para este usuário
// Fallback zero: sem lista de módulos = acesso negado (menu vazio)
function RequireModulo({ modulo, children }) {
  const rawModulos = localStorage.getItem('modulos_ativos');
  if (rawModulos === 'null') {
    return children;
  }

  const getModulos = () => {
    try {
      if (!rawModulos) return []; // ✅ [GOVERNANÇA v2] sem config = acesso zero
      const arr = JSON.parse(rawModulos);
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  };

  const perfil = String(localStorage.getItem('perfil') || '').toLowerCase().trim();
  const isDisciplinar = PERFIS_MILITARES_SET.has(perfil);
  const isSalaRecursoPerfil = perfil === 'sala_recurso' || perfil === 'sala_de_recurso' || perfil === 'psicopedagogia';

  // REGRA DE OURO DISCIPLINAR: O módulo disciplinar é autônomo e padrão para escolas cívico-militares.
  // Escolas novas (ex: CEF113-CCMDF) não possuem o módulo ativado no BD pelo CEO.
  if (isDisciplinar && modulo?.startsWith('disciplinar')) {
    return children;
  }

  // Perfis da Sala de Recursos têm acesso direto ao seu módulo
  if (isSalaRecursoPerfil && modulo?.startsWith('sala_recurso')) {
    return children;
  }

  const modulos = getModulos();
  // Aceita: módulo exato ('frequencia') OU qualquer submódulo ('frequencia.atestados')
  // Isso permite que professor com 'frequencia.atestados' acesse /frequencia/atestados
  const temAcesso = modulos.some(m => m === modulo || m.startsWith(modulo + '.'));
  if (!temAcesso) {
    return <Navigate to={getHomeFallbackPath()} replace />;
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" containerStyle={{ zIndex: 99999 }} />
      <Routes>
        {/* Rotas públicas */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/ativar-diretor" element={<AtivarDiretor />} />
        <Route path="/login-professor" element={<LoginProfessor />} />
        <Route path="/cadastro" element={<CadastroUsuario />} />
        <Route path="/horarios" element={<HorariosLandingPage />} />
        <Route path="/horarios/criar-conta" element={<CadastroEscolaHorariosPage />} />
        <Route path="/privacidade" element={<PrivacidadePage />} />
        <Route path="/excluir-conta" element={<ExcluirContaPage />} />
        {/* EDUCA Mobile — página pública de suporte (App Store: Guideline 1.5.0) */}
        <Route path="/suporte" element={<SuportePage />} />
        {/* Rota pública de verificação da carteirinha */}
        <Route path="/verificar/:token" element={<VerificarCarteirinha />} />
        
        {/* Rota pública da Vitrine de Destaques (Biblioteca) */}
        <Route path="/biblioteca/vitrine/:escolaId" element={<VitrinePage />} />
        {/* EDUCA-CAPTURE — páginas públicas (App Store Connect: support/privacy URLs) */}
        <Route path="/capture/privacidade" element={<CapturePrivacidadePage />} />
        <Route path="/capture/suporte" element={<CapturePrivacidadePage />} />
        <Route path="/print/boletins" element={<PrintBoletinsTurma />} />

        {/* Rotas protegidas da PLATAFORMA */}
        <Route element={<RequirePlatformAuth><ProtectedLayout /></RequirePlatformAuth>}>
          <Route path="/plataforma/dashboard"     element={<RequireCeo><PlataformaDashboard /></RequireCeo>} />
          <Route path="/plataforma/modulos"       element={<RequireCeo><PlataformaModulos /></RequireCeo>} />
          <Route path="/plataforma/escolas"       element={<RequireCeo><PlataformaEscolas /></RequireCeo>} />
          <Route path="/plataforma/diretores"     element={<RequireCeo><PlataformaDiretores /></RequireCeo>} />
          <Route path="/plataforma/regionais"     element={<RequireCeo><PlataformaRegionais /></RequireCeo>} />
          <Route path="/plataforma/contadores"    element={<RequireCeo><PlataformaContadores /></RequireCeo>} />
          <Route path="/plataforma/faturamento"   element={<RequireCeo><PlataformaFaturamento /></RequireCeo>} />
          <Route path="/plataforma/chefes"        element={<Navigate to="/plataforma/regionais" replace />} />
          <Route path="/plataforma/auditoria-rbac" element={<RequireCeo><PlataformaAuditoriaRBAC /></RequireCeo>} />
          <Route path="/plataforma/usage"          element={<RequireCeo><PlataformaUsageInsights /></RequireCeo>} />
          <Route path="/plataforma/usage/:id"      element={<RequireCeo><UsageEscolaDetalhe /></RequireCeo>} />
          <Route path="/plataforma/mobile/responsaveis" element={<RequireCeo><MobileResponsaveisDashboard /></RequireCeo>} />
          <Route path="/plataforma/mobile/estudantes"   element={<RequireCeo><MobileEstudantesDashboard /></RequireCeo>} />
          <Route path="/plataforma/suporte"        element={<RequireCeo><PlataformaSuporte /></RequireCeo>} />
          <Route path="/plataforma/governanca"     element={<RequireCeo><PlataformaGovernanca /></RequireCeo>} />
          <Route path="/plataforma/banco-master"   element={<RequireCeo><BancoMaster /></RequireCeo>} />
        </Route>

        {/* Rotas protegidas da COORDENAÇÃO REGIONAL DE ENSINO (CRE) — Escopo isolado "cre" */}
        <Route element={<RequireCreAuth><ProtectedLayout /></RequireCreAuth>}>
          <Route path="/cre" element={<RequireCreGabinete><Navigate to="/cre/gabinete" replace /></RequireCreGabinete>} />
          <Route path="/cre/gabinete" element={<RequireCreGabinete><CreGabinetePage /></RequireCreGabinete>} />
          <Route path="/cre/uniag" element={<RequireCreUniag><CreUniagPage /></RequireCreUniag>} />
          <Route path="/cre/uniag/equipe" element={<RequireCreChefiaUniag><CreUniagEquipePage /></RequireCreChefiaUniag>} />
          <Route path="/cre/*" element={<RequireCreGabinete><Navigate to="/cre/gabinete" replace /></RequireCreGabinete>} />
        </Route>

        {/* Rotas protegidas da CONTABILIDADE MULTI-UNIDADE (PDAF) — Escopo isolado "contabilidade" */}
        <Route element={<RequireContabilidadeAuth><ProtectedLayout /></RequireContabilidadeAuth>}>
          <Route path="/contabilidade" element={<Navigate to="/contabilidade/carteira" replace />} />
          <Route path="/contabilidade/carteira" element={<ContabilidadeCarteira />} />
          <Route path="/contabilidade/pdaf" element={<ContabilidadePdafWrapper />} />
          <Route path="/contabilidade/faturas" element={<ContabilidadeCarteira abaForcada="faturas" />} />
          <Route path="/contabilidade/*" element={<Navigate to="/contabilidade/carteira" replace />} />
        </Route>

        {/* Rotas protegidas do SISTEMA ESCOLAR */}
        <Route element={<RequireAuth><ProtectedLayout /></RequireAuth>}>
          <Route
            path="/home"
            element={
              localStorage.getItem("modo_contratacao") === "HORARIOS_STANDALONE"
                ? <Navigate to="/secretaria/horarios" replace />
                : <Home />
            }
          />
          <Route path="/alunos" element={<RequireModulo modulo="secretaria.alunos"><Alunos /></RequireModulo>} />

          {/* ── Disciplinar ──────────────────────────────────────────────── */}
          <Route path="/disciplinar/alunos"       element={<RequireModulo modulo="disciplinar"><AlunosDisciplinar /></RequireModulo>} />
          <Route path="/disciplinar/ajustes"      element={<RequireModulo modulo="disciplinar"><AjustesDisciplinar /></RequireModulo>} />
          <Route path="/disciplinar/responsaveis" element={<RequireModulo modulo="disciplinar"><ResponsaveisDisciplinar /></RequireModulo>} />
          {/* F.O. Coletivo — Registro em Lote */}
          <Route path="/disciplinar/fo-coletivo"  element={<RequireModulo modulo="disciplinar"><FOColetivo /></RequireModulo>} />
          {/* Gestão de Equipe (apenas Diretor Disciplinar e Diretor Pedagógico) */}
          <Route path="/disciplinar/equipe" element={
            <RequireDiretorDisciplinar><GestaoEquipe /></RequireDiretorDisciplinar>
          } />
          <Route path="/disciplinar/historico"  element={<RequireModulo modulo="disciplinar"><HistoricoDisciplinar /></RequireModulo>} />
          <Route path="/disciplinar/atas"       element={<RequireModulo modulo="disciplinar"><AtasDisciplinar /></RequireModulo>} />
          <Route path="/disciplinar/liberacao"  element={<RequireModulo modulo="disciplinar"><LiberacaoDisciplinar /></RequireModulo>} />
          <Route path="/disciplinar/metadados"  element={<RequireModulo modulo="disciplinar"><MetadadosDisciplinar /></RequireModulo>} />
          <Route path="/disciplinar/regimentos" element={<RequireModulo modulo="disciplinar.regimentos"><RegimentosDisciplinar /></RequireModulo>} />
          <Route path="/disciplinar/manual"     element={<RequireModulo modulo="disciplinar.manual"><ManualDisciplinar /></RequireModulo>} />
          <Route path="/disciplinar/suporte"    element={<RequireModulo modulo="disciplinar"><SuporteSAC /></RequireModulo>} />
          <Route path="/disciplinar/aph-cbmdf" element={<RequireModulo modulo="disciplinar"><AphCbmdfPage /></RequireModulo>} />
          <Route path="/disciplinar/aph" element={<RequireModulo modulo="disciplinar"><AphPage /></RequireModulo>} />

          {/* ── Monitoramento ────────────────────────────────────────────── */}
          <Route path="/monitoramento" element={<RequireModulo modulo="monitoramento"><RequirePerm perm="monitoramento.visualizar"><Monitoramento /></RequirePerm></RequireModulo>} />
          <Route path="/monitoramento/alertas-teste" element={<RequireModulo modulo="monitoramento"><RequirePerm perm="monitoramento.visualizar"><MonitoramentoAlertasTeste /></RequirePerm></RequireModulo>} />
          <Route path="/monitoramento/painel"    element={<RequireModulo modulo="monitoramento"><RequirePerm perm="monitoramento.visualizar"><MonitoramentoPainel /></RequirePerm></RequireModulo>} />
          <Route path="/monitoramento/embeddings" element={<RequireModulo modulo="monitoramento"><RequirePerm perm="monitoramento.visualizar"><EmbeddingsGerar /></RequirePerm></RequireModulo>} />
          {/* ✅ Visitantes (Monitoramento) */}
          <Route path="/monitoramento/visitantes/registrar" element={<RequireModulo modulo="monitoramento"><RequirePerm perm="monitoramento.visualizar"><VisitantesRegistrar /></RequirePerm></RequireModulo>} />
          <Route path="/monitoramento/visitantes/historico"  element={<RequireModulo modulo="monitoramento"><RequirePerm perm="monitoramento.visualizar"><VisitantesHistorico /></RequirePerm></RequireModulo>} />

          {/* ── Alunos individuais ───────────────────────────────────────── */}
          <Route path="/alunos/:codigo/boletim"       element={<Boletim />} />
          <Route path="/alunos/:codigo/boletim-anual" element={<BoletimAnual />} />
          <Route path="/alunos/:codigo/ficha"         element={<FichaAlunoDirecao />} />
          <Route path="/alunos/:codigo/foto-lote"     element={<FotoAluno />} />
          <Route path="/questoes" element={<RequireModulo modulo="questoes"><RequireBancoQuestoes><BancoQuestoes /></RequireBancoQuestoes></RequireModulo>} />

          {/* ── Secretaria & Educa Horários (Guardas Granulares Zero-Vazamento) ── */}
          <Route path="/horarios/setup"      element={<RequireModulo modulo="secretaria.horarios"><SetupRapidoBnccPage /></RequireModulo>} />
          <Route path="/horarios/assinatura" element={<RequireModulo modulo="secretaria.horarios"><HorariosAssinaturaPage /></RequireModulo>} />
          <Route path="/secretaria/matriculas"          element={<RequireModulo modulo="secretaria.matriculas"><MatriculasModule /></RequireModulo>} />
          <Route path="/secretaria/matriculas/nova"     element={<RequireModulo modulo="secretaria.matriculas"><MatriculasModule /></RequireModulo>} />
          <Route path="/secretaria/matriculas/projetos" element={<RequireModulo modulo="secretaria.matriculas"><MatriculasModule /></RequireModulo>} />
          <Route path="/secretaria/professores" element={<RequireModulo modulo="secretaria.professores"><Professores /></RequireModulo>} />
          <Route path="/secretaria/professores/:id/ficha" element={<RequireModulo modulo="secretaria.professores"><FichaProfessor /></RequireModulo>} />
          <Route path="/secretaria/boletim"    element={<RequireModulo modulo="secretaria.boletim"><BoletimEdicao /></RequireModulo>} />
          <Route path="/secretaria/diarios"    element={<RequireModulo modulo="secretaria.boletim"><DiarioSecretaria /></RequireModulo>} />
          <Route path="/secretaria/relatorios" element={<RequireModulo modulo="secretaria.relatorios"><RelatoriosSecretaria /></RequireModulo>} />
          <Route path="/secretaria/faltas"     element={<RequireModulo modulo="secretaria.faltas"><FaltasPage /></RequireModulo>} />
          {/* ✅ Agente Secretaria e Sincronizar SEEDF */}
          <Route path="/secretaria/agente"           element={<RequireModulo modulo="secretaria.agente"><AgenteSecretaria /></RequireModulo>} />
          <Route path="/secretaria/sincronizar-seedf" element={<RequireModulo modulo="secretaria.sincronizar_seedf"><SincronizarSEEDF /></RequireModulo>} />
          <Route path="/secretaria/*"          element={<RequireModulo modulo="secretaria"><Secretaria /></RequireModulo>} />
          <Route path="/secretaria/modulacao"  element={<RequireModulo modulo="secretaria.modulacao"><Modulacao /></RequireModulo>} />
          <Route path="/secretaria/horarios"        element={<RequireModulo modulo="secretaria.horarios"><HorariosPage /></RequireModulo>} />
          <Route path="/secretaria/horarios/wizard" element={<RequireModulo modulo="secretaria.horarios"><HorariosPage /></RequireModulo>} />
          <Route path="/secretaria/horarios/configuracoes-pedagogicas" element={<RequireModulo modulo="secretaria.horarios"><ConfiguracoesPedagogicas /></RequireModulo>} />
          <Route path="/secretaria/etapas"          element={<RequireModulo modulo="secretaria.etapas"><ListaEtapas /></RequireModulo>} />
          <Route path="/secretaria/conflitos-notas" element={<RequireModulo modulo="secretaria.conflitos_notas"><PainelConflitosNotas /></RequireModulo>} />
          <Route path="/secretaria/tabela-codigos" element={<RequireModulo modulo="secretaria.tabela_codigos"><TabelaCodigos /></RequireModulo>} />

          {/* ── Pedagógico ───────────────────────────────────────────────── */}
          <Route path="/pedagogico/correcoes/redacao" element={<Redacao />} />
          {/* Rotas legadas pedagógico/gabarito → redirecionam para /gabarito */}
          <Route path="/pedagogico/gabarito"            element={<Navigate to="/gabarito" replace />} />
          <Route path="/pedagogico/gabarito/imprimir"   element={<Navigate to="/gabarito/gerar" replace />} />
          <Route path="/pedagogico/gabarito/corrigir"   element={<Navigate to="/gabarito/corrigir-lote" replace />} />
          <Route path="/pedagogico/gabarito/resultados" element={<Navigate to="/gabarito/resultados" replace />} />

          {/* ── Gabarito Unificado ─────────────────────────────────────────── */}
          <Route path="/gabarito"              element={<RequireModulo modulo="gabarito"><GabaritoModule /></RequireModulo>} />
          <Route path="/gabarito/gerar"        element={<RequireModulo modulo="gabarito"><GabaritoModule /></RequireModulo>} />
          <Route path="/gabarito/capas"        element={<RequireModulo modulo="gabarito"><CapasProvas /></RequireModulo>} />
          <Route path="/gabarito/corrigir-lote" element={<RequireModulo modulo="gabarito"><GabaritoModule /></RequireModulo>} />
          <Route path="/gabarito/corrigir"     element={<RequireModulo modulo="gabarito"><GabaritoModule /></RequireModulo>} />
          <Route path="/gabarito/resultados"   element={<RequireModulo modulo="gabarito"><GabaritoModule /></RequireModulo>} />
          <Route path="/pedagogico/conselho" element={<RequireModulo modulo="pedagogico"><ConselhoClasse /></RequireModulo>} />
          <Route path="/professores/conselho" element={<RequireModulo modulo="professores"><ConselhoClasseProfessor /></RequireModulo>} />
          <Route path="/pedagogico/conteudos" element={
            <RequireModulo modulo="pedagogico"><RequirePerm perm="conteudos:ver"><ConteudosAdmin /></RequirePerm></RequireModulo>
          } />
          <Route path="/pedagogico/conteudos-programaticos" element={
            <RequireModulo modulo="pedagogico"><RequirePerm perm="conteudos:ver"><ConteudosProgramaticos /></RequirePerm></RequireModulo>
          } />
          <Route path="/pedagogico/coordenacao/solicitacoes" element={<RequireModulo modulo="pedagogico"><SolicitacoesConteudos /></RequireModulo>} />

          {/* ✅ Relatórios Pedagógicos */}
          <Route path="/pedagogico/relatorios" element={<RequireModulo modulo="pedagogico"><RelatoriosPedagogicos /></RequireModulo>} />
          <Route path="/pedagogico/relatorios/plano-avaliacao" element={<RequireModulo modulo="pedagogico"><PlanoAvaliacaoPage /></RequireModulo>} />
          <Route path="/pedagogico/relatorios/conselho" element={<RequireModulo modulo="pedagogico"><ConselhoClasseResumo /></RequireModulo>} />
          <Route path="/pedagogico/relatorios/mapa-nota" element={<RequireModulo modulo="pedagogico"><MapaNotaRelatorio /></RequireModulo>} />
          <Route path="/pedagogico/relatorios/media-anual" element={<RequireModulo modulo="pedagogico"><MediaAnualRelatorio /></RequireModulo>} />
          <Route path="/pedagogico/agenda" element={<RequireModulo modulo="pedagogico"><AgendaPedagogica /></RequireModulo>} />

          {/* ── Professores ──────────────────────────────────────────────── */}
          <Route path="/professores/planos"       element={<RequireModulo modulo="professores"><Planos /></RequireModulo>} />
          <Route path="/professores/avaliacoes"   element={<RequireModulo modulo="professores"><Avaliacoes /></RequireModulo>} />
          <Route path="/professores/conteudos"    element={<RequireModulo modulo="professores"><ConteudosProfessor /></RequireModulo>} />
          <Route path="/professores/chamada"      element={<RequireModulo modulo="professores"><ChamadaProfessor /></RequireModulo>} />
          <Route path="/professores/horario"      element={<RequireModulo modulo="professores"><MeuHorarioProfessor /></RequireModulo>} />
          <Route path="/professores/sala-recurso" element={<RequireModulo modulo="professores"><SalaRecursoProfessor /></RequireModulo>} />
          <Route path="/professores/provas"       element={<RequireModulo modulo="professores"><ProvasEmBreve /></RequireModulo>} />
          <Route path="/pedagogico/provas"      element={<ProvasEmBreve />} />
          <Route path="/professores/boletim"    element={<RequireModulo modulo="professores"><BoletimManual /></RequireModulo>} />

          {/* ── Frequência ───────────────────────────────────────────────── */}
          <Route path="/frequencia/atestados"        element={<RequireModulo modulo="frequencia"><Atestados /></RequireModulo>} />
          <Route path="/frequencia/relatorios"       element={<RequireModulo modulo="frequencia"><Relatorios /></RequireModulo>} />
          <Route path="/frequencia/busca-ativa"      element={<RequireModulo modulo="frequencia"><BuscaAtiva /></RequireModulo>} />
          <Route path="/frequencia/conselho-tutelar" element={<RequireModulo modulo="frequencia"><ConselhoTutelar /></RequireModulo>} />
          <Route path="/frequencia/liberacao"        element={<RequireModulo modulo="frequencia.liberacao"><LiberacaoFrequencia /></RequireModulo>} />
          <Route path="/secretaria/liberacao"        element={<RequireModulo modulo="secretaria.liberacao"><LiberacaoFrequencia /></RequireModulo>} />

          {/* ── Merenda ─────────────────────────────────────────────────── */}
          <Route path="/merenda/cadastro" element={<RequireModulo modulo="merenda.cadastro"><MerendaCadastroPage /></RequireModulo>} />
          <Route path="/merenda/cardapio" element={<MerendaCardapioPage />} />

          {/* ── Comunicação ──────────────────────────────────────────────── */}
          <Route path="/comunicacao/avisos"      element={<RequireModulo modulo="comunicacao"><AvisosPage /></RequireModulo>} />
          <Route path="/comunicacao/comunicados" element={<RequireModulo modulo="comunicacao"><ComunicadosPage /></RequireModulo>} />
          <Route path="/comunicacao/mural"       element={<RequireModulo modulo="comunicacao"><MuralPage /></RequireModulo>} />

          {/* ── Sala de Recursos (AEE) ──────────────────────────────────── */}
          <Route path="/sala-recursos" element={<RequireModulo modulo="sala_recurso"><PainelSalaRecursos /></RequireModulo>} />
          <Route path="/sala-recursos/aluno/:id" element={<RequireModulo modulo="sala_recurso"><ProntuarioAlunoAEE /></RequireModulo>} />
          <Route path="/sala-recursos/adequacoes" element={<RequireModulo modulo="sala_recurso"><AdequacoesCurriculares /></RequireModulo>} />
          <Route path="/sala-recursos/impressao" element={<RequireModulo modulo="sala_recurso"><ImpressaoSalaRecursos /></RequireModulo>} />

          {/* ── Impressão ────────────────────────────────────────────────── */}
          <Route path="/impressao/gabaritos"   element={<RequireModulo modulo="impressao"><GerarGabaritos /></RequireModulo>} />
          <Route path="/impressao/boletins"    element={<RequireModulo modulo="impressao"><BoletimTurmas /></RequireModulo>} />
          <Route path="/impressao/listas"      element={<RequireModulo modulo="impressao"><ListasImpressao /></RequireModulo>} />
          <Route path="/impressao/documentos"  element={<RequireModulo modulo="impressao"><DocumentosImpressao /></RequireModulo>} />

          {/* ── Horários ─────────────────────────────────────────────────── */}
          <Route path="/secretaria/horarios/layout" element={<LayoutGrade />} />
          <Route path="/secretaria/horarios/mock"   element={<ExecutarMock />} />

          {/* ── Ferramentas ─────────────────────────────────────────────── */}
          <Route path="/ferramentas" element={<RequireModulo modulo="ferramentas"><Ferramentas /></RequireModulo>} />

          {/* ── Biblioteca ──────────────────────────────────────────── */}
          <Route path="/biblioteca/acervo"          element={<RequireModulo modulo="biblioteca"><BibliotecaAcervo /></RequireModulo>} />
          <Route path="/biblioteca/emprestimos"     element={<RequireModulo modulo="biblioteca"><BibliotecaEmprestimos /></RequireModulo>} />
          <Route path="/biblioteca/alunos"          element={<RequireModulo modulo="biblioteca"><BibliotecaAlunos /></RequireModulo>} />
          <Route path="/biblioteca/leitor-destaque" element={<RequireModulo modulo="biblioteca"><LeitorDestaque /></RequireModulo>} />
          <Route path="/biblioteca/resenhas-config" element={<RequireModulo modulo="biblioteca"><BancoPerguntasPage /></RequireModulo>} />
          <Route path="/biblioteca/concurso"        element={<RequireModulo modulo="biblioteca"><BibliotecaConcurso /></RequireModulo>} />
          <Route path="/biblioteca/metadados"       element={<RequireModulo modulo="biblioteca"><BibliotecaMetadados /></RequireModulo>} />

          {/* ── Agente EDUCA ─────────────────────────────────────────────── */}
          <Route path="/agente-educa/credenciais" element={<RequireModulo modulo="agente_educa"><AgenteCredenciais /></RequireModulo>} />
          <Route path="/agente-educa/planos"      element={<RequireModulo modulo="agente_educa"><AgentePlanos /></RequireModulo>} />
          <Route path="/agente-educa/notas"       element={<RequireModulo modulo="agente_educa"><AgenteNotas /></RequireModulo>} />

          {/* ── Direção ──────────────────────────────────────────────────── */}
          <Route path="/direcao/diretor" element={
            <RequireModulo modulo="direcao"><RequirePerm perm="capture_devices.gerenciar"><DiretorPedagogico /></RequirePerm></RequireModulo>
          } />
          <Route path="/direcao/responsaveis" element={<RequireModulo modulo="direcao"><ResponsaveisDisciplinar /></RequireModulo>} />
          <Route path="/direcao/cadastro" element={
            <RequireModulo modulo="direcao"><RequirePerm perm="capture_devices.gerenciar"><CadastroMembros /></RequirePerm></RequireModulo>
          } />
          <Route path="/direcao/governanca" element={
            <RequireModulo modulo="direcao"><RequireDiretor><Governanca /></RequireDiretor></RequireModulo>
          } />

          {/* ── Administrativo ───────────────────────────────────────────── */}
          <Route path="/administrativo"            element={<RequireModulo modulo="administrativo"><AdministrativoModule /></RequireModulo>} />
          <Route path="/administrativo/servidores" element={<RequireModulo modulo="administrativo"><AdministrativoModule /></RequireModulo>} />
          <Route path="/administrativo/frequencia" element={<RequireModulo modulo="administrativo"><AdministrativoModule /></RequireModulo>} />
          <Route path="/administrativo/ocorrencias" element={<RequireModulo modulo="administrativo"><AdministrativoModule /></RequireModulo>} />
          <Route path="/administrativo/relatorios" element={<RequireModulo modulo="administrativo"><AdministrativoModule /></RequireModulo>} />
          <Route path="/administrativo/memorando"  element={<RequireModulo modulo="administrativo"><MemorandoPage /></RequireModulo>} />

          {/* ── Financeiro ───────────────────────────────────────────────── */}
          <Route path="/financeiro"      element={<RequireModulo modulo="financeiro"><FinanceiroModule /></RequireModulo>} />
          <Route path="/financeiro/pdaf" element={<RequireModulo modulo="financeiro"><PdafPage /></RequireModulo>} />
          <Route path="/financeiro/pdde" element={<RequireModulo modulo="financeiro"><PddePage /></RequireModulo>} />

          <Route path="*" element={<Navigate to="/home" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
