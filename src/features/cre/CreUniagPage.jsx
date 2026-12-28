// src/features/cre/CreUniagPage.jsx
// ============================================================================
// EDUCA.MELHOR — Módulo CRE > UNIAG (/cre/uniag) — Padrão CLEAN + MODULAR
// Fluxo progressivo e intuitivo (espelhando Conselho de Classe):
//   Nível 1: Selecionar Exercício + clicar no Trimestre (1º ao 4º Trimestre)
//   Nível 2: Visualizar panorama do trimestre + clicar no Chip da Escola da CRE
//   Nível 3: Inspecionar abas da Escola selecionada:
//            [📊 PORTARIAS & RENDIMENTOS] [🧾 DESPESAS] [⚖️ PARECER PRÉ-SEI & .XLSX]
// ============================================================================

import React, { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import {
  ArrowLeftIcon,
  BuildingLibraryIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowDownTrayIcon,
  ClockIcon,
  ArrowUturnLeftIcon,
  ShieldCheckIcon,
  BanknotesIcon,
  EyeIcon,
  UserGroupIcon,
  LockOpenIcon,
  LockClosedIcon,
  DocumentMagnifyingGlassIcon,
  DocumentTextIcon,
} from "@heroicons/react/24/outline";
import api from "../../services/api";
import {
  formatBRL,
  formatDataBR,
  abrirDocumentoDossiePdaf,
  abrirDossieMescladoPdaf,
} from "../financeiro/financeiroUtils";
import PillsDossiePdaf from "../financeiro/PillsDossiePdaf";
import ModalAtasPortariaPdaf from "../financeiro/ModalAtasPortariaPdaf";
import ModalPortariasDodfUniag from "./ModalPortariasDodfUniag";
import ModalRelatorioConferenciaUniag from "./ModalRelatorioConferenciaUniag";

const STATUS_META = {
  EM_ELABORACAO: {
    label: "Não enviado",
    dot: "bg-slate-400",
    badge: "bg-slate-100 text-slate-700 border-slate-300",
  },
  ENVIADO_UNIAG: {
    label: "Aguardando UNIAG",
    dot: "bg-blue-600",
    badge: "bg-blue-100 text-blue-800 border-blue-300",
  },
  EM_ANALISE: {
    label: "Em conferência",
    dot: "bg-indigo-600",
    badge: "bg-indigo-100 text-indigo-800 border-indigo-300",
  },
  EM_DILIGENCIA: {
    label: "Em diligência",
    dot: "bg-amber-500",
    badge: "bg-amber-100 text-amber-900 border-amber-300",
  },
  VALIDADO_SEI: {
    label: "Validado p/ SEI",
    dot: "bg-emerald-600",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  CONFERIDO_UNIAG: {
    label: "Conferido • aguarda Chefe",
    dot: "bg-teal-500",
    badge: "bg-teal-100 text-teal-900 border-teal-300",
  },
};

const STATUS_ENCAMINHADOS_UNIAG = new Set([
  "ENVIADO_UNIAG",
  "EM_ANALISE",
  "CONFERIDO_UNIAG",
  "EM_DILIGENCIA",
  "VALIDADO_SEI",
]);

function escolaVisivelParaGestorNoTrimestre(esc, tri, ehChefiaFlag, meuUsuarioId) {
  const resumoTri = esc?.trimestres?.[tri];
  if (!resumoTri) return false;
  if (typeof resumoTri.visivel_gestor_atual === "boolean") {
    return resumoTri.visivel_gestor_atual;
  }
  const st = String(resumoTri.status || "EM_ELABORACAO").toUpperCase().trim();
  if (!STATUS_ENCAMINHADOS_UNIAG.has(st)) return false;
  if (!ehChefiaFlag) return true;

  const respId = Number(esc?.responsavel_id || 0);
  const meuIdNum = Number(meuUsuarioId || 0);
  if (respId > 0 && respId !== meuIdNum) {
    return st === "CONFERIDO_UNIAG" || st === "VALIDADO_SEI";
  }
  return true;
}

const PAGAMENTO_META = {
  PAGO: { label: "Módulo ativo", cls: "bg-emerald-50 text-emerald-800 border-emerald-300" },
  CORTESIA: { label: "Módulo habilitado", cls: "bg-sky-50 text-sky-800 border-sky-300" },
  VENCIDO: { label: "Histórico habilitado", cls: "bg-amber-50 text-amber-900 border-amber-300" },
  AGUARDANDO: { label: "Em habilitação", cls: "bg-slate-100 text-slate-700 border-slate-300" },
  SEM_CONTRATO: { label: "Sem contabilidade vinculada", cls: "bg-slate-100 text-slate-500 border-slate-300" },
};

export default function CreUniagPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const anoCorrente = new Date().getFullYear();

  const [exercicio, setExercicio] = useState(
    Number(searchParams.get("exercicio")) || anoCorrente
  );
  const [exerciciosDisponiveis, setExerciciosDisponiveis] = useState([
    anoCorrente + 1,
    anoCorrente,
    anoCorrente - 1,
  ]);
  const [modalAtasUniag, setModalAtasUniag] = useState(null);

  const [regional, setRegional] = useState(null);
  const [trimestresRede, setTrimestresRede] = useState({});
  const [escolas, setEscolas] = useState([]);
  const [carregandoResumo, setCarregandoResumo] = useState(true);

  // Navegação Progressiva Clean + Modular
  const [trimestreSelecionado, setTrimestreSelecionado] = useState(
    Number(searchParams.get("trimestre")) || null
  );
  const [escolaSelecionadaId, setEscolaSelecionadaId] = useState(
    Number(searchParams.get("escola")) || null
  );
  const [abaAtiva, setAbaAtiva] = useState("portarias"); // "portarias" | "despesas" | "parecer"

  // Detalhe completo da escola selecionada
  const [dadosEscola, setDadosEscola] = useState(null);
  const [carregandoEscola, setCarregandoEscola] = useState(false);

  // Campos de Decisão UNIAG (Aba 3)
  const [parecerUniag, setParecerUniag] = useState("");
  const [processoSeiUniag, setProcessoSeiUniag] = useState("");
  const [salvandoParecer, setSalvandoParecer] = useState(false);
  const [baixandoPlanilha, setBaixandoPlanilha] = useState(false);

  // Escopo da sessão (Chefia vê a Regional inteira; Servidor(a) só a carteira paga)
  const [escopo, setEscopo] = useState(null);
  const [somenteMinhaCarteira, setSomenteMinhaCarteira] = useState(false);
  const [historico, setHistorico] = useState([]);
  const [resumoDodf, setResumoDodf] = useState({
    total_portarias: 0,
    valor_total_regional: 0,
  });
  const [modalDodfAberto, setModalDodfAberto] = useState(false);
  const [modalConferenciaAberto, setModalConferenciaAberto] = useState(false);
  const [confirmarValidacaoSei, setConfirmarValidacaoSei] = useState(false);
  const cargoLocal = String(localStorage.getItem("cargo_regional") || "").toLowerCase().trim();
  const ehChefia = escopo ? escopo.modo === "CHEFE" : cargoLocal !== "servidor_uniag";
  const podeValidarSei = Boolean(escopo?.pode_validar_sei);

  const carregarResumoRegional = useCallback(
    async (ano = exercicio) => {
      setCarregandoResumo(true);
      try {
        const { data } = await api.get("/api/cre/uniag/resumo", {
          params: { exercicio: ano },
        });
        if (data?.ok) {
          setRegional(data.regional || null);
          setTrimestresRede(data.trimestres_rede || {});
          setEscopo(data.escopo || null);
          setResumoDodf(
            data.portarias_dodf_resumo || {
              total_portarias: 0,
              valor_total_regional: 0,
            }
          );
          const listaEsc = Array.isArray(data.escolas) ? data.escolas : [];
          setEscolas(listaEsc);

          if (
            Array.isArray(data.exercicios_disponiveis) &&
            data.exercicios_disponiveis.length > 0
          ) {
            setExerciciosDisponiveis(data.exercicios_disponiveis);
          }

          // Se veio com ?escola=ID na URL, garante que só seleciona trimestre/escola
          // que já esteja liberada para o nível hierárquico atual (Servidor x Chefia)
          const ehChefiaResp = data.escopo ? data.escopo.modo === "CHEFE" : ehChefia;
          const meuIdResp = Number(data.escopo?.usuario_id || 0);
          const paramEsc = Number(searchParams.get("escola") || 0);
          const paramTri = Number(searchParams.get("trimestre") || 0);
          if (paramEsc > 0) {
            const escAlvo = listaEsc.find((e) => e.id === paramEsc);
            if (!escAlvo) {
              setEscolaSelecionadaId(null);
            } else if (!paramTri) {
              const triPrioritario =
                [1, 2, 3, 4].find(
                  (t) =>
                    escolaVisivelParaGestorNoTrimestre(escAlvo, t, ehChefiaResp, meuIdResp) &&
                    (escAlvo.trimestres?.[t]?.status === "CONFERIDO_UNIAG" ||
                      escAlvo.trimestres?.[t]?.status === "ENVIADO_UNIAG" ||
                      escAlvo.trimestres?.[t]?.status === "EM_ANALISE")
                ) ||
                [1, 2, 3, 4].find((t) =>
                  escolaVisivelParaGestorNoTrimestre(escAlvo, t, ehChefiaResp, meuIdResp)
                );
              if (triPrioritario) {
                setTrimestreSelecionado(triPrioritario);
              } else {
                setEscolaSelecionadaId(null);
              }
            } else if (
              !escolaVisivelParaGestorNoTrimestre(escAlvo, paramTri, ehChefiaResp, meuIdResp)
            ) {
              setEscolaSelecionadaId(null);
              setDadosEscola(null);
            }
          }
        }
      } catch (err) {
        toast.error(
          err?.response?.data?.message ||
            "Não foi possível carregar o painel da UNIAG."
        );
      } finally {
        setCarregandoResumo(false);
      }
    },
    [exercicio, searchParams]
  );

  useEffect(() => {
    carregarResumoRegional(exercicio);
  }, [exercicio, carregarResumoRegional]);

  const carregarEspelhoEscola = useCallback(
    async (escId, ano = exercicio) => {
      if (!escId) {
        setDadosEscola(null);
        return;
      }
      setCarregandoEscola(true);
      try {
        const { data } = await api.get(`/api/cre/uniag/escolas/${escId}/pdaf`, {
          params: { exercicio: ano },
        });
        if (data?.ok) {
          setDadosEscola(data);
        }
      } catch (err) {
        toast.error(
          err?.response?.data?.message ||
            "Erro ao carregar a prestação de contas da unidade escolar."
        );
      } finally {
        setCarregandoEscola(false);
      }
    },
    [exercicio]
  );

  useEffect(() => {
    if (escolaSelecionadaId && trimestreSelecionado) {
      if (!carregandoResumo) {
        const escResumo = escolas.find((e) => e.id === escolaSelecionadaId);
        const meuIdAtual = Number(escopo?.usuario_id || 0);
        if (
          !escResumo ||
          !escolaVisivelParaGestorNoTrimestre(
            escResumo,
            trimestreSelecionado,
            ehChefia,
            meuIdAtual
          )
        ) {
          setEscolaSelecionadaId(null);
          setDadosEscola(null);
          setModalConferenciaAberto(false);
          return;
        }
      }
      carregarEspelhoEscola(escolaSelecionadaId, exercicio);
    } else {
      setDadosEscola(null);
    }
  }, [
    escolaSelecionadaId,
    trimestreSelecionado,
    exercicio,
    carregandoResumo,
    escolas,
    ehChefia,
    escopo,
    carregarEspelhoEscola,
  ]);

  const dadosTriEscola =
    trimestreSelecionado && dadosEscola
      ? dadosEscola.trimestres?.[trimestreSelecionado] || null
      : null;

  useEffect(() => {
    if (!dadosTriEscola) return;
    setParecerUniag(dadosTriEscola.prestacao?.parecer_uniag || "");
    setProcessoSeiUniag(dadosTriEscola.prestacao?.processo_sei_prestacao || "");
  }, [dadosTriEscola, trimestreSelecionado, escolaSelecionadaId]);

  const carregarHistorico = useCallback(async () => {
    if (!escolaSelecionadaId || !trimestreSelecionado) {
      setHistorico([]);
      return;
    }
    try {
      const { data } = await api.get(
        `/api/cre/uniag/escolas/${escolaSelecionadaId}/trimestres/${trimestreSelecionado}/historico`,
        { params: { exercicio } }
      );
      setHistorico(Array.isArray(data?.historico) ? data.historico : []);
    } catch {
      setHistorico([]);
    }
  }, [escolaSelecionadaId, trimestreSelecionado, exercicio]);

  useEffect(() => {
    if (abaAtiva === "parecer") carregarHistorico();
  }, [abaAtiva, carregarHistorico]);

  function handleSelecionarTrimestre(tri) {
    setTrimestreSelecionado(tri);
    setEscolaSelecionadaId(null);
    setDadosEscola(null);
    setAbaAtiva("portarias");
    setSearchParams({ exercicio: String(exercicio), trimestre: String(tri) }, { replace: true });
  }

  function handleSelecionarEscola(escId) {
    setEscolaSelecionadaId(escId);
    const resumoTri = escolas
      .find((e) => e.id === escId)
      ?.trimestres?.[trimestreSelecionado];
    if (
      resumoTri?.status === "ENVIADO_UNIAG" ||
      resumoTri?.status === "EM_ANALISE" ||
      resumoTri?.status === "CONFERIDO_UNIAG"
    ) {
      setAbaAtiva("parecer");
    } else {
      setAbaAtiva("portarias");
    }
    setSearchParams(
      {
        exercicio: String(exercicio),
        trimestre: String(trimestreSelecionado),
        escola: String(escId),
      },
      { replace: true }
    );
  }

  function handleAbrirConferenciaEscola(escId, evt = null) {
    if (evt) evt.stopPropagation();
    if (escId !== escolaSelecionadaId) {
      handleSelecionarEscola(escId);
    }
    setModalConferenciaAberto(true);
  }

  function handleAplicarMinutaConferencia(textoMinuta) {
    setParecerUniag(textoMinuta);
    setAbaAtiva("parecer");
    setModalConferenciaAberto(false);
    toast.success("Parecer Técnico preenchido automaticamente. Revise e confirme a ação abaixo.");
  }

  async function handleRegistrarDecisaoUniag(acao, confirmadoViaModal = false) {
    if (!escolaSelecionadaId || !trimestreSelecionado) return;
    if (acao === "EM_DILIGENCIA" && !parecerUniag.trim()) {
      toast.error(
        "Descreva no Parecer Técnico os ajustes que a direção/contabilidade precisa corrigir (ou gere em 1 clique no botão Conferir)."
      );
      return;
    }
    if (acao === "REABRIR_ANALISE" && !parecerUniag.trim()) {
      toast.error("Escreva no campo Parecer a justificativa da reabertura.");
      return;
    }
    if (acao === "VALIDADO_SEI" && !confirmadoViaModal) {
      setConfirmarValidacaoSei(true);
      return;
    }
    setConfirmarValidacaoSei(false);

    setSalvandoParecer(true);
    try {
      const { data } = await api.post(
        `/api/cre/uniag/escolas/${escolaSelecionadaId}/trimestres/${trimestreSelecionado}/avaliar`,
        {
          exercicio,
          acao,
          parecer_uniag: parecerUniag.trim() || null,
          processo_sei_prestacao: processoSeiUniag.trim() || null,
        }
      );
      toast.success(data?.message || "Decisão registrada com sucesso!");
      await Promise.all([
        carregarResumoRegional(exercicio),
        carregarEspelhoEscola(escolaSelecionadaId, exercicio),
        carregarHistorico(),
      ]);
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          "Não foi possível registrar a decisão da UNIAG."
      );
    } finally {
      setSalvandoParecer(false);
    }
  }

  async function handleExportarPdfEscola({ visualizar = false } = {}) {
    if (!escolaSelecionadaId) return;
    setBaixandoPlanilha(true);
    const tri = trimestreSelecionado || 1;
    try {
      const response = await api.get(
        `/api/cre/uniag/escolas/${escolaSelecionadaId}/exportar-pdf`,
        {
          params: {
            exercicio,
            trimestre: tri,
            disposition: visualizar ? "inline" : "attachment",
          },
          responseType: "blob",
          timeout: 90000,
        }
      );
      const apelido = String(dadosEscola?.escola?.apelido || `ESCOLA_${escolaSelecionadaId}`)
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .toUpperCase();
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      if (visualizar) {
        const win = window.open(url, "_blank", "noopener,noreferrer");
        if (!win) {
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `SEI_PDAF_${exercicio}_${tri}TRI_${apelido}.pdf`);
          document.body.appendChild(link);
          link.click();
          link.remove();
        }
        setTimeout(() => window.URL.revokeObjectURL(url), 60000);
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", `SEI_PDAF_${exercicio}_${tri}TRI_${apelido}.pdf`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
        toast.success("Demonstrativo oficial (.pdf) baixado com sucesso!");
      }
    } catch {
      toast.error("Erro ao gerar o demonstrativo oficial .pdf da unidade escolar.");
    } finally {
      setBaixandoPlanilha(false);
    }
  }

  const infoRedeTri = trimestreSelecionado
    ? trimestresRede?.[trimestreSelecionado] || null
    : null;

  const statusEscolaMeta =
    STATUS_META[dadosTriEscola?.status || "EM_ELABORACAO"] ||
    STATUS_META.EM_ELABORACAO;

  const statusAtualTri = String(dadosTriEscola?.status || "EM_ELABORACAO").toUpperCase();
  const trimestreEncaminhadoOficialmente =
    STATUS_ENCAMINHADOS_UNIAG.has(statusAtualTri) &&
    dadosTriEscola?.encaminhado_uniag !== false &&
    dadosTriEscola?.visivel_uniag !== false;
  const podeConferir = ["ENVIADO_UNIAG", "EM_ANALISE"].includes(statusAtualTri);
  const podeDiligenciar = podeValidarSei
    ? ["ENVIADO_UNIAG", "EM_ANALISE", "CONFERIDO_UNIAG"].includes(statusAtualTri)
    : ["ENVIADO_UNIAG", "EM_ANALISE"].includes(statusAtualTri);
  const podeValidarAgora =
    podeValidarSei && ["ENVIADO_UNIAG", "EM_ANALISE", "CONFERIDO_UNIAG"].includes(statusAtualTri);
  const podeReabrir = podeValidarSei && ["VALIDADO_SEI", "CONFERIDO_UNIAG"].includes(statusAtualTri);

  const meuId = Number(escopo?.usuario_id || 0);
  const escolasEscopoBase =
    ehChefia && somenteMinhaCarteira
      ? escolas.filter((e) => Number(e.responsavel_id) === meuId)
      : escolas;
  // Regra Hierárquica: Servidor vê sua carteira enviada; Chefe vê escolas conferidas pelo servidor
  // (ou escolas sem servidor / na carteira pessoal da própria Chefe)
  const escolasExibidas = trimestreSelecionado
    ? escolasEscopoBase.filter((e) =>
        escolaVisivelParaGestorNoTrimestre(e, trimestreSelecionado, ehChefia, meuId)
      )
    : [];
  const totalMinhaCarteiraChefe = escolas.filter((e) => Number(e.responsavel_id) === meuId).length;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Barra Discreta Superior: Voltar ao Gabinete + Selo da Regional */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        {ehChefia ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/cre/gabinete")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-violet-950 bg-white border border-violet-200 hover:bg-violet-50 shadow-xs transition cursor-pointer"
            >
              <ArrowLeftIcon className="w-4 h-4" />
              Gabinete Regional
            </button>
            <button
              type="button"
              onClick={() => navigate("/cre/uniag/equipe")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-violet-700 hover:bg-violet-800 shadow-xs transition cursor-pointer"
            >
              <UserGroupIcon className="w-4 h-4" />
              Equipe UNIAG
            </button>
            <button
              type="button"
              onClick={() => setModalDodfAberto(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-950 bg-indigo-50 border border-indigo-300 hover:bg-indigo-100 shadow-xs transition cursor-pointer"
            >
              <DocumentTextIcon className="w-4 h-4 text-indigo-700" />
              Portarias DODF ({resumoDodf.total_portarias || 0})
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-violet-950 border border-violet-200">
              <UserGroupIcon className="w-4 h-4 text-violet-700" />
              Minha carteira: {escopo?.total_carteira ?? "—"} escola(s)
            </span>
            <button
              type="button"
              onClick={() => setModalDodfAberto(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-950 bg-indigo-50 border border-indigo-300 hover:bg-indigo-100 shadow-xs transition cursor-pointer"
            >
              <DocumentTextIcon className="w-4 h-4 text-indigo-700" />
              Portarias DODF ({resumoDodf.total_portarias || 0})
            </button>
          </div>
        )}

        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-violet-50 text-violet-900 border border-violet-200">
          <BuildingLibraryIcon className="w-4 h-4 text-violet-700" />
          {regional?.apelido || regional?.nome || "CRE • UNIAG"}
        </span>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          NÍVEL 1 (CLEAN): TÍTULO + SELETOR DE EXERCÍCIO + 4 BOTÕES DE TRIMESTRE
         ══════════════════════════════════════════════════════════════════════ */}
      <h1
        className="text-4xl sm:text-5xl font-bold text-center text-violet-950 mb-5"
        style={{ fontFamily: "'Montserrat', sans-serif" }}
      >
        UNIAG — Prestação de Contas
      </h1>

      <div className="flex justify-center mb-8">
        <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-lg shadow-sm border border-violet-200">
          <label
            htmlFor="filtro-exercicio-uniag"
            className="text-sm font-semibold text-gray-700"
          >
            Exercício:
          </label>
          <select
            id="filtro-exercicio-uniag"
            value={exercicio}
            onChange={(e) => {
              const novoAno = Number(e.target.value);
              setExercicio(novoAno);
              setTrimestreSelecionado(null);
              setEscolaSelecionadaId(null);
              setDadosEscola(null);
              setSearchParams({ exercicio: String(novoAno) }, { replace: true });
            }}
            className="border rounded px-2 py-1 text-sm font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-violet-500 cursor-pointer"
          >
            {exerciciosDisponiveis.map((ano) => (
              <option key={ano} value={ano}>
                {ano}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4 Botões Principais dos Trimestres (Estilo Conselho de Classe) */}
      <div className="flex flex-wrap justify-center gap-4 mb-9">
        {[1, 2, 3, 4].map((tri) => {
          const rTri = trimestresRede?.[tri];
          const conferidos = Number(rTri?.conferidos_aguardando_chefe || 0);
          const emAnaliseEquipe = ehChefia
            ? Number(rTri?.em_analise_equipe || 0)
            : 0;
          const pendentesParaGestor =
            rTri?.pendentes_acao_gestor !== undefined
              ? Number(rTri.pendentes_acao_gestor)
              : ehChefia
              ? conferidos
              : Number(rTri?.aguardando_analise || 0);
          const emDilig = Number(rTri?.em_diligencia || 0);
          const validadas = Number(rTri?.validados_sei || 0);
          const totalEnviadasTri =
            Number(rTri?.aguardando_analise || 0) +
            conferidos +
            emDilig +
            validadas;
          const ativo = trimestreSelecionado === tri;

          return (
            <button
              key={tri}
              type="button"
              onClick={() => handleSelecionarTrimestre(tri)}
              className={`px-7 py-4 text-lg sm:text-xl font-semibold rounded-xl shadow-md transition transform hover:scale-105 cursor-pointer flex flex-col items-center min-w-[185px] ${
                ativo
                  ? "bg-green-600 text-white"
                  : "bg-white text-violet-950 border border-violet-400 hover:bg-violet-50"
              }`}
            >
              <span>{tri}º Trimestre</span>
              <span
                className={`mt-1 text-[11px] font-semibold ${
                  ativo
                    ? "text-green-100"
                    : pendentesParaGestor > 0
                    ? "text-blue-700 font-bold"
                    : emAnaliseEquipe > 0
                    ? "text-indigo-700 font-semibold"
                    : emDilig > 0
                    ? "text-amber-700 font-bold"
                    : validadas > 0
                    ? "text-emerald-700 font-bold"
                    : "text-slate-500"
                }`}
              >
                {carregandoResumo
                  ? "Carregando..."
                  : pendentesParaGestor > 0
                  ? ehChefia
                    ? `● ${pendentesParaGestor} aguardando Chefe • ${validadas} SEI`
                    : `● ${pendentesParaGestor} p/ analisar • ${validadas} SEI`
                  : totalEnviadasTri === 0
                  ? "Nenhuma enviada"
                  : ehChefia && emAnaliseEquipe > 0 && validadas === 0
                  ? `${emAnaliseEquipe} em conferência c/ servidor(a)`
                  : emDilig > 0
                  ? `● ${emDilig} em diligência • ${validadas} SEI`
                  : `${validadas} validada(s) p/ SEI`}
              </span>
            </button>
          );
        })}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          NÍVEL 2 (MODULAR): STATUS DO TRIMESTRE + CHIPS DAS ESCOLAS DA CRE
         ══════════════════════════════════════════════════════════════════════ */}
      {trimestreSelecionado && (
        <div className="space-y-7">
          {/* Aviso institucional quando nenhuma escola enviou ou encaminhou à Chefia no trimestre selecionado */}
          {!carregandoResumo &&
            infoRedeTri &&
            (Number(infoRedeTri.aguardando_analise || 0) +
              Number(infoRedeTri.conferidos_aguardando_chefe || 0) +
              Number(infoRedeTri.em_diligencia || 0) +
              Number(infoRedeTri.validados_sei || 0) ===
            0 ? (
              <div className="max-w-4xl mx-auto rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 text-center">
                Nenhuma escola enviou prestação para análise.
              </div>
            ) : ehChefia && escolasExibidas.length === 0 ? (
              <div className="max-w-4xl mx-auto rounded-xl bg-indigo-50/70 border border-indigo-200 px-4 py-2.5 text-xs sm:text-sm font-medium text-indigo-950 text-center">
                Nenhuma prestação encaminhada à Chefia neste trimestre
                {Number(infoRedeTri.em_analise_equipe || 0) > 0
                  ? ` (${infoRedeTri.em_analise_equipe} em conferência pelo servidor responsável).`
                  : " (aguardando retorno de diligência pela escola/servidor)."}
              </div>
            ) : null)}

          {/* Placar Enxuto de Status das Escolas no Trimestre Selecionado */}
          {infoRedeTri && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 max-w-5xl mx-auto">
              <div className="rounded-xl bg-white border border-blue-200 px-4 py-2.5 text-center shadow-xs">
                <div className="text-[11px] font-extrabold uppercase text-blue-700">
                  {ehChefia ? "Com Servidor(a)" : "Aguardando UNIAG"}
                </div>
                <div className="text-xl font-extrabold text-blue-900">
                  {ehChefia
                    ? infoRedeTri.em_analise_equipe ?? infoRedeTri.aguardando_analise
                    : infoRedeTri.aguardando_analise}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-teal-200 px-4 py-2.5 text-center shadow-xs">
                <div className="text-[11px] font-extrabold uppercase text-teal-700">
                  {ehChefia ? "Aguardando Chefe" : "Enviadas à Chefe"}
                </div>
                <div className="text-xl font-extrabold text-teal-900">
                  {ehChefia
                    ? infoRedeTri.pendentes_acao_gestor ??
                      (infoRedeTri.conferidos_aguardando_chefe || 0)
                    : infoRedeTri.conferidos_aguardando_chefe || 0}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-amber-200 px-4 py-2.5 text-center shadow-xs">
                <div className="text-[11px] font-extrabold uppercase text-amber-700">
                  Em Diligência
                </div>
                <div className="text-xl font-extrabold text-amber-900">
                  {infoRedeTri.em_diligencia}
                </div>
              </div>

              <div className="rounded-xl bg-emerald-50/80 border border-emerald-300 px-4 py-2.5 text-center shadow-xs">
                <div className="text-[11px] font-extrabold uppercase text-emerald-800">
                  Validadas p/ SEI
                </div>
                <div className="text-xl font-extrabold text-emerald-900">
                  {infoRedeTri.validados_sei}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-slate-200 px-4 py-2.5 text-center shadow-xs">
                <div className="text-[11px] font-extrabold uppercase text-slate-500">
                  Não Enviadas
                </div>
                <div className="text-xl font-extrabold text-slate-700">
                  {infoRedeTri.em_elaboracao}
                </div>
              </div>
            </div>
          )}

          {/* Filtro da Chefia: Regional inteira x carteira própria (D3) */}
          {ehChefia && totalMinhaCarteiraChefe > 0 && (
            <div className="flex justify-center gap-2">
              {[
                { v: false, l: `Toda a Regional (${escolas.length})` },
                { v: true, l: `Minha carteira (${totalMinhaCarteiraChefe})` },
              ].map((opt) => (
                <button
                  key={String(opt.v)}
                  type="button"
                  onClick={() => setSomenteMinhaCarteira(opt.v)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    somenteMinhaCarteira === opt.v
                      ? "bg-violet-700 text-white border-violet-700"
                      : "bg-white text-violet-900 border-violet-300 hover:bg-violet-50"
                  }`}
                >
                  {opt.l}
                </button>
              ))}
            </div>
          )}

          {/* Chips Modulares das Escolas que Encaminharam o Trimestre para Análise */}
          {escolasExibidas.length === 0 ? (
            escolasEscopoBase.length === 0 && !ehChefia && Number(escopo?.total_carteira || 0) === 0 ? (
              <p className="text-center text-slate-500 py-6">
                Sua carteira ainda está vazia. A Chefe da UNIAG precisa vincular as escolas que você acompanha.
              </p>
            ) : null
          ) : (
            <div className="flex flex-wrap justify-center gap-3.5">
              {escolasExibidas.map((esc) => {
                const triEscResumo = esc.trimestres?.[trimestreSelecionado] || {};
                const stEsc = triEscResumo.status || "EM_ELABORACAO";
                const meta = STATUS_META[stEsc] || STATUS_META.EM_ELABORACAO;
                const selecionado = escolaSelecionadaId === esc.id;
                const naoPaga = ehChefia && esc.liberado_uniag === false;
                const apontamentosCount = Number(
                  triEscResumo.total_apontamentos_conferencia || 0
                );
                const temErros =
                  Number(triEscResumo.pendencias_erro_count || 0) > 0 ||
                  Number(triEscResumo.dodf_divergencias_count || 0) > 0;
                const responsavelTxt = esc.responsavel_nome
                  ? `Responsável: ${esc.responsavel_nome}`
                  : "Sem responsável na UNIAG";

                return (
                  <div
                    key={esc.id}
                    onClick={() => handleSelecionarEscola(esc.id)}
                    className={`bg-gradient-to-b from-violet-200 to-violet-50 rounded-lg px-4 py-2.5 shadow-md cursor-pointer hover:shadow-xl transition-transform hover:scale-105 text-center font-bold text-violet-950 text-xs sm:text-sm flex items-center gap-2 whitespace-nowrap ${
                      selecionado ? "ring-2 ring-green-600" : ""
                    } ${naoPaga ? "opacity-60" : ""}`}
                    title={`${esc.nome} — ${meta.label}${ehChefia ? ` • ${responsavelTxt} • ${PAGAMENTO_META[esc.situacao_pagamento]?.label || ""}` : ""}`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dot}`} />
                    <span>{esc.apelido || esc.nome}</span>
                    {ehChefia && !esc.responsavel_nome && (
                      <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200">
                        SEM RESP.
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => handleAbrirConferenciaEscola(esc.id, e)}
                      title="Abrir Relatório Automático de Conferência (Portarias DODF, Carimbo NF, Valores e Dossiê)"
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border transition cursor-pointer ${
                        temErros
                          ? "bg-rose-100 text-rose-900 border-rose-300 hover:bg-rose-200"
                          : apontamentosCount > 0
                          ? "bg-amber-100 text-amber-950 border-amber-300 hover:bg-amber-200"
                          : "bg-white/90 text-indigo-900 border-indigo-300 hover:bg-indigo-100"
                      }`}
                    >
                      <DocumentMagnifyingGlassIcon className="w-3 h-3" />
                      <span>
                        Conferir{apontamentosCount > 0 ? ` (${apontamentosCount})` : ""}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════
              NÍVEL 3: AUDITORIA DA ESCOLA SELECIONADA COM ABAS LIMPAS NO TOPO
             ══════════════════════════════════════════════════════════════════ */}
          {escolaSelecionadaId && (
            <div className="bg-white rounded-xl shadow-md p-5 sm:p-6 space-y-6 border border-slate-200">
              {carregandoEscola || !dadosEscola || !dadosTriEscola ? (
                <div className="py-12 text-center text-slate-500 font-medium">
                  Carregando prestação de contas da unidade escolar...
                </div>
              ) : !trimestreEncaminhadoOficialmente ? (
                <div className="py-10 text-center space-y-2">
                  <LockClosedIcon className="w-8 h-8 text-slate-400 mx-auto" />
                  <div className="text-sm font-extrabold text-slate-800">
                    Prestação ainda não encaminhada pela unidade escolar
                  </div>
                  <p className="text-xs text-slate-500 max-w-lg mx-auto">
                    Os lançamentos deste trimestre permanecem sob elaboração interna da escola/contabilidade e só ficam disponíveis para conferência após o envio oficial à UNIAG.
                  </p>
                </div>
              ) : (
                <>
                  {/* Cabeçalho da Escola + Abas Modulares (Estilo Print 3 do Conselho de Classe) */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="text-xl sm:text-2xl font-bold text-violet-950">
                        {dadosEscola.escola?.apelido || dadosEscola.escola?.nome}
                      </h2>

                      <button
                        type="button"
                        disabled={statusAtualTri === "ENVIADO_UNIAG"}
                        onClick={() => setAbaAtiva("portarias")}
                        title={
                          statusAtualTri === "ENVIADO_UNIAG"
                            ? "Clique em Receber Oficialmente abaixo para travar edições externas e iniciar a conferência"
                            : undefined
                        }
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold border-2 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          abaAtiva === "portarias" && statusAtualTri !== "ENVIADO_UNIAG"
                            ? "border-violet-700 bg-violet-700 text-white shadow-xs"
                            : "border-violet-400 bg-violet-50 text-violet-800 hover:bg-violet-100"
                        }`}
                      >
                        📊 PORTARIAS & RENDIMENTOS
                      </button>

                      <button
                        type="button"
                        disabled={statusAtualTri === "ENVIADO_UNIAG"}
                        onClick={() => setAbaAtiva("despesas")}
                        title={
                          statusAtualTri === "ENVIADO_UNIAG"
                            ? "Clique em Receber Oficialmente abaixo para travar edições externas e iniciar a conferência"
                            : undefined
                        }
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold border-2 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          abaAtiva === "despesas" && statusAtualTri !== "ENVIADO_UNIAG"
                            ? "border-violet-700 bg-violet-700 text-white shadow-xs"
                            : "border-violet-400 bg-violet-50 text-violet-800 hover:bg-violet-100"
                        }`}
                      >
                        🧾 DESPESAS ({dadosTriEscola.despesas?.length || 0})
                      </button>

                      <button
                        type="button"
                        disabled={statusAtualTri === "ENVIADO_UNIAG"}
                        onClick={() => setAbaAtiva("parecer")}
                        title={
                          statusAtualTri === "ENVIADO_UNIAG"
                            ? "Clique em Receber Oficialmente abaixo para travar edições externas e iniciar a conferência"
                            : undefined
                        }
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold border-2 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          abaAtiva === "parecer" && statusAtualTri !== "ENVIADO_UNIAG"
                            ? "border-emerald-700 bg-emerald-600 text-white shadow-xs"
                            : "border-emerald-500 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        }`}
                      >
                        ⚖️ PARECER PRÉ-SEI &amp; PDF SEI
                      </button>

                      <button
                        type="button"
                        onClick={() => setModalConferenciaAberto(true)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold border-2 transition cursor-pointer ${
                          (dadosTriEscola.relatorio_conferencia_uniag?.total_apontamentos || 0) > 0
                            ? "border-amber-500 bg-amber-50 text-amber-950 hover:bg-amber-100"
                            : "border-indigo-500 bg-indigo-50 text-indigo-950 hover:bg-indigo-100"
                        }`}
                      >
                        <DocumentMagnifyingGlassIcon className="w-4 h-4" />
                        Relatório de Conferência (
                        {dadosTriEscola.relatorio_conferencia_uniag?.total_apontamentos || 0})
                      </button>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusEscolaMeta.badge}`}
                    >
                      <span className={`w-2 h-2 rounded-full ${statusEscolaMeta.dot}`} />
                      {statusEscolaMeta.label}
                    </span>
                  </div>

                  {/* Faixa de Identificação Oficial UEx + 4 Saldos do Trimestre */}
                  <div className="space-y-3">
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                      <div>
                        <strong className="text-slate-900">
                          {dadosEscola.uex?.nome_uex}
                        </strong>{" "}
                        • CNPJ:{" "}
                        <span className="font-mono font-semibold">
                          {dadosEscola.uex?.cnpj || "Não informado"}
                        </span>
                      </div>
                      <div>
                        Direção:{" "}
                        <strong>
                          {dadosEscola.escola?.diretor || "Não vinculado"}
                        </strong>{" "}
                        • <strong>{dadosTriEscola.titulo}</strong>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-center">
                        <div className="text-[10px] font-extrabold uppercase text-slate-500">
                          Saldo PDAF Ordinário
                        </div>
                        <div className="text-base font-extrabold text-blue-900">
                          {formatBRL(dadosTriEscola.saldos_topo?.ordinario || 0)}
                        </div>
                      </div>

                      <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-center">
                        <div className="text-[10px] font-extrabold uppercase text-slate-500">
                          Saldo Emenda Parlamentar
                        </div>
                        <div className="text-base font-extrabold text-blue-900">
                          {formatBRL(dadosTriEscola.saldos_topo?.emenda || 0)}
                        </div>
                      </div>

                      <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-center">
                        <div className="text-[10px] font-extrabold uppercase text-slate-500">
                          Saldo Rendimento
                        </div>
                        <div className="text-base font-extrabold text-blue-900">
                          {formatBRL(dadosTriEscola.saldos_topo?.rendimento || 0)}
                        </div>
                      </div>

                      <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3.5 py-2.5 text-center">
                        <div className="text-[10px] font-extrabold uppercase text-emerald-800">
                          Saldo Total Recursos
                        </div>
                        <div className="text-base font-extrabold text-blue-900">
                          {formatBRL(dadosTriEscola.saldos_topo?.total_recursos || 0)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* ── GATE DE CUSTÓDIA OFICIAL (REGRA 1 -> REGRA 2) ── */}
                  {statusAtualTri === "ENVIADO_UNIAG" && (
                    <div className="rounded-2xl border-2 border-indigo-300 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-6 text-center space-y-4 shadow-xs">
                      <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-700 text-white flex items-center justify-center shadow-md">
                        <LockClosedIcon className="w-6 h-6" />
                      </div>
                      <div className="max-w-2xl mx-auto space-y-1.5">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
                          Remessa Pronta na Fila • Aguardando Recebimento Oficial da UNIAG
                        </div>
                        <h3 className="text-lg font-extrabold text-slate-900">
                          Receber Oficialmente o {trimestreSelecionado}º Trimestre/{exercicio} para Conferência
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                          Enquanto não recebido oficialmente, o escritório contábil/escola ainda pode acionar{" "}
                          <strong>“Retomar Edição”</strong> para ajustes pontuais. Ao clicar abaixo, o sistema registra o início oficial da sua conferência, muda o botão da escola para{" "}
                          <strong>“🔒 UNIAG ANALISANDO...”</strong> (bloqueando alterações externas) e libera as abas de Portarias, Despesas, Dossiê e Parecer Pré-SEI.
                        </p>
                      </div>
                      <div>
                        <button
                          type="button"
                          disabled={salvandoParecer}
                          onClick={() => handleRegistrarDecisaoUniag("EM_ANALISE")}
                          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold shadow-md transition cursor-pointer"
                        >
                          <LockClosedIcon className="w-4 h-4" />
                          {salvandoParecer
                            ? "Registrando Recebimento..."
                            : `Receber Oficialmente ${trimestreSelecionado}º Trimestre p/ Análise`}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ── ABA 1: PORTARIAS & RENDIMENTOS (ESPELHO SOMENTE-LEITURA) ── */}
                  {statusAtualTri !== "ENVIADO_UNIAG" && abaAtiva === "portarias" && (
                    <div className="space-y-6">
                      {/* Ordinário */}
                      <div className="space-y-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-blue-900 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200">
                          PDAF Ordinário
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse min-w-[820px] text-xs sm:text-sm">
                            <thead>
                              <tr className="bg-slate-800 text-white text-[11px] font-bold uppercase">
                                <th className="py-2 px-3">Código</th>
                                <th className="py-2 px-3">Portaria</th>
                                <th className="py-2 px-3 text-right">Crédito Custeio</th>
                                <th className="py-2 px-3 text-right">Crédito Capital</th>
                                <th className="py-2 px-3 text-right">Despesa Custeio</th>
                                <th className="py-2 px-3 text-right">Despesa Capital</th>
                                <th className="py-2 px-3 text-right bg-emerald-900/60">
                                  Saldo Custeio
                                </th>
                                <th className="py-2 px-3 text-right bg-emerald-900/60">
                                  Saldo Capital
                                </th>
                                <th className="py-2 px-3 text-right bg-emerald-950/80">
                                  Total Ordinário
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {(dadosTriEscola.ordinario?.linhas || []).length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={9}
                                    className="py-5 text-center text-slate-400"
                                  >
                                    Nenhuma Portaria Ordinária lançada pela escola neste trimestre.
                                  </td>
                                </tr>
                              ) : (
                                dadosTriEscola.ordinario.linhas.map((l) => (
                                  <tr key={l.portaria_id} className="hover:bg-slate-50">
                                    <td className="py-2 px-3 font-mono font-bold text-slate-900">
                                      {l.numero_portaria}
                                    </td>
                                    <td className="py-2 px-3">
                                      <div className="font-semibold text-slate-800">
                                        {l.titulo_portaria}
                                      </div>
                                      {!l.eh_recurso_proprio_sistema &&
                                        (Array.isArray(l.ata_documentos) &&
                                        l.ata_documentos.length > 0 ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const qtdEv =
                                                Number(
                                                  l.atas_eventos_count || 0
                                                ) ||
                                                new Set(
                                                  l.ata_documentos.map(
                                                    (a) =>
                                                      a.lote_uid ||
                                                      `DOC_${a.id}`
                                                  )
                                                ).size;
                                              if (qtdEv > 1) {
                                                setModalAtasUniag(l);
                                              } else if (
                                                l.ata_documentos.length === 1
                                              ) {
                                                abrirDocumentoDossiePdaf(
                                                  api,
                                                  l.ata_documentos[0].id,
                                                  {
                                                    escolaId:
                                                      escolaSelecionadaId,
                                                    isCre: true,
                                                  }
                                                );
                                              } else {
                                                abrirDossieMescladoPdaf(
                                                  api,
                                                  l.ata_documentos.map(
                                                    (a) => a.id
                                                  ),
                                                  {
                                                    escolaId:
                                                      escolaSelecionadaId,
                                                    isCre: true,
                                                  }
                                                );
                                              }
                                            }}
                                            title="Visualizar Ata(s) de Prioridades assinada(s) pelo corpo diretivo"
                                            className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                                          >
                                            <EyeIcon className="w-3 h-3" />
                                            {(Number(
                                              l.atas_eventos_count || 0
                                            ) || 1) > 1
                                              ? `Atas de Prioridades (${l.atas_eventos_count})`
                                              : "Ata de Prioridades"}
                                          </button>
                                        ) : !Boolean(l.eh_origem_2024 || (l.eh_reprogramado && !l.eh_transporte_anual)) ? (
                                          <span className="mt-1 inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                            Sem Ata
                                          </span>
                                        ) : null)}
                                    </td>
                                    <td className="py-2 px-3 text-right">
                                      {formatBRL(l.credito_custeio)}
                                    </td>
                                    <td className="py-2 px-3 text-right">
                                      {formatBRL(l.credito_capital)}
                                    </td>
                                    <td className="py-2 px-3 text-right text-rose-700">
                                      {formatBRL(l.despesa_custeio)}
                                    </td>
                                    <td className="py-2 px-3 text-right text-rose-700">
                                      {formatBRL(l.despesa_capital)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-bold bg-emerald-50/50 text-emerald-900">
                                      {formatBRL(l.saldo_custeio)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-bold bg-emerald-50/50 text-emerald-900">
                                      {formatBRL(l.saldo_capital)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-extrabold bg-emerald-100/60 text-emerald-950">
                                      {formatBRL(l.saldo_total)}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                            {(dadosTriEscola.ordinario?.linhas || []).length > 0 && (
                              <tfoot>
                                <tr className="bg-slate-100 font-extrabold text-slate-900 border-t-2 border-slate-300">
                                  <td colSpan={2} className="py-2 px-3 text-right">
                                    TOTAL ORDINÁRIO:
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    {formatBRL(dadosTriEscola.ordinario.totais.credito_custeio)}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    {formatBRL(dadosTriEscola.ordinario.totais.credito_capital)}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    {formatBRL(dadosTriEscola.ordinario.totais.despesa_custeio)}
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    {formatBRL(dadosTriEscola.ordinario.totais.despesa_capital)}
                                  </td>
                                  <td className="py-2 px-3 text-right text-emerald-900">
                                    {formatBRL(dadosTriEscola.ordinario.totais.saldo_custeio)}
                                  </td>
                                  <td className="py-2 px-3 text-right text-emerald-900">
                                    {formatBRL(dadosTriEscola.ordinario.totais.saldo_capital)}
                                  </td>
                                  <td className="py-2 px-3 text-right text-emerald-950">
                                    {formatBRL(dadosTriEscola.ordinario.totais.saldo_total)}
                                  </td>
                                </tr>
                              </tfoot>
                            )}
                          </table>
                        </div>
                      </div>

                      {/* Emendas Parlamentares */}
                      <div className="space-y-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-violet-900 bg-violet-50 px-3 py-1.5 rounded-lg border border-violet-200">
                          Emendas Parlamentares
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse min-w-[820px] text-xs sm:text-sm">
                            <thead>
                              <tr className="bg-slate-800 text-white text-[11px] font-bold uppercase">
                                <th className="py-2 px-3">Código</th>
                                <th className="py-2 px-3">Portaria / Parlamentar</th>
                                <th className="py-2 px-3 text-right">Crédito Custeio</th>
                                <th className="py-2 px-3 text-right">Crédito Capital</th>
                                <th className="py-2 px-3 text-right">Despesa Custeio</th>
                                <th className="py-2 px-3 text-right">Despesa Capital</th>
                                <th className="py-2 px-3 text-right bg-emerald-900/60">
                                  Saldo Custeio
                                </th>
                                <th className="py-2 px-3 text-right bg-emerald-900/60">
                                  Saldo Capital
                                </th>
                                <th className="py-2 px-3 text-right bg-emerald-950/80">
                                  Total Parlamentar
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {(dadosTriEscola.emendas?.linhas || []).length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={9}
                                    className="py-5 text-center text-slate-400"
                                  >
                                    Nenhuma Emenda Parlamentar vigente neste trimestre.
                                  </td>
                                </tr>
                              ) : (
                                dadosTriEscola.emendas.linhas.map((l) => (
                                  <tr key={l.portaria_id} className="hover:bg-slate-50">
                                    <td className="py-2 px-3 font-mono font-bold text-slate-900">
                                      {l.numero_portaria}
                                    </td>
                                    <td className="py-2 px-3">
                                      <div className="font-semibold text-slate-800">
                                        {l.titulo_portaria}
                                      </div>
                                      {l.deputado && (
                                        <div className="text-[11px] text-violet-700 font-semibold">
                                          Dep.: {l.deputado}
                                        </div>
                                      )}
                                      {!l.eh_recurso_proprio_sistema &&
                                        (Array.isArray(l.ata_documentos) &&
                                        l.ata_documentos.length > 0 ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const qtdEv =
                                                Number(
                                                  l.atas_eventos_count || 0
                                                ) ||
                                                new Set(
                                                  l.ata_documentos.map(
                                                    (a) =>
                                                      a.lote_uid ||
                                                      `DOC_${a.id}`
                                                  )
                                                ).size;
                                              if (qtdEv > 1) {
                                                setModalAtasUniag(l);
                                              } else if (
                                                l.ata_documentos.length === 1
                                              ) {
                                                abrirDocumentoDossiePdaf(
                                                  api,
                                                  l.ata_documentos[0].id,
                                                  {
                                                    escolaId:
                                                      escolaSelecionadaId,
                                                    isCre: true,
                                                  }
                                                );
                                              } else {
                                                abrirDossieMescladoPdaf(
                                                  api,
                                                  l.ata_documentos.map(
                                                    (a) => a.id
                                                  ),
                                                  {
                                                    escolaId:
                                                      escolaSelecionadaId,
                                                    isCre: true,
                                                  }
                                                );
                                              }
                                            }}
                                            title="Visualizar Ata(s) de Prioridades assinada(s) pelo corpo diretivo"
                                            className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                                          >
                                            <EyeIcon className="w-3 h-3" />
                                            {(Number(
                                              l.atas_eventos_count || 0
                                            ) || 1) > 1
                                              ? `Atas de Prioridades (${l.atas_eventos_count})`
                                              : "Ata de Prioridades"}
                                          </button>
                                        ) : !Boolean(l.eh_origem_2024 || (l.eh_reprogramado && !l.eh_transporte_anual)) ? (
                                          <span className="mt-1 inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                            Sem Ata
                                          </span>
                                        ) : null)}
                                    </td>
                                    <td className="py-2 px-3 text-right">
                                      {formatBRL(l.credito_custeio)}
                                    </td>
                                    <td className="py-2 px-3 text-right">
                                      {formatBRL(l.credito_capital)}
                                    </td>
                                    <td className="py-2 px-3 text-right text-rose-700">
                                      {formatBRL(l.despesa_custeio)}
                                    </td>
                                    <td className="py-2 px-3 text-right text-rose-700">
                                      {formatBRL(l.despesa_capital)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-bold bg-emerald-50/50 text-emerald-900">
                                      {formatBRL(l.saldo_custeio)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-bold bg-emerald-50/50 text-emerald-900">
                                      {formatBRL(l.saldo_capital)}
                                    </td>
                                    <td className="py-2 px-3 text-right font-extrabold bg-emerald-100/60 text-emerald-950">
                                      {formatBRL(l.saldo_total)}
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Quadro de Rendimentos do Trimestre */}
                      <div className="rounded-xl bg-amber-50/50 border border-amber-200 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                            Rendimentos de Aplicação Financeira ({trimestreSelecionado}º Trimestre)
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                              (dadosTriEscola.rendimentos?.extratos_anexados_count || 0) === 3
                                ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                : "bg-white text-amber-900 border-amber-300"
                            }`}
                          >
                            <DocumentTextIcon className="w-3.5 h-3.5" />
                            Extratos BRB:{" "}
                            {dadosTriEscola.rendimentos?.extratos_anexados_count || 0}/3
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                          <div className="bg-white rounded-lg p-2.5 border border-amber-200 flex flex-col justify-between gap-1">
                            <div>
                              <span className="block text-[10px] font-bold uppercase text-slate-500">
                                {trimestreSelecionado === 1
                                  ? `Reprogramado ${exercicio - 1}`
                                  : `Saldo ${trimestreSelecionado - 1}º Tri`}
                              </span>
                              <strong className="text-sm text-slate-900">
                                {formatBRL(dadosTriEscola.rendimentos?.saldo_anterior || 0)}
                              </strong>
                            </div>
                            <span className="text-[10px] font-semibold text-slate-500">
                              Cust: {formatBRL(dadosTriEscola.rendimentos?.saldo_anterior_custeio || 0)} • Cap:{" "}
                              {formatBRL(dadosTriEscola.rendimentos?.saldo_anterior_capital || 0)}
                            </span>
                          </div>
                          {(dadosTriEscola.rendimentos?.meses || []).map((m) => {
                            const ehCapital =
                              String(m.natureza || "CUSTEIO").toUpperCase() ===
                              "CAPITAL";
                            const temExtrato = Boolean(m.extrato?.id);
                            return (
                              <div
                                key={m.mes}
                                className="bg-white rounded-lg p-2.5 border border-amber-200 flex flex-col justify-between gap-1.5"
                              >
                                <div>
                                  <span className="block text-[10px] font-bold uppercase text-slate-500">
                                    Mês {m.label}
                                  </span>
                                  <strong className="text-sm text-slate-900">
                                    {formatBRL(m.valor || 0)}
                                  </strong>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-1">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                      ehCapital
                                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                        : "bg-blue-50 text-blue-800 border-blue-200"
                                    }`}
                                  >
                                    {ehCapital ? "Capital" : "Custeio"}
                                  </span>

                                  {temExtrato ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        abrirDocumentoDossiePdaf(
                                          api,
                                          m.extrato.id,
                                          {
                                            escolaId: escolaSelecionadaId,
                                            isCre: true,
                                          }
                                        )
                                      }
                                      title={`Visualizar extrato em PDF: ${m.extrato.nome_original}`}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                                    >
                                      <EyeIcon className="w-3 h-3" />
                                      Extrato
                                    </button>
                                  ) : Number(m.valor || 0) > 0 ? (
                                    <span
                                      title="Rendimento informado manualmente sem PDF anexado"
                                      className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                                    >
                                      Sem PDF
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            );
                          })}
                          <div className="bg-emerald-50 rounded-lg p-2.5 border border-emerald-300 flex flex-col justify-between gap-1">
                            <div>
                              <span className="block text-[10px] font-bold uppercase text-emerald-800">
                                Saldo Final Rend.
                              </span>
                              <strong className="text-sm text-emerald-950">
                                {formatBRL(dadosTriEscola.rendimentos?.saldo_final || 0)}
                              </strong>
                            </div>
                            <span className="text-[10px] font-semibold text-emerald-800/80">
                              Cust: {formatBRL(dadosTriEscola.rendimentos?.saldo_custeio || 0)} • Cap:{" "}
                              {formatBRL(dadosTriEscola.rendimentos?.saldo_capital || 0)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* ── ABA 2: RELAÇÃO DE DESPESAS REALIZADAS ── */}
                  {statusAtualTri !== "ENVIADO_UNIAG" && abaAtiva === "despesas" && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[1120px] text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-slate-800 text-white text-[11px] font-bold uppercase">
                            <th className="py-2.5 px-3">Compra</th>
                            <th className="py-2.5 px-3">Data Pagto</th>
                            <th className="py-2.5 px-3">Doc. Fiscal</th>
                            <th className="py-2.5 px-3">Nº OS / 3 Orçamentos</th>
                            <th className="py-2.5 px-3">Fornecedor</th>
                            <th className="py-2.5 px-3">CNPJ / CPF</th>
                            <th className="py-2.5 px-3">Descrição Geral</th>
                            <th className="py-2.5 px-3">Fonte / Portaria</th>
                            <th className="py-2.5 px-3">Proc. Incorporação</th>
                            <th className="py-2.5 px-3 text-right">Custeio</th>
                            <th className="py-2.5 px-3 text-right">Capital</th>
                            <th className="py-2.5 px-3 text-center">Dossiê</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {(dadosTriEscola.despesas || []).length === 0 ? (
                            <tr>
                              <td
                                colSpan={12}
                                className="py-10 text-center text-slate-400"
                              >
                                Nenhuma despesa registrada pela escola neste trimestre.
                              </td>
                            </tr>
                          ) : (
                            dadosTriEscola.despesas.map((d) => (
                              <tr key={d.id} className="hover:bg-slate-50">
                                <td className="py-2.5 px-3 font-bold text-slate-900">
                                  {d.compra}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  {formatDataBR(d.data_pagamento)}
                                </td>
                                <td className="py-2.5 px-3">
                                  {d.documento_fiscal || "—"}
                                </td>
                                <td className="py-2.5 px-3">
                                  {d.ordem_servico_orcamentos || "—"}
                                </td>
                                <td className="py-2.5 px-3 font-semibold text-slate-900">
                                  {d.fornecedor}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-xs">
                                  {d.cnpj_cpf || "—"}
                                </td>
                                <td className="py-2.5 px-3">{d.descricao_geral}</td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-violet-50 text-violet-900 border border-violet-200 font-mono">
                                    {d.fonte_codigo}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 font-mono text-xs">
                                  {d.processo_incorporacao || "—"}
                                </td>
                                <td className="py-2.5 px-3 text-right font-bold text-blue-900">
                                  {Number(d.valor_custeio || 0) > 0
                                    ? formatBRL(d.valor_custeio)
                                    : "—"}
                                </td>
                                <td className="py-2.5 px-3 text-right font-bold text-emerald-900">
                                  {Number(d.valor_capital || 0) > 0
                                    ? formatBRL(d.valor_capital)
                                    : "—"}
                                </td>
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <PillsDossiePdaf
                                    isCre
                                    escolaId={d.escola_id || escolaSelecionadaId}
                                    documentos={d.documentos}
                                  />
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* ── ABA 3: PARECER PRÉ-SEI DA UNIAG & PLANILHA OFICIAL (.XLSX) ── */}
                  {statusAtualTri !== "ENVIADO_UNIAG" && abaAtiva === "parecer" && (
                    <div className="max-w-4xl mx-auto space-y-5">
                      {/* Observações enviadas pela Escola */}
                      {dadosTriEscola.prestacao && (
                        <div className="rounded-xl bg-blue-50/60 border border-blue-200 p-4 text-xs sm:text-sm text-slate-800 space-y-1">
                          <div className="font-extrabold uppercase text-[11px] text-blue-900">
                            Remessa da Unidade Escolar
                          </div>
                          <div>
                            <strong>Enviado por:</strong>{" "}
                            {dadosTriEscola.prestacao.enviado_por || "—"}
                            {dadosTriEscola.prestacao.observacoes_escola && (
                              <>
                                {" "}
                                • <strong>Nota da Direção:</strong>{" "}
                                {dadosTriEscola.prestacao.observacoes_escola}
                              </>
                            )}
                          </div>
                          {dadosTriEscola.prestacao.analisado_por && (
                            <div className="text-xs text-slate-600">
                              Última análise UNIAG por:{" "}
                              <strong>{dadosTriEscola.prestacao.analisado_por}</strong>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Ressarcimentos / Recomposições com Recursos Próprios no Trimestre */}
                      {(dadosTriEscola.recursos_proprios || []).length > 0 && (
                        <div className="rounded-xl bg-teal-50/60 border border-teal-200 p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-teal-950">
                              <BanknotesIcon className="w-4 h-4 text-teal-800" />
                              <span>
                                Ressarcimentos com Recursos Próprios ({dadosTriEscola.recursos_proprios.length})
                              </span>
                            </div>
                            <span className="text-xs font-extrabold text-teal-900">
                              Total recomposto:{" "}
                              {formatBRL(
                                dadosTriEscola.recursos_proprios_totais?.total || 0
                              )}
                            </span>
                          </div>

                          <div className="space-y-2">
                            {dadosTriEscola.recursos_proprios.map((rp) => {
                              const ehCap = rp.natureza === "CAPITAL";
                              const docCp = (rp.documentos || [])[0] || null;
                              return (
                                <div
                                  key={rp.id}
                                  className="rounded-xl bg-white border border-teal-200/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                                >
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <strong className="text-slate-900">
                                        {formatDataBR(rp.data_deposito)}
                                      </strong>
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                          ehCap
                                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                            : "bg-blue-50 text-blue-800 border-blue-200"
                                        }`}
                                      >
                                        {ehCap ? "Capital" : "Custeio"}
                                      </span>
                                      <span className="font-bold text-teal-900">
                                        → {rp.destino_label}
                                      </span>
                                    </div>
                                    <p className="text-slate-700">
                                      <strong>Motivo relatado pela UEx:</strong>{" "}
                                      {rp.motivo}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-2.5 shrink-0">
                                    <strong className="text-sm font-extrabold text-emerald-900">
                                      + {formatBRL(rp.valor)}
                                    </strong>
                                    {docCp ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          abrirDocumentoDossiePdaf(
                                            api,
                                            docCp.id,
                                            {
                                              escolaId: escolaSelecionadaId,
                                              isCre: true,
                                            }
                                          )
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                                        title={`Abrir comprovante de depósito: ${docCp.nome_original}`}
                                      >
                                        <EyeIcon className="w-3.5 h-3.5" />
                                        Ver Comprovante
                                      </button>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                        Sem comprovante
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Verificador Automático de Conformidade Pré-SEI */}
                      {(dadosTriEscola.pendencias || []).length === 0 ? (
                        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-3">
                          <CheckCircleIcon className="w-6 h-6 text-emerald-600 shrink-0" />
                          <div className="text-sm text-emerald-950 font-semibold">
                            Auditoria aritmética 100% consistente: todos os saldos de Portarias, Emendas, Rendimentos e CNPJ conferem sem divergências.
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                            Apontamentos Automáticos do Motor Contábil
                          </div>
                          {dadosTriEscola.pendencias.map((p, idx) => (
                            <div
                              key={idx}
                              className={`rounded-xl p-3 text-xs sm:text-sm font-medium flex items-start gap-2.5 border ${
                                p.nivel === "ERRO"
                                  ? "bg-rose-50 text-rose-900 border-rose-200"
                                  : "bg-amber-50 text-amber-900 border-amber-200"
                              }`}
                            >
                              <ExclamationTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>
                                <strong>
                                  {p.nivel === "ERRO" ? "Erro Contábil:" : "Alerta Documental:"}
                                </strong>{" "}
                                {p.mensagem}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Campos de Despacho Pré-SEI da UNIAG */}
                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Nº do Processo SEI de Prestação de Contas (Opcional)
                          </label>
                          <input
                            type="text"
                            value={processoSeiUniag}
                            onChange={(e) => setProcessoSeiUniag(e.target.value)}
                            placeholder="Ex.: 00080-00099999/2026-11"
                            className="w-full sm:w-96 rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">
                            Parecer Técnico / Orientação da UNIAG para a Escola (Obrigatório em caso de Diligência)
                          </label>
                          <textarea
                            rows={3}
                            value={parecerUniag}
                            onChange={(e) => setParecerUniag(e.target.value)}
                            placeholder="Descreva eventuais pendências documentais (ex.: informar nº do processo de incorporação da Compra 04) ou registre o despacho de aprovação Pré-SEI..."
                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                          />
                        </div>
                      </div>

                      {/* Barra de Ações Oficiais da UNIAG + Download do Demonstrativo PDF Oficial SEI-GDF */}
                      <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={baixandoPlanilha}
                            onClick={() => handleExportarPdfEscola({ visualizar: false })}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-violet-950 bg-violet-50 border border-violet-300 hover:bg-violet-100 disabled:opacity-50 transition cursor-pointer"
                          >
                            <ArrowDownTrayIcon className="w-4 h-4" />
                            {baixandoPlanilha
                              ? "Gerando .pdf..."
                              : `Baixar Planilha Oficial SEI — ${trimestreSelecionado}º Tri/${exercicio} (.pdf)`}
                          </button>

                          <button
                            type="button"
                            disabled={baixandoPlanilha}
                            onClick={() => handleExportarPdfEscola({ visualizar: true })}
                            title="Abrir prévia do PDF oficial da unidade escolar em nova aba"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 transition cursor-pointer"
                          >
                            <EyeIcon className="w-4 h-4 text-violet-700" />
                            Visualizar PDF
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          {podeConferir && (
                            <button
                              type="button"
                              disabled={salvandoParecer || statusAtualTri === "EM_ANALISE"}
                              onClick={() => handleRegistrarDecisaoUniag("EM_ANALISE")}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-indigo-900 bg-indigo-50 border border-indigo-300 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
                            >
                              <ClockIcon className="w-4 h-4" />
                              {statusAtualTri === "EM_ANALISE" ? "Em conferência" : "Iniciar Conferência"}
                            </button>
                          )}

                          {podeDiligenciar && (
                            <button
                              type="button"
                              disabled={salvandoParecer}
                              onClick={() => handleRegistrarDecisaoUniag("EM_DILIGENCIA")}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-amber-950 bg-amber-100 border border-amber-300 hover:bg-amber-200 disabled:opacity-50 cursor-pointer"
                            >
                              <ArrowUturnLeftIcon className="w-4 h-4" />
                              Devolver em Diligência
                            </button>
                          )}

                          {podeConferir && !podeValidarSei && (
                            <button
                              type="button"
                              disabled={salvandoParecer}
                              onClick={() => handleRegistrarDecisaoUniag("CONFERIDO_UNIAG")}
                              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 shadow-md cursor-pointer"
                            >
                              <CheckCircleIcon className="w-4 h-4" />
                              Conferido • Enviar à Chefe
                            </button>
                          )}

                          {podeValidarAgora && (
                            <button
                              type="button"
                              disabled={salvandoParecer}
                              onClick={() => handleRegistrarDecisaoUniag("VALIDADO_SEI")}
                              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 shadow-md cursor-pointer"
                            >
                              <ShieldCheckIcon className="w-4 h-4" />
                              Validar p/ SEI!
                            </button>
                          )}

                          {podeReabrir && (
                            <button
                              type="button"
                              disabled={salvandoParecer}
                              onClick={() => handleRegistrarDecisaoUniag("REABRIR_ANALISE")}
                              title="Volta o trimestre para conferência. Exige justificativa no campo Parecer."
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                            >
                              <LockOpenIcon className="w-4 h-4" />
                              Reabrir Análise
                            </button>
                          )}

                          {!podeConferir && !podeDiligenciar && !podeValidarAgora && !podeReabrir && (
                            <span className="text-xs font-semibold text-slate-500">
                              {statusAtualTri === "EM_ELABORACAO" || statusAtualTri === "EM_DILIGENCIA"
                                ? "Aguardando a escola enviar o trimestre à UNIAG."
                                : statusAtualTri === "VALIDADO_SEI"
                                ? "Trimestre validado pela Chefe da UNIAG."
                                : "Encaminhado à Chefe da UNIAG • aguardando validação final."}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Histórico imutável da prestação (quem fez o quê e quando) */}
                      <div className="pt-3 border-t border-slate-200 space-y-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                          Histórico da Prestação — {trimestreSelecionado}º Trimestre/{exercicio}
                        </div>
                        {historico.length === 0 ? (
                          <p className="text-xs text-slate-500">Nenhuma movimentação registrada ainda.</p>
                        ) : (
                          <ul className="space-y-1.5">
                            {historico.map((h) => (
                              <li
                                key={h.id}
                                className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-700"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span>
                                    <strong className="text-slate-900">{h.status_novo_label}</strong>
                                    {" • "}
                                    {h.usuario_nome || (h.origem === "ESCOLA" ? "Escola" : "UNIAG")}
                                    {h.cargo_label ? ` (${h.cargo_label})` : h.origem === "ESCOLA" ? " (Escola)" : ""}
                                  </span>
                                  <span className="text-slate-500">
                                    {h.criado_em ? new Date(h.criado_em).toLocaleString("pt-BR") : ""}
                                  </span>
                                </div>
                                {h.parecer && (
                                  <p className="mt-1 text-slate-600 whitespace-pre-line">{h.parecer}</p>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal Prêmium — Base Oficial de Portarias do DODF na Regional */}
      <ModalPortariasDodfUniag
        aberto={modalDodfAberto}
        onFechar={() => setModalDodfAberto(false)}
        exercicio={exercicio}
        ehChefia={ehChefia}
        regionalNome={regional?.apelido || regional?.nome || ""}
        onAtualizado={async () => {
          await carregarResumoRegional(exercicio);
          if (escolaSelecionadaId) {
            await carregarEspelhoEscola(escolaSelecionadaId, exercicio);
          }
        }}
      />

      {/* Modal Prêmium — Histórico de Atas de Prioridades da Portaria / Emenda */}
      <ModalAtasPortariaPdaf
        aberto={Boolean(modalAtasUniag)}
        onFechar={() => setModalAtasUniag(null)}
        portariaLinha={modalAtasUniag}
        exercicio={exercicio}
        trimestre={trimestreSelecionado || 1}
        bloqueadoTrimestre={true}
        isCre={true}
        escolaId={escolaSelecionadaId}
      />

      {/* Modal Prêmium — Relatório Automático de Conferência UNIAG por Escola */}
      <ModalRelatorioConferenciaUniag
        aberto={modalConferenciaAberto}
        onFechar={() => setModalConferenciaAberto(false)}
        carregando={carregandoEscola}
        dadosEscola={dadosEscola}
        trimestre={trimestreSelecionado || 1}
        exercicio={exercicio}
        onAplicarMinutaNoParecer={handleAplicarMinutaConferencia}
        onReceberParaAnalise={() => handleRegistrarDecisaoUniag("EM_ANALISE")}
        recebendoAnalise={salvandoParecer}
      />

      {/* Modal Prêmium — Confirmação Institucional de Validação p/ SEI-GDF */}
      {confirmarValidacaoSei && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="bg-gradient-to-r from-emerald-800 to-emerald-600 px-5 py-3.5 text-white flex items-center gap-2.5">
              <ShieldCheckIcon className="w-5 h-5" />
              <h3 className="text-sm sm:text-base font-extrabold">
                Confirmar Validação Pré-SEI (Chefia UNIAG)
              </h3>
            </div>
            <div className="p-5 space-y-3 text-xs sm:text-sm text-slate-700">
              <p>
                Confirma a <strong>VALIDAÇÃO p/ SEI</strong> do{" "}
                <strong>
                  {trimestreSelecionado}º Trimestre/{exercicio}
                </strong>{" "}
                de{" "}
                <strong>
                  {dadosEscola?.escola?.apelido || dadosEscola?.escola?.nome || "Unidade Escolar"}
                </strong>
                ?
              </p>
              <p className="text-xs text-slate-500">
                Esta decisão fica gravada na trilha de auditoria oficial da Regional em seu nome e habilita o encaminhamento do demonstrativo em PDF para a GPDAF/SEEDF.
              </p>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmarValidacaoSei(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={salvandoParecer}
                onClick={() => handleRegistrarDecisaoUniag("VALIDADO_SEI", true)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-xs cursor-pointer"
              >
                {salvandoParecer ? "Validando..." : "Confirmar e Validar p/ SEI"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
