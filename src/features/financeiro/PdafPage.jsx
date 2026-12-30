// src/features/financeiro/PdafPage.jsx
// ============================================================================
// EDUCA.MELHOR — Módulo Financeiro > Prestação de Contas PDAF (Padrão CLEAN + MODULAR)
// Fluxo progressivo e intuitivo (espelhando Conselho de Classe):
//   Passo A: Selecionar o Exercício (Marco Zero = 2025) e clicar no Trimestre (1º..4º)
//   Passo B: Visualizar os 4 Saldos do Trimestre e escolher a etapa modular:
//            - Exclusivo em 2025 / 1º Trimestre: [0. Saldo Reprogramado 2024]
//            - Em todos os trimestres: [1. Portarias & Emendas] [2. Rendimentos]
//              [3. Despesas Realizadas] [4. Espelho & Envio UNIAG]
//   Passo C: Executar a ação limpa apenas da etapa selecionada
// ============================================================================

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import {
  ArrowLeftIcon,
  BuildingLibraryIcon,
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  PaperAirplaneIcon,
  LockClosedIcon,
  LockOpenIcon,
  ArrowDownTrayIcon,
  DocumentArrowUpIcon,
  DocumentTextIcon,
  BanknotesIcon,
  EyeIcon,
  ShieldExclamationIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import api from "../../services/api";
import {
  formatBRL,
  formatDataBR,
  maskMoedaInput,
  numberToMoedaInput,
  parseMoedaInput,
  abrirDocumentoDossiePdaf,
  abrirDossieMescladoPdaf,
} from "./financeiroUtils";
import ModalUexPdaf from "./ModalUexPdaf";
import ModalPortariaPdaf from "./ModalPortariaPdaf";
import ModalAtasPortariaPdaf from "./ModalAtasPortariaPdaf";
import ModalDespesaPdaf from "./ModalDespesaPdaf";
import ModalRecursosPropriosPdaf from "./ModalRecursosPropriosPdaf";
import PillsDossiePdaf from "./PillsDossiePdaf";

const ANO_MARCO_ZERO = 2025;

const STATUS_META = {
  EM_ELABORACAO: {
    label: "Em elaboração",
    dot: "bg-slate-400",
    badge: "bg-slate-100 text-slate-700 border-slate-300",
  },
  ENVIADO_UNIAG: {
    label: "Enviado à UNIAG",
    dot: "bg-blue-500",
    badge: "bg-blue-100 text-blue-800 border-blue-300",
  },
  EM_ANALISE: {
    label: "UNIAG analisando...",
    dot: "bg-indigo-500",
    badge: "bg-indigo-100 text-indigo-800 border-indigo-300",
  },
  EM_DILIGENCIA: {
    label: "Em diligência (corrigir)",
    dot: "bg-amber-500",
    badge: "bg-amber-100 text-amber-900 border-amber-300",
  },
  VALIDADO_SEI: {
    label: "Validado p/ SEI",
    dot: "bg-emerald-500",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  CONFERIDO_UNIAG: {
    label: "UNIAG analisando...",
    dot: "bg-indigo-500",
    badge: "bg-indigo-100 text-indigo-800 border-indigo-300",
  },
};

const MODULOS_TRIMESTRE = [
  { key: "portarias", label: "1. Portarias & Emendas" },
  { key: "rendimentos", label: "2. Rendimentos" },
  { key: "despesas", label: "3. Despesas Realizadas" },
  { key: "envio", label: "4. Espelho & Envio UNIAG" },
];

export default function PdafPage() {
  const navigate = useNavigate();
  const anoCorrente = new Date().getFullYear();

  const [exercicio, setExercicio] = useState(anoCorrente);
  const [exerciciosDisponiveis, setExerciciosDisponiveis] = useState(() => {
    const lista = [];
    for (let a = anoCorrente + 1; a >= ANO_MARCO_ZERO; a--) {
      lista.push(a);
    }
    return lista;
  });
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);

  // Navegação Progressiva Clean + Modular
  const [trimestreSelecionado, setTrimestreSelecionado] = useState(null); // 1 | 2 | 3 | 4 | null
  const [etapaAtiva, setEtapaAtiva] = useState(null); // "reprogramado_2024" | "portarias" | "rendimentos" | "despesas" | "envio" | null

  // Modais
  const [modalUexOpen, setModalUexOpen] = useState(false);
  const [modalPortaria, setModalPortaria] = useState({
    aberto: false,
    item: null,
    modoReprogramado2024: false,
  });
  const [modalDespesa, setModalDespesa] = useState({
    aberto: false,
    item: null,
    rateio: false,
  });
  const [modalRecursoProprio, setModalRecursoProprio] = useState({
    aberto: false,
    item: null,
  });
  const [modalAtasPortaria, setModalAtasPortaria] = useState(null);
  const [confirmacaoExclusaoDespesa, setConfirmacaoExclusaoDespesa] = useState(null);
  const [excluindoDespesa, setExcluindoDespesa] = useState(false);
  const [confirmacaoExclusaoPortaria, setConfirmacaoExclusaoPortaria] = useState(null);
  const [excluindoPortaria, setExcluindoPortaria] = useState(false);
  const [confirmacaoExclusaoRp, setConfirmacaoExclusaoRp] = useState(null);
  const [erroExclusaoRp, setErroExclusaoRp] = useState(null);

  // Estado local da etapa 0 (Rendimento Reprogramado de 2024 — exclusivo de 2025 / 1º Tri: Custeio + Capital separados)
  const [rendReprog2024CustStr, setRendReprog2024CustStr] = useState("");
  const [rendReprog2024CapStr, setRendReprog2024CapStr] = useState("");
  const [salvandoRend2024, setSalvandoRend2024] = useState(false);

  // Estado local da etapa 2 (Rendimentos Mensais do Trimestre + Natureza Custeio/Capital + Extratos PDF)
  const [rendMesesStr, setRendMesesStr] = useState({});
  const [rendMesesNat, setRendMesesNat] = useState({});
  const [salvandoRend, setSalvandoRend] = useState(false);
  const [salvandoNatMes, setSalvandoNatMes] = useState(null);
  const [enviandoExtratos, setEnviandoExtratos] = useState(false);
  const [modalResultadoExtratos, setModalResultadoExtratos] = useState(null);
  const [confirmacaoExclusaoExtrato, setConfirmacaoExclusaoExtrato] = useState(null);
  const [removendoExtrato, setRemovendoExtrato] = useState(false);
  const inputExtratosRef = useRef(null);
  const inputAtaDiretaRef = useRef(null);
  const portariaAlvoAtaDiretaRef = useRef(null);
  const [enviandoAtaPortariaId, setEnviandoAtaPortariaId] = useState(null);

  // Estado local da etapa 4 (Envio Pré-SEI UNIAG)
  const [processoSeiPrestacao, setProcessoSeiPrestacao] = useState("");
  const [observacoesEscola, setObservacoesEscola] = useState("");
  const [enviandoUniag, setEnviandoUniag] = useState(false);
  const [baixandoPlanilha, setBaixandoPlanilha] = useState(false);
  const [confirmarRetomadaEdicao, setConfirmarRetomadaEdicao] = useState(false);
  const [reabrindoTrimestre, setReabrindoTrimestre] = useState(false);

  const carregarPdaf = useCallback(
    async (ano = exercicio, { silencioso = false } = {}) => {
      if (!silencioso) setCarregando(true);
      try {
        const { data } = await api.get("/api/financeiro/pdaf", {
          params: { exercicio: ano },
        });
        if (data?.ok) {
          setDados(data);
          if (
            Array.isArray(data.exercicios_disponiveis) &&
            data.exercicios_disponiveis.length > 0
          ) {
            setExerciciosDisponiveis(data.exercicios_disponiveis);
          }
          return data;
        }
        return null;
      } catch (err) {
        toast.error(
          err?.response?.data?.message || "Erro ao carregar dados do PDAF."
        );
        return null;
      } finally {
        if (!silencioso) setCarregando(false);
      }
    },
    [exercicio]
  );

  async function handleAbrirDespesaExistente(vinculo) {
    if (!vinculo) return;
    const anoAlvo = Number(vinculo.exercicio || exercicio);
    const triAlvo = Number(vinculo.trimestre || 1);

    let dadosRef = dados;
    if (anoAlvo !== Number(exercicio) || !dadosRef) {
      setExercicio(anoAlvo);
      dadosRef = await carregarPdaf(anoAlvo);
    }

    setTrimestreSelecionado(triAlvo);
    setEtapaAtiva("despesas");

    if (vinculo.bloqueado_edicao) {
      setModalDespesa({ aberto: false, item: null, rateio: false });
      toast(
        `Exibindo Compra ${vinculo.compra} no ${triAlvo}º Trimestre/${anoAlvo} (trimestre enviado/validado pela UNIAG).`,
        { icon: "🔒" }
      );
      return;
    }

    const listaBusca =
      dadosRef?.trimestres?.[triAlvo]?.despesas || dadosRef?.despesas || [];
    const encontrada = listaBusca.find(
      (d) => Number(d.id) === Number(vinculo.despesa_id)
    );

    if (encontrada) {
      setModalDespesa({ aberto: true, item: encontrada, rateio: false });
      toast.success(
        `Editando Compra ${encontrada.compra} (${triAlvo}º Trimestre/${anoAlvo}).`
      );
    } else {
      setModalDespesa({ aberto: false, item: null, rateio: false });
    }
  }

  useEffect(() => {
    carregarPdaf(exercicio);
  }, [exercicio, carregarPdaf]);

  const dadosTri = trimestreSelecionado
    ? dados?.trimestres?.[trimestreSelecionado] || null
    : null;

  const ehMarcoZeroTri1 =
    Number(exercicio) === ANO_MARCO_ZERO && trimestreSelecionado === 1;

  // Hidrata inputs de rendimentos e SEI ao selecionar trimestre
  useEffect(() => {
    if (!dadosTri || !dados) return;
    const natLegado0 =
      String(dados.rendimentos_natureza?.[0] || "CUSTEIO").toUpperCase() ===
      "CAPITAL"
        ? "CAPITAL"
        : "CUSTEIO";
    const valLegado0 = Number(dados.rendimentos_mensais?.[0] || 0);
    const repCust2024 =
      dados.reprogramado_2024?.rendimento_custeio !== undefined
        ? Number(dados.reprogramado_2024.rendimento_custeio || 0)
        : natLegado0 === "CAPITAL"
        ? 0
        : valLegado0;
    const repCap2024 =
      dados.reprogramado_2024?.rendimento_capital !== undefined
        ? Number(dados.reprogramado_2024.rendimento_capital || 0)
        : natLegado0 === "CAPITAL"
        ? valLegado0
        : 0;
    setRendReprog2024CustStr(numberToMoedaInput(repCust2024));
    setRendReprog2024CapStr(numberToMoedaInput(repCap2024));
    const mapM = {};
    const mapNat = {};
    for (const m of dadosTri.rendimentos?.meses || []) {
      mapM[m.mes] = numberToMoedaInput(m.valor || 0);
      mapNat[m.mes] =
        String(m.natureza || "CUSTEIO").toUpperCase() === "CAPITAL"
          ? "CAPITAL"
          : "CUSTEIO";
    }
    setRendMesesStr(mapM);
    setRendMesesNat(mapNat);
    setProcessoSeiPrestacao(dadosTri.prestacao?.processo_sei_prestacao || "");
    setObservacoesEscola(dadosTri.prestacao?.observacoes_escola || "");
  }, [trimestreSelecionado, dados, dadosTri]);

  // Garante que a aba exclusiva de 2024 nunca permaneça ativa fora de 2025 / 1º Tri
  useEffect(() => {
    if (!ehMarcoZeroTri1 && etapaAtiva === "reprogramado_2024") {
      setEtapaAtiva(null);
    }
  }, [ehMarcoZeroTri1, etapaAtiva]);

  const handleSelecionarTrimestre = (tri) => {
    setTrimestreSelecionado(tri);
    setEtapaAtiva(null);
  };

  async function handleSalvarRendimento2024(e) {
    e.preventDefault();
    if (!ehMarcoZeroTri1) return;
    setSalvandoRend2024(true);
    try {
      await api.put("/api/financeiro/pdaf/rendimentos", {
        exercicio: ANO_MARCO_ZERO,
        itens: [
          {
            mes: 0,
            valor_custeio: parseMoedaInput(rendReprog2024CustStr),
            valor_capital: parseMoedaInput(rendReprog2024CapStr),
          },
        ],
      });
      toast.success("Saldo de Rendimento de 2024 salvo com sucesso!");
      await carregarPdaf(exercicio);
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          "Erro ao salvar o Saldo de Rendimento de 2024."
      );
    } finally {
      setSalvandoRend2024(false);
    }
  }

  async function handleSalvarRendimentos(e) {
    e.preventDefault();
    if (!dadosTri) return;
    setSalvandoRend(true);
    try {
      const itens = (dadosTri.rendimentos?.meses || []).map((m) => ({
        mes: m.mes,
        valor: parseMoedaInput(rendMesesStr[m.mes] || ""),
        natureza: rendMesesNat[m.mes] === "CAPITAL" ? "CAPITAL" : "CUSTEIO",
      }));
      await api.put("/api/financeiro/pdaf/rendimentos", {
        exercicio,
        itens,
      });
      toast.success("Rendimentos mensais do trimestre salvos!");
      await carregarPdaf(exercicio, { silencioso: true });
    } catch (err) {
      setErroExclusaoRp({
        titulo: "Não Foi Possível Salvar os Rendimentos",
        mensagem:
          err?.response?.data?.message || "Erro ao salvar rendimentos.",
      });
    } finally {
      setSalvandoRend(false);
    }
  }

  async function handleAlternarNaturezaMes(mesNum, novaNatureza) {
    if (bloqueado || !dadosTri) return;
    const natLimpa = novaNatureza === "CAPITAL" ? "CAPITAL" : "CUSTEIO";
    const natAnterior = rendMesesNat[mesNum] === "CAPITAL" ? "CAPITAL" : "CUSTEIO";
    if (natLimpa === natAnterior) return;

    setRendMesesNat((prev) => ({ ...prev, [mesNum]: natLimpa }));
    setSalvandoNatMes(mesNum);
    try {
      const valorAtual = parseMoedaInput(rendMesesStr[mesNum] || "");
      await api.put("/api/financeiro/pdaf/rendimentos", {
        exercicio,
        itens: [
          {
            mes: mesNum,
            valor: valorAtual,
            natureza: natLimpa,
          },
        ],
      });
      await carregarPdaf(exercicio, { silencioso: true });
    } catch (err) {
      setRendMesesNat((prev) => ({ ...prev, [mesNum]: natAnterior }));
      setErroExclusaoRp({
        titulo: "Erro ao Atualizar Destinação do Rendimento",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível alterar a classificação entre Custeio e Capital.",
      });
    } finally {
      setSalvandoNatMes(null);
    }
  }

  async function handleUploadExtratosPdf(e) {
    const fileList = Array.from(e.target.files || []);
    e.target.value = "";
    if (fileList.length === 0 || bloqueado) return;

    const formData = new FormData();
    formData.append("exercicio", String(exercicio));
    if (trimestreSelecionado) {
      formData.append("trimestre", String(trimestreSelecionado));
    }
    for (const file of fileList) {
      formData.append("extratos", file);
    }

    setEnviandoExtratos(true);
    try {
      const { data } = await api.post(
        "/api/financeiro/pdaf/rendimentos/extratos",
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
          timeout: 60000,
        }
      );

      const importados = Array.isArray(data?.importados) ? data.importados : [];
      const anosImportados = Array.from(
        new Set(importados.map((it) => Number(it.ano)).filter(Boolean))
      );
      const anoRecarregar =
        anosImportados.length === 1 && !anosImportados.includes(Number(exercicio))
          ? anosImportados[0]
          : exercicio;

      if (Number(anoRecarregar) !== Number(exercicio)) {
        setExercicio(Number(anoRecarregar));
      }
      await carregarPdaf(anoRecarregar, { silencioso: true });

      if (
        importados.length > 0 &&
        importados.every((it) => it.fora_trimestre_selecionado) &&
        importados.every((it) => it.trimestre === importados[0].trimestre)
      ) {
        setTrimestreSelecionado(Number(importados[0].trimestre));
        setEtapaAtiva("rendimentos");
      }

      setModalResultadoExtratos({
        totalArquivos: Number(data?.total_arquivos || fileList.length),
        importados,
      });
    } catch (err) {
      setErroExclusaoRp({
        titulo: "Falha ao Importar Extrato(s) BRB",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível ler os arquivos PDF enviados. Verifique se são extratos oficiais em PDF exportados do portal BRB PDAF.",
      });
    } finally {
      setEnviandoExtratos(false);
    }
  }

  async function handleConfirmarRemocaoExtrato(zerarValor = true) {
    if (!confirmacaoExclusaoExtrato?.extratoId) return;
    setRemovendoExtrato(true);
    try {
      await api.delete(
        `/api/financeiro/pdaf/documentos/${confirmacaoExclusaoExtrato.extratoId}`,
        {
          params: { zerar_valor: zerarValor ? "1" : "0" },
        }
      );
      setConfirmacaoExclusaoExtrato(null);
      await carregarPdaf(exercicio, { silencioso: true });
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        "Não foi possível remover o extrato mensal.";
      setConfirmacaoExclusaoExtrato(null);
      setErroExclusaoRp({
        titulo: "Remoção de Extrato Bloqueada",
        mensagem: msg,
      });
    } finally {
      setRemovendoExtrato(false);
    }
  }

  async function handleVisualizarAtaPortaria(ataDocs = []) {
    if (!Array.isArray(ataDocs) || ataDocs.length === 0) return;
    try {
      if (ataDocs.length === 1) {
        await abrirDocumentoDossiePdaf(api, ataDocs[0].id);
      } else {
        await abrirDossieMescladoPdaf(
          api,
          ataDocs.map((d) => d.id)
        );
      }
    } catch (err) {
      setErroExclusaoRp({
        titulo: "Erro ao Abrir Ata de Prioridades",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível visualizar a Ata de Prioridades desta portaria.",
      });
    }
  }

  function iniciarUploadAtaDiretaPortaria(portariaId, numeroPortaria) {
    if (bloqueado || !portariaId) return;
    portariaAlvoAtaDiretaRef.current = {
      id: Number(portariaId),
      numero: numeroPortaria || "",
    };
    inputAtaDiretaRef.current?.click();
  }

  async function handleUploadAtaDiretaChange(e) {
    const arquivos = Array.from(e.target.files || []);
    e.target.value = "";
    const alvo = portariaAlvoAtaDiretaRef.current;
    portariaAlvoAtaDiretaRef.current = null;
    if (!alvo?.id || arquivos.length === 0 || bloqueado) return;

    const formData = new FormData();
    formData.append("exercicio_contexto", String(exercicio));
    if (trimestreSelecionado) {
      formData.append("trimestre_contexto", String(trimestreSelecionado));
    }
    for (const f of arquivos) {
      formData.append("ata_files", f);
    }

    setEnviandoAtaPortariaId(alvo.id);
    try {
      const { data } = await api.post(
        `/api/financeiro/pdaf/portarias/${alvo.id}/ata`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
          timeout: 60000,
        }
      );
      toast.success(
        data?.message ||
          `Ata de Prioridades anexada à Portaria ${alvo.numero}!`
      );
      await carregarPdaf(exercicio, { silencioso: true });
    } catch (err) {
      setErroExclusaoRp({
        titulo: "Falha ao Anexar Ata de Prioridades",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível enviar o arquivo da Ata de Prioridades.",
      });
    } finally {
      setEnviandoAtaPortariaId(null);
    }
  }

  function handleExcluirPortaria(portariaId, numero) {
    if (!portariaId) return;
    setConfirmacaoExclusaoPortaria({ id: Number(portariaId), numero: numero || "" });
  }

  async function handleConfirmarExclusaoPortaria() {
    if (!confirmacaoExclusaoPortaria?.id) return;
    const alvo = confirmacaoExclusaoPortaria;
    setExcluindoPortaria(true);
    try {
      await api.delete(`/api/financeiro/pdaf/portarias/${alvo.id}`);
      setConfirmacaoExclusaoPortaria(null);
      await carregarPdaf(exercicio, { silencioso: true });
    } catch (err) {
      setConfirmacaoExclusaoPortaria(null);
      setErroExclusaoRp({
        titulo: "Exclusão de Portaria Bloqueada",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível remover esta portaria.",
      });
    } finally {
      setExcluindoPortaria(false);
    }
  }

  function handleExcluirDespesa(desp) {
    if (!desp?.id) return;
    const todasDespesas = dadosTri?.despesas || dados?.despesas || [];
    const irmasRateio = desp.grupo_rateio_uid
      ? todasDespesas.filter((x) => x.grupo_rateio_uid === desp.grupo_rateio_uid)
      : [desp];
    const valorParcela =
      Number(desp.valor_custeio || 0) + Number(desp.valor_capital || 0);
    const valorTotalCompra = irmasRateio.reduce(
      (acc, x) => acc + Number(x.valor_custeio || 0) + Number(x.valor_capital || 0),
      0
    );
    setConfirmacaoExclusaoDespesa({
      item: desp,
      ehRateio: irmasRateio.length > 1,
      qtdParcelas: irmasRateio.length,
      irmasRateio,
      valorParcela,
      valorTotalCompra,
    });
  }

  async function handleConfirmarExclusaoDespesa(escopo = "grupo") {
    if (!confirmacaoExclusaoDespesa?.item?.id) return;
    const alvo = confirmacaoExclusaoDespesa.item;
    setExcluindoDespesa(true);
    try {
      await api.delete(`/api/financeiro/pdaf/despesas/${alvo.id}`, {
        params: { escopo },
      });
      setConfirmacaoExclusaoDespesa(null);
      await carregarPdaf(exercicio, { silencioso: true });
    } catch (err) {
      setConfirmacaoExclusaoDespesa(null);
      setErroExclusaoRp({
        titulo: "Não Foi Possível Excluir o Lançamento",
        mensagem:
          err?.response?.data?.message ||
          "Erro ao excluir a despesa selecionada.",
      });
    } finally {
      setExcluindoDespesa(false);
    }
  }

  async function handleConfirmarExclusaoRecursoProprio() {
    if (!confirmacaoExclusaoRp?.id) return;
    const alvo = confirmacaoExclusaoRp;
    setConfirmacaoExclusaoRp(null);
    try {
      await api.delete(`/api/financeiro/pdaf/recursos-proprios/${alvo.id}`);
      await carregarPdaf(exercicio);
    } catch (err) {
      setErroExclusaoRp(
        err?.response?.data?.message ||
          "Não foi possível remover o registro de Recursos Próprios."
      );
    }
  }

  async function handleEnviarUniag() {
    if (!trimestreSelecionado) return;
    if (dadosTri?.pode_enviar_ordem === false) {
      setErroExclusaoRp({
        titulo: "Ordem Cronológica Obrigatória",
        mensagem:
          dadosTri.motivo_bloqueio_ordem_envio ||
          "Envie os trimestres anteriores em ordem cronológica antes de submeter este trimestre à UNIAG.",
      });
      return;
    }
    setEnviandoUniag(true);
    try {
      const { data } = await api.post(
        `/api/financeiro/pdaf/trimestres/${trimestreSelecionado}/enviar`,
        {
          exercicio,
          processo_sei_prestacao: processoSeiPrestacao.trim() || null,
          observacoes_escola: observacoesEscola.trim() || null,
        }
      );
      toast.success(data?.message || "Trimestre enviado à UNIAG!");
      await carregarPdaf(exercicio);
    } catch (err) {
      if (err?.response?.status === 409) {
        await carregarPdaf(exercicio);
      }
      setErroExclusaoRp({
        titulo: "Envio Bloqueado pela Governança Contábil",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível enviar o trimestre para a UNIAG.",
      });
    } finally {
      setEnviandoUniag(false);
    }
  }

  async function handleConfirmarReabrirTrimestre() {
    if (!trimestreSelecionado) return;
    setReabrindoTrimestre(true);
    try {
      await api.post(
        `/api/financeiro/pdaf/trimestres/${trimestreSelecionado}/reabrir`,
        { exercicio }
      );
      setConfirmarRetomadaEdicao(false);
      toast.success("Edição retomada para ajustes.");
      await carregarPdaf(exercicio);
    } catch (err) {
      setConfirmarRetomadaEdicao(false);
      await carregarPdaf(exercicio);
      setErroExclusaoRp({
        titulo: "Retomada de Edição Bloqueada",
        mensagem:
          err?.response?.data?.message ||
          "A UNIAG já iniciou a análise deste trimestre ou há um trimestre posterior em conferência.",
      });
    } finally {
      setReabrindoTrimestre(false);
    }
  }

  async function handleExportarPdfSei({ visualizar = false } = {}) {
    setBaixandoPlanilha(true);
    const tri = trimestreSelecionado || 1;
    try {
      const response = await api.get("/api/financeiro/pdaf/exportar-pdf", {
        params: {
          exercicio,
          trimestre: tri,
          disposition: visualizar ? "inline" : "attachment",
        },
        responseType: "blob",
        timeout: 90000,
      });
      const blob = new Blob([response.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      if (visualizar) {
        const win = window.open(url, "_blank", "noopener,noreferrer");
        if (!win) {
          const link = document.createElement("a");
          link.href = url;
          link.setAttribute("download", `SEI_PDAF_${exercicio}_${tri}TRI.pdf`);
          document.body.appendChild(link);
          link.click();
          link.remove();
        }
        setTimeout(() => window.URL.revokeObjectURL(url), 60000);
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", `SEI_PDAF_${exercicio}_${tri}TRI.pdf`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
      }
    } catch (err) {
      setErroExclusaoRp({
        titulo: "Erro ao Gerar PDF Oficial para o SEI-GDF",
        mensagem:
          err?.response?.data?.message ||
          "Não foi possível gerar o demonstrativo oficial em PDF deste trimestre. Tente novamente em instantes.",
      });
    } finally {
      setBaixandoPlanilha(false);
    }
  }

  const uex = dados?.uex || {};
  const portariasCadastradas = dados?.portarias || [];
  const reprogramado2024 = dados?.reprogramado_2024 || {
    custeio: 0,
    capital: 0,
    rendimento: 0,
    total: 0,
    portarias: [],
  };
  const portarias2024 = reprogramado2024.portarias || [];

  const bloqueado = Boolean(dadosTri?.bloqueado_edicao);
  const bloqueadoPorCascata = Boolean(dadosTri?.bloqueado_por_cascata);
  const statusPodeEnviar =
    dadosTri?.status === "EM_ELABORACAO" ||
    dadosTri?.status === "EM_DILIGENCIA";
  const podeFormalizarEnvio =
    statusPodeEnviar && dadosTri?.pode_enviar_ordem !== false;
  const statusAtualMeta = bloqueadoPorCascata
    ? {
        label: `Bloqueado (${dadosTri?.trimestre_bloqueador_curto || "Cascata"})`,
        badge: "bg-amber-100 text-amber-900 border-amber-300",
        dot: "bg-amber-500",
      }
    : STATUS_META[dadosTri?.status || "EM_ELABORACAO"] ||
      STATUS_META.EM_ELABORACAO;

  const chipsEtapas = ehMarcoZeroTri1
    ? [
        {
          key: "reprogramado_2024",
          label: "0. Saldo Reprogramado 2024",
          especial2024: true,
        },
        ...MODULOS_TRIMESTRE,
      ]
    : MODULOS_TRIMESTRE;

  function renderizarSeloCredito(dataCredito, onInformar = null) {
    if (dataCredito) {
      return (
        <span className="text-[10px] font-bold text-slate-500 block mt-0.5">
          💳 Crédito em conta: {formatDataBR(dataCredito)}
        </span>
      );
    }
    if (onInformar && !bloqueado) {
      return (
        <button
          type="button"
          onClick={onInformar}
          className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 transition cursor-pointer"
          title="Informe a data em que o recurso entrou na conta bancária da escola"
        >
          ⚠ Informar data do crédito
        </button>
      );
    }
    return (
      <span className="text-[10px] font-extrabold text-amber-700 block mt-0.5">
        ⚠ Data do crédito pendente
      </span>
    );
  }

  function renderizarSeloAtaPortaria(
    linhaOuPortaria,
    cadOriginal = null,
    _veioDeAnoAnterior = false
  ) {
    if (!linhaOuPortaria || linhaOuPortaria.eh_recurso_proprio_sistema) {
      return null;
    }
    const atas = Array.isArray(linhaOuPortaria.ata_documentos)
      ? linhaOuPortaria.ata_documentos
      : Array.isArray(cadOriginal?.ata_documentos)
      ? cadOriginal.ata_documentos
      : [];
    const qtdAtas =
      Number(linhaOuPortaria.atas_eventos_count || 0) ||
      (Array.isArray(linhaOuPortaria.atas_eventos) &&
      linhaOuPortaria.atas_eventos.length > 0
        ? linhaOuPortaria.atas_eventos.length
        : atas.length > 0
        ? new Set(atas.map((a) => a.lote_uid || `DOC_${a.id}`)).size
        : 0);

    const payloadModalAtas = {
      ...linhaOuPortaria,
      portaria_id: Number(
        linhaOuPortaria.portaria_id || linhaOuPortaria.id || 0
      ),
      ata_documentos: atas,
    };

    if (atas.length > 0) {
      return (
        <div className="mt-1 flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => {
              if (qtdAtas > 1) {
                setModalAtasPortaria(payloadModalAtas);
              } else {
                handleVisualizarAtaPortaria(atas);
              }
            }}
            title={
              qtdAtas > 1
                ? `Esta verba possui ${qtdAtas} Atas (ex.: Inicial + Saldo Remanescente). Clique para consultar todas.`
                : `Visualizar Ata de Prioridades: ${atas[0].nome_original}`
            }
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
          >
            <EyeIcon className="w-3 h-3" />
            <span>
              {qtdAtas > 1
                ? `Atas de Prioridades (${qtdAtas})`
                : "Ata de Prioridades"}
            </span>
          </button>

          {!bloqueado && (
            <button
              type="button"
              onClick={() => setModalAtasPortaria(payloadModalAtas)}
              title="Anexar nova Ata nesta verba (ex.: ata para utilização de saldo remanescente) ou gerenciar atas"
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-600 hover:text-white transition cursor-pointer"
            >
              <PlusIcon className="w-2.5 h-2.5" />
              <span>Nova Ata</span>
            </button>
          )}
        </div>
      );
    }

    if (!bloqueado) {
      return (
        <div className="mt-1">
          <button
            type="button"
            onClick={() => setModalAtasPortaria(payloadModalAtas)}
            title="Importar Ata de Prioridades assinada pelo corpo diretivo"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-600 hover:text-white transition cursor-pointer"
          >
            <DocumentArrowUpIcon className="w-3 h-3" />
            <span>+ Anexar Ata de Prioridades</span>
          </button>
        </div>
      );
    }

    const ehMarcoZero2024 = Boolean(
      linhaOuPortaria.eh_origem_2024 ||
        (linhaOuPortaria.eh_reprogramado &&
          !linhaOuPortaria.eh_transporte_anual)
    );
    if (!ehMarcoZero2024) {
      return (
        <span className="mt-1 inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
          Sem Ata anexada
        </span>
      );
    }

    return null;
  }

  function renderizarSeloOrigemLinha(l) {
    const zeradaNesteTrimestre =
      Math.round(Number(l.saldo_total || 0) * 100) === 0 &&
      Math.round(
        (Number(l.credito_custeio || 0) + Number(l.credito_capital || 0)) * 100
      ) > 0;
    const somaRessarcTri =
      Number(l.ressarcimento_custeio || 0) +
      Number(l.ressarcimento_capital || 0);

    let seloOrigem = null;
    if (l.eh_recurso_proprio_sistema) {
      seloOrigem = (
        <span className="text-[10px] font-bold text-teal-700 block">
          🏦 Rubrica alimentada por Recursos Próprios da UEx
        </span>
      );
    } else if (l.origem_credito?.startsWith("SALDO_TRI_")) {
      seloOrigem = (
        <span className="text-[10px] font-bold text-blue-700 block">
          ↩ Saldo transportado do {trimestreSelecionado - 1}º Trimestre
        </span>
      );
    } else if (l.origem_credito?.startsWith("SALDO_ANO_")) {
      const anoAnt = l.ano_transporte_origem || exercicio - 1;
      seloOrigem = (
        <span className="text-[10px] font-bold text-indigo-700 block">
          ↩ Saldo transportado automaticamente do Exercício {anoAnt}
        </span>
      );
    } else if (
      l.origem_credito === "REPROGRAMADO_2024" ||
      l.origem_credito === "REPROGRAMADO_ANO_ANTERIOR"
    ) {
      seloOrigem = (
        <span className="text-[10px] font-bold text-amber-700 block">
          ↩ Saldo reprogramado de 2024
          {l.data_portaria ? ` • Portaria de ${formatDataBR(l.data_portaria)}` : ""}
        </span>
      );
    }

    const mostrarRessarc = somaRessarcTri > 0 && !l.eh_recurso_proprio_sistema;

    if (!seloOrigem && !zeradaNesteTrimestre && !mostrarRessarc) return null;

    return (
      <>
        {seloOrigem}
        {mostrarRessarc && (
          <span className="text-[10px] font-extrabold text-teal-800 block mt-0.5">
            ✚ Recomposição c/ Recursos Próprios neste trimestre:{" "}
            {formatBRL(somaRessarcTri)}
          </span>
        )}
        {zeradaNesteTrimestre && (
          <span className="text-[10px] font-extrabold text-emerald-700 block mt-0.5">
            ✓ Saldo zerado neste trimestre (encerrada para os próximos trimestres)
          </span>
        )}
      </>
    );
  }

  return (
    <div className="p-4 sm:p-6 w-full max-w-[1800px] mx-auto">
      {/* Barra Discreta de Navegação + Caixa Escolar (UEx) */}
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          onClick={() => navigate("/financeiro")}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 shadow-xs transition cursor-pointer"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          Voltar
        </button>

        <button
          type="button"
          onClick={() => setModalUexOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-white text-blue-900 border border-blue-200 hover:bg-blue-50 shadow-xs transition cursor-pointer"
        >
          <BuildingLibraryIcon className="w-4 h-4 text-blue-700" />
          <span>{uex.cnpj ? `UEx: ${uex.cnpj}` : "Configurar Caixa Escolar (UEx)"}</span>
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          NÍVEL 1 (CLEAN): TÍTULO + EXERCÍCIO + 4 BOTÕES DE TRIMESTRE
         ══════════════════════════════════════════════════════════════════════ */}
      <h1
        className="text-4xl sm:text-5xl font-bold text-center text-blue-900 mb-5"
        style={{ fontFamily: "'Montserrat', sans-serif" }}
      >
        PDAF — Prestação de Contas
      </h1>

      {/* Seletor Centralizado de Exercício */}
      <div className="flex justify-center mb-8">
        <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-lg shadow-sm border border-blue-200">
          <label
            htmlFor="filtro-exercicio-pdaf"
            className="text-sm font-semibold text-gray-700"
          >
            Exercício:
          </label>
          <select
            id="filtro-exercicio-pdaf"
            value={exercicio}
            onChange={(e) => {
              setExercicio(Number(e.target.value));
              setTrimestreSelecionado(null);
              setEtapaAtiva(null);
            }}
            className="border rounded px-2 py-1 text-sm font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            {exerciciosDisponiveis.map((ano) => (
              <option key={ano} value={ano}>
                {ano}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4 Botões Principais dos Trimestres (Estilo Conselho de Classe) */}
      <div className="flex flex-wrap justify-center gap-4 mb-9">
        {[1, 2, 3, 4].map((tri) => {
          const infoTri = dados?.trimestres?.[tri];
          const st = infoTri?.status || "EM_ELABORACAO";
          const bloqCascataCard = Boolean(infoTri?.bloqueado_por_cascata);
          const stMeta = bloqCascataCard
            ? {
                label: `Bloqueado (${infoTri?.trimestre_bloqueador_curto || "Cascata"})`,
                dot: "bg-amber-500",
              }
            : STATUS_META[st] || STATUS_META.EM_ELABORACAO;
          const ativo = trimestreSelecionado === tri;

          return (
            <button
              key={tri}
              type="button"
              onClick={() => handleSelecionarTrimestre(tri)}
              className={`px-7 py-4 text-lg sm:text-xl font-semibold rounded-xl shadow-md transition transform hover:scale-105 cursor-pointer flex flex-col items-center min-w-[175px] ${
                ativo
                  ? "bg-green-600 text-white"
                  : "bg-white text-blue-800 border border-blue-400 hover:bg-blue-100"
              }`}
            >
              <span>{tri}º Trimestre</span>
              <span
                className={`mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                  ativo
                    ? "text-green-100"
                    : bloqCascataCard
                    ? "text-amber-800"
                    : "text-slate-500"
                }`}
              >
                {bloqCascataCard ? (
                  <LockClosedIcon
                    className={`w-3 h-3 shrink-0 ${
                      ativo ? "text-white" : "text-amber-600"
                    }`}
                  />
                ) : (
                  <span
                    className={`w-2 h-2 rounded-full ${
                      ativo ? "bg-white" : stMeta.dot
                    }`}
                  />
                )}
                {stMeta.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          NÍVEL 2 (MODULAR): SALDOS DO TRIMESTRE + CHIPS DE ETAPAS
         ══════════════════════════════════════════════════════════════════════ */}
      {trimestreSelecionado && dadosTri && (
        <div className="space-y-7">
          {/* Alerta de Bloqueio de Edição por Cascata Contábil (Trimestre Posterior Enviado/Analisado na UNIAG) */}
          {bloqueadoPorCascata && (
            <div className="bg-amber-50/95 border border-amber-300 rounded-xl p-4 max-w-5xl mx-auto flex items-start gap-3 shadow-xs">
              <LockClosedIcon className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-950">
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                  Edição Bloqueada por Cascata Contábil — Proteção do Saldo Reprogramado
                </div>
                <p className="mt-1 leading-relaxed">
                  {dadosTri.motivo_bloqueio_cascata ||
                    "Um trimestre posterior já foi enviado ou está em conferência na UNIAG. Para preservar o Saldo Reprogramado subsequente, os lançamentos deste trimestre estão bloqueados para alteração."}
                </p>
              </div>
            </div>
          )}

          {/* Alerta caso a UNIAG tenha devolvido em Diligência */}
          {dadosTri.status === "EM_DILIGENCIA" &&
            dadosTri.prestacao?.parecer_uniag && (
              <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 flex items-start gap-3 shadow-xs">
                <ExclamationTriangleIcon className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                    Diligência Apontada pela UNIAG / CRE — Ajuste Solicitado
                  </div>
                  <p className="text-sm text-amber-950 mt-1 whitespace-pre-line">
                    {dadosTri.prestacao.parecer_uniag}
                  </p>
                </div>
              </div>
            )}

          {/* Faixa Enxuta dos 4 Saldos do Trimestre (Linha 6 da Planilha Oficial) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 max-w-5xl mx-auto">
            {[
              {
                titulo: "SALDO PDAF ORDINÁRIO",
                valor: dadosTri.saldos_topo?.ordinario,
                cor: "text-blue-900",
              },
              {
                titulo: "SALDO EMENDA PARLAMENTAR",
                valor: dadosTri.saldos_topo?.emenda,
                cor: "text-blue-900",
              },
              {
                titulo: "SALDO RENDIMENTO",
                valor: dadosTri.saldos_topo?.rendimento,
                cor: "text-blue-900",
              },
              {
                titulo: "SALDO TOTAL RECURSOS",
                valor: dadosTri.saldos_topo?.total_recursos,
                cor: "text-blue-900",
                destaque: true,
              },
            ].map((c, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-4 py-3 text-center shadow-sm border ${
                  c.destaque
                    ? "bg-emerald-50/90 border-emerald-300"
                    : "bg-white border-blue-200"
                }`}
              >
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  {c.titulo}
                </div>
                <div className={`text-lg font-extrabold mt-0.5 ${c.cor}`}>
                  {carregando ? "—" : formatBRL(c.valor || 0)}
                </div>
              </div>
            ))}
          </div>

          {/* Chips Modulares das Etapas (5 chips apenas em 2025/1º Tri; 4 chips nos demais) */}
          <div className="flex flex-wrap justify-center gap-3.5">
            {chipsEtapas.map((mod) => {
              const selecionado = etapaAtiva === mod.key;
              let contador = "";
              if (mod.key === "reprogramado_2024") {
                contador = ` (${portarias2024.length})`;
              } else if (mod.key === "portarias") {
                const n =
                  (dadosTri.ordinario?.linhas?.length || 0) +
                  (dadosTri.emendas?.linhas?.length || 0);
                contador = ` (${n})`;
              } else if (mod.key === "despesas") {
                contador = ` (${dadosTri.despesas?.length || 0})`;
              }

              return (
                <div
                  key={mod.key}
                  onClick={() => setEtapaAtiva(mod.key)}
                  className={`rounded-lg px-5 py-3 shadow-md cursor-pointer hover:shadow-xl transition-transform hover:scale-105 text-center font-bold text-sm sm:text-base flex items-center justify-center whitespace-nowrap ${
                    mod.especial2024
                      ? "bg-gradient-to-b from-amber-200 to-amber-50 text-amber-950 border border-amber-300"
                      : "bg-gradient-to-b from-blue-200 to-blue-50 text-blue-900"
                  } ${selecionado ? "ring-2 ring-green-600" : ""}`}
                >
                  {mod.label}
                  {contador}
                </div>
              );
            })}
          </div>

          {/* ══════════════════════════════════════════════════════════════════
              NÍVEL 3: CONTEÚDO FOCADO APENAS DA ETAPA SELECIONADA
             ══════════════════════════════════════════════════════════════════ */}

          {/* ── ETAPA 0 (EXCLUSIVA DE 2025 / 1º TRIMESTRE): SALDO REPROGRAMADO DE 2024 ── */}
          {ehMarcoZeroTri1 && etapaAtiva === "reprogramado_2024" && (
            <div className="bg-white rounded-xl shadow-md p-6 space-y-6 border-2 border-amber-200">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300 mb-1.5">
                    Marco Zero • Exclusivo 2025 (1º Trimestre)
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-blue-900">
                    Saldo Reprogramado de 2024 (Custeio, Capital e Rendimento)
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-3xl">
                    Informe abaixo as <strong>Portarias & Emendas anteriores a 2025</strong>{" "}
                    que identificam o saldo remanescente de <strong>Custeio</strong> e{" "}
                    <strong>Capital</strong> vindo de 2024, além do{" "}
                    <strong>Saldo de Rendimento de 2024</strong>. Esses valores já ficam
                    vinculados aos lançamentos de 2025.
                  </p>
                </div>

                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full border ${statusAtualMeta.badge}`}
                >
                  {statusAtualMeta.label}
                </span>
              </div>

              {/* 4 Cards de Conferência do Saldo Oriundo de 2024 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3.5 text-center">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-800">
                    Custeio 2024 (Portarias/Emendas)
                  </div>
                  <div className="text-lg font-extrabold text-blue-950 mt-1">
                    {formatBRL(reprogramado2024.custeio || 0)}
                  </div>
                </div>

                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 text-center">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                    Capital 2024 (Portarias/Emendas)
                  </div>
                  <div className="text-lg font-extrabold text-emerald-950 mt-1">
                    {formatBRL(reprogramado2024.capital || 0)}
                  </div>
                </div>

                <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3.5 text-center">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                    Rendimento 2024 (Aplicação)
                  </div>
                  <div className="text-lg font-extrabold text-amber-950 mt-1">
                    {formatBRL(reprogramado2024.rendimento || 0)}
                  </div>
                  <div className="text-[10px] font-semibold text-amber-900/80 mt-0.5">
                    Cust: {formatBRL(reprogramado2024.rendimento_custeio || 0)} • Cap:{" "}
                    {formatBRL(reprogramado2024.rendimento_capital || 0)}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-900 text-white p-3.5 text-center shadow-sm">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    Total Reprogramado de 2024
                  </div>
                  <div className="text-lg font-extrabold text-white mt-1">
                    {formatBRL(reprogramado2024.total || 0)}
                  </div>
                </div>
              </div>

              {/* Parte A: Portarias & Emendas Anteriores a 2025 (Custeio e Capital de 2024) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                      1. Portarias & Emendas Anteriores a 2025 (Saldo de Custeio e Capital de 2024)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Cada portaria/emenda cadastrada aqui habilita o respectivo saldo de 2024 na aba de Despesas Realizadas.
                    </p>
                  </div>

                  {!bloqueado && (
                    <button
                      type="button"
                      onClick={() =>
                        setModalPortaria({
                          aberto: true,
                          item: null,
                          modoReprogramado2024: true,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-amber-600 hover:bg-amber-700 text-white shadow-sm transition cursor-pointer"
                    >
                      <PlusIcon className="w-4 h-4" />
                      INFORMAR PORTARIA / EMENDA (&lt; 2025)
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse min-w-[820px] text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-800 text-white text-[11px] font-bold uppercase">
                        <th className="py-2.5 px-3">Categoria</th>
                        <th className="py-2.5 px-3">Nº Portaria</th>
                        <th className="py-2.5 px-3">Data (&lt; 2025)</th>
                        <th className="py-2.5 px-3">Descrição / Parlamentar</th>
                        <th className="py-2.5 px-3 text-right">Saldo Custeio 2024</th>
                        <th className="py-2.5 px-3 text-right">Saldo Capital 2024</th>
                        <th className="py-2.5 px-3 text-right bg-amber-900/60">
                          Total 2024
                        </th>
                        {!bloqueado && (
                          <th className="py-2.5 px-3 text-center">Ações</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {portarias2024.length === 0 ? (
                        <tr>
                          <td
                            colSpan={bloqueado ? 7 : 8}
                            className="py-7 text-center text-slate-400"
                          >
                            Nenhuma Portaria ou Emenda anterior a 2025 registrada ainda para o saldo de 2024.
                          </td>
                        </tr>
                      ) : (
                        portarias2024.map((p) => {
                          const subTot =
                            Number(p.credito_custeio || 0) +
                            Number(p.credito_capital || 0);
                          return (
                            <tr key={p.id} className="hover:bg-amber-50/30">
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                    p.tipo === "EMENDA"
                                      ? "bg-violet-50 text-violet-800 border-violet-200"
                                      : "bg-blue-50 text-blue-800 border-blue-200"
                                  }`}
                                >
                                  {p.tipo === "EMENDA"
                                    ? "Emenda Parlamentar"
                                    : "PDAF Ordinário"}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                                {p.numero_portaria}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-700">
                                {formatDataBR(p.data_portaria)}
                                {renderizarSeloCredito(p.data_pagamento_credito, () =>
                                  setModalPortaria({
                                    aberto: true,
                                    item: p,
                                    modoReprogramado2024: true,
                                  })
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-800">
                                  {p.titulo_portaria || `PORT ${p.numero_portaria}`}
                                </div>
                                {p.deputado && (
                                  <div className="text-[11px] text-violet-700 font-semibold">
                                    Dep.: {p.deputado}
                                  </div>
                                )}
                                {renderizarSeloAtaPortaria(p, p, false)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-blue-900">
                                {formatBRL(p.credito_custeio)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-emerald-900">
                                {formatBRL(p.credito_capital)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-extrabold bg-amber-50/70 text-amber-950">
                                {formatBRL(subTot)}
                              </td>
                              {!bloqueado && (
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setModalPortaria({
                                        aberto: true,
                                        item: p,
                                        modoReprogramado2024: true,
                                      })
                                    }
                                    className="p-1.5 text-slate-500 hover:text-blue-700 cursor-pointer"
                                    title="Editar Portaria 2024"
                                  >
                                    <PencilSquareIcon className="w-4 h-4 inline" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleExcluirPortaria(
                                        p.id,
                                        p.numero_portaria
                                      )
                                    }
                                    className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                                    title="Excluir Portaria 2024"
                                  >
                                    <TrashIcon className="w-4 h-4 inline" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Parte B: Saldo de Rendimento Reprogramado de 2024 */}
              <form
                onSubmit={handleSalvarRendimento2024}
                className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                    <BanknotesIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-950">
                      2. Saldo de Rendimento Reprogramado de 2024 (R$)
                    </h3>
                    <p className="text-xs text-amber-900/90 mt-0.5">
                      Valor remanescente de rendimentos de aplicação financeira em 31/12/2024 transferido para abertura de 2025.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Saldo de Rendimento Reprogramado de 2024 — Custeio"
                      disabled={bloqueado}
                      value={rendReprog2024CustStr}
                      onChange={(e) =>
                        setRendReprog2024CustStr(maskMoedaInput(e.target.value))
                      }
                      placeholder="0,00"
                      className="w-44 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-sm font-extrabold text-right text-slate-900 disabled:bg-slate-100 focus:border-amber-600 focus:outline-none"
                    />
                    <div className="py-1 px-2.5 rounded-full text-[11px] font-extrabold tracking-wide text-center bg-blue-600 text-white border border-blue-600 shadow-sm">
                      Custeio (R$)
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Saldo de Rendimento Reprogramado de 2024 — Capital"
                      disabled={bloqueado}
                      value={rendReprog2024CapStr}
                      onChange={(e) =>
                        setRendReprog2024CapStr(maskMoedaInput(e.target.value))
                      }
                      placeholder="0,00"
                      className="w-44 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-sm font-extrabold text-right text-slate-900 disabled:bg-slate-100 focus:border-amber-600 focus:outline-none"
                    />
                    <div className="py-1 px-2.5 rounded-full text-[11px] font-extrabold tracking-wide text-center bg-emerald-600 text-white border border-emerald-600 shadow-sm">
                      Capital (R$)
                    </div>
                  </div>

                  {!bloqueado && (
                    <button
                      type="submit"
                      disabled={salvandoRend2024}
                      className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 shadow-sm transition cursor-pointer"
                    >
                      {salvandoRend2024 ? "Salvando..." : "Salvar Rendimento 2024"}
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}

          {/* ── ETAPA 1: PORTARIAS & EMENDAS ── */}
          {etapaAtiva === "portarias" && (
            <div className="bg-white rounded-xl shadow-md p-5 space-y-6 border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-bold text-blue-900">
                    Portarias Vigentes — {trimestreSelecionado}º Trimestre
                  </h2>
                  {!bloqueado && (
                    <button
                      type="button"
                      onClick={() =>
                        setModalPortaria({
                          aberto: true,
                          item: null,
                          modoReprogramado2024: false,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold border-2 border-blue-500 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white transition cursor-pointer"
                    >
                      <PlusIcon className="w-4 h-4" />
                      NOVA PORTARIA / EMENDA ({exercicio})
                    </button>
                  )}
                </div>

                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full border ${statusAtualMeta.badge}`}
                >
                  {statusAtualMeta.label}
                </span>
              </div>

              {/* Bloco A: PDAF ORDINÁRIO */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-blue-900 bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200">
                  PDAF Ordinário
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[880px] text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-800 text-white text-[11px] font-bold uppercase">
                        <th className="py-2.5 px-3">Código</th>
                        <th className="py-2.5 px-3">Portaria</th>
                        <th className="py-2.5 px-3 text-right">Crédito Custeio</th>
                        <th className="py-2.5 px-3 text-right">Crédito Capital</th>
                        <th className="py-2.5 px-3 text-right">Despesa Custeio</th>
                        <th className="py-2.5 px-3 text-right">Despesa Capital</th>
                        <th className="py-2.5 px-3 text-right bg-emerald-900/60">
                          Saldo Custeio
                        </th>
                        <th className="py-2.5 px-3 text-right bg-emerald-900/60">
                          Saldo Capital
                        </th>
                        <th className="py-2.5 px-3 text-right bg-emerald-950/80">
                          Total Ordinário
                        </th>
                        {!bloqueado && (
                          <th className="py-2.5 px-3 text-center">Ações</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(dadosTri.ordinario?.linhas || []).length === 0 ? (
                        <tr>
                          <td
                            colSpan={bloqueado ? 9 : 10}
                            className="py-6 text-center text-slate-400"
                          >
                            Nenhuma Portaria de PDAF Ordinário vigente neste trimestre.
                          </td>
                        </tr>
                      ) : (
                        dadosTri.ordinario.linhas.map((l) => {
                          const cadOriginal = portariasCadastradas.find(
                            (p) => p.id === l.portaria_id
                          );
                          const veioDeAnoAnterior = Boolean(l.eh_transporte_anual);
                          return (
                            <tr key={l.portaria_id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                                {l.numero_portaria}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-800">
                                  {l.titulo_portaria}
                                </div>
                                {renderizarSeloOrigemLinha(l)}
                                {!veioDeAnoAnterior &&
                                  renderizarSeloCredito(
                                    l.data_pagamento_credito,
                                    cadOriginal
                                      ? () =>
                                          setModalPortaria({
                                            aberto: true,
                                            item: cadOriginal,
                                            modoReprogramado2024: Boolean(
                                              cadOriginal?.eh_reprogramado
                                            ),
                                          })
                                      : null
                                  )}
                                {renderizarSeloAtaPortaria(
                                  l,
                                  cadOriginal,
                                  veioDeAnoAnterior
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                {formatBRL(l.credito_custeio)}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                {formatBRL(l.credito_capital)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-rose-700">
                                {formatBRL(l.despesa_custeio)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-rose-700">
                                {formatBRL(l.despesa_capital)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold bg-emerald-50/50 text-emerald-900">
                                {formatBRL(l.saldo_custeio)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold bg-emerald-50/50 text-emerald-900">
                                {formatBRL(l.saldo_capital)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-extrabold bg-emerald-100/60 text-emerald-950">
                                {formatBRL(l.saldo_total)}
                              </td>
                              {!bloqueado && (
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  {veioDeAnoAnterior ? (
                                    <span className="text-[11px] font-semibold text-slate-400">
                                      Exercício {l.exercicio_origem}
                                    </span>
                                  ) : l.eh_recurso_proprio_sistema ? (
                                    <button
                                      type="button"
                                      onClick={() => setEtapaAtiva("envio")}
                                      className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-50 text-teal-800 border border-teal-300 hover:bg-teal-100 cursor-pointer"
                                      title="Gerenciar lançamentos de Recursos Próprios"
                                    >
                                      Recursos Próprios
                                    </button>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setModalPortaria({
                                            aberto: true,
                                            item: cadOriginal,
                                            modoReprogramado2024: Boolean(
                                              cadOriginal?.eh_reprogramado
                                            ),
                                          })
                                        }
                                        className="p-1.5 text-slate-500 hover:text-blue-700 cursor-pointer"
                                        title="Editar Portaria"
                                      >
                                        <PencilSquareIcon className="w-4 h-4 inline" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleExcluirPortaria(
                                            l.portaria_id,
                                            l.numero_portaria
                                          )
                                        }
                                        className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                                        title="Excluir Portaria"
                                      >
                                        <TrashIcon className="w-4 h-4 inline" />
                                      </button>
                                    </>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    {(dadosTri.ordinario?.linhas || []).length > 0 && (
                      <tfoot>
                        <tr className="bg-slate-100 font-extrabold text-slate-900 border-t-2 border-slate-300">
                          <td colSpan={2} className="py-2.5 px-3 text-right">
                            TOTAL ORDINÁRIO:
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {formatBRL(dadosTri.ordinario.totais.credito_custeio)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {formatBRL(dadosTri.ordinario.totais.credito_capital)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {formatBRL(dadosTri.ordinario.totais.despesa_custeio)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {formatBRL(dadosTri.ordinario.totais.despesa_capital)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-900">
                            {formatBRL(dadosTri.ordinario.totais.saldo_custeio)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-900">
                            {formatBRL(dadosTri.ordinario.totais.saldo_capital)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-950">
                            {formatBRL(dadosTri.ordinario.totais.saldo_total)}
                          </td>
                          {!bloqueado && <td />}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>

              {/* Bloco B: EMENDAS PARLAMENTARES */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold uppercase tracking-wider text-violet-900 bg-violet-50 px-3 py-1.5 rounded-lg border border-violet-200">
                  Emendas Parlamentares
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[880px] text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-800 text-white text-[11px] font-bold uppercase">
                        <th className="py-2.5 px-3">Código</th>
                        <th className="py-2.5 px-3">Portaria / Parlamentar</th>
                        <th className="py-2.5 px-3 text-right">Crédito Custeio</th>
                        <th className="py-2.5 px-3 text-right">Crédito Capital</th>
                        <th className="py-2.5 px-3 text-right">Despesa Custeio</th>
                        <th className="py-2.5 px-3 text-right">Despesa Capital</th>
                        <th className="py-2.5 px-3 text-right bg-emerald-900/60">
                          Saldo Custeio
                        </th>
                        <th className="py-2.5 px-3 text-right bg-emerald-900/60">
                          Saldo Capital
                        </th>
                        <th className="py-2.5 px-3 text-right bg-emerald-950/80">
                          Total Parlamentar
                        </th>
                        {!bloqueado && (
                          <th className="py-2.5 px-3 text-center">Ações</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {(dadosTri.emendas?.linhas || []).length === 0 ? (
                        <tr>
                          <td
                            colSpan={bloqueado ? 9 : 10}
                            className="py-6 text-center text-slate-400"
                          >
                            Nenhuma Emenda Parlamentar vigente neste trimestre.
                          </td>
                        </tr>
                      ) : (
                        dadosTri.emendas.linhas.map((l) => {
                          const cadOriginal = portariasCadastradas.find(
                            (p) => p.id === l.portaria_id
                          );
                          const veioDeAnoAnterior = Boolean(l.eh_transporte_anual);
                          return (
                            <tr key={l.portaria_id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                                {l.numero_portaria}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-semibold text-slate-800">
                                  {l.titulo_portaria}
                                </div>
                                {l.deputado && (
                                  <div className="text-[11px] text-violet-700 font-semibold">
                                    Dep.: {l.deputado}
                                  </div>
                                )}
                                {renderizarSeloOrigemLinha(l)}
                                {!veioDeAnoAnterior &&
                                  renderizarSeloCredito(
                                    l.data_pagamento_credito,
                                    cadOriginal
                                      ? () =>
                                          setModalPortaria({
                                            aberto: true,
                                            item: cadOriginal,
                                            modoReprogramado2024: Boolean(
                                              cadOriginal?.eh_reprogramado
                                            ),
                                          })
                                      : null
                                  )}
                                {renderizarSeloAtaPortaria(
                                  l,
                                  cadOriginal,
                                  veioDeAnoAnterior
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                {formatBRL(l.credito_custeio)}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                {formatBRL(l.credito_capital)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-rose-700">
                                {formatBRL(l.despesa_custeio)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-rose-700">
                                {formatBRL(l.despesa_capital)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold bg-emerald-50/50 text-emerald-900">
                                {formatBRL(l.saldo_custeio)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold bg-emerald-50/50 text-emerald-900">
                                {formatBRL(l.saldo_capital)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-extrabold bg-emerald-100/60 text-emerald-950">
                                {formatBRL(l.saldo_total)}
                              </td>
                              {!bloqueado && (
                                <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                  {veioDeAnoAnterior ? (
                                    <span className="text-[11px] font-semibold text-slate-400">
                                      Exercício {l.exercicio_origem}
                                    </span>
                                  ) : l.eh_recurso_proprio_sistema ? (
                                    <button
                                      type="button"
                                      onClick={() => setEtapaAtiva("envio")}
                                      className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-50 text-teal-800 border border-teal-300 hover:bg-teal-100 cursor-pointer"
                                      title="Gerenciar lançamentos de Recursos Próprios"
                                    >
                                      Recursos Próprios
                                    </button>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setModalPortaria({
                                            aberto: true,
                                            item: cadOriginal,
                                            modoReprogramado2024: Boolean(
                                              cadOriginal?.eh_reprogramado
                                            ),
                                          })
                                        }
                                        className="p-1.5 text-slate-500 hover:text-blue-700 cursor-pointer"
                                      >
                                        <PencilSquareIcon className="w-4 h-4 inline" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleExcluirPortaria(
                                            l.portaria_id,
                                            l.numero_portaria
                                          )
                                        }
                                        className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                                      >
                                        <TrashIcon className="w-4 h-4 inline" />
                                      </button>
                                    </>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    {(dadosTri.emendas?.linhas || []).length > 0 && (
                      <tfoot>
                        <tr className="bg-slate-100 font-extrabold text-slate-900 border-t-2 border-slate-300">
                          <td colSpan={2} className="py-2.5 px-3 text-right">
                            TOTAL PARLAMENTAR:
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {formatBRL(dadosTri.emendas.totais.credito_custeio)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {formatBRL(dadosTri.emendas.totais.credito_capital)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {formatBRL(dadosTri.emendas.totais.despesa_custeio)}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {formatBRL(dadosTri.emendas.totais.despesa_capital)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-900">
                            {formatBRL(dadosTri.emendas.totais.saldo_custeio)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-900">
                            {formatBRL(dadosTri.emendas.totais.saldo_capital)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-950">
                            {formatBRL(dadosTri.emendas.totais.saldo_total)}
                          </td>
                          {!bloqueado && <td />}
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── ETAPA 2: RENDIMENTOS DO TRIMESTRE ── */}
          {etapaAtiva === "rendimentos" && (
            <div className="bg-white rounded-xl shadow-md p-5 max-w-3xl mx-auto space-y-5 border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-blue-900">
                    Rendimentos de Aplicação — {trimestreSelecionado}º Trimestre
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Envie os 3 extratos mensais em PDF do BRB PDAF para preenchimento automático e defina Custeio ou Capital em cada mês.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={inputExtratosRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    className="hidden"
                    onChange={handleUploadExtratosPdf}
                  />

                  {!bloqueado ? (
                    <button
                      type="button"
                      disabled={enviandoExtratos}
                      onClick={() => inputExtratosRef.current?.click()}
                      title="Selecionar 1, 2 ou os 3 extratos mensais em PDF do trimestre"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold border-2 border-blue-600 bg-blue-600 hover:bg-blue-700 text-white shadow-sm disabled:opacity-60 transition cursor-pointer"
                    >
                      <DocumentArrowUpIcon className="w-4 h-4" />
                      <span>
                        {enviandoExtratos ? "LENDO EXTRATOS..." : "EXTRATOS"}
                      </span>
                      <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-white/20 text-white">
                        {dadosTri.rendimentos?.extratos_anexados_count || 0}/3
                      </span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-slate-100 text-slate-700 border border-slate-300">
                      <DocumentTextIcon className="w-3.5 h-3.5 text-slate-500" />
                      Extratos:{" "}
                      {dadosTri.rendimentos?.extratos_anexados_count || 0}/3
                    </span>
                  )}
                </div>
              </div>

              <form onSubmit={handleSalvarRendimentos} className="space-y-4">
                {trimestreSelecionado === 1 ? (
                  Number(exercicio) === ANO_MARCO_ZERO ? (
                    <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-extrabold uppercase text-amber-900">
                          ↩ Saldo de Rendimentos Reprogramado de 2024
                        </div>
                        <p className="text-xs text-amber-800 mt-0.5">
                          Registrado em{" "}
                          <button
                            type="button"
                            onClick={() => setEtapaAtiva("reprogramado_2024")}
                            className="font-extrabold underline hover:text-amber-950 cursor-pointer"
                          >
                            0. Saldo Reprogramado 2024
                          </button>
                        </p>
                      </div>
                      <div className="sm:text-right">
                        <strong className="block text-base font-extrabold text-amber-950">
                          {formatBRL(dadosTri.rendimentos?.saldo_anterior || 0)}
                        </strong>
                        <span className="text-[11px] font-semibold text-amber-900/80">
                          Cust: {formatBRL(dadosTri.rendimentos?.saldo_anterior_custeio || 0)} • Cap:{" "}
                          {formatBRL(dadosTri.rendimentos?.saldo_anterior_capital || 0)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-indigo-950">
                        ↩ Saldo de Rendimentos transportado automaticamente do 4º Trimestre/{exercicio - 1}:
                      </span>
                      <div className="sm:text-right">
                        <strong className="block text-sm sm:text-base font-extrabold text-indigo-950">
                          {formatBRL(dadosTri.rendimentos?.saldo_anterior || 0)}
                        </strong>
                        <span className="text-[11px] font-semibold text-indigo-900/80">
                          Cust: {formatBRL(dadosTri.rendimentos?.saldo_anterior_custeio || 0)} • Cap:{" "}
                          {formatBRL(dadosTri.rendimentos?.saldo_anterior_capital || 0)}
                        </span>
                      </div>
                    </div>
                  )
                ) : (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-slate-700">
                      ↩ Saldo de Rendimentos transportado do{" "}
                      {trimestreSelecionado - 1}º Trimestre:
                    </span>
                    <div className="sm:text-right">
                      <strong className="block text-sm font-extrabold text-slate-900">
                        {formatBRL(dadosTri.rendimentos?.saldo_anterior || 0)}
                      </strong>
                      <span className="text-[11px] font-semibold text-slate-500">
                        Cust: {formatBRL(dadosTri.rendimentos?.saldo_anterior_custeio || 0)} • Cap:{" "}
                        {formatBRL(dadosTri.rendimentos?.saldo_anterior_capital || 0)}
                      </span>
                    </div>
                  </div>
                )}

                {Number(dadosTri.rendimentos?.ressarcimento_total || 0) > 0 && (
                  <div className="rounded-xl bg-teal-50/80 border border-teal-200 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-teal-950">
                    <span>
                      <strong>✚ Recomposição com Recursos Próprios em Rendimentos neste trimestre:</strong>{" "}
                      Cust: {formatBRL(dadosTri.rendimentos?.ressarcimento_custeio || 0)} • Cap:{" "}
                      {formatBRL(dadosTri.rendimentos?.ressarcimento_capital || 0)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEtapaAtiva("envio")}
                      className="font-extrabold underline hover:text-teal-800 cursor-pointer"
                    >
                      Ver detalhes em 4. Espelho &amp; Envio UNIAG
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {(dadosTri.rendimentos?.meses || []).map((m) => {
                    const natAtual =
                      rendMesesNat[m.mes] === "CAPITAL" ? "CAPITAL" : "CUSTEIO";
                    const temExtrato = Boolean(m.extrato?.id);
                    const valorExibido =
                      temExtrato && !(rendMesesStr[m.mes] ?? "")
                        ? "0,00"
                        : rendMesesStr[m.mes] ?? "";
                    return (
                      <div
                        key={m.mes}
                        className={`rounded-xl border p-3.5 transition ${
                          temExtrato
                            ? "border-emerald-200 bg-emerald-50/25"
                            : "border-slate-200 bg-slate-50/50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 mb-1.5">
                          <label className="block text-xs font-extrabold text-slate-700">
                            Rendimento {m.label} (R$)
                          </label>

                          {temExtrato ? (
                            <div className="inline-flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  abrirDocumentoDossiePdaf(api, m.extrato.id)
                                }
                                title={`Visualizar extrato em PDF: ${m.extrato.nome_original}`}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                              >
                                <EyeIcon className="w-3 h-3" />
                                Extrato
                              </button>
                              {!bloqueado && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmacaoExclusaoExtrato({
                                      extratoId: m.extrato.id,
                                      mes: m.mes,
                                      label: m.label,
                                      valor: m.valor,
                                      nomeOriginal: m.extrato.nome_original,
                                    })
                                  }
                                  title="Remover ou substituir extrato deste mês"
                                  className="p-0.5 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                                >
                                  <TrashIcon className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ) : (
                            !bloqueado && (
                              <button
                                type="button"
                                disabled={enviandoExtratos}
                                onClick={() => inputExtratosRef.current?.click()}
                                title={`Enviar PDF do extrato de ${m.label}`}
                                className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-600 hover:text-white transition cursor-pointer shrink-0"
                              >
                                <DocumentArrowUpIcon className="w-3 h-3" />
                                PDF
                              </button>
                            )
                          )}
                        </div>

                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={bloqueado}
                          readOnly={temExtrato}
                          value={valorExibido}
                          onChange={(e) => {
                            if (temExtrato) return;
                            setRendMesesStr((prev) => ({
                              ...prev,
                              [m.mes]: maskMoedaInput(e.target.value),
                            }));
                          }}
                          title={
                            temExtrato
                              ? `Valor preenchido automaticamente pelo extrato "${m.extrato.nome_original}". Para substituir, envie novo PDF em EXTRATOS.`
                              : undefined
                          }
                          placeholder="0,00"
                          className={`w-full rounded-xl border px-3 py-2 text-sm font-bold text-right text-slate-900 disabled:bg-slate-100 ${
                            temExtrato
                              ? "border-emerald-300 bg-white cursor-default"
                              : "border-slate-300 bg-white"
                          }`}
                        />

                        {temExtrato && (
                          <div className="mt-1 flex items-center justify-between text-[10px] font-semibold text-emerald-800">
                            <span>✓ Extraído do PDF BRB</span>
                            {m.extrato?.data_credito_iso && (
                              <span>{formatDataBR(m.extrato.data_credito_iso)}</span>
                            )}
                          </div>
                        )}

                        {/* Pills de Destinação Mensal (Custeio vs Capital) */}
                        <div className="mt-2.5 flex items-center justify-center gap-2">
                          <button
                            type="button"
                            disabled={bloqueado || salvandoNatMes === m.mes}
                            onClick={() =>
                              handleAlternarNaturezaMes(m.mes, "CUSTEIO")
                            }
                            className={`flex-1 py-1 px-2.5 rounded-full text-[11px] font-extrabold tracking-wide border transition ${
                              natAtual === "CUSTEIO"
                                ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                                : "bg-white text-slate-500 border-slate-300 hover:border-blue-400 hover:text-blue-700"
                            } ${
                              bloqueado || salvandoNatMes === m.mes
                                ? "opacity-60 cursor-not-allowed"
                                : "cursor-pointer"
                            }`}
                          >
                            Custeio
                          </button>

                          <button
                            type="button"
                            disabled={bloqueado || salvandoNatMes === m.mes}
                            onClick={() =>
                              handleAlternarNaturezaMes(m.mes, "CAPITAL")
                            }
                            className={`flex-1 py-1 px-2.5 rounded-full text-[11px] font-extrabold tracking-wide border transition ${
                              natAtual === "CAPITAL"
                                ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                                : "bg-white text-slate-500 border-slate-300 hover:border-emerald-400 hover:text-emerald-700"
                            } ${
                              bloqueado || salvandoNatMes === m.mes
                                ? "opacity-60 cursor-not-allowed"
                                : "cursor-pointer"
                            }`}
                          >
                            Capital
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Quadro Resumo de Rendimentos igual à Linha 24 do Excel */}
                <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-500">
                      Crédito Total
                    </div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {formatBRL(dadosTri.rendimentos?.credito_disponivel || 0)}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                      Cust: {formatBRL(dadosTri.rendimentos?.credito_custeio || 0)} • Cap:{" "}
                      {formatBRL(dadosTri.rendimentos?.credito_capital || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-500">
                      Despesa Custeio
                    </div>
                    <div className="text-sm font-bold text-rose-700">
                      {formatBRL(dadosTri.rendimentos?.despesa_custeio || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold uppercase text-slate-500">
                      Despesa Capital
                    </div>
                    <div className="text-sm font-bold text-rose-700">
                      {formatBRL(dadosTri.rendimentos?.despesa_capital || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-bold uppercase text-emerald-800">
                      Saldo Rendimento
                    </div>
                    <div className="text-base font-extrabold text-emerald-900">
                      {formatBRL(dadosTri.rendimentos?.saldo_final || 0)}
                    </div>
                    <div className="text-[10px] font-bold text-emerald-800/90 mt-0.5">
                      Cust: {formatBRL(dadosTri.rendimentos?.saldo_custeio || 0)} • Cap:{" "}
                      {formatBRL(dadosTri.rendimentos?.saldo_capital || 0)}
                    </div>
                  </div>
                </div>

                {!bloqueado && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={salvandoRend}
                      className="px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 shadow-sm cursor-pointer"
                    >
                      {salvandoRend ? "Salvando..." : "Salvar Rendimentos"}
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* ── ETAPA 3: RELAÇÃO DE DESPESAS REALIZADAS NO TRIMESTRE ── */}
          {etapaAtiva === "despesas" && (
            <div className="bg-white rounded-xl shadow-md p-5 space-y-4 border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-bold text-blue-900">
                    Despesas Realizadas — {trimestreSelecionado}º Trimestre
                  </h2>
                  {!bloqueado && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setModalDespesa({
                            aberto: true,
                            item: null,
                            rateio: false,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold border-2 border-blue-500 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white transition cursor-pointer"
                      >
                        <PlusIcon className="w-4 h-4" />
                        NOVA DESPESA
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setModalDespesa({
                            aberto: true,
                            item: null,
                            rateio: true,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold border-2 border-emerald-500 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                      >
                        ⚡ COMPRA RATEADA (2+ PORTARIAS)
                      </button>
                    </>
                  )}
                </div>
              </div>

              {(() => {
                const alertasCronoRateio = (dadosTri?.pendencias || []).filter(
                  (p) => p.codigo === "RATEIO_PORTARIA_COM_USO_POSTERIOR"
                );
                if (alertasCronoRateio.length === 0) return null;
                return (
                  <div className="rounded-xl bg-amber-50/95 border-2 border-amber-400 p-3.5 space-y-2.5">
                    {alertasCronoRateio.map((al, idxAl) => (
                      <div
                        key={`crono_tri_${idxAl}_${al.portaria_id || ""}_${al.compra || ""}`}
                        className="flex flex-wrap items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed flex-1 min-w-[260px]">
                          <ExclamationTriangleIcon className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                          <div>
                            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                              Alerta Contábil • Rateio / Esgotamento Antes de Despesa Posterior
                            </span>
                            <span>{al.mensagem}</span>
                          </div>
                        </div>

                        {!bloqueado && (
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {al.despesa_rateada_id > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAbrirDespesaExistente({
                                    despesa_id: al.despesa_rateada_id,
                                    exercicio: al.exercicio_rateio || exercicio,
                                    trimestre: al.trimestre_rateio || trimestreSelecionado,
                                    compra: al.compra_rateada,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold text-slate-800 bg-white hover:bg-slate-100 border border-amber-400 transition cursor-pointer"
                              >
                                <PencilSquareIcon className="w-3.5 h-3.5" />
                                Editar Compra {al.compra_rateada}
                              </button>
                            )}
                            {Array.isArray(al.compras_posteriores) &&
                              al.compras_posteriores.map((cp) => (
                                <button
                                  key={`btn_cp_${cp.despesa_id}`}
                                  type="button"
                                  onClick={() =>
                                    handleAbrirDespesaExistente({
                                      despesa_id: cp.despesa_id,
                                      exercicio: cp.exercicio || exercicio,
                                      trimestre: cp.trimestre || trimestreSelecionado,
                                      compra: cp.compra,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold text-white bg-amber-700 hover:bg-amber-800 shadow-sm transition cursor-pointer"
                                >
                                  <PencilSquareIcon className="w-3.5 h-3.5" />
                                  Editar Compra {cp.compra}
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })()}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[980px] text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-slate-800 text-white text-[11px] font-bold uppercase">
                      <th className="py-2.5 px-3">Compra</th>
                      <th className="py-2.5 px-3">Data Pagto</th>
                      <th className="py-2.5 px-3">Nº OS / Doc. Fiscal</th>
                      <th className="py-2.5 px-3">Fornecedor</th>
                      <th className="py-2.5 px-3">CNPJ / CPF</th>
                      <th className="py-2.5 px-3">Descrição Geral</th>
                      <th className="py-2.5 px-3">Fonte / Recurso</th>
                      <th className="py-2.5 px-3">Proc. Incorporação</th>
                      <th className="py-2.5 px-3 text-right">Custeio</th>
                      <th className="py-2.5 px-3 text-right">Capital</th>
                      <th className="py-2.5 px-3 text-center">Dossiê</th>
                      {!bloqueado && (
                        <th className="py-2.5 px-3 text-center w-[84px]">Ações</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(dadosTri.despesas || []).length === 0 ? (
                      <tr>
                        <td
                          colSpan={bloqueado ? 11 : 12}
                          className="py-10 text-center text-slate-400"
                        >
                          Nenhuma despesa lançada no {trimestreSelecionado}º Trimestre.
                        </td>
                      </tr>
                    ) : (
                      dadosTri.despesas.map((d) => {
                        const pendenciasLinhaSet = new Set();
                        const listaPendenciasTri = Array.isArray(dadosTri?.pendencias)
                          ? dadosTri.pendencias
                          : [];

                        for (const p of listaPendenciasTri) {
                          if (!p) continue;
                          const bateId =
                            p.despesa_id && Number(p.despesa_id) === Number(d.id);
                          const bateGrupo =
                            d.grupo_rateio_uid &&
                            p.grupo_rateio_uid &&
                            p.grupo_rateio_uid === d.grupo_rateio_uid;
                          const bateCompra =
                            p.compra &&
                            d.compra &&
                            String(p.compra).trim() === String(d.compra).trim();
                          const bateCompraPosterior =
                            Array.isArray(p.compras_posteriores) &&
                            p.compras_posteriores.some(
                              (cp) =>
                                Number(cp.despesa_id) === Number(d.id) ||
                                (cp.compra &&
                                  d.compra &&
                                  String(cp.compra).trim() ===
                                    String(d.compra).trim())
                            );

                          if (
                            bateId ||
                            bateGrupo ||
                            bateCompra ||
                            bateCompraPosterior
                          ) {
                            pendenciasLinhaSet.add(
                              String(p.titulo || p.mensagem || "Pendência documental/contábil").trim()
                            );
                          }
                        }

                        // Verificação local determinística no dossiê da linha (garante sinalização imediata)
                        const docsLinha = Array.isArray(d.documentos)
                          ? d.documentos
                          : [];
                        const temOsDoc = docsLinha.some(
                          (doc) => doc.tipo_doc === "OS_ORCAMENTOS"
                        );
                        const temNfDoc = docsLinha.some(
                          (doc) => doc.tipo_doc === "NOTA_FISCAL"
                        );
                        const temCpDoc = docsLinha.some(
                          (doc) => doc.tipo_doc === "COMPROVANTE"
                        );
                        if (!temOsDoc || !temNfDoc || !temCpDoc) {
                          const faltam = [];
                          if (!temOsDoc) faltam.push("OS/Orçamentos");
                          if (!temNfDoc) faltam.push("Nota Fiscal");
                          if (!temCpDoc) faltam.push("Comprovante");
                          if (pendenciasLinhaSet.size === 0) {
                            pendenciasLinhaSet.add(
                              `Dossiê incompleto (falta: ${faltam.join(", ")})`
                            );
                          }
                        }

                        if (temNfDoc) {
                          const docsComMeta = docsLinha.filter(
                            (doc) => doc && doc.extracao_resumo
                          );
                          const docNfMeta = [...docsComMeta]
                            .reverse()
                            .find((doc) => doc.tipo_doc === "NOTA_FISCAL");
                          const metaLinha = (
                            docNfMeta || docsComMeta[docsComMeta.length - 1]
                          )?.extracao_resumo;
                          const nfAnalisada =
                            metaLinha?.resumo_por_card?.nf?.arquivos !== undefined
                              ? Number(metaLinha.resumo_por_card.nf.arquivos) > 0
                              : true;
                          if (
                            nfAnalisada &&
                            metaLinha?.carimbo_nf?.detectado === false &&
                            pendenciasLinhaSet.size === 0
                          ) {
                            pendenciasLinhaSet.add(
                              `Compra ${d.compra} — Nota Fiscal sem Carimbo PDAF`
                            );
                          }
                        }

                        const mensagensPendenciaLinha = Array.from(pendenciasLinhaSet);
                        const temPendenciaLinha = mensagensPendenciaLinha.length > 0;

                        return (
                        <tr key={d.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            {d.compra}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {formatDataBR(d.data_pagamento)}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-800">
                              {d.ordem_servico_orcamentos || "—"}
                            </div>
                            {d.documento_fiscal && (
                              <div className="text-[11px] text-slate-500 font-mono">
                                {d.documento_fiscal}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {d.fornecedor}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-xs">
                            {d.cnpj_cpf || "—"}
                          </td>
                          <td className="py-2.5 px-3">{d.descricao_geral}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-blue-50 text-blue-900 border border-blue-200 font-mono">
                              {d.fonte_codigo}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-xs">
                            {d.processo_incorporacao || "—"}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-blue-900">
                            {Number(d.valor_custeio || 0) > 0
                              ? formatBRL(d.valor_custeio)
                              : "—"}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-emerald-900">
                            {Number(d.valor_capital || 0) > 0
                              ? formatBRL(d.valor_capital)
                              : "—"}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <PillsDossiePdaf
                              documentos={d.documentos}
                              onAnexarFaltante={
                                !bloqueado
                                  ? () =>
                                      setModalDespesa({
                                        aberto: true,
                                        item: d,
                                        rateio: false,
                                      })
                                  : null
                              }
                            />
                          </td>
                          {!bloqueado && (
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() =>
                                  setModalDespesa({
                                    aberto: true,
                                    item: d,
                                    rateio: false,
                                  })
                                }
                                title={
                                  temPendenciaLinha
                                    ? `Pendência(s) na Compra ${d.compra}:\n• ${mensagensPendenciaLinha.join(
                                        "\n• "
                                      )}\n\nClique para revisar e regularizar.`
                                    : `Editar Compra ${d.compra}`
                                }
                                aria-label={
                                  temPendenciaLinha
                                    ? `Editar Compra ${d.compra} (${mensagensPendenciaLinha.length} pendência(s))`
                                    : `Editar Compra ${d.compra}`
                                }
                                className={`relative inline-flex items-center justify-center p-1.5 rounded-lg transition cursor-pointer ${
                                  temPendenciaLinha
                                    ? "text-slate-700 hover:text-blue-700 hover:bg-rose-50/80"
                                    : "text-slate-500 hover:text-blue-700 hover:bg-slate-100"
                                }`}
                              >
                                <PencilSquareIcon className="w-4 h-4" />
                                {temPendenciaLinha && (
                                  <span
                                    className="absolute top-0.5 right-0.5 block h-2 w-2 rounded-full bg-rose-600 ring-2 ring-white shadow-xs pointer-events-none"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleExcluirDespesa(d)}
                                title={`Excluir Compra ${d.compra}`}
                                className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50/60 transition cursor-pointer"
                              >
                                <TrashIcon className="w-4 h-4" />
                              </button>
                            </td>
                          )}
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── ETAPA 4: ESPELHO PRÉ-SEI & ENVIO À UNIAG ── */}
          {etapaAtiva === "envio" && (
            <div className="bg-white rounded-xl shadow-md p-6 max-w-4xl mx-auto space-y-5 border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-blue-700">
                    {uex.nome_uex} • CNPJ {uex.cnpj || "Não informado"}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-blue-900">
                    Fechamento & Envio à UNIAG — {trimestreSelecionado}º Trimestre/{exercicio}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Pill / Badge "Recursos Próprios" disponível em qualquer trimestre */}
                  <button
                    type="button"
                    disabled={bloqueado}
                    onClick={() =>
                      setModalRecursoProprio({ aberto: true, item: null })
                    }
                    title={
                      bloqueadoPorCascata
                        ? `Edição bloqueada por cascata (${dadosTri?.trimestre_bloqueador_cascata || "trimestre posterior"} já enviado à UNIAG)`
                        : bloqueado
                        ? "Reabra o trimestre para registrar ou editar Recursos Próprios"
                        : "Registrar ressarcimento ou recomposição de valor com Recursos Próprios"
                    }
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold border shadow-xs transition ${
                      bloqueado
                        ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                        : "bg-gradient-to-r from-teal-700 to-emerald-600 hover:from-teal-800 hover:to-emerald-700 text-white border-emerald-700/30 hover:shadow-md cursor-pointer"
                    }`}
                  >
                    <BanknotesIcon className="w-4 h-4" />
                    <span>Recursos Próprios</span>
                    {(dadosTri.recursos_proprios?.length || 0) > 0 && (
                      <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-white/25 text-white">
                        {dadosTri.recursos_proprios.length}
                      </span>
                    )}
                  </button>

                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusAtualMeta.badge}`}
                  >
                    {bloqueado ? (
                      <LockClosedIcon className="w-3.5 h-3.5" />
                    ) : (
                      <LockOpenIcon className="w-3.5 h-3.5" />
                    )}
                    {statusAtualMeta.label}
                  </span>
                </div>
              </div>

              {/* Quadro de Ressarcimentos com Recursos Próprios no Trimestre (quando houver) */}
              {(dadosTri.recursos_proprios || []).length > 0 && (
                <div className="rounded-xl bg-teal-50/50 border border-teal-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BanknotesIcon className="w-4 h-4 text-teal-800" />
                      <span className="text-xs font-extrabold uppercase tracking-wider text-teal-950">
                        Recursos Próprios Registrados no {trimestreSelecionado}º Trimestre
                      </span>
                    </div>
                    <span className="text-xs font-extrabold text-teal-900">
                      Total recomposto:{" "}
                      {formatBRL(dadosTri.recursos_proprios_totais?.total || 0)}{" "}
                      <span className="font-semibold text-teal-800/80">
                        (Cust: {formatBRL(dadosTri.recursos_proprios_totais?.custeio || 0)} • Cap:{" "}
                        {formatBRL(dadosTri.recursos_proprios_totais?.capital || 0)})
                      </span>
                    </span>
                  </div>

                  <div className="space-y-2">
                    {dadosTri.recursos_proprios.map((rp) => {
                      const ehCap = rp.natureza === "CAPITAL";
                      const docCp = (rp.documentos || [])[0] || null;
                      return (
                        <div
                          key={rp.id}
                          className="rounded-xl bg-white border border-teal-200/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-extrabold text-slate-900">
                                {formatDataBR(rp.data_deposito)}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${
                                  ehCap
                                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                    : "bg-blue-50 text-blue-800 border-blue-200"
                                }`}
                              >
                                {ehCap ? "Capital" : "Custeio"}
                              </span>
                              <span className="text-xs font-bold text-teal-900">
                                → {rp.destino_label}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              <strong className="text-slate-800">Motivo:</strong>{" "}
                              {rp.motivo}
                            </p>
                          </div>

                          <div className="flex items-center justify-end gap-2.5 shrink-0">
                            <strong className="text-sm font-extrabold text-emerald-900">
                              + {formatBRL(rp.valor)}
                            </strong>

                            {docCp ? (
                              <button
                                type="button"
                                onClick={() => abrirDocumentoDossiePdaf(api, docCp.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                                title={`Abrir comprovante: ${docCp.nome_original}`}
                              >
                                <EyeIcon className="w-3.5 h-3.5" />
                                CP
                              </button>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                Sem CP
                              </span>
                            )}

                            {!bloqueado && (
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setModalRecursoProprio({
                                      aberto: true,
                                      item: rp,
                                    })
                                  }
                                  className="p-1.5 text-slate-500 hover:text-blue-700 cursor-pointer"
                                  title="Editar Recursos Próprios"
                                >
                                  <PencilSquareIcon className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmacaoExclusaoRp(rp)}
                                  className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                                  title="Remover Recursos Próprios"
                                >
                                  <TrashIcon className="w-4 h-4" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Checklist Automático Pré-SEI */}
              {(dadosTri.pendencias || []).length === 0 ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-3">
                  <CheckCircleIcon className="w-6 h-6 text-emerald-600 shrink-0" />
                  <div className="text-sm text-emerald-900 font-semibold">
                    Nenhuma inconsistência aritmética ou cadastral detectada neste trimestre. Pronto para conferência da UNIAG!
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Diagnóstico Automático de Conformidade Pré-SEI
                  </div>
                  {dadosTri.pendencias.map((p, idx) => (
                    <div
                      key={idx}
                      className={`rounded-xl p-3 text-xs sm:text-sm font-medium flex items-start gap-2.5 border ${
                        p.nivel === "ERRO"
                          ? "bg-rose-50 text-rose-900 border-rose-200"
                          : "bg-amber-50 text-amber-900 border-amber-200"
                      }`}
                    >
                      <ExclamationTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <strong>{p.nivel === "ERRO" ? "Bloqueante:" : "Atenção:"}</strong>{" "}
                        {p.mensagem}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Alerta de Ordem Cronológica quando trimestre anterior ainda não foi enviado */}
              {statusPodeEnviar && dadosTri.pode_enviar_ordem === false && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-amber-950">
                  <LockClosedIcon className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                  <span>
                    <strong>Ordem Cronológica de Envio:</strong>{" "}
                    {dadosTri.motivo_bloqueio_ordem_envio}
                  </span>
                </div>
              )}

              {/* Dados para envio à Regional */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nº do Processo SEI (Opcional na Pré-Análise)
                  </label>
                  <input
                    type="text"
                    disabled={!podeFormalizarEnvio}
                    value={processoSeiPrestacao}
                    onChange={(e) => setProcessoSeiPrestacao(e.target.value)}
                    placeholder={`Ex.: 00080-00099999/${exercicio}-11`}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Observações à UNIAG (Opcional)
                  </label>
                  <input
                    type="text"
                    disabled={!podeFormalizarEnvio}
                    value={observacoesEscola}
                    onChange={(e) => setObservacoesEscola(e.target.value)}
                    placeholder="Notas complementares da direção/caixa escolar"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={baixandoPlanilha}
                    onClick={() => handleExportarPdfSei({ visualizar: false })}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-blue-900 bg-blue-50 border border-blue-300 hover:bg-blue-100 disabled:opacity-50 transition cursor-pointer"
                  >
                    <ArrowDownTrayIcon className="w-4 h-4" />
                    {baixandoPlanilha
                      ? "Gerando PDF Oficial..."
                      : `Baixar Planilha Oficial SEI — ${trimestreSelecionado}º Tri/${exercicio} (.pdf)`}
                  </button>

                  <button
                    type="button"
                    disabled={baixandoPlanilha}
                    onClick={() => handleExportarPdfSei({ visualizar: true })}
                    title="Abrir prévia do PDF oficial em nova aba para conferência antes de anexar no SEI-GDF"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 transition cursor-pointer"
                  >
                    <EyeIcon className="w-4 h-4 text-blue-700" />
                    Visualizar PDF
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {dadosTri.status === "ENVIADO_UNIAG" &&
                    dadosTri.pode_retomar_edicao !== false && (
                      <button
                        type="button"
                        onClick={() => setConfirmarRetomadaEdicao(true)}
                        title="A UNIAG ainda não iniciou oficialmente a conferência deste trimestre"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-slate-700 bg-slate-100 border border-slate-300 hover:bg-slate-200 transition cursor-pointer"
                      >
                        <LockOpenIcon className="w-4 h-4 text-slate-600" />
                        Retomar Edição
                      </button>
                    )}

                  {dadosTri.status === "ENVIADO_UNIAG" &&
                    dadosTri.pode_retomar_edicao === false && (
                      <button
                        type="button"
                        onClick={() =>
                          setErroExclusaoRp({
                            titulo: "Proteção do Saldo Reprogramado",
                            mensagem:
                              dadosTri.motivo_bloqueio_retomada ||
                              "Não é possível retomar a edição deste trimestre porque um trimestre posterior já foi enviado à UNIAG.",
                          })
                        }
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-amber-900 bg-amber-50 border border-amber-300 cursor-pointer"
                      >
                        <LockClosedIcon className="w-4 h-4 text-amber-700" />
                        Bloqueado (Trimestre Seguinte Enviado)
                      </button>
                    )}

                  {(dadosTri.status === "EM_ANALISE" ||
                    dadosTri.status === "CONFERIDO_UNIAG") && (
                    <button
                      type="button"
                      disabled
                      title="A servidora responsável da UNIAG já iniciou oficialmente a análise. A edição só será reaberta caso retorne em diligência."
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold uppercase tracking-wide text-indigo-900 bg-indigo-100 border border-indigo-300 opacity-95 cursor-not-allowed select-none"
                    >
                      <LockClosedIcon className="w-4 h-4 text-indigo-700" />
                      UNIAG ANALISANDO...
                    </button>
                  )}

                  {dadosTri.status === "VALIDADO_SEI" && (
                    <button
                      type="button"
                      disabled
                      title="Prestação de contas validada pela Chefia da UNIAG para o SEI-GDF."
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold uppercase tracking-wide text-emerald-900 bg-emerald-100 border border-emerald-300 opacity-95 cursor-not-allowed select-none"
                    >
                      <CheckCircleIcon className="w-4 h-4 text-emerald-700" />
                      VALIDADO PELA UNIAG (SEI)
                    </button>
                  )}

                  {statusPodeEnviar && dadosTri.pode_enviar_ordem === false && (
                    <button
                      type="button"
                      onClick={() =>
                        setErroExclusaoRp({
                          titulo: "Ordem Cronológica Obrigatória",
                          mensagem:
                            dadosTri.motivo_bloqueio_ordem_envio ||
                            "Envie os trimestres anteriores em ordem cronológica antes de submeter este trimestre à UNIAG.",
                        })
                      }
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-amber-900 bg-amber-50 border border-amber-300 hover:bg-amber-100 transition cursor-pointer"
                    >
                      <LockClosedIcon className="w-4 h-4 text-amber-700" />
                      Aguardando Envio do{" "}
                      {dadosTri.trimestre_anterior_pendente_curto ||
                        "Trimestre Anterior"}
                    </button>
                  )}

                  {podeFormalizarEnvio && (
                    <button
                      type="button"
                      disabled={!dadosTri.pronto_envio_uniag || enviandoUniag}
                      onClick={handleEnviarUniag}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-extrabold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 shadow-md cursor-pointer"
                    >
                      <PaperAirplaneIcon className="w-4 h-4" />
                      {enviandoUniag
                        ? "Enviando à UNIAG..."
                        : dadosTri.status === "EM_DILIGENCIA"
                        ? `Reenviar ${trimestreSelecionado}º Trimestre Corrigido à UNIAG`
                        : `Enviar ${trimestreSelecionado}º Trimestre para Pré-Análise UNIAG`}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Input oculto para anexar Ata de Prioridades em portaria transportada de exercício anterior */}
      <input
        ref={inputAtaDiretaRef}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
        multiple
        className="hidden"
        onChange={handleUploadAtaDiretaChange}
      />

      {/* Modais Auxiliares */}
      <ModalUexPdaf
        aberto={modalUexOpen}
        onFechar={() => setModalUexOpen(false)}
        uex={uex}
        onSalvo={() => carregarPdaf(exercicio)}
      />

      <ModalAtasPortariaPdaf
        aberto={Boolean(modalAtasPortaria)}
        onFechar={() => setModalAtasPortaria(null)}
        portariaLinha={modalAtasPortaria}
        exercicio={exercicio}
        trimestre={trimestreSelecionado || 1}
        bloqueadoTrimestre={bloqueado}
        onAtualizado={async () => {
          const novo = await carregarPdaf(exercicio, { silencioso: true });
          if (novo && modalAtasPortaria?.portaria_id && trimestreSelecionado) {
            const tNovo = novo.trimestres?.[trimestreSelecionado];
            const todasLinhas = [
              ...(tNovo?.ordinario?.linhas || []),
              ...(tNovo?.emendas?.linhas || []),
            ];
            const atualizada = todasLinhas.find(
              (x) =>
                Number(x.portaria_id) === Number(modalAtasPortaria.portaria_id)
            );
            if (atualizada) setModalAtasPortaria(atualizada);
          }
        }}
      />

      <ModalPortariaPdaf
        aberto={modalPortaria.aberto}
        onFechar={() =>
          setModalPortaria({
            aberto: false,
            item: null,
            modoReprogramado2024: false,
          })
        }
        exercicio={exercicio}
        trimestreSugerido={trimestreSelecionado || 1}
        portariaEdicao={modalPortaria.item}
        modoReprogramado2024={modalPortaria.modoReprogramado2024}
        onSalvo={() => carregarPdaf(exercicio)}
      />

      <ModalDespesaPdaf
        aberto={modalDespesa.aberto}
        onFechar={() =>
          setModalDespesa({ aberto: false, item: null, rateio: false })
        }
        exercicio={exercicio}
        exercicioCarregado={Number(dados?.exercicio || exercicio)}
        trimestre={trimestreSelecionado || 1}
        dadosTrimestre={dadosTri}
        todosTrimestres={dados?.trimestres || null}
        comprometimentoAnosFuturos={dados?.comprometimento_anos_futuros || null}
        onMudarTrimestreExercicio={(novoAno, novoTri) => {
          if (Number(novoAno) && Number(novoAno) !== Number(exercicio)) {
            setExercicio(Number(novoAno));
          }
          if ([1, 2, 3, 4].includes(Number(novoTri))) {
            setTrimestreSelecionado(Number(novoTri));
            setEtapaAtiva("despesas");
          }
        }}
        onAbrirDespesaExistente={handleAbrirDespesaExistente}
        despesaEdicao={modalDespesa.item}
        despesasExistentes={dados?.despesas || []}
        recursosProprios={dados?.recursos_proprios || []}
        modoRateioInicial={modalDespesa.rateio}
        onSalvo={(anoAlvo) => carregarPdaf(anoAlvo || exercicio)}
      />

      <ModalRecursosPropriosPdaf
        aberto={modalRecursoProprio.aberto}
        onFechar={() => setModalRecursoProprio({ aberto: false, item: null })}
        exercicio={exercicio}
        trimestre={trimestreSelecionado || 1}
        portarias={portariasCadastradas}
        todosTrimestres={dados?.trimestres || null}
        itemEdicao={modalRecursoProprio.item}
        onSalvo={async ({ exercicio: anoDest, trimestre: triDest } = {}) => {
          const anoEfetivo = Number(anoDest || exercicio);
          if (anoEfetivo !== Number(exercicio)) {
            setExercicio(anoEfetivo);
          }
          if ([1, 2, 3, 4].includes(Number(triDest))) {
            setTrimestreSelecionado(Number(triDest));
            setEtapaAtiva("envio");
          }
          await carregarPdaf(anoEfetivo);
        }}
      />

      {/* Mini-Modal Prêmium de Confirmação de Exclusão de Recursos Próprios */}
      {confirmacaoExclusaoRp && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-rose-700 via-rose-600 to-red-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                  <ShieldExclamationIcon className="w-6 h-6 text-white" />
                </div>
                <div>
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-rose-100">
                    Recursos Próprios • PDAF
                  </span>
                  <h3 className="text-base font-extrabold leading-tight">
                    Remover Ressarcimento
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmacaoExclusaoRp(null)}
                className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                Confirma remover o ressarcimento de{" "}
                <strong>{formatBRL(confirmacaoExclusaoRp.valor)}</strong> (
                {confirmacaoExclusaoRp.natureza === "CAPITAL"
                  ? "Capital"
                  : "Custeio"}{" "}
                • {formatDataBR(confirmacaoExclusaoRp.data_deposito)})? O saldo
                recomposto será estornado automaticamente do trimestre.
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmacaoExclusaoRp(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarExclusaoRecursoProprio}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 shadow-sm cursor-pointer"
                >
                  Confirmar Remoção
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mini-Modal Prêmium — Confirmação de Retomada de Edição (Regra 1: antes do recebimento oficial da UNIAG) */}
      {confirmarRetomadaEdicao && (
        <div className="fixed inset-0 z-[72] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <LockOpenIcon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-blue-200">
                    Custódia Pré-Análise • {trimestreSelecionado}º Trimestre/{exercicio}
                  </span>
                  <h3 className="text-base font-extrabold leading-tight">
                    Retomar Edição do Trimestre?
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmarRetomadaEdicao(false)}
                className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                Como a servidora responsável da <strong>UNIAG</strong> ainda não iniciou oficialmente a conferência, você pode reabrir o{" "}
                <strong>
                  {trimestreSelecionado}º Trimestre/{exercicio}
                </strong>{" "}
                para realizar ajustes.
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Enquanto estiver em edição, o trimestre sai da fila de análise da Regional. Ao concluir os ajustes, clique novamente em{" "}
                <strong>Enviar para Pré-Análise UNIAG</strong>.
              </p>
              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={reabrindoTrimestre}
                  onClick={() => setConfirmarRetomadaEdicao(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Manter Enviado
                </button>
                <button
                  type="button"
                  disabled={reabrindoTrimestre}
                  onClick={handleConfirmarReabrirTrimestre}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-blue-900 hover:bg-blue-950 disabled:opacity-50 shadow-sm cursor-pointer"
                >
                  {reabrindoTrimestre ? "Reabrindo..." : "Sim, Retomar Edição"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Prêmium — Resultado da Leitura Inteligente de Extratos BRB PDAF */}
      {modalResultadoExtratos && (
        <div className="fixed inset-0 z-[73] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-blue-950 via-blue-900 to-emerald-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  <CheckCircleIcon className="w-6 h-6 text-emerald-300" />
                </div>
                <div>
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-emerald-200">
                    Automação de Rendimentos • BRB PDAF
                  </span>
                  <h3 className="text-base font-extrabold leading-tight">
                    Extrato(s) Identificado(s) e Salvo(s)
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalResultadoExtratos(null)}
                className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                Os arquivos em PDF foram armazenados com segurança para consulta pela{" "}
                <strong>Escola, Contabilidade e CRE/UNIAG</strong>, e os campos de rendimento
                de cada mês já foram preenchidos automaticamente:
              </p>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {(modalResultadoExtratos.importados || []).map((it) => (
                  <div
                    key={`${it.ano}_${it.mes}`}
                    className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-blue-950">
                          {it.mes_nome} ({it.label})
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-900">
                          {it.trimestre}º Tri/{it.ano}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        Arquivo: {it.nome_arquivo}
                        {it.data_credito_iso
                          ? ` • Crédito: ${formatDataBR(it.data_credito_iso)}`
                          : ""}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <strong className="block text-sm font-extrabold text-emerald-900">
                        {formatBRL(it.valor)}
                      </strong>
                      <button
                        type="button"
                        onClick={() =>
                          abrirDocumentoDossiePdaf(api, it.documento_id)
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold text-blue-700 hover:underline cursor-pointer"
                      >
                        <EyeIcon className="w-3.5 h-3.5" />
                        Ver PDF
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 leading-relaxed">
                <strong>Próximo passo do contador/gestor:</strong> confirme nos botões abaixo de cada mês se o respectivo rendimento será destinado a{" "}
                <strong>Custeio</strong> ou <strong>Capital</strong>.
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setModalResultadoExtratos(null)}
                  className="px-5 py-2.5 rounded-xl text-xs font-extrabold text-white bg-blue-900 hover:bg-blue-950 shadow-sm cursor-pointer"
                >
                  Conferir Custeio / Capital
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Prêmium — Confirmação de Remoção de Extrato Mensal */}
      {confirmacaoExclusaoExtrato && (
        <div className="fixed inset-0 z-[74] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-rose-700 via-rose-600 to-red-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                  <TrashIcon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-rose-100">
                    Extrato de Rendimentos • {confirmacaoExclusaoExtrato.label}
                  </span>
                  <h3 className="text-base font-extrabold leading-tight">
                    Remover Extrato em PDF?
                  </h3>
                </div>
              </div>
              <button
                type="button"
                disabled={removendoExtrato}
                onClick={() => setConfirmacaoExclusaoExtrato(null)}
                className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                Deseja remover o extrato{" "}
                <strong>{confirmacaoExclusaoExtrato.nomeOriginal}</strong> do mês{" "}
                <strong>{confirmacaoExclusaoExtrato.label}</strong> (
                {formatBRL(confirmacaoExclusaoExtrato.valor)})?
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Dica: se quiser apenas substituir pelo PDF correto, basta clicar diretamente no botão{" "}
                <strong>EXTRATOS</strong> e enviar o novo arquivo do mês.
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={removendoExtrato}
                  onClick={() => setConfirmacaoExclusaoExtrato(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={removendoExtrato}
                  onClick={() => handleConfirmarRemocaoExtrato(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-800 bg-amber-100 hover:bg-amber-200 border border-amber-300 cursor-pointer"
                >
                  Manter Valor Manual
                </button>
                <button
                  type="button"
                  disabled={removendoExtrato}
                  onClick={() => handleConfirmarRemocaoExtrato(true)}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 shadow-sm cursor-pointer"
                >
                  {removendoExtrato ? "Removendo..." : "Remover e Zerar Mês"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Prêmium — Confirmação de Exclusão de Despesa (Simples ou Compra Rateada) */}
      {confirmacaoExclusaoDespesa && (
        <div className="fixed inset-0 z-[74] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-rose-700 via-rose-600 to-red-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                  <TrashIcon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-rose-100">
                    Despesas Realizadas • {trimestreSelecionado}º Trimestre/{exercicio}
                  </span>
                  <h3 className="text-base font-extrabold leading-tight">
                    Excluir Compra {confirmacaoExclusaoDespesa.item.compra}?
                  </h3>
                </div>
              </div>
              <button
                type="button"
                disabled={excluindoDespesa}
                onClick={() => setConfirmacaoExclusaoDespesa(null)}
                className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1 text-xs">
                <div className="font-extrabold text-slate-900 text-sm">
                  {confirmacaoExclusaoDespesa.item.fornecedor}
                </div>
                <div className="text-slate-600">
                  Data Pagto:{" "}
                  <strong>
                    {formatDataBR(confirmacaoExclusaoDespesa.item.data_pagamento)}
                  </strong>
                  {confirmacaoExclusaoDespesa.item.documento_fiscal
                    ? ` • Doc: ${confirmacaoExclusaoDespesa.item.documento_fiscal}`
                    : ""}
                </div>
                {confirmacaoExclusaoDespesa.ehRateio ? (
                  <div className="pt-1.5 mt-1.5 border-t border-slate-200 space-y-1">
                    <div className="font-extrabold text-amber-900">
                      ⚡ Compra Rateada em {confirmacaoExclusaoDespesa.qtdParcelas} fontes (Total:{" "}
                      {formatBRL(confirmacaoExclusaoDespesa.valorTotalCompra)}):
                    </div>
                    {confirmacaoExclusaoDespesa.irmasRateio.map((ir) => {
                      const valIr =
                        Number(ir.valor_custeio || 0) +
                        Number(ir.valor_capital || 0);
                      const ehClicada =
                        Number(ir.id) ===
                        Number(confirmacaoExclusaoDespesa.item.id);
                      return (
                        <div
                          key={ir.id}
                          className={`flex items-center justify-between px-2 py-1 rounded ${
                            ehClicada
                              ? "bg-rose-50 text-rose-900 font-bold border border-rose-200"
                              : "text-slate-700"
                          }`}
                        >
                          <span>Fonte: {ir.fonte_codigo}</span>
                          <span>{formatBRL(valIr)}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-slate-700">
                    Fonte:{" "}
                    <strong>
                      {confirmacaoExclusaoDespesa.item.fonte_codigo}
                    </strong>{" "}
                    • Valor:{" "}
                    <strong className="text-rose-700">
                      {formatBRL(confirmacaoExclusaoDespesa.valorParcela)}
                    </strong>
                  </div>
                )}
              </div>

              {confirmacaoExclusaoDespesa.ehRateio ? (
                <p className="text-xs text-slate-600 leading-relaxed">
                  Escolha se deseja excluir a{" "}
                  <strong>
                    Compra {confirmacaoExclusaoDespesa.item.compra} inteira
                  </strong>{" "}
                  (todas as parcelas e o dossiê anexado), remover apenas a parcela da fonte{" "}
                  <strong>
                    {confirmacaoExclusaoDespesa.item.fonte_codigo}
                  </strong>{" "}
                  ou abrir a edição do rateio:
                </p>
              ) : (
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  Esta ação removerá o lançamento e seus anexos digitais, estornando o saldo automaticamente para{" "}
                  <strong>
                    {confirmacaoExclusaoDespesa.item.fonte_codigo}
                  </strong>{" "}
                  e renumerando a sequência do trimestre.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={excluindoDespesa}
                  onClick={() => setConfirmacaoExclusaoDespesa(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>

                {confirmacaoExclusaoDespesa.ehRateio && (
                  <>
                    <button
                      type="button"
                      disabled={excluindoDespesa}
                      onClick={() => {
                        const itemEdit = confirmacaoExclusaoDespesa.item;
                        setConfirmacaoExclusaoDespesa(null);
                        setModalDespesa({
                          aberto: true,
                          item: itemEdit,
                          rateio: false,
                        });
                      }}
                      className="px-3.5 py-2 rounded-xl text-xs font-extrabold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 cursor-pointer"
                    >
                      Editar Rateio
                    </button>

                    <button
                      type="button"
                      disabled={excluindoDespesa}
                      onClick={() => handleConfirmarExclusaoDespesa("parcela")}
                      className="px-3.5 py-2 rounded-xl text-xs font-extrabold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 disabled:opacity-50 cursor-pointer"
                    >
                      {excluindoDespesa
                        ? "Excluindo..."
                        : `Só Parcela ${confirmacaoExclusaoDespesa.item.fonte_codigo}`}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={excluindoDespesa}
                  onClick={() => handleConfirmarExclusaoDespesa("grupo")}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 shadow-sm cursor-pointer"
                >
                  {excluindoDespesa
                    ? "Excluindo..."
                    : confirmacaoExclusaoDespesa.ehRateio
                    ? `Excluir Compra ${confirmacaoExclusaoDespesa.item.compra} Inteira`
                    : "Confirmar Exclusão"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Prêmium — Confirmação de Exclusão de Portaria / Emenda */}
      {confirmacaoExclusaoPortaria && (
        <div className="fixed inset-0 z-[74] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-rose-700 via-rose-600 to-red-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
                  <TrashIcon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-rose-100">
                    Portarias & Emendas • PDAF
                  </span>
                  <h3 className="text-base font-extrabold leading-tight">
                    Excluir Portaria {confirmacaoExclusaoPortaria.numero}?
                  </h3>
                </div>
              </div>
              <button
                type="button"
                disabled={excluindoPortaria}
                onClick={() => setConfirmacaoExclusaoPortaria(null)}
                className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                Confirma remover a Portaria/Emenda{" "}
                <strong>{confirmacaoExclusaoPortaria.numero}</strong>? A exclusão só é permitida quando não houver despesas ou ressarcimentos vinculados a ela.
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={excluindoPortaria}
                  onClick={() => setConfirmacaoExclusaoPortaria(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={excluindoPortaria}
                  onClick={handleConfirmarExclusaoPortaria}
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 shadow-sm cursor-pointer"
                >
                  {excluindoPortaria ? "Excluindo..." : "Confirmar Exclusão"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mini-Modal Prêmium de Bloqueio / Erro Operacional */}
      {erroExclusaoRp && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-rose-700 via-rose-600 to-amber-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <ShieldExclamationIcon className="w-6 h-6 text-white shrink-0" />
                <h3 className="text-base font-extrabold">
                  {typeof erroExclusaoRp === "object"
                    ? erroExclusaoRp.titulo
                    : "Exclusão Bloqueada pelo Motor Contábil"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setErroExclusaoRp(null)}
                className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {typeof erroExclusaoRp === "object"
                  ? erroExclusaoRp.mensagem
                  : erroExclusaoRp}
              </p>
              <button
                type="button"
                onClick={() => setErroExclusaoRp(null)}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
