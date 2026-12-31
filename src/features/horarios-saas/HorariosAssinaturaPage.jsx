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
import { instalarInterceptorAntiRateioHorarios } from "./horariosAntiAbuseGuard";
import { garantirPortalModalProtecaoHorarios } from "./ModalProtecaoLicencaHorarios";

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
  const [nomeOficialEscola, setNomeOficialEscola] = useState("");
  const [codigoInep, setCodigoInep] = useState("");
  const [sacadoNome, setSacadoNome] = useState("");
  const [sacadoDoc, setSacadoDoc] = useState("");
  const [sacadoEmail, setSacadoEmail] = useState("");
  const [emitindo, setEmitindo] = useState(false);

  useEffect(() => {
    instalarInterceptorAntiRateioHorarios(api);
    garantirPortalModalProtecaoHorarios();
  }, []);

  // Modal Pagamento PIX / Boleto / Cartão
  const [modalFatura, setModalFatura] = useState(null);
  const [copiadoPix, setCopiadoPix] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [cancelandoId, setCancelandoId] = useState(null);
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
        const nomeLic =
          data?.assinatura?.nome_oficial_licenciado || data.escola.nome || "";
        const docLic =
          data?.assinatura?.cnpj_licenciado || data.escola.cnpj || "";
        const inepLic =
          data?.assinatura?.codigo_inep_licenciado || data.escola.codigo_inep || "";
        setNomeOficialEscola((prev) => prev || nomeLic);
        setCodigoInep((prev) => prev || inepLic);
        setSacadoNome((prev) => prev || nomeLic);
        setSacadoDoc((prev) => prev || docLic);
      }
      if (data?.diretor_email) {
        setSacadoEmail((prev) => prev || data.diretor_email || "");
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
        nome_oficial_escola: nomeOficialEscola,
        codigo_inep: codigoInep || undefined,
        sacado_nome: sacadoNome || nomeOficialEscola,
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

  const handleCancelarFatura = async (fat) => {
    if (!window.confirm(`Cancelar a Fatura #${fat.id} (${formatBRL(fat.valor_total)}) em aberto?`)) {
      return;
    }
    setCancelandoId(fat.id);
    try {
      const { data } = await api.post(`/api/horarios-assinatura/faturas/${fat.id}/cancelar`);
      setMsg({ tipo: "ok", texto: data?.message || `Fatura #${fat.id} cancelada.` });
      if (modalFatura?.id === fat.id) setModalFatura(null);
      carregarStatus();
    } catch (err) {
      setMsg({
        tipo: "erro",
        texto: err?.response?.data?.message || "Não foi possível cancelar a fatura.",
      });
    } finally {
      setCancelandoId(null);
    }
  };

  const gerarPropostaPdfPublica = () => {
    const planos = dados?.precificacao?.planos || [];
    const plano = planos.find((p) => p.codigo === planoEscolhido) || dados?.plano_recomendado;
    if (!plano) return;

    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const hojeDate = new Date();
    const validadeDate = new Date(Date.now() + 30 * 86_400_000);
    const hoje = hojeDate.toLocaleDateString("pt-BR");
    const validadeAte = validadeDate.toLocaleDateString("pt-BR");
    const numProposta = `EH-${hojeDate.getFullYear()}-${String(dados?.escola?.id || 1).padStart(4, "0")}`;

    const nomeContratante = sacadoNome || dados?.escola?.nome || "Instituição de Ensino";
    const docContratante = sacadoDoc || dados?.escola?.cnpj || "A informar na emissão da fatura";
    const cidadeUf = `${dados?.escola?.cidade || "Brasília"} / ${dados?.escola?.estado || "DF"}`;
    const qtdTurmasAtivas = Number(dados?.qtd_turmas_ativas || 0);

    const descPctProposta = Math.min(
      Math.max(Number(dados?.assinatura?.desconto_percentual_custom || 0), 0),
      99.5
    );
    const valorAncora = Number(plano.valor_ancora || plano.valor_anual || 0);
    const valorSafra = Number(plano.valor_anual || 0);
    const valorLiquidoProposta =
      descPctProposta > 0
        ? Math.max(5, Number((valorSafra * (1 - descPctProposta / 100)).toFixed(2)))
        : valorSafra;
    const economiaTotal = Math.max(0, Number((valorAncora - valorLiquidoProposta).toFixed(2)));
    const descontoAdicionalValor = Math.max(0, Number((valorSafra - valorLiquidoProposta).toFixed(2)));

    // ── CABEÇALHO CORPORATIVO (0..36mm) ──
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 35, "F");
    doc.setFillColor(245, 158, 11);
    doc.rect(0, 35, 210, 1.8, "F");

    doc.setTextColor(251, 191, 36);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text("EDUCA HORÁRIOS • BY EDUCA.MELHOR TECNOLOGIA EDUCACIONAL", 15, 11);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(15.5);
    doc.text("PROPOSTA COMERCIAL E ORÇAMENTO OFICIAL", 15, 19.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.setTextColor(203, 213, 225);
    doc.text("Licenciamento Anual em Nuvem (100% Web) — Geração Inteligente de Grades Escolares", 15, 26.5);

    // Caixa de protocolo à direita no cabeçalho
    doc.setFillColor(30, 41, 59);
    doc.roundedRect(147, 7, 48, 22, 2, 2, "F");
    doc.setTextColor(251, 191, 36);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(`PROPOSTA: ${numProposta}`, 151, 13);
    doc.setTextColor(241, 245, 249);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.text(`Emissão: ${hoje}`, 151, 19);
    doc.text(`Validade: ${validadeAte} (30d)`, 151, 24.5);

    // ── BLOCOS 1 & 2 LADO A LADO: CONTRATANTE vs FORNECEDORA (y = 43..79mm) ──
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(15, 43, 88, 36, 2.5, 2.5, "FD");
    doc.roundedRect(107, 43, 88, 36, 2.5, 2.5, "FD");

    doc.setTextColor(30, 58, 138);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("1. UNIDADE ESCOLAR / CONTRATANTE", 19, 49.5);
    doc.text("2. EMPRESA FORNECEDORA (CONTRATADA)", 111, 49.5);

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.2);
    doc.text(doc.splitTextToSize(nomeContratante, 80)[0] || "—", 19, 56);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`CNPJ / CPF: ${docContratante}`, 19, 62);
    doc.text(`Município / UF: ${cidadeUf}`, 19, 67.5);
    doc.text(
      `Porte Identificado: ${qtdTurmasAtivas > 0 ? `${qtdTurmasAtivas} turmas cadastradas` : `Até ${plano.max_turmas} turmas`}`,
      19,
      73
    );

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.2);
    doc.text("Educa.Melhor — Divisão Educa Horários", 111, 56);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text("Portal Oficial: sistemaeducamelhor.com.br/horarios", 111, 62);
    doc.text("Central Comercial (Brasília/DF): (61) 99935-1166", 111, 67.5);
    doc.text("Faturamento: Comprovante Oficial + Nota Fiscal (NFS-e)", 111, 73);

    // ── SEÇÃO 3: OBJETO E ENTREGÁVEIS DE 365 DIAS (y = 86..155mm) ──
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text("3. OBJETO E ESCOPO TÉCNICO DA LICENÇA ANUAL (365 DIAS)", 15, 87);

    const tituloPlanoLimpo = String(plano.nome_plano || "Licença Anual").replace(/\s*\([^)]*\)\s*$/, "").trim();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.2);
    doc.setTextColor(51, 65, 85);
    const linhasObjeto = doc.splitTextToSize(
      `Fornecimento de licença anual (12 meses corridos) do sistema em nuvem Educa Horários — modalidade ${tituloPlanoLimpo}, com capacidade para operação de até ${plano.max_turmas} turmas ativas por ano letivo, sem necessidade de instalação local em computadores Windows, contemplando integralmente:`,
      180
    );
    doc.text(linhasObjeto, 15, 93.5);

    const entregaveis = [
      "Gerações e Recálculos Ilimitados por 12 Meses: cobre montagem inicial, virada semestral e ajustes o ano inteiro.",
      "Diagnóstico Inteligente Anti-Travamento: identifica na hora choques de restrições e aplica correções em 1 clique.",
      "Otimizador de Qualidade Docente: elimina janelas ociosas, protege aulas duplas do recreio e concentra folgas.",
      "Suporte Completo à Realidade Escolar: turnos Anual, Semestral e Integral, Polos de Eletivas, Salas e descanso 11h.",
      "Cofre de Cenários A/B/C e Substituição Docente: compare 3 grades e substitua professores afastados em 1 clique.",
      "Impressão Oficial Vetorial A4 e Excel: Mosaico Compacto (8 ou 10/folha), Canhoto de Assinatura, Mural e Salas.",
    ];

    let yItem = 108;
    for (const item of entregaveis) {
      doc.setFillColor(236, 253, 245);
      doc.circle(17.5, yItem - 1.2, 1.5, "F");
      doc.setTextColor(5, 150, 105);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.text("v", 16.8, yItem - 0.4);

      const [tituloIt, restoIt] = item.split(":");
      doc.setTextColor(15, 23, 42);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.7);
      const rotuloNegrito = `${tituloIt}:`;
      doc.text(rotuloNegrito, 21, yItem);
      const wTit = doc.getTextWidth(rotuloNegrito) + 1.6;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(51, 65, 85);
      doc.text(String(restoIt || "").trim(), 21 + wTit, yItem);
      yItem += 7.2;
    }

    // ── SEÇÃO 4: DEMONSTRATIVO FINANCEIRO DE/POR (y = 156..213mm) ──
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text("4. DEMONSTRATIVO DE INVESTIMENTO ANUAL (PAGAMENTO ÚNICO • SEM MENSALIDADES)", 15, 158);

    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(15, 162, 180, 49, 3, 3, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Plano Enquadrado: ${plano.nome_plano} (Cobertura integral por 365 dias)`, 20, 169.5);

    doc.text("Valor de Tabela Oficial (Referência Anual):", 20, 176.5);
    doc.text(formatBRL(valorAncora), 190, 176.5, { align: "right" });

    doc.text("Condição Especial de Lançamento — Safra Ano Letivo 2027:", 20, 183);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(formatBRL(valorSafra), 190, 183, { align: "right" });

    if (descPctProposta > 0) {
      doc.setFont("helvetica", "bold");
      doc.setTextColor(5, 150, 105);
      doc.text(`Bonificação / Desconto Comercial Concedido (-${descPctProposta}%):`, 20, 189.5);
      doc.text(`- ${formatBRL(descontoAdicionalValor)}`, 190, 189.5, { align: "right" });
    } else if (economiaTotal > 0) {
      doc.setFont("helvetica", "bold");
      doc.setTextColor(5, 150, 105);
      doc.text("Economia Direta na Adesão Safra 2027:", 20, 189.5);
      doc.text(`- ${formatBRL(economiaTotal)}`, 190, 189.5, { align: "right" });
    }

    // Faixa de Total Líquido Destacada
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(19, 193.5, 172, 14, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text("INVESTIMENTO TOTAL ANUAL LÍQUIDO (12 MESES):", 23, 202.2);
    doc.setTextColor(52, 211, 153);
    doc.setFontSize(12.5);
    doc.text(`${formatBRL(valorLiquidoProposta)} / ano`, 187, 202.3, { align: "right" });

    doc.setTextColor(51, 65, 85);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.6);
    doc.text(
      "Meios de Liquidação: PIX Instantâneo (desbloqueio automático em segundos), Cartão de Crédito ou Boleto Registrado FEBRABAN.",
      15,
      217.5
    );

    // ── SEÇÃO 5: CONDIÇÕES DE ATIVAÇÃO E QUADRO DE APROVAÇÃO INTERNA (y = 224..274mm) ──
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text("5. ATIVAÇÃO IMEDIATA E APROVAÇÃO DA DIREÇÃO / MANTENEDORA", 15, 226);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.6);
    doc.setTextColor(71, 85, 105);
    const linhasAtiv = doc.splitTextToSize(
      "Implantação imediata: todos os horários, turmas e professores já estruturados no período de avaliação permanecem 100% preservados. Após a confirmação bancária no painel oficial da escola (Assinatura & Faturas), o sistema remove instantaneamente os bloqueios de visualização e libera todas as exportações oficiais em PDF A4 e planilha Excel.",
      180
    );
    doc.text(linhasAtiv, 15, 232);

    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(15, 245, 180, 29, 2.5, 2.5, "S");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(30, 58, 138);
    doc.text("DESPACHO INTERNO DE AUTORIZAÇÃO (OPCIONAL — USO INTERNO DA INSTITUIÇÃO)", 19, 251);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(51, 65, 85);
    doc.text("[   ] Autorizado via PIX Instantâneo      [   ] Autorizado via Boleto FEBRABAN      [   ] Autorizado via Cartão", 19, 258);
    doc.text("Data: ____/____/202___", 19, 268.5);
    doc.line(78, 268.5, 188, 268.5);
    doc.setFontSize(7.8);
    doc.text("Assinatura / Visto — Direção ou Financeiro da Instituição", 102, 272.2);

    // ── RODAPÉ INSTITUCIONAL (y = 282..292mm) ──
    doc.setDrawColor(226, 232, 240);
    doc.line(15, 282, 195, 282);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "Educa Horários • by Educa.Melhor Tecnologia Educacional • Brasília/DF • https://sistemaeducamelhor.com.br/horarios • WhatsApp (61) 99935-1166",
      105,
      287.5,
      { align: "center" }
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

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold uppercase text-indigo-900">
                🏛️ Identidade Institucional da Licença (Impressa Oficialmente nos PDFs e Excel)
              </div>
              {Boolean(Number(dados?.assinatura?.identidade_institucional_travada)) && (
                <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  🔒 Identidade Institucional Consolidada
                </span>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  Nome Oficial da Escola (Cabeçalho/Rodapé A4) *
                </label>
                <input
                  type="text"
                  required
                  readOnly={Boolean(Number(dados?.assinatura?.identidade_institucional_travada))}
                  placeholder="Ex.: Colégio São Lucas / CEF 04 de Planaltina"
                  value={nomeOficialEscola}
                  onChange={(e) => setNomeOficialEscola(e.target.value)}
                  className={`w-full px-3 py-2 rounded-xl border text-sm font-semibold ${
                    Boolean(Number(dados?.assinatura?.identidade_institucional_travada))
                      ? "bg-slate-100 border-slate-200 text-slate-600 cursor-not-allowed"
                      : "border-slate-300 text-slate-900"
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  Código INEP da Escola (8 dígitos MEC){" "}
                  {String(sacadoDoc || "").replace(/\D/g, "").length === 11 ? "*" : "(Opcional c/ CNPJ)"}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  required={String(sacadoDoc || "").replace(/\D/g, "").length === 11}
                  readOnly={Boolean(
                    Number(dados?.assinatura?.identidade_institucional_travada) &&
                      dados?.assinatura?.codigo_inep_licenciado
                  )}
                  placeholder="Ex.: 53001234"
                  value={codigoInep}
                  onChange={(e) => setCodigoInep(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  className={`w-full px-3 py-2 rounded-xl border text-sm ${
                    Boolean(
                      Number(dados?.assinatura?.identidade_institucional_travada) &&
                        dados?.assinatura?.codigo_inep_licenciado
                    )
                      ? "bg-slate-100 border-slate-200 text-slate-600 cursor-not-allowed"
                      : "border-slate-300 text-slate-900"
                  }`}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  Nome / Razão Social do Pagador *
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
                  CNPJ da Escola ou CPF Pagador *
                </label>
                <input
                  type="text"
                  required
                  placeholder="14 dígitos (CNPJ) ou 11 (CPF)"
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

            <p className="text-[11px] text-slate-500">
              Conformidade Institucional: cada licença anual é nominal e vinculada exclusivamente à unidade escolar contratante (máximo de 3 computadores autorizados da equipe gestora). Todos os PDFs e planilhas Excel saem timbrados com a identificação oficial da instituição.
            </p>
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

        {/* Conformidade Institucional & Computadores Autorizados */}
        {liberado && dados?.protecao_licenca && (
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-slate-900">
                🛡️ Proteção da Licença Institucional &amp; Computadores Vinculados
              </h3>
              <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-slate-100 text-slate-700">
                💻 {(dados.protecao_licenca.dispositivos_autorizados || []).length} /{" "}
                {dados.protecao_licenca.limite_dispositivos || 3} Computadores Autorizados
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-extrabold text-slate-700 uppercase text-[11px]">
                  Estações de Trabalho da Direção/Coordenação
                </div>
                {(dados.protecao_licenca.dispositivos_autorizados || []).length === 0 ? (
                  <p className="text-slate-500">
                    Os computadores da equipe serão registrados automaticamente na 1ª impressão oficial.
                  </p>
                ) : (
                  (dados.protecao_licenca.dispositivos_autorizados || []).map((d) => (
                    <div key={d.id} className="text-slate-700">
                      <strong>#{d.ordem}</strong> • {d.apelido} ({d.ip_mascarado || "—"}) • {d.ultimo_acesso}
                    </div>
                  ))
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-extrabold text-slate-700 uppercase text-[11px]">
                  Turnos Consolidados (Chancela de Autenticidade)
                </div>
                {(dados.protecao_licenca.turnos_selados || []).length === 0 ? (
                  <p className="text-slate-500">
                    Nenhum turno selado ainda. O selo institucional é ativado no 1º PDF ou Excel exportado.
                  </p>
                ) : (
                  (dados.protecao_licenca.turnos_selados || []).map((t) => (
                    <div key={`${t.ano_letivo}-${t.turno}`} className="text-slate-700">
                      <strong>{String(t.turno).toUpperCase()} ({t.ano_letivo}):</strong> {t.qtd_turmas_base} turmas •{" "}
                      <span className="font-mono text-[11px] text-indigo-700 font-bold">
                        #{t.codigo_autenticidade}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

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
                      <>
                        <button
                          type="button"
                          onClick={() => setModalFatura(f)}
                          className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer"
                        >
                          Pagar PIX / Boleto / Cartão
                        </button>
                        <button
                          type="button"
                          disabled={cancelandoId === f.id}
                          onClick={() => handleCancelarFatura(f)}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          {cancelandoId === f.id ? "Cancelando..." : "Cancelar"}
                        </button>
                      </>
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
