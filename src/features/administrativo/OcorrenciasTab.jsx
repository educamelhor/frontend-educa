// src/features/administrativo/OcorrenciasTab.jsx
// ============================================================================
// Aba 3: CENTRAL DE REGISTROS ADMINISTRATIVOS & GESTÃO DE LANÇAMENTOS / MENSAGENS EM LOTE
// - Cabeçalho de Lotes com 2 botões alternadores:
//   1) Lançamentos em lote (Edição Coletiva, Cancelamento/Reativação e Exclusão)
//   2) Mensagens em lote (Edição, Criação e Exclusão de mensagens nos quadros
//      "Observações:" e "MENSAGEM" das Folhas de Frequência SEEDF)
// - Lista individual de Abonos, Atestados, Licenças, Afastamentos, Faltas e Acordos
// ============================================================================

import React, { useState, useMemo } from "react";
import { toast } from "react-hot-toast";
import {
  PlusIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  TrashIcon,
  NoSymbolIcon,
  ArrowPathIcon,
  CalendarDaysIcon,
  Square2StackIcon,
  ChatBubbleBottomCenterTextIcon,
  UserGroupIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import {
  TIPOS_OCORRENCIA_ADMIN,
  getTiposOcorrenciaPorRede,
  resolverEhPublicaSeedfAdmin,
  LIMITE_ABONOS_ANUAL,
  formatarResumoJornadaCurto,
  obterMatriculaRealExibicao,
} from "./useAdministrativoData";

function fmtDataBR(iso) {
  if (!iso) return "—";
  const parts = String(iso).slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function fmtMesAnoBR(ym) {
  if (!ym) return "Todos os Meses";
  const parts = String(ym).slice(0, 7).split("-");
  if (parts.length !== 2) return ym;
  return `${parts[1]}/${parts[0]}`;
}

const OPCOES_DESTINO_MENSAGEM = [
  {
    value: "observacoes",
    label: 'Quadro "Observações:" (Frente)',
    shortLabel: 'Quadro "Observações:"',
  },
  {
    value: "mensagem_verso",
    label: 'Quadro "MENSAGEM" (Verso)',
    shortLabel: 'Quadro "MENSAGEM"',
  },
  {
    value: "ambos",
    label: "Ambos os Quadros (Frente e Verso)",
    shortLabel: "Observações + MENSAGEM",
  },
];

const OPCOES_PUBLICO_MENSAGEM = [
  { value: "todos", label: "Todos os Servidores" },
  { value: "professores", label: "Só Professores / Docentes" },
  { value: "efetivos", label: "Somente Efetivos" },
  { value: "temporarios", label: "Somente Contrato Temporário" },
  { value: "apoio_adm", label: "Direção, Secretaria, Apoio & Terceirizados" },
  { value: "custom", label: "Seleção Personalizada de Servidores" },
];

function getStatusBadge(status) {
  const map = {
    aprovado: {
      label: "Deferido / Aprovado",
      bg: "bg-emerald-100",
      text: "text-emerald-800",
    },
    homologado: {
      label: "Homologado / Arquivado",
      bg: "bg-blue-100",
      text: "text-blue-800",
    },
    registrado: {
      label: "Registrado em Folha",
      bg: "bg-slate-100",
      text: "text-slate-700",
    },
    pendente_reposicao: {
      label: "⏳ Pendente de Reposição",
      bg: "bg-amber-100",
      text: "text-amber-800",
    },
    compensado: {
      label: "✅ Reposição Cumprida",
      bg: "bg-emerald-100",
      text: "text-emerald-800",
    },
    pendente_documento: {
      label: "⚠️ Aguardando Comprovante",
      bg: "bg-orange-100",
      text: "text-orange-800",
    },
    cancelado: {
      label: "🚫 Cancelado",
      bg: "bg-red-100",
      text: "text-red-700",
    },
  };
  const cfg = map[status] || {
    label: status || "Registrado",
    bg: "bg-slate-100",
    text: "text-slate-700",
  };
  return (
    <span
      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${cfg.bg} ${cfg.text}`}
    >
      {cfg.label}
    </span>
  );
}

export default function OcorrenciasTab({
  servidores = [],
  ocorrencias = [],
  mensagensEmLote = [],
  statsPorServidor = {},
  ehPublicaSeedf = null,
  onAbrirModalNovo,
  onAbrirModalEditar,
  onAbrirModalEditarLote,
  onAtualizarStatus,
  onAtualizarStatusLote,
  onExcluirOcorrencia,
  onExcluirLote,
  onSalvarMensagemLote,
  onExcluirMensagemLote,
}) {
  const isSeedf =
    typeof ehPublicaSeedf === "boolean"
      ? ehPublicaSeedf
      : resolverEhPublicaSeedfAdmin(null);
  const tiposOcorrenciaAtivos = useMemo(
    () => getTiposOcorrenciaPorRede(isSeedf),
    [isSeedf]
  );
  const [abaTipo, setAbaTipo] = useState("todos"); // todos | lotes | abono | atestado | licenca | afastamento | ausencia | negociacao
  const [modoPainelLote, setModoPainelLote] = useState("lancamentos"); // "lancamentos" | "mensagens"
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [filtroMes, setFiltroMes] = useState("");
  const [ocultarLinhasDeLoteNaTabela, setOcultarLinhasDeLoteNaTabela] =
    useState(false);

  // Modal de confirmação segura para Cancelar ou Excluir um Lançamento em Lote / Mensagem em Lote
  // { tipoItem: "lancamento" | "mensagem", item: obj, acao: "cancelar" | "excluir" }
  const [confirmacaoLote, setConfirmacaoLote] = useState(null);

  // Modal Criar / Editar Mensagem em Lote
  const [modalMensagemAberto, setModalMensagemAberto] = useState(false);
  const [buscaSrvMsg, setBuscaSrvMsg] = useState("");
  const [formMensagem, setFormMensagem] = useState({
    id: null,
    texto: "",
    destino: "observacoes",
    mes_referencia: "",
    publico_alvo: "todos",
    servidores_ids: [],
    ativo: true,
  });

  const servidoresAtivos = useMemo(
    () =>
      [...servidores]
        .filter((s) => s.ativo !== false)
        .sort((a, b) =>
          String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR", {
            sensitivity: "base",
          })
        ),
    [servidores]
  );

  // Agrupa todos os Lançamentos em Lote cadastrados (por lote_id ou chave compatível para registros anteriores)
  const lotesAgrupados = useMemo(() => {
    const mapa = new Map();

    ocorrencias.forEach((occ) => {
      if (!occ.lote_id && !occ.lancamento_em_lote) return;
      const chaveLote =
        occ.lote_id ||
        `legacy-${occ.tipo}-${occ.subtipo}-${occ.data_inicio}-${occ.data_fim}-${occ.criado_em || ""}`;

      if (!mapa.has(chaveLote)) {
        mapa.set(chaveLote, {
          lote_id: chaveLote,
          lote_id_real: occ.lote_id || "",
          tipo: occ.tipo || "negociacao",
          subtipo: occ.subtipo || "",
          data_inicio: occ.data_inicio || "",
          data_fim: occ.data_fim || occ.data_inicio || "",
          dias: occ.dias || 1,
          motivo: occ.motivo || "",
          autorizado_por: occ.autorizado_por || "Direção",
          resumo_lote_categoria:
            occ.resumo_lote_categoria || "Lote Coletivo",
          cid: occ.cid || "",
          medico: occ.medico || "",
          documento_ref: occ.documento_ref || "",
          horas_ausencia: occ.horas_ausencia || "",
          data_compensacao: occ.data_compensacao || "",
          forma_compensacao: occ.forma_compensacao || "",
          criado_em: occ.criado_em || "",
          ids_ocorrencias: [],
          servidores_ids: [],
          servidores_nomes: [],
          qtdAtivos: 0,
          qtdCancelados: 0,
          status: occ.status || "registrado",
        });
      }

      const grupo = mapa.get(chaveLote);
      grupo.ids_ocorrencias.push(occ.id);
      if (occ.servidor_id && !grupo.servidores_ids.includes(occ.servidor_id)) {
        grupo.servidores_ids.push(occ.servidor_id);
      }
      if (occ.servidor_nome) {
        grupo.servidores_nomes.push(occ.servidor_nome);
      }
      if (occ.status === "cancelado") {
        grupo.qtdCancelados += 1;
      } else {
        grupo.qtdAtivos += 1;
        grupo.status = occ.status || "registrado";
      }
    });

    return Array.from(mapa.values())
      .map((g) => ({
        ...g,
        statusConsolidado:
          g.qtdAtivos === 0 && g.qtdCancelados > 0 ? "cancelado" : g.status,
      }))
      .sort((a, b) =>
        String(b.data_inicio || "").localeCompare(String(a.data_inicio || ""))
      );
  }, [ocorrencias]);

  // Filtra os lotes conforme busca, mês e situação
  const lotesFiltrados = useMemo(() => {
    return lotesAgrupados.filter((lote) => {
      if (filtroStatus !== "todos" && lote.statusConsolidado !== filtroStatus) {
        return false;
      }
      if (filtroMes && !String(lote.data_inicio || "").startsWith(filtroMes)) {
        return false;
      }
      if (!busca.trim()) return true;
      const q = busca.toLowerCase().trim();
      return (
        String(lote.subtipo || "").toLowerCase().includes(q) ||
        String(lote.motivo || "").toLowerCase().includes(q) ||
        String(lote.resumo_lote_categoria || "").toLowerCase().includes(q) ||
        String(lote.autorizado_por || "").toLowerCase().includes(q) ||
        lote.servidores_nomes.some((n) => String(n).toLowerCase().includes(q))
      );
    });
  }, [lotesAgrupados, filtroStatus, filtroMes, busca]);

  // Filtra as Mensagens em Lote conforme busca e mês
  const mensagensFiltradas = useMemo(() => {
    return mensagensEmLote.filter((msg) => {
      if (
        filtroMes &&
        msg.mes_referencia &&
        msg.mes_referencia !== filtroMes
      ) {
        return false;
      }
      if (!busca.trim()) return true;
      const q = busca.toLowerCase().trim();
      return (
        String(msg.texto || "").toLowerCase().includes(q) ||
        String(msg.resumo_publico || "").toLowerCase().includes(q) ||
        String(msg.autorizado_por || "").toLowerCase().includes(q)
      );
    });
  }, [mensagensEmLote, filtroMes, busca]);

  // Contadores por tipo
  const contadores = useMemo(() => {
    const c = {
      todos: ocorrencias.length,
      lotes: lotesAgrupados.length,
      mensagens: mensagensEmLote.length,
      abono: 0,
      atestado: 0,
      licenca: 0,
      afastamento: 0,
      ausencia: 0,
      negociacao: 0,
      negociacaoPendente: 0,
    };
    ocorrencias.forEach((o) => {
      if (c[o.tipo] !== undefined) c[o.tipo] += 1;
      if (o.tipo === "negociacao" && o.status === "pendente_reposicao") {
        c.negociacaoPendente += 1;
      }
    });
    return c;
  }, [ocorrencias, lotesAgrupados.length, mensagensEmLote.length]);

  // Filtragem de registros nominais
  const ocorrenciasFiltradas = useMemo(() => {
    if (abaTipo === "lotes") return [];
    return ocorrencias
      .filter((o) => {
        if (
          ocultarLinhasDeLoteNaTabela &&
          (o.lote_id || o.lancamento_em_lote)
        ) {
          return false;
        }
        if (abaTipo !== "todos" && o.tipo !== abaTipo) return false;
        if (filtroStatus !== "todos" && o.status !== filtroStatus) return false;
        if (filtroMes && !String(o.data_inicio || "").startsWith(filtroMes)) {
          return false;
        }

        if (!busca.trim()) return true;
        const q = busca.toLowerCase().trim();
        return (
          (o.servidor_nome || "").toLowerCase().includes(q) ||
          (o.servidor_cargo || "").toLowerCase().includes(q) ||
          (o.subtipo || "").toLowerCase().includes(q) ||
          (o.motivo || "").toLowerCase().includes(q) ||
          (o.cid || "").toLowerCase().includes(q) ||
          (o.medico || "").toLowerCase().includes(q) ||
          (o.documento_ref || "").toLowerCase().includes(q) ||
          (o.forma_compensacao || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        String(b.data_inicio || "").localeCompare(String(a.data_inicio || ""))
      );
  }, [
    ocorrencias,
    abaTipo,
    filtroStatus,
    filtroMes,
    busca,
    ocultarLinhasDeLoteNaTabela,
  ]);

  const exibirPainelLotes =
    abaTipo === "lotes" ||
    abaTipo === "todos" ||
    (abaTipo === "negociacao" &&
      (lotesAgrupados.length > 0 || mensagensEmLote.length > 0));

  const abrirNovaMensagemLote = () => {
    setBuscaSrvMsg("");
    setFormMensagem({
      id: null,
      texto: "",
      destino: "observacoes",
      mes_referencia: filtroMes || "",
      publico_alvo: "todos",
      servidores_ids: servidoresAtivos.map((s) => s.id),
      ativo: true,
    });
    setModalMensagemAberto(true);
  };

  const abrirEditarMensagemLote = (msg) => {
    setBuscaSrvMsg("");
    setFormMensagem({
      id: msg.id,
      texto: msg.texto || "",
      destino: msg.destino || "observacoes",
      mes_referencia: msg.mes_referencia || "",
      publico_alvo: msg.publico_alvo || "todos",
      servidores_ids:
        Array.isArray(msg.servidores_ids) && msg.servidores_ids.length > 0
          ? msg.servidores_ids
          : servidoresAtivos.map((s) => s.id),
      ativo: msg.ativo !== false,
    });
    setModalMensagemAberto(true);
  };

  const handleSalvarFormMensagem = async (e) => {
    e.preventDefault();
    if (!String(formMensagem.texto || "").trim()) {
      toast.error("Digite o texto da mensagem em lote.");
      return;
    }
    if (
      formMensagem.publico_alvo === "custom" &&
      (!Array.isArray(formMensagem.servidores_ids) ||
        formMensagem.servidores_ids.length === 0)
    ) {
      toast.error("Selecione pelo menos 1 servidor para a mensagem em lote.");
      return;
    }

    const optPublico = OPCOES_PUBLICO_MENSAGEM.find(
      (p) => p.value === formMensagem.publico_alvo
    );
    const resumoPublico =
      formMensagem.publico_alvo === "custom"
        ? `${formMensagem.servidores_ids.length} servidor(es) selecionado(s)`
        : optPublico?.label || "Todos os Servidores";

    await onSalvarMensagemLote?.({
      ...formMensagem,
      texto: String(formMensagem.texto).trim(),
      resumo_publico: resumoPublico,
    });
    toast.success(
      formMensagem.id
        ? "Mensagem em lote atualizada com sucesso!"
        : "Mensagem em lote criada com sucesso!"
    );
    setModalMensagemAberto(false);
  };

  const handleConfirmarAcaoLote = async () => {
    if (!confirmacaoLote?.item) return;
    const { tipoItem, item, acao } = confirmacaoLote;

    if (tipoItem === "mensagem") {
      await onExcluirMensagemLote?.(item.id);
      toast.success("Mensagem em lote excluída das folhas de ponto!");
      setConfirmacaoLote(null);
      return;
    }

    if (acao === "cancelar") {
      await onAtualizarStatusLote?.(
        item.lote_id_real || item.lote_id,
        "cancelado",
        item.ids_ocorrencias
      );
      toast.success(
        `Lote "${item.subtipo}" cancelado nas ${item.ids_ocorrencias.length} folhas de ponto!`
      );
    } else if (acao === "excluir") {
      await onExcluirLote?.(
        item.lote_id_real || item.lote_id,
        item.ids_ocorrencias
      );
      toast.success(
        `Lote "${item.subtipo}" excluído definitivamente (${item.ids_ocorrencias.length} registros removidos).`
      );
    }
    setConfirmacaoLote(null);
  };

  const calcularQtdServidoresMensagem = (msg) => {
    const pub = msg.publico_alvo || "todos";
    if (pub === "todos") return servidoresAtivos.length;
    if (pub === "professores") {
      return servidoresAtivos.filter((s) => s.categoria === "professor").length;
    }
    if (pub === "efetivos") {
      return servidoresAtivos.filter(
        (s) => s.vinculo === "efetivo" || s.vinculo === "readaptado"
      ).length;
    }
    if (pub === "temporarios") {
      return servidoresAtivos.filter((s) =>
        String(s.vinculo || "").toLowerCase().includes("tempor")
      ).length;
    }
    if (pub === "apoio_adm") {
      return servidoresAtivos.filter((s) =>
        [
          "direcao",
          "pedagogico",
          "administrativo",
          "apoio",
          "terceirizado",
          "disciplinar",
        ].includes(s.categoria)
      ).length;
    }
    if (pub === "custom") {
      return Array.isArray(msg.servidores_ids) ? msg.servidores_ids.length : 0;
    }
    return servidoresAtivos.length;
  };

  const servidoresFiltradosModalMsg = useMemo(() => {
    const q = buscaSrvMsg.trim().toLowerCase();
    if (!q) return servidoresAtivos;
    return servidoresAtivos.filter(
      (s) =>
        String(s.nome || "").toLowerCase().includes(q) ||
        String(s.cargo || "").toLowerCase().includes(q) ||
        String(s.matricula || "").toLowerCase().includes(q)
    );
  }, [servidoresAtivos, buscaSrvMsg]);

  return (
    <div className="space-y-6">
      {/* ── Sub-Abas de Categoria de Ocorrência + Botão Lançamentos em Lote + Novo Registro ── */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAbaTipo("todos")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${
              abaTipo === "todos"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <span>Todos os Registros</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/20">
              {contadores.todos}
            </span>
          </button>

          {/* Sub-Aba Dedicada: Gestão em Lote */}
          <button
            type="button"
            onClick={() => setAbaTipo("lotes")}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 border ${
              abaTipo === "lotes"
                ? "bg-purple-700 text-white border-purple-800 shadow-sm scale-[1.02]"
                : "bg-purple-50 text-purple-900 border-purple-300 hover:bg-purple-100"
            }`}
          >
            <Square2StackIcon className="h-4 w-4" />
            <span>Gestão em Lote</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                abaTipo === "lotes"
                  ? "bg-white text-purple-800"
                  : "bg-purple-200 text-purple-950"
              }`}
            >
              {contadores.lotes + contadores.mensagens}
            </span>
          </button>

          {tiposOcorrenciaAtivos.map((t) => {
            const ativo = abaTipo === t.value;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => setAbaTipo(t.value)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 border ${
                  ativo ? "shadow-sm scale-[1.02]" : "bg-white hover:bg-slate-50"
                }`}
                style={{
                  backgroundColor: ativo ? t.bg : undefined,
                  color: ativo ? t.cor : "#475569",
                  borderColor: ativo ? t.cor : "#e2e8f0",
                }}
              >
                <span>{t.label}</span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                  style={{
                    backgroundColor: ativo ? "#ffffff" : t.bg,
                    color: t.cor,
                  }}
                >
                  {contadores[t.value] || 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Botões Rápidos de Lançamento */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onAbrirModalNovo(
                null,
                abaTipo === "todos"
                  ? "abono"
                  : abaTipo === "lotes"
                  ? "negociacao"
                  : abaTipo
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-xs font-bold shadow-md hover:opacity-95 transition"
            style={{
              background: "linear-gradient(135deg, #0f172a, #2563eb)",
            }}
          >
            <PlusIcon className="h-4 w-4" />
            Novo Registro Administrativo
          </button>
        </div>
      </div>

      {/* ── Barra de Busca e Filtros ── */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-2 relative">
          <MagnifyingGlassIcon className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por evento (ex: Feriado, Ponto Facultativo), mensagem, servidor, motivo, CID ou SEI..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={filtroStatus}
          onChange={(e) => setFiltroStatus(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
        >
          <option value="todos">📌 Todas as Situações</option>
          <option value="aprovado">✅ Deferido / Aprovado</option>
          <option value="homologado">📋 Homologado / Arquivado</option>
          <option value="pendente_reposicao">
            ⏳ Pendente de Reposição (Acordos)
          </option>
          <option value="compensado">✅ Reposição Cumprida</option>
          <option value="registrado">📌 Registrado em Folha</option>
          <option value="cancelado">🚫 Cancelado</option>
        </select>

        <input
          type="month"
          value={filtroMes}
          onChange={(e) => setFiltroMes(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 outline-none"
        />
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          TABELA UNIFICADA DE LOTE COM OS 2 BOTÕES NO CABEÇALHO:
          - Botão 1: Lançamentos em lote
          - Botão 2: Mensagens em lote
         ══════════════════════════════════════════════════════════════════════ */}
      {exibirPainelLotes && (
        <div className="bg-white rounded-2xl border-2 border-purple-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 bg-gradient-to-r from-purple-50 via-indigo-50/60 to-white border-b border-purple-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-purple-700 text-white flex items-center justify-center shadow-sm flex-shrink-0">
                {modoPainelLote === "mensagens" ? (
                  <ChatBubbleBottomCenterTextIcon className="h-5 w-5" />
                ) : (
                  <Square2StackIcon className="h-5 w-5" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                    {modoPainelLote === "mensagens"
                      ? "Mensagens em Lote Cadastradas"
                      : "Lançamentos em Lote Cadastrados"}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-purple-100 text-purple-900 border border-purple-300">
                    {modoPainelLote === "mensagens"
                      ? `${mensagensFiltradas.length} ${
                          mensagensFiltradas.length === 1
                            ? "mensagem"
                            : "mensagens"
                        }`
                      : `${lotesFiltrados.length} ${
                          lotesFiltrados.length === 1 ? "lote" : "lotes"
                        }`}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  {modoPainelLote === "mensagens"
                    ? 'Gerencie, edite ou exclua mensagens coletivas impressas nos quadros "Observações:" e "MENSAGEM" das folhas de ponto.'
                    : "Edite, cancele ou exclua de uma só vez lançamentos coletivos aplicados em múltiplas folhas de ponto (ex.: Feriado, Ponto Facultativo, Recesso, Dia Letivo Móvel)."}
                </p>
              </div>
            </div>

            {/* ── DOIS BOTÕES SOLICITADOS NO CABEÇALHO + CONTROLES AUXILIARES ── */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center p-1 rounded-xl bg-purple-100/80 border border-purple-200 gap-1">
                {/* Botão 1: Lançamentos em lote */}
                <button
                  type="button"
                  onClick={() => setModoPainelLote("lancamentos")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                    modoPainelLote === "lancamentos"
                      ? "bg-purple-700 text-white shadow-sm"
                      : "text-purple-900 hover:bg-white/70"
                  }`}
                >
                  <Square2StackIcon className="h-4 w-4" />
                  <span>Lançamentos em lote</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                      modoPainelLote === "lancamentos"
                        ? "bg-white/20 text-white"
                        : "bg-purple-200/80 text-purple-950"
                    }`}
                  >
                    {contadores.lotes}
                  </span>
                </button>

                {/* Botão 2: Mensagens em lote */}
                <button
                  type="button"
                  onClick={() => setModoPainelLote("mensagens")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold transition ${
                    modoPainelLote === "mensagens"
                      ? "bg-purple-700 text-white shadow-sm"
                      : "text-purple-900 hover:bg-white/70"
                  }`}
                >
                  <ChatBubbleBottomCenterTextIcon className="h-4 w-4" />
                  <span>Mensagens em lote</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                      modoPainelLote === "mensagens"
                        ? "bg-white/20 text-white"
                        : "bg-purple-200/80 text-purple-950"
                    }`}
                  >
                    {contadores.mensagens}
                  </span>
                </button>
              </div>

              {modoPainelLote === "mensagens" && (
                <button
                  type="button"
                  onClick={abrirNovaMensagemLote}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition"
                >
                  <PlusIcon className="h-4 w-4 stroke-[2.5]" />
                  <span>Nova Mensagem em Lote</span>
                </button>
              )}

              {abaTipo !== "lotes" && lotesAgrupados.length > 0 && (
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-purple-200 text-xs font-bold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={ocultarLinhasDeLoteNaTabela}
                    onChange={(e) =>
                      setOcultarLinhasDeLoteNaTabela(e.target.checked)
                    }
                    className="h-4 w-4 rounded border-purple-400 text-purple-700 focus:ring-purple-500"
                  />
                  <span>
                    Ocultar linhas de lote na tabela individual abaixo
                  </span>
                </label>
              )}
            </div>
          </div>

          {/* ── CONTEÚDO DO BOTÃO 1: LISTA DE LANÇAMENTOS EM LOTE ── */}
          {modoPainelLote === "lancamentos" ? (
            lotesFiltrados.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Square2StackIcon className="h-10 w-10 text-purple-300 mx-auto" />
                <div className="text-sm font-bold text-slate-700">
                  Nenhum lançamento em lote encontrado
                </div>
                <p className="text-xs text-slate-500">
                  Para criar um lançamento coletivo, clique em &ldquo;Novo Registro Administrativo&rdquo; → &ldquo;Negociação &amp; Calendário&rdquo; e marque &ldquo;Lançamento em lote&rdquo;.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-purple-100 text-[11px] font-extrabold uppercase tracking-wider text-purple-950 bg-purple-50/40">
                      <th className="py-3 px-4">Evento Coletivo (Lote)</th>
                      <th className="py-3 px-4">Período & Duração</th>
                      <th className="py-3 px-4">Folhas Contempladas</th>
                      <th className="py-3 px-4">Justificativa & Autorização</th>
                      <th className="py-3 px-4">Situação</th>
                      <th className="py-3 px-4 text-right">
                        Edição / Cancelamento
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {lotesFiltrados.map((lote) => {
                      const isCancelado =
                        lote.statusConsolidado === "cancelado";
                      return (
                        <tr
                          key={lote.lote_id}
                          className={`transition ${
                            isCancelado
                              ? "bg-red-50/30 opacity-75"
                              : "hover:bg-purple-50/35"
                          }`}
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-900 border border-purple-300">
                                Lançamento em Lote
                              </span>
                            </div>
                            <div className="text-xs sm:text-sm font-extrabold text-slate-900 mt-1">
                              {lote.subtipo}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="text-xs font-bold text-slate-800">
                              {fmtDataBR(lote.data_inicio)}
                              {lote.data_fim &&
                              lote.data_fim !== lote.data_inicio
                                ? ` a ${fmtDataBR(lote.data_fim)}`
                                : ""}
                            </div>
                            <div className="text-[11px] font-semibold text-purple-700 mt-0.5">
                              {lote.dias || 1} dia
                              {Number(lote.dias) > 1 ? "s" : ""}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-extrabold border border-slate-200">
                              <UserGroupIcon className="h-3.5 w-3.5 text-purple-700" />
                              <span>
                                {lote.servidores_ids.length} servidor
                                {lote.servidores_ids.length === 1 ? "" : "es"}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                              {lote.resumo_lote_categoria}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 max-w-xs">
                            <div className="text-xs text-slate-700 line-clamp-2">
                              {lote.motivo || "—"}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Autorizado por: {lote.autorizado_por}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            {getStatusBadge(lote.statusConsolidado)}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => onAbrirModalEditarLote?.(lote)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 text-xs font-bold transition"
                                title="Editar este lançamento em lote para todas as folhas contempladas"
                              >
                                <PencilSquareIcon className="h-4 w-4" />
                                <span>Editar Lote</span>
                              </button>

                              {isCancelado ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onAtualizarStatusLote?.(
                                      lote.lote_id_real || lote.lote_id,
                                      "registrado",
                                      lote.ids_ocorrencias
                                    );
                                    toast.success(
                                      `Lote "${lote.subtipo}" reativado nas ${lote.ids_ocorrencias.length} folhas!`
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 text-xs font-bold transition"
                                  title="Reativar lançamento em lote"
                                >
                                  <ArrowPathIcon className="h-4 w-4" />
                                  <span>Reativar</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmacaoLote({
                                      tipoItem: "lancamento",
                                      item: lote,
                                      acao: "cancelar",
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-600 text-amber-800 hover:text-white border border-amber-200 text-xs font-bold transition"
                                  title="Cancelar este lote (remove da impressão das folhas mantendo histórico)"
                                >
                                  <NoSymbolIcon className="h-4 w-4" />
                                  <span>Cancelar</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmacaoLote({
                                    tipoItem: "lancamento",
                                    item: lote,
                                    acao: "excluir",
                                  })
                                }
                                className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 transition"
                                title="Excluir definitivamente este lote de todas as folhas"
                              >
                                <TrashIcon className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            /* ── CONTEÚDO DO BOTÃO 2: LISTA DE MENSAGENS EM LOTE ── */
            mensagensFiltradas.length === 0 ? (
              <div className="p-8 text-center space-y-2.5">
                <ChatBubbleBottomCenterTextIcon className="h-10 w-10 text-purple-300 mx-auto" />
                <div className="text-sm font-bold text-slate-700">
                  Nenhuma mensagem em lote cadastrada
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Cadastre avisos institucionais, portarias de dispensa ou orientações de assinatura para constarem automaticamente no quadro de Observações ou MENSAGEM das folhas selecionadas.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={abrirNovaMensagemLote}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-extrabold shadow-sm transition"
                  >
                    <PlusIcon className="h-4 w-4 stroke-[2.5]" />
                    <span>Criar Primeira Mensagem em Lote</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-purple-100 text-[11px] font-extrabold uppercase tracking-wider text-purple-950 bg-purple-50/40">
                      <th className="py-3 px-4">Local na Folha</th>
                      <th className="py-3 px-4">Mês / Vigência</th>
                      <th className="py-3 px-4">Folhas Contempladas</th>
                      <th className="py-3 px-4">Texto da Mensagem em Lote</th>
                      <th className="py-3 px-4 text-right">
                        Edição / Exclusão
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {mensagensFiltradas.map((msg) => {
                      const optDest =
                        OPCOES_DESTINO_MENSAGEM.find(
                          (d) => d.value === (msg.destino || "observacoes")
                        ) || OPCOES_DESTINO_MENSAGEM[0];
                      const qtdFolhas = calcularQtdServidoresMensagem(msg);
                      const optPub = OPCOES_PUBLICO_MENSAGEM.find(
                        (p) => p.value === (msg.publico_alvo || "todos")
                      );
                      const labelPublico =
                        msg.resumo_publico ||
                        optPub?.label ||
                        "Todos os Servidores";

                      return (
                        <tr
                          key={msg.id}
                          className="hover:bg-purple-50/35 transition"
                        >
                          {/* Local na Folha */}
                          <td className="py-3.5 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300">
                              Mensagem em Lote
                            </span>
                            <div className="text-xs font-extrabold text-slate-900 mt-1">
                              {optDest.shortLabel}
                            </div>
                          </td>

                          {/* Mês / Vigência */}
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold">
                              <CalendarDaysIcon className="h-3.5 w-3.5" />
                              <span>{fmtMesAnoBR(msg.mes_referencia)}</span>
                            </span>
                          </td>

                          {/* Folhas Contempladas */}
                          <td className="py-3.5 px-4">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-extrabold border border-slate-200">
                              <UserGroupIcon className="h-3.5 w-3.5 text-purple-700" />
                              <span>
                                {qtdFolhas} servidor
                                {qtdFolhas === 1 ? "" : "es"}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                              {labelPublico}
                            </div>
                          </td>

                          {/* Texto */}
                          <td className="py-3.5 px-4 max-w-md">
                            <div className="text-xs text-slate-800 font-medium leading-relaxed">
                              {msg.texto}
                            </div>
                            {msg.autorizado_por && (
                              <div className="text-[10px] text-slate-400 mt-1">
                                Registrado por: {msg.autorizado_por}
                              </div>
                            )}
                          </td>

                          {/* Ações: Editar / Excluir */}
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => abrirEditarMensagemLote(msg)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 text-xs font-bold transition"
                                title="Editar esta mensagem em lote"
                              >
                                <PencilSquareIcon className="h-4 w-4" />
                                <span>Editar</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmacaoLote({
                                    tipoItem: "mensagem",
                                    item: msg,
                                    acao: "excluir",
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 text-xs font-bold transition"
                                title="Excluir definitivamente esta mensagem em lote"
                              >
                                <TrashIcon className="h-4 w-4" />
                                <span>Excluir</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>
      )}

      {/* ── Lista / Tabela Individual de Ocorrências por Servidor ── */}
      {abaTipo !== "lotes" && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          {ocorrenciasFiltradas.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <CalendarDaysIcon className="h-12 w-12 text-slate-300 mx-auto" />
              <div className="text-base font-bold text-slate-700">
                Nenhum registro administrativo individual encontrado
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Utilize o botão &ldquo;Novo Registro Administrativo&rdquo; para lançar abonos de ponto, atestados médicos, ausências ou negociações internas.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 bg-slate-50">
                    <th className="py-3.5 px-4">Servidor / Cargo</th>
                    <th className="py-3.5 px-4">Natureza & Subtipo</th>
                    <th className="py-3.5 px-4">Período & Duração</th>
                    <th className="py-3.5 px-4">
                      Detalhamento / Acordo / Atestado
                    </th>
                    <th className="py-3.5 px-4">Situação</th>
                    <th className="py-3.5 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {ocorrenciasFiltradas.map((occ) => {
                    const meta =
                      tiposOcorrenciaAtivos.find((t) => t.value === occ.tipo) ||
                      TIPOS_OCORRENCIA_ADMIN.find((t) => t.value === occ.tipo) ||
                      tiposOcorrenciaAtivos[0];
                    const stSrv = statsPorServidor[occ.servidor_id] || {
                      abonosUsados: 0,
                    };
                    const loteVinculado =
                      occ.lote_id || occ.lancamento_em_lote
                        ? lotesAgrupados.find(
                            (l) =>
                              (occ.lote_id && l.lote_id === occ.lote_id) ||
                              l.ids_ocorrencias.includes(occ.id)
                          )
                        : null;
                    const mostrarBlocoReposicao =
                      occ.tipo === "negociacao" &&
                      (String(occ.subtipo || "")
                        .toUpperCase()
                        .includes("NEGOCIAÇÃO INTERNA") ||
                        Boolean(occ.forma_compensacao) ||
                        Boolean(occ.data_compensacao));

                    return (
                      <tr
                        key={occ.id}
                        className="hover:bg-blue-50/30 transition"
                      >
                        <td className="py-3.5 px-4">
                          {(() => {
                            const srvOcc = servidores.find(
                              (s) => s.id === occ.servidor_id
                            );
                            const matExib =
                              obterMatriculaRealExibicao(srvOcc) ||
                              (!/^(PROF|CAD|EQ|ADM|TERC)-\d+$/i.test(
                                String(occ.servidor_matricula || "")
                              )
                                ? occ.servidor_matricula
                                : "");
                            return (
                              <>
                                <div className="font-bold text-slate-800 text-xs flex flex-wrap items-center gap-1.5">
                                  <span>{occ.servidor_nome}</span>
                                  {srvOcc?.duplo_vinculo_cpf && (
                                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-indigo-100 text-indigo-800 border border-indigo-200">
                                      {srvOcc.indice_vinculo_cpf}º Vínculo
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {occ.servidor_cargo}
                                  {matExib ? ` • Mat. ${matExib}` : ""}
                                  {srvOcc
                                    ? ` • ${formatarResumoJornadaCurto(srvOcc)}`
                                    : ""}
                                </div>
                              </>
                            );
                          })()}
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Autorizado por: {occ.autorizado_por || "Direção"}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-extrabold"
                              style={{
                                backgroundColor: meta.bg,
                                color: meta.cor,
                              }}
                            >
                              {meta.label}
                            </span>
                            {(occ.lancamento_em_lote || occ.lote_id) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (loteVinculado) {
                                    onAbrirModalEditarLote?.(loteVinculado);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 hover:bg-purple-200 text-purple-800 border border-purple-300 transition"
                                title="Clique para editar todo este Lançamento em Lote"
                              >
                                <Square2StackIcon className="h-3 w-3" />
                                <span>Lançamento em Lote</span>
                              </button>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-slate-700 mt-1 flex flex-wrap items-center gap-1.5">
                            <span>{occ.subtipo}</span>
                            {occ.turno_ocorrencia && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300">
                                Turno: {occ.turno_ocorrencia}
                              </span>
                            )}
                          </div>
                          {isSeedf && occ.tipo === "abono" && (
                            <div className="text-[10px] font-bold text-emerald-700 mt-0.5">
                              Cota anual do servidor: {stSrv.abonosUsados}/
                              {LIMITE_ABONOS_ANUAL}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="text-xs font-bold text-slate-800">
                            {fmtDataBR(occ.data_inicio)}
                            {occ.data_fim && occ.data_fim !== occ.data_inicio
                              ? ` a ${fmtDataBR(occ.data_fim)}`
                              : ""}
                          </div>
                          <div className="text-[11px] font-semibold text-blue-700 mt-0.5">
                            {occ.dias || 1} dia{Number(occ.dias) > 1 ? "s" : ""}
                            {occ.horas_ausencia
                              ? ` (${occ.horas_ausencia})`
                              : ""}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 max-w-md">
                          {occ.motivo && !/^[.\-_—/]+$/.test(String(occ.motivo).trim()) ? (
                            <p className="text-xs text-slate-700 leading-relaxed">
                              {occ.motivo}
                            </p>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}

                          {(occ.tipo === "atestado" ||
                            occ.tipo === "licenca" ||
                            occ.tipo === "afastamento") &&
                            (occ.cid || occ.medico || occ.documento_ref) && (
                              <div className="mt-1.5 p-2 rounded-lg bg-blue-50/80 border border-blue-100 text-[11px] text-blue-800">
                                {occ.medico && (
                                  <span>
                                    <strong>Médico/Perícia:</strong>{" "}
                                    {occ.medico}{" "}
                                  </span>
                                )}
                                {occ.cid && (
                                  <span>
                                    • <strong>CID:</strong> {occ.cid}{" "}
                                  </span>
                                )}
                                {occ.documento_ref && (
                                  <span>
                                    • <strong>Doc/SEI:</strong>{" "}
                                    {occ.documento_ref}
                                  </span>
                                )}
                              </div>
                            )}

                          {mostrarBlocoReposicao && (
                            <div className="mt-1.5 p-2 rounded-lg bg-purple-50/80 border border-purple-100 text-[11px] text-purple-900">
                              <div>
                                <strong>Plano de Reposição:</strong>{" "}
                                {occ.forma_compensacao ||
                                  "Acordo interno com a gestão"}
                              </div>
                              {occ.data_compensacao && (
                                <div className="mt-0.5">
                                  <strong>
                                    Data Prevista p/ Cumprimento:
                                  </strong>{" "}
                                  {fmtDataBR(occ.data_compensacao)}
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-col items-start gap-1.5">
                            {getStatusBadge(occ.status)}
                            {occ.tipo === "negociacao" &&
                              occ.status === "pendente_reposicao" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onAtualizarStatus(occ.id, "compensado");
                                    toast.success(
                                      "Negociação marcada como Compensada/Cumprida!"
                                    );
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition shadow-sm"
                                >
                                  ✓ Confirmar Reposição
                                </button>
                              )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {loteVinculado && (
                              <button
                                type="button"
                                onClick={() =>
                                  onAbrirModalEditarLote?.(loteVinculado)
                                }
                                className="p-1.5 rounded-lg bg-purple-50 hover:bg-purple-600 text-purple-700 hover:text-white transition"
                                title="Editar Lote Completo (todas as folhas deste lançamento)"
                              >
                                <Square2StackIcon className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onAbrirModalEditar(occ)}
                              className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white transition"
                              title="Editar Apenas Este Servidor"
                            >
                              <PencilSquareIcon className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onExcluirOcorrencia(occ.id);
                                toast.success(
                                  "Registro administrativo individual excluído."
                                );
                              }}
                              className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition"
                              title="Excluir Apenas Este Servidor"
                            >
                              <TrashIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: NOVA / EDITAR MENSAGEM EM LOTE NA FOLHA DE PONTO
         ══════════════════════════════════════════════════════════════════════ */}
      {modalMensagemAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 overflow-y-auto animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
            <div
              className="px-6 py-4 text-white flex items-center justify-between flex-shrink-0"
              style={{
                background:
                  "linear-gradient(135deg, #3b0764 0%, #581c87 55%, #0284c7 100%)",
              }}
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-white/15 border border-white/25">
                  <ChatBubbleBottomCenterTextIcon className="h-6 w-6 text-cyan-200" />
                </div>
                <div>
                  <h4 className="text-base sm:text-lg font-extrabold tracking-tight">
                    {formMensagem.id
                      ? "Editar Mensagem em Lote"
                      : "Nova Mensagem em Lote na Folha de Ponto"}
                  </h4>
                  <p className="text-xs text-purple-200">
                    Texto coletivo impresso automaticamente nas folhas de frequência contempladas
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalMensagemAberto(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 text-white transition"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSalvarFormMensagem}
              className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1"
            >
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-950 flex items-center gap-2">
                <CheckCircleIcon className="h-5 w-5 text-emerald-600 flex-shrink-0" />
                <span>
                  Os campos em <strong>verde claro</strong> definem onde e em quais folhas de ponto a mensagem sairá impressa.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-3 rounded-xl bg-emerald-50/75 border border-emerald-300">
                  <label className="block text-xs font-extrabold uppercase text-emerald-950 mb-1">
                    Local na Folha de Ponto *
                  </label>
                  <select
                    value={formMensagem.destino}
                    onChange={(e) =>
                      setFormMensagem((p) => ({
                        ...p,
                        destino: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-emerald-400 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    {OPCOES_DESTINO_MENSAGEM.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3 rounded-xl bg-emerald-50/75 border border-emerald-300">
                  <label className="block text-xs font-extrabold uppercase text-emerald-950 mb-1">
                    Mês de Referência (Vazio = Todos os Meses)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="month"
                      value={formMensagem.mes_referencia}
                      onChange={(e) =>
                        setFormMensagem((p) => ({
                          ...p,
                          mes_referencia: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-emerald-400 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                    {formMensagem.mes_referencia && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormMensagem((p) => ({ ...p, mes_referencia: "" }))
                        }
                        className="px-2 py-1.5 rounded-lg bg-white border border-slate-300 text-[10px] font-bold text-slate-600 hover:bg-slate-100 flex-shrink-0"
                        title="Aplicar em todos os meses"
                      >
                        Todos
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Público-Alvo / Servidores */}
              <div className="p-3.5 rounded-xl bg-emerald-50/75 border border-emerald-300 space-y-3">
                <label className="block text-xs font-extrabold uppercase text-emerald-950">
                  Folhas / Servidores Contemplados *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {OPCOES_PUBLICO_MENSAGEM.map((pub) => {
                    const ativo = formMensagem.publico_alvo === pub.value;
                    return (
                      <button
                        key={pub.value}
                        type="button"
                        onClick={() =>
                          setFormMensagem((p) => ({
                            ...p,
                            publico_alvo: pub.value,
                          }))
                        }
                        className={`px-3 py-2 rounded-xl border text-left text-xs font-bold transition flex items-center justify-between gap-2 ${
                          ativo
                            ? "bg-emerald-700 text-white border-emerald-800 shadow-sm"
                            : "bg-white text-slate-700 border-emerald-200 hover:bg-emerald-100/60"
                        }`}
                      >
                        <span>{pub.label}</span>
                        {ativo && <CheckCircleIcon className="h-4 w-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                {formMensagem.publico_alvo === "custom" && (
                  <div className="p-3 rounded-xl bg-white border border-emerald-300 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={buscaSrvMsg}
                        onChange={(e) => setBuscaSrvMsg(e.target.value)}
                        placeholder="Filtrar servidor por nome ou cargo..."
                        className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-slate-300 text-xs outline-none focus:border-emerald-500"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setFormMensagem((p) => ({
                              ...p,
                              servidores_ids: servidoresAtivos.map((s) => s.id),
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold"
                        >
                          Todos ({servidoresAtivos.length})
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFormMensagem((p) => ({
                              ...p,
                              servidores_ids: [],
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold"
                        >
                          Limpar
                        </button>
                      </div>
                    </div>

                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
                      {servidoresFiltradosModalMsg.map((srv) => {
                        const marcado = formMensagem.servidores_ids.includes(
                          srv.id
                        );
                        return (
                          <label
                            key={srv.id}
                            className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-emerald-50/60 cursor-pointer text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={marcado}
                              onChange={() =>
                                setFormMensagem((p) => ({
                                  ...p,
                                  servidores_ids: marcado
                                    ? p.servidores_ids.filter(
                                        (id) => id !== srv.id
                                      )
                                    : [...p.servidores_ids, srv.id],
                                }))
                              }
                              className="h-3.5 w-3.5 rounded border-emerald-400 text-emerald-700"
                            />
                            <span className="font-bold text-slate-800 truncate">
                              {srv.nome}
                              {srv.duplo_vinculo_cpf
                                ? ` [${srv.indice_vinculo_cpf}º Vínculo]`
                                : ""}
                            </span>
                            <span className="text-[10px] text-slate-500 truncate ml-auto">
                              {obterMatriculaRealExibicao(srv)
                                ? `Mat. ${obterMatriculaRealExibicao(srv)} • `
                                : ""}
                              {formatarResumoJornadaCurto(srv)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Texto da Mensagem */}
              <div className="p-3.5 rounded-xl bg-emerald-50/75 border border-emerald-300">
                <label className="block text-xs font-extrabold uppercase text-emerald-950 mb-1">
                  Texto da Mensagem / Observação em Lote *
                </label>
                <textarea
                  rows={3}
                  required
                  value={formMensagem.texto}
                  onChange={(e) =>
                    setFormMensagem((p) => ({ ...p, texto: e.target.value }))
                  }
                  placeholder="Ex: Dispensa de turno da coordenação para participação em curso de formação conforme Portaria / Memorando Circular..."
                  className="w-full rounded-xl border border-emerald-400 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalMensagemAberto(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs sm:text-sm font-extrabold shadow-md transition inline-flex items-center gap-1.5"
                >
                  <CheckCircleIcon className="h-4 w-4 stroke-[2.5]" />
                  <span>
                    {formMensagem.id
                      ? "Salvar Alterações na Mensagem"
                      : "Salvar Mensagem em Lote"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL DE CONFIRMAÇÃO PARA CANCELAR OU EXCLUIR LOTE / MENSAGEM ── */}
      {confirmacaoLote?.item && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div
              className="px-5 py-4 text-white flex items-center justify-between"
              style={{
                background:
                  confirmacaoLote.acao === "excluir"
                    ? "linear-gradient(135deg, #7f1d1d, #dc2626)"
                    : "linear-gradient(135deg, #78350f, #d97706)",
              }}
            >
              <div className="flex items-center gap-2.5">
                <ExclamationTriangleIcon className="h-5 w-5 text-white" />
                <h4 className="text-sm sm:text-base font-extrabold">
                  {confirmacaoLote.tipoItem === "mensagem"
                    ? "Excluir Mensagem em Lote"
                    : confirmacaoLote.acao === "excluir"
                    ? "Excluir Lançamento em Lote"
                    : "Cancelar Lançamento em Lote"}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setConfirmacaoLote(null)}
                className="p-1 rounded-lg hover:bg-white/20 text-white"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              {confirmacaoLote.tipoItem === "mensagem" ? (
                <>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="font-bold text-slate-900 leading-snug">
                      &ldquo;{confirmacaoLote.item.texto}&rdquo;
                    </div>
                    <div className="text-purple-800 font-bold pt-1">
                      Vigência: {fmtMesAnoBR(confirmacaoLote.item.mes_referencia)}
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Esta mensagem deixará imediatamente de constar na impressão das folhas de ponto da unidade escolar.
                  </p>
                </>
              ) : (
                <>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="font-extrabold text-slate-900 text-sm">
                      {confirmacaoLote.item.subtipo}
                    </div>
                    <div className="text-slate-600">
                      Período:{" "}
                      <strong>
                        {fmtDataBR(confirmacaoLote.item.data_inicio)}
                        {confirmacaoLote.item.data_fim &&
                        confirmacaoLote.item.data_fim !==
                          confirmacaoLote.item.data_inicio
                          ? ` a ${fmtDataBR(confirmacaoLote.item.data_fim)}`
                          : ""}
                      </strong>
                    </div>
                    <div className="text-purple-800 font-bold">
                      Abrangência:{" "}
                      {confirmacaoLote.item.ids_ocorrencias.length} folha(s) de
                      ponto ({confirmacaoLote.item.resumo_lote_categoria})
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {confirmacaoLote.acao === "excluir" ? (
                      <>
                        Esta ação removerá definitivamente este lançamento das{" "}
                        <strong>
                          {confirmacaoLote.item.ids_ocorrencias.length} folhas de
                          ponto
                        </strong>{" "}
                        e da listagem administrativa.
                      </>
                    ) : (
                      <>
                        Ao cancelar o lote, ele deixará imediatamente de ser
                        impresso nas{" "}
                        <strong>
                          {confirmacaoLote.item.ids_ocorrencias.length} folhas de
                          ponto
                        </strong>
                        , mantendo o registro no histórico (com opção de reativar).
                      </>
                    )}
                  </p>
                </>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmacaoLote(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarAcaoLote}
                  className={`px-4 py-2 rounded-xl text-white text-xs font-extrabold shadow-md transition ${
                    confirmacaoLote.acao === "excluir"
                      ? "bg-red-600 hover:bg-red-700"
                      : "bg-amber-600 hover:bg-amber-700"
                  }`}
                >
                  {confirmacaoLote.tipoItem === "mensagem"
                    ? "Confirmar Exclusão da Mensagem"
                    : confirmacaoLote.acao === "excluir"
                    ? "Confirmar Exclusão do Lote"
                    : "Confirmar Cancelamento do Lote"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
