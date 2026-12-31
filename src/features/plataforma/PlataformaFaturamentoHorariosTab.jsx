// src/features/plataforma/PlataformaFaturamentoHorariosTab.jsx
// ============================================================================
// EDUCA.MELHOR — Radar Comercial B2B & Assinaturas Anuais Educa Horários (CEO)
// - KPIs de ARR, Receita Caixa, Pagantes, Trial 7d, Leads Quentes e Trials Expirados
// - Radar de Conversão: Contato Direto do Diretor (WhatsApp + E-mail), Termômetro
//   de Uso (Cadastrou → Setup Feito → Grade Gerada), Prazo dos 7 dias e Ações 1-Clique
// - Abordagem Consultiva no WhatsApp contextualizada por estágio do funil
// - Cupom de Fechamento PIX (% customizado por escola), +3d Trial Blindado e Cortesia
// ============================================================================

import React, { useState, useEffect, useCallback, useMemo } from "react";
import api from "../../services/api";
import CleanIntInput from "../../components/ui/CleanIntInput";

function formatBRL(v) {
  return Number(v || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function normalizarTelefoneE164BR(raw) {
  const digitos = String(raw || "").replace(/\D/g, "");
  if (!digitos) return "";
  if (digitos.startsWith("55") && digitos.length >= 12 && digitos.length <= 13) {
    return digitos;
  }
  if (digitos.length === 10 || digitos.length === 11) {
    return `55${digitos}`;
  }
  return digitos.length >= 10 ? `55${digitos}` : "";
}

function formatarTelefoneBR(raw) {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  if (d.length === 11) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  if (d.length === 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return raw || "Não informado";
}

function flexaoGeneroEscola(nomeRaw) {
  const limpo = String(nomeRaw || "").trim();
  if (!limpo) return { art: "a", de: "da", nome: "sua escola" };
  const ehMasculino = /^(col[eé]gio|centro|instituto|liceu|cef|ced|cem|cemi|cep|jardim|complexo|grupo)\b/i.test(
    limpo
  );
  return {
    art: ehMasculino ? "o" : "a",
    de: ehMasculino ? "do" : "da",
    nome: limpo,
  };
}

function montarLinkWhatsAppLead(esc) {
  const e164 = normalizarTelefoneE164BR(esc.diretor_telefone);
  if (!e164) return null;

  const primeiroNome = String(esc.diretor_nome || "")
    .trim()
    .split(/\s+/)[0] || "Gestor(a)";
  const { art, de, nome: nomeEscola } = flexaoGeneroEscola(esc.nome || esc.apelido);
  const qtdTurmas = Number(esc.qtd_turmas || 0);
  const qtdAulas = Number(esc.qtd_aulas_alocadas || 0);
  const descPct = Number(esc.desconto_percentual_custom || 0);
  const trialExpirado = Boolean(Number(esc.trial_expirado));
  const temFaturaPendente = Number(esc.faturas_pendentes || 0) > 0;
  const isAtiva = esc.status_assinatura === "ATIVA" || Boolean(Number(esc.cortesia_ceo));

  let mensagem = "";

  if (isAtiva) {
    mensagem = `Olá, ${primeiroNome}! Tudo bem? Aqui é da direção do Educa Horários em Brasília. A Licença Anual ${de} ${nomeEscola} já está 100% ativa! Caso precise de qualquer apoio em ajustes finos de janelas, eletivas ou impressões A4 da secretaria, estamos à disposição por aqui.`;
  } else if (temFaturaPendente) {
    if (descPct > 0) {
      mensagem = `Olá, ${primeiroNome}! Tudo bem? Aqui é da direção do Educa Horários em Brasília. Vi que ${art} ${nomeEscola} iniciou a emissão da Licença Anual e já liberei uma condição especial de -${descPct}% no painel de vocês! Basta clicar em Emitir Cobrança em Assinatura & Faturas para gerar o valor atualizado com desconto (a cobrança anterior é cancelada automaticamente). Posso te ajudar em algo agora?`;
    } else {
      mensagem = `Olá, ${primeiroNome}! Tudo bem? Aqui é da equipe do Educa Horários em Brasília. Vi que ${art} ${nomeEscola} já emitiu a cobrança da Licença Anual. Ficou alguma dúvida na Proposta Comercial ou no pagamento para já liberarmos todas as impressões oficiais A4 e Excel ${de} ${nomeEscola}?`;
    }
  } else if (trialExpirado) {
    mensagem = `Olá, ${primeiroNome}! Tudo bem? Aqui é da direção do Educa Horários (Brasília/DF). Vi que o período de avaliação ${de} ${nomeEscola} encerrou. Quer que eu reabra seu acesso por mais 3 dias ou te envie uma condição especial de lançamento para fecharmos o horário de 2027?`;
  } else if (qtdAulas > 0) {
    const trechoDesconto =
      descPct > 0
        ? ` Já deixei inclusive uma condição especial de -${descPct}% liberada no painel de vocês.`
        : "";
    mensagem = `Olá, ${primeiroNome}! Tudo bem? Aqui é da direção do Educa Horários em Brasília. Vi que ${art} ${nomeEscola} já gerou a grade de ${qtdTurmas || "suas"} turmas no sistema! Ficou alguma dúvida em janelas de professores ou eletivas, ou posso te ajudar a ativar a Licença Anual para desbloquear todas as turmas e os PDFs oficiais A4?${trechoDesconto}`;
  } else if (qtdTurmas > 0) {
    mensagem = `Olá, ${primeiroNome}! Tudo bem? Aqui é da equipe do Educa Horários (Brasília/DF). Vi que você já estruturou ${qtdTurmas} turmas ${de} ${nomeEscola} no nosso sistema! Quer uma ajuda rápida de 5 minutos para rodar o gerador em 100% sem janelas?`;
  } else {
    mensagem = `Olá, ${primeiroNome}! Tudo bem? Aqui é da equipe do Educa Horários em Brasília. Vi que você criou o ambiente gratuito ${de} ${nomeEscola}. Quer ajuda rápida de 5 minutos para montar as turmas no Setup Rápido (mesmo sem CPF dos professores) e já ver o horário 100% pronto na tela?`;
  }

  return `https://wa.me/${e164}?text=${encodeURIComponent(mensagem)}`;
}

export default function PlataformaFaturamentoHorariosTab() {
  const [dados, setDados] = useState(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);
  const [busca, setBusca] = useState("");
  const [filtroRadar, setFiltroRadar] = useState("TODOS"); // TODOS | QUENTES | TRIAL_ATIVO | TRIAL_EXPIRADO | FATURA_PENDENTE | PAGANTES
  const [modalPlanos, setModalPlanos] = useState(false);
  const [planosEdit, setPlanosEdit] = useState([]);
  const [badgeEdit, setBadgeEdit] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [verFeedFunil, setVerFeedFunil] = useState(false);
  const [mostrarGeradorVip, setMostrarGeradorVip] = useState(false);
  const [vipForm, setVipForm] = useState({
    escola: "",
    gestor: "",
    turmas: 24,
    origem: "particular",
    telefone: "",
    roteiro: "particular_diretor",
  });

  const notificar = useCallback((texto, tipo = "ok") => {
    setMsg({ tipo, texto });
    setTimeout(() => setMsg(null), 6500);
  }, []);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/plataforma/faturamento/horarios-resumo");
      setDados(data);
    } catch (err) {
      notificar(
        err?.response?.data?.message || "Erro ao carregar radar comercial e assinaturas de horários.",
        "erro"
      );
    } finally {
      setLoading(false);
    }
  }, [notificar]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const abrirModalPlanos = () => {
    setPlanosEdit((dados?.precificacao?.planos || []).map((p) => ({ ...p })));
    setBadgeEdit(dados?.precificacao?.lote_fundador_badge || "SAFRA 2027 • CONDIÇÃO DE LANÇAMENTO");
    setModalPlanos(true);
  };

  const salvarPlanos = async (e) => {
    e.preventDefault();
    setSalvando(true);
    try {
      const { data } = await api.put("/api/plataforma/faturamento/horarios-planos", {
        lote_fundador_ativo: true,
        lote_fundador_badge: badgeEdit,
        planos: planosEdit,
      });
      notificar(data?.message || "Planos atualizados!");
      setModalPlanos(false);
      carregar();
    } catch (err) {
      notificar(err?.response?.data?.message || "Erro ao salvar planos.", "erro");
    } finally {
      setSalvando(false);
    }
  };

  const aplicarDescontoFechamento = async (esc) => {
    const atual = Number(esc.desconto_percentual_custom || 0);
    const entrada = window.prompt(
      `Desconto comercial de fechamento para "${esc.nome}" (0 a 99.5%).\n\n` +
        `Porte sugerido: ${esc.plano_sugerido_nome} (${formatBRL(esc.valor_sugerido_anual)}/ano).\n` +
        `• Digite 0 para remover desconto;\n` +
        `• Ex.: 10 para conceder 10% OFF no PIX/Checkout da escola;\n` +
        `• Ex.: 99.5 para teste real de homologação PIX no piso bancário Asaas (R$ 5,00):`,
      String(atual || 10)
    );
    if (entrada === null) return;
    const pct = Number(String(entrada).replace(",", ".").trim());
    if (Number.isNaN(pct) || pct < 0 || pct > 99.5) {
      notificar("Informe um número válido entre 0 e 99,5.", "erro");
      return;
    }
    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/horarios-escolas/${esc.escola_id}/desconto`,
        { desconto_percentual: pct }
      );
      notificar(data?.message || "Desconto atualizado!");
      carregar();
    } catch (err) {
      notificar(err?.response?.data?.message || "Erro ao aplicar desconto.", "erro");
    }
  };

  const estenderTrialBlindado = async (esc) => {
    if (
      !window.confirm(
        `Prorrogar por +3 dias a Degustação Blindada de "${esc.nome}"?\n\n` +
          `(O diretor poderá continuar gerando e testando a grade, mantendo 100% do bloqueio de PDFs oficiais e Excel até pagar).`
      )
    ) {
      return;
    }
    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/horarios-escolas/${esc.escola_id}/estender-trial`,
        { dias: 3 }
      );
      notificar(data?.message || "Prazo de teste prorrogado por +3 dias!");
      carregar();
    } catch (err) {
      notificar(err?.response?.data?.message || "Erro ao prorrogar prazo de teste.", "erro");
    }
  };

  const toggleCortesia = async (esc) => {
    const ativar = !Number(esc.cortesia_ceo);
    const motivo = window.prompt(
      ativar ? `Motivo da cortesia integral para ${esc.nome}:` : `Confirmar remoção da cortesia de ${esc.nome}?`,
      "Parceria Institucional CEO"
    );
    if (motivo === null) return;
    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/horarios-escolas/${esc.escola_id}/cortesia`,
        { ativo: ativar, motivo }
      );
      notificar(data?.message || "Cortesia atualizada.");
      carregar();
    } catch (err) {
      notificar(err?.response?.data?.message || "Erro ao alterar cortesia.", "erro");
    }
  };

  const promoverParaErp = async (esc) => {
    if (
      !window.confirm(
        `Promover "${esc.nome}" do modo HORÁRIOS ISOLADO para o ERP COMPLETO (sistemaeducamelhor.com.br)?\n\nTodas as turmas, disciplinas, professores e grades já serão mantidas!`
      )
    ) {
      return;
    }
    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/horarios-escolas/${esc.escola_id}/upgrade-erp`
      );
      notificar(data?.message || "Upgrade concluído!");
      carregar();
    } catch (err) {
      notificar(err?.response?.data?.message || "Erro no upgrade.", "erro");
    }
  };

  const liberarReestruturacaoDna = async (esc) => {
    const motivoPed = esc?.anti_rateio?.ultimo_motivo_reestruturacao;
    const resetarPcs = window.confirm(
      `🛡️ LIBERAR REESTRUTURAÇÃO ESTRUTURAL DE "${esc.nome}"?\n\n` +
        (motivoPed ? `Motivo enviado pela escola: "${motivoPed}"\n\n` : "") +
        `• Permite que a escola exclua/adicione turmas além da margem automática de 20%/25%;\n` +
        `• Na próxima exportação de PDF/Excel, o novo DNA do turno será resselado automaticamente!\n\n` +
        `Clique em OK para prosseguir.`
    );
    if (!resetarPcs) return;

    const limparDispositivos = window.confirm(
      `Deseja TAMBÉM resetar os computadores vinculados (${esc?.anti_rateio?.dispositivos_ativos || 0}/3) desta escola? (Clique em Cancelar para manter os computadores atuais e liberar apenas as turmas)`
    );

    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/horarios-escolas/${esc.escola_id}/liberar-reestruturacao`,
        { resetar_dispositivos: limparDispositivos }
      );
      notificar(data?.message || "Reestruturação liberada com sucesso!");
      carregar();
    } catch (err) {
      notificar(err?.response?.data?.message || "Erro ao liberar reestruturação.", "erro");
    }
  };

  const zerarBaseTeste = async (esc) => {
    if (
      !window.confirm(
        `🧹 ZERAR 100% DA BASE DE "${esc.nome}" NO BANCO DE DADOS?\n\n` +
          `• Apaga TODAS as turmas, professores/vagas, vínculos, disciplinas, etapas, modulações, configurações de turno e grades geradas;\n` +
          `• Mantém o login do gestor (${esc.diretor_email || "ativo"}) intacto e restaura o Trial virgem de 7 dias para iniciar os testes 100% do zero.`
      )
    ) {
      return;
    }
    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/horarios-escolas/${esc.escola_id}/zerar-base`,
        { modo: "ZERAR_ESTRUTURA" }
      );
      notificar(data?.message || "Base da escola zerada com sucesso!");
      carregar();
    } catch (err) {
      notificar(err?.response?.data?.message || "Erro ao zerar base da escola.", "erro");
    }
  };

  const confirmarBaixaFatura = async (fat) => {
    const motivo = window.prompt(`Informe o comprovante/motivo para baixar manualmente a Fatura #${fat.id}:`);
    if (!motivo || motivo.trim().length < 5) return;
    try {
      const { data } = await api.post(
        `/api/plataforma/faturamento/horarios-faturas/${fat.id}/confirmar-baixa`,
        { motivo }
      );
      notificar(data?.message || "Fatura baixada!");
      carregar();
    } catch (err) {
      notificar(err?.response?.data?.message || "Erro na baixa manual.", "erro");
    }
  };

  const copiarTexto = (texto, rotulo = "Copiado") => {
    if (!texto) return;
    navigator.clipboard?.writeText(String(texto)).then(() => {
      notificar(`${rotulo}: ${texto}`);
    });
  };

  const todasEscolas = useMemo(() => dados?.escolas || [], [dados]);

  const contadoresFiltro = useMemo(() => {
    const c = {
      TODOS: todasEscolas.length,
      QUENTES: 0,
      TRIAL_ATIVO: 0,
      TRIAL_EXPIRADO: 0,
      FATURA_PENDENTE: 0,
      PAGANTES: 0,
    };
    for (const e of todasEscolas) {
      const isCortesia = Boolean(Number(e.cortesia_ceo));
      const isAtiva = e.status_assinatura === "ATIVA" || isCortesia;
      const isExpirado = Boolean(Number(e.trial_expirado));
      const temFaturaPend = Number(e.faturas_pendentes || 0) > 0;
      const gerouGrade = Number(e.qtd_aulas_alocadas || 0) > 0;

      if (isAtiva) {
        c.PAGANTES++;
      } else {
        if (gerouGrade || temFaturaPend) c.QUENTES++;
        if (isExpirado) c.TRIAL_EXPIRADO++;
        else c.TRIAL_ATIVO++;
      }
      if (temFaturaPend) c.FATURA_PENDENTE++;
    }
    return c;
  }, [todasEscolas]);

  const escolasFiltradas = useMemo(() => {
    const termo = String(busca || "").trim().toLowerCase();
    return todasEscolas.filter((e) => {
      const isCortesia = Boolean(Number(e.cortesia_ceo));
      const isAtiva = e.status_assinatura === "ATIVA" || isCortesia;
      const isExpirado = Boolean(Number(e.trial_expirado));
      const temFaturaPend = Number(e.faturas_pendentes || 0) > 0;
      const gerouGrade = Number(e.qtd_aulas_alocadas || 0) > 0;

      if (filtroRadar === "QUENTES" && (isAtiva || (!gerouGrade && !temFaturaPend))) return false;
      if (filtroRadar === "TRIAL_ATIVO" && (isAtiva || isExpirado)) return false;
      if (filtroRadar === "TRIAL_EXPIRADO" && (isAtiva || !isExpirado)) return false;
      if (filtroRadar === "FATURA_PENDENTE" && !temFaturaPend) return false;
      if (filtroRadar === "PAGANTES" && !isAtiva) return false;

      if (!termo) return true;
      const alvo = [
        e.nome,
        e.apelido,
        e.cnpj,
        e.cidade,
        e.estado,
        e.diretor_nome,
        e.diretor_email,
        e.diretor_telefone,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return alvo.includes(termo);
    });
  }, [todasEscolas, filtroRadar, busca]);

  const linkVipGerado = useMemo(() => {
    const params = new URLSearchParams();
    if (String(vipForm.escola || "").trim()) params.set("escola", String(vipForm.escola).trim());
    if (String(vipForm.gestor || "").trim()) params.set("gestor", String(vipForm.gestor).trim());
    const t = Math.max(4, Math.min(200, Number(vipForm.turmas || 24)));
    params.set("turmas", String(t));
    params.set("origem", vipForm.origem === "publica" ? "publica" : "particular");
    params.set("utm_source", "whatsapp_vip");
    return `https://sistemaeducamelhor.com.br/horarios?${params.toString()}`;
  }, [vipForm]);

  const textoOutboundGerado = useMemo(() => {
    const nomeGestor = String(vipForm.gestor || "").trim().split(/\s+/)[0];
    const saudacao = nomeGestor ? `Olá, ${nomeGestor}! Tudo bem?` : "Olá! Tudo bem?";
    const escTxt = String(vipForm.escola || "").trim();
    const flex = flexaoGeneroEscola(escTxt);
    const refEscola = escTxt ? `${flex.de} ${flex.nome}` : "da sua escola";
    const t = Math.max(4, Math.min(200, Number(vipForm.turmas || 24)));

    if (vipForm.roteiro === "particular_coordenador") {
      return (
        `${saudacao} Sei que janeiro é o mês mais tenso para fechar a grade horária sem janelas e sem choques de professores.\n\n` +
        `Preparamos uma simulação 100% Web do Educa Horários configurada para o porte ${refEscola} (~${t} turmas): você monta e testa a grade de 2027 em 2 minutos direto no navegador (até sem CPF docente), sem instalar nada no Windows e sem compromisso financeiro.\n\n` +
        `Veja o vídeo de 2 min e teste gratuitamente aqui:\n${linkVipGerado}`
      );
    }
    if (vipForm.roteiro === "publica_institucional") {
      return (
        `${saudacao} Compartilhando uma plataforma 100% Web desenvolvida aqui em Brasília que está ajudando gestores e coordenadores a fechar 100% do horário de 2027 em poucos minutos, zerando janelas e já gerando o Mosaico A4 (10 professores/folha), Quadro Mural e Excel colorido.\n\n` +
        `Deixei o ambiente gratuito pré-ajustado para o porte ${refEscola} (~${t} turmas), caso a coordenação queira testar sem instalar nada no Windows:\n${linkVipGerado}`
      );
    }
    if (vipForm.roteiro === "followup_48h") {
      return (
        `${saudacao} Passando rápido para saber se vocês já começaram a fechar o horário de 2027 ${refEscola}.\n\n` +
        `Se quiserem fazer um teste real de 5 minutos com as restrições dos professores de vocês (sem nenhum compromisso), o ambiente gratuito já está pronto neste link:\n${linkVipGerado}`
      );
    }
    // default: particular_diretor
    return (
      `${saudacao} Aqui é da equipe do Educa Horários em Brasília/DF.\n\n` +
      `Enquanto os programas antigos instalados no Windows travam em 96% e cobram mais de R$ 3.500/ano, criamos uma plataforma 100% Web que fecha 100% da grade em segundos, elimina janelas docentes e entrega Mosaico A4 (10 por folha) + Excel colorido por menos de um terço desse custo.\n\n` +
      `Preparei uma vitrine e ambiente gratuito de teste para o porte ${refEscola} (~${t} turmas) — assista ao vídeo de 2 min:\n${linkVipGerado}`
    );
  }, [vipForm, linkVipGerado]);

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-500 font-semibold">
        Carregando Radar Comercial &amp; Assinaturas do Educa Horários…
      </div>
    );
  }

  const kpis = dados?.kpis || {};
  const planos = dados?.precificacao?.planos || [];
  const gwAsaas = dados?.gateway_asaas || {};
  const funilAcessos = dados?.funil_acessos || {};
  const ultimosEventosFunil = Array.isArray(funilAcessos.ultimos_eventos)
    ? funilAcessos.ultimos_eventos
    : [];

  const rotuloEventoFunil = (ev) => {
    switch (ev) {
      case "VIEW_LANDING":
        return { txt: "👀 Abriu /horarios", cls: "bg-slate-100 text-slate-800 border-slate-300" };
      case "CLICK_CTA_CADASTRO":
        return { txt: "⚡ Clicou Criar Conta", cls: "bg-indigo-100 text-indigo-800 border-indigo-300" };
      case "CLICK_WHATSAPP":
        return { txt: "💬 Clicou WhatsApp", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" };
      case "CLICK_VIDEO_DEMO":
        return { txt: "🎬 Assistiu Vídeo Demo", cls: "bg-rose-100 text-rose-900 border-rose-300" };
      case "SOLICITOU_OTP":
        return { txt: "📩 Solicitou Código E-mail", cls: "bg-blue-100 text-blue-800 border-blue-300" };
      case "CONFIRMOU_TRIAL":
        return { txt: "🚨 Iniciou Trial Grátis", cls: "bg-amber-100 text-amber-900 border-amber-300" };
      case "EMITIU_CHECKOUT":
        return { txt: "💳 Emitiu PIX/Fatura", cls: "bg-purple-100 text-purple-800 border-purple-300" };
      case "PAGAMENTO_CONFIRMADO":
        return { txt: "💰 Pagamento Liquidado", cls: "bg-emerald-600 text-white border-emerald-700" };
      default:
        return { txt: ev, cls: "bg-slate-100 text-slate-700 border-slate-200" };
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho Executivo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-extrabold text-slate-900">
              Radar Comercial de Leads &amp; Assinaturas — Educa Horários
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                gwAsaas.configurado
                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                  : "bg-rose-50 text-rose-800 border-rose-300"
              }`}
            >
              {gwAsaas.configurado
                ? `🟢 Asaas ${String(gwAsaas.ambiente || "production").toUpperCase()} Conectado${
                    gwAsaas.webhook_token_configurado ? " • Webhook OK" : ""
                  }`
                : "🔴 Gateway Asaas Não Configurado"}
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-0.5">
            Monitore em tempo real quem abriu o link <strong>/horarios</strong>, quem iniciou teste grátis, quem já rodou o gerador e quem pagou via PIX.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMostrarGeradorVip((v) => !v)}
            className={`px-3.5 py-2.5 rounded-xl border text-xs font-extrabold shadow-sm cursor-pointer transition ${
              mostrarGeradorVip
                ? "bg-amber-400 text-slate-950 border-amber-500"
                : "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700"
            }`}
          >
            🎯 {mostrarGeradorVip ? "Fechar Gerador VIP" : "Gerar Convite VIP (Prospecção DF)"}
          </button>
          <button
            type="button"
            onClick={carregar}
            className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-extrabold shadow-sm cursor-pointer"
          >
            🔄 Atualizar Radar
          </button>
          <button
            type="button"
            onClick={abrirModalPlanos}
            className="px-4 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold shadow-sm cursor-pointer"
          >
            ⚙️ Editar Faixas Anuais de Preço
          </button>
        </div>
      </div>

      {/* Gerador 1-Clique de Convites VIP & Scripts Outbound Brasília/DF */}
      {mostrarGeradorVip && (
        <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-5 rounded-2xl border border-amber-400/40 shadow-lg space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                🎯 Máquina de Prospecção Ativa Brasília/DF • Links VIP Rastreados
              </span>
              <h3 className="text-sm sm:text-base font-extrabold text-white">
                Gere o link personalizado da escola-alvo e monitore na hora quando o diretor abrir ou assistir ao vídeo
              </h3>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="lg:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-300 mb-1">
                Nome da Escola Alvo
              </label>
              <input
                type="text"
                placeholder="Ex: Colégio Biângulo / Colégio Visão"
                value={vipForm.escola}
                onChange={(e) => setVipForm({ ...vipForm, escola: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-white text-xs outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-300 mb-1">
                Nome do Gestor (Opcional)
              </label>
              <input
                type="text"
                placeholder="Ex: Carlos / Profa. Ana"
                value={vipForm.gestor}
                onChange={(e) => setVipForm({ ...vipForm, gestor: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-white text-xs outline-none focus:border-amber-400"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-300 mb-1">
                Turmas Estimadas &amp; Rede
              </label>
              <div className="flex gap-1.5">
                <CleanIntInput
                  min={4}
                  max={200}
                  fallback={24}
                  value={vipForm.turmas}
                  onChange={(val) => setVipForm({ ...vipForm, turmas: val })}
                  className="w-20 px-2.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-white text-xs text-center font-bold outline-none focus:border-amber-400"
                />
                <select
                  value={vipForm.origem}
                  onChange={(e) =>
                    setVipForm({
                      ...vipForm,
                      origem: e.target.value,
                      roteiro:
                        e.target.value === "publica" ? "publica_institucional" : "particular_diretor",
                    })
                  }
                  className="flex-1 px-2 py-2 rounded-xl bg-slate-950 border border-white/15 text-white text-xs font-bold outline-none focus:border-amber-400"
                >
                  <option value="particular">Particular</option>
                  <option value="publica">Pública</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-300 mb-1">
                WhatsApp Alvo (Opcional)
              </label>
              <input
                type="text"
                placeholder="(61) 99999-0000"
                value={vipForm.telefone}
                onChange={(e) => setVipForm({ ...vipForm, telefone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-white text-xs outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: "particular_diretor", rot: "1. Particular (Diretor / Mantenedor)" },
              { id: "particular_coordenador", rot: "2. Coordenador Pedagógico (Quem monta)" },
              { id: "publica_institucional", rot: "3. Rede Pública DF (Institucional Blindado)" },
              { id: "followup_48h", rot: "4. Follow-up Rápido (48h)" },
            ].map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setVipForm({ ...vipForm, roteiro: r.id })}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold border cursor-pointer transition ${
                  vipForm.roteiro === r.id
                    ? "bg-amber-400 text-slate-950 border-amber-300"
                    : "bg-white/5 text-slate-300 border-white/15 hover:bg-white/10"
                }`}
              >
                {r.rot}
              </button>
            ))}
          </div>

          <div className="bg-slate-950/90 border border-white/10 rounded-xl p-3 space-y-2">
            <div className="text-[11px] font-mono text-emerald-300 break-all">
              {linkVipGerado}
            </div>
            <pre className="text-xs text-slate-200 whitespace-pre-wrap font-sans leading-relaxed border-t border-white/10 pt-2">
              {textoOutboundGerado}
            </pre>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => copiarTexto(linkVipGerado, "Link VIP copiado")}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-extrabold cursor-pointer"
            >
              🔗 Copiar Só o Link VIP
            </button>
            <button
              type="button"
              onClick={() => copiarTexto(textoOutboundGerado, "Mensagem completa copiada")}
              className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow cursor-pointer"
            >
              📋 Copiar Mensagem + Link VIP
            </button>
            {normalizarTelefoneE164BR(vipForm.telefone) && (
              <a
                href={`https://wa.me/${normalizarTelefoneE164BR(vipForm.telefone)}?text=${encodeURIComponent(
                  textoOutboundGerado
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 text-xs font-extrabold shadow"
              >
                💬 Abrir Conversa no WhatsApp
              </a>
            )}
          </div>
        </div>
      )}

      {/* Telemetria em Tempo Real de Acessos ao Link /horarios */}
      <div className="bg-slate-900 text-white p-4 rounded-2xl border border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              📡 Telemetria ao Vivo do Link /horarios &amp; Funil de Entrada
            </span>
          </div>
          <button
            type="button"
            onClick={() => setVerFeedFunil((v) => !v)}
            className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-slate-200 cursor-pointer"
          >
            {verFeedFunil
              ? "Ocultar log ao vivo"
              : `Ver últimos acessos e cliques (${ultimosEventosFunil.length})`}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2">
            <div className="text-[10px] text-slate-400 uppercase font-bold">Acessos /horarios Hoje</div>
            <div className="text-lg font-extrabold text-white mt-0.5">{funilAcessos.acessos_hoje || 0}</div>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2">
            <div className="text-[10px] text-slate-400 uppercase font-bold">Acessos (7 dias)</div>
            <div className="text-lg font-extrabold text-slate-200 mt-0.5">{funilAcessos.acessos_7d || 0}</div>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2">
            <div className="text-[10px] text-indigo-300 uppercase font-bold">Cliques Criar Conta (7d)</div>
            <div className="text-lg font-extrabold text-indigo-200 mt-0.5">{funilAcessos.cliques_cta_7d || 0}</div>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2">
            <div className="text-[10px] text-emerald-300 uppercase font-bold">Cliques WhatsApp (7d)</div>
            <div className="text-lg font-extrabold text-emerald-300 mt-0.5">{funilAcessos.cliques_whatsapp_7d || 0}</div>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2">
            <div className="text-[10px] text-amber-300 uppercase font-bold">OTPs Solicitados (7d)</div>
            <div className="text-lg font-extrabold text-amber-200 mt-0.5">{funilAcessos.otp_solicitados_7d || 0}</div>
          </div>
        </div>

        {verFeedFunil && (
          <div className="border-t border-white/10 pt-3 space-y-1.5 max-h-56 overflow-y-auto">
            {ultimosEventosFunil.length === 0 ? (
              <div className="text-xs text-slate-400 italic">
                Nenhum evento registrado ainda após a ativação da telemetria. Abra sistemaeducamelhor.com.br/horarios para testar!
              </div>
            ) : (
              ultimosEventosFunil.map((ev) => {
                const badge = rotuloEventoFunil(ev.evento);
                return (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white/[0.04] px-3 py-1.5 rounded-lg border border-white/5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-slate-400">{ev.horario}</span>
                      <span className={`px-2 py-0.5 rounded-md font-extrabold border text-[10px] ${badge.cls}`}>
                        {badge.txt}
                      </span>
                      {ev.detalhe && <span className="text-slate-200 font-semibold">{ev.detalhe}</span>}
                    </div>
                    <div className="text-slate-400 text-[10px] flex items-center gap-2">
                      {ev.origem_canal && <span>Origem: {ev.origem_canal}</span>}
                      {ev.dispositivo && <span>• {ev.dispositivo}</span>}
                      {ev.ip_mascarado && <span>• IP {ev.ip_mascarado}</span>}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-bold ${
            msg.tipo === "erro"
              ? "bg-red-50 border-red-200 text-red-700"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {msg.texto}
        </div>
      )}

      {/* 6 KPIs Executivos e de Funil */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500 uppercase">ARR Ativo</div>
          <div className="text-xl font-extrabold text-emerald-700 mt-1">{formatBRL(kpis.arr_ativo)}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Caixa Liquidado</div>
          <div className="text-xl font-extrabold text-slate-900 mt-1">{formatBRL(kpis.receita_liquidada)}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Escolas Pagantes</div>
          <div className="text-xl font-extrabold text-indigo-700 mt-1">{kpis.escolas_pagantes || 0}</div>
        </div>
        <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200 shadow-sm">
          <div className="text-[11px] font-extrabold text-amber-800 uppercase">🔥 Leads Quentes</div>
          <div className="text-xl font-extrabold text-amber-700 mt-1">{kpis.leads_quentes || 0}</div>
          <div className="text-[10px] text-amber-700/80">Já geraram grade / fatura</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Em Trial Ativo (7d)</div>
          <div className="text-xl font-extrabold text-blue-700 mt-1">{kpis.escolas_trial || 0}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Trials Expirados</div>
          <div className="text-xl font-extrabold text-rose-600 mt-1">{kpis.trials_expirados || 0}</div>
        </div>
      </div>

      {/* Faixas Vigentes */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {planos.map((p) => (
          <div key={p.codigo} className="bg-white p-4 rounded-2xl border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-extrabold text-indigo-600 uppercase">
                {p.min_turmas} a {p.max_turmas} turmas
              </div>
              <div className="font-bold text-xs text-slate-900 mt-0.5">{p.nome_plano}</div>
            </div>
            <div className="text-right">
              {Number(p.valor_ancora) > Number(p.valor_anual) && (
                <div className="text-[10px] text-slate-400 line-through">
                  {formatBRL(p.valor_ancora)}
                </div>
              )}
              <div className="text-base font-extrabold text-emerald-700">
                {formatBRL(p.valor_anual)}
                <span className="text-[10px] font-normal text-slate-500">/ano</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* RADAR COMERCIAL DE ESCOLAS & LEADS */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="font-extrabold text-base text-slate-900">
              Radar de Conversão Escolar ({escolasFiltradas.length} de {todasEscolas.length})
            </h3>
            <p className="text-xs text-slate-500">
              Dica comercial: aborde leads que acabaram de gerar grade em até 15 minutos — a taxa de fechamento triplica enquanto o diretor está com o horário aberto.
            </p>
          </div>
          <input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="🔍 Buscar escola, diretor, WhatsApp, e-mail ou cidade..."
            className="w-full lg:w-80 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:border-indigo-600 outline-none"
          />
        </div>

        {/* Pílulas de Filtro Rápido */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "TODOS", label: `Todos (${contadoresFiltro.TODOS})` },
            { id: "QUENTES", label: `🔥 Quentes • Geraram Grade (${contadoresFiltro.QUENTES})` },
            { id: "TRIAL_ATIVO", label: `⏳ Em Trial 7d (${contadoresFiltro.TRIAL_ATIVO})` },
            { id: "TRIAL_EXPIRADO", label: `⌛ Trial Expirado (${contadoresFiltro.TRIAL_EXPIRADO})` },
            { id: "FATURA_PENDENTE", label: `💳 Fatura Pendente (${contadoresFiltro.FATURA_PENDENTE})` },
            { id: "PAGANTES", label: `✅ Pagantes / Cortesia (${contadoresFiltro.PAGANTES})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltroRadar(f.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                filtroRadar === f.id
                  ? "bg-indigo-700 text-white border-indigo-700 shadow-sm"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {escolasFiltradas.length === 0 ? (
          <p className="text-xs text-slate-400 italic py-6 text-center">
            Nenhuma escola encontrada para o filtro selecionado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[980px]">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <th className="p-3 text-left">Escola &amp; Rede</th>
                  <th className="p-3 text-left">Gestor (Contato Direto)</th>
                  <th className="p-3 text-center">Termômetro de Uso</th>
                  <th className="p-3 text-center">Porte &amp; Janela Trial</th>
                  <th className="p-3 text-right">Ações Comerciais (1 Clique)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {escolasFiltradas.map((esc) => {
                  const linkWhats = montarLinkWhatsAppLead(esc);
                  const isCortesia = Boolean(Number(esc.cortesia_ceo));
                  const isPagante = esc.status_assinatura === "ATIVA" && !isCortesia;
                  const isExpirado = Boolean(Number(esc.trial_expirado));
                  const descPct = Number(esc.desconto_percentual_custom || 0);
                  const qtdAulas = Number(esc.qtd_aulas_alocadas || 0);
                  const qtdTurmas = Number(esc.qtd_turmas || 0);
                  const qtdProfs = Number(esc.qtd_professores || 0);
                  const diasRest = esc.dias_restantes_trial;

                  return (
                    <tr key={esc.escola_id} className="hover:bg-slate-50/80 transition">
                      {/* 1. Escola & Rede */}
                      <td className="p-3 align-top">
                        <div className="font-extrabold text-slate-900">{esc.nome}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                              String(esc.origem).toLowerCase() === "publica"
                                ? "bg-sky-100 text-sky-800"
                                : "bg-indigo-100 text-indigo-800"
                            }`}
                          >
                            {esc.origem || "particular"}
                          </span>
                          <span className="text-[11px] text-slate-600 font-semibold">
                            {esc.cidade || "—"}/{esc.estado || "DF"}
                          </span>
                        </div>
                        {esc.criado_em && (
                          <div className="text-[10px] text-slate-400 mt-1">
                            Cadastro: {esc.criado_em}
                          </div>
                        )}
                      </td>

                      {/* 2. Gestor (Nome + WhatsApp + E-mail) */}
                      <td className="p-3 align-top space-y-1">
                        <div className="font-bold text-slate-900">
                          {esc.diretor_nome || "Gestor não identificado"}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-700">
                          <span>📱 {formatarTelefoneBR(esc.diretor_telefone)}</span>
                          {esc.diretor_telefone && (
                            <button
                              type="button"
                              onClick={() => copiarTexto(esc.diretor_telefone, "Telefone copiado")}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold cursor-pointer"
                            >
                              Copiar
                            </button>
                          )}
                        </div>
                        {esc.diretor_email && (
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <span className="truncate max-w-[190px]">{esc.diretor_email}</span>
                            <button
                              type="button"
                              onClick={() => copiarTexto(esc.diretor_email, "E-mail copiado")}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold cursor-pointer"
                            >
                              Copiar
                            </button>
                          </div>
                        )}
                      </td>

                      {/* 3. Termômetro de Uso no Produto */}
                      <td className="p-3 align-top text-center space-y-1">
                        {qtdAulas > 0 ? (
                          <span className="inline-block px-2.5 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 font-extrabold text-[10px]">
                            🔥 GRADE GERADA ({qtdAulas} aulas)
                          </span>
                        ) : qtdTurmas > 0 ? (
                          <span className="inline-block px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 font-extrabold text-[10px]">
                            ⚙️ SETUP FEITO
                          </span>
                        ) : (
                          <span className="inline-block px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-bold text-[10px]">
                            🆕 SÓ CADASTROU
                          </span>
                        )}
                        <div className="text-[11px] text-slate-600 font-semibold">
                          <strong>{qtdTurmas}</strong> turmas • <strong>{qtdProfs}</strong> profs
                        </div>
                        {Number(esc.faturas_pendentes || 0) > 0 && (
                          <div className="text-[10px] font-extrabold text-indigo-700">
                            💳 Emitiu Fatura / Checkout
                          </div>
                        )}
                        {esc.anti_rateio && (esc.anti_rateio.turnos_selados > 0 || esc.anti_rateio.dispositivos_ativos > 0) && (
                          <div className="text-[10px] font-bold text-slate-500">
                            🛡️ {esc.anti_rateio.turnos_selados} turno(s) • 💻 {esc.anti_rateio.dispositivos_ativos}/3 PCs
                          </div>
                        )}
                        {esc.anti_rateio?.alertas_rateio > 0 && (
                          <div
                            title={esc.anti_rateio.ultimo_alerta_detalhe || "Tentativa de abuso/rateio detectada"}
                            className="inline-block px-2 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-800 text-[10px] font-extrabold"
                          >
                            🚨 Alerta Anti-Rateio ({esc.anti_rateio.alertas_rateio})
                          </div>
                        )}
                        {esc.anti_rateio?.tem_pedido_reestruturacao && (
                          <div
                            title={esc.anti_rateio.ultimo_motivo_reestruturacao || ""}
                            className="inline-block px-2 py-0.5 rounded bg-amber-100 border border-amber-400 text-amber-900 text-[10px] font-extrabold"
                          >
                            🔔 Pediu Reestruturação
                          </div>
                        )}
                      </td>

                      {/* 4. Porte, Preço Sugerido & Janela Trial */}
                      <td className="p-3 align-top text-center space-y-1">
                        <div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-extrabold text-[10px] ${
                              isCortesia
                                ? "bg-purple-100 text-purple-800"
                                : isPagante
                                ? "bg-emerald-100 text-emerald-800"
                                : isExpirado
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {isCortesia
                              ? "CORTESIA CEO"
                              : isPagante
                              ? "LICENÇA ATIVA"
                              : isExpirado
                              ? "TRIAL EXPIRADO"
                              : esc.status_assinatura}
                          </span>
                        </div>

                        <div className="text-[11px] font-bold text-slate-800">
                          {esc.plano_sugerido_codigo} •{" "}
                          {descPct > 0 ? (
                            <>
                              <span className="line-through text-slate-400 mr-1">
                                {formatBRL(esc.valor_sugerido_anual)}
                              </span>
                              <span className="text-emerald-700 font-extrabold">
                                {formatBRL(esc.valor_liquido_sugerido)}
                              </span>
                            </>
                          ) : (
                            <span className="text-emerald-700 font-extrabold">
                              {formatBRL(esc.valor_sugerido_anual)}
                            </span>
                          )}
                        </div>

                        {descPct > 0 && (
                          <div>
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                              🏷️ Cupom CEO: -{descPct}%
                            </span>
                          </div>
                        )}

                        {!isCortesia && !isPagante && diasRest !== null && diasRest !== undefined && (
                          <div
                            className={`text-[10px] font-extrabold ${
                              isExpirado || Number(diasRest) <= 1 ? "text-rose-600" : "text-slate-500"
                            }`}
                          >
                            {isExpirado
                              ? "⌛ Expirou (bloqueado)"
                              : Number(diasRest) === 0
                              ? "🚨 Vence hoje!"
                              : `⏳ Faltam ${diasRest} dia(s)`}
                          </div>
                        )}
                      </td>

                      {/* 5. Ações Comerciais 1-Clique */}
                      <td className="p-3 align-top text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {linkWhats ? (
                            <a
                              href={linkWhats}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] shadow-sm transition"
                            >
                              💬 Abordar WhatsApp
                            </a>
                          ) : (
                            <span
                              title="Escola sem telefone cadastrado"
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-400 font-bold text-[11px]"
                            >
                              Sem WhatsApp
                            </span>
                          )}

                          {!isPagante && !isCortesia && (
                            <>
                              <button
                                type="button"
                                onClick={() => aplicarDescontoFechamento(esc)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-extrabold text-[11px] cursor-pointer"
                              >
                                🏷️ {descPct > 0 ? `-${descPct}%` : "Desconto %"}
                              </button>
                              <button
                                type="button"
                                onClick={() => estenderTrialBlindado(esc)}
                                className="px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 font-bold text-[11px] cursor-pointer"
                              >
                                +3d Trial
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            onClick={() => toggleCortesia(esc)}
                            className="px-2.5 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-800 font-bold text-[11px] cursor-pointer"
                          >
                            {isCortesia ? "Tirar Cortesia" : "Cortesia"}
                          </button>

                          {esc.modo_contratacao === "HORARIOS_STANDALONE" && (
                            <>
                              <button
                                type="button"
                                onClick={() => promoverParaErp(esc)}
                                className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold text-[11px] cursor-pointer"
                              >
                                Upgrade ERP ↗
                              </button>
                              {(isPagante || isCortesia) && esc.anti_rateio?.turnos_selados > 0 && (
                                <button
                                  type="button"
                                  onClick={() => liberarReestruturacaoDna(esc)}
                                  title={
                                    esc.anti_rateio.ultimo_motivo_reestruturacao
                                      ? `Pedido da escola: ${esc.anti_rateio.ultimo_motivo_reestruturacao}`
                                      : "Libera excepcionalmente alteração em massa de turmas/docentes ou reseta computadores vinculados"
                                  }
                                  className={`px-2.5 py-1.5 rounded-lg font-extrabold text-[11px] cursor-pointer border ${
                                    esc.anti_rateio.tem_pedido_reestruturacao
                                      ? "bg-amber-100 hover:bg-amber-200 border-amber-400 text-amber-950 animate-pulse"
                                      : "bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700"
                                  }`}
                                >
                                  🔓 {esc.anti_rateio.tem_pedido_reestruturacao ? "Aprovar Reestrut." : "Liberar Matriz"}
                                </button>
                              )}
                              {!isPagante && (
                                <button
                                  type="button"
                                  onClick={() => zerarBaseTeste(esc)}
                                  title="Zera 100% das turmas, professores, disciplinas e grades mantendo o login ativo para novo teste do zero"
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-extrabold text-[11px] cursor-pointer"
                                >
                                  🧹 Zerar Base
                                </button>
                              )}
                            </>
                          )}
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

      {/* Faturas Escolares */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <h3 className="font-extrabold text-sm text-slate-900">Faturas Emitidas (Educa Horários)</h3>
        {(dados?.faturas || []).length === 0 ? (
          <p className="text-xs text-slate-400 italic">Nenhuma fatura escolar emitida.</p>
        ) : (
          <div className="space-y-2">
            {dados.faturas.map((f) => (
              <div
                key={f.id}
                className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <strong>#{f.id} — {f.escola_nome}</strong> ({f.nome_plano}) •{" "}
                  <span className="text-emerald-700 font-extrabold">{formatBRL(f.valor_total)}</span>
                  {f.sacado_nome && (
                    <span className="text-slate-500 ml-2">• Sacado: {f.sacado_nome}</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      f.status === "PAGO"
                        ? "bg-emerald-100 text-emerald-800"
                        : f.status === "CANCELADA"
                        ? "bg-slate-100 text-slate-500"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {f.status}
                  </span>
                  {f.invoice_url && f.status !== "CANCELADA" && (
                    <a
                      href={f.invoice_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-700 font-bold underline"
                    >
                      Link Fatura
                    </a>
                  )}
                  {["PENDENTE", "VENCIDA"].includes(f.status) && (
                    <button
                      type="button"
                      onClick={() => confirmarBaixaFatura(f)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Baixa Manual
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Edição das Faixas Anuais (com Âncora Riscada + Valor Anual) */}
      {modalPlanos && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={salvarPlanos}
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold text-slate-900">
              Editar Faixas Anuais do Educa Horários
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Badge Promocional</label>
              <input
                type="text"
                value={badgeEdit}
                onChange={(e) => setBadgeEdit(e.target.value)}
                className="w-full px-3 py-2 border rounded-xl text-xs font-bold"
              />
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {planosEdit.map((p, idx) => (
                <div
                  key={p.codigo}
                  className="grid sm:grid-cols-5 gap-2 items-center bg-slate-50 p-3 rounded-xl border text-xs"
                >
                  <div className="sm:col-span-2">
                    <span className="text-[10px] text-slate-500 block">Nome do Plano</span>
                    <input
                      type="text"
                      value={p.nome_plano}
                      onChange={(e) => {
                        const next = [...planosEdit];
                        next[idx] = { ...p, nome_plano: e.target.value };
                        setPlanosEdit(next);
                      }}
                      className="w-full px-2 py-1.5 border rounded-lg font-bold bg-white"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Máx. Turmas</span>
                    <CleanIntInput
                      min={1}
                      max={500}
                      fallback={12}
                      value={p.max_turmas}
                      onChangeValue={(num) => {
                        const next = [...planosEdit];
                        next[idx] = { ...p, max_turmas: num };
                        setPlanosEdit(next);
                      }}
                      className="w-full px-2 py-1.5 border rounded-lg font-bold bg-white"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Âncora Riscada (R$)</span>
                    <CleanIntInput
                      min={0}
                      max={99999}
                      fallback={0}
                      value={p.valor_ancora}
                      onChangeValue={(num) => {
                        const next = [...planosEdit];
                        next[idx] = { ...p, valor_ancora: num };
                        setPlanosEdit(next);
                      }}
                      className="w-full px-2 py-1.5 border rounded-lg font-bold text-slate-600 bg-white"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Valor Anual (R$)</span>
                    <CleanIntInput
                      min={0}
                      max={99999}
                      fallback={0}
                      value={p.valor_anual}
                      onChangeValue={(num) => {
                        const next = [...planosEdit];
                        next[idx] = { ...p, valor_anual: num };
                        setPlanosEdit(next);
                      }}
                      className="w-full px-2 py-1.5 border rounded-lg font-extrabold text-emerald-700 bg-white"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalPlanos(false)}
                className="px-4 py-2 rounded-xl border text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold cursor-pointer"
              >
                {salvando ? "Salvando..." : "Salvar Faixas Anuais"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
