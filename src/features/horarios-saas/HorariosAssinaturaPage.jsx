// src/features/horarios-saas/HorariosAssinaturaPage.jsx
// ============================================================================
// EDUCA HORÁRIOS — Painel de Assinatura Anual & Faturas Asaas (Direção Escolar)
// - Enquadramento automático por Faixa de Turmas (P, M, G, Rede)
// - Checkout Asaas Zero-Trust (PIX QR Code c/ polling automático 4s + Boleto FEBRABAN + Cartão)
// - Gerador 1-Clique de Proposta Comercial / Orçamento Oficial em PDF para Aprovação Institucional
// ============================================================================

import React, { useState, useEffect, useCallback, useRef } from "react";
import jsPDF from "jspdf";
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

export default function HorariosAssinaturaPage() {
  const [dados, setDados] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);
  const [planoEscolhido, setPlanoEscolhido] = useState("");
  const [sacadoNome, setSacadoNome] = useState("");
  const [sacadoDoc, setSacadoDoc] = useState("");
  const [sacadoEmail, setSacadoEmail] = useState("");
  const [emitindo, setEmitindo] = useState(false);

  // Modal Pagamento PIX / Boleto / Cartão
  const [modalFatura, setModalFatura] = useState(null);
  const [copiadoPix, setCopiadoPix] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const pollingRef = useRef(false);

  const carregarStatus = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/horarios-assinatura/status");
      setDados(data);
      if (data?.plano_recomendado?.codigo) {
        setPlanoEscolhido((prev) => prev || data.plano_recomendado.codigo);
      }
      if (data?.escola) {
        setSacadoNome((prev) => prev || data.escola.nome || "");
        setSacadoDoc((prev) => prev || data.escola.cnpj || "");
      }
    } catch (err) {
      setMsg({ tipo: "erro", texto: err?.response?.data?.message || "Erro ao carregar assinatura." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregarStatus();
  }, [carregarStatus]);

  // Polling automático de 4s enquanto o Modal PIX estiver aberto com fatura PENDENTE
  useEffect(() => {
    if (!modalFatura || modalFatura.status !== "PENDENTE") return;
    const timer = setInterval(async () => {
      if (pollingRef.current) return;
      pollingRef.current = true;
      try {
        const { data } = await api.post(
          `/api/horarios-assinatura/faturas/${modalFatura.id}/verificar-pagamento`
        );
        if (data?.pago) {
          setModalFatura((prev) => (prev ? { ...prev, status: "PAGO" } : null));
          setMsg({ tipo: "ok", texto: "✅ Pagamento confirmado! Sua Licença Anual está ativa." });
          window.dispatchEvent(new CustomEvent("horarios:assinatura-atualizada"));
          carregarStatus();
        }
      } catch {} finally {
        pollingRef.current = false;
      }
    }, 4500);
    return () => clearInterval(timer);
  }, [modalFatura, carregarStatus]);

  const handleEmitirCheckout = async (e) => {
    e.preventDefault();
    setMsg(null);
    setEmitindo(true);
    try {
      const { data } = await api.post("/api/horarios-assinatura/checkout", {
        plano_codigo: planoEscolhido,
        sacado_nome: sacadoNome,
        sacado_cpf_cnpj: sacadoDoc,
        sacado_email: sacadoEmail || undefined,
      });
      setModalFatura(data.fatura);
      carregarStatus();
    } catch (err) {
      setMsg({
        tipo: "erro",
        texto: err?.response?.data?.message || "Não foi possível gerar a cobrança.",
      });
    } finally {
      setEmitindo(false);
    }
  };

  const handleVerificarManual = async () => {
    if (!modalFatura) return;
    setVerificando(true);
    try {
      const { data } = await api.post(
        `/api/horarios-assinatura/faturas/${modalFatura.id}/verificar-pagamento`
      );
      if (data?.pago) {
        setModalFatura({ ...modalFatura, status: "PAGO" });
        setMsg({ tipo: "ok", texto: data.message });
        window.dispatchEvent(new CustomEvent("horarios:assinatura-atualizada"));
        carregarStatus();
      } else {
        setMsg({ tipo: "info", texto: data?.message || "Aguardando compensação bancária." });
      }
    } catch (err) {
      setMsg({ tipo: "erro", texto: err?.response?.data?.message || "Erro ao verificar pagamento." });
    } finally {
      setVerificando(false);
    }
  };

  const gerarPropostaPdfPublica = () => {
    const planos = dados?.precificacao?.planos || [];
    const plano = planos.find((p) => p.codigo === planoEscolhido) || dados?.plano_recomendado;
    if (!plano) return;

    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const hoje = new Date().toLocaleDateString("pt-BR");

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 32, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("EDUCA.MELHOR — PROPOSTA COMERCIAL OFICIAL", 15, 15);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text("Licenciamento Anual de Software Web de Geração e Gestão de Horários Escolares", 15, 23);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text(`Data de Emissão: ${hoje}   |   Validade da Proposta: 30 dias`, 15, 44);

    doc.setFontSize(12);
    doc.text("1. UNIDADE ESCOLAR / CONTRATANTE", 15, 56);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    doc.text(`Instituição / Contratante: ${sacadoNome || dados?.escola?.nome || "—"}`, 15, 64);
    doc.text(`CNPJ / CPF: ${sacadoDoc || dados?.escola?.cnpj || "A informar na emissão"}`, 15, 71);
    doc.text(`Município / UF: ${dados?.escola?.cidade || "—"} / ${dados?.escola?.estado || "—"}`, 15, 78);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("2. OBJETO E ESPECIFICAÇÃO TÉCNICA DA LICENÇA ANUAL", 15, 92);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    const linhasObjeto = doc.splitTextToSize(
      `Licença de uso anual (12 meses) em nuvem do sistema Educa Horários (${plano.nome_plano}, capacidade de até ${plano.max_turmas} turmas ativas), incluindo motor automatizado de alocação com minimização de janelas docentes, diagnóstico matemático pré-geração, controle inter-turnos, gestão de salas/ambientes, cofre de cenários, substituição docente e exportação ilimitada de quadros oficiais em PDF Vetorial A4 e Excel.`,
      180
    );
    doc.text(linhasObjeto, 15, 100);

    const descPctProposta = Math.min(
      Math.max(Number(dados?.assinatura?.desconto_percentual_custom || 0), 0),
      99.5
    );
    const valorLiquidoProposta = Math.max(
      5,
      Number((Number(plano.valor_anual || 0) * (1 - descPctProposta / 100)).toFixed(2))
    );

    doc.setFillColor(241, 245, 249);
    doc.roundedRect(15, 126, 180, 26, 3, 3, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(
      descPctProposta > 0
        ? `INVESTIMENTO TOTAL ANUAL (12 MESES): ${formatBRL(valorLiquidoProposta)} (Desconto Especial -${descPctProposta}%)`
        : `INVESTIMENTO TOTAL ANUAL (12 MESES): ${formatBRL(plano.valor_anual)}`,
      20,
      138
    );
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text("Formas de Pagamento: PIX Instantâneo, Cartão de Crédito/Corporativo ou Boleto Bancário Registrado FEBRABAN.", 20, 146);

    doc.setFontSize(9.5);
    doc.text(
      "Condições Comerciais: Liberação imediata de 100% dos recursos, publicação oficial e exportações ilimitadas após confirmação bancária, com comprovante oficial de quitação.",
      15,
      165,
      { maxWidth: 180 }
    );

    doc.save(`Proposta_Educa_Horarios_${(dados?.escola?.apelido || "Escola").replace(/\s+/g, "_")}.pdf`);
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500 font-semibold">Carregando dados da assinatura…</div>;
  }

  const planos = dados?.precificacao?.planos || [];
  const qtdTurmas = Number(dados?.qtd_turmas_ativas || 0);
  const liberado = Boolean(dados?.liberado_publicar_exportar);
  const descontoCustomPct = Math.min(
    Math.max(Number(dados?.assinatura?.desconto_percentual_custom || 0), 0),
    99.5
  );

  return (
    <div className="p-6 bg-slate-50 min-h-screen">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Cabeçalho de Status */}
        <div
          className={`p-6 rounded-3xl text-white shadow-lg flex flex-wrap items-center justify-between gap-4 ${
            liberado
              ? "bg-gradient-to-r from-emerald-800 to-teal-700"
              : "bg-gradient-to-r from-indigo-900 via-blue-900 to-purple-900"
          }`}
        >
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">
              {liberado ? "✅ LICENÇA ANUAL ATIVA" : "🔒 MODO AVALIAÇÃO (TRIAL GRATUITO)"}
            </span>
            <h1 className="text-2xl font-extrabold mt-1">
              {dados?.escola?.nome || "Unidade Escolar"}
            </h1>
            <p className="text-xs text-white/85 mt-1">
              Turmas cadastradas: <strong>{qtdTurmas}</strong> •{" "}
              {liberado
                ? `Cobertura vigente até ${formatDataBR(dados?.assinatura?.cobertura_fim || dados?.assinatura?.cortesia_ate)}`
                : "Ative sua Licença Anual para liberar Publicação Oficial, PDFs Vetoriais sem marca d'água e Excel."}
            </p>
          </div>

          <button
            type="button"
            onClick={gerarPropostaPdfPublica}
            className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white font-bold text-xs transition cursor-pointer"
          >
            📄 Baixar Proposta Comercial / Orçamento PDF
          </button>
        </div>

        {msg && (
          <div
            className={`p-4 rounded-2xl border text-sm font-semibold ${
              msg.tipo === "erro"
                ? "bg-red-50 border-red-200 text-red-700"
                : msg.tipo === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-blue-50 border-blue-200 text-blue-800"
            }`}
          >
            {msg.texto}
          </div>
        )}

        {/* Seleção de Faixa + Checkout */}
        <form onSubmit={handleEmitirCheckout} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-slate-900">
              Escolha o Porte da Licença Anual (12 Meses)
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {descontoCustomPct > 0 && (
                <span className="text-xs font-extrabold text-emerald-800 bg-emerald-100 border border-emerald-300 px-3 py-1 rounded-full">
                  🏷️ CONDIÇÃO ESPECIAL LIBERADA: -{descontoCustomPct}% OFF
                </span>
              )}
              <span className="text-xs font-extrabold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full">
                {dados?.precificacao?.lote_fundador_badge || "SAFRA 2027"}
              </span>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {planos.map((p) => {
              const bloqueadoPorPorte = qtdTurmas > p.max_turmas;
              const selecionado = planoEscolhido === p.codigo;
              const valorExibido =
                descontoCustomPct > 0
                  ? Math.max(5, Number((Number(p.valor_anual || 0) * (1 - descontoCustomPct / 100)).toFixed(2)))
                  : Number(p.valor_anual || 0);
              const riscadoExibido =
                descontoCustomPct > 0 ? Number(p.valor_anual || 0) : Number(p.valor_ancora || 0);
              return (
                <button
                  key={p.codigo}
                  type="button"
                  disabled={bloqueadoPorPorte}
                  onClick={() => setPlanoEscolhido(p.codigo)}
                  className={`p-4 rounded-2xl border text-left transition flex flex-col justify-between ${
                    bloqueadoPorPorte
                      ? "bg-slate-100 border-slate-200 opacity-45 cursor-not-allowed"
                      : selecionado
                      ? "bg-indigo-50 border-2 border-indigo-600 shadow-md cursor-pointer"
                      : "bg-white border-slate-200 hover:border-indigo-300 cursor-pointer"
                  }`}
                >
                  <div>
                    <div className="text-xs font-extrabold text-indigo-700 uppercase">
                      Até {p.max_turmas} turmas
                    </div>
                    <div className="font-bold text-sm text-slate-900 mt-0.5">{p.nome_plano}</div>
                  </div>
                  <div className="mt-4">
                    {riscadoExibido > valorExibido && (
                      <div className="text-xs text-slate-400 line-through">
                        {formatBRL(riscadoExibido)}
                      </div>
                    )}
                    <div className="text-xl font-extrabold text-emerald-700">
                      {formatBRL(valorExibido)}
                      <span className="text-xs font-normal text-slate-500">/ano</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                Nome / Razão Social do Contratante *
              </label>
              <input
                type="text"
                required
                value={sacadoNome}
                onChange={(e) => setSacadoNome(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                CNPJ ou CPF Pagador *
              </label>
              <input
                type="text"
                required
                placeholder="14 ou 11 dígitos"
                value={sacadoDoc}
                onChange={(e) => setSacadoDoc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                E-mail para Nota Fiscal / Recibo
              </label>
              <input
                type="email"
                placeholder="financeiro@escola.com.br"
                value={sacadoEmail}
                onChange={(e) => setSacadoEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={emitindo}
              className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-extrabold text-sm shadow-lg cursor-pointer disabled:opacity-50"
            >
              {emitindo
                ? "Emitindo cobrança Asaas..."
                : liberado
                ? "Emitir Renovação Anual (PIX / Boleto / Cartão)"
                : "🔓 Emitir Cobrança e Liberar Licença Anual Agora"}
            </button>
          </div>
        </form>

        {/* Histórico de Faturas */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
          <h3 className="text-base font-extrabold text-slate-900">Histórico de Faturas da Escola</h3>
          {(dados?.faturas || []).length === 0 ? (
            <p className="text-xs text-slate-400 italic">Nenhuma fatura emitida até o momento.</p>
          ) : (
            <div className="space-y-2">
              {dados.faturas.map((f) => (
                <div
                  key={f.id}
                  className="p-3.5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm text-slate-900">
                      Fatura #{f.id} — {f.nome_plano}
                    </div>
                    <div className="text-xs text-slate-500">
                      Vencimento: {formatDataBR(f.data_vencimento)} • Valor: <strong>{formatBRL(f.valor_total)}</strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                        f.status === "PAGO"
                          ? "bg-emerald-100 text-emerald-800"
                          : f.status === "PENDENTE"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {f.status}
                    </span>
                    {f.status === "PENDENTE" && (
                      <button
                        type="button"
                        onClick={() => setModalFatura(f)}
                        className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white font-bold text-xs cursor-pointer"
                      >
                        Pagar PIX / Boleto / Cartão
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal PIX QR Code + Boleto FEBRABAN + Link Fatura Asaas (Cartão) */}
      {modalFatura && (
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalFatura(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Fatura #{modalFatura.id} — {formatBRL(modalFatura.valor_total)}
                </h3>
                <p className="text-xs text-slate-500">{modalFatura.nome_plano}</p>
              </div>
              <button
                type="button"
                onClick={() => setModalFatura(null)}
                className="text-slate-400 hover:text-slate-700 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            {modalFatura.status === "PAGO" ? (
              <div className="py-8 text-center space-y-2">
                <div className="text-4xl">🎉</div>
                <div className="text-lg font-extrabold text-emerald-700">
                  Licença Anual Confirmada e Liberada!
                </div>
                <p className="text-xs text-slate-600">
                  Você já pode publicar grades oficialmente e exportar PDFs vetoriais e planilhas Excel ilimitadas.
                </p>
              </div>
            ) : (
              <>
                {modalFatura.pix_qrcode_base64 && (
                  <div className="text-center space-y-2 bg-slate-50 p-4 rounded-2xl border">
                    <div className="text-xs font-extrabold text-emerald-700 uppercase">
                      ⚡ PIX Instantâneo (Liberação Automática em Segundos)
                    </div>
                    <img
                      src={`data:image/png;base64,${modalFatura.pix_qrcode_base64}`}
                      alt="QR Code PIX"
                      className="w-44 h-44 mx-auto rounded-xl border bg-white p-2"
                    />
                    {modalFatura.pix_copia_cola && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(modalFatura.pix_copia_cola);
                          setCopiadoPix(true);
                        }}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
                      >
                        {copiadoPix ? "✓ Código PIX Copiado!" : "📋 Copiar PIX Copia e Cola"}
                      </button>
                    )}
                  </div>
                )}

                {modalFatura.boleto_linha_digitavel && (
                  <div className="p-3 rounded-xl bg-slate-50 border text-xs space-y-1">
                    <div className="font-bold text-slate-700">Linha Digitável (Boleto FEBRABAN):</div>
                    <div className="font-mono text-[11px] break-all text-slate-800">
                      {modalFatura.boleto_linha_digitavel}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 justify-between pt-2">
                  {modalFatura.invoice_url && (
                    <a
                      href={modalFatura.invoice_url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2.5 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 font-bold text-xs"
                    >
                      💳 Pagar com Cartão ou Abrir Boleto PDF ↗
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={verificando}
                    onClick={handleVerificarManual}
                    className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white font-bold text-xs cursor-pointer"
                  >
                    {verificando ? "Verificando..." : "🔄 Já paguei — Verificar Agora"}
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
