// src/features/plataforma/PlataformaRegionais.jsx
// ============================================================================
// CEO • Regionais de Ensino (CREs) & Chefes de Setor
// Fluxo oficial:
//   1. O CEO cadastra cada CRE conforme ela adere ao sistema (cards no topo).
//   2. Ao clicar em um card, renderiza a tabela de Chefes de Setor daquela CRE
//      (UNIEB, UNIPLAT, UNIGEP, UNIAE, UNIAG). O Coordenador Geral NÃO é cadastrado.
//   3. O convite de ativação (72h) fica preso ao e-mail informado pelo CEO.
// ============================================================================
import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";

// ── Setores das CREs (SEEDF) pré-cadastrados pelo CEO ──
export const UNIDADES_CRE_SEEDF = [
  {
    sigla: "UNIEB",
    icone: "📚",
    areaCurta: "Educação Básica",
    nome: "Educação Básica e Pedagógico (UNIEB)",
    chefeLabel: "Chefe de Educação Básica",
    papelKey: "chefe_unieb",
    cor: "bg-blue-100 text-blue-800 border-blue-200",
    resumo: "Acompanhamento pedagógico das escolas, inclusão, educação especial e programas de ensino.",
  },
  {
    sigla: "UNIPLAT",
    icone: "📊",
    areaCurta: "Planejamento e Tecnologia",
    nome: "Planejamento, Monitoramento e Tecnologia (UNIPLAT)",
    chefeLabel: "Chefe de Planejamento e Tecnologia",
    papelKey: "chefe_uniplat",
    cor: "bg-cyan-100 text-cyan-800 border-cyan-200",
    resumo: "Estatísticas, censo escolar, matrículas, indicadores da rede e suporte tecnológico.",
  },
  {
    sigla: "UNIGEP",
    icone: "👥",
    areaCurta: "Gestão de Pessoas",
    nome: "Gestão de Pessoas (UNIGEP)",
    chefeLabel: "Chefe de Gestão de Pessoas",
    papelKey: "chefe_unigep",
    cor: "bg-emerald-100 text-emerald-800 border-emerald-200",
    resumo: "Lotação de servidores, carências, frequência funcional e vida funcional dos profissionais.",
  },
  {
    sigla: "UNIAE",
    icone: "🏗️",
    areaCurta: "Infraestrutura e Apoio",
    nome: "Infraestrutura e Apoio Educacional (UNIAE)",
    chefeLabel: "Chefe de Infraestrutura e Apoio",
    papelKey: "chefe_uniae",
    cor: "bg-amber-100 text-amber-800 border-amber-200",
    resumo: "Manutenção predial, alimentação escolar, transporte e apoio logístico às escolas.",
  },
  {
    sigla: "UNIAG",
    icone: "📋",
    areaCurta: "Administração Geral",
    nome: "Administração Geral e Financeiro (UNIAG)",
    chefeLabel: "Chefe de Administração Geral",
    papelKey: "chefe_uniag",
    cor: "bg-purple-100 text-purple-800 border-purple-200",
    resumo: "Contratos, patrimônio, suprimentos e prestação de contas de verbas (PDAF / PDDE).",
  },
];

const SIGLAS_SETORES = UNIDADES_CRE_SEEDF.map((u) => u.sigla);

const TIPOS_ESCOLA_PUBLICA = [
  "Infantil", "Anos Iniciais", "Anos Finais", "Ensino Médio",
  "Profissionalizante", "Integral", "CCMDF",
];

const parseTiposEscola = (v) => {
  if (!v) return [];
  if (Array.isArray(v)) return v;
  try { return JSON.parse(v); } catch { return []; }
};

// ── Catálogo oficial das 14 Coordenações Regionais de Ensino da SEEDF ──
export const CATALOGO_CRES_SEEDF = [
  { codigo: "CRE-PP",   nome: "Coordenação Regional de Ensino do Plano Piloto",       apelido: "CRE Plano Piloto",       cidade: "Plano Piloto / Cruzeiro",           estado: "DF" },
  { codigo: "CRE-GAMA", nome: "Coordenação Regional de Ensino do Gama",               apelido: "CRE Gama",               cidade: "Gama",                              estado: "DF" },
  { codigo: "CRE-TAG",  nome: "Coordenação Regional de Ensino de Taguatinga",         apelido: "CRE Taguatinga",         cidade: "Taguatinga / Águas Claras",         estado: "DF" },
  { codigo: "CRE-BRAZ", nome: "Coordenação Regional de Ensino de Brazlândia",         apelido: "CRE Brazlândia",         cidade: "Brazlândia",                        estado: "DF" },
  { codigo: "CRE-SOB",  nome: "Coordenação Regional de Ensino de Sobradinho",         apelido: "CRE Sobradinho",         cidade: "Sobradinho",                        estado: "DF" },
  { codigo: "CRE-PLAN", nome: "Coordenação Regional de Ensino de Planaltina",         apelido: "CRE Planaltina",         cidade: "Planaltina",                        estado: "DF" },
  { codigo: "CRE-PAR",  nome: "Coordenação Regional de Ensino do Paranoá",            apelido: "CRE Paranoá",            cidade: "Paranoá / Itapoã",                  estado: "DF" },
  { codigo: "CRE-NB",   nome: "Coordenação Regional de Ensino do Núcleo Bandeirante", apelido: "CRE Núcleo Bandeirante", cidade: "Núcleo Bandeirante / Riacho Fundo", estado: "DF" },
  { codigo: "CRE-CEIL", nome: "Coordenação Regional de Ensino de Ceilândia",          apelido: "CRE Ceilândia",          cidade: "Ceilândia",                         estado: "DF" },
  { codigo: "CRE-GUA",  nome: "Coordenação Regional de Ensino do Guará",              apelido: "CRE Guará",              cidade: "Guará / Estrutural",                estado: "DF" },
  { codigo: "CRE-SAM",  nome: "Coordenação Regional de Ensino de Samambaia",          apelido: "CRE Samambaia",          cidade: "Samambaia",                         estado: "DF" },
  { codigo: "CRE-SM",   nome: "Coordenação Regional de Ensino de Santa Maria",        apelido: "CRE Santa Maria",        cidade: "Santa Maria",                       estado: "DF" },
  { codigo: "CRE-SS",   nome: "Coordenação Regional de Ensino de São Sebastião",      apelido: "CRE São Sebastião",      cidade: "São Sebastião / Jardim Botânico",   estado: "DF" },
  { codigo: "CRE-REC",  nome: "Coordenação Regional de Ensino do Recanto das Emas",   apelido: "CRE Recanto das Emas",   cidade: "Recanto das Emas",                  estado: "DF" },
];

const SITUACAO_META = {
  ativo:     { label: "Ativo",                cls: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  pendente:  { label: "Aguardando ativação",  cls: "bg-amber-100 text-amber-800 border-amber-200" },
  bloqueado: { label: "Bloqueado",            cls: "bg-orange-100 text-orange-700 border-orange-200" },
  desligado: { label: "Desligado",            cls: "bg-slate-100 text-slate-500 border-slate-200" },
};

const STATUS_REGIONAL_META = {
  ativa:     { label: "Ativa",     cls: "bg-emerald-100 text-emerald-700" },
  bloqueada: { label: "Bloqueada", cls: "bg-orange-100 text-orange-700" },
  cancelada: { label: "Cancelada", cls: "bg-red-100 text-red-600" },
};

// ── Helpers ─────────────────────────────────
const fmtCPF = (v) => {
  const n = String(v || "").replace(/\D/g, "").slice(0, 11);
  if (n.length <= 3) return n;
  if (n.length <= 6) return n.replace(/(\d{3})(\d{0,3})/, "$1.$2");
  if (n.length <= 9) return n.replace(/(\d{3})(\d{3})(\d{0,3})/, "$1.$2.$3");
  return n.replace(/(\d{3})(\d{3})(\d{3})(\d{0,2})/, "$1.$2.$3-$4");
};

const fmtCNPJ = (v) => {
  const n = String(v || "").replace(/\D/g, "").slice(0, 14);
  if (n.length <= 2) return n;
  if (n.length <= 5) return n.replace(/(\d{2})(\d{0,3})/, "$1.$2");
  if (n.length <= 8) return n.replace(/(\d{2})(\d{3})(\d{0,3})/, "$1.$2.$3");
  if (n.length <= 12) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{0,4})/, "$1.$2.$3/$4");
  return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2})/, "$1.$2.$3/$4-$5");
};

const validarCPF = (cpf) => {
  const nums = String(cpf || "").replace(/\D/g, "");
  if (nums.length !== 11 || /^(\d)\1{10}$/.test(nums)) return false;
  let soma = 0;
  for (let i = 0; i < 9; i++) soma += parseInt(nums[i]) * (10 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;
  if (resto !== parseInt(nums[9])) return false;
  soma = 0;
  for (let i = 0; i < 10; i++) soma += parseInt(nums[i]) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;
  return resto === parseInt(nums[10]);
};

const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || "").trim());

const mascararCPF = (cpf) => {
  const n = String(cpf || "").replace(/\D/g, "");
  if (n.length !== 11) return cpf || "—";
  return `${n.slice(0, 3)}.***.***-${n.slice(9)}`;
};

const unidadePorPapel = (papel) => UNIDADES_CRE_SEEDF.find((u) => u.papelKey === papel) || null;
const unidadePorSigla = (sigla) => UNIDADES_CRE_SEEDF.find((u) => u.sigla === sigla) || null;

const inputCls =
  "w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white";

// ── Componentes base ───────────────────────────
function Modal({ titulo, subtitulo, onClose, children, largura = "max-w-lg" }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className={`bg-white rounded-2xl shadow-2xl w-full ${largura} max-h-[90vh] overflow-y-auto`}>
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-800">{titulo}</h2>
            {subtitulo && <p className="text-xs text-slate-500 mt-0.5">{subtitulo}</p>}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label="Fechar">
            <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Alerta({ msg }) {
  if (!msg?.texto) return null;
  return (
    <div
      className={`p-3 rounded-lg font-medium text-sm border ${
        msg.tipo === "erro"
          ? "bg-red-50 text-red-800 border-red-200"
          : "bg-emerald-50 text-emerald-800 border-emerald-200"
      }`}
    >
      {msg.texto}
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
export default function PlataformaRegionais() {
  const navigate = useNavigate();

  const [regionais, setRegionais] = useState([]);
  const [chefes, setChefes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [regionalSelId, setRegionalSelId] = useState(null);
  const [mostrarDesligados, setMostrarDesligados] = useState(false);
  const [mostrarGuia, setMostrarGuia] = useState(false);

  const [mensagem, setMensagem] = useState({ texto: "", tipo: "" });
  const msgTimer = useRef(null);

  // Modais
  const [modalRegional, setModalRegional] = useState(null); // { modo: 'criar'|'editar', regional? }
  const [modalChefe, setModalChefe] = useState(null);       // { modo: 'criar'|'editar'|'substituir', chefe?, papel? }
  const [modalConfirm, setModalConfirm] = useState(null);   // { titulo, texto, acaoLabel, cor, onConfirm }
  const [modalConvite, setModalConvite] = useState(null);   // { nome, email, papel_label, convite_token, expira_em }
  const [menuRegional, setMenuRegional] = useState(null);   // regional id com menu aberto

  // Modal Híbrido 2 Abas: Escolas da Regional (Vincular Existentes em Lote + Nova Escola nesta CRE)
  const [modalEscolasReg, setModalEscolasReg] = useState(null); // objeto regional ou null
  const [abaModalEscolas, setAbaModalEscolas] = useState("vincular"); // 'vincular' | 'criar'
  const [escolasPublicas, setEscolasPublicas] = useState([]);
  const [loadingEscolasModal, setLoadingEscolasModal] = useState(false);
  const [buscaEscolaModal, setBuscaEscolaModal] = useState("");
  const [filtroEscolaModal, setFiltroEscolaModal] = useState("todas"); // 'todas' | 'sem_cre' | 'nesta_cre'
  const [selecionadasIds, setSelecionadasIds] = useState(new Set());
  const [iniciaisIds, setIniciaisIds] = useState(new Set());
  const [salvandoVinculos, setSalvandoVinculos] = useState(false);
  const [sincronizandoSeedf, setSincronizandoSeedf] = useState(false);

  // Form Aba 2: Nova Escola Pública já vinculada à CRE
  const [neNome, setNeNome] = useState("");
  const [neApelido, setNeApelido] = useState("");
  const [neCidade, setNeCidade] = useState("");
  const [neEstado, setNeEstado] = useState("DF");
  const [neEndereco, setNeEndereco] = useState("");
  const [neCnpj, setNeCnpj] = useState("");
  const [neTipos, setNeTipos] = useState([]);
  const [neAplicarTemplate, setNeAplicarTemplate] = useState(true);
  const [salvandoNovaEscola, setSalvandoNovaEscola] = useState(false);

  // Form Regional
  const [presetCre, setPresetCre] = useState("");
  const [fNome, setFNome] = useState("");
  const [fApelido, setFApelido] = useState("");
  const [fCidade, setFCidade] = useState("");
  const [fEstado, setFEstado] = useState("DF");
  const [fEndereco, setFEndereco] = useState("");
  const [fCnpj, setFCnpj] = useState("");
  const [fSetores, setFSetores] = useState(SIGLAS_SETORES);

  // Form Chefe
  const [cPapel, setCPapel] = useState("");
  const [cNome, setCNome] = useState("");
  const [cCpf, setCCpf] = useState("");
  const [cEmail, setCEmail] = useState("");

  const [salvando, setSalvando] = useState(false);
  const [linkCopiado, setLinkCopiado] = useState(false);
  const copyTimer = useRef(null);

  const mostrarMensagem = useCallback((texto, tipo = "sucesso") => {
    setMensagem({ texto, tipo });
    if (msgTimer.current) clearTimeout(msgTimer.current);
    msgTimer.current = setTimeout(() => setMensagem({ texto: "", tipo: "" }), 7000);
  }, []);

  useEffect(() => () => {
    if (msgTimer.current) clearTimeout(msgTimer.current);
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);

  // ── Fetch ──────────────────────────────────
  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [regRes, chRes] = await Promise.all([
        api.get("/api/plataforma/regionais"),
        api.get("/api/plataforma/chefes"),
      ]);
      const listaReg = Array.isArray(regRes.data) ? regRes.data : regRes.data?.regionais || [];
      setRegionais(listaReg);
      setChefes(chRes.data?.chefes || []);
      setRegionalSelId((atual) => {
        if (atual && listaReg.some((r) => r.id === atual)) return atual;
        const primeira = listaReg.find((r) => r.status !== "cancelada") || listaReg[0];
        return primeira ? primeira.id : null;
      });
    } catch {
      mostrarMensagem("Erro ao carregar as Regionais.", "erro");
    } finally {
      setLoading(false);
    }
  }, [mostrarMensagem]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // ── Derivados ──────────────────────────────
  const regionaisFiltradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return regionais;
    return regionais.filter((r) => {
      const nomesChefes = chefes
        .filter((c) => c.regional_id === r.id && c.situacao !== "desligado")
        .map((c) => c.nome)
        .join(" ");
      return [r.nome, r.apelido, r.codigo_cre, r.cidade, nomesChefes]
        .some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [regionais, chefes, busca]);

  const regionalSel = useMemo(
    () => regionais.find((r) => r.id === regionalSelId) || null,
    [regionais, regionalSelId]
  );

  const setoresSel = useMemo(() => {
    if (!regionalSel) return [];
    const s = Array.isArray(regionalSel.setores) && regionalSel.setores.length ? regionalSel.setores : SIGLAS_SETORES;
    return SIGLAS_SETORES.filter((sig) => s.includes(sig));
  }, [regionalSel]);

  const chefesSel = useMemo(
    () => chefes.filter((c) => c.regional_id === regionalSelId),
    [chefes, regionalSelId]
  );

  // Linha por setor habilitado (titular vigente = não desligado)
  const linhasSetores = useMemo(() => {
    return setoresSel.map((sigla) => {
      const unidade = unidadePorSigla(sigla);
      const titular = chefesSel.find((c) => c.papel === unidade.papelKey && c.situacao !== "desligado") || null;
      return { sigla, unidade, titular };
    });
  }, [setoresSel, chefesSel]);

  const legadosSel = useMemo(
    () => chefesSel.filter((c) => !unidadePorPapel(c.papel) && c.situacao !== "desligado"),
    [chefesSel]
  );
  const desligadosSel = useMemo(() => chefesSel.filter((c) => c.situacao === "desligado"), [chefesSel]);
  const setoresVagos = linhasSetores.filter((l) => !l.titular);

  const resumoRegional = (r) => {
    const lista = chefes.filter((c) => c.regional_id === r.id && c.situacao !== "desligado" && unidadePorPapel(c.papel));
    const setores = Array.isArray(r.setores) && r.setores.length ? r.setores : SIGLAS_SETORES;
    return {
      ativos: lista.filter((c) => c.situacao === "ativo").length,
      pendentes: lista.filter((c) => c.situacao === "pendente").length,
      bloqueados: lista.filter((c) => c.situacao === "bloqueado").length,
      totalSetores: setores.length,
      vagos: Math.max(0, setores.length - lista.length),
    };
  };

  // ── Regional: abrir formulários ─────────────
  const abrirCriarRegional = () => {
    setPresetCre(""); setFNome(""); setFApelido(""); setFCidade(""); setFEstado("DF");
    setFEndereco(""); setFCnpj(""); setFSetores(SIGLAS_SETORES);
    setModalRegional({ modo: "criar" });
  };

  const abrirEditarRegional = (r) => {
    setMenuRegional(null);
    setPresetCre(r.codigo_cre || "");
    setFNome(r.nome || ""); setFApelido(r.apelido || ""); setFCidade(r.cidade || "");
    setFEstado(r.estado || "DF"); setFEndereco(r.endereco || ""); setFCnpj(r.cnpj || "");
    const s = Array.isArray(r.setores) && r.setores.length ? r.setores : SIGLAS_SETORES;
    setFSetores(SIGLAS_SETORES.filter((sig) => s.includes(sig)));
    setModalRegional({ modo: "editar", regional: r });
  };

  const aplicarPresetCre = (codigo) => {
    setPresetCre(codigo);
    const item = CATALOGO_CRES_SEEDF.find((c) => c.codigo === codigo);
    if (item) {
      setFNome(item.nome);
      setFApelido(item.apelido);
      setFCidade(item.cidade);
      setFEstado(item.estado);
    }
  };

  const crescJaCadastradas = useMemo(
    () => new Set(regionais.filter((r) => r.status !== "cancelada").map((r) => String(r.codigo_cre || "").toUpperCase())),
    [regionais]
  );

  const salvarRegional = async (e) => {
    e.preventDefault();
    if (!fNome.trim()) return;
    if (!fSetores.length) {
      mostrarMensagem("Mantenha ao menos um setor habilitado.", "erro");
      return;
    }
    setSalvando(true);
    const payload = {
      nome: fNome.trim(),
      apelido: fApelido.trim() || undefined,
      codigo_cre: presetCre || undefined,
      endereco: fEndereco.trim() || undefined,
      cidade: fCidade.trim() || undefined,
      estado: fEstado.trim() || "DF",
      cnpj: fCnpj.trim() || undefined,
      tipo: fSetores,
    };
    try {
      if (modalRegional?.modo === "editar") {
        await api.put(`/api/plataforma/regionais/${modalRegional.regional.id}`, payload);
        mostrarMensagem("✅ Regional atualizada!");
      } else {
        const { data } = await api.post("/api/plataforma/regionais", payload);
        mostrarMensagem("✅ Regional cadastrada! Agora pré-cadastre os chefes de setor.");
        if (data?.regional_id) setRegionalSelId(data.regional_id);
      }
      setModalRegional(null);
      fetchAll();
    } catch (err) {
      mostrarMensagem(`❌ ${err?.response?.data?.message || "Erro ao salvar Regional."}`, "erro");
    } finally {
      setSalvando(false);
    }
  };

  const confirmarStatusRegional = (r, status) => {
    setMenuRegional(null);
    const meta = {
      bloqueada: { titulo: "Bloquear Regional?", texto: `Os chefes de setor da ${r.apelido || r.nome} perderão o acesso até o desbloqueio.`, acaoLabel: "Sim, bloquear", cor: "bg-orange-500 hover:bg-orange-600" },
      ativa:     { titulo: "Desbloquear Regional?", texto: `Os chefes ativos da ${r.apelido || r.nome} voltarão a acessar o portal.`, acaoLabel: "Sim, desbloquear", cor: "bg-emerald-600 hover:bg-emerald-700" },
      cancelada: { titulo: "Cancelar Regional?", texto: `A ${r.apelido || r.nome} será cancelada permanentemente. É necessário desligar todos os chefes antes.`, acaoLabel: "Sim, cancelar", cor: "bg-red-600 hover:bg-red-700" },
    }[status];
    setModalConfirm({
      ...meta,
      onConfirm: async () => {
        try {
          await api.patch(`/api/plataforma/regionais/${r.id}/status`, { status });
          mostrarMensagem("✅ Situação da Regional atualizada.");
          fetchAll();
        } catch (err) {
          mostrarMensagem(`❌ ${err?.response?.data?.message || "Erro ao alterar status."}`, "erro");
        }
      },
    });
  };

  // ── Chefe: formulários ─────────────────────
  const abrirPreCadastro = (papel = "") => {
    const primeiroVago = papel || setoresVagos[0]?.unidade?.papelKey || "";
    setCPapel(primeiroVago); setCNome(""); setCCpf(""); setCEmail("");
    setModalChefe({ modo: "criar" });
  };

  const abrirEditarChefe = (c) => {
    setCPapel(c.papel); setCNome(c.nome || ""); setCCpf(""); setCEmail(c.email || "");
    setModalChefe({ modo: "editar", chefe: c });
  };

  const abrirSubstituir = (c) => {
    setCPapel(c.papel); setCNome(""); setCCpf(""); setCEmail("");
    setModalChefe({ modo: "substituir", chefe: c });
  };

  const salvarChefe = async (e) => {
    e.preventDefault();
    const modo = modalChefe?.modo;
    if (!cNome.trim()) return;
    if (modo !== "editar") {
      if (!cPapel) { mostrarMensagem("Selecione o setor.", "erro"); return; }
      if (!validarCPF(cCpf)) { mostrarMensagem("❌ CPF inválido. Verifique os dígitos.", "erro"); return; }
    }
    if (!emailOk(cEmail)) { mostrarMensagem("❌ Informe um e-mail válido.", "erro"); return; }

    setSalvando(true);
    try {
      if (modo === "editar") {
        const { data } = await api.put(`/api/plataforma/chefes/${modalChefe.chefe.id}`, {
          nome: cNome.trim(),
          email: cEmail.trim().toLowerCase(),
        });
        mostrarMensagem(`✅ ${data?.message || "Chefe atualizado."}`);
        setModalChefe(null);
      } else {
        const url = modo === "substituir"
          ? `/api/plataforma/chefes/${modalChefe.chefe.id}/substituir`
          : `/api/plataforma/regionais/${regionalSelId}/chefe`;
        const { data } = await api.post(url, {
          nome: cNome.trim(),
          cpf: cCpf.replace(/\D/g, ""),
          email: cEmail.trim().toLowerCase(),
          papel: cPapel,
        });
        setModalChefe(null);
        setLinkCopiado(false);
        setModalConvite(data);
        mostrarMensagem(modo === "substituir" ? "✅ Chefe substituído com sucesso!" : "✅ Chefe de setor pré-cadastrado!");
      }
      fetchAll();
    } catch (err) {
      mostrarMensagem(`❌ ${err?.response?.data?.message || "Erro ao salvar chefe."}`, "erro");
    } finally {
      setSalvando(false);
    }
  };

  const gerarNovoLink = async (c) => {
    try {
      const { data } = await api.post(`/api/plataforma/chefes/${c.id}/regenerar-codigo`);
      setLinkCopiado(false);
      setModalConvite({
        nome: data.chefe_nome || c.nome,
        email: data.email || c.email,
        papel_label: c.papel_label,
        convite_token: data.convite_token,
        expira_em: data.expira_em,
      });
      fetchAll();
    } catch (err) {
      mostrarMensagem(`❌ ${err?.response?.data?.message || "Erro ao gerar link."}`, "erro");
    }
  };

  const confirmarAcaoChefe = (c, acao) => {
    const cfg = {
      bloqueado: {
        titulo: "Bloquear chefe?",
        texto: `${c.nome} perderá o acesso temporariamente. Você poderá reativá-lo depois.`,
        acaoLabel: "Sim, bloquear", cor: "bg-orange-500 hover:bg-orange-600",
        exec: () => api.patch(`/api/plataforma/chefes/${c.id}/status`, { status: "bloqueado" }),
      },
      ativo: {
        titulo: "Reativar chefe?",
        texto: `${c.nome} voltará a acessar o portal da Regional.`,
        acaoLabel: "Sim, reativar", cor: "bg-emerald-600 hover:bg-emerald-700",
        exec: () => api.patch(`/api/plataforma/chefes/${c.id}/status`, { status: "ativo" }),
      },
      desligado: {
        titulo: "Desligar chefe?",
        texto: `${c.nome} será desligado(a) definitivamente do setor. O histórico é preservado e o setor fica livre para um novo titular.`,
        acaoLabel: "Sim, desligar", cor: "bg-red-600 hover:bg-red-700",
        exec: () => api.patch(`/api/plataforma/chefes/${c.id}/status`, { status: "desligado" }),
      },
      excluir: {
        titulo: "Excluir pré-cadastro?",
        texto: `O pré-cadastro de ${c.nome} ainda não foi ativado e será removido. O link enviado deixará de funcionar.`,
        acaoLabel: "Sim, excluir", cor: "bg-red-600 hover:bg-red-700",
        exec: () => api.delete(`/api/plataforma/chefes/${c.id}`),
      },
    }[acao];

    setModalConfirm({
      titulo: cfg.titulo,
      texto: cfg.texto,
      acaoLabel: cfg.acaoLabel,
      cor: cfg.cor,
      onConfirm: async () => {
        try {
          const { data } = await cfg.exec();
          mostrarMensagem(`✅ ${data?.message || "Operação concluída."}`);
          fetchAll();
        } catch (err) {
          mostrarMensagem(`❌ ${err?.response?.data?.message || "Erro na operação."}`, "erro");
        }
      },
    });
  };

  // ── Convite: link e compartilhamento ───────
  const linkConvite = modalConvite?.convite_token
    ? `${window.location.origin}/ativar-diretor?token=${modalConvite.convite_token}`
    : "";

  const copiarLink = () => {
    if (!linkConvite) return;
    navigator.clipboard?.writeText(linkConvite);
    setLinkCopiado(true);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setLinkCopiado(false), 10000);
  };

  const enviarWhatsApp = () => {
    if (!linkConvite) return;
    const texto =
      `Olá, ${modalConvite?.nome || ""}! Você foi pré-cadastrado(a) como ${modalConvite?.papel_label || "Chefe de Setor"} ` +
      `no portal Educa.Melhor.\n\nAtive sua conta pelo link abaixo (válido por 72h). ` +
      `O código de verificação será enviado para o seu e-mail ${modalConvite?.email || "cadastrado"}:\n${linkConvite}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener,noreferrer");
  };

  // ── Opções de setor no formulário de pré-cadastro ──
  const opcoesSetorCriar = linhasSetores.filter((l) => !l.titular);

  // ── Modal 2 Abas: Vincular Escolas Existentes + Nova Escola nesta CRE ──
  const carregarEscolasParaModal = useCallback(async (regAlvo) => {
    if (!regAlvo?.id) return;
    setLoadingEscolasModal(true);
    try {
      const { data } = await api.get("/api/plataforma/escolas");
      const todas = Array.isArray(data) ? data : data?.escolas || [];
      const publicas = todas.filter(
        (e) => e.origem !== "particular" && e.status !== "cancelada"
      );
      setEscolasPublicas(publicas);
      const jaDestaCre = new Set(
        publicas
          .filter((e) => Number(e.regional_id) === Number(regAlvo.id))
          .map((e) => Number(e.id))
      );
      setIniciaisIds(jaDestaCre);
      setSelecionadasIds(new Set(jaDestaCre));
    } catch {
      mostrarMensagem("Erro ao carregar lista de escolas públicas.", "erro");
    } finally {
      setLoadingEscolasModal(false);
    }
  }, [mostrarMensagem]);

  const resetFormNovaEscolaCre = (regAlvo) => {
    setNeNome("");
    setNeApelido("");
    setNeCidade(regAlvo?.cidade || "Brasília");
    setNeEstado(regAlvo?.estado || "DF");
    setNeEndereco("");
    setNeCnpj("");
    setNeTipos([]);
    setNeAplicarTemplate(true);
  };

  const abrirModalEscolasRegional = (regAlvo, abaInicial = "vincular") => {
    if (!regAlvo) return;
    setMenuRegional(null);
    setRegionalSelId(regAlvo.id);
    setModalEscolasReg(regAlvo);
    setAbaModalEscolas(abaInicial);
    setBuscaEscolaModal("");
    setFiltroEscolaModal("todas");
    resetFormNovaEscolaCre(regAlvo);
    carregarEscolasParaModal(regAlvo);
  };

  const toggleSelecaoEscola = (escolaId) => {
    const idNum = Number(escolaId);
    setSelecionadasIds((prev) => {
      const next = new Set(prev);
      if (next.has(idNum)) next.delete(idNum);
      else next.add(idNum);
      return next;
    });
  };

  const escolasModalFiltradas = useMemo(() => {
    if (!modalEscolasReg) return [];
    const q = buscaEscolaModal.trim().toLowerCase();
    return escolasPublicas.filter((esc) => {
      const idNum = Number(esc.id);
      const destaCre = Number(esc.regional_id) === Number(modalEscolasReg.id) || selecionadasIds.has(idNum);
      const semCre = !esc.regional_id;
      if (filtroEscolaModal === "sem_cre" && !semCre) return false;
      if (filtroEscolaModal === "nesta_cre" && !destaCre) return false;
      if (!q) return true;
      return [esc.nome, esc.apelido, esc.cidade, esc.cnpj, esc.regional_apelido, String(esc.id)]
        .some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [modalEscolasReg, escolasPublicas, buscaEscolaModal, filtroEscolaModal, selecionadasIds]);

  const diffVinculos = useMemo(() => {
    const vincular = [];
    const desvincular = [];
    selecionadasIds.forEach((id) => {
      if (!iniciaisIds.has(id)) vincular.push(id);
    });
    iniciaisIds.forEach((id) => {
      if (!selecionadasIds.has(id)) desvincular.push(id);
    });
    return { vincular, desvincular, totalAlteracoes: vincular.length + desvincular.length };
  }, [selecionadasIds, iniciaisIds]);

  const marcarVisiveisSemCre = () => {
    setSelecionadasIds((prev) => {
      const next = new Set(prev);
      escolasModalFiltradas.forEach((esc) => {
        if (!esc.regional_id) next.add(Number(esc.id));
      });
      return next;
    });
  };

  const salvarVinculosLote = async () => {
    if (!modalEscolasReg || diffVinculos.totalAlteracoes === 0) return;
    setSalvandoVinculos(true);
    try {
      const { data } = await api.put(`/api/plataforma/regionais/${modalEscolasReg.id}/escolas`, {
        vincular_ids: diffVinculos.vincular,
        desvincular_ids: diffVinculos.desvincular,
      });
      mostrarMensagem(`✅ ${data?.message || "Escolas vinculadas com sucesso!"}`);
      setModalEscolasReg(null);
      fetchAll();
    } catch (err) {
      mostrarMensagem(`❌ ${err?.response?.data?.message || "Erro ao salvar vínculos."}`, "erro");
    } finally {
      setSalvandoVinculos(false);
    }
  };

  const handleSincronizarCatalogoSeedf = async () => {
    if (!modalEscolasReg || sincronizandoSeedf) return;
    setSincronizandoSeedf(true);
    try {
      const { data } = await api.post(
        `/api/plataforma/regionais/${modalEscolasReg.id}/sincronizar-catalogo-seedf`
      );
      mostrarMensagem(`✅ ${data?.message || "Catálogo oficial SEEDF sincronizado com sucesso!"}`);
      await Promise.all([fetchAll(), carregarEscolasParaModal(modalEscolasReg)]);
      setFiltroEscolaModal("nesta_cre");
    } catch (err) {
      mostrarMensagem(
        `❌ ${err?.response?.data?.message || "Erro ao sincronizar catálogo oficial SEEDF."}`,
        "erro"
      );
    } finally {
      setSincronizandoSeedf(false);
    }
  };

  const handleCriarNovaEscolaNaCre = async (e) => {
    e.preventDefault();
    if (!modalEscolasReg || !neNome.trim()) return;
    setSalvandoNovaEscola(true);
    try {
      const { data } = await api.post("/api/plataforma/escolas", {
        nome: neNome.trim(),
        apelido: neApelido.trim() || undefined,
        endereco: neEndereco.trim() || undefined,
        cidade: neCidade.trim() || undefined,
        estado: neEstado.trim() || "DF",
        cnpj: neCnpj.trim() || undefined,
        tipo: neTipos.length ? neTipos : undefined,
        origem: "publica",
        regional_id: Number(modalEscolasReg.id),
      });
      if (neAplicarTemplate && data?.escola_id) {
        await api.post(`/api/plataforma/modulos/${data.escola_id}/aplicar-template`).catch(() => {});
      }
      mostrarMensagem(
        `✅ Escola "${neNome.trim()}" cadastrada e já vinculada à ${modalEscolasReg.apelido || modalEscolasReg.nome}!`
      );
      resetFormNovaEscolaCre(modalEscolasReg);
      await Promise.all([fetchAll(), carregarEscolasParaModal(modalEscolasReg)]);
      setAbaModalEscolas("vincular");
      setFiltroEscolaModal("nesta_cre");
    } catch (err) {
      mostrarMensagem(`❌ ${err?.response?.data?.message || "Erro ao cadastrar escola."}`, "erro");
    } finally {
      setSalvandoNovaEscola(false);
    }
  };

  // ═══════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════
  const algumModal = modalRegional || modalChefe || modalConfirm || modalConvite || modalEscolasReg;

  return (
    <div className="w-full p-4 sm:p-6 lg:p-8">
      {/* ── Cabeçalho ── */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Regionais de Ensino</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Cadastre cada CRE que aderir ao sistema e pré-cadastre os respectivos Chefes de Setor.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMostrarGuia((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition"
          >
            🏛️ Entender Setores da Regional
          </button>
          <button
            type="button"
            onClick={abrirCriarRegional}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-5 py-2.5 rounded-lg transition shadow-sm"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Adicionar Regional
          </button>
        </div>
      </div>

      {!algumModal && <div className="mb-4"><Alerta msg={mensagem} /></div>}

      {/* ── Guia dos setores ── */}
      {mostrarGuia && (
        <div className="mb-5 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
          <p className="text-sm text-slate-700 mb-3">
            Cada Regional é formada por setores. O CEO pré-cadastra <strong>um Chefe por setor</strong>.
            O(a) Coordenador(a) Geral da CRE não é cadastrado(a) no portal.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {UNIDADES_CRE_SEEDF.map((u) => (
              <div key={u.sigla} className="bg-white rounded-xl border border-slate-200 p-3">
                <div className="text-lg">{u.icone}</div>
                <div className="font-bold text-sm text-slate-800 mt-1">{u.areaCurta}</div>
                <div className="text-[11px] font-semibold text-indigo-600">{u.sigla}</div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{u.resumo}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Busca ── */}
      <div className="mb-4 relative">
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
        </svg>
        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar Regional por nome, código, cidade ou nome do chefe..."
          className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-lg text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white"
        />
      </div>

      {loading ? (
        <div className="flex justify-center p-12 text-slate-500">Carregando...</div>
      ) : regionais.length === 0 ? (
        <div className="text-center p-16 text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-300">
          <p className="text-lg font-semibold text-slate-700 mb-1">Nenhuma Regional cadastrada</p>
          <p className="text-sm mb-4">Cadastre a primeira CRE que aderiu ao sistema.</p>
          <button
            onClick={abrirCriarRegional}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-5 py-2.5 rounded-lg transition"
          >
            + Adicionar Regional
          </button>
        </div>
      ) : (
        <>
          {/* ═══ CARDS DAS REGIONAIS ═══ */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 mb-6">
            {regionaisFiltradas.map((r) => {
              const sel = r.id === regionalSelId;
              const res = resumoRegional(r);
              const st = STATUS_REGIONAL_META[r.status] || STATUS_REGIONAL_META.ativa;
              const cancelada = r.status === "cancelada";
              return (
                <div
                  key={r.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setRegionalSelId(r.id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setRegionalSelId(r.id); } }}
                  className={`relative text-left rounded-2xl border-2 p-4 cursor-pointer transition-all bg-white ${
                    sel
                      ? "border-indigo-500 shadow-lg ring-4 ring-indigo-100"
                      : "border-slate-200 hover:border-indigo-300 hover:shadow-md"
                  } ${cancelada ? "opacity-60" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">🏛️</span>
                        <span className="font-bold text-slate-800 truncate">{r.apelido || r.nome}</span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {r.codigo_cre ? `${r.codigo_cre} • ` : ""}{r.cidade || "—"}{r.estado ? ` / ${r.estado}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${st.cls}`}>{st.label}</span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setMenuRegional(menuRegional === r.id ? null : r.id); }}
                        className="w-7 h-7 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
                        title="Ações da Regional"
                      >
                        <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-4">
                    <div className="rounded-lg bg-emerald-50 border border-emerald-100 px-2 py-1.5 text-center">
                      <div className="text-base font-bold text-emerald-700">{res.ativos}</div>
                      <div className="text-[10px] font-semibold text-emerald-700/80 uppercase">Ativos</div>
                    </div>
                    <div className="rounded-lg bg-amber-50 border border-amber-100 px-2 py-1.5 text-center">
                      <div className="text-base font-bold text-amber-700">{res.pendentes}</div>
                      <div className="text-[10px] font-semibold text-amber-700/80 uppercase">Pendentes</div>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-200 px-2 py-1.5 text-center">
                      <div className="text-base font-bold text-slate-600">{res.vagos}</div>
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">Vagos</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-3 text-xs">
                    <button
                      type="button"
                      disabled={cancelada}
                      onClick={(e) => {
                        e.stopPropagation();
                        abrirModalEscolasRegional(r);
                      }}
                      className={`underline-offset-2 hover:underline text-left ${
                        Number(r.total_escolas) > 0 ? "text-indigo-600 font-medium" : "text-rose-600 font-medium"
                      }`}
                    >
                      {Number(r.total_escolas) > 0 ? `🏫 ${r.total_escolas} escola(s) vinculada(s)` : "⚠ Nenhuma escola vinculada"}
                    </button>
                    <span className="text-slate-400">{res.totalSetores} setores</span>
                  </div>

                  {/* Menu de ações da Regional */}
                  {menuRegional === r.id && (
                    <>
                      <div className="fixed inset-0 z-[60]" onClick={(e) => { e.stopPropagation(); setMenuRegional(null); }} />
                      <div
                        className="absolute right-3 top-12 z-[70] w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button onClick={() => abrirEditarRegional(r)} className="w-full text-left px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50">
                          ✏️ Editar dados da Regional
                        </button>
                        <button
                          onClick={() => { setMenuRegional(null); navigate(`/plataforma/modulos?esfera=cre&regional=${r.id}`); }}
                          className="w-full text-left px-4 py-2.5 text-sm text-purple-700 hover:bg-purple-50 font-medium"
                        >
                          🎛️ Modular acessos da CRE
                        </button>
                        {r.status !== "cancelada" && (
                          <button
                            onClick={() => abrirModalEscolasRegional(r)}
                            className="w-full text-left px-4 py-2.5 text-sm text-indigo-700 hover:bg-indigo-50 font-medium"
                          >
                            🏫 Vincular / Nova escola
                          </button>
                        )}
                        <div className="border-t border-slate-100 my-1" />
                        {r.status === "ativa" && (
                          <button onClick={() => confirmarStatusRegional(r, "bloqueada")} className="w-full text-left px-4 py-2.5 text-sm text-orange-600 hover:bg-orange-50">
                            🔒 Bloquear Regional
                          </button>
                        )}
                        {r.status === "bloqueada" && (
                          <button onClick={() => confirmarStatusRegional(r, "ativa")} className="w-full text-left px-4 py-2.5 text-sm text-emerald-600 hover:bg-emerald-50">
                            🔓 Desbloquear Regional
                          </button>
                        )}
                        {r.status !== "cancelada" && (
                          <button onClick={() => confirmarStatusRegional(r, "cancelada")} className="w-full text-left px-4 py-2.5 text-sm text-red-600 hover:bg-red-50">
                            ⛔ Cancelar Regional
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
            {regionaisFiltradas.length === 0 && (
              <div className="col-span-full text-center p-8 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                Nenhuma Regional encontrada para "{busca}".
              </div>
            )}
          </div>

          {/* ═══ TABELA DE CHEFES DA REGIONAL SELECIONADA ═══ */}
          {regionalSel && (
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50/70">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">Chefes de Setor</div>
                  <h2 className="text-lg font-bold text-slate-800">{regionalSel.apelido || regionalSel.nome}</h2>
                  {regionalSel.apelido && regionalSel.apelido !== regionalSel.nome && (
                    <div className="text-xs text-slate-500">{regionalSel.nome}</div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {desligadosSel.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMostrarDesligados((v) => !v)}
                      className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      {mostrarDesligados ? "Ocultar histórico" : `Histórico de desligados (${desligadosSel.length})`}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={regionalSel.status === "cancelada"}
                    onClick={() => abrirModalEscolasRegional(regionalSel)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-sm font-semibold transition disabled:opacity-40"
                  >
                    🏫 Escolas da Regional ({Number(regionalSel.total_escolas) || 0})
                  </button>
                  <button
                    type="button"
                    disabled={regionalSel.status === "cancelada" || setoresVagos.length === 0}
                    onClick={() => abrirPreCadastro()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
                    title={setoresVagos.length === 0 ? "Todos os setores habilitados já possuem chefe" : ""}
                  >
                    + Pré-cadastrar Chefe de Setor
                  </button>
                </div>
              </div>

              {/* Alertas operacionais */}
              {(Number(regionalSel.total_escolas) === 0 || regionalSel.status !== "ativa") && (
                <div className="px-5 pt-4 space-y-2">
                  {regionalSel.status !== "ativa" && (
                    <div className="text-sm rounded-lg border border-orange-200 bg-orange-50 text-orange-800 px-3 py-2">
                      Esta Regional está <strong>{(STATUS_REGIONAL_META[regionalSel.status] || {}).label}</strong>: os chefes não conseguem acessar o portal.
                    </div>
                  )}
                  {Number(regionalSel.total_escolas) === 0 && (
                    <div className="text-sm rounded-lg border border-rose-200 bg-rose-50 text-rose-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Nenhuma escola pública está vinculada a esta Regional. Os chefes verão o portal vazio até que as escolas sejam vinculadas.
                      </span>
                      <button
                        type="button"
                        onClick={() => abrirModalEscolasRegional(regionalSel)}
                        className="px-3.5 py-1.5 rounded-md bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                      >
                        Vincular escolas
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="overflow-x-auto p-2 sm:p-4">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead>
                    <tr className="text-left text-slate-600">
                      <th className="px-3 py-3 font-semibold">Setor</th>
                      <th className="px-3 py-3 font-semibold">Chefe</th>
                      <th className="px-3 py-3 font-semibold">CPF</th>
                      <th className="px-3 py-3 font-semibold">E-mail (login)</th>
                      <th className="px-3 py-3 font-semibold">Situação</th>
                      <th className="px-3 py-3 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {linhasSetores.map(({ sigla, unidade, titular }) => (
                      <tr key={sigla} className="hover:bg-slate-50/70">
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-semibold ${unidade.cor}`}>
                            {unidade.icone} {unidade.areaCurta} ({sigla})
                          </span>
                        </td>
                        {titular ? (
                          <>
                            <td className="px-3 py-3 font-semibold text-slate-800">{titular.nome}</td>
                            <td className="px-3 py-3 text-slate-600 whitespace-nowrap">{mascararCPF(titular.cpf)}</td>
                            <td className="px-3 py-3 text-slate-600">{titular.email || <span className="italic text-rose-500">sem e-mail</span>}</td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${SITUACAO_META[titular.situacao]?.cls}`}>
                                {SITUACAO_META[titular.situacao]?.label}
                              </span>
                              {titular.situacao === "pendente" && titular.convite_expira_em && (
                                <div className={`text-[11px] mt-1 ${titular.convite_expirado ? "text-rose-600 font-semibold" : "text-slate-400"}`}>
                                  {titular.convite_expirado
                                    ? "Link expirado"
                                    : `Link até ${new Date(titular.convite_expira_em).toLocaleString("pt-BR")}`}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex flex-wrap justify-end gap-1.5">
                                {titular.situacao === "pendente" && (
                                  <>
                                    <button onClick={() => gerarNovoLink(titular)} className="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold hover:bg-indigo-100">
                                      🔗 Novo link
                                    </button>
                                    <button onClick={() => abrirEditarChefe(titular)} className="px-2.5 py-1 rounded-md bg-white text-slate-700 border border-slate-200 text-xs font-semibold hover:bg-slate-50">
                                      Editar
                                    </button>
                                    <button onClick={() => confirmarAcaoChefe(titular, "excluir")} className="px-2.5 py-1 rounded-md bg-white text-red-600 border border-red-200 text-xs font-semibold hover:bg-red-50">
                                      Excluir
                                    </button>
                                  </>
                                )}
                                {titular.situacao === "ativo" && (
                                  <>
                                    <button onClick={() => abrirEditarChefe(titular)} className="px-2.5 py-1 rounded-md bg-white text-slate-700 border border-slate-200 text-xs font-semibold hover:bg-slate-50">
                                      Editar
                                    </button>
                                    <button onClick={() => abrirSubstituir(titular)} className="px-2.5 py-1 rounded-md bg-white text-indigo-700 border border-indigo-200 text-xs font-semibold hover:bg-indigo-50">
                                      Substituir
                                    </button>
                                    <button onClick={() => confirmarAcaoChefe(titular, "bloqueado")} className="px-2.5 py-1 rounded-md bg-white text-orange-600 border border-orange-200 text-xs font-semibold hover:bg-orange-50">
                                      Bloquear
                                    </button>
                                    <button onClick={() => confirmarAcaoChefe(titular, "desligado")} className="px-2.5 py-1 rounded-md bg-white text-red-600 border border-red-200 text-xs font-semibold hover:bg-red-50">
                                      Desligar
                                    </button>
                                  </>
                                )}
                                {titular.situacao === "bloqueado" && (
                                  <>
                                    <button onClick={() => confirmarAcaoChefe(titular, "ativo")} className="px-2.5 py-1 rounded-md bg-white text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-50">
                                      Reativar
                                    </button>
                                    <button onClick={() => abrirSubstituir(titular)} className="px-2.5 py-1 rounded-md bg-white text-indigo-700 border border-indigo-200 text-xs font-semibold hover:bg-indigo-50">
                                      Substituir
                                    </button>
                                    <button onClick={() => confirmarAcaoChefe(titular, "desligado")} className="px-2.5 py-1 rounded-md bg-white text-red-600 border border-red-200 text-xs font-semibold hover:bg-red-50">
                                      Desligar
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-3 py-3 text-slate-400 italic" colSpan={4}>Setor vago — nenhum chefe pré-cadastrado</td>
                            <td className="px-3 py-3 text-right">
                              <button
                                disabled={regionalSel.status === "cancelada"}
                                onClick={() => abrirPreCadastro(unidade.papelKey)}
                                className="px-3 py-1 rounded-md bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-40"
                              >
                                + Pré-cadastrar
                              </button>
                            </td>
                          </>
                        )}
                      </tr>
                    ))}

                    {/* Registros legados (Coordenação Geral) — apenas para encerramento */}
                    {legadosSel.map((c) => (
                      <tr key={`leg-${c.id}`} className="bg-slate-50/60">
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-semibold bg-slate-100 text-slate-600 border-slate-200">
                            🏛️ Coordenação Geral (legado)
                          </span>
                        </td>
                        <td className="px-3 py-3 font-semibold text-slate-700">{c.nome}</td>
                        <td className="px-3 py-3 text-slate-500">{mascararCPF(c.cpf)}</td>
                        <td className="px-3 py-3 text-slate-500">{c.email || "—"}</td>
                        <td className="px-3 py-3">
                          <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${SITUACAO_META[c.situacao]?.cls}`}>
                            {SITUACAO_META[c.situacao]?.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            onClick={() => confirmarAcaoChefe(c, c.situacao === "pendente" ? "excluir" : "desligado")}
                            className="px-2.5 py-1 rounded-md bg-white text-red-600 border border-red-200 text-xs font-semibold hover:bg-red-50"
                          >
                            {c.situacao === "pendente" ? "Excluir" : "Desligar"}
                          </button>
                        </td>
                      </tr>
                    ))}

                    {mostrarDesligados && desligadosSel.map((c) => (
                      <tr key={`des-${c.id}`} className="opacity-60">
                        <td className="px-3 py-3 whitespace-nowrap text-xs text-slate-500">
                          {(unidadePorPapel(c.papel) || {}).areaCurta || "Coordenação Geral"} ({c.setor_sigla})
                        </td>
                        <td className="px-3 py-3 text-slate-600">{c.nome}</td>
                        <td className="px-3 py-3 text-slate-500">{mascararCPF(c.cpf)}</td>
                        <td className="px-3 py-3 text-slate-500">{c.email || "—"}</td>
                        <td className="px-3 py-3">
                          <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${SITUACAO_META.desligado.cls}`}>
                            Desligado {c.desligado_em ? `em ${new Date(c.desligado_em).toLocaleDateString("pt-BR")}` : ""}
                          </span>
                        </td>
                        <td className="px-3 py-3" />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ═══ MODAL: REGIONAL (CRIAR / EDITAR) ═══ */}
      {modalRegional && (
        <Modal
          titulo={modalRegional.modo === "editar" ? "Editar Regional" : "Adicionar Regional"}
          subtitulo="Coordenação Regional de Ensino (SEEDF) que aderiu ao sistema"
          onClose={() => setModalRegional(null)}
        >
          <form onSubmit={salvarRegional} className="p-6 space-y-4">
            <Alerta msg={mensagem} />

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Selecionar CRE do catálogo SEEDF</label>
              <select value={presetCre} onChange={(e) => aplicarPresetCre(e.target.value)} className={inputCls}>
                <option value="">— Cadastro manual —</option>
                {CATALOGO_CRES_SEEDF.map((c) => {
                  const usada = crescJaCadastradas.has(c.codigo) && c.codigo !== (modalRegional.regional?.codigo_cre || "");
                  return (
                    <option key={c.codigo} value={c.codigo} disabled={usada}>
                      {c.apelido} {usada ? "(já cadastrada)" : ""}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nome oficial *</label>
              <input type="text" required value={fNome} onChange={(e) => setFNome(e.target.value)} className={inputCls}
                placeholder="Coordenação Regional de Ensino de Planaltina" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nome curto</label>
                <input type="text" value={fApelido} onChange={(e) => setFApelido(e.target.value)} className={inputCls} placeholder="CRE Planaltina" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">CNPJ</label>
                <input type="text" value={fCnpj} onChange={(e) => setFCnpj(fmtCNPJ(e.target.value))} className={inputCls} placeholder="00.000.000/0001-00" maxLength={18} />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Endereço</label>
              <input type="text" value={fEndereco} onChange={(e) => setFEndereco(e.target.value)} className={inputCls} />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">Cidade / Região</label>
                <input type="text" value={fCidade} onChange={(e) => setFCidade(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">UF</label>
                <input type="text" value={fEstado} maxLength={2} onChange={(e) => setFEstado(e.target.value.toUpperCase().slice(0, 2))} className={inputCls} />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Setores que utilizarão o portal</label>
              <p className="text-xs text-slate-500 mb-2">Apenas setores habilitados podem receber chefe e acessar o portal da CRE.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {UNIDADES_CRE_SEEDF.map((u) => {
                  const ativo = fSetores.includes(u.sigla);
                  return (
                    <button
                      key={u.sigla}
                      type="button"
                      onClick={() => setFSetores((prev) => (prev.includes(u.sigla) ? prev.filter((s) => s !== u.sigla) : [...prev, u.sigla]))}
                      className={`text-left px-3 py-2 rounded-lg border-2 text-sm transition ${
                        ativo ? "border-indigo-500 bg-indigo-50 text-slate-800" : "border-slate-200 bg-white text-slate-500"
                      }`}
                    >
                      <span className="font-semibold">{u.icone} {u.areaCurta}</span>
                      <span className="text-xs ml-1">({u.sigla})</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setModalRegional(null)} className="flex-1 border border-slate-300 text-slate-700 font-medium py-2.5 rounded-lg hover:bg-slate-50">
                Cancelar
              </button>
              <button type="submit" disabled={salvando} className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2.5 rounded-lg disabled:opacity-50">
                {salvando ? "Salvando..." : modalRegional.modo === "editar" ? "Salvar alterações" : "Cadastrar Regional"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ═══ MODAL: CHEFE (PRÉ-CADASTRO / EDITAR / SUBSTITUIR) ═══ */}
      {modalChefe && regionalSel && (
        <Modal
          titulo={
            modalChefe.modo === "editar"
              ? "Editar Chefe de Setor"
              : modalChefe.modo === "substituir"
              ? "Substituir Chefe de Setor"
              : "Pré-cadastrar Chefe de Setor"
          }
          subtitulo={regionalSel.apelido || regionalSel.nome}
          onClose={() => setModalChefe(null)}
        >
          <form onSubmit={salvarChefe} className="p-6 space-y-4">
            <Alerta msg={mensagem} />

            {modalChefe.modo === "substituir" && (
              <div className="text-sm rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 px-3 py-2">
                <strong>{modalChefe.chefe.nome}</strong> será desligado(a) e o novo titular receberá um link de ativação.
                A operação é única: se algo falhar, nada é alterado.
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Setor *</label>
              {modalChefe.modo === "criar" ? (
                <select value={cPapel} onChange={(e) => setCPapel(e.target.value)} className={inputCls} required>
                  <option value="">— Selecione o setor vago —</option>
                  {opcoesSetorCriar.map(({ sigla, unidade }) => (
                    <option key={sigla} value={unidade.papelKey}>
                      {unidade.icone} {unidade.areaCurta} ({sigla})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="px-3 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-medium">
                  {(unidadePorPapel(cPapel) || {}).icone} {(unidadePorPapel(cPapel) || {}).nome || cPapel}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nome completo *</label>
              <input type="text" required value={cNome} onChange={(e) => setCNome(e.target.value)} className={inputCls} placeholder="Nome do(a) chefe" />
            </div>

            {modalChefe.modo !== "editar" && (
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">CPF *</label>
                <input
                  type="text"
                  required
                  value={cCpf}
                  onChange={(e) => setCCpf(fmtCPF(e.target.value))}
                  maxLength={14}
                  placeholder="000.000.000-00"
                  className={`${inputCls} ${cCpf.replace(/\D/g, "").length === 11 && !validarCPF(cCpf) ? "border-red-400 bg-red-50" : ""}`}
                />
                {cCpf.replace(/\D/g, "").length === 11 && !validarCPF(cCpf) && (
                  <p className="text-xs text-red-500 mt-1">⚠ CPF inválido — verifique os dígitos.</p>
                )}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">E-mail *</label>
              <input
                type="email"
                required
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                disabled={modalChefe.modo === "editar" && modalChefe.chefe?.situacao !== "pendente"}
                className={`${inputCls} disabled:bg-slate-100 disabled:text-slate-500`}
                placeholder="seu.email@email.com.br"
              />
              <p className="text-xs text-slate-500 mt-1">
                {modalChefe.modo === "editar" && modalChefe.chefe?.situacao !== "pendente"
                  ? "Este e-mail é o login de uma conta já ativada e não pode ser alterado."
                  : "O código de ativação será enviado somente para este e-mail. Quem não tiver acesso a ele não conseguirá ativar a conta."}
              </p>
            </div>

            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setModalChefe(null)} className="flex-1 border border-slate-300 text-slate-700 font-medium py-2.5 rounded-lg hover:bg-slate-50">
                Cancelar
              </button>
              <button type="submit" disabled={salvando} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2.5 rounded-lg disabled:opacity-50">
                {salvando
                  ? "Salvando..."
                  : modalChefe.modo === "editar"
                  ? "Salvar alterações"
                  : modalChefe.modo === "substituir"
                  ? "Confirmar substituição"
                  : "Pré-cadastrar e gerar link"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ═══ MODAL: CONVITE GERADO ═══ */}
      {modalConvite && (
        <Modal titulo="Convite Gerado" subtitulo={`${modalConvite.nome || ""} • ${modalConvite.papel_label || ""}`} onClose={() => setModalConvite(null)}>
          <div className="p-6 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Link de ativação</div>
              <input
                readOnly
                value={linkConvite}
                onClick={(e) => e.target.select()}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono bg-white text-slate-700"
              />
              <div className="text-xs text-slate-500 mt-2">
                Expira em: {modalConvite.expira_em ? new Date(modalConvite.expira_em).toLocaleString("pt-BR") : "72h"}
              </div>
              <div className="text-xs text-indigo-700 mt-1 font-medium">
                🔒 Vinculado ao e-mail: {modalConvite.email || "—"}
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={copiarLink}
                className={`flex-1 font-semibold py-2.5 rounded-lg text-white transition ${linkCopiado ? "bg-emerald-600" : "bg-teal-700 hover:bg-teal-800"}`}
              >
                {linkCopiado ? "✓ Link copiado" : "Copiar link"}
              </button>
              <button onClick={enviarWhatsApp} className="flex-1 bg-green-600 hover:bg-green-700 text-white font-semibold py-2.5 rounded-lg">
                Enviar via WhatsApp
              </button>
            </div>
            <button onClick={() => setModalConvite(null)} className="w-full border border-slate-300 text-slate-700 font-medium py-2.5 rounded-lg hover:bg-slate-50">
              Fechar
            </button>
          </div>
        </Modal>
      )}

      {/* ═══ MODAL HÍBRIDO (2 ABAS): ESCOLAS DA REGIONAL (VINCULAR EM LOTE + NOVA ESCOLA) ═══ */}
      {modalEscolasReg && (
        <Modal
          titulo={`Escolas da Regional — ${modalEscolasReg.apelido || modalEscolasReg.nome}`}
          subtitulo="Vincule escolas públicas já existentes no portal ou cadastre uma nova unidade direto nesta CRE"
          onClose={() => setModalEscolasReg(null)}
          largura="max-w-2xl"
        >
          <div className="px-6 pt-4">
            <Alerta msg={mensagem} />
            {/* Sincronização em 1 Clique do Catálogo Oficial SEEDF / DODF desta Regional */}
            <div className="mt-3 rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-violet-50 to-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-700 leading-relaxed">
                <strong className="text-indigo-950 block">
                  🏛️ Catálogo Oficial SEEDF / Diário Oficial (DODF)
                </strong>
                Importa e vincula em 1 clique todas as escolas públicas oficiais desta Regional (preservando unidades já cadastradas sem duplicar).
              </div>
              <button
                type="button"
                disabled={sincronizandoSeedf}
                onClick={handleSincronizarCatalogoSeedf}
                className="shrink-0 px-3.5 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
              >
                {sincronizandoSeedf
                  ? "Sincronizando..."
                  : "⚡ Importar Escolas Oficiais da CRE"}
              </button>
            </div>
            {/* Seletor das 2 Abas */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 bg-slate-100 p-1.5 rounded-xl">
              <button
                type="button"
                onClick={() => setAbaModalEscolas("vincular")}
                className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition ${
                  abaModalEscolas === "vincular"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-800"
                }`}
              >
                🔗 Vincular Escolas já Cadastradas ({selecionadasIds.size})
              </button>
              <button
                type="button"
                onClick={() => setAbaModalEscolas("criar")}
                className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-bold transition ${
                  abaModalEscolas === "criar"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-800"
                }`}
              >
                + Nova Escola nesta CRE
              </button>
            </div>
          </div>

          {abaModalEscolas === "vincular" ? (
            <div className="p-6 space-y-4">
              {/* Busca + Filtros Rápidos */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={buscaEscolaModal}
                  onChange={(e) => setBuscaEscolaModal(e.target.value)}
                  placeholder="Buscar escola pública por nome, sigla, cidade ou CNPJ..."
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={marcarVisiveisSemCre}
                  className="px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold whitespace-nowrap hover:bg-indigo-100 transition"
                >
                  ✓ Marcar visíveis sem CRE
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { k: "todas", label: `Todas Públicas (${escolasPublicas.length})` },
                    {
                      k: "sem_cre",
                      label: `Sem CRE (${escolasPublicas.filter((e) => !e.regional_id).length})`,
                    },
                    {
                      k: "nesta_cre",
                      label: `Marcadas nesta CRE (${selecionadasIds.size})`,
                    },
                  ].map((f) => (
                    <button
                      key={f.k}
                      type="button"
                      onClick={() => setFiltroEscolaModal(f.k)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                        filtroEscolaModal === f.k
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                {diffVinculos.totalAlteracoes > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelecionadasIds(new Set(iniciaisIds))}
                    className="text-xs text-slate-500 hover:text-slate-700 underline"
                  >
                    Desfazer alterações
                  </button>
                )}
              </div>

              {/* Lista de Escolas Públicas com Checkbox */}
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
                {loadingEscolasModal ? (
                  <div className="p-10 text-center text-sm text-slate-500">
                    Carregando escolas públicas cadastradas...
                  </div>
                ) : escolasModalFiltradas.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 space-y-2">
                    <p>Nenhuma escola pública encontrada neste filtro.</p>
                    <button
                      type="button"
                      onClick={() => setAbaModalEscolas("criar")}
                      className="text-xs font-bold text-emerald-700 hover:underline"
                    >
                      Não existe no portal ainda? Cadastre agora na aba "+ Nova Escola nesta CRE" →
                    </button>
                  </div>
                ) : (
                  escolasModalFiltradas.map((esc) => {
                    const idNum = Number(esc.id);
                    const marcada = selecionadasIds.has(idNum);
                    const emOutraCre =
                      esc.regional_id && Number(esc.regional_id) !== Number(modalEscolasReg.id);
                    const tipos = parseTiposEscola(esc.tipo);
                    return (
                      <label
                        key={esc.id}
                        className={`flex items-start justify-between gap-3 px-4 py-3 cursor-pointer transition ${
                          marcada ? "bg-indigo-50/60" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={marcada}
                            onChange={() => toggleSelecaoEscola(idNum)}
                            className="mt-1 h-4 w-4 accent-indigo-600 rounded"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-800 truncate">
                              {esc.nome}
                            </div>
                            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                              {esc.apelido && esc.apelido !== esc.nome && (
                                <span className="font-medium text-slate-600">{esc.apelido} •</span>
                              )}
                              <span>
                                {esc.cidade || "Brasília"} / {esc.estado || "DF"}
                              </span>
                              {tipos.includes("CCMDF") && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  🎖️ CCMDF
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {Number(esc.regional_id) === Number(modalEscolasReg.id) ? (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                              Nesta CRE
                            </span>
                          ) : emOutraCre ? (
                            <span
                              title="Ao marcar e salvar, a escola será transferida para esta CRE"
                              className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800"
                            >
                              {esc.regional_apelido || esc.regional_nome || "Outra CRE"}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">
                              Sem CRE
                            </span>
                          )}
                        </div>
                      </label>
                    );
                  })
                )}
              </div>

              {/* Rodapé de Ação em Lote */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="text-xs text-slate-600">
                  {diffVinculos.totalAlteracoes === 0 ? (
                    <span>Marque ou desmarque as escolas para atualizar o vínculo com esta CRE.</span>
                  ) : (
                    <span>
                      Alterações pendentes:{" "}
                      {diffVinculos.vincular.length > 0 && (
                        <strong className="text-emerald-700 mr-2">
                          +{diffVinculos.vincular.length} para vincular
                        </strong>
                      )}
                      {diffVinculos.desvincular.length > 0 && (
                        <strong className="text-rose-600">
                          −{diffVinculos.desvincular.length} para desvincular
                        </strong>
                      )}
                    </span>
                  )}
                </div>

                <div className="flex gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => setModalEscolasReg(null)}
                    className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
                  >
                    Fechar
                  </button>
                  <button
                    type="button"
                    disabled={salvandoVinculos || diffVinculos.totalAlteracoes === 0}
                    onClick={salvarVinculosLote}
                    className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-40 transition"
                  >
                    {salvandoVinculos ? "Salvando..." : "Salvar Vínculos"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* ═══ ABA 2: CADASTRAR NOVA ESCOLA PÚBLICA DIRETO NESTA CRE ═══ */
            <form onSubmit={handleCriarNovaEscolaNaCre} className="p-6 space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
                🏛️ Esta unidade nascerá automaticamente como <strong>Escola Pública</strong> e já vinculada à{" "}
                <strong>{modalEscolasReg.apelido || modalEscolasReg.nome}</strong>.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Nome da Escola *</label>
                  <input
                    type="text"
                    required
                    value={neNome}
                    onChange={(e) => setNeNome(e.target.value)}
                    placeholder="Ex: CEF 01 de Planaltina"
                    className={inputCls}
                    autoFocus
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Apelido / Sigla</label>
                  <input
                    type="text"
                    value={neApelido}
                    onChange={(e) => setNeApelido(e.target.value)}
                    placeholder="Ex: CEF01_PLAN"
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Cidade</label>
                  <input
                    type="text"
                    value={neCidade}
                    onChange={(e) => setNeCidade(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">UF</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={neEstado}
                    onChange={(e) => setNeEstado(e.target.value.toUpperCase().slice(0, 2))}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">CNPJ (Caixa Escolar / UEx)</label>
                  <input
                    type="text"
                    maxLength={18}
                    value={neCnpj}
                    onChange={(e) => setNeCnpj(fmtCNPJ(e.target.value))}
                    placeholder="00.000.000/0001-00"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Endereço</label>
                <input
                  type="text"
                  value={neEndereco}
                  onChange={(e) => setNeEndereco(e.target.value)}
                  placeholder="Setor Educacional / Quadra..."
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Etapas / Modalidades</label>
                <div className="flex flex-wrap gap-2">
                  {TIPOS_ESCOLA_PUBLICA.map((t) => {
                    const ativo = neTipos.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          setNeTipos((prev) =>
                            prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
                          )
                        }
                        className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                          ativo
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-white text-slate-600 border-slate-300 hover:border-indigo-400"
                        }`}
                      >
                        {t === "CCMDF" ? "🎖️ CCMDF" : t}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={neAplicarTemplate}
                  onChange={(e) => setNeAplicarTemplate(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-emerald-600 rounded"
                />
                <div className="text-xs text-slate-700 leading-relaxed">
                  <strong className="text-slate-900 block">
                    ⚡ Já ativar pacote padrão de módulos (Rede Pública)
                  </strong>
                  Pré-configura automaticamente Direção, Secretaria, Coordenação, Professores e Financeiro Público (PDAF/PDDE).
                </div>
              </label>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAbaModalEscolas("vincular")}
                  className="flex-1 border border-slate-300 text-slate-700 font-medium py-2.5 rounded-lg hover:bg-slate-50"
                >
                  ← Voltar para lista
                </button>
                <button
                  type="submit"
                  disabled={salvandoNovaEscola}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 rounded-lg disabled:opacity-50"
                >
                  {salvandoNovaEscola ? "Cadastrando..." : "Cadastrar e Vincular à CRE"}
                </button>
              </div>
            </form>
          )}
        </Modal>
      )}

      {/* ═══ MODAL: CONFIRMAÇÃO ═══ */}
      {modalConfirm && (
        <Modal titulo={modalConfirm.titulo} onClose={() => setModalConfirm(null)} largura="max-w-sm">
          <div className="p-6">
            <p className="text-sm text-slate-600 mb-5">{modalConfirm.texto}</p>
            <div className="flex gap-3">
              <button onClick={() => setModalConfirm(null)} className="flex-1 border border-slate-300 text-slate-700 font-medium py-2.5 rounded-lg hover:bg-slate-50">
                Voltar
              </button>
              <button
                onClick={async () => {
                  const fn = modalConfirm.onConfirm;
                  setModalConfirm(null);
                  await fn();
                }}
                className={`flex-1 text-white font-medium py-2.5 rounded-lg ${modalConfirm.cor}`}
              >
                {modalConfirm.acaoLabel}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
