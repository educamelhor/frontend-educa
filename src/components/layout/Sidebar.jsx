// src/components/layout/Sidebar.jsx
// ============================================================================
// Sidebar de navegação principal do sistema.
// Estrutura organizada em grupos: Secretaria, Pedagógico, Impressão, etc.
// Inclui controle de abertura automática de grupos conforme rota ativa.
// ============================================================================

import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import {
  UsersIcon,
  AcademicCapIcon,
  BookOpenIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClipboardDocumentListIcon,
  PrinterIcon,
  HomeIcon,
  UserGroupIcon,
  PencilSquareIcon,
  ClockIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  ChartBarIcon,
  WrenchIcon,
  TableCellsIcon,
  QuestionMarkCircleIcon,
  Cog6ToothIcon,
  XMarkIcon,
  BoltIcon,
  CalendarDaysIcon,
  PlusCircleIcon,
  SparklesIcon,
  DevicePhoneMobileIcon,
  ArrowRightOnRectangleIcon,
  BanknotesIcon,
  BuildingLibraryIcon,
} from '@heroicons/react/24/outline';
import {
  PERFIS_MILITARES_SET,
  PERFIS_GESTAO_EQUIPE,
  PERFIS_GOVERNANCA,
  PERFIS_SEM_AGENTE_EDUCA,
  PERFIS_SALA_RECURSO,
  getInitialOpenGroup,
} from './SidebarGuards';
// ⚠️  Guards de acesso centralizados em SidebarGuards.js
//    Edite AQUELE arquivo para alterar regras de visibilidade por perfil.

export default function Sidebar({ isOpen, onClose }) {
  // Guards de acesso: lidos de SidebarGuards.js (arquivo protegido)
  const [openGroup, setOpenGroup] = useState(getInitialOpenGroup);
  const [openCorrecoes, setOpenCorrecoes] = useState(false);
  const [openGabaritoPed, setOpenGabaritoPed] = useState(false);
  const [openEscolasSub, setOpenEscolasSub] = useState(true);
  const [openRegionaisSub, setOpenRegionaisSub] = useState(true);
  const [openBaseStandalone, setOpenBaseStandalone] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // ─────────────────────────────────────────────────────────────
  // RBAC (perfis/permissoes) — lidos do localStorage
  // ─────────────────────────────────────────────────────────────
  const getPermissoes = () => {
    try {
      const raw = localStorage.getItem('permissoes');
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  };

  const getScope = () =>
    String(localStorage.getItem('scope') || 'escola').toLowerCase().trim();

  const scope = getScope();
  const isScopeEscola = scope === 'escola';
  const isScopePlataforma = scope === 'plataforma';
  const isScopeCre = scope === 'cre';
  const isScopeContabilidade = scope === 'contabilidade';
  const cargoRegional = String(localStorage.getItem('cargo_regional') || 'coordenador_regional')
    .toLowerCase()
    .trim();
  const codigoCreSidebar = String(localStorage.getItem('codigo_cre') || '').trim();
  const canCreUniag =
    isScopeCre &&
    (cargoRegional === 'coordenador_regional' || cargoRegional === 'chefe_uniag' || cargoRegional === 'servidor_uniag');
  const canCreEquipeUniag =
    isScopeCre &&
    (cargoRegional === 'coordenador_regional' || cargoRegional === 'chefe_uniag');

  const hasPerm = (perm) => getPermissoes().includes(perm);

  // ─────────────────────────────────────────────────────────────
  // MÓDULOS — Licenciamento por escola (CEO configura)
  // null = sem restrição (backward compatible)
  // [] = nada licenciado
  // ['gabarito', 'gabarito.gerar'] = apenas esses
  // ─────────────────────────────────────────────────────────────
  const parseModulos = () => {
    try {
      const raw = localStorage.getItem('modulos_ativos');
      if (!raw) {
        const sc = String(localStorage.getItem('scope') || 'escola').toLowerCase().trim();
        return sc === 'plataforma' ? null : [];
      }
      if (raw === 'null') return null;
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  };

  const [modoContratacao, setModoContratacao] = React.useState(
    () => localStorage.getItem('modo_contratacao') || 'ERP_COMPLETO'
  );
  const [escolaOrigem, setEscolaOrigem] = React.useState(
    () => String(localStorage.getItem('escola_origem') || '').toLowerCase().trim()
  );
  const [tipoRede, setTipoRede] = React.useState(
    () => String(localStorage.getItem('tipo_rede') || '').toUpperCase().trim()
  );
  const isHorariosStandalone = isScopeEscola && modoContratacao === 'HORARIOS_STANDALONE';

  // Estado reativo: atualiza quando localStorage muda (ex: após login/logout)
  const [_modulos, setModulos] = React.useState(parseModulos);

  useEffect(() => {
    const syncLocalContext = () => {
      setModulos(parseModulos());
      setModoContratacao(localStorage.getItem('modo_contratacao') || 'ERP_COMPLETO');
      setEscolaOrigem(String(localStorage.getItem('escola_origem') || '').toLowerCase().trim());
      setTipoRede(String(localStorage.getItem('tipo_rede') || '').toUpperCase().trim());
    };
    const onStorage = (e) => {
      if (
        e.key === 'modulos_ativos' ||
        e.key === 'modo_contratacao' ||
        e.key === 'escola_origem' ||
        e.key === 'tipo_rede' ||
        e.key === null
      ) {
        syncLocalContext();
      }
    };
    window.addEventListener('storage', onStorage);
    // Relê ao montar E ao navegar (login redireciona para /home na mesma tab,
    // o evento 'storage' NÃO dispara na mesma tab — useLocation resolve isso)
    syncLocalContext();
    return () => window.removeEventListener('storage', onStorage);
  }, [location.pathname]);

  // ── Refresh de módulos do servidor ──────────────────────────────────────
  // Busca a configuração atualizada do CEO sem precisar de logout/login.
  // Garante que mudanças do CEO apareçam em até 30s mesmo sem navegar.
  const applyModulosFromServer = React.useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;
      // Usa fetch para evitar problemas de normalização de URL do axios
      // (api.defaults.baseURL já tem /api no final, removemos e reconstruímos)
      const apiBase = (api.defaults?.baseURL || '').replace(/\/api$/, '');
      const res = await fetch(`${apiBase}/api/auth/modulos`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.ok) return;

      if (data.escola_origem) {
        const prevOrigem = localStorage.getItem('escola_origem');
        if (prevOrigem !== data.escola_origem) {
          localStorage.setItem('escola_origem', data.escola_origem);
          window.dispatchEvent(new Event('escola_origem_updated'));
        }
        setEscolaOrigem(String(data.escola_origem || '').toLowerCase().trim());
      }
      if (data.modo_contratacao) {
        localStorage.setItem('modo_contratacao', data.modo_contratacao);
        setModoContratacao(data.modo_contratacao);
      }
      if (data.tipo_rede !== undefined) {
        localStorage.setItem('tipo_rede', data.tipo_rede || '');
        setTipoRede(String(data.tipo_rede || '').toUpperCase().trim());
      }

      if (Array.isArray(data.modulos_ativos)) {
        const rawCurrent = localStorage.getItem('modulos_ativos');
        const current = rawCurrent && rawCurrent !== 'null'
          ? JSON.parse(rawCurrent) : [];
        const incoming = data.modulos_ativos;
        const sortedCurrent = Array.isArray(current)
          ? [...current].sort().join(',') : '';
        const sortedIncoming = [...incoming].sort().join(',');
        if (sortedCurrent !== sortedIncoming) {
          localStorage.setItem('modulos_ativos', JSON.stringify(incoming));
          setModulos(incoming);
        } else {
          // Mesmo conteúdo, mas React state pode estar dessincronizado (ex: logo após login).
          // Garante que o estado React reflita exatamente o que está no localStorage.
          setModulos(incoming);
        }
      } else if (data.modulos_ativos === null) {
        // CEO / super_admin → acesso irrestrito (persiste 'null' explícito para não colapsar para [] ao navegar)
        const rawCurrent = localStorage.getItem('modulos_ativos');
        if (rawCurrent !== 'null') {
          localStorage.setItem('modulos_ativos', 'null');
        }
        setModulos(null);
      }
    } catch (_) { /* silent — não bloqueia o sidebar */ }
  }, []);

  // ── Camada 1: Intervalo fixo de 30s ──────────────────────────────────────
  // Executa imediatamente ao montar e depois a cada 30s enquanto a aba estiver aberta.
  useEffect(() => {
    applyModulosFromServer();
    const interval = setInterval(applyModulosFromServer, 30 * 1000);
    return () => clearInterval(interval);
  }, [applyModulosFromServer]);

  // ── Camada 2: Refresh por navegação (debounce 30s) ────────────────────────
  // Antecipa o refresh quando o usuário navega, mas evita chamadas duplas
  // se o intervalo já rodou nos últimos 30s.
  useEffect(() => {
    const lastRefresh = parseInt(sessionStorage.getItem('modulos_last_refresh') || '0');
    const agora = Date.now();
    const rawModulos = localStorage.getItem('modulos_ativos');
    const modulosParecemVazios = rawModulos === null || rawModulos === '[]' || rawModulos === '';
    if (!modulosParecemVazios && agora - lastRefresh < 30 * 1000) return;
    sessionStorage.setItem('modulos_last_refresh', String(agora));
    applyModulosFromServer();
  }, [location.pathname, applyModulosFromServer]);

  // ── Perfil do usuário logado ──
  const getPerfil = () =>
    String(localStorage.getItem('perfil') || '').toLowerCase().trim();
  const perfil = getPerfil();
  // ⚠️  PERFIS_MILITARES_SET importado de SidebarGuards.js
  //    Para alterar quem é 'disciplinar', edite SidebarGuards.js
  const isDisciplinar = PERFIS_MILITARES_SET.has(perfil);
  const isProfessor = perfil === 'professor';
  const isSecretario = perfil === 'secretario' || perfil === 'secretaria';
  const isSalaRecurso = PERFIS_SALA_RECURSO.has(perfil) || perfil === 'sala_recurso' || perfil === 'sala_de_recurso';

  // hasModulo: null = sem restrição = true; array = verifica se contém o módulo
  const hasModulo = (mod) => {
    // DISCIPLINAR: autônomo e padrão p/ escolas cívico-militares (CEO não configura).
    // Evita bloqueio em escolas recém-inseridas (ex: CEF113-CCMDF) que não possuem o módulo ativado no BD.
    if (isDisciplinar && mod?.startsWith('disciplinar')) return true;
    return _modulos === null || _modulos.includes(mod);
  };

  // Iniciando pelos 3 módulos solicitados
  const canConteudos = isScopeEscola && !isDisciplinar && !isProfessor && hasPerm('conteudos:ver');
  const canAvaliacoes = isScopeEscola && !isDisciplinar && !isProfessor && hasPerm('avaliacoes.visualizar');
  const canMonitoramento = isScopeEscola && !isDisciplinar && !isProfessor && hasPerm('monitoramento.visualizar');

  // Direção (Diretor) — Devices EDUCA-CAPTURE
  const canDirecaoDevices = isScopeEscola && !isDisciplinar && !isProfessor && hasPerm('capture_devices.gerenciar');

  // ⚠️  PERFIS_GOVERNANCA importado de SidebarGuards.js
  //    Inclui diretor_disciplinar (GOVERNANÇA v2) — NÃO remover
  const canGovernanca = isScopeEscola && !isProfessor && PERFIS_GOVERNANCA.includes(perfil);

  // Banco de Questões — restrito a Direção e Coordenação
  const canBancoQuestoes = isScopeEscola && !isDisciplinar && (perfil === 'diretor' || perfil === 'vice_diretor' || perfil === 'coordenador');

  // ── Governança: controle de acesso ao Gabarito ──
  const [avaliacaoGovConfig, setAvaliacaoGovConfig] = useState(null);

  useEffect(() => {
    if (!isScopeEscola || isDisciplinar) return;
    const escolaId = localStorage.getItem('escola_id');
    if (!escolaId) return;
    (async () => {
      try {
        const resp = await api.get('/api/governanca/avaliacao-config', {
          params: { escola_id: escolaId },
        });
        setAvaliacaoGovConfig(resp.data?.config || null);
      } catch {
        setAvaliacaoGovConfig(null);
      }
    })();
  }, []);

  const isDirecao = perfil === 'diretor' || perfil === 'vice_diretor';
  const isBoletimManualEnabled = avaliacaoGovConfig?.["escola.permitir_boletim_manual"] === "1";
  const canSeeBoletimManual = isBoletimManualEnabled || isDirecao;

  // Quem pode ver o módulo Gabarito?
  // - Diretor / vice_diretor / secretaria: SEMPRE
  // - Coordenador: se coordenador.acessa_gabarito === '1'
  // - Supervisor: se supervisor.acessa_gabarito === '1'
  const isCoord = perfil === 'coordenador';
  const isSuperv = perfil === 'supervisor';
  const canGabarito = (() => {
    if (isDisciplinar) return false;          // militar/comandante: sem acesso
    if (!isScopeEscola) return false;
    if (isSecretario) return false; // secretário: sem acesso ao Gabarito
    if (isProfessor) return true;              // professor: acesso limitado (Corrigir + Resultados)
    if (isCoord) return avaliacaoGovConfig?.['coordenador.acessa_gabarito'] === '1';
    if (isSuperv) return avaliacaoGovConfig?.['supervisor.acessa_gabarito'] === '1';
    return true; // diretor, vice_diretor, etc.
  })();

  // Governança: perfis com acesso administrativo completo ao Gabarito (Gerar + Corrigir Lote)
  const canGabaritoAdmin = canGabarito && !isProfessor && !isCoord;

  // ⚠️  PERFIS_SEM_AGENTE_EDUCA importado de SidebarGuards.js
  //    Usa diretor_disciplinar, NÃO 'militar' (GOVERNANÇA v2)
  //    Conector EDUCADF exclusivo de escolas públicas SEEDF (nunca exibe em rede privada ou outras redes)
  const isMilitar = PERFIS_SEM_AGENTE_EDUCA.has(perfil);
  const isRedeCompativelEducaDF =
    escolaOrigem !== 'particular' && (!tipoRede || tipoRede === 'PUBLICA_SEEDF');
  const canAgenteEduca = isScopeEscola && !isMilitar && isRedeCompativelEducaDF;


  // ─────────────────────────────────────────────────────────────
  // Abre automaticamente o grupo correto conforme a rota atual
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const p = location.pathname;
    if (p.startsWith('/secretaria')) {
      setOpenGroup('secretaria');
      if (!p.startsWith('/secretaria/horarios')) {
        setOpenBaseStandalone(true);
      }
    }
    else if (p.startsWith('/disciplinar') && !/^\/(disciplinar\/(regimentos|manual|suporte))/.test(p)) setOpenGroup('disciplinar');
    else if (p.startsWith('/pedagogico')) {
      setOpenGroup('pedagogico');
      // Auto-abrir submenu Correções se estiver em rota de correções
      if (p.startsWith('/pedagogico/correcoes')) setOpenCorrecoes(true);
      // (Gabarito migrado para menu unificado /gabarito)
    }
    else if (p.startsWith('/professores')) setOpenGroup('professores');
    else if (p.startsWith('/impressao')) setOpenGroup('impressao');
    else if (p.startsWith('/frequencia')) setOpenGroup('frequencia');
    else if (p.startsWith('/monitoramento')) setOpenGroup('monitoramento');
    else if (p.startsWith('/direcao')) setOpenGroup('direcao');
    else if (p.startsWith('/plataforma/mobile')) setOpenGroup('mobile');
    else if (p.startsWith('/plataforma')) {
      setOpenGroup('plataforma');
      if (p.startsWith('/plataforma/escolas') || p.startsWith('/plataforma/diretores')) setOpenEscolasSub(true);
      if (p.startsWith('/plataforma/regionais') || p.startsWith('/plataforma/chefes')) setOpenRegionaisSub(true);
    }
    else if (p.startsWith('/gabarito')) setOpenGroup('gabarito');
    else if (p.startsWith('/agente-educa')) setOpenGroup('agente-educa');
    else if (p.startsWith('/biblioteca')) setOpenGroup('biblioteca');
    else if (p.startsWith('/merenda')) setOpenGroup('merenda');
    else if (p.startsWith('/comunicacao')) setOpenGroup('comunicacao');
    else if (p.startsWith('/sala-recursos')) setOpenGroup('sala_recurso');
    else if (p.startsWith('/administrativo')) setOpenGroup('administrativo');
    else setOpenGroup(null);
  }, [location.pathname]);

  // ─────────────────────────────────────────────────────────────
  // Utilidades de estilização
  // ─────────────────────────────────────────────────────────────
  const isActive = (to, exact = false) =>
    exact ? location.pathname === to : location.pathname.startsWith(to);

  // Classe para links principais
  const getMainLinkClasses = (to) =>
    `flex items-center py-2 px-3 rounded hover:bg-blue-700 transition ${isActive(to) && to !== '/' ? 'text-green-400 font-bold bg-blue-700/50' : ''
    }`;

  // Classe para links de submenus (suporta match exato opcional)
  const getSubmenuLinkClasses = (to, exact = false) =>
    `flex items-center py-2 pl-6 pr-3 rounded hover:bg-blue-700 transition ${isActive(to, exact) ? 'text-green-400 font-bold bg-blue-700' : ''
    }`;

  // ─────────────────────────────────────────────────────────────
  // Renderização
  // ─────────────────────────────────────────────────────────────
  return (
    <aside className={`sidebar-aside ${isOpen ? 'sidebar-open' : ''}`}>
      <nav className="p-4">
        {/* Botão fechar — visível apenas em mobile */}
        <div className="sidebar-close-btn">
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg hover:bg-blue-700 flex items-center justify-center transition"
            title="Fechar menu"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
        {isScopePlataforma ? (
          <>
            {/* LINK: Plataforma - Dashboard */}
            <Link
              to="/plataforma/dashboard"
              className={getMainLinkClasses('/plataforma/dashboard')}
              style={{
                marginBottom: 4,
                background: isActive('/plataforma/dashboard')
                  ? 'linear-gradient(90deg, rgba(99,102,241,0.2), transparent)'
                  : undefined,
              }}
            >
              <HomeIcon className="h-5 w-5 mr-2" style={{ color: isActive('/plataforma/dashboard') ? '#818cf8' : undefined }} />
              <span className="flex-1 text-left" style={{ fontWeight: 700 }}>Dashboard</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #6366f1, #a855f7)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
              }}>CEO</span>
            </Link>

            {/* ─── GRUPO: Instituições (Escolas -> Diretores | Regionais -> Chefes) ─── */}
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 transition"
              onClick={() => setOpenGroup(openGroup === 'plataforma' ? null : 'plataforma')}
              type="button"
            >
              <HomeIcon className="h-5 w-5 mr-2" />
              <span className="flex-1 text-left font-semibold">Instituições</span>
              {openGroup === 'plataforma' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'plataforma' && (
              <ul className="ml-4 mb-2 space-y-1">
                {/* 1) Sub-menu ESCOLAS -> DIRETORES */}
                <li>
                  <div className="flex items-center">
                    <Link
                      to="/plataforma/escolas"
                      onClick={() => setOpenEscolasSub(true)}
                      className={`${getSubmenuLinkClasses('/plataforma/escolas', true)} flex-1`}
                    >
                      <HomeIcon className="h-5 w-5 mr-2" />
                      <span className="flex-1 text-left">Escolas</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setOpenEscolasSub(v => !v)}
                      className="p-1.5 rounded hover:bg-blue-700/70 transition text-blue-200"
                      title={openEscolasSub ? 'Recolher Diretores' : 'Expandir Diretores'}
                    >
                      {openEscolasSub ? (
                        <ChevronDownIcon className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRightIcon className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {openEscolasSub && (
                    <ul className="ml-6 mt-0.5 border-l border-blue-400/30 pl-2">
                      <li>
                        <Link
                          to="/plataforma/diretores"
                          className={getSubmenuLinkClasses('/plataforma/diretores', true)}
                        >
                          <UsersIcon className="h-4 w-4 mr-2" /> Diretores
                        </Link>
                      </li>
                    </ul>
                  )}
                </li>

                {/* 2) Menu único REGIONAIS (Cards das CREs + Tabela de Chefes de Setor na mesma página) */}
                <li>
                  <Link
                    to="/plataforma/regionais"
                    className={getSubmenuLinkClasses('/plataforma/regionais', true)}
                  >
                    <AcademicCapIcon className="h-5 w-5 mr-2" />
                    <span className="flex-1 text-left">Regionais</span>
                  </Link>
                </li>

                {/* 3) Menu CONTADORES / ESCRITÓRIOS (Acesso Multi-Unidade PDAF) */}
                <li>
                  <Link
                    to="/plataforma/contadores"
                    className={getSubmenuLinkClasses('/plataforma/contadores', true)}
                  >
                    <BanknotesIcon className="h-5 w-5 mr-2" />
                    <span className="flex-1 text-left">Contadores</span>
                  </Link>
                </li>
              </ul>
            )}

            {/* LINK: Plataforma - Módulos */}
            <Link
              to="/plataforma/modulos"
              className={getMainLinkClasses('/plataforma/modulos')}
              style={{
                marginTop: 4,
                background: isActive('/plataforma/modulos')
                  ? 'linear-gradient(90deg, rgba(16,185,129,0.15), transparent)'
                  : undefined,
              }}
            >
              <Cog6ToothIcon className="h-5 w-5 mr-2" style={{ color: isActive('/plataforma/modulos') ? '#34d399' : undefined }} />
              <span className="flex-1 text-left" style={{ fontWeight: 600 }}>Módulos</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #10b981, #059669)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
              }}>LIC</span>
            </Link>

            {/* LINK: Plataforma - Faturamento SaaS & Lote Fundador */}
            <Link
              to="/plataforma/faturamento"
              className={getMainLinkClasses('/plataforma/faturamento')}
              style={{
                marginTop: 4,
                background: isActive('/plataforma/faturamento')
                  ? 'linear-gradient(90deg, rgba(245,158,11,0.18), transparent)'
                  : undefined,
              }}
            >
              <BanknotesIcon className="h-5 w-5 mr-2" style={{ color: isActive('/plataforma/faturamento') ? '#fbbf24' : undefined }} />
              <span className="flex-1 text-left" style={{ fontWeight: 600 }}>Faturamento SaaS</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                color: '#0f172a',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
              }}>SAAS</span>
            </Link>

            {/* LINK: Plataforma - Usage Insights */}
            <Link
              to="/plataforma/usage"
              className={getMainLinkClasses('/plataforma/usage')}
              style={{
                marginTop: 4,
                background: isActive('/plataforma/usage')
                  ? 'linear-gradient(90deg, rgba(99,102,241,0.15), transparent)'
                  : undefined,
              }}
            >
              <ChartBarIcon className="h-5 w-5 mr-2" style={{ color: isActive('/plataforma/usage') ? '#a78bfa' : undefined }} />
              <span className="flex-1 text-left" style={{ fontWeight: 600 }}>Usage Insights</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #6366f1, #a855f7)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
              }}>NOVO</span>
            </Link>

            {/* ─── GRUPO: EDUCA MOBILE (submenus) ─── */}
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 transition"
              onClick={() => setOpenGroup(openGroup === 'mobile' ? null : 'mobile')}
              type="button"
              style={{
                marginTop: 4,
                background: (openGroup === 'mobile' || isActive('/plataforma/mobile'))
                  ? 'linear-gradient(90deg, rgba(2,132,199,0.18), transparent)'
                  : undefined,
              }}
            >
              <DevicePhoneMobileIcon className="h-5 w-5 mr-2" style={{ color: (openGroup === 'mobile' || isActive('/plataforma/mobile')) ? '#38bdf8' : undefined }} />
              <span className="flex-1 text-left" style={{ fontWeight: 600 }}>EDUCA MOBILE</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #0284c7, #38bdf8)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
                marginRight: 6,
              }}>APP</span>
              {openGroup === 'mobile' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'mobile' && (
              <ul className="ml-4 mb-2">
                <li>
                  <Link
                    to="/plataforma/mobile/responsaveis"
                    className={getSubmenuLinkClasses('/plataforma/mobile/responsaveis', true)}
                  >
                    <UserGroupIcon className="h-5 w-5 mr-2" /> Responsáveis
                  </Link>
                </li>
                <li>
                  <Link
                    to="/plataforma/mobile/estudantes"
                    className={getSubmenuLinkClasses('/plataforma/mobile/estudantes', true)}
                  >
                    <AcademicCapIcon className="h-5 w-5 mr-2" /> Estudantes
                  </Link>
                </li>
              </ul>
            )}

            {/* LINK: Plataforma - Auditoria RBAC */}
            <Link to="/plataforma/auditoria-rbac" className={getMainLinkClasses('/plataforma/auditoria-rbac')}>
              <ChartBarIcon className="h-5 w-5 mr-2" />
              Auditoria RBAC
            </Link>

            {/* LINK: Plataforma - Suporte Técnico (SAC) */}
            <Link
              to="/plataforma/suporte"
              className={getMainLinkClasses('/plataforma/suporte')}
              style={{
                marginTop: 4,
                background: isActive('/plataforma/suporte')
                  ? 'linear-gradient(90deg, rgba(99,102,241,0.15), transparent)'
                  : undefined,
              }}
            >
              <QuestionMarkCircleIcon className="h-5 w-5 mr-2" style={{ color: isActive('/plataforma/suporte') ? '#a78bfa' : undefined }} />
              <span className="flex-1 text-left" style={{ fontWeight: 600 }}>Suporte Técnico</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #6366f1, #a855f7)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
              }}>SAC</span>
            </Link>

            {/* LINK: Plataforma - Governança */}
            <Link
              to="/plataforma/governanca"
              className={getMainLinkClasses('/plataforma/governanca')}
              style={{
                marginTop: 4,
                background: isActive('/plataforma/governanca')
                  ? 'linear-gradient(90deg, rgba(99,102,241,0.15), transparent)'
                  : undefined,
              }}
            >
              <Cog6ToothIcon className="h-5 w-5 mr-2" style={{ color: isActive('/plataforma/governanca') ? '#a78bfa' : undefined }} />
              <span className="flex-1 text-left" style={{ fontWeight: 600 }}>Governança</span>
            </Link>

            {/* LINK: Plataforma - Banco Master */}
            <Link
              to="/plataforma/banco-master"
              className={getMainLinkClasses('/plataforma/banco-master')}
              style={{
                marginTop: 8,
                background: isActive('/plataforma/banco-master')
                  ? 'linear-gradient(90deg, rgba(124,58,237,0.25), transparent)'
                  : undefined,
                borderTop: '1px solid rgba(124,58,237,0.2)',
                paddingTop: 8,
              }}
            >
              <span className="h-5 w-5 mr-2 flex items-center justify-center" style={{ fontSize: '1rem' }}>⭐</span>
              <span className="flex-1 text-left" style={{ fontWeight: 700, color: isActive('/plataforma/banco-master') ? '#a78bfa' : undefined }}>Banco Master</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #7c3aed, #a855f7)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
              }}>PREMIUM</span>
            </Link>
          </>
        ) : isScopeCre ? (
          <>
            {/* ─── ESFERA CRE (Coordenação Regional de Ensino - SEEDF) ─── */}
            <div
              className="mb-3 px-3 py-2.5 rounded-xl border"
              style={{
                background: 'linear-gradient(135deg, rgba(124,58,237,0.28), rgba(67,56,202,0.18))',
                borderColor: 'rgba(196,181,253,0.28)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-violet-200">
                  {codigoCreSidebar || 'CRE • SEEDF'}
                </span>
                <span
                  style={{
                    fontSize: '0.52rem',
                    fontWeight: 800,
                    background: 'linear-gradient(135deg, #a855f7, #6366f1)',
                    color: '#fff',
                    padding: '1px 6px',
                    borderRadius: '8px',
                    letterSpacing: '0.5px',
                  }}
                >
                  REGIONAL
                </span>
              </div>
              <p className="text-[11px] text-blue-100/90 font-semibold mt-1 truncate">
                {localStorage.getItem('cargo_label') || 'Gestão Regional'}
              </p>
            </div>

            {/* 1) GABINETE REGIONAL */}
            {(_modulos === null || hasModulo('cre.gabinete')) && (
              <Link
                to="/cre/gabinete"
                className={getMainLinkClasses('/cre/gabinete')}
                style={{
                  marginBottom: 6,
                  background: isActive('/cre/gabinete')
                    ? 'linear-gradient(90deg, rgba(168,85,247,0.28), transparent)'
                    : undefined,
                }}
              >
                <BuildingLibraryIcon
                  className="h-5 w-5 mr-2"
                  style={{ color: isActive('/cre/gabinete') ? '#d8b4fe' : undefined }}
                />
                <span className="flex-1 text-left" style={{ fontWeight: 700 }}>
                  Gabinete Regional
                </span>
              </Link>
            )}

            {/* 2) UNIAG — Administração Geral & Prestação de Contas */}
            {(_modulos === null ? canCreUniag : hasModulo('cre.uniag')) && (
              <Link
                to="/cre/uniag"
                className={getMainLinkClasses('/cre/uniag')}
                style={{
                  marginBottom: 6,
                  background: isActive('/cre/uniag')
                    ? 'linear-gradient(90deg, rgba(168,85,247,0.28), transparent)'
                    : undefined,
                }}
              >
                <BanknotesIcon
                  className="h-5 w-5 mr-2"
                  style={{ color: isActive('/cre/uniag') ? '#d8b4fe' : undefined }}
                />
                <span className="flex-1 text-left" style={{ fontWeight: 700 }}>
                  UNIAG • Contas
                </span>
                <span
                  style={{
                    fontSize: '0.55rem',
                    fontWeight: 800,
                    background: 'linear-gradient(135deg, #a855f7, #7c3aed)',
                    color: '#fff',
                    padding: '2px 6px',
                    borderRadius: '8px',
                    letterSpacing: '0.5px',
                  }}
                >
                  PDAF
                </span>
              </Link>
            )}

            {/* 3) EQUIPE UNIAG — servidores e carteiras de escolas (exclusivo da Chefia) */}
            {canCreEquipeUniag && (_modulos === null || hasModulo('cre.uniag')) && (
              <Link
                to="/cre/uniag/equipe"
                className={getMainLinkClasses('/cre/uniag/equipe')}
                style={{
                  marginBottom: 6,
                  background: isActive('/cre/uniag/equipe')
                    ? 'linear-gradient(90deg, rgba(168,85,247,0.28), transparent)'
                    : undefined,
                }}
              >
                <UserGroupIcon
                  className="h-5 w-5 mr-2"
                  style={{ color: isActive('/cre/uniag/equipe') ? '#d8b4fe' : undefined }}
                />
                <span className="flex-1 text-left" style={{ fontWeight: 700 }}>
                  Equipe UNIAG
                </span>
              </Link>
            )}
          </>
        ) : isScopeContabilidade ? (
          <>
            {/* ─── ESFERA CONTABILIDADE MULTI-UNIDADE (PDAF: Escolas UExL + Regionais UExR) ─── */}
            <div
              className="mb-3 px-3 py-2.5 rounded-xl border"
              style={{
                background: 'linear-gradient(135deg, rgba(16,185,129,0.24), rgba(15,118,110,0.18))',
                borderColor: 'rgba(110,231,183,0.3)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-200 truncate">
                  {localStorage.getItem('nome_escritorio') || 'CONTABILIDADE'}
                </span>
                <span
                  style={{
                    fontSize: '0.52rem',
                    fontWeight: 800,
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    color: '#fff',
                    padding: '1px 6px',
                    borderRadius: '8px',
                    letterSpacing: '0.5px',
                  }}
                >
                  PDAF
                </span>
              </div>
              <p className="text-[11px] text-blue-100/90 font-semibold mt-1 truncate">
                {localStorage.getItem('cargo_label') || 'Contador(a) Multi-Unidade'}
              </p>
            </div>

            <Link
              to="/contabilidade/carteira"
              className={getMainLinkClasses('/contabilidade/carteira')}
              style={{
                marginBottom: 6,
                background: isActive('/contabilidade/carteira')
                  ? 'linear-gradient(90deg, rgba(16,185,129,0.25), transparent)'
                  : undefined,
              }}
            >
              <BuildingLibraryIcon
                className="h-5 w-5 mr-2"
                style={{ color: isActive('/contabilidade/carteira') ? '#6ee7b7' : undefined }}
              />
              <span className="flex-1 text-left" style={{ fontWeight: 700 }}>
                Carteira de Unidades
              </span>
            </Link>

            <Link
              to="/contabilidade/pdaf"
              className={getMainLinkClasses('/contabilidade/pdaf')}
              style={{
                marginBottom: 6,
                background: isActive('/contabilidade/pdaf')
                  ? 'linear-gradient(90deg, rgba(16,185,129,0.25), transparent)'
                  : undefined,
              }}
            >
              <BanknotesIcon
                className="h-5 w-5 mr-2"
                style={{ color: isActive('/contabilidade/pdaf') ? '#6ee7b7' : undefined }}
              />
              <span className="flex-1 text-left" style={{ fontWeight: 700 }}>
                Prestação PDAF
              </span>
            </Link>

            <Link
              to="/contabilidade/faturas"
              className={getMainLinkClasses('/contabilidade/faturas')}
              style={{
                marginBottom: 6,
                background: isActive('/contabilidade/faturas')
                  ? 'linear-gradient(90deg, rgba(245,158,11,0.24), transparent)'
                  : undefined,
              }}
            >
              <DocumentTextIcon
                className="h-5 w-5 mr-2"
                style={{ color: isActive('/contabilidade/faturas') ? '#fcd34d' : undefined }}
              />
              <span className="flex-1 text-left" style={{ fontWeight: 700 }}>
                Faturas & Planos
              </span>
            </Link>
          </>
        ) : isHorariosStandalone ? (
          <>
            {/* ─── ESFERA ISOLADA EDUCA HORÁRIOS (Nos moldes da Esfera Contabilidade) ─── */}
            <div
              className="mb-3 px-3 py-2.5 rounded-xl border"
              style={{
                background: 'linear-gradient(135deg, rgba(99,102,241,0.28), rgba(37,99,235,0.2))',
                borderColor: 'rgba(165,180,252,0.35)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-200 truncate">
                  {localStorage.getItem('nome_escola') || 'UNIDADE ESCOLAR'}
                </span>
                <span
                  style={{
                    fontSize: '0.52rem',
                    fontWeight: 800,
                    background: 'linear-gradient(135deg, #6366f1, #3b82f6)',
                    color: '#fff',
                    padding: '1px 6px',
                    borderRadius: '8px',
                    letterSpacing: '0.5px',
                  }}
                >
                  HORÁRIOS
                </span>
              </div>
              <p className="text-[11px] text-blue-100/90 font-semibold mt-1 truncate">
                Gestão Inteligente de Grades
              </p>
            </div>

            <Link
              to="/secretaria/horarios"
              className={getMainLinkClasses('/secretaria/horarios')}
              style={{
                marginBottom: 6,
                background: isActive('/secretaria/horarios')
                  ? 'linear-gradient(90deg, rgba(99,102,241,0.38), transparent)'
                  : 'rgba(255,255,255,0.07)',
              }}
            >
              <ClockIcon className="h-5 w-5 mr-2 text-cyan-300" />
              <span className="flex-1 text-left font-extrabold">Painel de Horários</span>
            </Link>

            <Link
              to="/horarios/setup"
              className={getMainLinkClasses('/horarios/setup')}
              style={{
                marginBottom: 6,
                background: isActive('/horarios/setup')
                  ? 'linear-gradient(90deg, rgba(245,158,11,0.25), transparent)'
                  : undefined,
              }}
            >
              <SparklesIcon className="h-5 w-5 mr-2 text-amber-300" />
              <span className="flex-1 text-left font-bold">Setup Rápido BNCC</span>
            </Link>

            <button
              type="button"
              onClick={() => setOpenBaseStandalone((v) => !v)}
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 transition"
              style={{
                marginBottom: 4,
                background: openBaseStandalone ? 'rgba(255,255,255,0.06)' : undefined,
              }}
            >
              <TableCellsIcon className="h-5 w-5 mr-2 text-blue-200" />
              <span className="flex-1 text-left font-semibold">Cadastros da Base</span>
              {openBaseStandalone ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openBaseStandalone && (
              <ul className="ml-2 mb-2 space-y-0.5">
                <li>
                  <Link to="/secretaria/etapas" className={getSubmenuLinkClasses('/secretaria/etapas')}>
                    <TableCellsIcon className="h-4 w-4 mr-2" />
                    <span className="flex-1 text-left text-sm">1. Etapas</span>
                  </Link>
                </li>
                <li>
                  <Link to="/secretaria/disciplinas" className={getSubmenuLinkClasses('/secretaria/disciplinas')}>
                    <BookOpenIcon className="h-4 w-4 mr-2" />
                    <span className="flex-1 text-left text-sm">2. Disciplinas</span>
                  </Link>
                </li>
                <li>
                  <Link to="/secretaria/turmas" className={getSubmenuLinkClasses('/secretaria/turmas')}>
                    <AcademicCapIcon className="h-4 w-4 mr-2" />
                    <span className="flex-1 text-left text-sm">3. Turmas & Eletivas</span>
                  </Link>
                </li>
                <li>
                  <Link to="/secretaria/cargas-horarias" className={getSubmenuLinkClasses('/secretaria/cargas-horarias')}>
                    <ClipboardDocumentListIcon className="h-4 w-4 mr-2" />
                    <span className="flex-1 text-left text-sm">4. Cargas Horárias</span>
                  </Link>
                </li>
                <li>
                  <Link to="/secretaria/professores" className={getSubmenuLinkClasses('/secretaria/professores')}>
                    <UsersIcon className="h-4 w-4 mr-2" />
                    <span className="flex-1 text-left text-sm">5. Professores & Vagas</span>
                  </Link>
                </li>
                <li>
                  <Link to="/secretaria/modulacao" className={getSubmenuLinkClasses('/secretaria/modulacao')}>
                    <WrenchIcon className="h-4 w-4 mr-2" />
                    <span className="flex-1 text-left text-sm">6. Modulação</span>
                  </Link>
                </li>
              </ul>
            )}

            <Link
              to="/horarios/assinatura"
              className={getMainLinkClasses('/horarios/assinatura')}
              style={{
                marginTop: 6,
                background: isActive('/horarios/assinatura')
                  ? 'linear-gradient(90deg, rgba(16,185,129,0.28), transparent)'
                  : undefined,
              }}
            >
              <BanknotesIcon className="h-5 w-5 mr-2 text-emerald-300" />
              <span className="flex-1 text-left font-bold">Assinatura & Faturas</span>
            </Link>
          </>
        ) : (
          <>
            {/* LINK: Home — módulo genérico universal: renderiza para TODOS os usuários sem restrição */}
            <Link to="/home" className={getMainLinkClasses('/home')}>
              <HomeIcon className="h-5 w-5 mr-2" />
              Home
            </Link>

            {/* LINK: Estudantes — só aparece se CEO configurou módulo 'estudantes' explicitamente */}
            {!isDisciplinar && !isProfessor && !isCoord && hasModulo('estudantes') && (
            <Link to="/alunos" className={getMainLinkClasses('/alunos')}>
              <UserGroupIcon className="h-5 w-5 mr-2" />
              Estudantes
            </Link>
            )}

            {/* GRUPO: Professores (fora de Secretaria) */}
            {isProfessor && hasModulo('professores') ? (
            /* ── Professor: mostra grupo Professores sempre aberto + Gabarito ── */
            <>
            {/* Título do grupo Professores (sem toggle, sempre aberto) */}
            <div
              className="flex items-center w-full py-2 px-3 rounded mt-2"
              style={{ background: 'rgba(255,255,255,0.05)' }}
            >
              <AcademicCapIcon className="h-5 w-5 mr-2" />
              <span className="flex-1 text-left font-semibold">Professores</span>
            </div>

            {/* Submenus sempre visíveis */}
            <ul className="ml-4 mb-2">
              {hasModulo('professores.planos') && (
              <li>
                <Link
                  to="/professores/planos"
                  className={getSubmenuLinkClasses('/professores/planos')}
                >
                  <PencilSquareIcon className="h-5 w-5 mr-2" /> Planos
                </Link>
              </li>
              )}
              {hasModulo('professores.avaliacoes') && (
              <li>
                <Link
                  to="/professores/avaliacoes"
                  className={getSubmenuLinkClasses('/professores/avaliacoes')}
                >
                  <TableCellsIcon className="h-5 w-5 mr-2" /> Avaliações
                </Link>
              </li>
              )}
              {(hasModulo('professores.chamada') || hasModulo('professores')) && (
              <li>
                <Link
                  to="/professores/chamada"
                  className={getSubmenuLinkClasses('/professores/chamada')}
                >
                  <CalendarDaysIcon className="h-5 w-5 mr-2" />
                  <span className="flex-1">Chamada</span>
                  <span style={{
                    fontSize: '0.5rem',
                    fontWeight: 800,
                    background: 'linear-gradient(135deg, #06b6d4, #3b82f6)',
                    color: '#fff',
                    padding: '1px 5px',
                    borderRadius: '6px',
                    letterSpacing: '0.5px',
                  }}>NOVO</span>
                </Link>
              </li>
              )}
              {(hasModulo('professores.horario') || hasModulo('professores')) && (
              <li>
                <Link
                  to="/professores/horario"
                  className={getSubmenuLinkClasses('/professores/horario')}
                >
                  <ClockIcon className="h-5 w-5 mr-2" />
                  <span className="flex-1">Meu Horário</span>
                  <span style={{
                    fontSize: '0.5rem',
                    fontWeight: 800,
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    color: '#fff',
                    padding: '1px 5px',
                    borderRadius: '6px',
                    letterSpacing: '0.5px',
                  }}>NOVO</span>
                </Link>
              </li>
              )}
              {hasModulo('professores.conteudos') && (
              <li>
                <Link
                  to="/professores/conteudos"
                  className={getSubmenuLinkClasses('/professores/conteudos')}
                >
                  <BookOpenIcon className="h-5 w-5 mr-2" /> Conteúdos
                </Link>
              </li>
              )}
              {hasModulo('professores.provas') && (
              <li>
                <Link
                  to="/professores/provas"
                  className={getSubmenuLinkClasses('/professores/provas')}
                >
                  <DocumentTextIcon className="h-5 w-5 mr-2" /> Provas
                </Link>
              </li>
              )}
              {canSeeBoletimManual && hasModulo('professores.boletim') && (
                <li>
                  <Link
                    to="/professores/boletim"
                    className={getSubmenuLinkClasses('/professores/boletim')}
                  >
                    <ClipboardDocumentListIcon className="h-5 w-5 mr-2" /> Boletim
                  </Link>
                </li>
              )}
              {hasModulo('professores.conselho') && (
              <li>
                <Link
                  to="/professores/conselho"
                  className={getSubmenuLinkClasses('/professores/conselho')}
                >
                  <CheckCircleIcon className="h-5 w-5 mr-2" /> Conselho de Classe
                </Link>
              </li>
              )}
              {hasModulo('professores.sala_recurso') && (
              <li>
                <Link
                  to="/professores/sala-recurso"
                  className={getSubmenuLinkClasses('/professores/sala-recurso')}
                >
                  <SparklesIcon className="h-5 w-5 mr-2" /> Sala de Recursos
                </Link>
              </li>
              )}
            </ul>

            </>
            ) : !isDisciplinar && !isCoord && hasModulo('professores') && (
            <>
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() => setOpenGroup(openGroup === 'professores' ? null : 'professores')}
              type="button"
            >
              <AcademicCapIcon className="h-5 w-5 mr-2" />
              <span className="flex-1 text-left">Professores</span>
              {openGroup === 'professores' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'professores' && (
              <ul className="ml-4 mb-2">
                {hasModulo('professores.planos') && (
                <li>
                  <Link
                    to="/professores/planos"
                    className={getSubmenuLinkClasses('/professores/planos')}
                  >
                    <PencilSquareIcon className="h-5 w-5 mr-2" /> Planos
                  </Link>
                </li>
                )}
                {hasModulo('professores.avaliacoes') && (
                <li>
                  <Link
                    to="/professores/avaliacoes"
                    className={getSubmenuLinkClasses('/professores/avaliacoes')}
                  >
                    <TableCellsIcon className="h-5 w-5 mr-2" /> Avaliações
                  </Link>
                </li>
                )}
                {(hasModulo('professores.chamada') || hasModulo('professores')) && (
                <li>
                  <Link
                    to="/professores/chamada"
                    className={getSubmenuLinkClasses('/professores/chamada')}
                  >
                    <CalendarDaysIcon className="h-5 w-5 mr-2" />
                    <span className="flex-1">Chamada</span>
                    <span style={{
                      fontSize: '0.5rem',
                      fontWeight: 800,
                      background: 'linear-gradient(135deg, #06b6d4, #3b82f6)',
                      color: '#fff',
                      padding: '1px 5px',
                      borderRadius: '6px',
                      letterSpacing: '0.5px',
                    }}>NOVO</span>
                  </Link>
                </li>
                )}
                {(hasModulo('professores.horario') || hasModulo('professores')) && (
                <li>
                  <Link
                    to="/professores/horario"
                    className={getSubmenuLinkClasses('/professores/horario')}
                  >
                    <ClockIcon className="h-5 w-5 mr-2" />
                    <span className="flex-1">Meu Horário</span>
                    <span style={{
                      fontSize: '0.5rem',
                      fontWeight: 800,
                      background: 'linear-gradient(135deg, #10b981, #059669)',
                      color: '#fff',
                      padding: '1px 5px',
                      borderRadius: '6px',
                      letterSpacing: '0.5px',
                    }}>NOVO</span>
                  </Link>
                </li>
                )}
                {hasModulo('professores.conteudos') && (
                <li>
                  <Link
                    to="/professores/conteudos"
                    className={getSubmenuLinkClasses('/professores/conteudos')}
                  >
                    <BookOpenIcon className="h-5 w-5 mr-2" /> Conteúdos
                  </Link>
                </li>
                )}
                {hasModulo('professores.provas') && (
                <li>
                  <Link
                    to="/professores/provas"
                    className={getSubmenuLinkClasses('/professores/provas')}
                  >
                    <DocumentTextIcon className="h-5 w-5 mr-2" /> Provas
                  </Link>
                </li>
                )}
                {canSeeBoletimManual && hasModulo('professores.boletim') && (
                  <li>
                    <Link
                      to="/professores/boletim"
                      className={getSubmenuLinkClasses('/professores/boletim')}
                    >
                      <ClipboardDocumentListIcon className="h-5 w-5 mr-2" /> Boletim
                    </Link>
                  </li>
                )}
                {hasModulo('professores.conselho') && (
                <li>
                  <Link
                    to="/professores/conselho"
                    className={getSubmenuLinkClasses('/professores/conselho')}
                  >
                    <CheckCircleIcon className="h-5 w-5 mr-2" /> Conselho de Classe
                  </Link>
                </li>
                )}
                {hasModulo('professores.sala_recurso') && (
                <li>
                  <Link
                    to="/professores/sala-recurso"
                    className={getSubmenuLinkClasses('/professores/sala-recurso')}
                  >
                    <SparklesIcon className="h-5 w-5 mr-2" /> Sala de Recursos
                  </Link>
                </li>
                )}
              </ul>
            )}
            </>
            )}

            {/* ─── FREQUÊNCIA (professor): sempre aberto, só Frequência + Atestados ─── */}
            {isProfessor && hasModulo('frequencia') && hasModulo('frequencia.atestados') && (
              <>
                <div
                  className="flex items-center w-full py-2 px-3 rounded mt-2"
                  style={{ background: 'rgba(255,255,255,0.05)' }}
                >
                  <ClipboardDocumentListIcon className="h-5 w-5 mr-2" style={{ color: '#10b981' }} />
                  <span className="flex-1 text-left font-semibold">Frequência</span>
                </div>
                <ul className="ml-4 mb-2">
                  {hasModulo('frequencia.atestados') && (
                  <li>
                    <Link
                      to="/frequencia/atestados"
                      className={getSubmenuLinkClasses('/frequencia/atestados')}
                    >
                      <DocumentTextIcon className="h-5 w-5 mr-2" /> Atestados
                    </Link>
                  </li>
                  )}
                </ul>
              </>
            )}

            {/* LINK: Banco de Questões — restrito a Direção e Coordenação */}
            {canBancoQuestoes && hasModulo('questoes') && (
            <Link
              to="/questoes"
              className={getMainLinkClasses('/questoes')}
              style={{
                background: isActive('/questoes')
                  ? 'linear-gradient(90deg, rgba(14,116,144,0.2), transparent)'
                  : undefined,
              }}
            >
              <BookOpenIcon className="h-5 w-5 mr-2" style={{ color: isActive('/questoes') ? '#06b6d4' : undefined }} />
              <span className="flex-1 text-left">Banco de Questões</span>
              <span style={{
                fontSize: '0.52rem', fontWeight: 800,
                background: 'linear-gradient(135deg, #0e7490, #1d4ed8)',
                color: '#fff', padding: '2px 5px', borderRadius: '6px',
                letterSpacing: '0.4px',
              }}>NOVO</span>
            </Link>
            )}

            {/* LINK: Ferramentas */}
            {!isDisciplinar && !isProfessor && !isCoord && hasModulo('ferramentas') && (
            <Link to="/ferramentas" className={getMainLinkClasses('/ferramentas')}>
              <WrenchIcon className="h-5 w-5 mr-2" />
              Ferramentas
            </Link>
            )}

            {/* ────────────────────────────────
                GRUPO: BIBLIOTECA
                Acesso: direção, coordenação, supervisão, sala recurso
                Restrito: professor, militar/disciplinar, coordenador de turma
            ──────────────────────────────── */}
            {isScopeEscola && !isDisciplinar && !isProfessor && !isCoord && hasModulo('biblioteca') && (
            <>
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() => setOpenGroup(openGroup === 'biblioteca' ? null : 'biblioteca')}
              type="button"
              style={{
                background: openGroup === 'biblioteca'
                  ? 'linear-gradient(90deg, rgba(16,185,129,0.18), transparent)'
                  : undefined,
              }}
            >
              <BookOpenIcon className="h-5 w-5 mr-2" style={{ color: openGroup === 'biblioteca' ? '#34d399' : undefined }} />
              <span className="flex-1 text-left" style={{ fontWeight: 700 }}>Biblioteca</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #10b981, #059669)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
                marginRight: 4,
              }}>NOVO</span>
              {openGroup === 'biblioteca' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'biblioteca' && (
              <ul className="ml-4 mb-2">
                {hasModulo('biblioteca.acervo') && (
                <li>
                  <Link
                    to="/biblioteca/acervo"
                    className={getSubmenuLinkClasses('/biblioteca/acervo')}
                    style={{
                      background: isActive('/biblioteca/acervo')
                        ? 'linear-gradient(90deg, rgba(16,185,129,0.18), transparent)'
                        : undefined,
                    }}
                  >
                    <BookOpenIcon className="h-5 w-5 mr-2" style={{ color: isActive('/biblioteca/acervo') ? '#34d399' : undefined }} />
                    <span className="flex-1">Acervo</span>
                  </Link>
                </li>
                )}
                {hasModulo('biblioteca.emprestimos') && (
                <li>
                  <Link
                    to="/biblioteca/emprestimos"
                    className={getSubmenuLinkClasses('/biblioteca/emprestimos')}
                    style={{
                      background: isActive('/biblioteca/emprestimos')
                        ? 'linear-gradient(90deg, rgba(59,130,246,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <ClipboardDocumentListIcon className="h-5 w-5 mr-2" style={{ color: isActive('/biblioteca/emprestimos') ? '#60a5fa' : undefined }} />
                    <span className="flex-1">Empréstimos</span>
                  </Link>
                </li>
                )}
                {hasModulo('biblioteca.alunos') && (
                <li>
                  <Link
                    to="/biblioteca/alunos"
                    className={getSubmenuLinkClasses('/biblioteca/alunos')}
                    style={{
                      background: isActive('/biblioteca/alunos')
                        ? 'linear-gradient(90deg, rgba(139,92,246,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <UsersIcon className="h-5 w-5 mr-2" style={{ color: isActive('/biblioteca/alunos') ? '#a78bfa' : undefined }} />
                    <span className="flex-1">Alunos Leitores</span>
                  </Link>
                </li>
                )}
                {hasModulo('biblioteca.leitor_destaque') && (
                <li>
                  <Link
                    to="/biblioteca/leitor-destaque"
                    className={getSubmenuLinkClasses('/biblioteca/leitor-destaque')}
                    style={{
                      background: isActive('/biblioteca/leitor-destaque')
                        ? 'linear-gradient(90deg, rgba(245,158,11,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <span className="mr-2 text-base" style={{ lineHeight: 1 }}>⭐</span>
                    <span className="flex-1" style={{ color: isActive('/biblioteca/leitor-destaque') ? '#fbbf24' : undefined }}>Leitor Destaque</span>
                  </Link>
                </li>
                )}
                {hasModulo('biblioteca.concurso') && (
                <li>
                  <Link
                    to="/biblioteca/concurso"
                    className={getSubmenuLinkClasses('/biblioteca/concurso')}
                    style={{
                      background: isActive('/biblioteca/concurso')
                        ? 'linear-gradient(90deg, rgba(20,184,166,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <ChartBarIcon className="h-5 w-5 mr-2" style={{ color: isActive('/biblioteca/concurso') ? '#2dd4bf' : undefined }} />
                    <span className="flex-1">Ranking & Concurso</span>
                  </Link>
                </li>
                )}
                {hasModulo('biblioteca.leitor_destaque') && (
                <li>
                  <Link
                    to="/biblioteca/resenhas-config"
                    className={getSubmenuLinkClasses('/biblioteca/resenhas-config')}
                    style={{
                      background: isActive('/biblioteca/resenhas-config')
                        ? 'linear-gradient(90deg, rgba(59,130,246,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <span className="mr-2 text-base" style={{ lineHeight: 1 }}>📝</span>
                    <span className="flex-1" style={{ color: isActive('/biblioteca/resenhas-config') ? '#3b82f6' : undefined }}>Banco de Perguntas</span>
                  </Link>
                </li>
                )}
                {hasModulo('biblioteca.metadados') && (
                <li>
                  <Link
                    to="/biblioteca/metadados"
                    className={getSubmenuLinkClasses('/biblioteca/metadados')}
                    style={{
                      background: isActive('/biblioteca/metadados')
                        ? 'linear-gradient(90deg, rgba(100,116,139,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <TableCellsIcon className="h-5 w-5 mr-2" style={{ color: isActive('/biblioteca/metadados') ? '#94a3b8' : undefined }} />
                    <span className="flex-1">Painel / Metadados</span>
                  </Link>
                </li>
                )}
              </ul>
            )}
            </>
            )}
          </>
        )}

        {!isHorariosStandalone && (
          <>
        {/* ═══════════════════════════════
            MÓDULO GABARITO UNIFICADO
            Professor/Coord: Corrigir + Resultados
            Direção/Supervisor: TODAS as etapas
            Secretário/Militar: sem acesso
        ═══════════════════════════════ */}
        {canGabarito && hasModulo('gabarito') && (
          <>
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() => setOpenGroup(openGroup === 'gabarito' ? null : 'gabarito')}
              type="button"
              style={{
                background: openGroup === 'gabarito'
                  ? 'linear-gradient(90deg, rgba(6,182,212,0.15), transparent)'
                  : undefined,
              }}
            >
              <CheckCircleIcon className="h-5 w-5 mr-2" style={{ color: openGroup === 'gabarito' ? '#22d3ee' : undefined }} />
              <span className="flex-1 text-left" style={{ fontWeight: 700 }}>Gabarito</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #06b6d4, #8b5cf6)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
                marginRight: 4,
              }}>NOVO</span>
              {openGroup === 'gabarito' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'gabarito' && (
              <ul className="ml-4 mb-2">
                {/* Gerar / Imprimir — somente direção/supervisor */}
                {canGabaritoAdmin && hasModulo('gabarito.gerar') && (
                <li>
                  <Link
                    to="/gabarito/gerar"
                    className={getSubmenuLinkClasses('/gabarito/gerar')}
                  >
                    <PrinterIcon className="h-5 w-5 mr-2" /> Gerar / Imprimir
                  </Link>
                </li>
                )}
                {canGabaritoAdmin && hasModulo('gabarito.gerar') && (
                <li>
                  <Link
                    to="/gabarito/capas"
                    className={getSubmenuLinkClasses('/gabarito/capas')}
                  >
                    <DocumentTextIcon className="h-5 w-5 mr-2" /> Capas de Provas
                  </Link>
                </li>
                )}
                {/* Corrigir Lote — somente direção/supervisor */}
                {canGabaritoAdmin && hasModulo('gabarito.corrigir_lote') && (
                <li>
                  <Link
                    to="/gabarito/corrigir-lote"
                    className={getSubmenuLinkClasses('/gabarito/corrigir-lote')}
                  >
                    <ClipboardDocumentListIcon className="h-5 w-5 mr-2" /> Corrigir Lote
                  </Link>
                </li>
                )}
                {/* Corrigir — todos com canGabarito */}
                {hasModulo('gabarito.corrigir') && (
                <li>
                  <Link
                    to="/gabarito/corrigir"
                    className={getSubmenuLinkClasses('/gabarito/corrigir', true)}
                  >
                    <CheckCircleIcon className="h-5 w-5 mr-2" /> Corrigir
                  </Link>
                </li>
                )}
                {/* Resultados — todos com canGabarito */}
                {hasModulo('gabarito.resultados') && (
                <li>
                  <Link
                    to="/gabarito/resultados"
                    className={getSubmenuLinkClasses('/gabarito/resultados')}
                  >
                    <ChartBarIcon className="h-5 w-5 mr-2" /> Resultados
                  </Link>
                </li>
                )}
              </ul>
            )}
          </>
        )}

        {/* ───────────────────────────────
            GRUPO: Direção (Diretor)
            (Dispositivos EDUCA-CAPTURE)
        ─────────────────────────────── */}
        {(canDirecaoDevices || canGovernanca) && hasModulo('direcao') && (
          <>
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() =>
                setOpenGroup(openGroup === 'direcao' ? null : 'direcao')
              }
              type="button"
            >
              <ClipboardDocumentListIcon className="h-5 w-5 mr-2" />
              <span className="flex-1 text-left">Direção</span>
              {openGroup === 'direcao' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'direcao' && (
              <ul className="ml-4 mb-2">
                {hasModulo('direcao.educa_capture') && (
                <li>
                  <Link
                    to="/direcao/diretor"
                    className={getSubmenuLinkClasses('/direcao/diretor', true)}
                  >
                    <ClipboardDocumentListIcon className="h-5 w-5 mr-2" /> Educa-Capture
                  </Link>
                </li>
                )}
                {hasModulo('direcao.responsaveis') && (
                <li>
                  <Link
                    to="/direcao/responsaveis"
                    className={getSubmenuLinkClasses('/direcao/responsaveis', true)}
                  >
                    <UserGroupIcon className="h-5 w-5 mr-2" /> Responsáveis
                  </Link>
                </li>
                )}
                {hasModulo('direcao.cadastro') && (
                <li>
                  <Link
                    to="/direcao/cadastro"
                    className={getSubmenuLinkClasses('/direcao/cadastro', true)}
                  >
                    <UsersIcon className="h-5 w-5 mr-2" /> Cadastro
                  </Link>
                </li>
                )}
                {canGovernanca && hasModulo('direcao.governanca') && (
                <li>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setOpenGroup('direcao');
                      navigate('/direcao/governanca');
                    }}
                    className={getSubmenuLinkClasses('/direcao/governanca', true)}
                    style={{
                      background: isActive('/direcao/governanca', true)
                        ? 'linear-gradient(90deg, rgba(99,102,241,0.18), transparent)'
                        : undefined,
                      width: '100%',
                      border: 'none',
                      color: 'inherit',
                      font: 'inherit',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <Cog6ToothIcon className="h-5 w-5 mr-2" style={{ color: isActive('/direcao/governanca', true) ? '#a78bfa' : undefined }} /> Governança
                  </button>
                </li>
                )}
              </ul>
            )}
          </>
        )}

        {/* ───────────────────────────────
            GRUPO: Monitoramento
            (Painel + Visitantes: Registrar / Histórico)
        ─────────────────────────────── */}
        {canMonitoramento && hasModulo('monitoramento') && (
          <>
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() =>
                setOpenGroup(openGroup === 'monitoramento' ? null : 'monitoramento')
              }
              type="button"
            >
              <UserGroupIcon className="h-5 w-5 mr-2" />
              <span className="flex-1 text-left">Monitoramento</span>
              {openGroup === 'monitoramento' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'monitoramento' && (
              <ul className="ml-4 mb-2">
                {hasModulo('monitoramento.painel') && (
                <li>
                  {/* Match EXATO para não ficar ativo em /monitoramento/visitantes/... */}
                  <Link
                    to="/monitoramento"
                    className={getSubmenuLinkClasses('/monitoramento', true)}
                  >
                    <UserGroupIcon className="h-5 w-5 mr-2" /> Painel ao vivo
                  </Link>
                </li>
                )}

                <li>
                  <Link
                    to="/monitoramento/visitantes/registrar"
                    className={getSubmenuLinkClasses('/monitoramento/visitantes/registrar')}
                  >
                    <PencilSquareIcon className="h-5 w-5 mr-2" /> Visitantes — Registrar
                  </Link>
                </li>
                <li>
                  <Link
                    to="/monitoramento/visitantes/historico"
                    className={getSubmenuLinkClasses('/monitoramento/visitantes/historico')}
                  >
                    <ClockIcon className="h-5 w-5 mr-2" /> Visitantes — Histórico
                  </Link>
                </li>
                {hasModulo('monitoramento.embeddings') && (
                <li>
                  <Link
                    to="/monitoramento/embeddings"
                    className={getSubmenuLinkClasses('/monitoramento/embeddings')}
                  >
                    <ChartBarIcon className="h-5 w-5 mr-2" /> Embeddings — Gerar
                  </Link>
                </li>
                )}
              </ul>
            )}
          </>
        )}







        {/* DISCIPLINAR — REGRA DE OURO: apenas perfis militares (disciplinar / diretor_disciplinar) */}
        {isScopeEscola && isDisciplinar && hasModulo('disciplinar') && (
          <>
            {/* ───────────────────────────────
                GRUPO: Disciplinar
            ─────────────────────────────── */}
            {/* ── Disciplinar/Militar: submenus sempre visíveis ── */}
            <div
              className="flex items-center w-full py-2 px-3 rounded mt-6"
              style={{ background: 'rgba(255,255,255,0.05)' }}
            >
              <ClipboardDocumentListIcon className="h-5 w-5 mr-2" />
              <span className="flex-1 text-left font-semibold">Disciplinar</span>
            </div>

            <ul className="ml-4 mb-2">
                {hasModulo('disciplinar.alunos') && (
                <li>
                  <Link
                    to="/disciplinar/alunos"
                    className={getSubmenuLinkClasses('/disciplinar/alunos')}
                  >
                    <UsersIcon className="h-5 w-5 mr-2" /> Alunos
                  </Link>
                </li>
                )}
                {hasModulo('disciplinar.responsaveis') && (
                <li>
                  <Link
                    to="/disciplinar/responsaveis"
                    className={getSubmenuLinkClasses('/disciplinar/responsaveis')}
                  >
                    <UserGroupIcon className="h-5 w-5 mr-2" /> Responsáveis
                  </Link>
                </li>
                )}
                {PERFIS_GESTAO_EQUIPE.has(perfil) && (
                <li>
                  <Link
                    to="/disciplinar/equipe"
                    className={getSubmenuLinkClasses('/disciplinar/equipe')}
                  >
                    <UsersIcon className="h-5 w-5 mr-2" /> Gestão de Equipe
                  </Link>
                </li>
                )}
                {hasModulo('disciplinar.fo_coletivo') && (
                <li>
                  <Link
                    to="/disciplinar/fo-coletivo"
                    className={getSubmenuLinkClasses('/disciplinar/fo-coletivo')}
                    style={{
                      background: isActive('/disciplinar/fo-coletivo')
                        ? 'linear-gradient(90deg, rgba(239,68,68,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <BoltIcon className="h-5 w-5 mr-2" style={{ color: isActive('/disciplinar/fo-coletivo') ? '#f87171' : undefined }} />
                    <span className="flex-1">F.O. Coletivo</span>
                  </Link>
                </li>
                )}
                {hasModulo('disciplinar.historico') && (
                <li>
                  <Link
                    to="/disciplinar/historico"
                    className={getSubmenuLinkClasses('/disciplinar/historico')}
                    style={{
                      background: isActive('/disciplinar/historico')
                        ? 'linear-gradient(90deg, rgba(245,158,11,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <ClockIcon className="h-5 w-5 mr-2" style={{ color: isActive('/disciplinar/historico') ? '#f59e0b' : undefined }} />
                    <span className="flex-1">Histórico</span>
                  </Link>
                </li>
                )}
                {hasModulo('disciplinar.atas') && (
                <li>
                  <Link
                    to="/disciplinar/atas"
                    className={getSubmenuLinkClasses('/disciplinar/atas')}
                    style={{
                      background: isActive('/disciplinar/atas')
                        ? 'linear-gradient(90deg, rgba(30,58,138,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <DocumentTextIcon className="h-5 w-5 mr-2" style={{ color: isActive('/disciplinar/atas') ? '#1e3a8a' : undefined }} />
                    <span className="flex-1">Atas</span>
                  </Link>
                </li>
                )}
                {hasModulo('disciplinar.liberacao') && (
                <li>
                  <Link
                    to="/disciplinar/liberacao"
                    className={getSubmenuLinkClasses('/disciplinar/liberacao')}
                    style={{
                      background: isActive('/disciplinar/liberacao')
                        ? 'linear-gradient(90deg, rgba(5,150,105,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <CheckCircleIcon className="h-5 w-5 mr-2" style={{ color: isActive('/disciplinar/liberacao') ? '#059669' : undefined }} />
                    <span className="flex-1">Liberação</span>
                  </Link>
                </li>
                )}
                {hasModulo('disciplinar.metadados') && (
                <li>
                  <Link
                    to="/disciplinar/metadados"
                    className={getSubmenuLinkClasses('/disciplinar/metadados')}
                  >
                    <TableCellsIcon className="h-5 w-5 mr-2" /> Metadados
                  </Link>
                </li>
                )}
                {/* APH-CBMDF — autônomo, sem guard hasModulo (DISCIPLINAR sempre é padrão) */}
                <li>
                  <Link
                    to="/disciplinar/aph-cbmdf"
                    className={getSubmenuLinkClasses('/disciplinar/aph-cbmdf')}
                    style={{
                      background: isActive('/disciplinar/aph-cbmdf')
                        ? 'linear-gradient(90deg, rgba(220,38,38,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <DocumentTextIcon className="h-5 w-5 mr-2"
                      style={{ color: isActive('/disciplinar/aph-cbmdf') ? '#dc2626' : undefined }} />
                    <span className="flex-1">Certificado APH</span>
                  </Link>
                </li>
                <li>
                  <Link
                    to="/disciplinar/aph"
                    className={getSubmenuLinkClasses('/disciplinar/aph', true)}
                    style={{
                      background: isActive('/disciplinar/aph', true)
                        ? 'linear-gradient(90deg, rgba(220,38,38,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <PlusCircleIcon className="h-5 w-5 mr-2 flex-shrink-0"
                      style={{ color: isActive('/disciplinar/aph', true) ? '#dc2626' : undefined }} />
                    <span className="flex-1">APH</span>
                    <span className="ml-2 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded animate-pulse shadow-sm border border-red-400/50">
                      NOVO
                    </span>
                  </Link>
                </li>
              </ul>
          </>
        )}
        {/* Regimentos, Manual e Suporte — também exclusivos de perfis militares */}
        {isScopeEscola && isDisciplinar && (
          <>
            {hasModulo('disciplinar.regimentos') && (
            <Link
              to="/disciplinar/regimentos"
              className={getMainLinkClasses('/disciplinar/regimentos')}
              style={{ marginTop: 8 }}
            >
              <DocumentTextIcon className="h-5 w-5 mr-2" /> Regimentos
            </Link>
            )}

            {hasModulo('disciplinar.manual') && (
            <Link
              to="/disciplinar/manual"
              className={getMainLinkClasses('/disciplinar/manual')}
            >
              <BookOpenIcon className="h-5 w-5 mr-2" /> Manual
            </Link>
            )}

            <Link
              to="/disciplinar/suporte"
              className={getMainLinkClasses('/disciplinar/suporte')}
            >
              <QuestionMarkCircleIcon className="h-5 w-5 mr-2" /> Suporte
            </Link>
          </>
        )}

        {canAgenteEduca && hasModulo('agente_educa') && (
          <>
            {/* ───────────────────────────────
                GRUPO: Agente EDUCA
            ─────────────────────────────── */}
                <button
                  className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-6 transition"
                  onClick={() => setOpenGroup(openGroup === 'agente-educa' ? null : 'agente-educa')}
                  type="button"
                  style={{
                    background: openGroup === 'agente-educa'
                      ? 'linear-gradient(90deg, rgba(234,179,8,0.15), transparent)'
                      : undefined,
                  }}
                >
                  <BoltIcon className="h-5 w-5 mr-2" style={{ color: openGroup === 'agente-educa' ? '#eab308' : undefined }} />
                  <span className="flex-1 text-left font-bold">Agente EDUCA</span>
                  {openGroup === 'agente-educa' ? (
                    <ChevronDownIcon className="h-4 w-4" />
                  ) : (
                    <ChevronRightIcon className="h-4 w-4" />
                  )}
                </button>

                {openGroup === 'agente-educa' && (
                  <ul className="ml-4 mb-2">
                    {hasModulo('agente_educa.credenciais') && (
                    <li>
                      <Link
                        to="/agente-educa/credenciais"
                        className={getSubmenuLinkClasses('/agente-educa/credenciais')}
                      >
                        <Cog6ToothIcon className="h-5 w-5 mr-2" /> Credenciais
                        <span style={{
                          marginLeft: 6, fontSize: '0.52rem', fontWeight: 800,
                          background: 'linear-gradient(135deg,#475569,#64748b)',
                          color: '#fff', padding: '1px 5px', borderRadius: 6,
                          letterSpacing: '0.4px', whiteSpace: 'nowrap',
                        }}>ETAPA 0</span>
                      </Link>
                    </li>
                    )}
                    {hasModulo('agente_educa.planos') && (
                    <li>
                      <Link
                        to="/agente-educa/planos"
                        className={getSubmenuLinkClasses('/agente-educa/planos')}
                      >
                        <ClipboardDocumentListIcon className="h-5 w-5 mr-2" />
                        Planos
                        <span style={{
                          marginLeft: 6, fontSize: '0.52rem', fontWeight: 800,
                          background: 'linear-gradient(135deg,#6366f1,#8b5cf6)',
                          color: '#fff', padding: '1px 5px', borderRadius: 6,
                          letterSpacing: '0.4px',
                        }}>ETAPA 1</span>
                      </Link>
                    </li>
                    )}
                    {hasModulo('agente_educa.notas') && (
                    <li>
                      <Link
                        to="/agente-educa/notas"
                        className={getSubmenuLinkClasses('/agente-educa/notas')}
                      >
                        <ChartBarIcon className="h-5 w-5 mr-2" />
                        Notas
                        <span style={{
                          marginLeft: 6, fontSize: '0.52rem', fontWeight: 800,
                          background: 'linear-gradient(135deg,#10b981,#0891b2)',
                          color: '#fff', padding: '1px 5px', borderRadius: 6,
                          letterSpacing: '0.4px',
                        }}>ETAPA 2</span>
                      </Link>
                    </li>
                    )}
                  </ul>
                )}
          </>
        )}

        {/* ─── GRUPO: Secretaria (Professor e Militar NÃO têm acesso; exclusivo do escopo Escola) ─── */}
        {isScopeEscola && !isDisciplinar && !isProfessor && hasModulo('secretaria') && (
          <>
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-6 transition"
              onClick={() => setOpenGroup(openGroup === 'secretaria' ? null : 'secretaria')}
              type="button"
            >
              <PencilSquareIcon className="h-5 w-5 mr-2" />
              <span className="flex-1 text-left">Secretaria</span>
              {openGroup === 'secretaria' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>













            {openGroup === 'secretaria' && (
              <ul className="ml-4 mb-2">
                {hasModulo('secretaria.matriculas') && (
                <li>
                  <Link
                    to="/secretaria/matriculas"
                    className={getSubmenuLinkClasses('/secretaria/matriculas')}
                  >
                    <ClipboardDocumentListIcon className="h-5 w-5 mr-2" /> Matrículas
                  </Link>
                </li>
                )}

                {hasModulo('secretaria.alunos') && (
                <li>
                  <Link
                    to="/secretaria/alunos"
                    className={getSubmenuLinkClasses('/secretaria/alunos')}
                  >
                    <UsersIcon className="h-5 w-5 mr-2" /> Alunos
                  </Link>
                </li>
                )}

                {hasModulo('secretaria.responsaveis') && (
                <li>
                  <Link
                    to="/secretaria/responsaveis"
                    className={getSubmenuLinkClasses('/secretaria/responsaveis')}
                  >
                    <UserGroupIcon className="h-5 w-5 mr-2" /> Responsáveis
                  </Link>
                </li>
                )}

                {hasModulo('secretaria.cargas_horarias') && (
                <li>
                  <Link
                    to="/secretaria/cargas-horarias"
                    className={getSubmenuLinkClasses('/secretaria/cargas-horarias')}
                  >
                    <ClockIcon className="h-5 w-5 mr-2" /> Cargas Horárias
                  </Link>
                </li>
                )}

                {hasModulo('secretaria.disciplinas') && (
                <li>
                  <Link
                    to="/secretaria/disciplinas"
                    className={getSubmenuLinkClasses('/secretaria/disciplinas')}
                  >
                    <BookOpenIcon className="h-5 w-5 mr-2" /> Disciplinas
                  </Link>
                </li>
                )}

                {hasModulo('secretaria.modulacao') && (
                <li>
                  <Link
                    to="/secretaria/modulacao"
                    className={getSubmenuLinkClasses('/secretaria/modulacao')}
                  >
                    <ClockIcon className="h-5 w-5 mr-2" /> Modulação
                  </Link>
                </li>
                )}

                {hasModulo('secretaria.horarios') && (
                <li>
                  <Link
                    to="/secretaria/horarios"
                    className={getSubmenuLinkClasses('/secretaria/horarios')}
                  >
                    <ClockIcon className="h-5 w-5 mr-2" /> Horários
                  </Link>
                </li>
                )}

                {hasModulo('secretaria.professores') && (
                <li>
                  <Link
                    to="/secretaria/professores"
                    className={getSubmenuLinkClasses('/secretaria/professores')}
                  >
                    <UsersIcon className="h-5 w-5 mr-2" /> Professores
                  </Link>
                </li>
                )}

                {hasModulo('secretaria.turmas') && (
                <li>
                  <Link
                    to="/secretaria/turmas"
                    className={getSubmenuLinkClasses('/secretaria/turmas')}
                  >
                    <AcademicCapIcon className="h-5 w-5 mr-2" /> Turmas
                  </Link>
                </li>
                )}

                {hasModulo('secretaria.etapas') && (
                <li>
                  <Link
                    to="/secretaria/etapas"
                    className={getSubmenuLinkClasses('/secretaria/etapas')}
                  >
                    <TableCellsIcon className="h-5 w-5 mr-2" /> Etapas
                  </Link>
                </li>
                )}

                {hasModulo('secretaria.conflitos_notas') && (
                <li>
                  <Link
                    to="/secretaria/conflitos-notas"
                    className={getSubmenuLinkClasses('/secretaria/conflitos-notas')}
                  >
                    <CheckCircleIcon className="h-5 w-5 mr-2" /> Conflitos de Notas
                  </Link>
                </li>
                )}

                {/* NOVO SUBMENU: Boletim */}
                {hasModulo('secretaria.boletim') && (
                <li>
                  <Link
                    to="/secretaria/boletim"
                    className={getSubmenuLinkClasses('/secretaria/boletim')}
                  >
                    <DocumentTextIcon className="h-5 w-5 mr-2" /> Boletim
                  </Link>
                </li>
                )}

                {/* NOVO SUBMENU: Diários */}
                {hasModulo('secretaria.boletim') && (
                <li>
                  <Link
                    to="/secretaria/diarios"
                    className={getSubmenuLinkClasses('/secretaria/diarios')}
                  >
                    <TableCellsIcon className="h-5 w-5 mr-2" /> Diários
                  </Link>
                </li>
                )}

                {/* NOVO SUBMENU: Faltas */}
                {hasModulo('secretaria.faltas') && (
                <li>
                  <Link
                    to="/secretaria/faltas"
                    className={getSubmenuLinkClasses('/secretaria/faltas')}
                    style={{
                      background: isActive('/secretaria/faltas')
                        ? 'linear-gradient(90deg, rgba(239,68,68,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <CalendarDaysIcon className="h-5 w-5 mr-2" style={{ color: isActive('/secretaria/faltas') ? '#f87171' : undefined }} />
                    <span className="flex-1">Faltas</span>
                    <span style={{
                      fontSize: '0.5rem',
                      fontWeight: 800,
                      background: 'linear-gradient(135deg, #ef4444, #f97316)',
                      color: '#fff',
                      padding: '1px 5px',
                      borderRadius: '6px',
                      letterSpacing: '0.5px',
                    }}>NOVO</span>
                  </Link>
                </li>
                )}

                {/* NOVO SUBMENU: Agente */}
                {hasModulo('secretaria.agente') && (
                <li>
                  <Link
                    to="/secretaria/agente"
                    className={getSubmenuLinkClasses('/secretaria/agente')}
                  >
                    <BoltIcon className="h-5 w-5 mr-2" /> Agente
                  </Link>
                </li>
                )}

                {hasModulo('secretaria.tabela_codigos') && (
                <li>
                  <Link
                    to="/secretaria/tabela-codigos"
                    className={getSubmenuLinkClasses('/secretaria/tabela-codigos')}
                  >
                    <TableCellsIcon className="h-5 w-5 mr-2" /> Tabela Códigos
                  </Link>
                </li>
                )}

                {/* Relatórios */}
                {hasModulo('secretaria.relatorios') && (
                <li>
                  <Link
                    to="/secretaria/relatorios"
                    className={getSubmenuLinkClasses('/secretaria/relatorios')}
                    style={{
                      background: isActive('/secretaria/relatorios')
                        ? 'linear-gradient(90deg, rgba(99,102,241,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <ChartBarIcon className="h-5 w-5 mr-2" style={{ color: isActive('/secretaria/relatorios') ? '#818cf8' : undefined }} />
                    <span className="flex-1">Relatórios</span>
                    <span style={{
                      fontSize: '0.5rem',
                      fontWeight: 800,
                      background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                      color: '#fff',
                      padding: '1px 5px',
                      borderRadius: '6px',
                      letterSpacing: '0.5px',
                    }}>NOVO</span>
                  </Link>
                </li>
                )}

                {/* Sincronizar SEEDF */}
                {hasModulo('secretaria.sincronizar_seedf') && (
                <li>
                  <Link
                    to="/secretaria/sincronizar-seedf"
                    className={getSubmenuLinkClasses('/secretaria/sincronizar-seedf')}
                    style={{
                      background: isActive('/secretaria/sincronizar-seedf')
                        ? 'linear-gradient(90deg, rgba(59,130,246,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    <span className="flex-1">Sincronizar SEEDF</span>
                    <span style={{
                      fontSize: '0.5rem',
                      fontWeight: 800,
                      background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
                      color: '#fff',
                      padding: '1px 5px',
                      borderRadius: '6px',
                      letterSpacing: '0.5px',
                    }}>NOVO</span>
                  </Link>
                </li>
                )}
                {hasModulo('secretaria.liberacao') && (
                <li>
                  <Link
                    to="/secretaria/liberacao"
                    className={getSubmenuLinkClasses('/secretaria/liberacao')}
                    style={{
                      background: isActive('/secretaria/liberacao')
                        ? 'linear-gradient(90deg, rgba(5,150,105,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <ArrowRightOnRectangleIcon 
                      className="h-5 w-5 mr-2" 
                      style={{ color: isActive('/secretaria/liberacao') ? '#059669' : undefined }} 
                    />
                    <span className="flex-1">Liberação de Alunos</span>
                  </Link>
                </li>
                )}
              </ul>
            )}
            </>
            )}

        {/* ────────────────────────────────────────────────────
            GRUPO: ADMINISTRATIVO
            Objetivo: Registros, frequência, abonos, atestados, ausências e
                      negociações internas de professores, servidores e terceirizados.
            Guard: isScopeEscola && !isDisciplinar && !isProfessor && hasModulo('administrativo')
        ──────────────────────────────────────────────────── */}
        {isScopeEscola && !isDisciplinar && !isProfessor && hasModulo('administrativo') && (
          <>
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() => setOpenGroup(openGroup === 'administrativo' ? null : 'administrativo')}
              type="button"
              style={{
                background: openGroup === 'administrativo'
                  ? 'linear-gradient(90deg, rgba(14,165,233,0.22), transparent)'
                  : undefined,
              }}
            >
              <ClipboardDocumentListIcon className="h-5 w-5 mr-2" style={{ color: openGroup === 'administrativo' ? '#38bdf8' : '#7dd3fc' }} />
              <span className="flex-1 text-left" style={{ fontWeight: 700 }}>Administrativo</span>
              <span style={{
                fontSize: '0.52rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
                marginRight: 4,
              }}>NOVO</span>
              {openGroup === 'administrativo' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'administrativo' && (
              <ul className="ml-4 mb-2">
                {hasModulo('administrativo.servidores') && (
                <li>
                  <Link
                    to="/administrativo/servidores"
                    className={getSubmenuLinkClasses('/administrativo/servidores')}
                    style={{
                      background: isActive('/administrativo/servidores')
                        ? 'linear-gradient(90deg, rgba(14,165,233,0.18), transparent)'
                        : undefined,
                    }}
                  >
                    <UsersIcon className="h-5 w-5 mr-2" style={{ color: isActive('/administrativo/servidores') ? '#38bdf8' : undefined }} />
                    <span className="flex-1">CADASTRO</span>
                  </Link>
                </li>
                )}

                {hasModulo('administrativo.frequencia') && (
                <li>
                  <Link
                    to="/administrativo/frequencia"
                    onClick={(e) => {
                      if (location.pathname.startsWith('/administrativo')) {
                        e.preventDefault();
                        window.dispatchEvent(new CustomEvent('educa:abrir-modal-biometria-em-breve'));
                      }
                    }}
                    className={getSubmenuLinkClasses('/administrativo/frequencia')}
                    style={{
                      background: isActive('/administrativo/frequencia')
                        ? 'linear-gradient(90deg, rgba(16,185,129,0.18), transparent)'
                        : undefined,
                    }}
                  >
                    <CalendarDaysIcon className="h-5 w-5 mr-2" style={{ color: isActive('/administrativo/frequencia') ? '#34d399' : undefined }} />
                    <span className="flex-1">BIOMETRIA</span>
                    <span
                      style={{
                        fontSize: '0.5rem',
                        fontWeight: 800,
                        background: 'rgba(245, 158, 11, 0.22)',
                        color: '#fcd34d',
                        border: '1px solid rgba(251, 191, 36, 0.4)',
                        padding: '1px 5px',
                        borderRadius: '6px',
                        letterSpacing: '0.4px',
                      }}
                    >
                      EM BREVE
                    </span>
                  </Link>
                </li>
                )}

                {hasModulo('administrativo.ocorrencias') && (
                <li>
                  <Link
                    to="/administrativo/ocorrencias"
                    className={getSubmenuLinkClasses('/administrativo/ocorrencias')}
                    style={{
                      background: isActive('/administrativo/ocorrencias')
                        ? 'linear-gradient(90deg, rgba(139,92,246,0.18), transparent)'
                        : undefined,
                    }}
                  >
                    <DocumentTextIcon className="h-5 w-5 mr-2" style={{ color: isActive('/administrativo/ocorrencias') ? '#a78bfa' : undefined }} />
                    <span className="flex-1">LANÇAMENTOS</span>
                  </Link>
                </li>
                )}

                {hasModulo('administrativo.relatorios') && (
                <li>
                  <Link
                    to="/administrativo/relatorios"
                    className={getSubmenuLinkClasses('/administrativo/relatorios')}
                    style={{
                      background: isActive('/administrativo/relatorios')
                        ? 'linear-gradient(90deg, rgba(245,158,11,0.18), transparent)'
                        : undefined,
                    }}
                  >
                    <ChartBarIcon className="h-5 w-5 mr-2" style={{ color: isActive('/administrativo/relatorios') ? '#fbbf24' : undefined }} />
                    <span className="flex-1">IMPRIMIR / PDF</span>
                  </Link>
                </li>
                )}

                {(hasModulo('administrativo.memorando') || hasModulo('administrativo')) && (
                <li>
                  <Link
                    to="/administrativo/memorando"
                    className={getSubmenuLinkClasses('/administrativo/memorando')}
                    style={{
                      background: isActive('/administrativo/memorando')
                        ? 'linear-gradient(90deg, rgba(59,130,246,0.18), transparent)'
                        : undefined,
                    }}
                  >
                    <ClipboardDocumentListIcon className="h-5 w-5 mr-2" style={{ color: isActive('/administrativo/memorando') ? '#60a5fa' : undefined }} />
                    <span className="flex-1">MEMORANDO</span>
                  </Link>
                </li>
                )}
              </ul>
            )}
          </>
        )}

        {/* ────────────────────────────────────────────────────
            MÓDULO: FINANCEIRO (Link direto único)
            Guard: isScopeEscola && !isDisciplinar && !isProfessor && hasModulo('financeiro')
        ──────────────────────────────────────────────────── */}
        {isScopeEscola && !isDisciplinar && !isProfessor && hasModulo('financeiro') && (
          <Link
            to="/financeiro"
            className={`${getMainLinkClasses('/financeiro')} mt-2`}
            style={{
              background: isActive('/financeiro')
                ? 'linear-gradient(90deg, rgba(16,185,129,0.22), transparent)'
                : undefined,
            }}
          >
            <BanknotesIcon
              className="h-5 w-5 mr-2"
              style={{ color: isActive('/financeiro') ? '#34d399' : '#6ee7b7' }}
            />
            <span className="flex-1 text-left" style={{ fontWeight: 700 }}>Financeiro</span>
            <span style={{
              fontSize: '0.52rem',
              fontWeight: 800,
              background: 'linear-gradient(135deg, #059669, #10b981)',
              color: '#fff',
              padding: '2px 6px',
              borderRadius: '8px',
              letterSpacing: '0.5px',
            }}>NOVO</span>
          </Link>
        )}

        {isScopeEscola && !isDisciplinar && !isProfessor && hasModulo('pedagogico') && (
          <>
            {/* ───────────────────────────────
                GRUPO: Pedagógico
            ─────────────────────────────── */}
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() => {
                if (openGroup === 'pedagogico') {
                  setOpenGroup(null);
                  setOpenCorrecoes(false);
                  setOpenGabaritoPed(false);
                } else {
                  setOpenGroup('pedagogico');
                }
              }}
              type="button"
            >
              <ClipboardDocumentListIcon className="h-5 w-5 mr-2" />
              <span className="flex-1 text-left">Pedagógico</span>
              {openGroup === 'pedagogico' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'pedagogico' && (
              <ul className="ml-4 mb-2">
                {hasModulo('pedagogico.conselho') && (
                <li>
                  <Link
                    to="/pedagogico/conselho"
                    className={`flex items-center py-2 pl-6 pr-3 rounded transition ${location.pathname.startsWith('/pedagogico/conselho')
                        ? 'bg-blue-700 text-green-400 font-semibold'
                        : 'hover:bg-blue-700'
                      }`}
                  >
                    <CheckCircleIcon className="h-5 w-5 mr-2" /> Conselho de Classe
                  </Link>
                </li>
                )}

                {canConteudos && hasModulo('pedagogico.conteudos') && (
                  <li>
                    <Link
                      to="/pedagogico/conteudos-programaticos"
                      className={getSubmenuLinkClasses('/pedagogico/conteudos-programaticos')}
                    >
                      <BookOpenIcon className="h-5 w-5 mr-2" /> Conteúdos
                    </Link>
                  </li>
                )}

                <li>
                  <Link
                    to="/pedagogico/coordenacao/solicitacoes"
                    className={getSubmenuLinkClasses('/pedagogico/coordenacao/solicitacoes')}
                  >
                    <ClipboardDocumentListIcon className="h-5 w-5 mr-2" /> Solicitações
                  </Link>
                </li>



                {/* Provas - Movido para Gabarito, mantém aviso */}
                <li>
                  <Link
                    to="/pedagogico/provas"
                    className={getSubmenuLinkClasses('/pedagogico/provas')}
                  >
                    <DocumentTextIcon className="h-5 w-5 mr-2" /> Provas
                  </Link>
                </li>

                {/* Submenu Correções */}
                <li>
                  <button
                    className="flex items-center w-full py-2 pl-6 pr-3 rounded hover:bg-blue-700 transition"
                    onClick={() => setOpenCorrecoes((v) => !v)}
                    type="button"
                  >
                    <BookOpenIcon className="h-5 w-5 mr-2" />
                    <span className="flex-1 text-left">Correções</span>
                    {openCorrecoes ? (
                      <ChevronDownIcon className="h-4 w-4" />
                    ) : (
                      <ChevronRightIcon className="h-4 w-4" />
                    )}
                  </button>

                  {openCorrecoes && (
                    <ul className="ml-8 mb-2">
                      <li>
                        <Link
                          to="/pedagogico/correcoes/redacao"
                          className={getSubmenuLinkClasses('/pedagogico/correcoes/redacao')}
                        >
                          <PencilSquareIcon className="h-5 w-5 mr-2" /> Redação
                        </Link>
                      </li>
                    </ul>
                  )}
                </li>

                {/* Gabarito migrado para menu unificado (/gabarito) */}

                {/* Relatórios Pedagógicos */}
                {hasModulo('pedagogico.relatorios') && (
                <li>
                  <Link
                    to="/pedagogico/relatorios"
                    className={getSubmenuLinkClasses('/pedagogico/relatorios')}
                    style={{
                      background: isActive('/pedagogico/relatorios')
                        ? 'linear-gradient(90deg, rgba(99,102,241,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <ChartBarIcon className="h-5 w-5 mr-2" style={{ color: isActive('/pedagogico/relatorios') ? '#818cf8' : undefined }} />
                    <span className="flex-1">Relatórios</span>
                    <span style={{
                      fontSize: '0.5rem',
                      fontWeight: 800,
                      background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                      color: '#fff',
                      padding: '1px 5px',
                      borderRadius: '6px',
                      letterSpacing: '0.5px',
                    }}>NOVO</span>
                  </Link>
                </li>
                )}

                {/* Agenda Pedagógica */}
                {hasModulo('pedagogico.agenda') && (
                <li>
                  <Link
                    to="/pedagogico/agenda"
                    className={getSubmenuLinkClasses('/pedagogico/agenda')}
                    style={{
                      background: isActive('/pedagogico/agenda')
                        ? 'linear-gradient(90deg, rgba(16,185,129,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <CalendarDaysIcon className="h-5 w-5 mr-2" style={{ color: isActive('/pedagogico/agenda') ? '#34d399' : undefined }} />
                    <span className="flex-1">Agenda</span>
                    <span style={{
                      fontSize: '0.5rem',
                      fontWeight: 800,
                      background: 'linear-gradient(135deg, #059669, #34d399)',
                      color: '#fff',
                      padding: '1px 5px',
                      borderRadius: '6px',
                      letterSpacing: '0.5px',
                    }}>NOVO</span>
                  </Link>
                </li>
                )}

              </ul>
            )}
          </>
        )}

        {isScopeEscola && !isDisciplinar && !isProfessor && hasModulo('frequencia') && (
          <>
            {/* ───────────────────────────────
                GRUPO: Frequência
            ─────────────────────────────── */}
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() => setOpenGroup(openGroup === 'frequencia' ? null : 'frequencia')}
              type="button"
              style={{
                background: openGroup === 'frequencia'
                  ? 'linear-gradient(90deg, rgba(16,185,129,0.15), transparent)'
                  : undefined,
              }}
            >
              <ClipboardDocumentListIcon className="h-5 w-5 mr-2" style={{ color: openGroup === 'frequencia' ? '#10b981' : undefined }} />
              <span className="flex-1 text-left" style={{ fontWeight: 700 }}>Frequência</span>
              <span style={{
                fontSize: '0.5rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #10b981, #0891b2)',
                color: '#fff',
                padding: '1px 5px',
                borderRadius: '6px',
                letterSpacing: '0.5px',
                marginRight: 4,
              }}>NOVO</span>
              {openGroup === 'frequencia' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'frequencia' && (
              <ul className="ml-4 mb-2">
                {hasModulo('frequencia.atestados') && (
                <li>
                  <Link
                    to="/frequencia/atestados"
                    className={getSubmenuLinkClasses('/frequencia/atestados')}
                  >
                    <DocumentTextIcon className="h-5 w-5 mr-2" /> Atestados
                  </Link>
                </li>
                )}
                {hasModulo('frequencia.relatorios') && (
                <li>
                  <Link
                    to="/frequencia/relatorios"
                    className={getSubmenuLinkClasses('/frequencia/relatorios')}
                  >
                    <ChartBarIcon className="h-5 w-5 mr-2" /> Relatórios
                  </Link>
                </li>
                )}
                {hasModulo('frequencia.busca_ativa') && (
                <li>
                  <Link
                    to="/frequencia/busca-ativa"
                    className={getSubmenuLinkClasses('/frequencia/busca-ativa')}
                  >
                    <UsersIcon className="h-5 w-5 mr-2" /> Busca Ativa
                  </Link>
                </li>
                )}
                {hasModulo('frequencia.conselho_tutelar') && (
                <li>
                  <Link
                    to="/frequencia/conselho-tutelar"
                    className={getSubmenuLinkClasses('/frequencia/conselho-tutelar')}
                  >
                    <ClipboardDocumentListIcon className="h-5 w-5 mr-2" /> Conselho Tutelar
                  </Link>
                </li>
                )}
                {hasModulo('frequencia.liberacao') && (
                <li>
                  <Link
                    to="/frequencia/liberacao"
                    className={getSubmenuLinkClasses('/frequencia/liberacao')}
                    style={{
                      background: isActive('/frequencia/liberacao')
                        ? 'linear-gradient(90deg, rgba(5,150,105,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <ArrowRightOnRectangleIcon
                      className="h-5 w-5 mr-2"
                      style={{ color: isActive('/frequencia/liberacao') ? '#059669' : undefined }}
                    />
                    <span className="flex-1">Liberação</span>
                  </Link>
                </li>
                )}
              </ul>
            )}
          </>
        )}

        {isScopeEscola && !isDisciplinar && !isProfessor && !isCoord && hasModulo('impressao') && (
          <>
            {/* ───────────────────────────────
                GRUPO: Impressão
            ─────────────────────────────── */}
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() => setOpenGroup(openGroup === 'impressao' ? null : 'impressao')}
              type="button"
            >
              <PrinterIcon className="h-5 w-5 mr-2" />
              <span className="flex-1 text-left">Impressão</span>
              {openGroup === 'impressao' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'impressao' && (
              <ul className="ml-4 mb-2">
                {hasModulo('impressao.boletins') && (
                <li>
                  <Link
                    to="/impressao/boletins"
                    className={getSubmenuLinkClasses('/impressao/boletins')}
                  >
                    <ChartBarIcon className="h-5 w-5 mr-2" /> Boletins
                  </Link>
                </li>
                )}
                {hasModulo('impressao.gabaritos') && (
                <li>
                  <Link
                    to="/impressao/gabaritos"
                    className={getSubmenuLinkClasses('/impressao/gabaritos')}
                  >
                    <DocumentTextIcon className="h-5 w-5 mr-2" /> Gabaritos
                  </Link>
                </li>
                )}
                {hasModulo('impressao.listas') && (
                <li>
                  <Link
                    to="/impressao/listas"
                    className={getSubmenuLinkClasses('/impressao/listas')}
                  >
                    <ClipboardDocumentListIcon className="h-5 w-5 mr-2" /> Listas
                  </Link>
                </li>
                )}
                {hasModulo('impressao.documentos') && (
                <li>
                  <Link
                    to="/impressao/documentos"
                    className={getSubmenuLinkClasses('/impressao/documentos')}
                  >
                    <DocumentTextIcon className="h-5 w-5 mr-2" />
                    <span className="flex-1">Documentos</span>
                    <span style={{
                      fontSize: '0.5rem', fontWeight: 800,
                      background: 'linear-gradient(135deg, #1e3a5f, #1565a0)',
                      color: '#fff', padding: '1px 5px', borderRadius: '6px',
                      letterSpacing: '0.5px',
                    }}>NOVO</span>
                  </Link>
                </li>
                )}
              </ul>
            )}
          </>
        )}

        {/* ───────────────────────────────
            GRUPO: Merenda
            Acesso: direção, coordenação — exceto professor, militar/disciplinar, secretário
        ─────────────── */}
        {isScopeEscola && !isDisciplinar && !isProfessor && hasModulo('merenda') && (
          <>
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() => setOpenGroup(openGroup === 'merenda' ? null : 'merenda')}
              type="button"
              style={{
                background: openGroup === 'merenda'
                  ? 'linear-gradient(90deg, rgba(234,179,8,0.15), transparent)'
                  : undefined,
              }}
            >
              {/* Ícone de merenda: prato com talheres usando SVG inline */}
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                style={{ color: openGroup === 'merenda' ? '#fbbf24' : undefined }}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                <circle cx="12" cy="12" r="9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="flex-1 text-left" style={{ fontWeight: 700 }}>Merenda</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
                marginRight: 4,
              }}>NOVO</span>
              {openGroup === 'merenda' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'merenda' && (
              <ul className="ml-4 mb-2">
                {/* Cadastro */}
                {hasModulo('merenda.cadastro') && (
                <li>
                  <Link
                    to="/merenda/cadastro"
                    className={getSubmenuLinkClasses('/merenda/cadastro')}
                    style={{
                      background: isActive('/merenda/cadastro')
                        ? 'linear-gradient(90deg, rgba(245,158,11,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <UsersIcon className="h-5 w-5 mr-2" style={{ color: isActive('/merenda/cadastro') ? '#fbbf24' : undefined }} />
                    <span className="flex-1">Cadastro</span>
                  </Link>
                </li>
                )}

                {/* Cardápio */}
                {hasModulo('merenda.cardapio') && (
                <li>
                  <Link
                    to="/merenda/cardapio"
                    className={getSubmenuLinkClasses('/merenda/cardapio')}
                    style={{
                      background: isActive('/merenda/cardapio')
                        ? 'linear-gradient(90deg, rgba(245,158,11,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <ClipboardDocumentListIcon className="h-5 w-5 mr-2" style={{ color: isActive('/merenda/cardapio') ? '#fbbf24' : undefined }} />
                    <span className="flex-1">Cardápio</span>
                  </Link>
                </li>
                )}

                {/* Relatórios */}
                {hasModulo('merenda.relatorios') && (
                <li>
                  <Link
                    to="/merenda/relatorios"
                    className={getSubmenuLinkClasses('/merenda/relatorios')}
                    style={{
                      background: isActive('/merenda/relatorios')
                        ? 'linear-gradient(90deg, rgba(245,158,11,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <ChartBarIcon className="h-5 w-5 mr-2" style={{ color: isActive('/merenda/relatorios') ? '#fbbf24' : undefined }} />
                    <span className="flex-1">Relatórios</span>
                  </Link>
                </li>
                )}
              </ul>
            )}
          </>
        )}

        {/* ────────────────────────────────────────────────────
            GRUPO: COMUNICAÇÃO
            Acesso: TODOS os usuários da escola, EXCETO militares
            Guard: isScopeEscola + !isDisciplinar + hasModulo('comunicacao')
        ──────────────────────────────────────────────────── */}
        {isScopeEscola && !isDisciplinar && hasModulo('comunicacao') && (
          <>
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() => setOpenGroup(openGroup === 'comunicacao' ? null : 'comunicacao')}
              type="button"
              style={{
                background: openGroup === 'comunicacao'
                  ? 'linear-gradient(90deg, rgba(99,102,241,0.18), transparent)'
                  : undefined,
              }}
            >
              {/* Ícone: chat bubble */}
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none"
                viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                style={{ color: openGroup === 'comunicacao' ? '#818cf8' : undefined }}
              >
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
              </svg>
              <span className="flex-1 text-left" style={{ fontWeight: 700 }}>Comunicação</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
                marginRight: 4,
              }}>NOVO</span>
              {openGroup === 'comunicacao' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'comunicacao' && (
              <ul className="ml-4 mb-2">
                {hasModulo('comunicacao.avisos') && (
                <li>
                  <Link
                    to="/comunicacao/avisos"
                    className={getSubmenuLinkClasses('/comunicacao/avisos')}
                    style={{
                      background: isActive('/comunicacao/avisos')
                        ? 'linear-gradient(90deg, rgba(99,102,241,0.18), transparent)'
                        : undefined,
                    }}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none"
                      viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                      style={{ color: isActive('/comunicacao/avisos') ? '#818cf8' : undefined }}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round"
                        d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
                    </svg>
                    <span className="flex-1">Avisos</span>
                  </Link>
                </li>
                )}

                {hasModulo('comunicacao.comunicados') && (
                <li>
                  <Link
                    to="/comunicacao/comunicados"
                    className={getSubmenuLinkClasses('/comunicacao/comunicados')}
                    style={{
                      background: isActive('/comunicacao/comunicados')
                        ? 'linear-gradient(90deg, rgba(14,165,233,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none"
                      viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                      style={{ color: isActive('/comunicacao/comunicados') ? '#38bdf8' : undefined }}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round"
                        d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
                    </svg>
                    <span className="flex-1">Comunicados</span>
                  </Link>
                </li>
                )}

                {hasModulo('comunicacao.mural') && (
                <li>
                  <Link
                    to="/comunicacao/mural"
                    className={getSubmenuLinkClasses('/comunicacao/mural')}
                    style={{
                      background: isActive('/comunicacao/mural')
                        ? 'linear-gradient(90deg, rgba(16,185,129,0.15), transparent)'
                        : undefined,
                    }}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none"
                      viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                      style={{ color: isActive('/comunicacao/mural') ? '#34d399' : undefined }}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round"
                        d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
                    </svg>
                    <span className="flex-1">Mural</span>
                  </Link>
                </li>
                )}
              </ul>
            )}
          </>
        )}

        {/* ────────────────────────────────────────────────────
            GRUPO: SALA DE RECURSOS (AEE)
            Acesso: Sala de recurso, coordenação, pedagógico, direção (exceto HORARIOS_STANDALONE e Professor)
            Guard: isScopeEscola && !isHorariosStandalone && !isDisciplinar && !isProfessor && (isSalaRecurso || hasModulo('sala_recurso'))
        ──────────────────────────────────────────────────── */}
        {isScopeEscola && !isHorariosStandalone && !isDisciplinar && !isProfessor && (isSalaRecurso || hasModulo('sala_recurso')) && (
          <>
            <button
              className="flex items-center w-full py-2 px-3 rounded hover:bg-blue-700 mt-2 transition"
              onClick={() => setOpenGroup(openGroup === 'sala_recurso' ? null : 'sala_recurso')}
              type="button"
              style={{
                background: openGroup === 'sala_recurso'
                  ? 'linear-gradient(90deg, rgba(59,130,246,0.2), transparent)'
                  : undefined,
              }}
            >
              <SparklesIcon className="h-5 w-5 mr-2" style={{ color: openGroup === 'sala_recurso' ? '#60a5fa' : '#93c5fd' }} />
              <span className="flex-1 text-left" style={{ fontWeight: 700 }}>Sala de Recursos</span>
              <span style={{
                fontSize: '0.55rem',
                fontWeight: 800,
                background: 'linear-gradient(135deg, #2563eb, #7c3aed)',
                color: '#fff',
                padding: '2px 6px',
                borderRadius: '8px',
                letterSpacing: '0.5px',
                marginRight: 4,
              }}>AEE</span>
              {openGroup === 'sala_recurso' ? (
                <ChevronDownIcon className="h-4 w-4" />
              ) : (
                <ChevronRightIcon className="h-4 w-4" />
              )}
            </button>

            {openGroup === 'sala_recurso' && (
              <ul className="ml-4 mb-2">
                {(!Array.isArray(_modulos) || !_modulos.some(m => m.startsWith('sala_recurso.')) || hasModulo('sala_recurso.alunos')) && (
                <li>
                  <Link
                    to="/sala-recursos"
                    className={getSubmenuLinkClasses('/sala-recursos', true)}
                  >
                    <UserGroupIcon className="h-5 w-5 mr-2" style={{ color: isActive('/sala-recursos', true) ? '#60a5fa' : undefined }} />
                    <span className="flex-1">Alunos AEE</span>
                  </Link>
                </li>
                )}

                {(!Array.isArray(_modulos) || !_modulos.some(m => m.startsWith('sala_recurso.')) || hasModulo('sala_recurso.adequacoes')) && (
                <li>
                  <Link
                    to="/sala-recursos/adequacoes"
                    className={getSubmenuLinkClasses('/sala-recursos/adequacoes')}
                  >
                    <SparklesIcon className="h-5 w-5 mr-2" style={{ color: isActive('/sala-recursos/adequacoes') ? '#60a5fa' : undefined }} />
                    <span className="flex-1">Adequações Curriculares</span>
                  </Link>
                </li>
                )}

                {(!Array.isArray(_modulos) || !_modulos.some(m => m.startsWith('sala_recurso.')) || hasModulo('sala_recurso.impressao')) && (
                <li>
                  <Link
                    to="/sala-recursos/impressao"
                    className={getSubmenuLinkClasses('/sala-recursos/impressao')}
                  >
                    <PrinterIcon className="h-5 w-5 mr-2" style={{ color: isActive('/sala-recursos/impressao') ? '#60a5fa' : undefined }} />
                    <span className="flex-1">Impressão</span>
                  </Link>
                </li>
                )}
              </ul>
            )}
          </>
        )}
          </>
        )}

        {/* ───────────────
            Plataforma (CEO)
            ✅ REMOVIDO do Sistema Escolar: a plataforma é uma SPA separada
        ─────────────── */}

        {/* LINK: Suporte Genérico — módulo genérico universal: renderiza para TODOS os usuários
            Independente de perfil (militar, professor, secretário, coordenador, etc.).
            CEO usa /plataforma/suporte (SPA separada) — não entra neste branch. */}
        {isScopeEscola && (
          <Link
            to="/suporte"
            className={getMainLinkClasses('/suporte')}
            style={{ marginTop: 16, borderTop: '1px solid rgba(255,255,255,0.07)', paddingTop: 12 }}
          >
            <QuestionMarkCircleIcon className="h-5 w-5 mr-2" />
            Suporte
          </Link>
        )}

      </nav>
    </aside>
  );
}
