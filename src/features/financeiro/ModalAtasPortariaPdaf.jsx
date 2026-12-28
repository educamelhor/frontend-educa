// src/features/financeiro/ModalAtasPortariaPdaf.jsx
// ============================================================================
// Modal Prêmium — Gestão e Histórico Cronológico de Atas de Prioridades
// Suporta múltiplas Atas para uma mesma Portaria / Emenda Parlamentar:
//   - 1ª Ata: Aplicação Inicial da liberação
//   - 2ª, 3ª... Atas: Uso de Saldo Remanescente / Reprogramação em trimestre posterior
// Funciona tanto para Escola/Contabilidade (leitura + anexo + remoção controlada)
// quanto para CRE/UNIAG (modo auditoria somente leitura).
// ============================================================================

import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  XMarkIcon,
  DocumentTextIcon,
  DocumentArrowUpIcon,
  EyeIcon,
  TrashIcon,
  LockClosedIcon,
  CheckCircleIcon,
  ShieldExclamationIcon,
  PlusCircleIcon,
} from "@heroicons/react/24/outline";
import api from "../../services/api";
import {
  abrirDocumentoDossiePdaf,
  abrirDossieMescladoPdaf,
} from "./financeiroUtils";

function construirEventosAtas(portariaLinha) {
  if (
    Array.isArray(portariaLinha?.atas_eventos) &&
    portariaLinha.atas_eventos.length > 0
  ) {
    return portariaLinha.atas_eventos;
  }
  const docs = Array.isArray(portariaLinha?.ata_documentos)
    ? portariaLinha.ata_documentos
    : [];
  const mapa = new Map();
  for (const d of docs) {
    const k = String(d.lote_uid || `DOC_${d.id}`);
    if (!mapa.has(k)) {
      const tp =
        String(d.tipo_ata || "INICIAL").toUpperCase() === "SALDO_REMANESCENTE"
          ? "SALDO_REMANESCENTE"
          : "INICIAL";
      mapa.set(k, {
        lote_uid: k,
        tipo_ata: tp,
        tipo_label:
          tp === "SALDO_REMANESCENTE"
            ? "Saldo Remanescente / Reprogramação"
            : "Aplicação Inicial",
        descricao_ata: d.descricao_ata || null,
        exercicio: d.exercicio || null,
        trimestre: d.trimestre || null,
        bloqueado_edicao_doc: Boolean(d.bloqueado_edicao_doc),
        arquivos: [],
      });
    }
    const ev = mapa.get(k);
    if (d.bloqueado_edicao_doc) ev.bloqueado_edicao_doc = true;
    ev.arquivos.push(d);
  }
  return Array.from(mapa.values()).map((ev, idx) => ({
    ...ev,
    ordem: idx + 1,
  }));
}

export default function ModalAtasPortariaPdaf({
  aberto,
  onFechar,
  portariaLinha = null,
  exercicio,
  trimestre = 1,
  bloqueadoTrimestre = false,
  isCre = false,
  escolaId = null,
  onAtualizado = null,
}) {
  const eventos = useMemo(
    () => construirEventosAtas(portariaLinha),
    [portariaLinha]
  );
  const todosArquivosIds = useMemo(
    () =>
      eventos.flatMap((ev) => (ev.arquivos || []).map((a) => Number(a.id))).filter(Boolean),
    [eventos]
  );

  const [tipoAta, setTipoAta] = useState("INICIAL");
  const [descricaoAta, setDescricaoAta] = useState("");
  const [arquivosNovos, setArquivosNovos] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [eventoConfirmarExclusao, setEventoConfirmarExclusao] = useState(null);
  const [removendo, setRemovendo] = useState(false);
  const [alertaErro, setAlertaErro] = useState(null);

  const inputRef = useRef(null);

  useEffect(() => {
    if (!aberto) {
      setArquivosNovos([]);
      setDescricaoAta("");
      setEventoConfirmarExclusao(null);
      setAlertaErro(null);
      setDragging(false);
      return;
    }
    setTipoAta(eventos.length > 0 ? "SALDO_REMANESCENTE" : "INICIAL");
    setDescricaoAta("");
    setArquivosNovos([]);
    setEventoConfirmarExclusao(null);
    setAlertaErro(null);
  }, [aberto, portariaLinha?.portaria_id, portariaLinha?.id, eventos.length]);

  if (!aberto || !portariaLinha) return null;

  const portariaId = Number(
    portariaLinha.portaria_id || portariaLinha.id || 0
  );
  const numeroPortaria = portariaLinha.numero_portaria || "";
  const ehEmenda =
    String(portariaLinha.tipo || "").toUpperCase() === "EMENDA";
  const podeAnexarNova = !isCre && !bloqueadoTrimestre && portariaId > 0;

  function adicionarArquivos(fileListRaw) {
    const lista = Array.from(fileListRaw || []);
    if (!lista.length) return;

    const extOkRe = /\.(pdf|jpe?g|png|webp)$/i;
    const mimesOk = new Set([
      "application/pdf",
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
    ]);

    for (const f of lista) {
      if (
        !mimesOk.has(String(f.type || "").toLowerCase()) &&
        !extOkRe.test(String(f.name || ""))
      ) {
        setAlertaErro(
          `O arquivo "${f.name}" não é suportado. Envie em formato PDF ou Imagem (JPG, PNG, WEBP).`
        );
        return;
      }
      if (f.size > 15 * 1024 * 1024) {
        setAlertaErro(
          `O arquivo "${f.name}" excede o limite máximo de 15 MB.`
        );
        return;
      }
    }

    setAlertaErro(null);
    setArquivosNovos((prev) => {
      const unidos = [...prev];
      for (const f of lista) {
        if (
          !unidos.some(
            (x) =>
              x.name === f.name &&
              x.size === f.size &&
              x.lastModified === f.lastModified
          )
        ) {
          unidos.push(f);
        }
      }
      return unidos.slice(0, 10);
    });
  }

  async function handleAbrirEvento(ev) {
    const arqs = ev?.arquivos || [];
    if (!arqs.length) return;
    try {
      if (arqs.length === 1) {
        await abrirDocumentoDossiePdaf(api, arqs[0].id, { escolaId, isCre });
      } else {
        await abrirDossieMescladoPdaf(
          api,
          arqs.map((a) => a.id),
          { escolaId, isCre }
        );
      }
    } catch (err) {
      setAlertaErro(
        err?.response?.data?.message ||
          "Não foi possível abrir o arquivo desta Ata de Prioridades."
      );
    }
  }

  async function handleAbrirTodasUnificadas() {
    if (todosArquivosIds.length === 0) return;
    try {
      if (todosArquivosIds.length === 1) {
        await abrirDocumentoDossiePdaf(api, todosArquivosIds[0], {
          escolaId,
          isCre,
        });
      } else {
        await abrirDossieMescladoPdaf(api, todosArquivosIds, {
          escolaId,
          isCre,
        });
      }
    } catch (err) {
      setAlertaErro(
        err?.response?.data?.message ||
          "Não foi possível unificar as Atas em PDF."
      );
    }
  }

  async function handleSalvarNovaAta(e) {
    e.preventDefault();
    if (!podeAnexarNova) return;
    if (arquivosNovos.length === 0) {
      setAlertaErro(
        "Selecione ao menos um arquivo (PDF ou imagem digitalizada) da Ata assinada antes de salvar."
      );
      return;
    }

    const formData = new FormData();
    formData.append("exercicio_contexto", String(exercicio));
    formData.append("trimestre_contexto", String(trimestre || 1));
    formData.append("tipo_ata", tipoAta);
    if (descricaoAta.trim()) {
      formData.append("descricao_ata", descricaoAta.trim());
    }
    for (const f of arquivosNovos) {
      formData.append("ata_files", f);
    }

    setSalvando(true);
    setAlertaErro(null);
    try {
      await api.post(
        `/api/financeiro/pdaf/portarias/${portariaId}/ata`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
          timeout: 60000,
        }
      );
      setArquivosNovos([]);
      setDescricaoAta("");
      if (onAtualizado) await onAtualizado();
      onFechar();
    } catch (err) {
      setAlertaErro(
        err?.response?.data?.message ||
          "Não foi possível anexar a Ata de Prioridades."
      );
    } finally {
      setSalvando(false);
    }
  }

  async function handleConfirmarRemocaoEvento() {
    if (!eventoConfirmarExclusao) return;
    const arqs = eventoConfirmarExclusao.arquivos || [];
    setRemovendo(true);
    setAlertaErro(null);
    try {
      for (const a of arqs) {
        await api.delete(`/api/financeiro/pdaf/documentos/${a.id}`);
      }
      setEventoConfirmarExclusao(null);
      if (onAtualizado) await onAtualizado();
    } catch (err) {
      setEventoConfirmarExclusao(null);
      setAlertaErro(
        err?.response?.data?.message ||
          "Não foi possível remover esta Ata (verifique se o trimestre em que ela foi registrada já foi enviado à UNIAG)."
      );
    } finally {
      setRemovendo(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Cabeçalho Prêmium */}
        <div
          className={`px-6 py-4 text-white flex items-center justify-between shrink-0 ${
            ehEmenda
              ? "bg-gradient-to-r from-violet-950 via-violet-900 to-indigo-900"
              : "bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <DocumentTextIcon className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-extrabold uppercase tracking-wider text-blue-200">
                {ehEmenda ? "Emenda Parlamentar" : "PDAF Ordinário"} •{" "}
                {numeroPortaria}
              </span>
              <h3 className="text-base sm:text-lg font-extrabold truncate">
                Atas de Prioridades Assinadas ({eventos.length})
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onFechar}
            className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
          >
            <XMarkIcon className="w-5 h-5 text-white" />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {alertaErro && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-xs text-rose-900">
              <ShieldExclamationIcon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{alertaErro}</div>
              <button
                type="button"
                onClick={() => setAlertaErro(null)}
                className="text-rose-500 hover:text-rose-800 font-extrabold cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* Lista Cronológica de Atas já vinculadas à Portaria */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Histórico de Atas desta Verba
              </span>
              {todosArquivosIds.length > 1 && (
                <button
                  type="button"
                  onClick={handleAbrirTodasUnificadas}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                >
                  <EyeIcon className="w-3.5 h-3.5" />
                  Abrir Todas Unificadas em 1 PDF
                </button>
              )}
            </div>

            {eventos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
                Nenhuma Ata de Prioridades foi anexada a esta verba até o momento.
              </div>
            ) : (
              <div className="space-y-2.5">
                {eventos.map((ev) => {
                  const ehSaldoRem = ev.tipo_ata === "SALDO_REMANESCENTE";
                  const qtdPags = (ev.arquivos || []).length;
                  const nomesArqs = (ev.arquivos || [])
                    .map((a) => a.nome_original)
                    .join(", ");
                  const podeRemoverEsta =
                    !isCre && !bloqueadoTrimestre && !ev.bloqueado_edicao_doc;

                  return (
                    <div
                      key={ev.lote_uid}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-900 text-white">
                            {ev.ordem}ª Ata
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                              ehSaldoRem
                                ? "bg-amber-50 text-amber-900 border-amber-300"
                                : "bg-blue-50 text-blue-900 border-blue-200"
                            }`}
                          >
                            {ev.tipo_label}
                          </span>
                          {ev.exercicio && ev.trimestre && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-slate-600 border border-slate-200">
                              {ev.trimestre}º Tri/{ev.exercicio}
                            </span>
                          )}
                          {!isCre && ev.bloqueado_edicao_doc && (
                            <span
                              title="Esta Ata pertence a um trimestre já enviado/auditado pela UNIAG e não pode ser excluída"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200"
                            >
                              <LockClosedIcon className="w-3 h-3" />
                              Auditada
                            </span>
                          )}
                        </div>

                        {ev.descricao_ata && (
                          <p className="text-xs font-semibold text-slate-800 leading-snug">
                            Objeto / Motivo: {ev.descricao_ata}
                          </p>
                        )}

                        <p
                          className="text-[11px] text-slate-500 truncate"
                          title={nomesArqs}
                        >
                          {qtdPags > 1 ? `${qtdPags} arquivos: ` : "Arquivo: "}
                          {nomesArqs}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleAbrirEvento(ev)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition cursor-pointer"
                        >
                          <EyeIcon className="w-3.5 h-3.5" />
                          {qtdPags > 1 ? `Ver PDF (${qtdPags})` : "Ver Ata"}
                        </button>

                        {podeRemoverEsta && (
                          <button
                            type="button"
                            onClick={() => setEventoConfirmarExclusao(ev)}
                            title="Remover esta Ata"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Confirmação inline Prêmium de exclusão de uma Ata específica */}
          {eventoConfirmarExclusao && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 space-y-3">
              <div className="text-xs sm:text-sm font-bold text-rose-950">
                Confirma remover a{" "}
                <strong>{eventoConfirmarExclusao.ordem}ª Ata</strong> (
                {eventoConfirmarExclusao.tipo_label}) da Portaria{" "}
                {numeroPortaria}?
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={removendo}
                  onClick={() => setEventoConfirmarExclusao(null)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={removendo}
                  onClick={handleConfirmarRemocaoEvento}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  {removendo ? "Removendo..." : "Confirmar Remoção"}
                </button>
              </div>
            </div>
          )}

          {/* Formulário para Anexar Nova Ata (1ª Ata ou 2ª+ Ata de Saldo Remanescente) */}
          {podeAnexarNova && (
            <form
              onSubmit={handleSalvarNovaAta}
              className="rounded-2xl border-2 border-blue-200 bg-blue-50/35 p-4 space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <PlusCircleIcon className="w-5 h-5 text-blue-800 shrink-0" />
                <h4 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-blue-950">
                  {eventos.length === 0
                    ? "Anexar 1ª Ata de Prioridades desta Verba"
                    : `Anexar ${eventos.length + 1}ª Ata (Ex.: Uso de Saldo Remanescente)`}
                </h4>
              </div>

              {/* Classificação da Ata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTipoAta("INICIAL")}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold border text-left transition cursor-pointer ${
                    tipoAta === "INICIAL"
                      ? "bg-blue-700 text-white border-blue-700 shadow-xs"
                      : "bg-white text-slate-700 border-slate-300 hover:border-blue-400"
                  }`}
                >
                  <span className="block">Aplicação Inicial</span>
                  <span
                    className={`block text-[10px] font-medium mt-0.5 ${
                      tipoAta === "INICIAL" ? "text-blue-100" : "text-slate-500"
                    }`}
                  >
                    Deliberação original da liberação da portaria
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTipoAta("SALDO_REMANESCENTE")}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold border text-left transition cursor-pointer ${
                    tipoAta === "SALDO_REMANESCENTE"
                      ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                      : "bg-white text-slate-700 border-slate-300 hover:border-amber-400"
                  }`}
                >
                  <span className="block">
                    Saldo Remanescente / Reprogramação
                  </span>
                  <span
                    className={`block text-[10px] font-medium mt-0.5 ${
                      tipoAta === "SALDO_REMANESCENTE"
                        ? "text-amber-50"
                        : "text-slate-500"
                    }`}
                  >
                    Nova ata para utilizar sobra após compra anterior
                  </span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Finalidade / Objeto deliberado na Ata (Opcional)
                </label>
                <input
                  type="text"
                  value={descricaoAta}
                  onChange={(e) => setDescricaoAta(e.target.value)}
                  maxLength={220}
                  placeholder={
                    tipoAta === "SALDO_REMANESCENTE"
                      ? "Ex.: Destinação do saldo remanescente após compra das TVs"
                      : "Ex.: Aquisição de Smart TVs para salas de aula"
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  adicionarArquivos(e.dataTransfer?.files);
                }}
                className={`rounded-xl border-2 border-dashed p-3.5 text-center transition ${
                  dragging
                    ? "border-blue-600 bg-blue-100/60"
                    : "border-slate-300 bg-white"
                }`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    adicionarArquivos(e.target.files);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-blue-700 hover:bg-blue-800 text-white shadow-xs transition cursor-pointer"
                >
                  <DocumentArrowUpIcon className="w-4 h-4" />
                  SELECIONAR ARQUIVO(S) DA ATA (PDF / IMAGEM)
                </button>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Se esta Ata tiver mais de uma página escaneada em imagem, selecione todas juntas aqui que o sistema agrupa como uma única Ata.
                </p>

                {arquivosNovos.length > 0 && (
                  <div className="mt-3 space-y-1.5 text-left">
                    {arquivosNovos.map((f, idx) => (
                      <div
                        key={`${f.name}_${idx}`}
                        className="rounded-lg bg-blue-50/70 border border-blue-200 px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircleIcon className="w-4 h-4 text-blue-700 shrink-0" />
                          <span className="font-semibold text-slate-800 truncate">
                            {f.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setArquivosNovos((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={salvando || arquivosNovos.length === 0}
                  className="px-5 py-2 rounded-xl text-xs font-extrabold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 shadow-sm cursor-pointer"
                >
                  {salvando
                    ? "Salvando Ata..."
                    : `Salvar ${eventos.length + 1}ª Ata na Portaria`}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onFechar}
            className="px-4 py-2 rounded-xl text-xs font-extrabold text-slate-700 bg-slate-200/80 hover:bg-slate-300 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
