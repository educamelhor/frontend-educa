// src/features/plataforma/PlataformaFaturamento.jsx
// ============================================================================
// EDUCA.MELHOR — Painel Executivo de Faturamento SaaS B2B & Lote Fundador (CEO)
// - Monitoramento de MRR, ARR, Receita Liquidada e Carteiras Contábeis (UExL + UExR)
// - Editor Dinâmico de Preços (Mensal R$ 15 / Semestral R$ 70 / Anual R$ 120)
//   + Preços-Âncora e Selo Visual Oficial de Lote Fundador
// - Gestão Zero-Trust de Faturas Asaas (Renovações, Baixa Auditada e Cancelamento)
// ============================================================================

import React, { useState, useEffect, useMemo, useCallback } from "react";
import api from "../../services/api";
import PlataformaFaturamentoHorariosTab from "./PlataformaFaturamentoHorariosTab";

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

export default function PlataformaFaturamento() {
  const [esferaFaturamento, setEsferaFaturamento] = useState("contadores"); // "contadores" | "horarios"
  const [dados, setDados] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);
  const [filtroStatus, setFiltroStatus] = useState("TODAS");
  const [busca, setBusca] = useState("");
  const [gerandoRenovacoes, setGerandoRenovacoes] = useState(false);

  // Modal Editor Lote Fundador & Precificação
  const [modalPrecos, setModalPrecos] = useState(false);
  const [loteAtivo, setLoteAtivo] = useState(true);
  const [loteBadge, setLoteBadge] = useState("LOTE FUNDADOR • ADESÃO PIONEIRA");
  const [diasTolerancia, setDiasTolerancia] = useState(7);
  const [planosEdit, setPlanosEdit] = useState([]);
  const [salvandoPrecos, setSalvandoPrecos] = useState(false);

  // Modal Baixa Manual Auditada
  const [modalBaixa, setModalBaixa] = useState(null); // fatura
  const [motivoBaixa, setMotivoBaixa] = useState("");
  const [salvandoBaixa, setSalvandoBaixa] = useState(false);

  const notificar = useCallback((texto, tipo = "ok") => {
    setMsg({ texto, tipo });
    setTimeout(() => setMsg(null), 6500);
  }, []);

  const carregarResumo = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/plataforma/faturamento/resumo");
      setDados(data);
    } catch (err) {
      notificar(
        err?.response?.data?.message || "Erro ao carregar painel de faturamento SaaS.",
        "erro"
      );
    } finally {
      setLoading(false);
    }
  }, [notificar]);

  useEffect(() => {
    carregarResumo();
  }, [carregarResumo]);

  const abrirEditorPrecos = () => {
    const prec = dados?.precificacao;
    setLoteAtivo(prec?.lote_fundador_ativo !== false);
    setLoteBadge(prec?.lote_fundador_badge || "LOTE FUNDADOR • ADESÃO PIONEIRA");
    setDiasTolerancia(Number(prec?.dias_tolerancia_vencimento ?? 7));
    setPlanosEdit(
      (prec?.planos || []).map((p) => ({
        ciclo: p.ciclo,
        nome_plano: p.nome_plano,
        dias_cobertura: p.dias_cobertura,
        valor_por_unidade: p.valor_por_unidade,
        valor_ancora_tabela: p.valor_ancora_tabela,
      }))
    );
    setModalPrecos(true);
  };

  const atualizarCampoPlano = (ciclo, campo, valor) => {
    setPlanosEdit((prev) =>
      prev.map((p) => (p.ciclo === ciclo ? { ...p, [campo]: valor } : p))
    );
  };

  const salvarPrecificacao = async (e) => {
    e.preventDefault();
    setSalvandoPrecos(true);
    try {
      const { data } = await api.put("/api/plataforma/faturamento/precificacao", {
        lote_fundador_ativo: loteAtivo,
        lote_fundador_badge: loteBadge,
        dias_tolerancia_vencimento: Number(diasTolerancia),
        planos: planosEdit,
      });
      notificar(`✅ ${data?.message || "Tabela atualizada!"}`);
      setModalPrecos(false);
      carregarResumo();
    } catch (err) {
      notificar(
        `❌ ${err?.response?.data?.message || "Erro ao salvar precificação."}`,
        "erro"
      );
    } finally {
      setSalvandoPrecos(false);
    }
  };

  const dispararRenovacoes = async () => {
    setGerandoRenovacoes(true);
    try {
      const { data } = await api.post("/api/plataforma/faturamento/gerar-renovacoes");
      notificar(`✅ ${data?.message}`);
      carregarResumo();
    } catch (err) {
      notificar(
        `❌ ${err?.response?.data?.message || "Erro ao gerar renovações."}`,
        "erro"
      );
    } finally {
      setGerandoRenovacoes(false);
    }
  };

  const confirmarBaixaManual = async (e) => {
    e.preventDefault();
    if (!modalBaixa) return;
    setSalvandoBaixa(true);
    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/faturas/${modalBaixa.id}/confirmar-baixa`,
        { motivo: motivoBaixa }
      );
      notificar(`✅ ${data?.message}`);
      setModalBaixa(null);
      setMotivoBaixa("");
      carregarResumo();
    } catch (err) {
      notificar(`❌ ${err?.response?.data?.message || "Erro na baixa manual."}`, "erro");
    } finally {
      setSalvandoBaixa(false);
    }
  };

  const cancelarFatura = async (fatura) => {
    if (
      !window.confirm(
        `Deseja cancelar a Fatura #${fatura.id} (${formatBRL(fatura.valor_total)}) de ${fatura.escritorio_nome}?`
      )
    ) {
      return;
    }
    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/faturas/${fatura.id}/cancelar`
      );
      notificar(`✅ ${data?.message}`);
      carregarResumo();
    } catch (err) {
      notificar(`❌ ${err?.response?.data?.message || "Erro ao cancelar fatura."}`, "erro");
    }
  };

  const faturasFiltradas = useMemo(() => {
    const lista = dados?.faturas || [];
    const q = busca.trim().toLowerCase();
    return lista.filter((f) => {
      if (filtroStatus !== "TODAS" && f.status !== filtroStatus) return false;
      if (!q) return true;
      return [
        String(f.id),
        f.escritorio_nome,
        f.escritorio_cpf_cnpj,
        f.escritorio_email,
        f.competencia_label,
        ...(f.itens || []).map((it) => it.nome_unidade),
      ].some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [dados, filtroStatus, busca]);

  const kpis = dados?.kpis || {};
  const gw = dados?.gateway || {};
  const prec = dados?.precificacao || {};

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Seletor Executivo de Esfera de Receita SaaS */}
      <div className="inline-flex bg-slate-200/80 p-1 rounded-2xl border border-slate-300">
        <button
          type="button"
          onClick={() => setEsferaFaturamento("contadores")}
          className={`px-5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
            esferaFaturamento === "contadores"
              ? "bg-slate-900 text-white shadow"
              : "text-slate-700 hover:text-slate-900"
          }`}
        >
          🧾 1. Carteiras Contábeis (PDAF / CRE)
        </button>
        <button
          type="button"
          onClick={() => setEsferaFaturamento("horarios")}
          className={`px-5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
            esferaFaturamento === "horarios"
              ? "bg-indigo-700 text-white shadow"
              : "text-slate-700 hover:text-slate-900"
          }`}
        >
          🕒 2. Educa Horários (Assinaturas Escolas)
        </button>
      </div>

      {esferaFaturamento === "horarios" ? (
        <PlataformaFaturamentoHorariosTab />
      ) : (
      <>
      {/* Cabeçalho */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-extrabold text-slate-900">
              Faturamento SaaS B2B (Contadores PDAF)
            </h1>
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
                gw.configurado
                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                  : "bg-amber-50 text-amber-900 border-amber-300"
              }`}
            >
              {gw.configurado
                ? `🟢 Asaas ${gw.ambiente} Conectado`
                : "🟡 Asaas Aguardando Chave no Cloud (ASAAS_API_KEY_BASE64)"}
            </span>
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Cobrança 100% privada nos Escritórios Contábeis multiplicada por Escola (UExL) e Regional (UExR) vinculada.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={gerandoRenovacoes}
            onClick={dispararRenovacoes}
            className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-extrabold shadow-sm disabled:opacity-50"
          >
            {gerandoRenovacoes ? "Verificando..." : "🔄 Gerar Renovações Vencendo"}
          </button>

          <button
            type="button"
            onClick={abrirEditorPrecos}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-sm"
          >
            ⚙️ Editar Preços & Selo Lote Fundador
          </button>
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

      {/* KPIs Financeiros */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-500">
            MRR Ativo (Mensal Normalizado)
          </div>
          <div className="text-2xl font-extrabold text-indigo-700 mt-1">
            {formatBRL(kpis.mrr_ativo)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            ARR Projetado: <strong>{formatBRL(kpis.arr_projetado)}</strong>/ano
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-500">
            Receita Caixa Liquidada (30d)
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">
            {formatBRL(kpis.receita_paga_30d)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Acumulado Total: <strong>{formatBRL(kpis.receita_paga_total)}</strong>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-500">
            Unidades Ativas Licenciadas
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {(kpis.unidades_pagantes || 0) + (kpis.unidades_cortesia || 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            🏫 {kpis.escolas_uexl_ativas || 0} Escolas • 🏛️ {kpis.regionais_uexr_ativas || 0} CREs (
            {kpis.unidades_cortesia || 0} cortesia)
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-bold uppercase text-slate-500">
            Faturas em Aberto
          </div>
          <div className="text-2xl font-extrabold text-amber-700 mt-1">
            {formatBRL(kpis.receita_em_aberto)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {kpis.qtd_faturas_pendentes || 0} pendente(s) • {kpis.qtd_faturas_vencidas || 0} vencida(s)
          </div>
        </div>
      </div>

      {/* Vitrine Ativa de Precificação + Selo Lote Fundador */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white rounded-2xl p-5 shadow-md border border-amber-400/30">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-sm font-extrabold uppercase tracking-wider text-amber-300">
              Tabela Comercial Ativa no Checkout dos Contadores
            </span>
            {prec.lote_fundador_ativo && (
              <span className="px-3 py-0.5 rounded-full text-[11px] font-extrabold bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950">
                🔥 {prec.lote_fundador_badge}
              </span>
            )}
          </div>
          <span className="text-xs text-slate-300">
            Tolerância pós-vencimento: <strong>{prec.dias_tolerancia_vencimento ?? 7} dias</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {(prec.planos || []).map((p) => (
            <div
              key={p.ciclo}
              className="rounded-xl bg-white/10 border border-white/15 p-4 flex items-center justify-between"
            >
              <div>
                <div className="text-xs font-extrabold uppercase text-emerald-300">
                  {p.nome_plano} ({p.dias_cobertura}d)
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  {prec.lote_fundador_ativo && p.valor_ancora_tabela > p.valor_por_unidade && (
                    <span className="text-xs line-through text-slate-400">
                      {formatBRL(p.valor_ancora_tabela)}
                    </span>
                  )}
                  <span className="text-xl font-extrabold text-white">
                    {formatBRL(p.valor_por_unidade)}
                  </span>
                  <span className="text-xs text-slate-300">/ unid.</span>
                </div>
              </div>
              {prec.lote_fundador_ativo && p.economia_percentual > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-400/20 text-amber-300 border border-amber-400/40 text-xs font-extrabold">
                  −{p.economia_percentual}%
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Filtros & Extrato de Faturas */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="🔍 Buscar fatura por número, escritório contábil, CNPJ/CPF ou nome da escola/CRE..."
            className="flex-1 px-3.5 py-2 text-sm text-slate-900 border border-slate-200 rounded-xl"
          />
          <div className="flex items-center gap-1.5 flex-wrap">
            {["TODAS", "PENDENTE", "PAGO", "VENCIDA", "CANCELADA", "ESTORNADA"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFiltroStatus(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                  filtroStatus === st
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-slate-500 text-sm">
            Carregando extrato de faturas...
          </div>
        ) : faturasFiltradas.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-sm">
            Nenhuma fatura encontrada para este filtro.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3">Fatura</th>
                  <th className="text-left px-4 py-3">Escritório Pagador</th>
                  <th className="text-left px-4 py-3">Unidades & Ciclo</th>
                  <th className="text-left px-4 py-3">Vencimento</th>
                  <th className="text-left px-4 py-3">Valor Total</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Ações CEO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {faturasFiltradas.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 font-bold text-slate-900">
                      #{f.id}
                      {f.lote_fundador_aplicado && (
                        <div className="text-[10px] text-amber-700 font-extrabold">
                          🔥 Lote Fundador
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-bold text-slate-900">{f.escritorio_nome}</div>
                      <div className="text-xs text-slate-500">{f.escritorio_email}</div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-800">
                        {f.competencia_label || `${f.ciclo} • ${f.qtd_unidades} unid.`}
                      </div>
                      {(f.itens || []).length > 0 && (
                        <div className="text-xs text-slate-500 max-w-xs truncate">
                          {f.itens.map((i) => i.nome_unidade).join(", ")}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-xs text-slate-700 font-semibold">
                      {formatDataBR(f.data_vencimento)}
                    </td>

                    <td className="px-4 py-3.5 font-extrabold text-slate-900">
                      {formatBRL(f.valor_total)}
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                          f.status === "PAGO"
                            ? "bg-emerald-100 text-emerald-800"
                            : f.status === "PENDENTE"
                            ? "bg-amber-100 text-amber-800"
                            : f.status === "VENCIDA"
                            ? "bg-red-100 text-red-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {f.status}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        {(f.boleto_url || f.invoice_url) && (
                          <a
                            href={f.boleto_url || f.invoice_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                          >
                            Link Asaas
                          </a>
                        )}

                        {["PENDENTE", "VENCIDA"].includes(f.status) && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setMotivoBaixa("");
                                setModalBaixa(f);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-800"
                            >
                              Baixar
                            </button>
                            <button
                              type="button"
                              onClick={() => cancelarFatura(f)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold text-red-700"
                            >
                              Cancelar
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL EDITOR DE PREÇOS & SELO LOTE FUNDADOR */}
      {modalPrecos && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Configurar Tabela Comercial & Selo Lote Fundador
                </h2>
                <p className="text-xs text-slate-500">
                  Alterações entram em vigor imediatamente para novas seleções e renovações.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalPrecos(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={salvarPrecificacao} className="p-6 space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={loteAtivo}
                    onChange={(e) => setLoteAtivo(e.target.checked)}
                    className="h-4 w-4 rounded text-amber-600"
                  />
                  <span className="text-sm font-extrabold text-amber-950">
                    🔥 Exibir Selo Visual de Lote Fundador e Preço-Âncora Riscado
                  </span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-amber-900 mb-1">
                      Texto do Selo Promocional
                    </label>
                    <input
                      type="text"
                      value={loteBadge}
                      onChange={(e) => setLoteBadge(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-bold text-slate-900 border border-amber-300 rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-amber-900 mb-1">
                      Dias Tolerância Atraso
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={diasTolerancia}
                      onChange={(e) => setDiasTolerancia(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-bold text-slate-900 border border-amber-300 rounded-xl bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {planosEdit.map((p) => (
                  <div
                    key={p.ciclo}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
                  >
                    <div>
                      <div className="text-xs font-extrabold uppercase text-slate-800">
                        {p.nome_plano} ({p.dias_cobertura} dias)
                      </div>
                      <div className="text-[11px] text-slate-500">Valor cobrado por unidade</div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Preço Oficial Âncora (De R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min={5}
                        value={p.valor_ancora_tabela}
                        onChange={(e) =>
                          atualizarCampoPlano(p.ciclo, "valor_ancora_tabela", e.target.value)
                        }
                        className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-emerald-700 mb-1">
                        Preço Vigente Cobrado (Por R$)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min={5}
                        value={p.valor_por_unidade}
                        onChange={(e) =>
                          atualizarCampoPlano(p.ciclo, "valor_por_unidade", e.target.value)
                        }
                        className="w-full px-3 py-2 text-sm font-extrabold text-emerald-800 border border-emerald-400 rounded-xl bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalPrecos(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoPrecos}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-50"
                >
                  {salvandoPrecos ? "Salvando..." : "Salvar Tabela Comercial"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL BAIXA MANUAL AUDITADA */}
      {modalBaixa && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={confirmarBaixaManual}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold text-slate-900">
              Confirmar Baixa Manual — Fatura #{modalBaixa.id}
            </h3>
            <p className="text-xs text-slate-600">
              Esta ação ativará imediatamente as <strong>{modalBaixa.qtd_unidades} unidade(s)</strong> de{" "}
              <strong>{modalBaixa.escritorio_nome}</strong> ({formatBRL(modalBaixa.valor_total)}) e ficará registrada na Auditoria RBAC.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Motivo / Identificador do Comprovante *
              </label>
              <input
                type="text"
                required
                minLength={4}
                value={motivoBaixa}
                onChange={(e) => setMotivoBaixa(e.target.value)}
                placeholder="Ex: PIX direto confirmado / Acordo Piloto CRE"
                className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalBaixa(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvandoBaixa}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold disabled:opacity-50"
              >
                {salvandoBaixa ? "Confirmando..." : "Confirmar Pagamento e Liberar"}
              </button>
            </div>
          </form>
        </div>
      )}
      </>
      )}
    </div>
  );
}
