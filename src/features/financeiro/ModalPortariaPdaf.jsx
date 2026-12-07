// src/features/financeiro/ModalPortariaPdaf.jsx
// ============================================================================
// Modal Clean — Cadastro e Edição de Portaria PDAF (Ordinário ou Emenda Parlamentar)
// Regras do Marco Zero (2025):
// - modoReprogramado2024 = true : Exclusivo de 2025 (1º Trimestre) para informar
//   Portarias & Emendas publicadas ANTES de 01/01/2025 que identificam o saldo de 2024.
// - modoReprogramado2024 = false: Portarias/Emendas liberadas no próprio exercício.
// ============================================================================

import React, { useState, useEffect, useMemo } from "react";
import {
  XMarkIcon,
  DocumentTextIcon,
  ShieldExclamationIcon,
  CalendarDaysIcon,
} from "@heroicons/react/24/outline";
import api from "../../services/api";
import {
  formatBRL,
  formatDataBR,
  maskMoedaInput,
  numberToMoedaInput,
  parseMoedaInput,
} from "./financeiroUtils";

const ANO_MARCO_ZERO = 2025;

function validarIsoCalendario(s) {
  const v = String(s || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [a, m, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  if (
    dt.getUTCFullYear() !== a ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return { iso: v, ano: a, mes: m, trimestre: Math.ceil(m / 3) };
}

export default function ModalPortariaPdaf({
  aberto,
  onFechar,
  exercicio,
  trimestreSugerido = 1,
  portariaEdicao = null,
  modoReprogramado2024 = false,
  onSalvo,
}) {
  const ehModo2024 =
    Number(exercicio) === ANO_MARCO_ZERO &&
    (Boolean(modoReprogramado2024) || Boolean(portariaEdicao?.eh_reprogramado));

  const [tipo, setTipo] = useState("ORDINARIO");
  const [numeroPortaria, setNumeroPortaria] = useState("");
  const [dataPortaria, setDataPortaria] = useState("");
  const [tituloPortaria, setTituloPortaria] = useState("");
  const [trimestreEntrada, setTrimestreEntrada] = useState(trimestreSugerido || 1);
  const [custeioStr, setCusteioStr] = useState("");
  const [capitalStr, setCapitalStr] = useState("");

  // Campos exclusivos de Emenda Parlamentar (Aba 5 da planilha SEEDF)
  const [deputado, setDeputado] = useState("");
  const [processoSeiLiberacao, setProcessoSeiLiberacao] = useState("");
  const [dataPagamentoCredito, setDataPagamentoCredito] = useState("");
  const [destinacaoOficio, setDestinacaoOficio] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [alertaPremium, setAlertaPremium] = useState(null);
  const [destacarCredito, setDestacarCredito] = useState(false);

  useEffect(() => {
    if (!aberto) {
      setAlertaPremium(null);
      setDestacarCredito(false);
      return;
    }
    if (portariaEdicao) {
      setTipo(portariaEdicao.tipo || "ORDINARIO");
      setNumeroPortaria(portariaEdicao.numero_portaria || "");
      setDataPortaria(portariaEdicao.data_portaria || "");
      setTituloPortaria(portariaEdicao.titulo_portaria || "");
      setTrimestreEntrada(Number(portariaEdicao.trimestre_entrada || 1));
      setCusteioStr(numberToMoedaInput(portariaEdicao.credito_custeio));
      setCapitalStr(numberToMoedaInput(portariaEdicao.credito_capital));
      setDeputado(portariaEdicao.deputado || "");
      setProcessoSeiLiberacao(portariaEdicao.processo_sei_liberacao || "");
      setDataPagamentoCredito(portariaEdicao.data_pagamento_credito || "");
      setDestinacaoOficio(portariaEdicao.destinacao_oficio || "");
      setDestacarCredito(!portariaEdicao.data_pagamento_credito);
    } else {
      setTipo("ORDINARIO");
      setNumeroPortaria("");
      setDataPortaria("");
      setTituloPortaria("");
      setTrimestreEntrada(ehModo2024 ? 1 : trimestreSugerido || 1);
      setCusteioStr("");
      setCapitalStr("");
      setDeputado("");
      setProcessoSeiLiberacao("");
      setDataPagamentoCredito("");
      setDestinacaoOficio("");
      setDestacarCredito(false);
    }
  }, [aberto, portariaEdicao, trimestreSugerido, ehModo2024]);

  // Trimestre de liberação derivado automaticamente da Data do Crédito na Conta
  const creditoInfo = useMemo(
    () => validarIsoCalendario(dataPagamentoCredito),
    [dataPagamentoCredito]
  );
  const trimestreDerivado = ehModo2024
    ? 1
    : creditoInfo && creditoInfo.ano === Number(exercicio)
    ? creditoInfo.trimestre
    : null;

  if (!aberto) return null;

  const valorCusteio = parseMoedaInput(custeioStr);
  const valorCapital = parseMoedaInput(capitalStr);
  const totalPortaria = valorCusteio + valorCapital;

  function alertar(titulo, mensagem, focarCredito = false) {
    setAlertaPremium({ titulo, mensagem });
    if (focarCredito) setDestacarCredito(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!numeroPortaria.trim()) {
      alertar(
        "Número da Portaria Obrigatório",
        ehModo2024
          ? "Informe o Nº/Ano da Portaria anterior a 2025 (ex.: 180/2024)."
          : `Informe o código da Portaria (ex.: 122/${exercicio}).`
      );
      return;
    }

    if (ehModo2024) {
      if (!dataPortaria || dataPortaria >= "2025-01-01") {
        alertar(
          "Data da Portaria Inválida",
          "Para identificar o Saldo Reprogramado de 2024, informe uma data de publicação anterior a 01/01/2025."
        );
        return;
      }
    } else if (
      Number(exercicio) === ANO_MARCO_ZERO &&
      dataPortaria &&
      dataPortaria < "2025-01-01"
    ) {
      alertar(
        "Portaria Pertence ao Saldo de 2024",
        "Portarias com data anterior a 2025 compõem o Saldo de 2024 — cadastre-as em '0. Saldo Reprogramado 2024'."
      );
      return;
    }

    // Data do Crédito na Conta — obrigatória para PDAF Ordinário e Emenda Parlamentar
    if (!creditoInfo) {
      alertar(
        "Data do Crédito na Conta Obrigatória",
        "Informe o dia em que o recurso desta Portaria/Emenda efetivamente entrou na conta bancária da escola. Essa data impede o lançamento de despesas pagas antes do dinheiro estar disponível.",
        true
      );
      return;
    }
    if (dataPortaria && creditoInfo.iso < dataPortaria) {
      alertar(
        "Crédito Anterior à Portaria",
        `A Data do Crédito na Conta (${formatDataBR(
          creditoInfo.iso
        )}) não pode ser anterior à Data de Publicação da Portaria (${formatDataBR(
          dataPortaria
        )}).`,
        true
      );
      return;
    }
    if (ehModo2024 && creditoInfo.iso >= "2025-01-01") {
      alertar(
        "Crédito Fora do Saldo de 2024",
        "Para Portarias/Emendas do Saldo Reprogramado de 2024, a Data do Crédito na Conta deve ser até 31/12/2024 (o recurso já estava em conta na virada do ano).",
        true
      );
      return;
    }
    if (!ehModo2024 && creditoInfo.ano !== Number(exercicio)) {
      alertar(
        "Crédito Fora do Exercício",
        `A Data do Crédito na Conta (${formatDataBR(
          creditoInfo.iso
        )}) pertence ao Exercício ${creditoInfo.ano}. Cadastre esta Portaria no exercício correspondente ou corrija a data.`,
        true
      );
      return;
    }

    if (totalPortaria <= 0) {
      alertar(
        "Valor da Portaria Obrigatório",
        "Informe o valor de Custeio e/ou Capital maior que zero."
      );
      return;
    }

    setSalvando(true);
    try {
      const payload = {
        exercicio,
        tipo,
        numero_portaria: numeroPortaria.trim(),
        titulo_portaria: tituloPortaria.trim() || undefined,
        data_portaria: dataPortaria || null,
        eh_reprogramado: ehModo2024,
        trimestre_entrada: ehModo2024 ? 1 : trimestreDerivado || Number(trimestreEntrada),
        credito_custeio: valorCusteio,
        credito_capital: valorCapital,
        deputado: tipo === "EMENDA" ? deputado.trim() || null : null,
        processo_sei_liberacao:
          tipo === "EMENDA" ? processoSeiLiberacao.trim() || null : null,
        data_pagamento_credito: creditoInfo.iso,
        destinacao_oficio:
          tipo === "EMENDA" ? destinacaoOficio.trim() || null : null,
      };

      if (portariaEdicao?.id) {
        await api.put(
          `/api/financeiro/pdaf/portarias/${portariaEdicao.id}`,
          payload
        );
      } else {
        await api.post("/api/financeiro/pdaf/portarias", payload);
      }

      if (onSalvo) await onSalvo();
      onFechar();
    } catch (err) {
      const data = err?.response?.data || {};
      const ehErroCredito =
        String(data.code || "").includes("CREDITO") ||
        String(data.code || "").includes("DATA_");
      alertar(
        data.code === "CREDITO_POSTERIOR_DESPESA_EXISTENTE"
          ? "Conflito com Despesa Já Lançada"
          : "Não Foi Possível Salvar a Portaria",
        data.message || "Erro ao salvar Portaria.",
        ehErroCredito
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div
          className={`px-6 py-4 text-white flex items-center justify-between shrink-0 ${
            ehModo2024 ? "bg-amber-800" : "bg-blue-900"
          }`}
        >
          <div className="flex items-center gap-3">
            <DocumentTextIcon className="w-6 h-6 text-white/80" />
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                {ehModo2024
                  ? "PDAF • Marco Zero 2025 (Origem Anterior a 2025)"
                  : `PDAF • Exercício ${exercicio}`}
              </span>
              <h2 className="text-lg font-bold">
                {ehModo2024
                  ? portariaEdicao
                    ? "Editar Portaria / Emenda do Saldo de 2024"
                    : "Informar Portaria / Emenda do Saldo de 2024"
                  : portariaEdicao
                  ? "Editar Portaria"
                  : "Cadastrar Portaria de Recurso"}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onFechar}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
          {/* Aviso contextual quando estiver no modo exclusivo Saldo Reprogramado 2024 */}
          {ehModo2024 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-950 leading-relaxed">
              <strong>Saldo Oriundo de 2024:</strong> informe abaixo a{" "}
              <strong>Portaria Ordinária</strong> ou{" "}
              <strong>Emenda Parlamentar</strong> publicada{" "}
              <strong>antes de 01/01/2025</strong> e registre exatamente o valor
              remanescente de <strong>Custeio</strong> e/ou{" "}
              <strong>Capital</strong> existente em 31/12/2024.
            </div>
          )}

          {/* Seleção de Tipo: Ordinário vs Emenda */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { value: "ORDINARIO", label: "PDAF Ordinário" },
              { value: "EMENDA", label: "Emenda Parlamentar" },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTipo(opt.value)}
                className={`py-2.5 px-4 rounded-xl text-sm font-bold border transition cursor-pointer ${
                  tipo === opt.value
                    ? "bg-green-600 text-white border-green-600 shadow-sm"
                    : "bg-white text-blue-900 border-blue-300 hover:bg-blue-50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Número, Datas (Publicação + Crédito em Conta) e Rótulo */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nº / Ano da Portaria *
              </label>
              <input
                type="text"
                value={numeroPortaria}
                onChange={(e) => setNumeroPortaria(e.target.value)}
                placeholder={ehModo2024 ? "Ex.: 180/2024" : `Ex.: 122/${exercicio}`}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {ehModo2024 ? "Data da Portaria (< 2025) *" : "Data de Publicação"}
              </label>
              <input
                type="date"
                value={dataPortaria}
                max={ehModo2024 ? "2024-12-31" : `${exercicio}-12-31`}
                required={ehModo2024}
                onChange={(e) => setDataPortaria(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <label
                className={`block text-xs font-bold mb-1 ${
                  destacarCredito ? "text-amber-800" : "text-slate-700"
                }`}
              >
                Data do Crédito na Conta *
              </label>
              <input
                type="date"
                value={dataPagamentoCredito}
                min={dataPortaria || (ehModo2024 ? undefined : `${exercicio}-01-01`)}
                max={ehModo2024 ? "2024-12-31" : `${exercicio}-12-31`}
                required
                onChange={(e) => {
                  setDataPagamentoCredito(e.target.value);
                  setDestacarCredito(false);
                }}
                className={`w-full rounded-xl px-3 py-2 text-sm text-slate-900 focus:outline-none transition ${
                  destacarCredito
                    ? "border-2 border-amber-500 bg-amber-50/60 ring-2 ring-amber-200"
                    : "border border-slate-300 focus:border-blue-600"
                }`}
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Descrição Curta (Opcional)
              </label>
              <input
                type="text"
                value={tituloPortaria}
                onChange={(e) => setTituloPortaria(e.target.value)}
                placeholder="Automático: PORT Nº - Data"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Selo de liberação automática derivada da Data do Crédito na Conta */}
          <div
            className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs leading-relaxed ${
              creditoInfo
                ? "bg-emerald-50/70 border-emerald-200 text-emerald-950"
                : "bg-slate-50 border-slate-200 text-slate-600"
            }`}
          >
            <CalendarDaysIcon
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                creditoInfo ? "text-emerald-700" : "text-slate-400"
              }`}
            />
            {creditoInfo ? (
              ehModo2024 ? (
                <span>
                  Crédito em conta em <strong>{formatDataBR(creditoInfo.iso)}</strong>{" "}
                  → saldo disponível desde a abertura de 2025 (
                  <strong>1º Trimestre/2025</strong>).
                </span>
              ) : trimestreDerivado ? (
                <span>
                  Crédito em conta em <strong>{formatDataBR(creditoInfo.iso)}</strong>{" "}
                  → liberação automática no{" "}
                  <strong>
                    {trimestreDerivado}º Trimestre/{exercicio}
                  </strong>
                  . Despesas pagas antes desta data não poderão usar esta portaria.
                </span>
              ) : (
                <span className="text-rose-800 font-semibold">
                  A data informada não pertence ao Exercício {exercicio}.
                </span>
              )
            ) : (
              <span>
                Informe a <strong>Data do Crédito na Conta</strong>: o trimestre de
                liberação é calculado automaticamente e o sistema bloqueia despesas
                pagas antes do dinheiro estar disponível na conta da escola.
              </span>
            )}
          </div>

          {/* Valores Custeio e Capital */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5">
              <label className="block text-xs font-extrabold uppercase text-blue-900 mb-1">
                {ehModo2024
                  ? "Saldo Custeio Reprogramado de 2024 (R$)"
                  : "Crédito Custeio (R$)"}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={custeioStr}
                onChange={(e) => setCusteioStr(maskMoedaInput(e.target.value))}
                placeholder="0,00"
                className="w-full rounded-xl border border-blue-300 bg-white px-3 py-2 text-base font-extrabold text-right text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
              <label className="block text-xs font-extrabold uppercase text-emerald-900 mb-1">
                {ehModo2024
                  ? "Saldo Capital Reprogramado de 2024 (R$)"
                  : "Crédito Capital (R$)"}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={capitalStr}
                onChange={(e) => setCapitalStr(maskMoedaInput(e.target.value))}
                placeholder="0,00"
                className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-base font-extrabold text-right text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Campos Oficiais da 5ª Aba: EMENDA PARLAMENTAR */}
          {tipo === "EMENDA" && (
            <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-4 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-violet-800">
                Dados da Ficha de Emenda Parlamentar (Aba Específica SEEDF)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Deputado(a) Autor(a)
                  </label>
                  <input
                    type="text"
                    value={deputado}
                    onChange={(e) => setDeputado(e.target.value)}
                    placeholder="Nome do parlamentar"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Processo SEI de Liberação
                  </label>
                  <input
                    type="text"
                    value={processoSeiLiberacao}
                    onChange={(e) => setProcessoSeiLiberacao(e.target.value)}
                    placeholder={
                      ehModo2024
                        ? "Ex.: 00080-00012345/2024-00"
                        : `Ex.: 00080-00012345/${exercicio}-00`
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Destinação do Recurso (Ofício do Deputado)
                </label>
                <input
                  type="text"
                  value={destinacaoOficio}
                  onChange={(e) => setDestinacaoOficio(e.target.value)}
                  placeholder="Objeto descrito no ofício parlamentar"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>
          )}

          <div className="pt-3 flex items-center justify-between border-t border-slate-100">
            <span className="text-xs text-slate-600">
              {ehModo2024 ? "Saldo Reprogramado desta Portaria:" : "Total da Portaria:"}{" "}
              <strong className="text-slate-900 text-sm">
                {formatBRL(totalPortaria)}
              </strong>
            </span>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onFechar}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 shadow-sm cursor-pointer"
              >
                {salvando
                  ? "Salvando..."
                  : portariaEdicao
                  ? "Salvar Alterações"
                  : ehModo2024
                  ? "Vincular ao Saldo de 2024"
                  : "Cadastrar Portaria"}
              </button>
            </div>
          </div>
        </form>

        {/* Mini-Modal Prêmium de Alerta (substitui toasts/alertas de navegador) */}
        {alertaPremium && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
              <div className="px-5 py-4 bg-gradient-to-r from-amber-600 via-amber-500 to-orange-500 text-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                    <ShieldExclamationIcon className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <span className="block text-[10px] font-extrabold uppercase tracking-wider text-white/90">
                      Gestão Financeira PDAF
                    </span>
                    <h3 className="text-base font-extrabold leading-tight">
                      {alertaPremium.titulo}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAlertaPremium(null)}
                  className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                  title="Fechar"
                >
                  <XMarkIcon className="w-4 h-4 text-white" />
                </button>
              </div>
              <div className="p-5 space-y-4">
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {alertaPremium.mensagem}
                </p>
                <button
                  type="button"
                  onClick={() => setAlertaPremium(null)}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-extrabold text-white bg-amber-600 hover:bg-amber-700 shadow-sm transition cursor-pointer"
                >
                  Entendi
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
