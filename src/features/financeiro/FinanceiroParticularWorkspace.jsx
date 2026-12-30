// src/features/financeiro/FinanceiroParticularWorkspace.jsx
// ============================================================================
// EDUCA.MELHOR — Suíte Funcional do Módulo Financeiro (Rede Particular)
// Implementa integralmente os 5 submódulos comerciais com travas regulatórias P0:
//   1. financeiro.mensalidades  — Planos Escolares, Anuidade, Parcelas e Bolsas
//   2. financeiro.contratos     — Contratos Financeiros, Responsável Financeiro (CPF) & Simulador Lei 9.870/99
//   3. financeiro.boletos_pix   — Boletos FEBRABAN + PIX EMVCo (Asaas BYOK AES-256-GCM Zero-Fallback)
//   4. financeiro.inadimplencia — Régua Legal, Mora Pro-Rata Die (CDC <= 2% / <= 1% a.m.) e Acordos
//   5. financeiro.caixa_dre     — Contas a Pagar/Receber, Fluxo de Caixa e DRE Escolar
// Zero alert()/confirm() nativos: 100% Modais Prêmium.
// ============================================================================

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  ArrowLeftIcon,
  BanknotesIcon,
  DocumentCheckIcon,
  QrCodeIcon,
  ExclamationTriangleIcon,
  ChartBarSquareIcon,
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  KeyIcon,
  ShieldCheckIcon,
  ShieldExclamationIcon,
  CheckCircleIcon,
  XMarkIcon,
  ClipboardDocumentIcon,
  ArrowPathIcon,
  BoltIcon,
  HandThumbUpIcon,
  ScaleIcon,
} from "@heroicons/react/24/outline";
import api from "../../services/api";
import { formatBRL, formatDataBR } from "./financeiroUtils";

const ABAS_ORDEM = [
  {
    key: "mensalidades",
    modulo: "financeiro.mensalidades",
    curto: "1. Mensalidades & Planos",
    titulo: "Mensalidades, Tabelas & Planos Escolares",
    Icon: BanknotesIcon,
  },
  {
    key: "contratos",
    modulo: "financeiro.contratos",
    curto: "2. Contratos Financeiros",
    titulo: "Contratos Educacionais & Responsável Financeiro",
    Icon: DocumentCheckIcon,
  },
  {
    key: "boletos_pix",
    modulo: "financeiro.boletos_pix",
    curto: "3. Boletos & PIX",
    titulo: "Faturamento Registrado FEBRABAN, PIX EMVCo & BYOK",
    Icon: QrCodeIcon,
  },
  {
    key: "inadimplencia",
    modulo: "financeiro.inadimplencia",
    curto: "4. Inadimplência & Acordos",
    titulo: "Gestão de Inadimplência, Mora Pro-Rata Die & Acordos",
    Icon: ExclamationTriangleIcon,
  },
  {
    key: "caixa_dre",
    modulo: "financeiro.caixa_dre",
    curto: "5. Caixa & DRE",
    titulo: "Fluxo de Caixa Operacional & DRE Escolar",
    Icon: ChartBarSquareIcon,
  },
];

const MESES_LABEL = [
  { num: "01", nome: "Janeiro" },
  { num: "02", nome: "Fevereiro" },
  { num: "03", nome: "Março" },
  { num: "04", nome: "Abril" },
  { num: "05", nome: "Maio" },
  { num: "06", nome: "Junho" },
  { num: "07", nome: "Julho" },
  { num: "08", nome: "Agosto" },
  { num: "09", nome: "Setembro" },
  { num: "10", nome: "Outubro" },
  { num: "11", nome: "Novembro" },
  { num: "12", nome: "Dezembro" },
];

function hojeIsoLocal() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function mascararCpfVisual(cpf) {
  const dig = String(cpf || "").replace(/\D/g, "");
  if (dig.length === 11) {
    return `${dig.slice(0, 3)}.${dig.slice(3, 6)}.${dig.slice(6, 9)}-${dig.slice(9)}`;
  }
  if (dig.length === 14) {
    return `${dig.slice(0, 2)}.${dig.slice(2, 5)}.${dig.slice(5, 8)}/${dig.slice(8, 12)}-${dig.slice(12)}`;
  }
  return cpf || "—";
}

const STATUS_TITULO_BADGE = {
  PENDENTE: "bg-slate-100 text-slate-800 border-slate-300",
  VENCIDO: "bg-rose-100 text-rose-900 border-rose-300",
  AGUARDANDO_CONFIRMACAO: "bg-amber-100 text-amber-900 border-amber-300",
  PAGO: "bg-emerald-100 text-emerald-900 border-emerald-300",
  SUBSTITUIDO_ACORDO: "bg-violet-100 text-violet-900 border-violet-300",
  ESTORNADO: "bg-red-100 text-red-900 border-red-300",
  CANCELADO: "bg-slate-100 text-slate-500 border-slate-200",
};

export default function FinanceiroParticularWorkspace({
  abaAtivaKey = "mensalidades",
  onMudarAba,
  onVoltarHub,
  modulosPermitidos = null,
}) {
  const anoAtualSistema = new Date().getFullYear();
  const [anoLetivo, setAnoLetivo] = useState(anoAtualSistema);
  const [carregandoResumo, setCarregandoResumo] = useState(true);
  const [resumoGeral, setResumoGeral] = useState(null);

  // Listas de cada submódulo
  const [planos, setPlanos] = useState([]);
  const [contratos, setContratos] = useState([]);
  const [titulos, setTitulos] = useState([]);
  const [dadosInadimplencia, setDadosInadimplencia] = useState(null);
  const [dadosCaixaDre, setDadosCaixaDre] = useState(null);
  const [carregandoAba, setCarregandoAba] = useState(false);

  // Filtros de Boletos & PIX e DRE
  const [filtroMesTitulos, setFiltroMesTitulos] = useState("");
  const [filtroStatusTitulos, setFiltroStatusTitulos] = useState("TODOS");
  const [filtroBuscaTitulos, setFiltroBuscaTitulos] = useState("");
  const [filtroMesDre, setFiltroMesDre] = useState("");

  // Modal Prêmium Universal de Mensagens / Bloqueios Legais / Confirmações
  const [modalFeedback, setModalFeedback] = useState(null);

  // Modais Operacionais Prêmium
  const [modalByokOpen, setModalByokOpen] = useState(false);
  const [formByok, setFormByok] = useState({
    modo_cobranca: "ASAAS_BYOK",
    asaas_ambiente: "PRODUCTION",
    asaas_api_key: "",
    multa_padrao_percentual: "2.00",
    juros_padrao_mensal_pct: "1.00",
    instrucoes_boleto: "",
  });
  const [tokenWebhookUnico, setTokenWebhookUnico] = useState("");
  const [salvandoByok, setSalvandoByok] = useState(false);

  // Modal Plano Escolar
  const [modalPlano, setModalPlano] = useState(null);
  const [salvandoPlano, setSalvandoPlano] = useState(false);

  // Modal Contrato Financeiro
  const [modalContrato, setModalContrato] = useState(null);
  const [salvandoContrato, setSalvandoContrato] = useState(false);

  // Simulador / Verificador de Elegibilidade de Rematrícula (Lei 9.870/99)
  const [alunoCheckRematId, setAlunoCheckRematId] = useState("");
  const [anoDestinoCheckRemat, setAnoDestinoCheckRemat] = useState(anoAtualSistema + 1);
  const [vereditoRematricula, setVereditoRematricula] = useState(null);
  const [consultandoRemat, setConsultandoRemat] = useState(false);

  // Modal 2ª Via PIX & Boleto / Modal Baixa Auditada
  const [modalDetalhesCobranca, setModalDetalhesCobranca] = useState(null);
  const [modalBaixaManual, setModalBaixaManual] = useState(null);
  const [processandoTituloId, setProcessandoTituloId] = useState(null);
  const [emitindoLote, setEmitindoLote] = useState(false);

  // Modal Acordo de Inadimplência
  const [modalAcordo, setModalAcordo] = useState(null);
  const [salvandoAcordo, setSalvandoAcordo] = useState(false);

  // Modal Lançamento de Caixa / DRE
  const [modalLancamentoCaixa, setModalLancamentoCaixa] = useState(null);
  const [salvandoCaixa, setSalvandoCaixa] = useState(false);

  const abasVisiveis = useMemo(() => {
    return ABAS_ORDEM.filter(
      (a) =>
        modulosPermitidos === null ||
        (Array.isArray(modulosPermitidos) && modulosPermitidos.includes(a.modulo))
    );
  }, [modulosPermitidos]);

  const exibirAlertaPremium = useCallback(
    ({ tipo = "ERRO", titulo = "Governança Financeira & Legal", codigo = null, mensagem = "" }) => {
      setModalFeedback({
        modo: "ALERTA",
        tipo,
        titulo,
        codigo,
        mensagem,
      });
    },
    []
  );

  const exibirConfirmacaoPremium = useCallback(
    ({ titulo, mensagem, textoConfirmar = "Confirmar", corBotao = "rose", onConfirmar }) => {
      setModalFeedback({
        modo: "CONFIRMACAO",
        tipo: "ALERTA",
        titulo,
        mensagem,
        textoConfirmar,
        corBotao,
        onConfirmar,
      });
    },
    []
  );

  const carregarResumoGeral = useCallback(
    async (anoAlvo = anoLetivo) => {
      setCarregandoResumo(true);
      try {
        const { data } = await api.get("/api/financeiro/particular/resumo", {
          params: { ano_letivo: anoAlvo },
        });
        setResumoGeral(data);
        if (data?.config) {
          setFormByok({
            modo_cobranca: data.config.modo_cobranca || "ASAAS_BYOK",
            asaas_ambiente: data.config.asaas_ambiente || "PRODUCTION",
            asaas_api_key: data.config.asaas_api_key_masked || "",
            multa_padrao_percentual: Number(
              data.config.multa_padrao_percentual ?? 2.0
            ).toFixed(2),
            juros_padrao_mensal_pct: Number(
              data.config.juros_padrao_mensal_pct ?? 1.0
            ).toFixed(2),
            instrucoes_boleto: data.config.instrucoes_boleto || "",
          });
        }
      } catch (err) {
        exibirAlertaPremium({
          tipo: "ERRO",
          titulo: "Erro ao Carregar Módulo Financeiro Particular",
          codigo: err?.response?.data?.code,
          mensagem:
            err?.response?.data?.message ||
            "Não foi possível carregar os dados financeiros desta instituição.",
        });
      } finally {
        setCarregandoResumo(false);
      }
    },
    [anoLetivo, exibirAlertaPremium]
  );

  const carregarDadosAbaAtiva = useCallback(async () => {
    setCarregandoAba(true);
    try {
      if (abaAtivaKey === "mensalidades") {
        const { data } = await api.get("/api/financeiro/particular/planos", {
          params: { ano_letivo: anoLetivo },
        });
        setPlanos(data?.planos || []);
      } else if (abaAtivaKey === "contratos") {
        const [resCtr, resPl] = await Promise.all([
          api.get("/api/financeiro/particular/contratos", {
            params: { ano_letivo: anoLetivo },
          }),
          api.get("/api/financeiro/particular/planos", {
            params: { ano_letivo: anoLetivo },
          }),
        ]);
        setContratos(resCtr.data?.contratos || []);
        setPlanos(resPl.data?.planos || []);
      } else if (abaAtivaKey === "boletos_pix") {
        const competenciaParam = filtroMesTitulos
          ? `${anoLetivo}-${filtroMesTitulos}`
          : "";
        const { data } = await api.get("/api/financeiro/particular/titulos", {
          params: {
            ano_letivo: anoLetivo,
            competencia: competenciaParam || undefined,
            status: filtroStatusTitulos !== "TODOS" ? filtroStatusTitulos : undefined,
            busca: filtroBuscaTitulos.trim() || undefined,
          },
        });
        setTitulos(data?.titulos || []);
      } else if (abaAtivaKey === "inadimplencia") {
        const { data } = await api.get("/api/financeiro/particular/inadimplencia", {
          params: { ano_letivo: anoLetivo },
        });
        setDadosInadimplencia(data || null);
      } else if (abaAtivaKey === "caixa_dre") {
        const competenciaParam = filtroMesDre ? `${anoLetivo}-${filtroMesDre}` : "";
        const { data } = await api.get("/api/financeiro/particular/caixa-dre", {
          params: {
            ano_letivo: anoLetivo,
            competencia: competenciaParam || undefined,
          },
        });
        setDadosCaixaDre(data || null);
      }
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Falha na Consulta Financeira",
        codigo: err?.response?.data?.code,
        mensagem:
          err?.response?.data?.message || "Não foi possível carregar os registros desta aba.",
      });
    } finally {
      setCarregandoAba(false);
    }
  }, [
    abaAtivaKey,
    anoLetivo,
    filtroMesTitulos,
    filtroStatusTitulos,
    filtroBuscaTitulos,
    filtroMesDre,
    exibirAlertaPremium,
  ]);

  useEffect(() => {
    carregarResumoGeral(anoLetivo);
  }, [anoLetivo, carregarResumoGeral]);

  useEffect(() => {
    carregarDadosAbaAtiva();
  }, [carregarDadosAbaAtiva]);

  const configByok = resumoGeral?.config || {};
  const kpis = resumoGeral?.kpis || {};
  const apoio = resumoGeral?.cadastros_apoio || {
    etapas: [],
    turmas: [],
    alunos: [],
    responsaveis_vinculos: [],
    categorias_dre: [],
  };

  // ── Ações: Cofre BYOK (AES-256-GCM) ────────────────────────────────────────
  async function handleSalvarByok(e) {
    e.preventDefault();
    setSalvandoByok(true);
    try {
      const multaNum = Number(formByok.multa_padrao_percentual || 0);
      const jurosNum = Number(formByok.juros_padrao_mensal_pct || 0);
      // Envia em Base64 quando for uma nova chave real (evita qualquer truncamento de '$aact_')
      const rawKey = String(formByok.asaas_api_key || "").trim();
      const ehMascarada = rawKey.includes("••••") || rawKey.includes("****");
      const b64Key =
        rawKey && !ehMascarada ? window.btoa(unescape(encodeURIComponent(rawKey))) : undefined;

      const { data } = await api.put("/api/financeiro/particular/config", {
        modo_cobranca: formByok.modo_cobranca,
        asaas_ambiente: formByok.asaas_ambiente,
        asaas_api_key: ehMascarada ? rawKey : undefined,
        asaas_api_key_base64: b64Key,
        multa_padrao_percentual: multaNum,
        juros_padrao_mensal_pct: jurosNum,
        instrucoes_boleto: formByok.instrucoes_boleto,
      });
      if (data?.webhook_token_exibicao_unica) {
        setTokenWebhookUnico(data.webhook_token_exibicao_unica);
      }
      await carregarResumoGeral(anoLetivo);
      exibirAlertaPremium({
        tipo: "SUCESSO",
        titulo: "Cofre Bancário BYOK Atualizado",
        mensagem:
          data?.message ||
          "Credenciais salvas com criptografia AES-256-GCM (Zero Fallback para conta mestre).",
      });
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Bloqueio na Configuração Bancária / Legal",
        codigo: err?.response?.data?.code,
        mensagem:
          err?.response?.data?.message || "Não foi possível salvar a configuração BYOK.",
      });
    } finally {
      setSalvandoByok(false);
    }
  }

  async function handleRotacionarTokenWebhook() {
    setSalvandoByok(true);
    try {
      const { data } = await api.post("/api/financeiro/particular/config/rotacionar-webhook");
      if (data?.webhook_token_exibicao_unica) {
        setTokenWebhookUnico(data.webhook_token_exibicao_unica);
      }
      await carregarResumoGeral(anoLetivo);
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Erro ao Rotacionar Token de Webhook",
        mensagem: err?.response?.data?.message || "Falha ao gerar novo token de webhook.",
      });
    } finally {
      setSalvandoByok(false);
    }
  }

  // ── Ações: Submódulo 1 (Planos & Mensalidades) ─────────────────────────────
  function abrirNovoPlano() {
    setModalPlano({
      id: null,
      nome_plano: "",
      etapa_id: "",
      turno: "",
      regime_periodo: "ANUAL",
      quantidade_parcelas: 12,
      valor_mensalidade: "",
      dia_vencimento_padrao: 10,
      desconto_pontualidade_percentual: "0",
      desconto_irmaos_percentual: "0",
      multa_percentual: String(configByok.multa_padrao_percentual ?? 2.0),
      juros_mensal_percentual: String(configByok.juros_padrao_mensal_pct ?? 1.0),
      observacoes: "",
      ativo: true,
    });
  }

  async function handleSalvarPlano(e) {
    e.preventDefault();
    if (!modalPlano) return;
    setSalvandoPlano(true);
    try {
      const payload = {
        ano_letivo: anoLetivo,
        nome_plano: modalPlano.nome_plano,
        etapa_id: modalPlano.etapa_id ? Number(modalPlano.etapa_id) : null,
        turno: modalPlano.turno || null,
        regime_periodo: modalPlano.regime_periodo,
        quantidade_parcelas: Number(modalPlano.quantidade_parcelas || 12),
        valor_mensalidade: Number(modalPlano.valor_mensalidade || 0),
        dia_vencimento_padrao: Number(modalPlano.dia_vencimento_padrao || 10),
        desconto_pontualidade_percentual: Number(
          modalPlano.desconto_pontualidade_percentual || 0
        ),
        desconto_irmaos_percentual: Number(modalPlano.desconto_irmaos_percentual || 0),
        multa_percentual: Number(modalPlano.multa_percentual || 0),
        juros_mensal_percentual: Number(modalPlano.juros_mensal_percentual || 0),
        observacoes: modalPlano.observacoes || null,
        ativo: Boolean(modalPlano.ativo),
      };

      if (modalPlano.id) {
        await api.put(`/api/financeiro/particular/planos/${modalPlano.id}`, payload);
      } else {
        await api.post("/api/financeiro/particular/planos", payload);
      }

      setModalPlano(null);
      await Promise.all([carregarResumoGeral(anoLetivo), carregarDadosAbaAtiva()]);
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Bloqueio Regulatório no Cadastro de Plano",
        codigo: err?.response?.data?.code,
        mensagem:
          err?.response?.data?.message || "Não foi possível salvar o plano escolar.",
      });
    } finally {
      setSalvandoPlano(false);
    }
  }

  function handleExcluirPlano(pl) {
    exibirConfirmacaoPremium({
      titulo: `Remover Plano "${pl.nome_plano}"?`,
      mensagem:
        Number(pl.contratos_count || 0) > 0
          ? `Este plano possui ${pl.contratos_count} contrato(s) vinculado(s) e será apenas inativado para preservar a integridade histórica.`
          : "Confirma a exclusão definitiva deste plano de mensalidade?",
      textoConfirmar: Number(pl.contratos_count || 0) > 0 ? "Inativar Plano" : "Excluir Plano",
      onConfirmar: async () => {
        try {
          await api.delete(`/api/financeiro/particular/planos/${pl.id}`);
          await Promise.all([carregarResumoGeral(anoLetivo), carregarDadosAbaAtiva()]);
        } catch (err) {
          exibirAlertaPremium({
            tipo: "ERRO",
            titulo: "Erro ao Remover Plano",
            mensagem: err?.response?.data?.message || "Falha ao remover plano.",
          });
        }
      },
    });
  }

  // ── Ações: Submódulo 2 (Contratos Financeiros) ─────────────────────────────
  function abrirNovoContrato() {
    const primeiroPlano = planos.find((p) => Number(p.ativo) === 1) || planos[0] || null;
    setModalContrato({
      aluno_id: "",
      responsavel_financeiro_id: "",
      plano_id: primeiroPlano ? String(primeiroPlano.id) : "",
      semestre: 1,
      quantidade_parcelas: primeiroPlano ? Number(primeiroPlano.quantidade_parcelas || 12) : 12,
      dia_vencimento: primeiroPlano ? Number(primeiroPlano.dia_vencimento_padrao || 10) : 10,
      mes_primeira_parcela: 1,
      valor_mensalidade_bruto: primeiroPlano ? String(primeiroPlano.valor_mensalidade) : "",
      bolsa_desconto_percentual: "0",
      desconto_fixo_valor: "0",
      motivo_desconto: "",
      multa_percentual: primeiroPlano
        ? String(primeiroPlano.multa_percentual ?? 2.0)
        : "2.00",
      juros_mensal_percentual: primeiroPlano
        ? String(primeiroPlano.juros_mensal_percentual ?? 1.0)
        : "1.00",
      observacoes: "",
    });
  }

  async function handleSalvarContrato(e) {
    e.preventDefault();
    if (!modalContrato) return;
    setSalvandoContrato(true);
    try {
      const { data } = await api.post("/api/financeiro/particular/contratos", {
        ano_letivo: anoLetivo,
        aluno_id: Number(modalContrato.aluno_id),
        responsavel_financeiro_id: Number(modalContrato.responsavel_financeiro_id),
        plano_id: Number(modalContrato.plano_id),
        semestre: Number(modalContrato.semestre || 0),
        quantidade_parcelas: Number(modalContrato.quantidade_parcelas || 12),
        dia_vencimento: Number(modalContrato.dia_vencimento || 10),
        mes_primeira_parcela: Number(modalContrato.mes_primeira_parcela || 1),
        valor_mensalidade_bruto: Number(modalContrato.valor_mensalidade_bruto || 0),
        bolsa_desconto_percentual: Number(modalContrato.bolsa_desconto_percentual || 0),
        desconto_fixo_valor: Number(modalContrato.desconto_fixo_valor || 0),
        motivo_desconto: modalContrato.motivo_desconto || null,
        multa_percentual: Number(modalContrato.multa_percentual || 0),
        juros_mensal_percentual: Number(modalContrato.juros_mensal_percentual || 0),
        observacoes: modalContrato.observacoes || null,
      });

      setModalContrato(null);
      await Promise.all([carregarResumoGeral(anoLetivo), carregarDadosAbaAtiva()]);
      exibirAlertaPremium({
        tipo: "SUCESSO",
        titulo: "Contrato Firmado & Parcelas Geradas",
        mensagem: data?.message || "Contrato registrado com sucesso.",
      });
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Contrato Bloqueado pelas Travas Regulatórias",
        codigo: err?.response?.data?.code,
        mensagem:
          err?.response?.data?.message || "Não foi possível celebrar o contrato.",
      });
    } finally {
      setSalvandoContrato(false);
    }
  }

  async function handleConsultarElegibilidadeRematricula() {
    if (!alunoCheckRematId) return;
    setConsultandoRemat(true);
    try {
      const { data } = await api.get("/api/financeiro/particular/rematricula/elegibilidade", {
        params: {
          aluno_id: Number(alunoCheckRematId),
          ano_atual: anoLetivo,
          ano_destino: Number(anoDestinoCheckRemat),
        },
      });
      setVereditoRematricula(data?.veredito || null);
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Falha ao Consultar Elegibilidade",
        mensagem: err?.response?.data?.message || "Erro na consulta.",
      });
    } finally {
      setConsultandoRemat(false);
    }
  }

  // ── Ações: Submódulo 3 (Boletos & PIX) ─────────────────────────────────────
  async function handleEmitirBoletoPixUnico(titulo) {
    setProcessandoTituloId(titulo.id);
    try {
      const { data } = await api.post(
        `/api/financeiro/particular/titulos/${titulo.id}/emitir-cobranca`
      );
      await carregarDadosAbaAtiva();
      exibirAlertaPremium({
        tipo: "SUCESSO",
        titulo: "Cobrança Registrada via Asaas BYOK",
        mensagem: data?.message || "Boleto FEBRABAN e QR Code PIX emitidos.",
      });
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Emissão Abortada (Zero Fallback BYOK)",
        codigo: err?.response?.data?.code,
        mensagem:
          err?.response?.data?.message ||
          "Configure a chave Asaas BYOK própria da escola antes de emitir cobranças.",
      });
    } finally {
      setProcessandoTituloId(null);
    }
  }

  async function handleEmitirLoteCompetencia() {
    if (!filtroMesTitulos) {
      exibirAlertaPremium({
        tipo: "ALERTA",
        titulo: "Selecione o Mês da Competência",
        mensagem:
          "Escolha um mês específico no filtro acima antes de disparar a emissão em lote via Asaas BYOK.",
      });
      return;
    }
    setEmitindoLote(true);
    try {
      const competencia = `${anoLetivo}-${filtroMesTitulos}`;
      const { data } = await api.post("/api/financeiro/particular/titulos/emitir-lote", {
        ano_letivo: anoLetivo,
        competencia,
      });
      await carregarDadosAbaAtiva();
      exibirAlertaPremium({
        tipo: "SUCESSO",
        titulo: `Emissão em Lote (${competencia}) Concluída`,
        mensagem: data?.message || "Cobranças emitidas na conta Asaas BYOK da escola.",
      });
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Emissão em Lote Bloqueada",
        codigo: err?.response?.data?.code,
        mensagem: err?.response?.data?.message || "Falha ao emitir lote.",
      });
    } finally {
      setEmitindoLote(false);
    }
  }

  async function handleInformarPagamentoPendente(titulo) {
    setProcessandoTituloId(titulo.id);
    try {
      const { data } = await api.post(
        `/api/financeiro/particular/titulos/${titulo.id}/informar-pagamento`,
        { observacao: "Comprovante recebido na tesouraria — aguardando conciliação" }
      );
      await Promise.all([carregarResumoGeral(anoLetivo), carregarDadosAbaAtiva()]);
      exibirAlertaPremium({
        tipo: "ALERTA",
        titulo: "Aguardando Confirmação Bancária (Zero Auto-Quitação)",
        mensagem: data?.message,
      });
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Erro ao Registrar Informe",
        mensagem: err?.response?.data?.message || "Falha ao atualizar status.",
      });
    } finally {
      setProcessandoTituloId(null);
    }
  }

  async function handleConfirmarLiquidacaoManual(e) {
    e.preventDefault();
    if (!modalBaixaManual) return;
    setProcessandoTituloId(modalBaixaManual.titulo.id);
    try {
      await api.post(
        `/api/financeiro/particular/titulos/${modalBaixaManual.titulo.id}/confirmar-liquidacao`,
        {
          data_pagamento: modalBaixaManual.data_pagamento,
          valor_pago: Number(modalBaixaManual.valor_pago || 0),
          meio_liquidacao: modalBaixaManual.meio_liquidacao,
          comprovante_referencia: modalBaixaManual.comprovante_referencia,
        }
      );
      setModalBaixaManual(null);
      await Promise.all([carregarResumoGeral(anoLetivo), carregarDadosAbaAtiva()]);
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Baixa Manual Recusada pelo Protocolo Bancário",
        codigo: err?.response?.data?.code,
        mensagem:
          err?.response?.data?.message || "Informe o comprovante bancário válido.",
      });
    } finally {
      setProcessandoTituloId(null);
    }
  }

  // ── Ações: Submódulo 4 (Inadimplência & Acordos) ───────────────────────────
  function abrirModalRenegociacao(devedor) {
    setModalAcordo({
      devedor,
      selecionadosIds: devedor.titulos.map((t) => Number(t.id)),
      desconto_concedido: "0",
      quantidade_parcelas: 2,
      primeiro_vencimento: hojeIsoLocal(),
      multa_percentual: "2.00",
      juros_mensal_percentual: "1.00",
      observacoes: "",
    });
  }

  async function handleSalvarAcordo(e) {
    e.preventDefault();
    if (!modalAcordo) return;
    setSalvandoAcordo(true);
    try {
      const { data } = await api.post("/api/financeiro/particular/inadimplencia/acordos", {
        titulo_ids: modalAcordo.selecionadosIds,
        desconto_concedido: Number(modalAcordo.desconto_concedido || 0),
        quantidade_parcelas: Number(modalAcordo.quantidade_parcelas || 1),
        primeiro_vencimento: modalAcordo.primeiro_vencimento,
        multa_percentual: Number(modalAcordo.multa_percentual || 2),
        juros_mensal_percentual: Number(modalAcordo.juros_mensal_percentual || 1),
        observacoes: modalAcordo.observacoes || null,
      });
      setModalAcordo(null);
      await Promise.all([carregarResumoGeral(anoLetivo), carregarDadosAbaAtiva()]);
      exibirAlertaPremium({
        tipo: "SUCESSO",
        titulo: "Acordo Formalizado & Boletos Antigos Cancelados",
        mensagem: data?.message,
      });
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Bloqueio na Formalização do Acordo",
        codigo: err?.response?.data?.code,
        mensagem: err?.response?.data?.message || "Erro ao formalizar acordo.",
      });
    } finally {
      setSalvandoAcordo(false);
    }
  }

  // ── Ações: Submódulo 5 (Fluxo de Caixa & DRE) ──────────────────────────────
  function abrirNovoLancamentoCaixa() {
    const primeiraCat =
      apoio.categorias_dre?.find((c) => c.tipo === "DESPESA") ||
      apoio.categorias_dre?.[0];
    setModalLancamentoCaixa({
      categoria_codigo: primeiraCat?.codigo || "PESSOAL_DOCENTES",
      data_lancamento: hojeIsoLocal(),
      descricao: "",
      favorecido_pagador: "",
      documento_ref: "",
      valor: "",
      status: "REALIZADO",
      observacoes: "",
    });
  }

  async function handleSalvarLancamentoCaixa(e) {
    e.preventDefault();
    if (!modalLancamentoCaixa) return;
    setSalvandoCaixa(true);
    try {
      await api.post("/api/financeiro/particular/caixa-dre/lancamentos", {
        ...modalLancamentoCaixa,
        valor: Number(modalLancamentoCaixa.valor || 0),
      });
      setModalLancamentoCaixa(null);
      await Promise.all([carregarResumoGeral(anoLetivo), carregarDadosAbaAtiva()]);
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Erro no Lançamento de Caixa / DRE",
        codigo: err?.response?.data?.code,
        mensagem: err?.response?.data?.message || "Falha ao registrar lançamento.",
      });
    } finally {
      setSalvandoCaixa(false);
    }
  }

  async function handleEfetivarPrevistoCaixa(item) {
    try {
      await api.put(`/api/financeiro/particular/caixa-dre/lancamentos/${item.id}/liquidar`);
      await Promise.all([carregarResumoGeral(anoLetivo), carregarDadosAbaAtiva()]);
    } catch (err) {
      exibirAlertaPremium({
        tipo: "ERRO",
        titulo: "Erro ao Efetivar Conta Prevista",
        mensagem: err?.response?.data?.message || "Falha na baixa.",
      });
    }
  }

  function handleExcluirLancamentoCaixa(item) {
    exibirConfirmacaoPremium({
      titulo: "Excluir Lançamento do Caixa?",
      mensagem: `Confirma remover "${item.descricao}" (${formatBRL(item.valor)}) do Fluxo de Caixa e DRE?`,
      textoConfirmar: "Confirmar Exclusão",
      onConfirmar: async () => {
        try {
          await api.delete(`/api/financeiro/particular/caixa-dre/lancamentos/${item.id}`);
          await Promise.all([carregarResumoGeral(anoLetivo), carregarDadosAbaAtiva()]);
        } catch (err) {
          exibirAlertaPremium({
            tipo: "ERRO",
            titulo: "Erro ao Excluir Lançamento",
            mensagem: err?.response?.data?.message || "Falha ao remover.",
          });
        }
      },
    });
  }

  const abaMeta = ABAS_ORDEM.find((a) => a.key === abaAtivaKey) || ABAS_ORDEM[0];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Cabeçalho Institucional + Controles Globais */}
      <div className="bg-white rounded-2xl border border-slate-200 px-5 py-4 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onVoltarHub}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition cursor-pointer"
            >
              <ArrowLeftIcon className="w-4 h-4" />
              Painel
            </button>
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
                Rede Particular • Blindagem Lei 9.870/99 • LBI/ADI 5357 • CDC Art. 52 §1º
              </div>
              <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900">
                {abaMeta.titulo}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
              <span className="text-xs font-bold text-slate-600">Ano Letivo:</span>
              <select
                value={anoLetivo}
                onChange={(e) => setAnoLetivo(Number(e.target.value))}
                className="text-xs font-extrabold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
              >
                {[anoAtualSistema - 1, anoAtualSistema, anoAtualSistema + 1].map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setTokenWebhookUnico("");
                setModalByokOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                configByok.tem_chave_byok && configByok.modo_cobranca === "ASAAS_BYOK"
                  ? "bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100"
                  : "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100"
              }`}
            >
              <KeyIcon className="w-4 h-4" />
              {configByok.modo_cobranca === "DIRETO_MANUAL"
                ? "Modo Direto (Tesouraria)"
                : configByok.tem_chave_byok
                ? `BYOK Asaas Ativo (${configByok.asaas_ambiente})`
                : "Configurar Asaas BYOK"}
            </button>
          </div>
        </div>

        {/* Navegação Modular Rápida entre os 5 Submódulos Licenciados */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          {abasVisiveis.map((tab) => {
            const ativa = tab.key === abaAtivaKey;
            const TabIcon = tab.Icon;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onMudarAba(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                  ativa
                    ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <TabIcon className="w-4 h-4" />
                {tab.curto}
              </button>
            );
          })}
        </div>
      </div>

      {/* KPIs Executivos Rápidos */}
      {!carregandoResumo && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Contratos Ativos ({anoLetivo})
            </div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">
              {Number(kpis.contratos_ativos || 0)}{" "}
              <span className="text-xs font-bold text-slate-500">
                ({Number(kpis.planos_ativos || 0)} planos)
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
              Entradas Realizadas
            </div>
            <div className="text-xl font-extrabold text-emerald-900 mt-1">
              {formatBRL(kpis.entradas_realizadas || 0)}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-xs">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
              Inadimplência Atualizada (Pro-Rata)
            </div>
            <div className="text-xl font-extrabold text-amber-900 mt-1">
              {formatBRL(kpis.inadimplencia_atualizada_pro_rata || 0)}
            </div>
            <div className="text-[11px] font-semibold text-amber-700">
              {Number(kpis.qtd_titulos_vencidos || 0)} parcela(s) •{" "}
              {Number(kpis.indice_inadimplencia_percentual || 0).toFixed(2)}% da carteira
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-blue-200 p-4 shadow-xs">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-800">
              Resultado Operacional (DRE)
            </div>
            <div className="text-xl font-extrabold text-blue-950 mt-1">
              {formatBRL(kpis.resultado_liquido_periodo || 0)}
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          ABA 1: MENSALIDADES & PLANOS ESCOLARES (financeiro.mensalidades)
         ════════════════════════════════════════════════════════════════════════ */}
      {abaAtivaKey === "mensalidades" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 p-3.5 flex items-start gap-2.5 text-xs text-emerald-950">
            <ShieldCheckIcon className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <strong>Travas Legais Ativas (CDC Art. 52, § 1º + LBI Art. 28, § 1º / ADI 5357 STF):</strong>{" "}
              multa moratória bloqueada acima de <strong>2,00%</strong>, juros moratórios limitados a{" "}
              <strong>1,00% a.m. pro-rata die</strong> e rejeição automática (`HTTP 422`) de qualquer sobretaxa, adicional de monitor/acompanhante ou rubrica vinculada a AEE / TEA / PcD.
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-slate-900">
              Planos de Anuidade & Mensalidades — {anoLetivo}
            </h2>
            <button
              type="button"
              onClick={abrirNovoPlano}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition cursor-pointer"
            >
              <PlusIcon className="w-4 h-4" />
              Novo Plano Escolar
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-800 text-white text-[11px] font-extrabold uppercase">
                  <th className="py-2.5 px-3">Plano Escolar</th>
                  <th className="py-2.5 px-3">Etapa / Turno</th>
                  <th className="py-2.5 px-3 text-center">Regime</th>
                  <th className="py-2.5 px-3 text-right">Mensalidade</th>
                  <th className="py-2.5 px-3 text-right">Anuidade</th>
                  <th className="py-2.5 px-3 text-center">Descontos (Pont. / Irmãos)</th>
                  <th className="py-2.5 px-3 text-center">Mora CDC</th>
                  <th className="py-2.5 px-3 text-center">Contratos</th>
                  <th className="py-2.5 px-3 text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {carregandoAba ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      Carregando planos escolares...
                    </td>
                  </tr>
                ) : planos.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-400">
                      Nenhum plano de mensalidade cadastrado para {anoLetivo}. Clique em{" "}
                      <strong>Novo Plano Escolar</strong>.
                    </td>
                  </tr>
                ) : (
                  planos.map((pl) => (
                    <tr
                      key={pl.id}
                      className={Number(pl.ativo) === 0 ? "opacity-55 bg-slate-50" : "hover:bg-slate-50"}
                    >
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {pl.nome_plano}
                        {Number(pl.ativo) === 0 && (
                          <span className="ml-2 px-2 py-0.5 rounded text-[10px] font-extrabold bg-slate-200 text-slate-700">
                            INATIVO
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {pl.etapa_nome || "Todas as etapas"}
                        {pl.turno ? ` • ${pl.turno}` : ""}
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold text-slate-700">
                        {pl.regime_periodo} ({pl.quantidade_parcelas}x • dia {pl.dia_vencimento_padrao})
                      </td>
                      <td className="py-2.5 px-3 text-right font-extrabold text-emerald-800">
                        {formatBRL(pl.valor_mensalidade)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-slate-700">
                        {formatBRL(pl.valor_anuidade)}
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-600">
                        {Number(pl.desconto_pontualidade_percentual || 0).toFixed(1)}% /{" "}
                        {Number(pl.desconto_irmaos_percentual || 0).toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-700 font-semibold">
                        {Number(pl.multa_percentual || 0).toFixed(2)}% +{" "}
                        {Number(pl.juros_mensal_percentual || 0).toFixed(2)}% a.m.
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-slate-800">
                        {Number(pl.contratos_count || 0)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setModalPlano({
                                ...pl,
                                etapa_id: pl.etapa_id ? String(pl.etapa_id) : "",
                                turno: pl.turno || "",
                                ativo: Number(pl.ativo) === 1,
                              })
                            }
                            className="p-1.5 rounded-lg text-blue-700 hover:bg-blue-50 cursor-pointer"
                            title="Editar Plano"
                          >
                            <PencilSquareIcon className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExcluirPlano(pl)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Remover / Inativar Plano"
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          ABA 2: CONTRATOS FINANCEIROS & SIMULADOR LEI 9.870/99 (financeiro.contratos)
         ════════════════════════════════════════════════════════════════════════ */}
      {abaAtivaKey === "contratos" && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Contratos de Prestação de Serviços Educacionais — {anoLetivo}
                </h2>
                <p className="text-xs text-slate-500">
                  Vínculo canônico entre Estudante, Responsável Financeiro (CPF) e Plano Escolar, com geração automática das parcelas mensais.
                </p>
              </div>
              <button
                type="button"
                onClick={abrirNovoContrato}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-violet-600 hover:bg-violet-700 shadow-sm transition cursor-pointer"
              >
                <PlusIcon className="w-4 h-4" />
                Novo Contrato Financeiro
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-800 text-white text-[11px] font-extrabold uppercase">
                    <th className="py-2.5 px-3">Nº Contrato</th>
                    <th className="py-2.5 px-3">Estudante / Turma</th>
                    <th className="py-2.5 px-3">Responsável Financeiro (CPF)</th>
                    <th className="py-2.5 px-3">Plano</th>
                    <th className="py-2.5 px-3 text-right">Mens. Líquida</th>
                    <th className="py-2.5 px-3 text-center">Parcelas (Pagas / Venc.)</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {carregandoAba ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Carregando contratos...
                      </td>
                    </tr>
                  ) : contratos.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Nenhum contrato financeiro firmado para {anoLetivo}. Cadastre primeiro um plano e clique em{" "}
                        <strong>Novo Contrato Financeiro</strong>.
                      </td>
                    </tr>
                  ) : (
                    contratos.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-xs font-extrabold text-violet-900">
                          {c.numero_contrato}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{c.aluno_nome || `#${c.aluno_id}`}</div>
                          <div className="text-[11px] text-slate-500">
                            {c.turma_nome ? `${c.turma_nome} (${c.turma_turno || ""})` : "Sem turma"}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-800">{c.responsavel_nome}</div>
                          <div className="text-[11px] text-slate-500">
                            CPF: {mascararCpfVisual(c.responsavel_cpf)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">
                          <div>{c.nome_plano}</div>
                          <div className="text-[11px] text-slate-500">
                            {c.quantidade_parcelas}x • venc. dia {c.dia_vencimento}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="font-extrabold text-slate-900">
                            {formatBRL(c.valor_mensalidade_liquido)}
                          </div>
                          {Number(c.bolsa_desconto_percentual || 0) > 0 && (
                            <div className="text-[10px] font-bold text-emerald-700">
                              Bolsa/Desc.: {Number(c.bolsa_desconto_percentual).toFixed(1)}%
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center text-xs font-bold">
                          <span className="text-emerald-700">{Number(c.parcelas_pagas || 0)} pagas</span>
                          {" • "}
                          <span
                            className={
                              Number(c.parcelas_vencidas || 0) > 0
                                ? "text-rose-700"
                                : "text-slate-500"
                            }
                          >
                            {Number(c.parcelas_vencidas || 0)} venc.
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border bg-emerald-50 text-emerald-800 border-emerald-200">
                            {c.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Verificador Jurídico de Elegibilidade de Rematrícula (Lei 9.870/1999) */}
          <div className="bg-white rounded-2xl border-2 border-indigo-200 p-5 shadow-xs space-y-3.5">
            <div className="flex items-center gap-2.5">
              <ScaleIcon className="w-5 h-5 text-indigo-700" />
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Validador de Elegibilidade de Rematrícula (Lei Federal nº 9.870/1999, Art. 5º e Art. 6º, § 1º)
                </h3>
                <p className="text-xs text-slate-600">
                  Comprova o isolamento pedagógico no ano vigente (sempre liberado) vs. trava exclusiva na renovação para o próximo período letivo.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Estudante Matriculado
                </label>
                <select
                  value={alunoCheckRematId}
                  onChange={(e) => {
                    setAlunoCheckRematId(e.target.value);
                    setVereditoRematricula(null);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900"
                >
                  <option value="">Selecione um estudante...</option>
                  {(apoio.alunos || []).map((a) => (
                    <option key={a.aluno_id} value={a.aluno_id}>
                      {a.nome} {a.turma_nome ? `(${a.turma_nome})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Período Destino Avaliado
                </label>
                <select
                  value={anoDestinoCheckRemat}
                  onChange={(e) => {
                    setAnoDestinoCheckRemat(Number(e.target.value));
                    setVereditoRematricula(null);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900"
                >
                  <option value={anoLetivo}>
                    {anoLetivo} (Ano Letivo Vigente)
                  </option>
                  <option value={anoLetivo + 1}>
                    {anoLetivo + 1} (Rematrícula Próximo Ano)
                  </option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <button
                  type="button"
                  disabled={!alunoCheckRematId || consultandoRemat}
                  onClick={handleConsultarElegibilidadeRematricula}
                  className="w-full py-2 px-4 rounded-xl text-xs font-extrabold text-white bg-indigo-700 hover:bg-indigo-800 disabled:opacity-45 cursor-pointer"
                >
                  {consultandoRemat ? "Avaliando..." : "Consultar Parecer Legal"}
                </button>
              </div>
            </div>

            {vereditoRematricula && (
              <div
                className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                  vereditoRematricula.bloqueado_inadimplencia
                    ? "bg-rose-50 border-rose-300 text-rose-950"
                    : "bg-emerald-50 border-emerald-300 text-emerald-950"
                }`}
              >
                <div className="font-extrabold text-sm">
                  {vereditoRematricula.bloqueado_inadimplencia
                    ? `⛔ Rematrícula p/ ${vereditoRematricula.ano_destino} IMPEDIDA (${vereditoRematricula.qtd_titulos_vencidos} parcela(s) vencida(s) • ${formatBRL(
                        vereditoRematricula.total_atualizado_vencido
                      )})`
                    : `✅ Operação LIBERADA (${vereditoRematricula.escopo_avaliado})`}
                </div>
                <p>{vereditoRematricula.base_legal}</p>
                <div className="text-[11px] font-bold pt-1">
                  Garantias Invioláveis Ativas: Boletim Liberado • Provas Liberadas • Conteúdos Liberados • Histórico e Declaração de Transferência Liberados.
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          ABA 3: BOLETOS REGISTRADOS FEBRABAN & PIX EMVCo (financeiro.boletos_pix)
         ════════════════════════════════════════════════════════════════════════ */}
      {abaAtivaKey === "boletos_pix" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filtroMesTitulos}
                onChange={(e) => setFiltroMesTitulos(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800"
              >
                <option value="">Todos os meses ({anoLetivo})</option>
                {MESES_LABEL.map((m) => (
                  <option key={m.num} value={m.num}>
                    {m.num}/{anoLetivo} — {m.nome}
                  </option>
                ))}
              </select>

              <select
                value={filtroStatusTitulos}
                onChange={(e) => setFiltroStatusTitulos(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800"
              >
                <option value="TODOS">Todos os status</option>
                <option value="PENDENTE">A vencer (Pendentes)</option>
                <option value="VENCIDO">Vencidos (Mora Pro-Rata)</option>
                <option value="AGUARDANDO_CONFIRMACAO">Aguardando Confirmação</option>
                <option value="PAGO">Pagos / Liquidados</option>
                <option value="SUBSTITUIDO_ACORDO">Substituídos por Acordo</option>
                <option value="ESTORNADO">Estornados / Chargeback</option>
              </select>

              <input
                type="text"
                value={filtroBuscaTitulos}
                onChange={(e) => setFiltroBuscaTitulos(e.target.value)}
                placeholder="Buscar estudante, responsável ou CPF..."
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 min-w-[230px]"
              />
            </div>

            <button
              type="button"
              disabled={emitindoLote}
              onClick={handleEmitirLoteCompetencia}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 shadow-sm transition cursor-pointer"
            >
              <BoltIcon className="w-4 h-4" />
              {emitindoLote ? "Emitindo Lote BYOK..." : "Emitir Lote do Mês (Asaas BYOK)"}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-800 text-white text-[11px] font-extrabold uppercase">
                  <th className="py-2.5 px-3">Parcela / Comp.</th>
                  <th className="py-2.5 px-3">Estudante / Responsável Financeiro</th>
                  <th className="py-2.5 px-3 text-center">Vencimento</th>
                  <th className="py-2.5 px-3 text-right">Valor Líquido</th>
                  <th className="py-2.5 px-3 text-right">Atualizado (Pro-Rata)</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-center">Cobrança & Liquidação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {carregandoAba ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      Carregando carteira de cobranças...
                    </td>
                  </tr>
                ) : titulos.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-400">
                      Nenhum título encontrado com os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  titulos.map((t) => {
                    const stEfetivo = t.status_efetivo || t.status;
                    const badgeCls =
                      STATUS_TITULO_BADGE[stEfetivo] || STATUS_TITULO_BADGE.PENDENTE;
                    const podeOperar = !["PAGO", "CANCELADO", "SUBSTITUIDO_ACORDO"].includes(
                      stEfetivo
                    );

                    return (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-extrabold text-slate-900">
                            {t.origem_titulo === "ACORDO" ? "🤝 " : ""}
                            {t.numero_parcela}/{t.total_parcelas} • {t.competencia}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {t.numero_contrato}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{t.aluno_nome}</div>
                          <div className="text-[11px] text-slate-600">
                            Resp.: {t.responsavel_nome} ({mascararCpfVisual(t.responsavel_cpf)})
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-800">
                          {formatDataBR(t.data_vencimento)}
                          {t.encargos_mora?.dias_atraso > 0 && (
                            <span className="block text-[10px] font-extrabold text-rose-700">
                              +{t.encargos_mora.dias_atraso}d atraso
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-700">
                          {formatBRL(t.valor_liquido)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-slate-900">
                          {stEfetivo === "PAGO"
                            ? formatBRL(t.valor_pago || t.valor_liquido)
                            : formatBRL(t.encargos_mora?.valor_atualizado ?? t.valor_liquido)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${badgeCls}`}
                          >
                            {stEfetivo}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                            {t.gateway_charge_id ? (
                              <button
                                type="button"
                                onClick={() => setModalDetalhesCobranca(t)}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 cursor-pointer"
                              >
                                2ª Via / PIX
                              </button>
                            ) : (
                              podeOperar && (
                                <button
                                  type="button"
                                  disabled={processandoTituloId === t.id}
                                  onClick={() => handleEmitirBoletoPixUnico(t)}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                                >
                                  {processandoTituloId === t.id ? "Emitindo..." : "Emitir Boleto/PIX"}
                                </button>
                              )
                            )}

                            {podeOperar && stEfetivo !== "AGUARDANDO_CONFIRMACAO" && (
                              <button
                                type="button"
                                disabled={processandoTituloId === t.id}
                                onClick={() => handleInformarPagamentoPendente(t)}
                                className="px-2 py-1 rounded-lg text-[10px] font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 cursor-pointer"
                                title="Marca AGUARDANDO_CONFIRMACAO (Zero Auto-Quitação)"
                              >
                                Informar Comprov.
                              </button>
                            )}

                            {podeOperar && (
                              <button
                                type="button"
                                onClick={() =>
                                  setModalBaixaManual({
                                    titulo: t,
                                    data_pagamento: hojeIsoLocal(),
                                    valor_pago: String(
                                      t.encargos_mora?.valor_atualizado ?? t.valor_liquido
                                    ),
                                    meio_liquidacao: "PIX_DIRETO_TESOURARIA",
                                    comprovante_referencia: "",
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 cursor-pointer"
                              >
                                Baixar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          ABA 4: GESTÃO DE INADIMPLÊNCIA & ACORDOS (financeiro.inadimplencia)
         ════════════════════════════════════════════════════════════════════════ */}
      {abaAtivaKey === "inadimplencia" && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-amber-50/90 border-2 border-amber-300 p-4 flex items-start gap-3 text-xs text-amber-950">
            <ShieldExclamationIcon className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-extrabold uppercase tracking-wider text-[11px] text-amber-900">
                Isolamento Estrito Pedagógico × Financeiro (Lei Federal nº 9.870/1999, Art. 6º & CDC Art. 42)
              </div>
              <p className="leading-relaxed">
                Nenhuma inadimplência bloqueia boletim escolar, realização de provas, acesso a conteúdos ou emissão de documentos de transferência durante o período letivo vigente, nem é exibida ao perfil do estudante menor. A trava automatizada atua <strong>exclusivamente na Rematrícula para {anoLetivo + 1}</strong> e na comunicação direta com o <strong>Responsável Financeiro</strong>.
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900">
              Carteira Vencida Atualizada Pro-Rata Die
            </h2>

            {carregandoAba ? (
              <div className="py-10 text-center text-slate-400 text-sm">
                Calculando encargos moratórios pro-rata die...
              </div>
            ) : (dadosInadimplencia?.devedores || []).length === 0 ? (
              <div className="py-10 text-center text-emerald-700 font-bold text-sm">
                ✓ Nenhuma parcela vencida em aberto para {anoLetivo}.
              </div>
            ) : (
              <div className="space-y-3.5">
                {dadosInadimplencia.devedores.map((dev) => (
                  <div
                    key={`${dev.contrato_id}_${dev.aluno_id}`}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-extrabold text-slate-900">
                            Responsável Financeiro: {dev.responsavel_nome}
                          </span>
                          <span className="text-xs font-semibold text-slate-600">
                            (CPF: {mascararCpfVisual(dev.responsavel_cpf)})
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-900 border border-rose-300">
                            Maior atraso: {dev.maior_atraso_dias} dia(s)
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Estudante vinculado: <strong>{dev.aluno_nome}</strong>{" "}
                          {dev.turma_nome ? `(${dev.turma_nome})` : ""} • Contrato{" "}
                          <span className="font-mono font-bold">{dev.numero_contrato}</span>
                        </div>
                        <div className="text-[11px] font-bold text-emerald-800 mt-1">
                          ✓ Pedagógico Vigente: {dev.impacto_regulamentado?.periodo_vigente_pedagogico} •{" "}
                          <span className="text-rose-800">
                            Rematrícula: {dev.impacto_regulamentado?.rematricula_proximo_ano}
                          </span>
                        </div>
                      </div>

                      <div className="text-right space-y-1.5">
                        <div className="text-xs text-slate-600">
                          Principal: {formatBRL(dev.total_principal)} • Multa CDC:{" "}
                          {formatBRL(dev.total_multa)} • Juros:{" "}
                          {formatBRL(dev.total_juros_pro_rata)}
                        </div>
                        <div className="text-lg font-extrabold text-rose-800">
                          Total Atualizado: {formatBRL(dev.total_atualizado)}
                        </div>
                        <button
                          type="button"
                          onClick={() => abrirModalRenegociacao(dev)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold text-white bg-amber-600 hover:bg-amber-700 shadow-sm cursor-pointer"
                        >
                          <HandThumbUpIcon className="w-4 h-4" />
                          Formalizar Acordo ({dev.qtd_parcelas_vencidas} parc.)
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {(dadosInadimplencia?.acordos || []).length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900">
                Histórico de Acordos & Renegociações Formalizadas
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-extrabold uppercase">
                      <th className="py-2 px-3">Acordo</th>
                      <th className="py-2 px-3">Responsável / Estudante</th>
                      <th className="py-2 px-3 text-right">Principal + Mora</th>
                      <th className="py-2 px-3 text-right">Desconto</th>
                      <th className="py-2 px-3 text-right">Total Acordado</th>
                      <th className="py-2 px-3 text-center">Parcelamento</th>
                      <th className="py-2 px-3 text-center">Boletos Antigos Cancelados</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {dadosInadimplencia.acordos.map((ac) => (
                      <tr key={ac.id}>
                        <td className="py-2 px-3 font-extrabold text-violet-900">#{ac.id}</td>
                        <td className="py-2 px-3">
                          <strong>{ac.responsavel_nome}</strong> • {ac.aluno_nome}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {formatBRL(
                            Number(ac.valor_principal_original || 0) +
                              Number(ac.valor_multa_calculada || 0) +
                              Number(ac.valor_juros_calculados || 0)
                          )}
                        </td>
                        <td className="py-2 px-3 text-right text-emerald-700 font-bold">
                          -{formatBRL(ac.desconto_concedido)}
                        </td>
                        <td className="py-2 px-3 text-right font-extrabold text-slate-900">
                          {formatBRL(ac.valor_total_acordado)}
                        </td>
                        <td className="py-2 px-3 text-center font-semibold">
                          {ac.quantidade_parcelas}x (1º venc. {formatDataBR(ac.primeiro_vencimento)})
                        </td>
                        <td className="py-2 px-3 text-center font-bold text-slate-700">
                          {Number(ac.boletos_asaas_cancelados || 0)} cancelado(s)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          ABA 5: FLUXO DE CAIXA & DRE ESCOLAR (financeiro.caixa_dre)
         ════════════════════════════════════════════════════════════════════════ */}
      {abaAtivaKey === "caixa_dre" && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-extrabold text-slate-700">Recorte da DRE:</span>
              <select
                value={filtroMesDre}
                onChange={(e) => setFiltroMesDre(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900"
              >
                <option value="">Consolidado Anual ({anoLetivo})</option>
                {MESES_LABEL.map((m) => (
                  <option key={m.num} value={m.num}>
                    {m.num}/{anoLetivo} — {m.nome}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={abrirNovoLancamentoCaixa}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-slate-900 hover:bg-slate-800 shadow-sm transition cursor-pointer"
            >
              <PlusIcon className="w-4 h-4" />
              Novo Lançamento de Caixa / Despesa
            </button>
          </div>

          {dadosCaixaDre?.relatorio && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* DRE Gerencial Estruturada */}
              <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2.5">
                <h3 className="text-base font-extrabold text-slate-900 border-b border-slate-200 pb-2">
                  DRE — Demonstração do Resultado do Exercício (
                  {filtroMesDre ? `${filtroMesDre}/${anoLetivo}` : `Anual ${anoLetivo}`})
                </h3>
                {[
                  {
                    label: "(+) Receita Bruta de Mensalidades Liquidadas",
                    val: dadosCaixaDre.relatorio.dre.receita_bruta_mensalidades,
                    cls: "text-slate-800",
                  },
                  {
                    label: "(+) Encargos Moratórios Recebidos",
                    val: dadosCaixaDre.relatorio.dre.encargos_mora_recebidos,
                    cls: "text-slate-700",
                  },
                  {
                    label: "(+) Outras Receitas Operacionais",
                    val: dadosCaixaDre.relatorio.dre.outras_receitas_operacionais,
                    cls: "text-slate-700",
                  },
                  {
                    label: "(-) Bolsas e Descontos Concedidos",
                    val: -Number(dadosCaixaDre.relatorio.dre.bolsas_e_descontos_concedidos || 0),
                    cls: "text-amber-800",
                  },
                  {
                    label: "(-) Tributos e Encargos sobre Receita",
                    val: -Number(dadosCaixaDre.relatorio.dre.tributos_sobre_receita || 0),
                    cls: "text-rose-700",
                  },
                  {
                    label: "(=) RECEITA OPERACIONAL LÍQUIDA",
                    val: dadosCaixaDre.relatorio.dre.receita_operacional_liquida,
                    cls: "font-extrabold text-slate-950 bg-slate-50 px-2 py-1 rounded",
                  },
                  {
                    label: "(-) Custos Diretos Pedagógicos e Folha Docente",
                    val: -Number(dadosCaixaDre.relatorio.dre.custos_pedagogicos_e_docentes || 0),
                    cls: "text-rose-700",
                  },
                  {
                    label: "(=) MARGEM BRUTA EDUCACIONAL",
                    val: dadosCaixaDre.relatorio.dre.margem_bruta_educacional,
                    cls: "font-extrabold text-blue-950 bg-blue-50/70 px-2 py-1 rounded",
                  },
                  {
                    label: "(-) Despesas de Infraestrutura e Utilidades",
                    val: -Number(
                      dadosCaixaDre.relatorio.dre.despesas_infraestrutura_operacionais || 0
                    ),
                    cls: "text-rose-700",
                  },
                  {
                    label: "(-) Despesas Administrativas, Secretaria e TI",
                    val: -Number(dadosCaixaDre.relatorio.dre.despesas_administrativas_e_ti || 0),
                    cls: "text-rose-700",
                  },
                  {
                    label: "(-) Captação e Comunicação",
                    val: -Number(dadosCaixaDre.relatorio.dre.despesas_comerciais_captacao || 0),
                    cls: "text-rose-700",
                  },
                  {
                    label: "(=) EBITDA ESCOLAR (Resultado Operacional)",
                    val: dadosCaixaDre.relatorio.dre.ebitda_escolar,
                    cls: "font-extrabold text-indigo-950 bg-indigo-50/70 px-2 py-1 rounded",
                  },
                  {
                    label: "(-) Tarifas Bancárias e Taxas de Liquidação",
                    val: -Number(dadosCaixaDre.relatorio.dre.despesas_financeiras_bancarias || 0),
                    cls: "text-rose-700",
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    className={`flex items-center justify-between text-xs sm:text-sm ${row.cls}`}
                  >
                    <span>{row.label}</span>
                    <span className="font-bold">{formatBRL(row.val)}</span>
                  </div>
                ))}

                <div className="pt-2 border-t-2 border-slate-900 flex items-center justify-between text-sm sm:text-base font-extrabold">
                  <span>(=) RESULTADO LÍQUIDO DO PERÍODO</span>
                  <span
                    className={
                      Number(dadosCaixaDre.relatorio.dre.resultado_liquido_periodo || 0) >= 0
                        ? "text-emerald-700"
                        : "text-rose-700"
                    }
                  >
                    {formatBRL(dadosCaixaDre.relatorio.dre.resultado_liquido_periodo)} (
                    {Number(dadosCaixaDre.relatorio.dre.margem_liquida_percentual || 0).toFixed(1)}
                    %)
                  </span>
                </div>
              </div>

              {/* Livro Caixa & Contas a Pagar */}
              <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <h3 className="text-base font-extrabold text-slate-900">
                    Lançamentos Operacionais & Contas a Pagar
                  </h3>
                  <span className="text-xs font-bold text-amber-800">
                    Previsto a pagar:{" "}
                    {formatBRL(dadosCaixaDre.relatorio.fluxo_caixa.contas_a_pagar_previstas)}
                  </span>
                </div>

                <div className="overflow-x-auto max-h-[420px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-extrabold uppercase">
                        <th className="py-2 px-2.5">Data</th>
                        <th className="py-2 px-2.5">Descrição / Categoria</th>
                        <th className="py-2 px-2.5 text-right">Valor</th>
                        <th className="py-2 px-2.5 text-center">Status</th>
                        <th className="py-2 px-2.5 text-center">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(dadosCaixaDre.lancamentos || []).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400">
                            Nenhum lançamento manual registrado neste período (as mensalidades pagas já alimentam a DRE automaticamente).
                          </td>
                        </tr>
                      ) : (
                        dadosCaixaDre.lancamentos.map((lc) => (
                          <tr key={lc.id} className="hover:bg-slate-50">
                            <td className="py-2 px-2.5 font-semibold text-slate-700">
                              {formatDataBR(lc.data_lancamento)}
                            </td>
                            <td className="py-2 px-2.5">
                              <div className="font-bold text-slate-900">{lc.descricao}</div>
                              <div className="text-[10px] text-slate-500">
                                {lc.categoria_codigo}
                                {lc.favorecido_pagador ? ` • ${lc.favorecido_pagador}` : ""}
                              </div>
                            </td>
                            <td
                              className={`py-2 px-2.5 text-right font-extrabold ${
                                lc.tipo === "RECEITA" ? "text-emerald-700" : "text-rose-700"
                              }`}
                            >
                              {lc.tipo === "RECEITA" ? "+" : "-"}
                              {formatBRL(lc.valor)}
                            </td>
                            <td className="py-2 px-2.5 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                  lc.status === "REALIZADO"
                                    ? "bg-emerald-100 text-emerald-900"
                                    : "bg-amber-100 text-amber-900"
                                }`}
                              >
                                {lc.status}
                              </span>
                            </td>
                            <td className="py-2 px-2.5 text-center">
                              <div className="inline-flex items-center gap-1">
                                {lc.status === "PREVISTO" && (
                                  <button
                                    type="button"
                                    onClick={() => handleEfetivarPrevistoCaixa(lc)}
                                    className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold cursor-pointer"
                                  >
                                    Efetivar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleExcluirLancamentoCaixa(lc)}
                                  className="p-1 rounded text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <TrashIcon className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL PRÊMIUM — COFRE BANCÁRIO BYOK (AES-256-GCM ZERO FALLBACK)
         ════════════════════════════════════════════════════════════════════════ */}
      {modalByokOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <KeyIcon className="w-5 h-5 text-emerald-300" />
                <div>
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-emerald-200">
                    Protocolo Bancário Zero-Trust • AES-256-GCM
                  </span>
                  <h3 className="text-base font-extrabold">
                    Credenciais BYOK da Instituição Particular
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalByokOpen(false)}
                className="p-1 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            <form onSubmit={handleSalvarByok} className="p-5 space-y-4 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-slate-700 leading-relaxed">
                <strong>Isolamento Bancário (BYOK):</strong> os valores das mensalidades caem diretamente na conta Asaas própria da escola. A chave é criptografada com <strong>AES-256-GCM</strong> e <strong>jamais</strong> faz fallback para a conta mestre da plataforma.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Modo de Cobrança</label>
                  <select
                    value={formByok.modo_cobranca}
                    onChange={(e) =>
                      setFormByok((p) => ({ ...p, modo_cobranca: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  >
                    <option value="ASAAS_BYOK">Asaas BYOK (Boleto FEBRABAN + PIX)</option>
                    <option value="DIRETO_MANUAL">Direto na Tesouraria (Sem Gateway)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ambiente Asaas</label>
                  <select
                    value={formByok.asaas_ambiente}
                    onChange={(e) =>
                      setFormByok((p) => ({ ...p, asaas_ambiente: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  >
                    <option value="PRODUCTION">Produção (api.asaas.com)</option>
                    <option value="SANDBOX">Homologação / Sandbox</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Chave de API Asaas da Escola ($aact_prod_... ou $aact_hmlg_...)
                </label>
                <input
                  type="text"
                  value={formByok.asaas_api_key}
                  onChange={(e) =>
                    setFormByok((p) => ({ ...p, asaas_api_key: e.target.value }))
                  }
                  placeholder="Cole a chave Asaas da escola (será criptografada com AES-256-GCM)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Multa Padrão CDC (% • Máx. 2,00%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="2.00"
                    value={formByok.multa_padrao_percentual}
                    onChange={(e) =>
                      setFormByok((p) => ({
                        ...p,
                        multa_padrao_percentual: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Juros Mora (% a.m. • Máx. 1,00%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="1.00"
                    value={formByok.juros_padrao_mensal_pct}
                    onChange={(e) =>
                      setFormByok((p) => ({
                        ...p,
                        juros_padrao_mensal_pct: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3 space-y-2">
                <div className="font-extrabold text-indigo-950">
                  Webhook Zero-Trust Exclusivo desta Escola:
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={configByok.webhook_url || ""}
                    className="flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      navigator.clipboard?.writeText(configByok.webhook_url || "")
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-indigo-700 text-white font-bold cursor-pointer"
                  >
                    Copiar URL
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-indigo-900">
                    Header <code>asaas-access-token</code>:{" "}
                    <strong>
                      {tokenWebhookUnico ||
                        configByok.asaas_webhook_token_masked ||
                        "Gerado automaticamente ao salvar"}
                    </strong>
                  </span>
                  <button
                    type="button"
                    disabled={salvandoByok}
                    onClick={handleRotacionarTokenWebhook}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white border border-indigo-300 text-indigo-900 hover:bg-indigo-100 cursor-pointer"
                  >
                    <ArrowPathIcon className="w-3.5 h-3.5" />
                    Gerar Novo Token
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalByokOpen(false)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={salvandoByok}
                  className="px-5 py-2 rounded-xl font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {salvandoByok ? "Criptografando..." : "Salvar Cofre BYOK"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL PRÊMIUM — CADASTRO / EDIÇÃO DE PLANO ESCOLAR
         ════════════════════════════════════════════════════════════════════════ */}
      {modalPlano && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-700 to-teal-700 text-white flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {modalPlano.id ? "Editar Plano Escolar" : `Novo Plano Escolar (${anoLetivo})`}
              </h3>
              <button
                type="button"
                onClick={() => setModalPlano(null)}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            <form onSubmit={handleSalvarPlano} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nome do Plano *</label>
                <input
                  type="text"
                  required
                  value={modalPlano.nome_plano}
                  onChange={(e) =>
                    setModalPlano((p) => ({ ...p, nome_plano: e.target.value }))
                  }
                  placeholder="Ex.: Ensino Fundamental Anos Finais — Regular 2026"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Etapa (Opcional)</label>
                  <select
                    value={modalPlano.etapa_id}
                    onChange={(e) =>
                      setModalPlano((p) => ({ ...p, etapa_id: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold text-slate-900"
                  >
                    <option value="">Todas as etapas</option>
                    {(apoio.etapas || []).map((et) => (
                      <option key={et.id} value={et.id}>
                        {et.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Turno</label>
                  <input
                    type="text"
                    value={modalPlano.turno}
                    onChange={(e) =>
                      setModalPlano((p) => ({ ...p, turno: e.target.value }))
                    }
                    placeholder="Ex.: Matutino / Integral"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Regime</label>
                  <select
                    value={modalPlano.regime_periodo}
                    onChange={(e) =>
                      setModalPlano((p) => ({
                        ...p,
                        regime_periodo: e.target.value,
                        quantidade_parcelas: e.target.value === "SEMESTRAL" ? 6 : 12,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  >
                    <option value="ANUAL">Anual</option>
                    <option value="SEMESTRAL">Semestral</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nº Parcelas</label>
                  <input
                    type="number"
                    min="1"
                    max="24"
                    value={modalPlano.quantidade_parcelas}
                    onChange={(e) =>
                      setModalPlano((p) => ({
                        ...p,
                        quantidade_parcelas: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Dia Venc.</label>
                  <input
                    type="number"
                    min="1"
                    max="28"
                    value={modalPlano.dia_vencimento_padrao}
                    onChange={(e) =>
                      setModalPlano((p) => ({
                        ...p,
                        dia_vencimento_padrao: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-emerald-800 mb-1">
                    Mensalidade (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={modalPlano.valor_mensalidade}
                    onChange={(e) =>
                      setModalPlano((p) => ({
                        ...p,
                        valor_mensalidade: e.target.value,
                      }))
                    }
                    placeholder="1250.00"
                    className="w-full rounded-xl border border-emerald-400 px-3 py-2 font-extrabold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Desc. Pontual (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={modalPlano.desconto_pontualidade_percentual}
                    onChange={(e) =>
                      setModalPlano((p) => ({
                        ...p,
                        desconto_pontualidade_percentual: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Desc. Irmãos (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={modalPlano.desconto_irmaos_percentual}
                    onChange={(e) =>
                      setModalPlano((p) => ({
                        ...p,
                        desconto_irmaos_percentual: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Multa Mora (% • Teto CDC: 2,00%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="2.00"
                    value={modalPlano.multa_percentual}
                    onChange={(e) =>
                      setModalPlano((p) => ({ ...p, multa_percentual: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Juros Mora (% a.m. • Teto: 1,00%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="1.00"
                    value={modalPlano.juros_mensal_percentual}
                    onChange={(e) =>
                      setModalPlano((p) => ({
                        ...p,
                        juros_mensal_percentual: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-950">
                <strong>LBI (Lei 13.146/2015 & ADI 5357 STF):</strong> o valor deste plano aplica-se de forma isonômica a todos os matriculados da etapa, sendo vedada sobretaxa para AEE/TEA.
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalPlano(null)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-700 bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoPlano}
                  className="px-5 py-2 rounded-xl font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {salvandoPlano ? "Salvando..." : "Salvar Plano"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL PRÊMIUM — NOVO CONTRATO FINANCEIRO
         ════════════════════════════════════════════════════════════════════════ */}
      {modalContrato && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-violet-700 to-indigo-700 text-white flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                Celebrar Contrato Financeiro ({anoLetivo})
              </h3>
              <button
                type="button"
                onClick={() => setModalContrato(null)}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            <form onSubmit={handleSalvarContrato} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Estudante *</label>
                <select
                  required
                  value={modalContrato.aluno_id}
                  onChange={(e) => {
                    const aid = Number(e.target.value);
                    const respVinc = (apoio.responsaveis_vinculos || []).find(
                      (r) => Number(r.aluno_id) === aid
                    );
                    setModalContrato((p) => ({
                      ...p,
                      aluno_id: e.target.value,
                      responsavel_financeiro_id: respVinc
                        ? String(respVinc.responsavel_id)
                        : "",
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                >
                  <option value="">Selecione o estudante...</option>
                  {(apoio.alunos || []).map((a) => (
                    <option key={a.aluno_id} value={a.aluno_id}>
                      {a.nome} {a.turma_nome ? `— ${a.turma_nome}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Responsável Financeiro (Titular CPF) *
                </label>
                <select
                  required
                  value={modalContrato.responsavel_financeiro_id}
                  onChange={(e) =>
                    setModalContrato((p) => ({
                      ...p,
                      responsavel_financeiro_id: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                >
                  <option value="">
                    {modalContrato.aluno_id
                      ? "Selecione o responsável vinculado..."
                      : "Selecione primeiro o estudante..."}
                  </option>
                  {(apoio.responsaveis_vinculos || [])
                    .filter((r) => Number(r.aluno_id) === Number(modalContrato.aluno_id))
                    .map((r) => (
                      <option key={`${r.responsavel_id}_${r.aluno_id}`} value={r.responsavel_id}>
                        {r.nome} — CPF: {mascararCpfVisual(r.cpf)}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Plano Escolar *</label>
                <select
                  required
                  value={modalContrato.plano_id}
                  onChange={(e) => {
                    const pl = planos.find((x) => String(x.id) === e.target.value);
                    setModalContrato((p) => ({
                      ...p,
                      plano_id: e.target.value,
                      quantidade_parcelas: pl ? pl.quantidade_parcelas : p.quantidade_parcelas,
                      dia_vencimento: pl ? pl.dia_vencimento_padrao : p.dia_vencimento,
                      valor_mensalidade_bruto: pl
                        ? String(pl.valor_mensalidade)
                        : p.valor_mensalidade_bruto,
                      multa_percentual: pl ? String(pl.multa_percentual) : p.multa_percentual,
                      juros_mensal_percentual: pl
                        ? String(pl.juros_mensal_percentual)
                        : p.juros_mensal_percentual,
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                >
                  <option value="">Selecione o plano...</option>
                  {planos
                    .filter((p) => Number(p.ativo) === 1)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome_plano} — {formatBRL(p.valor_mensalidade)} ({p.quantidade_parcelas}x)
                      </option>
                    ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Parcelas</label>
                  <input
                    type="number"
                    min="1"
                    max="24"
                    value={modalContrato.quantidade_parcelas}
                    onChange={(e) =>
                      setModalContrato((p) => ({
                        ...p,
                        quantidade_parcelas: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">1º Mês (1..12)</label>
                  <input
                    type="number"
                    min="1"
                    max="12"
                    value={modalContrato.mes_primeira_parcela}
                    onChange={(e) =>
                      setModalContrato((p) => ({
                        ...p,
                        mes_primeira_parcela: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Dia Venc.</label>
                  <input
                    type="number"
                    min="1"
                    max="28"
                    value={modalContrato.dia_vencimento}
                    onChange={(e) =>
                      setModalContrato((p) => ({ ...p, dia_vencimento: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Valor Bruto (R$)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={modalContrato.valor_mensalidade_bruto}
                    onChange={(e) =>
                      setModalContrato((p) => ({
                        ...p,
                        valor_mensalidade_bruto: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-emerald-800 mb-1">
                    Bolsa / Desc. (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={modalContrato.bolsa_desconto_percentual}
                    onChange={(e) =>
                      setModalContrato((p) => ({
                        ...p,
                        bolsa_desconto_percentual: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-emerald-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Motivo da Bolsa
                  </label>
                  <input
                    type="text"
                    value={modalContrato.motivo_desconto}
                    onChange={(e) =>
                      setModalContrato((p) => ({ ...p, motivo_desconto: e.target.value }))
                    }
                    placeholder="Ex.: Irmãos / Mérito"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold text-slate-900"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalContrato(null)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-700 bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoContrato}
                  className="px-5 py-2 rounded-xl font-extrabold text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-50 cursor-pointer"
                >
                  {salvandoContrato ? "Gerando Parcelas..." : "Firmar Contrato & Gerar Parcelas"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL PRÊMIUM — 2ª VIA BOLETO REGISTRADO FEBRABAN & PIX EMVCo OFICIAL
         ════════════════════════════════════════════════════════════════════════ */}
      {modalDetalhesCobranca && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-blue-800 to-indigo-800 text-white flex items-center justify-between">
              <div>
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-blue-200">
                  Cobrança Registrada Real • FEBRABAN & BACEN EMVCo
                </span>
                <h3 className="text-base font-extrabold">
                  {modalDetalhesCobranca.descricao}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalDetalhesCobranca(null)}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {modalDetalhesCobranca.pix_qrcode_base64 && (
                <div className="flex flex-col items-center gap-2">
                  <img
                    src={`data:image/png;base64,${modalDetalhesCobranca.pix_qrcode_base64}`}
                    alt="QR Code PIX Oficial"
                    className="w-44 h-44 rounded-xl border border-slate-200 p-2"
                  />
                </div>
              )}

              {modalDetalhesCobranca.pix_copia_cola && (
                <div className="space-y-1">
                  <label className="block font-extrabold text-slate-700">
                    PIX Copia-e-Cola (EMVCo Oficial):
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={modalDetalhesCobranca.pix_copia_cola}
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        navigator.clipboard?.writeText(modalDetalhesCobranca.pix_copia_cola)
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      <ClipboardDocumentIcon className="w-4 h-4" />
                      Copiar
                    </button>
                  </div>
                </div>
              )}

              {modalDetalhesCobranca.boleto_linha_digitavel && (
                <div className="space-y-1">
                  <label className="block font-extrabold text-slate-700">
                    Linha Digitável Registrada FEBRABAN:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={modalDetalhesCobranca.boleto_linha_digitavel}
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        navigator.clipboard?.writeText(
                          modalDetalhesCobranca.boleto_linha_digitavel
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-blue-700 text-white font-bold cursor-pointer"
                    >
                      Copiar
                    </button>
                  </div>
                </div>
              )}

              {modalDetalhesCobranca.boleto_url && (
                <a
                  href={modalDetalhesCobranca.boleto_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full text-center py-2.5 rounded-xl font-extrabold text-white bg-slate-900 hover:bg-slate-800"
                >
                  Abrir Boleto / Fatura Oficial
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL PRÊMIUM — BAIXA AUDITADA NA TESOURARIA
         ════════════════════════════════════════════════════════════════════════ */}
      {modalBaixaManual && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-emerald-700 to-teal-700 text-white flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                Confirmar Liquidação Auditada
              </h3>
              <button
                type="button"
                onClick={() => setModalBaixaManual(null)}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            <form onSubmit={handleConfirmarLiquidacaoManual} className="p-5 space-y-3.5 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="font-extrabold text-slate-900">
                  {modalBaixaManual.titulo.aluno_nome}
                </div>
                <div className="text-slate-600">
                  {modalBaixaManual.titulo.descricao}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Data Pagamento *</label>
                  <input
                    type="date"
                    required
                    value={modalBaixaManual.data_pagamento}
                    onChange={(e) =>
                      setModalBaixaManual((p) => ({ ...p, data_pagamento: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Valor Pago (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={modalBaixaManual.valor_pago}
                    onChange={(e) =>
                      setModalBaixaManual((p) => ({ ...p, valor_pago: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nº Comprovante / Autenticação PIX / NSU *
                </label>
                <input
                  type="text"
                  required
                  value={modalBaixaManual.comprovante_referencia}
                  onChange={(e) =>
                    setModalBaixaManual((p) => ({
                      ...p,
                      comprovante_referencia: e.target.value,
                    }))
                  }
                  placeholder="Ex.: E00000000202612291430..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalBaixaManual(null)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-700 bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
                >
                  Confirmar Liquidação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL PRÊMIUM — RENEGOCIAÇÃO & ACORDO DE INADIMPLÊNCIA
         ════════════════════════════════════════════════════════════════════════ */}
      {modalAcordo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-amber-600 to-orange-600 text-white flex items-center justify-between">
              <div>
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-100">
                  Renegociação c/ Cancelamento de Boletos Antigos no Asaas
                </span>
                <h3 className="text-base font-extrabold">
                  Formalizar Acordo — {modalAcordo.devedor.responsavel_nome}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalAcordo(null)}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            <form onSubmit={handleSalvarAcordo} className="p-5 space-y-3.5 text-xs">
              <div className="space-y-1.5 max-h-40 overflow-y-auto border border-slate-200 rounded-xl p-2.5">
                {modalAcordo.devedor.titulos.map((t) => {
                  const checked = modalAcordo.selecionadosIds.includes(Number(t.id));
                  return (
                    <label
                      key={t.id}
                      className="flex items-center justify-between gap-2 py-1 px-2 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const idN = Number(t.id);
                            setModalAcordo((p) => ({
                              ...p,
                              selecionadosIds: e.target.checked
                                ? [...p.selecionadosIds, idN]
                                : p.selecionadosIds.filter((x) => x !== idN),
                            }));
                          }}
                        />
                        <span className="font-semibold text-slate-800">
                          {t.competencia} (venc. {formatDataBR(t.data_vencimento)})
                        </span>
                      </span>
                      <strong className="text-rose-800">
                        {formatBRL(t.encargos_mora?.valor_atualizado ?? t.valor_liquido)}
                      </strong>
                    </label>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Desconto (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={modalAcordo.desconto_concedido}
                    onChange={(e) =>
                      setModalAcordo((p) => ({ ...p, desconto_concedido: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Parcelas Acordo</label>
                  <input
                    type="number"
                    min="1"
                    max="24"
                    value={modalAcordo.quantidade_parcelas}
                    onChange={(e) =>
                      setModalAcordo((p) => ({ ...p, quantidade_parcelas: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">1º Vencimento *</label>
                  <input
                    type="date"
                    required
                    value={modalAcordo.primeiro_vencimento}
                    onChange={(e) =>
                      setModalAcordo((p) => ({ ...p, primeiro_vencimento: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalAcordo(null)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-700 bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoAcordo || modalAcordo.selecionadosIds.length === 0}
                  className="px-5 py-2 rounded-xl font-extrabold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                >
                  {salvandoAcordo ? "Processando Acordo..." : "Confirmar Acordo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL PRÊMIUM — NOVO LANÇAMENTO DE CAIXA / DRE
         ════════════════════════════════════════════════════════════════════════ */}
      {modalLancamentoCaixa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                Novo Lançamento de Caixa / DRE
              </h3>
              <button
                type="button"
                onClick={() => setModalLancamentoCaixa(null)}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            <form onSubmit={handleSalvarLancamentoCaixa} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Categoria Contábil DRE *
                </label>
                <select
                  value={modalLancamentoCaixa.categoria_codigo}
                  onChange={(e) =>
                    setModalLancamentoCaixa((p) => ({
                      ...p,
                      categoria_codigo: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                >
                  {(apoio.categorias_dre || []).map((cat) => (
                    <option key={cat.codigo} value={cat.codigo}>
                      [{cat.tipo}] {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Descrição *</label>
                <input
                  type="text"
                  required
                  value={modalLancamentoCaixa.descricao}
                  onChange={(e) =>
                    setModalLancamentoCaixa((p) => ({ ...p, descricao: e.target.value }))
                  }
                  placeholder="Ex.: Folha Docente — Competência Maio"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={modalLancamentoCaixa.data_lancamento}
                    onChange={(e) =>
                      setModalLancamentoCaixa((p) => ({
                        ...p,
                        data_lancamento: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Valor (R$) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={modalLancamentoCaixa.valor}
                    onChange={(e) =>
                      setModalLancamentoCaixa((p) => ({ ...p, valor: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-extrabold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Situação</label>
                  <select
                    value={modalLancamentoCaixa.status}
                    onChange={(e) =>
                      setModalLancamentoCaixa((p) => ({ ...p, status: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold text-slate-900"
                  >
                    <option value="REALIZADO">Realizado</option>
                    <option value="PREVISTO">Previsto</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Favorecido / Fornecedor (Opcional)
                </label>
                <input
                  type="text"
                  value={modalLancamentoCaixa.favorecido_pagador}
                  onChange={(e) =>
                    setModalLancamentoCaixa((p) => ({
                      ...p,
                      favorecido_pagador: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold text-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalLancamentoCaixa(null)}
                  className="px-4 py-2 rounded-xl font-bold text-slate-700 bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoCaixa}
                  className="px-5 py-2 rounded-xl font-extrabold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {salvandoCaixa ? "Salvando..." : "Registrar no Caixa"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL PRÊMIUM UNIVERSAL — ALERTAS REGULATÓRIOS & CONFIRMAÇÕES
         ════════════════════════════════════════════════════════════════════════ */}
      {modalFeedback && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div
              className={`px-5 py-4 text-white flex items-center justify-between ${
                modalFeedback.tipo === "SUCESSO"
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600"
                  : modalFeedback.tipo === "ALERTA"
                  ? "bg-gradient-to-r from-amber-600 to-orange-600"
                  : "bg-gradient-to-r from-rose-700 to-red-600"
              }`}
            >
              <div className="flex items-center gap-2.5">
                {modalFeedback.tipo === "SUCESSO" ? (
                  <CheckCircleIcon className="w-6 h-6 text-white shrink-0" />
                ) : (
                  <ShieldExclamationIcon className="w-6 h-6 text-white shrink-0" />
                )}
                <div>
                  {modalFeedback.codigo && (
                    <span className="block text-[10px] font-mono font-extrabold uppercase text-white/90">
                      {modalFeedback.codigo}
                    </span>
                  )}
                  <h3 className="text-base font-extrabold leading-tight">
                    {modalFeedback.titulo}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalFeedback(null)}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {modalFeedback.mensagem}
              </p>

              {modalFeedback.modo === "CONFIRMACAO" ? (
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalFeedback(null)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const fn = modalFeedback.onConfirmar;
                      setModalFeedback(null);
                      if (fn) await fn();
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
                  >
                    {modalFeedback.textoConfirmar}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setModalFeedback(null)}
                  className="w-full py-2.5 rounded-xl text-xs font-extrabold text-white bg-slate-900 hover:bg-slate-800 cursor-pointer"
                >
                  Entendi
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
