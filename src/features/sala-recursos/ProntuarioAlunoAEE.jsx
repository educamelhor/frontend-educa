// src/features/sala-recursos/ProntuarioAlunoAEE.jsx
import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../../services/api";
import {
  ArrowLeftIcon,
  SparklesIcon,
  DocumentTextIcon,
  AcademicCapIcon,
  ClockIcon,
  UserIcon,
  PlusIcon,
  PrinterIcon,
  PencilSquareIcon,
  TrashIcon,
  HeartIcon,
  ShieldCheckIcon,
  InformationCircleIcon,
  CheckCircleIcon,
  MagnifyingGlassPlusIcon,
  XMarkIcon,
  LockClosedIcon,
  ArrowDownTrayIcon,
  EyeIcon,
  PaperClipIcon,
  DevicePhoneMobileIcon
} from "@heroicons/react/24/outline";

import ModalAdequacaoCurricular from "./ModalAdequacaoCurricular";
import ModalConfigAlunoAEE from "./ModalConfigAlunoAEE";
import ModalLaudoMedico from "./ModalLaudoMedico";
import ModalRegistroAtendimento from "./ModalRegistroAtendimento";
import ModalAutenticacaoLaudo from "./ModalAutenticacaoLaudo";
import ModalVisualizadorDocumento from "./ModalVisualizadorDocumento";
import {
  getEnquadramentoMeta,
  getRecursoProvaShortLabel,
  parseRecursosProvaArray,
  OPCOES_TEMPO_ADICIONAL_PCT,
  resolverEhPublicaSeedf
} from "./aeeLegalHelpers";

export default function ProntuarioAlunoAEE() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [aluno, setAluno] = useState(null);
  const [config, setConfig] = useState(null);
  const [laudos, setLaudos] = useState([]);
  const [adequacoes, setAdequacoes] = useState([]);
  const [pdi, setPdi] = useState(null);
  const [atendimentos, setAtendimentos] = useState([]);
  const [perfilInstitucional, setPerfilInstitucional] = useState(null);
  const ehPublicaSeedf = resolverEhPublicaSeedf(perfilInstitucional);

  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [abaAtiva, setAbaAtiva] = useState("adequacoes"); // 'laudos' | 'adequacoes' | 'pdi' | 'atendimentos'

  // Modais
  const [modalAdequacaoOpen, setModalAdequacaoOpen] = useState(false);
  const [editAdequacaoId, setEditAdequacaoId] = useState(null);

  const [modalConfigOpen, setModalConfigOpen] = useState(false);
  
  const [modalLaudoOpen, setModalLaudoOpen] = useState(false);
  const [editLaudo, setEditLaudo] = useState(null);

  // Modais de Segurança e Download Protegido
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalLaudo, setAuthModalLaudo] = useState(null);
  const [authModalModo, setAuthModalModo] = useState("download"); // 'download' | 'view'
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerDoc, setViewerDoc] = useState(null);

  const [modalAtendimentoOpen, setModalAtendimentoOpen] = useState(false);
  const [fotoZoom, setFotoZoom] = useState(null);

  // Fecha fotoZoom ao pressionar tecla ESC
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setFotoZoom(null);
    };
    if (fotoZoom) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [fotoZoom]);

  // PDI form state
  const [salvandoPdi, setSalvandoPdi] = useState(false);
  const [pdiMsg, setPdiMsg] = useState("");
  const [pdiForm, setPdiForm] = useState({
    estudo_caso_pedagogico: "",
    barreiras_identificadas: "",
    diagnostico_pedagogico: "",
    objetivos_gerais: "",
    cronograma_atendimento: "",
    acoes_escola: "",
    acoes_familia: "",
    recursos_acessibilidade: "",
    tempo_adicional_prova_pct: 0,
    autoriza_dispositivo_assistivo_lei_15100: 0,
    finalidade_dispositivo_lei_15100: "",
    status: "ativo"
  });

  const carregarProntuario = async () => {
    if (!id) return;
    setLoading(true);
    setErro("");
    try {
      const res = await api.get(`/api/sala-recursos/alunos/${id}`);
      if (res.data) {
        setAluno(res.data.aluno);
        setConfig(res.data.config);
        setLaudos(res.data.laudos || []);
        setAdequacoes(res.data.adequacoes || []);
        setPdi(res.data.pdi);
        setAtendimentos(res.data.atendimentos || []);
        if (res.data.perfil_institucional) {
          setPerfilInstitucional(res.data.perfil_institucional);
        }

        const pdiDb = res.data.pdi;
        const cfgDb = res.data.config;
        setPdiForm({
          estudo_caso_pedagogico: pdiDb?.estudo_caso_pedagogico || "",
          barreiras_identificadas: pdiDb?.barreiras_identificadas || "",
          diagnostico_pedagogico: pdiDb?.diagnostico_pedagogico || "",
          objetivos_gerais: pdiDb?.objetivos_gerais || "",
          cronograma_atendimento: pdiDb?.cronograma_atendimento || "",
          acoes_escola: pdiDb?.acoes_escola || "",
          acoes_familia: pdiDb?.acoes_familia || "",
          recursos_acessibilidade: pdiDb?.recursos_acessibilidade || "",
          tempo_adicional_prova_pct: Number(
            pdiDb?.tempo_adicional_prova_pct ?? cfgDb?.tempo_adicional_prova_pct ?? 0
          ),
          autoriza_dispositivo_assistivo_lei_15100:
            Number(
              pdiDb?.autoriza_dispositivo_assistivo_lei_15100 ??
                cfgDb?.autoriza_dispositivo_assistivo_lei_15100 ??
                0
            ) === 1
              ? 1
              : 0,
          finalidade_dispositivo_lei_15100:
            pdiDb?.finalidade_dispositivo_lei_15100 ||
            cfgDb?.finalidade_dispositivo_lei_15100 ||
            "",
          status: pdiDb?.status || "ativo"
        });
      }
    } catch (err) {
      console.error("Erro ao carregar prontuário AEE:", err);
      setErro("Não foi possível carregar os dados do prontuário.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    carregarProntuario();
  }, [id]);

  const handleSalvarPdi = async (e) => {
    e.preventDefault();
    if (!id) return;
    setSalvandoPdi(true);
    setPdiMsg("");
    try {
      await api.post(`/api/sala-recursos/pdi/${id}`, pdiForm);
      setPdiMsg("Plano de Desenvolvimento Individual (PDI) salvo com sucesso!");
      setTimeout(() => setPdiMsg(""), 4000);
      carregarProntuario();
    } catch (err) {
      console.error("Erro ao salvar PDI:", err);
      alert("Erro ao salvar PDI: " + (err.response?.data?.message || err.message));
    } finally {
      setSalvandoPdi(false);
    }
  };

  const handleImprimirAdequacao = (adeqId) => {
    const token = localStorage.getItem("token");
    const apiBase = (api.defaults?.baseURL || "").replace(/\/api$/, "");
    window.open(`${apiBase}/api/sala-recursos/adequacoes/${adeqId}/pdf?token=${token}`, "_blank");
  };

  const handleDeleteAdequacao = async (adeqId) => {
    if (!window.confirm("Deseja realmente excluir esta adequação curricular?")) return;
    try {
      await api.delete(`/api/sala-recursos/adequacoes/${adeqId}`);
      carregarProntuario();
    } catch (err) {
      alert("Erro ao excluir adequação: " + (err.response?.data?.message || err.message));
    }
  };

  const handleDeleteLaudo = async (laudoId) => {
    if (!window.confirm("Deseja realmente remover este laudo?")) return;
    try {
      await api.delete(`/api/sala-recursos/laudos/${laudoId}`);
      carregarProntuario();
    } catch (err) {
      alert("Erro ao remover laudo: " + (err.response?.data?.message || err.message));
    }
  };

  // ── Handlers de Autenticação e Download de Laudo Protegido (LGPD) ──
  const handleSolicitarDownload = (l) => {
    setAuthModalLaudo(l);
    setAuthModalModo("download");
    setAuthModalOpen(true);
  };

  const handleSolicitarVisualizacao = (l) => {
    setAuthModalLaudo(l);
    setAuthModalModo("view");
    setAuthModalOpen(true);
  };

  const handleConfirmarAutenticacao = async (senha) => {
    if (!authModalLaudo?.id) return;

    if (authModalModo === "download") {
      const response = await api.post(
        `/api/sala-recursos/laudos/${authModalLaudo.id}/download-protegido`,
        { senha },
        { responseType: "blob" }
      );

      const blob = new Blob([response.data], { type: "application/pdf" });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      const safeTitle = (authModalLaudo.titulo || authModalLaudo.tipo_documento || "Documento_AEE")
        .replace(/[^a-zA-Z0-9_-]/g, "_");
      link.download = `Dossie_AEE_${safeTitle}_${authModalLaudo.aluno_id || "aluno"}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);

      alert("🔒 PDF protegido baixado com sucesso!\n\nPor exigência da LGPD, o arquivo foi criptografado com a sua senha pessoal de login. Digite-a no leitor de PDF (Adobe Reader, celular, navegador) para abri-lo.");
    } else {
      const response = await api.post(
        `/api/sala-recursos/laudos/${authModalLaudo.id}/visualizar-seguro`,
        { senha }
      );

      if (response.data?.ok && response.data?.dataUrl) {
        setViewerDoc({
          dataUrl: response.data.dataUrl,
          filename: response.data.filename,
          laudo: authModalLaudo,
          aluno
        });
        setViewerOpen(true);
      }
    }
  };

  const handleDeleteAtendimento = async (atendId) => {
    if (!window.confirm("Deseja excluir este registro de atendimento?")) return;
    try {
      await api.delete(`/api/sala-recursos/atendimentos/${atendId}`);
      carregarProntuario();
    } catch (err) {
      alert("Erro ao remover atendimento: " + (err.response?.data?.message || err.message));
    }
  };

  const formatDate = (val) => {
    if (!val) return "—";
    try {
      const s = String(val).slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const [y, m, d] = s.split("-");
        return `${d}/${m}/${y}`;
      }
      return new Date(val).toLocaleDateString("pt-BR");
    } catch {
      return "—";
    }
  };

  if (loading && !aluno) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Carregando prontuário da Sala de Recursos...</p>
        </div>
      </div>
    );
  }

  if (erro || !aluno) {
    return (
      <div className="max-w-4xl mx-auto p-6 space-y-4 text-center">
        <div className="p-6 bg-red-50 border border-red-200 rounded-2xl text-red-700">
          <p className="font-bold">{erro || "Aluno não encontrado."}</p>
          <button
            onClick={() => navigate("/sala-recursos")}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-red-700 text-white font-semibold text-sm rounded-xl"
          >
            <ArrowLeftIcon className="w-4 h-4" /> Voltar ao Painel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* Botão de Retorno e Ações */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate("/sala-recursos")}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold shadow-sm transition-colors"
        >
          <ArrowLeftIcon className="w-4 h-4" /> Voltar aos Alunos
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setModalConfigOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            ⚙️ Configurar AEE
          </button>
        </div>
      </div>

      {/* Cartão de Cabeçalho do Estudante */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 rounded-2xl p-6 text-white shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div
              onClick={() => aluno.foto && setFotoZoom(aluno)}
              className={`relative ${aluno.foto ? "cursor-pointer group" : ""}`}
              title={aluno.foto ? "Clique para ampliar a foto do estudante" : aluno.estudante}
            >
              {aluno.foto ? (
                <div className="relative">
                  <img
                    src={aluno.foto}
                    alt={aluno.estudante}
                    className="w-20 h-20 rounded-2xl object-cover border-2 border-white/30 shadow-lg group-hover:ring-2 group-hover:ring-blue-400 group-hover:scale-105 transition-all"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 rounded-2xl flex items-center justify-center transition-opacity">
                    <MagnifyingGlassPlusIcon className="w-6 h-6 text-white" />
                  </div>
                </div>
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-white/10 border-2 border-white/20 flex items-center justify-center font-black text-2xl text-blue-200">
                  {aluno.estudante?.charAt(0) || "?"}
                </div>
              )}
              <span className="absolute -bottom-2 -right-2 px-2 py-0.5 bg-emerald-500 text-white font-black text-[10px] uppercase rounded-full shadow">
                AEE
              </span>
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2.5 mb-1">
                <h1 className="text-2xl font-black tracking-tight">{aluno.estudante}</h1>
                <span className="px-2.5 py-0.5 bg-white/15 rounded-full text-xs font-semibold text-blue-200 border border-white/10">
                  Cód: {aluno.codigo || "—"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-sm text-blue-100/90">
                <span>🎓 Turma: <strong>{aluno.turma_nome || "—"} ({aluno.turma_turno || "—"})</strong></span>
                <span>•</span>
                <span>🎂 Nasc: <strong>{formatDate(aluno.data_nascimento)}</strong></span>
                {config?.professor_aee && (
                  <>
                    <span>•</span>
                    <span>👩‍🏫 AEE: <strong>{config.professor_aee}</strong></span>
                  </>
                )}
              </div>

              {/* Badges de Enquadramento Legal, Adaptações Avaliativas, Lei 15.100/2025 e Dossiê */}
              <div className="flex flex-wrap gap-1.5 mt-3">
                {(() => {
                  const enquadMeta = getEnquadramentoMeta(config?.enquadramento_legal);
                  return (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold border ${enquadMeta.darkBadgeClass}`}
                      title={enquadMeta.descricao}
                    >
                      ⚖️ {enquadMeta.shortLabel}
                      {config?.subcategoria_transtorno ? ` • ${config.subcategoria_transtorno}` : ""}
                    </span>
                  );
                })()}

                {Number(config?.tempo_adicional_prova_pct || 0) > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-indigo-400/20 text-indigo-100 border border-indigo-300/30">
                    ⏱️ +{config.tempo_adicional_prova_pct}% Tempo em Prova
                    {config?.tempo_adicional_prova_minutos
                      ? ` (${config.tempo_adicional_prova_minutos} min)`
                      : ""}
                  </span>
                )}

                {parseRecursosProvaArray(config?.recursos_prova ?? config?.recursos_prova_json).map(
                  (rp) => (
                    <span
                      key={rp}
                      className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-white/10 text-blue-100 border border-white/15"
                    >
                      ✓ {getRecursoProvaShortLabel(rp)}
                    </span>
                  )
                )}

                {Number(config?.autoriza_dispositivo_assistivo_lei_15100) === 1 && (
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-emerald-400/25 text-emerald-100 border border-emerald-300/40"
                    title={
                      config?.finalidade_dispositivo_lei_15100 ||
                      "Exceção legal de porte de dispositivo assistivo/saúde (Lei nº 15.100/2025)"
                    }
                  >
                    <DevicePhoneMobileIcon className="w-3.5 h-3.5" />
                    Lei 15.100/2025 Autorizada
                  </span>
                )}

                {laudos.length > 0 ? (
                  laudos.map((l) => (
                    <span
                      key={l.id}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-amber-400/20 text-amber-200 border border-amber-400/30"
                    >
                      🏷️ {l.cid ? `CID ${l.cid}` : l.tipo_documento || "Documento"}:{" "}
                      {l.diagnostico ? l.diagnostico.slice(0, 38) + "..." : l.titulo || ""}
                    </span>
                  ))
                ) : (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-medium bg-white/10 text-sky-200 border border-white/15">
                    📘 Atendimento assegurado por Estudo de Caso (Decreto nº 12.686/2025 — laudo clínico não condicionante)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Quick AEE Stats */}
          <div className="flex md:flex-col gap-3 bg-white/10 p-3.5 rounded-xl border border-white/15 text-xs">
            <div>
              <span className="text-blue-200 block">Atendimento:</span>
              <span className="font-bold text-white">{config?.tipo_atendimento || "SRM Tipo I"}</span>
            </div>
            <div>
              <span className="text-blue-200 block">Horário / Turno:</span>
              <span className="font-bold text-white">{config?.turno_atendimento || "Contraturno"} ({config?.dias_semana || "—"})</span>
            </div>
          </div>
        </div>
      </div>

      {/* Navegação por Abas */}
      <div className="border-b border-slate-200 flex items-center gap-2 overflow-x-auto pb-px">
        {[
          { id: "adequacoes", label: "Adequações Curriculares", icon: SparklesIcon, count: adequacoes.length },
          { id: "laudos", label: "Laudos & Diagnósticos", icon: DocumentTextIcon, count: laudos.length },
          { id: "pdi", label: "Plano Individual (PDI/PEI)", icon: AcademicCapIcon },
          { id: "atendimentos", label: "Diário de Sessões", icon: ClockIcon, count: atendimentos.length },
        ].map((tab) => {
          const Icon = tab.icon;
          const ativa = abaAtiva === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setAbaAtiva(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-3 border-b-2 font-bold text-sm transition-colors whitespace-nowrap ${
                ativa
                  ? "border-blue-700 text-blue-700 bg-blue-50/50 rounded-t-xl"
                  : "border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span className={`px-2 py-0.5 text-xs rounded-full font-bold ${
                  ativa ? "bg-blue-200 text-blue-900" : "bg-slate-200 text-slate-700"
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ─── ABA 1: ADEQUAÇÕES CURRICULARES ───────────────────────────────────── */}
      {abaAtiva === "adequacoes" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-800">Adequações Curriculares Individualizadas</h2>
              <p className="text-xs text-slate-500">
                Flexibilizações metodológicas, recursos assistivos e critérios adaptados de avaliação por disciplina.
              </p>
            </div>
            <button
              onClick={() => {
                setEditAdequacaoId(null);
                setModalAdequacaoOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold rounded-xl shadow-sm transition-colors"
            >
              <PlusIcon className="w-4 h-4" /> Nova Adequação
            </button>
          </div>

          {adequacoes.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <SparklesIcon className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-700">Nenhuma adequação curricular registrada</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {ehPublicaSeedf
                  ? "Registre as adequações curriculares para compartilhar com os professores regentes e gerar os documentos oficiais da SEEDF."
                  : "Registre as adequações curriculares para alinhar com os professores regentes e emitir a ficha institucional da unidade escolar."}
              </p>
              <button
                onClick={() => {
                  setEditAdequacaoId(null);
                  setModalAdequacaoOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-700 text-white text-sm font-bold rounded-xl"
              >
                <PlusIcon className="w-4 h-4" /> Criar Primeira Adequação
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {adequacoes.map((adeq) => (
                <div
                  key={adeq.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black bg-blue-100 text-blue-800 mb-1">
                          {adeq.bimestre}
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{adeq.disciplina}</h3>
                        <p className="text-xs text-slate-500">
                          Prof. Regente: {adeq.professor_regente || "—"} • AEE: {adeq.professor_aee || "—"}
                        </p>
                      </div>

                      <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800">
                        {adeq.status || "Concluído"}
                      </span>
                    </div>

                    {/* Resumo das Seções */}
                    <div className="space-y-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <div>
                        <span className="font-bold text-slate-700 block">🎯 Habilidades Adaptadas:</span>
                        <p className="text-slate-600 line-clamp-2">{adeq.habilidades_prioritarias || "—"}</p>
                      </div>
                      <div>
                        <span className="font-bold text-slate-700 block">💡 Metodologias & Recursos:</span>
                        <p className="text-slate-600 line-clamp-2">{adeq.metodologias_estrategias || "—"}</p>
                      </div>
                      <div>
                        <span className="font-bold text-slate-700 block">📝 Avaliação Diferenciada:</span>
                        <p className="text-slate-600 line-clamp-2">{adeq.avaliacao_adaptada || "—"}</p>
                      </div>
                    </div>
                  </div>

                  {/* Ações do Card */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <button
                      onClick={() => handleImprimirAdequacao(adeq.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-lg border border-emerald-200 transition-colors"
                    >
                      <PrinterIcon className="w-4 h-4" /> PDF Institucional
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setEditAdequacaoId(adeq.id);
                          setModalAdequacaoOpen(true);
                        }}
                        className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                        title="Editar adequação"
                      >
                        <PencilSquareIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteAdequacao(adeq.id)}
                        className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                        title="Excluir adequação"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── ABA 2: LAUDOS & DIAGNÓSTICOS (DOSSIÊ SEGURO LGPD) ──────────────── */}
      {abaAtiva === "laudos" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-800">Dossiê de Laudos & Diagnósticos Clínicos</h2>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <LockClosedIcon className="w-3 h-3 inline" /> LGPD Criptografado
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Histórico de laudos médicos, atestados, relatórios e documentos comprobatórios com criptografia AES-256.
              </p>
            </div>
            <button
              onClick={() => {
                setEditLaudo(null);
                setModalLaudoOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold rounded-xl shadow-sm hover:shadow transition-all"
            >
              <PlusIcon className="w-4 h-4" /> Adicionar Laudo
            </button>
          </div>

          {laudos.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4 shadow-sm">
              <div className="w-16 h-16 rounded-3xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 mx-auto shadow-inner">
                <ShieldCheckIcon className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-800">Nenhum laudo ou documento anexado</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Adicione laudos médicos, relatórios multidisciplinares ou fotos de atestados para embasar o atendimento AEE do estudante com segurança criptográfica.
                </p>
              </div>
              <button
                onClick={() => {
                  setEditLaudo(null);
                  setModalLaudoOpen(true);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold rounded-xl shadow-md transition-colors"
              >
                <PlusIcon className="w-4 h-4" /> Cadastrar Laudo
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {laudos.map((l) => {
                const temArquivo = Boolean(l.possui_arquivo || l.arquivo_path);
                return (
                  <div
                    key={l.id}
                    className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm hover:shadow-md transition-all space-y-4"
                  >
                    {/* Cabeçalho do Card */}
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-900 border border-blue-200">
                            📋 {l.tipo_documento || "Laudo Médico"}
                          </span>

                          {l.cid ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-100 text-amber-900 font-black text-xs rounded-full border border-amber-200">
                              CID: {l.cid}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400 font-medium">CID não especificado</span>
                          )}

                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <LockClosedIcon className="w-2.5 h-2.5" /> AES-256
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-slate-900 mt-1">
                          {l.titulo || l.diagnostico || `${l.tipo_documento || "Laudo"} - ${aluno?.estudante}`}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1.5 self-end sm:self-center">
                        <button
                          onClick={() => {
                            setEditLaudo(l);
                            setModalLaudoOpen(true);
                          }}
                          className="p-2 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl transition-colors"
                          title="Editar metadados"
                        >
                          <PencilSquareIcon className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteLaudo(l.id)}
                          className="p-2 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors"
                          title="Excluir documento"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Descrição do Diagnóstico se houver */}
                    {l.diagnostico && l.titulo && (
                      <div className="text-xs text-slate-700 bg-slate-50/70 p-3 rounded-2xl border border-slate-100">
                        <span className="font-bold text-slate-900 block mb-0.5">🧠 Diagnóstico Clínico:</span>
                        <p className="text-slate-600 leading-relaxed">{l.diagnostico}</p>
                      </div>
                    )}

                    {/* Grid de Metadados */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs bg-slate-50/80 p-3.5 rounded-2xl border border-slate-100">
                      <div>
                        <span className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">👨‍⚕️ Profissional / Emissor:</span>
                        <p className="text-slate-900 font-semibold truncate mt-0.5">
                          {l.medico_nome || "—"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {l.medico_crm ? `CRM: ${l.medico_crm}` : "Sem CRM"} • {l.medico_especialidade || "Especialista"}
                        </p>
                      </div>

                      <div>
                        <span className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">📅 Emissão & Validade:</span>
                        <p className="text-slate-900 font-semibold mt-0.5">
                          Emitido: {formatDate(l.data_laudo)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Revisão: {l.data_validade ? formatDate(l.data_validade) : "Indeterminada"}
                        </p>
                      </div>

                      <div>
                        <span className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">💊 Medicamentos:</span>
                        <p className="text-slate-700 mt-0.5 truncate" title={l.medicamentos || "Nenhum informado"}>
                          {l.medicamentos || "Nenhum informado"}
                        </p>
                      </div>

                      <div>
                        <span className="font-bold text-slate-700 block text-[11px] uppercase tracking-wider">🏥 Terapias / Externo:</span>
                        <p className="text-slate-700 mt-0.5 truncate" title={l.acompanhamento_externo || "Nenhum informado"}>
                          {l.acompanhamento_externo || "Nenhum informado"}
                        </p>
                      </div>
                    </div>

                    {/* Observações */}
                    {l.observacoes && (
                      <p className="text-xs text-slate-600 italic bg-amber-50/50 p-3 rounded-xl border border-amber-100/80">
                        💬 <strong>Observações:</strong> {l.observacoes}
                      </p>
                    )}

                    {/* Barra de Ações & Download Protegido */}
                    <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-t border-slate-100">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        {temArquivo ? (
                          <div className="flex items-center gap-1.5 text-emerald-800 font-medium bg-emerald-50 px-3 py-1 rounded-xl border border-emerald-200">
                            <PaperClipIcon className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{l.arquivo_nome_original || "Documento digitalizado"}</span>
                            {l.arquivo_tamanho > 0 && (
                              <span className="text-[10px] text-emerald-600">
                                ({Math.round(l.arquivo_tamanho / 1024)} KB)
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-xs">
                            Nenhum arquivo digital anexado (Apenas registro textual)
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                        {temArquivo ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSolicitarVisualizacao(l)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-colors shadow-2xs"
                              title="Visualizar documento na tela"
                            >
                              <EyeIcon className="w-4 h-4 text-slate-600" />
                              <span>Visualizar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSolicitarDownload(l)}
                              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-800 hover:from-blue-800 hover:to-indigo-900 text-white text-xs font-bold shadow-sm hover:shadow transition-all"
                              title="Baixar cópia PDF protegida com sua senha de login"
                            >
                              <LockClosedIcon className="w-3.5 h-3.5 text-emerald-300" />
                              <ArrowDownTrayIcon className="w-3.5 h-3.5" />
                              <span>Baixar PDF Protegido</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditLaudo(l);
                              setModalLaudoOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200 transition-colors"
                          >
                            <PaperClipIcon className="w-3.5 h-3.5" />
                            <span>Anexar Arquivo / Imagem</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── ABA 3: PDI / PEI ─────────────────────────────────────────────────── */}
      {abaAtiva === "pdi" && (
        <form onSubmit={handleSalvarPdi} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-800">Plano de Desenvolvimento Individual (PDI / PEI)</h2>
              <p className="text-xs text-slate-500">
                Planejamento pedagógico integral, metas anuais e articulação com a escola e a família.
              </p>
            </div>
            <button
              type="submit"
              disabled={salvandoPdi}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold rounded-xl shadow-md transition-colors disabled:opacity-50"
            >
              <CheckCircleIcon className="w-4 h-4" />
              {salvandoPdi ? "Salvando PDI..." : "Salvar PDI"}
            </button>
          </div>

          {pdiMsg && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-sm font-semibold flex items-center gap-2">
              <CheckCircleIcon className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              <span>{pdiMsg}</span>
            </div>
          )}

          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-sky-50/50 p-4 rounded-xl border border-sky-200/80">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-sky-950 mb-1">
                  Estudo de Caso Pedagógico (Decreto nº 12.686/2025 & Portaria MEC nº 421/2026)
                </label>
                <textarea
                  value={pdiForm.estudo_caso_pedagogico}
                  onChange={(e) => setPdiForm({ ...pdiForm, estudo_caso_pedagogico: e.target.value })}
                  rows={3}
                  placeholder="Contexto escolar, histórico pedagógico e evidências observadas no Estudo de Caso (independe de laudo médico fechado)..."
                  className="w-full text-sm border border-sky-300 rounded-xl p-3 bg-white focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-sky-950 mb-1">
                  Barreiras Identificadas no Ambiente Escolar e Avaliativo
                </label>
                <textarea
                  value={pdiForm.barreiras_identificadas}
                  onChange={(e) => setPdiForm({ ...pdiForm, barreiras_identificadas: e.target.value })}
                  rows={3}
                  placeholder="Barreiras comunicacionais, metodológicas, atitudinais, sensoriais ou arquitetônicas a eliminar..."
                  className="w-full text-sm border border-sky-300 rounded-xl p-3 bg-white focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-emerald-50/40 p-4 rounded-xl border border-emerald-200/80">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-800 mb-1">
                  Tempo Adicional em Avaliações (Lei nº 14.254/2021 & LBI)
                </label>
                <select
                  value={pdiForm.tempo_adicional_prova_pct}
                  onChange={(e) =>
                    setPdiForm({ ...pdiForm, tempo_adicional_prova_pct: Number(e.target.value) })
                  }
                  className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2.5 bg-white font-semibold"
                >
                  {OPCOES_TEMPO_ADICIONAL_PCT.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={Number(pdiForm.autoriza_dispositivo_assistivo_lei_15100) === 1}
                    onChange={(e) =>
                      setPdiForm({
                        ...pdiForm,
                        autoriza_dispositivo_assistivo_lei_15100: e.target.checked ? 1 : 0
                      })
                    }
                    className="w-4 h-4 text-emerald-700 rounded focus:ring-emerald-600"
                  />
                  <span className="text-xs font-bold text-emerald-950">
                    Autorizar Dispositivo Assistivo / Saúde (Lei nº 15.100/2025, Art. 3º, II/III)
                  </span>
                </label>
                {Number(pdiForm.autoriza_dispositivo_assistivo_lei_15100) === 1 && (
                  <input
                    type="text"
                    value={pdiForm.finalidade_dispositivo_lei_15100}
                    onChange={(e) =>
                      setPdiForm({ ...pdiForm, finalidade_dispositivo_lei_15100: e.target.value })
                    }
                    placeholder="Finalidade (CAA, leitor de tela, monitoramento de saúde...)"
                    className="w-full text-xs border border-emerald-300 rounded-lg px-3 py-2 bg-white"
                  />
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                1. Diagnóstico Pedagógico Inicial & Potencialidades
              </label>
              <textarea
                value={pdiForm.diagnostico_pedagogico}
                onChange={(e) => setPdiForm({ ...pdiForm, diagnostico_pedagogico: e.target.value })}
                rows={4}
                placeholder="Descreva as facilidades do estudante, canais preferenciais de aprendizagem, interesses e principais barreiras..."
                className="w-full text-sm border border-slate-300 rounded-xl p-3 focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                2. Objetivos Gerais e Metas de Desenvolvimento para o Ano Letivo
              </label>
              <textarea
                value={pdiForm.objetivos_gerais}
                onChange={(e) => setPdiForm({ ...pdiForm, objetivos_gerais: e.target.value })}
                rows={4}
                placeholder="Metas acadêmicas, de autonomia, convivência e linguagem a serem atingidas..."
                className="w-full text-sm border border-slate-300 rounded-xl p-3 focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                3. Ações Articuladas com a Equipe Escolar (Sala Comum, Gestão e Orientação)
              </label>
              <textarea
                value={pdiForm.acoes_escola}
                onChange={(e) => setPdiForm({ ...pdiForm, acoes_escola: e.target.value })}
                rows={3}
                placeholder="Como a Sala de Recursos orientará os professores e a coordenação..."
                className="w-full text-sm border border-slate-300 rounded-xl p-3 focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                4. Parceria com a Família e Orientações Domiciliares
              </label>
              <textarea
                value={pdiForm.acoes_familia}
                onChange={(e) => setPdiForm({ ...pdiForm, acoes_familia: e.target.value })}
                rows={3}
                placeholder="Orientações de rotina, combinados e reuniões periódicas com os responsáveis..."
                className="w-full text-sm border border-slate-300 rounded-xl p-3 focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                5. Recursos de Tecnologia Assistiva e Adaptações Ambientais
              </label>
              <textarea
                value={pdiForm.recursos_acessibilidade}
                onChange={(e) => setPdiForm({ ...pdiForm, recursos_acessibilidade: e.target.value })}
                rows={3}
                placeholder="Tecnologia assistiva, posicionamento em sala, materiais sensoriais..."
                className="w-full text-sm border border-slate-300 rounded-xl p-3 focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              disabled={salvandoPdi}
              className="px-6 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold rounded-xl shadow-md transition-colors disabled:opacity-50"
            >
              {salvandoPdi ? "Salvando PDI..." : "Salvar PDI"}
            </button>
          </div>
        </form>
      )}

      {/* ─── ABA 4: DIÁRIO DE ATENDIMENTOS ────────────────────────────────────── */}
      {abaAtiva === "atendimentos" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-800">Diário de Atendimentos & Sessões</h2>
              <p className="text-xs text-slate-500">Registro cronológico das sessões realizadas na Sala de Recursos.</p>
            </div>
            <button
              onClick={() => setModalAtendimentoOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-violet-700 hover:bg-violet-800 text-white text-sm font-bold rounded-xl shadow-sm transition-colors"
            >
              <PlusIcon className="w-4 h-4" /> Registrar Sessão
            </button>
          </div>

          {atendimentos.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <ClockIcon className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-700">Nenhum atendimento registrado</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Registre cada sessão realizada para manter o histórico de evolução e controle de frequência do AEE.
              </p>
              <button
                onClick={() => setModalAtendimentoOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-violet-700 text-white text-sm font-bold rounded-xl"
              >
                <PlusIcon className="w-4 h-4" /> Registrar Primeiro Atendimento
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {atendimentos.map((atend) => (
                <div key={atend.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-800 font-bold flex flex-col items-center justify-center text-xs">
                        <span>{atend.data_atendimento ? atend.data_atendimento.split("-")[2] : "—"}</span>
                        <span className="text-[9px] uppercase">{atend.data_atendimento ? atend.data_atendimento.split("-")[1] : ""}</span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-slate-900">
                            {formatDate(atend.data_atendimento)} • {atend.tipo_sessao}
                          </h4>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            Number(atend.presenca) === 1 ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                          }`}>
                            {Number(atend.presenca) === 1 ? "Presente" : "Falta"}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">
                          Horário: {atend.horario_inicio || "—"} às {atend.horario_fim || "—"} • Registrado por: {atend.registrado_por || "Docente AEE"}
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteAtendimento(atend.id)}
                      className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                      title="Excluir registro"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="text-xs space-y-2 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                    <div>
                      <span className="font-bold text-slate-700 block">🎲 Atividades Realizadas:</span>
                      <p className="text-slate-600">{atend.atividades_realizadas || "—"}</p>
                    </div>
                    {atend.evolucao_observacoes && (
                      <div>
                        <span className="font-bold text-slate-700 block">📈 Evolução e Resposta do Estudante:</span>
                        <p className="text-slate-600">{atend.evolucao_observacoes}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modais Integrados */}
      <ModalAdequacaoCurricular
        isOpen={modalAdequacaoOpen}
        onClose={() => {
          setModalAdequacaoOpen(false);
          setEditAdequacaoId(null);
        }}
        aluno={aluno}
        adequacaoId={editAdequacaoId}
        perfilInstitucional={perfilInstitucional}
        onSuccess={carregarProntuario}
      />

      <ModalConfigAlunoAEE
        isOpen={modalConfigOpen}
        onClose={() => setModalConfigOpen(false)}
        aluno={{ ...aluno, ...config }}
        onSuccess={carregarProntuario}
      />

      <ModalLaudoMedico
        isOpen={modalLaudoOpen}
        onClose={() => {
          setModalLaudoOpen(false);
          setEditLaudo(null);
        }}
        aluno={aluno}
        laudo={editLaudo}
        onSuccess={carregarProntuario}
      />

      {/* Modal de Autenticação para Download e Visualização com Senha (LGPD) */}
      <ModalAutenticacaoLaudo
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthModalLaudo(null);
        }}
        laudo={authModalLaudo}
        modo={authModalModo}
        onConfirmar={handleConfirmarAutenticacao}
      />

      {/* Modal de Visualização Segura de Documento em Memória */}
      <ModalVisualizadorDocumento
        isOpen={viewerOpen}
        onClose={() => {
          setViewerOpen(false);
          setViewerDoc(null);
        }}
        docData={viewerDoc}
        onDownload={() => {
          if (viewerDoc?.laudo) {
            handleSolicitarDownload(viewerDoc.laudo);
          }
        }}
      />

      <ModalRegistroAtendimento
        isOpen={modalAtendimentoOpen}
        onClose={() => setModalAtendimentoOpen(false)}
        aluno={aluno}
        onSuccess={carregarProntuario}
      />

      {/* Modal de Zoom da Foto do Estudante */}
      {fotoZoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn"
          onClick={() => setFotoZoom(null)}
        >
          <div
            className="relative max-w-lg w-full bg-slate-900 border border-slate-700/80 rounded-3xl overflow-hidden shadow-2xl flex flex-col items-center p-6 text-white space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header com Nome e Botão Fechar */}
            <div className="w-full flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="pr-4">
                <h3 className="text-lg font-black text-white leading-tight">
                  {fotoZoom.estudante}
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Cód: <span className="text-slate-200 font-semibold">{fotoZoom.codigo || "—"}</span>
                  {fotoZoom.turma_nome && (
                    <> • Turma: <span className="text-blue-300 font-semibold">{fotoZoom.turma_nome}</span> {fotoZoom.turma_turno ? `(${fotoZoom.turma_turno})` : ""}</>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setFotoZoom(null)}
                className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors flex-shrink-0"
                title="Fechar (Esc)"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            {/* Imagem Ampliada */}
            <div className="w-full flex justify-center py-2">
              <img
                src={fotoZoom.foto}
                alt={fotoZoom.estudante}
                className="max-h-[65vh] w-auto max-w-full rounded-2xl object-contain border-2 border-slate-700 shadow-2xl bg-black"
              />
            </div>

            {/* Rodapé / Dica */}
            <div className="w-full flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800">
              <span className="flex items-center gap-1.5 text-blue-400 font-semibold">
                <SparklesIcon className="w-4 h-4" /> Prontuário Sala de Recursos (AEE)
              </span>
              <span>Clique fora ou no ✕ para fechar</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
