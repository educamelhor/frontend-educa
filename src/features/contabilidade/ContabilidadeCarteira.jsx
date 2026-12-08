// src/features/contabilidade/ContabilidadeCarteira.jsx
// ============================================================================
// EDUCA.MELHOR — Portal Multi-Unidade do Contador / Escritório Contábil
// - Gestão unificada de Escolas Públicas (UExL) e Regionais CRE (UExR) no PDAF
// - Seleção de unidades livres + Checkout PIX QR Code / Boleto Registrado Asaas
// - Selo Visual Oficial de Lote Fundador (R$ 15 Mensal / R$ 70 Semestral / R$ 120 Anual)
// ============================================================================

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { toast } from "react-hot-toast";
import api from "../../services/api";

function formatBRL(v) {
  return Number(v || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDataBR(iso) {
  if (!iso) return "—";
  const s = String(iso).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return iso;
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
}

const TRIMESTRE_PILL = {
  EM_ELABORACAO: { label: "Elaboração", cls: "bg-slate-100 text-slate-700 border-slate-300" },
  ENVIADO_UNIAG: { label: "Enviado UNIAG", cls: "bg-blue-100 text-blue-800 border-blue-300" },
  EM_ANALISE: { label: "Em Análise", cls: "bg-indigo-100 text-indigo-800 border-indigo-300" },
  EM_DILIGENCIA: { label: "Diligência!", cls: "bg-amber-100 text-amber-900 border-amber-400" },
  VALIDADO_SEI: { label: "Validado SEI", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" },
  CONFERIDO_UNIAG: { label: "Conferido UNIAG", cls: "bg-teal-100 text-teal-900 border-teal-300" },
};

export default function ContabilidadeCarteira({ abaForcada = null }) {
  const navigate = useNavigate();
  const location = useLocation();

  const abaInicial =
    abaForcada || (location.pathname.includes("/faturas") ? "faturas" : "carteira");

  const [abaAtiva, setAbaAtiva] = useState(abaInicial);
  const [exercicio, setExercicio] = useState(Math.max(2025, new Date().getFullYear()));
  const [dados, setDados] = useState(null);
  const [loading, setLoading] = useState(true);
  const [buscaCarteira, setBuscaCarteira] = useState("");
  const [filtroCarteira, setFiltroCarteira] = useState("todas");
  const [msg, setMsg] = useState(null);

  // Modal Seleção de Novas Unidades + Ciclo
  const [modalVincular, setModalVincular] = useState(false);
  const [catalogo, setCatalogo] = useState([]);
  const [loadingCatalogo, setLoadingCatalogo] = useState(false);
  const [cicloEscolhido, setCicloEscolhido] = useState("MENSAL");
  const [buscaCatalogo, setBuscaCatalogo] = useState("");
  const [filtroTipoCat, setFiltroTipoCat] = useState("todas");
  const [filtroRegionalCat, setFiltroRegionalCat] = useState("todas");
  const [selecionadasIds, setSelecionadasIds] = useState(new Set());
  const [gerandoCheckout, setGerandoCheckout] = useState(false);
  const [erroModalVincular, setErroModalVincular] = useState("");

  // Modal Pagamento PIX / Boleto Asaas
  const [modalPagamento, setModalPagamento] = useState(null); // fatura
  const [copiadoPix, setCopiadoPix] = useState(false);
  const [verificandoPix, setVerificandoPix] = useState(false);
  const [avisoModalPagamento, setAvisoModalPagamento] = useState(null); // { texto, tipo: 'erro' | 'ok' | 'info' }
  const [pixConfirmadoAuto, setPixConfirmadoAuto] = useState(false);
  const pollingInFlightRef = useRef(false);

  useEffect(() => {
    if (abaForcada) setAbaAtiva(abaForcada);
    else if (location.pathname.includes("/faturas")) setAbaAtiva("faturas");
    else setAbaAtiva("carteira");
  }, [abaForcada, location.pathname]);

  const notificar = useCallback((texto, tipo = "ok") => {
    setMsg({ texto, tipo });
    setTimeout(() => setMsg(null), 6500);
  }, []);

  const carregarCarteira = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/contabilidade/carteira", {
        params: { exercicio },
      });
      setDados(data);
      if (data?.escritorio?.ciclo_preferido) {
        setCicloEscolhido(data.escritorio.ciclo_preferido);
      }
    } catch (err) {
      notificar(
        err?.response?.data?.message || "Erro ao carregar carteira contábil.",
        "erro"
      );
    } finally {
      setLoading(false);
    }
  }, [exercicio, notificar]);

  useEffect(() => {
    carregarCarteira();
  }, [carregarCarteira]);

  const abrirModalPagamentoLimpo = useCallback((fatura) => {
    setCopiadoPix(false);
    setAvisoModalPagamento(null);
    setPixConfirmadoAuto(false);
    setModalPagamento(fatura);
  }, []);

  const abrirModalVincular = async (preSelecionadas = []) => {
    setModalVincular(true);
    setErroModalVincular("");
    setBuscaCatalogo("");
    setFiltroTipoCat("todas");
    setFiltroRegionalCat("todas");
    setSelecionadasIds(new Set(preSelecionadas.map((n) => Number(n))));
    setLoadingCatalogo(true);
    try {
      const { data } = await api.get("/api/contabilidade/catalogo-unidades");
      setCatalogo(Array.isArray(data?.catalogo) ? data.catalogo : []);
    } catch {
      setErroModalVincular("Erro ao carregar catálogo oficial de escolas e CREs.");
      toast.error("Erro ao carregar catálogo oficial de escolas e CREs.");
    } finally {
      setLoadingCatalogo(false);
    }
  };

  const abrirPrestacaoPdaf = (unidade) => {
    if (!unidade?.liberada_operacao) {
      // Localiza fatura pendente vinculada ou abre checkout para ela
      const fatPendente = (dados?.faturas || []).find(
        (f) =>
          f.status === "PENDENTE" &&
          (f.itens || []).some((it) => Number(it.escola_id) === Number(unidade.escola_id))
      );
      if (fatPendente) {
        abrirModalPagamentoLimpo(fatPendente);
      } else {
        abrirModalVincular([unidade.escola_id]);
      }
      return;
    }

    const nomeCurto = unidade.apelido || unidade.nome;
    localStorage.setItem("escola_id", String(unidade.escola_id));
    localStorage.setItem("nome_escola", nomeCurto);
    localStorage.setItem("escola_origem", "publica");
    window.dispatchEvent(new Event("contabilidade_unidade_changed"));
    navigate("/contabilidade/pdaf");
  };

  const removerVinculoPendente = async (vinculoId) => {
    if (!window.confirm("Deseja remover esta unidade pendente da sua seleção?")) return;
    try {
      await api.delete(`/api/contabilidade/vinculos/${vinculoId}`);
      notificar("Seleção pendente removida.");
      carregarCarteira();
    } catch (err) {
      notificar(err?.response?.data?.message || "Erro ao remover seleção.", "erro");
    }
  };

  const planos = dados?.precificacao?.planos || [];
  const planoSelecionado =
    planos.find((p) => p.ciclo === cicloEscolhido) ||
    planos[0] || {
      ciclo: "MENSAL",
      nome_plano: "Plano Mensal",
      valor_por_unidade: 15,
      valor_ancora_tabela: 49,
      lote_fundador_ativo: true,
    };

  const regionaisDisponiveisCat = useMemo(() => {
    const setR = new Set();
    catalogo.forEach((c) => {
      if (c.regional_label) setR.add(c.regional_label);
    });
    return Array.from(setR).sort();
  }, [catalogo]);

  const catalogoFiltrado = useMemo(() => {
    const q = buscaCatalogo.trim().toLowerCase();
    return catalogo.filter((u) => {
      if (filtroTipoCat === "escolas" && u.eh_uex_regional) return false;
      if (filtroTipoCat === "regionais" && !u.eh_uex_regional) return false;
      if (filtroRegionalCat !== "todas" && u.regional_label !== filtroRegionalCat) return false;
      if (!q) return true;
      return [u.nome, u.apelido, u.cnpj, u.regional_label, u.cidade]
        .some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [catalogo, buscaCatalogo, filtroTipoCat, filtroRegionalCat]);

  const toggleSelecaoCatalogo = (id) => {
    const idNum = Number(id);
    setSelecionadasIds((prev) => {
      const next = new Set(prev);
      if (next.has(idNum)) next.delete(idNum);
      else next.add(idNum);
      return next;
    });
  };

  const resumoCheckout = useMemo(() => {
    const qtd = selecionadasIds.size;
    const unit = Number(planoSelecionado.valor_por_unidade || 15);
    const ancora = Number(planoSelecionado.valor_ancora_tabela || unit);
    const total = Number((qtd * unit).toFixed(2));
    const totalAncora = Number((qtd * ancora).toFixed(2));
    const economia = Math.max(0, Number((totalAncora - total).toFixed(2)));
    return { qtd, unit, ancora, total, totalAncora, economia };
  }, [selecionadasIds, planoSelecionado]);

  const confirmarCheckoutVinculos = async () => {
    if (selecionadasIds.size === 0) return;
    setErroModalVincular("");
    setGerandoCheckout(true);
    try {
      const { data } = await api.post("/api/contabilidade/checkout-vinculos", {
        unidades_ids: Array.from(selecionadasIds),
        ciclo: cicloEscolhido,
      });
      setModalVincular(false);
      await carregarCarteira();
      if (data?.cortesia_aplicada) {
        toast.success(data.message || "Unidades ativadas com sucesso!");
        notificar(data.message || "Unidades ativadas com sucesso!");
      } else if (data?.fatura) {
        abrirModalPagamentoLimpo(data.fatura);
      }
    } catch (err) {
      const msgErro =
        err?.response?.data?.message || "Não foi possível concluir o vínculo.";
      setErroModalVincular(msgErro);
      toast.error(msgErro);
    } finally {
      setGerandoCheckout(false);
    }
  };

  const verificarPagamentoAgora = useCallback(
    async (faturaId, { silencioso = false } = {}) => {
      if (!faturaId) return;
      if (silencioso && pollingInFlightRef.current) return;
      pollingInFlightRef.current = true;
      if (!silencioso) {
        setVerificandoPix(true);
        setAvisoModalPagamento(null);
      }

      try {
        const { data } = await api.post(
          `/api/contabilidade/faturas/${faturaId}/verificar-pagamento`
        );
        if (data?.pago) {
          setPixConfirmadoAuto(true);
          setAvisoModalPagamento({
            tipo: "ok",
            texto:
              data.message ||
              "✅ Pagamento PIX confirmado! Liberando unidades automaticamente...",
          });
          toast.success(
            data.message || "Pagamento PIX confirmado e unidades liberadas!"
          );
          await carregarCarteira();
          setTimeout(() => {
            setModalPagamento(null);
            setPixConfirmadoAuto(false);
            setAvisoModalPagamento(null);
          }, 1200);
        } else if (!silencioso) {
          const textoPendente =
            data?.message ||
            "Ainda não identificamos a compensação no banco. Efetue o PIX e aguarde alguns segundos.";
          setAvisoModalPagamento({ tipo: "erro", texto: textoPendente });
          toast.error(textoPendente);
        }
      } catch (err) {
        if (!silencioso) {
          const textoFalha =
            err?.response?.data?.message ||
            "Erro ao consultar confirmação bancária.";
          setAvisoModalPagamento({ tipo: "erro", texto: textoFalha });
          toast.error(textoFalha);
        }
      } finally {
        pollingInFlightRef.current = false;
        if (!silencioso) setVerificandoPix(false);
      }
    },
    [carregarCarteira]
  );

  // Monitoramento automático em tempo real (padrão NaturaCondo):
  // Enquanto o modal do QR Code PIX estiver aberto, verifica a cada 4s e fecha sozinho ao compensar!
  useEffect(() => {
    const fatId = modalPagamento?.id;
    const st = String(modalPagamento?.status || "PENDENTE").toUpperCase();
    if (!fatId || st === "PAGO" || pixConfirmadoAuto) return undefined;

    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      verificarPagamentoAgora(fatId, { silencioso: true });
    }, 4000);

    return () => clearInterval(timer);
  }, [modalPagamento?.id, modalPagamento?.status, pixConfirmadoAuto, verificarPagamentoAgora]);

  const unidadesFiltradas = useMemo(() => {
    const lista = dados?.unidades || [];
    const q = buscaCarteira.trim().toLowerCase();
    return lista.filter((u) => {
      if (filtroCarteira === "ativas" && !u.liberada_operacao) return false;
      if (filtroCarteira === "pendentes" && u.liberada_operacao) return false;
      if (filtroCarteira === "escolas" && u.eh_uex_regional) return false;
      if (filtroCarteira === "regionais" && !u.eh_uex_regional) return false;
      if (!q) return true;
      return [u.nome, u.apelido, u.cnpj, u.regional_label]
        .some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [dados, buscaCarteira, filtroCarteira]);

  const unidadesAtivasQtd = (dados?.unidades || []).filter((u) => u.liberada_operacao).length;
  const unidadesPendentesQtd = (dados?.unidades || []).filter((u) => !u.liberada_operacao).length;
  const faturasPendentes = (dados?.faturas || []).filter((f) =>
    ["PENDENTE", "VENCIDA"].includes(f.status)
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Banner Executivo do Escritório + Selo Lote Fundador */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white p-6 shadow-lg border border-emerald-500/30">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                Portal Contábil Multi-Unidade • PDAF
              </span>
              {dados?.precificacao?.lote_fundador_ativo && (
                <span className="px-3 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow">
                  🔥 {dados.precificacao.lote_fundador_badge || "LOTE FUNDADOR"}
                </span>
              )}
              {dados?.escritorio?.cortesia_vigente && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/20 text-amber-200 border border-amber-400/40">
                  🎁 Cortesia Piloto Ativa
                </span>
              )}
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight">
              {dados?.escritorio?.nome_exibicao ||
                localStorage.getItem("nome_escola") ||
                "Minha Carteira Contábil"}
            </h1>
            <p className="text-xs text-emerald-100/80">
              Gerencie a Prestação de Contas PDAF de todas as suas Escolas Públicas (UExL) e Coordenações Regionais (UExR) em um único painel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-white/10 border border-white/15 rounded-xl px-3 py-2">
              <label className="block text-[10px] uppercase font-bold text-emerald-200">
                Exercício PDAF
              </label>
              <select
                value={exercicio}
                onChange={(e) => setExercicio(Number(e.target.value))}
                className="bg-transparent text-white font-extrabold text-sm focus:outline-none"
              >
                {[2025, 2026, 2027].map((ano) => (
                  <option key={ano} value={ano} className="text-slate-900">
                    {ano}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => abrirModalVincular()}
              className="px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-sm shadow-lg transition"
            >
              + Vincular Escolas / CREs
            </button>
          </div>
        </div>
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-xl border text-sm font-semibold ${
            msg.tipo === "erro"
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {msg.texto}
        </div>
      )}

      {/* Alerta de Fatura Pendente */}
      {faturasPendentes.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="text-sm font-extrabold text-amber-950">
              💳 Você possui {faturasPendentes.length} fatura(s) aguardando pagamento
            </div>
            <div className="text-xs text-amber-800">
              Efetue o pagamento via PIX para liberar instantaneamente as unidades selecionadas na sua carteira.
            </div>
          </div>
          <button
            type="button"
            onClick={() => abrirModalPagamentoLimpo(faturasPendentes[0])}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shrink-0"
          >
            Pagar Agora ({formatBRL(faturasPendentes[0].valor_total)})
          </button>
        </div>
      )}

      {/* Abas Principais */}
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAbaAtiva("carteira");
              if (location.pathname !== "/contabilidade/carteira") {
                navigate("/contabilidade/carteira");
              }
            }}
            className={`px-4 py-2 rounded-xl text-sm font-extrabold transition ${
              abaAtiva === "carteira"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            📋 Unidades Vinculadas ({unidadesAtivasQtd} ativas
            {unidadesPendentesQtd > 0 ? ` • ${unidadesPendentesQtd} pendentes` : ""})
          </button>

          <button
            type="button"
            onClick={() => {
              setAbaAtiva("faturas");
              if (location.pathname !== "/contabilidade/faturas") {
                navigate("/contabilidade/faturas");
              }
            }}
            className={`px-4 py-2 rounded-xl text-sm font-extrabold transition ${
              abaAtiva === "faturas"
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            💳 Faturas & Planos ({(dados?.faturas || []).length})
          </button>
        </div>

        {/* Faixa compacta Lote Fundador */}
        {planos.length > 0 && (
          <div className="flex items-center gap-2 text-xs bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl">
            <span className="font-extrabold text-amber-900">🔥 Tarifa Lote Fundador:</span>
            {planos.map((p) => (
              <span key={p.ciclo} className="text-slate-700">
                {p.nome_plano.replace("Plano ", "")}:{" "}
                <strong className="text-emerald-700">{formatBRL(p.valor_por_unidade)}</strong>/unid.
              </span>
            ))}
          </div>
        )}
      </div>

      {/* CONTEÚDO ABA 1: CARTEIRA DE UNIDADES */}
      {abaAtiva === "carteira" && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-col md:flex-row gap-3 md:items-center md:justify-between shadow-sm">
            <input
              type="text"
              value={buscaCarteira}
              onChange={(e) => setBuscaCarteira(e.target.value)}
              placeholder="🔍 Filtrar minha carteira por nome da escola, sigla, CRE ou CNPJ..."
              className="flex-1 px-3.5 py-2 text-sm text-slate-900 border border-slate-200 rounded-xl"
            />
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: "todas", label: "Todas" },
                { id: "ativas", label: "✓ Ativas" },
                { id: "escolas", label: "🏫 Escolas (UExL)" },
                { id: "regionais", label: "🏛️ Regionais (UExR)" },
                { id: "pendentes", label: "⏳ Aguardando PIX" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltroCarteira(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                    filtroCarteira === f.id
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 text-sm">
              Carregando unidades da sua carteira...
            </div>
          ) : unidadesFiltradas.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3 shadow-sm">
              <div className="text-lg font-extrabold text-slate-900">
                Nenhuma unidade vinculada nesta visualização
              </div>
              <p className="text-xs text-slate-600 max-w-lg mx-auto">
                Selecione no catálogo oficial as Escolas Públicas (UExL) e as Coordenações Regionais (UExR) atendidas pelo seu escritório para iniciar os lançamentos do PDAF e gerar o Espelho Oficial SEI-GDF.
              </p>
              <button
                type="button"
                onClick={() => abrirModalVincular()}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow"
              >
                + Selecionar Escolas e CREs Atendidas
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {unidadesFiltradas.map((u) => {
                const resumo = u.pdaf_resumo;
                return (
                  <div
                    key={u.vinculo_id}
                    className={`bg-white rounded-2xl border p-5 shadow-sm flex flex-col justify-between gap-4 transition ${
                      u.liberada_operacao
                        ? "border-slate-200 hover:border-emerald-400"
                        : "border-amber-300 bg-amber-50/30"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800">
                              {u.eh_uex_regional ? "🏛️ UExR Regional (CRE)" : "🏫 UExL Escolar"}
                            </span>
                            {u.regional_label && (
                              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-violet-50 text-violet-800 border border-violet-200">
                                {u.regional_label}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-extrabold text-slate-900 mt-1.5">
                            {u.apelido || u.nome}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {u.nome}
                            {u.cnpj ? ` • CNPJ: ${u.cnpj}` : ""}
                          </p>
                        </div>

                        {u.liberada_operacao ? (
                          <span
                            className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                              u.somente_leitura
                                ? "bg-red-100 text-red-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {u.somente_leitura
                              ? "Vencida (Leitura)"
                              : dados?.escritorio?.cortesia_vigente
                              ? "Ativa (Cortesia)"
                              : `Ativa até ${formatDataBR(u.cobertura_fim)}`}
                          </span>
                        ) : (
                          <span className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                            ⏳ Aguardando PIX
                          </span>
                        )}
                      </div>

                      {/* Semáforo Trimestral PDAF */}
                      {u.liberada_operacao && resumo ? (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-600">
                              Portarias ({exercicio}):{" "}
                              <strong className="text-slate-900">
                                {resumo.qtd_portarias} ({formatBRL(resumo.total_creditos)})
                              </strong>
                            </span>
                            <span className="text-slate-600">
                              Despesas:{" "}
                              <strong className="text-emerald-700">
                                {resumo.qtd_despesas} ({formatBRL(resumo.total_despesas)})
                              </strong>
                            </span>
                          </div>

                          <div className="grid grid-cols-4 gap-1.5">
                            {[1, 2, 3, 4].map((t) => {
                              const stKey = resumo.trimestres?.[t] || "EM_ELABORACAO";
                              const meta = TRIMESTRE_PILL[stKey] || TRIMESTRE_PILL.EM_ELABORACAO;
                              return (
                                <div
                                  key={t}
                                  className={`px-2 py-1 rounded-lg border text-center ${meta.cls}`}
                                >
                                  <div className="text-[10px] font-extrabold">{t}º Trim</div>
                                  <div className="text-[10px] truncate">{meta.label}</div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                          Conclua o pagamento da fatura para destravar o lançamento de portarias, notas fiscais e geração do Espelho Oficial SEI-GDF desta unidade.
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      {u.liberada_operacao ? (
                        <>
                          {u.somente_leitura && (
                            <button
                              type="button"
                              onClick={() => abrirModalVincular([u.escola_id])}
                              className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold"
                            >
                              Renovar Unidade
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => abrirPrestacaoPdaf(u)}
                            className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition"
                          >
                            Abrir Prestação de Contas (PDAF) →
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => removerVinculoPendente(u.vinculo_id)}
                            className="px-3 py-2 rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 text-xs font-semibold"
                          >
                            Remover
                          </button>
                          <button
                            type="button"
                            onClick={() => abrirPrestacaoPdaf(u)}
                            className="flex-1 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold"
                          >
                            💳 Ver PIX / Boleto p/ Liberar
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CONTEÚDO ABA 2: FATURAS & ASSINATURA */}
      {abaAtiva === "faturas" && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {(dados?.faturas || []).length === 0 ? (
            <div className="p-10 text-center text-slate-500 text-sm">
              Nenhuma fatura gerada até o momento.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {(dados?.faturas || []).map((f) => (
                <div
                  key={f.id}
                  className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 hover:bg-slate-50/70"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold text-slate-900">
                        Fatura #{f.id} — {f.competencia_label || f.ciclo}
                      </span>
                      {f.lote_fundador_aplicado && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                          🔥 Lote Fundador
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                          f.status === "PAGO"
                            ? "bg-emerald-100 text-emerald-800"
                            : f.status === "PENDENTE"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {f.status}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500">
                      Vencimento: <strong>{formatDataBR(f.data_vencimento)}</strong> • Cobertura até:{" "}
                      <strong>{formatDataBR(f.cobertura_fim)}</strong>
                    </div>

                    {(f.itens || []).length > 0 && (
                      <div className="text-xs text-slate-600 pt-1">
                        <strong>Unidades ({f.itens.length}):</strong>{" "}
                        {f.itens.map((it) => it.nome_unidade).join(" • ")}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-lg font-extrabold text-slate-900">
                        {formatBRL(f.valor_total)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {f.qtd_unidades} × {formatBRL(f.valor_unitario_base)}
                      </div>
                    </div>

                    {["PENDENTE", "VENCIDA"].includes(f.status) && (
                      <button
                        type="button"
                        onClick={() => abrirModalPagamentoLimpo(f)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                      >
                        PIX / Boleto
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: SELECIONAR ESCOLAS (UExL) E REGIONAIS (UExR) + CICLO LOTE FUNDADOR */}
      {modalVincular && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[93vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Vincular Escolas Públicas & Regionais (CRE) à Carteira
                  </h2>
                  {dados?.precificacao?.lote_fundador_ativo && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                      🔥 {dados.precificacao.lote_fundador_badge}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Selecione as unidades atendidas pelo seu escritório. O valor é multiplicado transparentemente pelo número de unidades escolhidas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalVincular(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                ×
              </button>
            </div>

            {/* 1) Escolha do Ciclo com Selo Lote Fundador */}
            <div className="px-6 pt-4 pb-3 bg-slate-50 border-b border-slate-200">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {planos.map((p) => {
                  const ativo = cicloEscolhido === p.ciclo;
                  return (
                    <button
                      key={p.ciclo}
                      type="button"
                      onClick={() => setCicloEscolhido(p.ciclo)}
                      className={`text-left p-3.5 rounded-2xl border-2 transition relative ${
                        ativo
                          ? "border-emerald-600 bg-emerald-50/70 shadow-sm"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      {p.lote_fundador_ativo && p.economia_percentual > 0 && (
                        <span className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500 text-slate-950 shadow">
                          🔥 −{p.economia_percentual}% LOTE FUNDADOR
                        </span>
                      )}
                      <div className="text-xs font-extrabold uppercase text-slate-600">
                        {p.nome_plano}
                      </div>
                      <div className="mt-1 flex items-baseline gap-2">
                        {p.lote_fundador_ativo && p.valor_ancora_tabela > p.valor_por_unidade && (
                          <span className="text-xs line-through text-slate-400 font-semibold">
                            {formatBRL(p.valor_ancora_tabela)}
                          </span>
                        )}
                        <span className="text-xl font-extrabold text-slate-900">
                          {formatBRL(p.valor_por_unidade)}
                        </span>
                        <span className="text-[11px] text-slate-500">/ unidade</span>
                      </div>
                      <div className="text-[11px] text-emerald-800 font-semibold mt-0.5">
                        Equiv. {formatBRL(p.equivalente_mensal)}/mês • {p.dias_cobertura} dias
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2) Filtros do Catálogo */}
            <div className="px-6 py-3 border-b border-slate-100 flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={buscaCatalogo}
                onChange={(e) => setBuscaCatalogo(e.target.value)}
                placeholder="🔍 Buscar escola pública ou CRE por nome, sigla ou CNPJ..."
                className="flex-1 px-3.5 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
              />
              <select
                value={filtroRegionalCat}
                onChange={(e) => setFiltroRegionalCat(e.target.value)}
                className="px-3 py-2 text-xs font-bold text-slate-800 border border-slate-300 rounded-xl bg-white"
              >
                <option value="todas">Todas as Regionais (CREs)</option>
                {regionaisDisponiveisCat.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select
                value={filtroTipoCat}
                onChange={(e) => setFiltroTipoCat(e.target.value)}
                className="px-3 py-2 text-xs font-bold text-slate-800 border border-slate-300 rounded-xl bg-white"
              >
                <option value="todas">Escolas + CREs</option>
                <option value="escolas">🏫 Apenas Escolas (UExL)</option>
                <option value="regionais">🏛️ Apenas Regionais (UExR)</option>
              </select>
            </div>

            {/* 3) Lista de Unidades */}
            <div className="flex-1 overflow-y-auto px-6 py-3 space-y-2 max-h-[38vh]">
              {loadingCatalogo ? (
                <div className="p-8 text-center text-slate-500 text-sm">
                  Carregando catálogo oficial de unidades...
                </div>
              ) : catalogoFiltrado.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-xs">
                  Nenhuma unidade encontrada para este filtro. Caso alguma escola atendida ainda não conste no portal, solicite o cadastro institucional ao suporte da plataforma.
                </div>
              ) : (
                catalogoFiltrado.map((u) => {
                  const idNum = Number(u.id);
                  const checked = selecionadasIds.has(idNum);
                  const jaAtivaMinha = u.meu_status_vinculo === "ATIVO";
                  const bloqueada = u.ocupada_outro_escritorio;

                  return (
                    <label
                      key={u.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition ${
                        bloqueada
                          ? "bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed"
                          : checked
                          ? "bg-emerald-50 border-emerald-400 cursor-pointer"
                          : "bg-white border-slate-200 hover:bg-slate-50 cursor-pointer"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          disabled={bloqueada}
                          checked={checked}
                          onChange={() => !bloqueada && toggleSelecaoCatalogo(idNum)}
                          className="h-4 w-4 rounded text-emerald-600"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-2">
                            <span>
                              {u.eh_uex_regional ? "🏛️" : "🏫"} {u.apelido || u.nome}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                              {u.regional_label}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {u.nome}
                            {u.cnpj ? ` • CNPJ ${u.cnpj}` : ""}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {bloqueada ? (
                          <span className="text-[11px] px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 font-bold">
                            🔒 Outro escritório
                          </span>
                        ) : jaAtivaMinha ? (
                          <span className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                            ✓ Na carteira (Renovar)
                          </span>
                        ) : (
                          <span className="text-xs font-extrabold text-emerald-700">
                            +{formatBRL(planoSelecionado.valor_por_unidade)}
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            {erroModalVincular && (
              <div className="mx-6 mb-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-800">
                ❌ {erroModalVincular}
              </div>
            )}

            {/* 4) Rodapé Resumo Consolidado */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-900 text-white rounded-b-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="text-xs text-emerald-300 font-bold">
                  {resumoCheckout.qtd} unidade(s) selecionada(s) ×{" "}
                  {formatBRL(resumoCheckout.unit)} ({planoSelecionado.nome_plano})
                </div>
                <div className="flex items-baseline gap-2.5 mt-0.5">
                  <span className="text-xl font-extrabold">
                    Total: {formatBRL(resumoCheckout.total)}
                  </span>
                  {resumoCheckout.economia > 0 && (
                    <span className="text-xs text-amber-300 font-bold">
                      (Economia Lote Fundador: {formatBRL(resumoCheckout.economia)})
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalVincular(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={gerandoCheckout || resumoCheckout.qtd === 0}
                  onClick={confirmarCheckoutVinculos}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-extrabold disabled:opacity-40"
                >
                  {gerandoCheckout
                    ? "Emitindo cobrança..."
                    : dados?.escritorio?.cortesia_vigente
                    ? `Ativar ${resumoCheckout.qtd} Unidade(s) (Cortesia)`
                    : "Gerar PIX / Boleto e Vincular"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: CHECKOUT PIX QR CODE + BOLETO REGISTRADO */}
      {modalPagamento && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Pagamento Instantâneo — Fatura #{modalPagamento.id}
                </h3>
                <p className="text-xs text-slate-500">
                  Liberação automática das unidades assim que o PIX ou Boleto for compensado.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalPagamento(null)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                ×
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-300">
                  {modalPagamento.competencia_label || modalPagamento.ciclo}
                </div>
                <div className="text-2xl font-extrabold text-emerald-400">
                  {formatBRL(modalPagamento.valor_total)}
                </div>
              </div>
              {modalPagamento.lote_fundador_aplicado && (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-400 text-slate-950">
                  🔥 LOTE FUNDADOR
                </span>
              )}
            </div>

            {pixConfirmadoAuto ? (
              <div className="p-6 rounded-2xl bg-emerald-50 border-2 border-emerald-400 text-center space-y-2">
                <div className="text-3xl">✅</div>
                <div className="text-base font-extrabold text-emerald-900">
                  Pagamento PIX Reconhecido Automaticamente!
                </div>
                <div className="text-xs text-emerald-700 font-semibold">
                  Suas unidades já foram liberadas na carteira.
                </div>
              </div>
            ) : (
              <>
                <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs text-emerald-900 font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-ping shrink-0" />
                  <span>
                    Reconhecimento automático ativo: ao pagar o PIX no celular, esta janela confirma e fecha sozinha em segundos.
                  </span>
                </div>

                {modalPagamento.pix_qrcode_base64 ? (
                  <div className="space-y-3 text-center">
                    <img
                      src={`data:image/png;base64,${modalPagamento.pix_qrcode_base64}`}
                      alt="QR Code PIX Oficial"
                      className="w-48 h-48 mx-auto rounded-xl border border-slate-200 p-2 bg-white"
                    />
                    {modalPagamento.pix_copia_cola && (
                      <div className="space-y-2">
                        <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-mono break-all text-slate-700 max-h-20 overflow-y-auto">
                          {modalPagamento.pix_copia_cola}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(modalPagamento.pix_copia_cola);
                            setCopiadoPix(true);
                            toast.success("Código PIX Copia e Cola copiado!");
                            setTimeout(() => setCopiadoPix(false), 5000);
                          }}
                          className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold"
                        >
                          {copiadoPix ? "✓ Código PIX Copiado!" : "📋 Copiar PIX Copia e Cola"}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    {modalPagamento.invoice_url
                      ? "Clique em Abrir Fatura / Boleto abaixo para visualizar o QR Code PIX e o Boleto Registrado."
                      : "Fatura registrada no sistema. Aguardando emissão do link bancário ou confirmação pelo administrador."}
                  </div>
                )}

                {modalPagamento.boleto_linha_digitavel && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="text-[11px] font-bold text-slate-500 uppercase">
                      Linha Digitável Boleto Registrado (FEBRABAN)
                    </div>
                    <div className="text-xs font-mono text-slate-800 break-all">
                      {modalPagamento.boleto_linha_digitavel}
                    </div>
                  </div>
                )}

                {avisoModalPagamento && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-bold ${
                      avisoModalPagamento.tipo === "ok"
                        ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                        : "bg-red-50 border-red-300 text-red-800"
                    }`}
                  >
                    {avisoModalPagamento.tipo === "ok" ? "✅ " : "⚠️ "}
                    {avisoModalPagamento.texto}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  {(modalPagamento.boleto_url || modalPagamento.invoice_url) && (
                    <a
                      href={modalPagamento.boleto_url || modalPagamento.invoice_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-extrabold text-center"
                    >
                      📄 Abrir Boleto / Fatura
                    </a>
                  )}

                  <button
                    type="button"
                    disabled={verificandoPix}
                    onClick={() => verificarPagamentoAgora(modalPagamento.id, { silencioso: false })}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-50"
                  >
                    {verificandoPix
                      ? "Consultando banco..."
                      : "🔄 Já paguei — Liberar Unidades Agora"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
