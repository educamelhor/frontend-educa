// src/features/cre/ModalRelatorioConferenciaUniag.jsx
// ============================================================================
// EDUCA.MELHOR — Modal Prêmium: Relatório Automático de Conferência UNIAG
// Consolida em 1 clique para a Servidora / Chefe da UNIAG:
//   1. Cruzamento Oficial DODF (Portarias publicadas) x Lançamentos / Crédito BRB
//   2. Alertas de Leitura Óptica (OCR) e Formalidades Fiscais ignorados pelo contador
//      (ex.: NF sem carimbo PDAF, Portaria do carimbo divergente, retenção sem DAR)
//   3. Pendências documentais / contábeis estruturais
//   4. Preenchimento em 1 clique da Minuta de Diligência ou Despacho Pré-SEI (GPDAF)
// ============================================================================

import React from "react";
import {
  XMarkIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  ShieldCheckIcon,
  DocumentMagnifyingGlassIcon,
  ClipboardDocumentCheckIcon,
  ArrowUturnLeftIcon,
  LockClosedIcon,
} from "@heroicons/react/24/outline";
import { formatBRL, formatDataBR } from "../financeiro/financeiroUtils";
import PillsDossiePdaf from "../financeiro/PillsDossiePdaf";

export default function ModalRelatorioConferenciaUniag({
  aberto,
  onFechar,
  carregando = false,
  dadosEscola = null,
  trimestre = 1,
  exercicio,
  onAplicarMinutaNoParecer,
  onReceberParaAnalise,
  recebendoAnalise = false,
}) {
  if (!aberto) return null;

  const triData = dadosEscola?.trimestres?.[trimestre] || null;
  const rel = triData?.relatorio_conferencia_uniag || null;
  const despesas = Array.isArray(triData?.despesas) ? triData.despesas : [];
  const escolaId = dadosEscola?.escola?.id || null;
  const escolaLabel =
    dadosEscola?.escola?.apelido || dadosEscola?.escola?.nome || "Unidade Escolar";

  const concDodf = rel?.conciliacao_dodf || {
    tem_base_dodf_regional: false,
    conformes_count: 0,
    divergencias_count: 0,
    aguardando_liberacao_count: 0,
    itens: [],
  };
  const errosContabeis = rel?.erros_contabeis || [];
  const alertasOcr = rel?.alertas_ocr_dossie || [];
  const avisosEstruturais = rel?.avisos_estruturais || [];
  const totalApontamentos = Number(rel?.total_apontamentos || 0);

  function localizarDespesaDaCompra(alerta) {
    if (!alerta) return null;
    if (alerta.despesa_id) {
      const exata = despesas.find((d) => Number(d.id) === Number(alerta.despesa_id));
      if (exata) return exata;
    }
    if (alerta.compra) {
      return despesas.find((d) => String(d.compra) === String(alerta.compra)) || null;
    }
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Cabeçalho Prêmium */}
        <div className="bg-gradient-to-r from-slate-900 via-violet-950 to-indigo-950 px-6 py-4 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-white/10 border border-white/15">
              <DocumentMagnifyingGlassIcon className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-violet-200">
                Auditoria Automatizada UNIAG • {trimestre}º Trimestre/{exercicio}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold">{escolaLabel}</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onFechar}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Conteúdo Rolável */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {carregando || !triData || !rel ? (
            <div className="py-14 text-center text-sm font-semibold text-slate-500">
              Executando varredura completa do trimestre (Portarias DODF, Carimbos de NF, Valores e Dossiê)...
            </div>
          ) : triData.status === "ENVIADO_UNIAG" ? (
            <div className="rounded-2xl border-2 border-indigo-300 bg-indigo-50/70 p-6 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
                <LockClosedIcon className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 max-w-xl mx-auto">
                <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                  Custódia Oficial de Prestação de Contas
                </div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                  Receber Oficialmente o {trimestre}º Trimestre/{exercicio} para Análise
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  A escola/contabilidade enviou este trimestre, mas nenhuma servidora da UNIAG assumiu oficialmente a conferência ainda (o botão <strong>Retomar Edição</strong> segue disponível para o contador). Ao confirmar o recebimento abaixo, o trimestre passa imediatamente para <strong>“UNIAG ANALISANDO...”</strong>, bloqueando edições externas durante toda a sua auditoria.
                </p>
              </div>
              <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onFechar}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Agora Não
                </button>
                <button
                  type="button"
                  disabled={recebendoAnalise}
                  onClick={() => onReceberParaAnalise && onReceberParaAnalise()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold shadow-md transition cursor-pointer"
                >
                  <LockClosedIcon className="w-4 h-4" />
                  {recebendoAnalise
                    ? "Registrando Recebimento..."
                    : "Receber Oficialmente e Abrir Relatório"}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Placar Executivo de Diagnóstico */}
              <div
                className={`rounded-2xl p-4 border-2 flex flex-wrap items-center justify-between gap-3 ${
                  totalApontamentos === 0
                    ? "bg-emerald-50/90 border-emerald-300 text-emerald-950"
                    : errosContabeis.length > 0 || concDodf.divergencias_count > 0
                    ? "bg-rose-50/90 border-rose-300 text-rose-950"
                    : "bg-amber-50/90 border-amber-300 text-amber-950"
                }`}
              >
                <div className="flex items-start gap-3">
                  {totalApontamentos === 0 ? (
                    <CheckCircleIcon className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <ExclamationTriangleIcon className="w-7 h-7 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <div className="text-sm sm:text-base font-extrabold">
                      {totalApontamentos === 0
                        ? "Zero divergências pendentes — Prestação apta para Despacho Pré-SEI"
                        : `${totalApontamentos} apontamento(s) identificado(s) para revisão da UNIAG`}
                    </div>
                    <div className="text-xs opacity-90">
                      {dadosEscola?.uex?.nome_uex} • CNPJ{" "}
                      <span className="font-mono font-bold">
                        {dadosEscola?.uex?.cnpj || "Não informado"}
                      </span>{" "}
                      • {despesas.length} lançamento(s) no trimestre
                    </div>
                  </div>
                </div>

                <div className="text-right text-xs font-extrabold">
                  <div className="text-slate-500 uppercase text-[10px]">
                    Saldo Reprogramado
                  </div>
                  <div className="text-base text-blue-950">
                    {formatBRL(triData?.saldos_topo?.total_recursos || 0)}
                  </div>
                </div>
              </div>

              {/* BLOCO 1: Cruzamento Oficial de Portarias (DODF x Conta BRB da UEx) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-violet-950">
                    1. Conciliação Oficial de Portarias (DODF × Conta Bancária BRB)
                  </h3>
                  {concDodf.tem_base_dodf_regional && (
                    <span className="text-[11px] font-bold text-slate-600">
                      {concDodf.conformes_count} conforme(s) •{" "}
                      {concDodf.aguardando_liberacao_count} aguardando SEI •{" "}
                      {concDodf.divergencias_count} divergência(s)
                    </span>
                  )}
                </div>

                {!concDodf.tem_base_dodf_regional ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                    A Chefia da UNIAG ainda não importou PDFs de Portarias do DODF para o exercício de {exercicio}. Use o botão <strong>“Portarias DODF”</strong> no topo do painel para ativar o cruzamento automático de cotas.
                  </div>
                ) : concDodf.itens.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                    Nenhuma Portaria publicada no DODF até o encerramento do {trimestre}º Trimestre/{exercicio} contempla esta unidade escolar.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {concDodf.itens.map((it, idx) => {
                      const cls =
                        it.status === "CONFORME"
                          ? "bg-emerald-50/70 border-emerald-200 text-emerald-950"
                          : it.status === "DIVERGENCIA_VALOR"
                          ? "bg-rose-50 border-rose-300 text-rose-950"
                          : it.status === "AGUARDANDO_LIBERACAO_SEI"
                          ? "bg-sky-50/80 border-sky-200 text-sky-950"
                          : "bg-amber-50 border-amber-200 text-amber-950";
                      return (
                        <div
                          key={`${it.numero_portaria}_${idx}`}
                          className={`rounded-xl border p-3 text-xs flex items-start gap-2.5 ${cls}`}
                        >
                          {it.status === "CONFORME" ? (
                            <CheckCircleIcon className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : it.status === "AGUARDANDO_LIBERACAO_SEI" ? (
                            <ClockIcon className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                          ) : (
                            <ExclamationTriangleIcon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                          )}
                          <div className="space-y-0.5 flex-1">
                            <div className="font-bold">{it.mensagem}</div>
                            {it.uex_processo_sei && (
                              <div className="text-[11px] opacity-80">
                                Processo SEI de Liberação informado: {it.uex_processo_sei}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* BLOCO 2: Alertas Fiscais e de Leitura Óptica (OCR) Deixados Passar pelo Contador */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-violet-950">
                  2. Alertas Fiscais, Carimbo de Nota Fiscal &amp; Avisos Ignorados pelo Contador
                </h3>

                {errosContabeis.length === 0 &&
                alertasOcr.length === 0 &&
                avisosEstruturais.length === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs sm:text-sm text-emerald-950 font-semibold flex items-center gap-2.5">
                    <ShieldCheckIcon className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>
                      Nenhum alerta fiscal, ausência de carimbo PDAF, divergência de valores ou falta de anexo foi detectado nos lançamentos deste trimestre.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {errosContabeis.map((e, idx) => (
                      <div
                        key={`err_${idx}`}
                        className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-950 flex items-start gap-2.5"
                      >
                        <ExclamationTriangleIcon className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-extrabold uppercase text-[10px] px-1.5 py-0.5 rounded bg-rose-200/80 text-rose-950 mr-1.5">
                            Bloqueante
                          </span>
                          <span className="font-semibold">{e.mensagem}</span>
                        </div>
                      </div>
                    ))}

                    {alertasOcr.map((al, idx) => {
                      const desp = localizarDespesaDaCompra(al);
                      return (
                        <div
                          key={`ocr_${idx}`}
                          className="rounded-xl border border-amber-300 bg-amber-50/90 p-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
                            <ExclamationTriangleIcon className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                              <div className="font-extrabold">
                                <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 mr-1.5">
                                  Alerta Fiscal / OCR
                                </span>
                                {al.titulo || `Compra ${al.compra}`}
                              </div>
                              <div className="text-slate-800">{al.mensagem}</div>
                            </div>
                          </div>

                          {desp && Array.isArray(desp.documentos) && desp.documentos.length > 0 && (
                            <div className="shrink-0 flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-amber-200">
                              <span className="text-[10px] font-bold text-slate-500">
                                Abrir Dossiê:
                              </span>
                              <PillsDossiePdaf
                                isCre
                                escolaId={escolaId}
                                documentos={desp.documentos}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {avisosEstruturais.map((av, idx) => (
                      <div
                        key={`av_${idx}`}
                        className="rounded-xl border border-slate-300 bg-slate-50 p-3 text-xs text-slate-800 flex items-start gap-2.5"
                      >
                        <ExclamationTriangleIcon className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-extrabold uppercase text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 mr-1.5">
                            Documental
                          </span>
                          <span className="font-medium">{av.mensagem}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* BLOCO 3: Geração Automática de Minuta Pré-SEI em 1 Clique */}
              <div className="rounded-2xl border border-violet-200 bg-violet-50/50 p-4 space-y-3">
                <div className="text-xs font-extrabold uppercase tracking-wider text-violet-950">
                  3. Ação Rápida — Preencher Parecer Técnico / Despacho SEI Automaticamente
                </div>
                <p className="text-xs text-slate-600">
                  Com um clique, transcreva todos os apontamentos acima para o campo de Parecer Técnico (para devolver em diligência ao contador) ou gere a Minuta de Despacho Favorável para encaminhamento à Chefia/GPDAF.
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  {rel.minuta_diligencia && (
                    <button
                      type="button"
                      onClick={() =>
                        onAplicarMinutaNoParecer &&
                        onAplicarMinutaNoParecer(rel.minuta_diligencia, "DILIGENCIA")
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
                    >
                      <ArrowUturnLeftIcon className="w-4 h-4" />
                      Preencher Parecer com Lista de Diligência ({totalApontamentos})
                    </button>
                  )}

                  {rel.minuta_despacho_gpdaf && (
                    <button
                      type="button"
                      onClick={() =>
                        onAplicarMinutaNoParecer &&
                        onAplicarMinutaNoParecer(rel.minuta_despacho_gpdaf, "DESPACHO_GPDAF")
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
                    >
                      <ClipboardDocumentCheckIcon className="w-4 h-4" />
                      Preencher Minuta de Despacho Favorável (UNIAG → GPDAF)
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onFechar}
            className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
          >
            Fechar Relatório
          </button>
        </div>
      </div>
    </div>
  );
}
