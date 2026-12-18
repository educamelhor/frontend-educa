// src/features/secretaria/turmas/agrupamentos/AgrupamentoFormModal.jsx
import React, { useState, useEffect, useMemo } from "react";
import ReactDOM from "react-dom";
import {
  XMarkIcon,
  UserGroupIcon,
  Square3Stack3DIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  BookOpenIcon,
  PlusIcon,
  MinusIcon,
  SparklesIcon,
} from "@heroicons/react/24/solid";
import api from "../../../../services/api";

const TIPOS = [
  { value: "IFA", label: "IFA — Itinerário Formativo de Aprofundamento" },
  { value: "PCA", label: "PCA — Percurso Comum de Aprofundamento" },
  { value: "ELETIVA", label: "Eletiva / Unidade Curricular Eletiva" },
  { value: "PROJETO", label: "Projeto Integrador / Interdisciplinar" },
  { value: "OUTRO", label: "Outro Agrupamento Temático" },
];

const TURNOS = ["Matutino", "Vespertino", "Noturno", "Integral"];

const SEMESTRES = [
  { value: 1, label: "1º Semestre" },
  { value: 2, label: "2º Semestre" },
  { value: 0, label: "Anual (Ambos os semestres)" },
];

const STATUS_OPCOES = [
  { value: "ABERTO", label: "Aberto (em formação / ativo)" },
  { value: "RASCUNHO", label: "Rascunho (planejamento)" },
  { value: "ENCERRADO", label: "Encerrado (concluído)" },
];

const FORMATOS_SUFIXO = [
  { value: "T_NUM", label: "T01, T02…", desc: "Padrão Agrupamentos" },
  { value: "LETRA", label: "A, B, C…", desc: "Alfabético" },
  { value: "NUM", label: "01, 02…", desc: "Numérico" },
];

const ATALHOS_QTD_LOTE = [2, 4, 6, 8, 10, 12];
const LETRAS_ALFABETO = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

const PALAVRAS_PRESERVAR_ROMANO = new Set([
  "DIVERSIFICADA",
  "PARTE",
  "BLOCO",
  "MODULO",
  "MÓDULO",
  "CICLO",
  "ETAPA",
  "NIVEL",
  "NÍVEL",
  "EIXO",
]);

function normalizarChaveComparacao(valor = "") {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

function obterNomeTurma(t) {
  return String(
    t?.turma || t?.nome || t?.nome_oficial || (t?.id ? `Turma #${t.id}` : "")
  ).trim();
}

function extrairSerieTurma(t) {
  const serieExpl = String(t?.serie || "").replace(/\s+/g, " ").trim();
  if (serieExpl) return serieExpl.toUpperCase();
  const nome = obterNomeTurma(t).toUpperCase();
  const m = nome.match(
    /^(\d+[ºª°]?\s*(?:ANO|S[EÉ]RIE|PER[IÍ]ODO|SEGMENTO|ETAPA)|INFANTIL\s+(?:I{1,3}|IV|V))/i
  );
  return m ? m[1].replace(/\s+/g, " ").trim().toUpperCase() : "TURMAS";
}

function extrairRotuloCurtoTurma(turmaObj, serieLabel = "") {
  const nome = obterNomeTurma(turmaObj);
  if (!nome) return "";
  if (serieLabel) {
    const normNome = normalizarChaveComparacao(nome);
    const normSerie = normalizarChaveComparacao(serieLabel);
    if (normSerie && normNome.startsWith(normSerie)) {
      const resto = nome
        .slice(serieLabel.length)
        .replace(/^[\s\-–—/]+/, "")
        .trim();
      if (resto) return resto;
    }
  }
  return nome;
}

function extrairPrefixoBaseAgrupamento(nomeBruto = "", formatoSufixo = "T_NUM") {
  let texto = String(nomeBruto || "")
    .trim()
    .replace(/\s+/g, " ");
  if (!texto) return { prefixo: "", removeuSufixo: false };

  const original = texto;
  const fmt = String(formatoSufixo || "T_NUM").toUpperCase();

  if (fmt === "T_NUM") {
    texto = texto.replace(/(?:\s*[-–—/]\s*|\s+)T\d{1,3}$/i, "").trim();
  } else if (fmt === "NUM") {
    texto = texto.replace(/(?:\s*[-–—/]\s*|\s+)\d{1,3}$/i, "").trim();
  } else if (fmt === "LETRA") {
    const matchHifen = texto.match(/^(.*?)(?:\s*[-–—/]\s*)([A-Za-z])$/);
    if (matchHifen && matchHifen[1].trim()) {
      texto = matchHifen[1].trim();
    } else {
      const matchEspaco = texto.match(/^(.*?)\s+([A-Za-z])$/);
      if (matchEspaco && matchEspaco[1].trim()) {
        const candidatoBase = matchEspaco[1].trim();
        const ultimaPalavra = candidatoBase.split(/\s+/).pop().toUpperCase();
        const letraFinal = matchEspaco[2].toUpperCase();
        const pareceRomano =
          ["I", "V", "X"].includes(letraFinal) && PALAVRAS_PRESERVAR_ROMANO.has(ultimaPalavra);
        if (!pareceRomano) {
          texto = candidatoBase;
        }
      }
    }
  }

  const limpo = texto.replace(/[-–—/\s]+$/, "").trim();
  return {
    prefixo: limpo,
    removeuSufixo: limpo.length > 0 && limpo.toUpperCase() !== original.toUpperCase(),
  };
}

export default function AgrupamentoFormModal({
  open,
  onClose,
  onSaved,
  agrupamento = null,
  agrupamentosExistentes = [],
  anoLetivoPadrao = new Date().getFullYear(),
  turnoPadrao = "Matutino",
  semestrePadrao = 0,
}) {
  const [form, setForm] = useState({
    nome: "",
    tipo: "PROJETO",
    turno: turnoPadrao && turnoPadrao !== "TODOS" ? turnoPadrao : "Matutino",
    semestre: semestrePadrao !== undefined && semestrePadrao !== "TODOS" ? Number(semestrePadrao) : 0,
    etapa_id: "",
    capacidade: "",
    status: "ABERTO",
    ano_letivo: anoLetivoPadrao,
  });

  // Vínculo opcional de atividade/disciplina já na criação (economiza abrir "Atividades" card por card)
  const [disciplinasEscola, setDisciplinasEscola] = useState([]);
  const [disciplinaIdInicial, setDisciplinaIdInicial] = useState("");
  const [cargaSemanalInicial, setCargaSemanalInicial] = useState(2);

  // Estados da Criação Inteligente em Lote (ON/OFF)
  const [loteAtivo, setLoteAtivo] = useState(false);
  const [formatoSufixo, setFormatoSufixo] = useState("T_NUM");
  const [quantidadeLote, setQuantidadeLote] = useState(10);
  const [numeroInicialLote, setNumeroInicialLote] = useState(1);
  const [letraInicialLote, setLetraInicialLote] = useState("A");

  // Modal Executivo de Confirmação & Comprovante (2 etapas)
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [executingLote, setExecutingLote] = useState(false);
  const [resultadoLote, setResultadoLote] = useState(null);
  const [erroExecucaoLote, setErroExecucaoLote] = useState("");

  const [etapas, setEtapas] = useState([]);
  const [turmasEscola, setTurmasEscola] = useState([]);
  const [turmaIdsSelecionadas, setTurmaIdsSelecionadas] = useState([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!open) return;
    setErro("");
    setConfirmModalOpen(false);
    setResultadoLote(null);
    setErroExecucaoLote("");
    setExecutingLote(false);

    api
      .get("/api/etapas")
      .then((res) => {
        const lista = Array.isArray(res.data) ? res.data : [];
        setEtapas(lista.filter((e) => e.ativa !== 0));
      })
      .catch((err) => console.error("Erro ao carregar etapas:", err));

    api
      .get("/api/turmas")
      .then((res) => {
        const lista = Array.isArray(res.data) ? res.data : [];
        setTurmasEscola(lista);
      })
      .catch(() => setTurmasEscola([]));

    api
      .get("/api/disciplinas")
      .then((res) => {
        const lista = Array.isArray(res.data) ? res.data : [];
        const unicas = lista
          .filter((d) => !d.mesclada_em)
          .sort((a, b) => String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR"));
        setDisciplinasEscola(unicas);
      })
      .catch(() => setDisciplinasEscola([]));

    if (agrupamento) {
      setLoteAtivo(false);
      setDisciplinaIdInicial("");
      setCargaSemanalInicial(2);
      setForm({
        nome: agrupamento.nome || "",
        tipo: agrupamento.tipo || "IFA",
        turno: agrupamento.turno || "Matutino",
        semestre: agrupamento.semestre ?? 0,
        etapa_id: agrupamento.etapa_id || "",
        capacidade: agrupamento.capacidade ?? "",
        status: agrupamento.status || "ABERTO",
        ano_letivo: agrupamento.ano_letivo || anoLetivoPadrao,
      });
      setTurmaIdsSelecionadas(
        Array.isArray(agrupamento.turma_ids) ? agrupamento.turma_ids.map(Number) : []
      );
    } else {
      setLoteAtivo(false);
      setFormatoSufixo("T_NUM");
      setQuantidadeLote(10);
      setNumeroInicialLote(1);
      setLetraInicialLote("A");
      setDisciplinaIdInicial("");
      setCargaSemanalInicial(2);
      setForm({
        nome: "",
        tipo: "PROJETO",
        turno: turnoPadrao && turnoPadrao !== "TODOS" ? turnoPadrao : "Matutino",
        semestre:
          semestrePadrao !== undefined && semestrePadrao !== "TODOS"
            ? Number(semestrePadrao)
            : 0,
        etapa_id: "",
        capacidade: "",
        status: "ABERTO",
        ano_letivo: anoLetivoPadrao,
      });
      setTurmaIdsSelecionadas([]);
    }
  }, [open, agrupamento, anoLetivoPadrao, turnoPadrao, semestrePadrao]);

  const maxQuantidadePermitida = useMemo(() => {
    if (formatoSufixo === "LETRA") {
      const code = String(letraInicialLote || "A").toUpperCase().charCodeAt(0);
      if (code >= 65 && code <= 90) return 90 - code + 1;
      return 26;
    }
    return 30;
  }, [formatoSufixo, letraInicialLote]);

  useEffect(() => {
    if (quantidadeLote > maxQuantidadePermitida) {
      setQuantidadeLote(maxQuantidadePermitida);
    }
  }, [maxQuantidadePermitida, quantidadeLote]);

  const disciplinaSelecionadaObj = useMemo(() => {
    if (!disciplinaIdInicial) return null;
    return (
      disciplinasEscola.find((d) => Number(d.id) === Number(disciplinaIdInicial)) || null
    );
  }, [disciplinaIdInicial, disciplinasEscola]);

  // Simulação em tempo real do lote + detecção anti-duplicidade contra agrupamentos já cadastrados
  const simulacaoLote = useMemo(() => {
    const { prefixo, removeuSufixo } = extrairPrefixoBaseAgrupamento(
      form.nome,
      formatoSufixo
    );
    const qtd = Math.min(
      Math.max(1, Number(quantidadeLote) || 1),
      maxQuantidadePermitida
    );

    const existentesKeys = new Set(
      (agrupamentosExistentes || [])
        .filter(
          (ag) =>
            Number(ag.ano_letivo) === Number(form.ano_letivo) &&
            String(ag.turno || "").toLowerCase() === String(form.turno || "").toLowerCase() &&
            Number(ag.semestre ?? 0) === Number(form.semestre ?? 0)
        )
        .map((ag) => normalizarChaveComparacao(ag.nome))
    );

    if (!prefixo) {
      return {
        prefixo: "",
        removeuSufixo: false,
        itens: [],
        novas: [],
        jaExistentes: [],
        sufixoInicial: "",
        sufixoFinal: "",
      };
    }

    const itens = [];
    let sufixoInicial = "";
    let sufixoFinal = "";

    if (formatoSufixo === "LETRA") {
      const codeIni = String(letraInicialLote || "A").toUpperCase().charCodeAt(0);
      for (let i = 0; i < qtd; i++) {
        const letra = String.fromCharCode(codeIni + i);
        const nomeCompleto = `${prefixo} ${letra}`;
        const jaExiste = existentesKeys.has(normalizarChaveComparacao(nomeCompleto));
        itens.push({ nome: nomeCompleto, sufixo: letra, jaExiste });
        if (i === 0) sufixoInicial = letra;
        if (i === qtd - 1) sufixoFinal = letra;
      }
    } else {
      const numIni = Math.min(Math.max(1, Number(numeroInicialLote) || 1), 99);
      for (let i = 0; i < qtd; i++) {
        const n = numIni + i;
        const pad = String(n).padStart(2, "0");
        const sufixo = formatoSufixo === "T_NUM" ? `T${pad}` : pad;
        const nomeCompleto = `${prefixo} - ${sufixo}`;
        const jaExiste = existentesKeys.has(normalizarChaveComparacao(nomeCompleto));
        itens.push({ nome: nomeCompleto, sufixo, jaExiste });
        if (i === 0) sufixoInicial = sufixo;
        if (i === qtd - 1) sufixoFinal = sufixo;
      }
    }

    return {
      prefixo,
      removeuSufixo,
      itens,
      novas: itens.filter((i) => !i.jaExiste),
      jaExistentes: itens.filter((i) => i.jaExiste),
      sufixoInicial,
      sufixoFinal,
    };
  }, [
    form.nome,
    form.ano_letivo,
    form.turno,
    form.semestre,
    formatoSufixo,
    quantidadeLote,
    numeroInicialLote,
    letraInicialLote,
    maxQuantidadePermitida,
    agrupamentosExistentes,
  ]);

  if (!open) return null;

  const semestreLabel =
    SEMESTRES.find((s) => Number(s.value) === Number(form.semestre))?.label || "Anual";
  const tipoLabel =
    TIPOS.find((t) => t.value === form.tipo)?.label || form.tipo;
  const etapaLabel = form.etapa_id
    ? etapas.find((e) => Number(e.id) === Number(form.etapa_id))?.nome || "Selecionada"
    : "Todas as etapas / Misto";

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErro("");

    if (!form.nome.trim()) {
      setErro(
        loteAtivo
          ? "Informe o nome base do agrupamento (ex.: PRÁTICA DE LEITURA)."
          : "Informe o nome da turma de agrupamento."
      );
      return;
    }

    if (!agrupamento && loteAtivo) {
      if (!simulacaoLote.prefixo) {
        setErro("Informe um nome base válido para gerar o lote.");
        return;
      }
      if (simulacaoLote.novas.length === 0) {
        setErro(
          "Todos os agrupamentos deste intervalo já estão cadastrados neste ano, turno e semestre."
        );
        return;
      }
      setResultadoLote(null);
      setErroExecucaoLote("");
      setConfirmModalOpen(true);
      return;
    }

    setSalvando(true);
    try {
      const payload = {
        nome: form.nome.trim(),
        tipo: form.tipo,
        turno: form.turno,
        semestre: Number(form.semestre),
        etapa_id: form.etapa_id ? Number(form.etapa_id) : null,
        capacidade: form.capacidade ? Number(form.capacidade) : null,
        status: form.status,
        ano_letivo: Number(form.ano_letivo),
        turma_ids: turmaIdsSelecionadas,
        ...(!agrupamento?.id && disciplinaIdInicial
          ? {
              disciplina_id: Number(disciplinaIdInicial),
              carga_semanal: Math.min(Math.max(1, Number(cargaSemanalInicial) || 2), 20),
            }
          : {}),
      };

      if (agrupamento?.id) {
        await api.put(`/api/agrupamentos/${agrupamento.id}`, payload);
      } else {
        await api.post("/api/agrupamentos", payload);
      }

      if (onSaved) onSaved();
      onClose();
    } catch (err) {
      const msg =
        err?.response?.data?.message || "Não foi possível salvar a turma de agrupamento.";
      setErro(msg);
    } finally {
      setSalvando(false);
    }
  };

  const handleConfirmarCriacaoLote = async () => {
    setExecutingLote(true);
    setErroExecucaoLote("");
    try {
      const payloadLote = {
        prefixo: simulacaoLote.prefixo,
        nome: simulacaoLote.prefixo,
        formato_sufixo: formatoSufixo,
        numero_inicial: Number(numeroInicialLote) || 1,
        letra_inicial: letraInicialLote,
        quantidade: simulacaoLote.itens.length,
        tipo: form.tipo,
        turno: form.turno,
        semestre: Number(form.semestre),
        etapa_id: form.etapa_id ? Number(form.etapa_id) : null,
        capacidade: form.capacidade ? Number(form.capacidade) : null,
        status: form.status,
        ano_letivo: Number(form.ano_letivo),
        turma_ids: turmaIdsSelecionadas,
        ...(disciplinaIdInicial
          ? {
              disciplina_id: Number(disciplinaIdInicial),
              carga_semanal: Math.min(Math.max(1, Number(cargaSemanalInicial) || 2), 20),
            }
          : {}),
      };

      const { data } = await api.post("/api/agrupamentos/lote", payloadLote);
      setResultadoLote(data);
      if (onSaved) onSaved();
    } catch (err) {
      setErroExecucaoLote(
        err?.response?.data?.message ||
          "Não foi possível concluir a criação em lote dos agrupamentos."
      );
    } finally {
      setExecutingLote(false);
    }
  };

  const handlePrepararNovoLote = () => {
    setConfirmModalOpen(false);
    setResultadoLote(null);
    setErroExecucaoLote("");
    setForm((prev) => ({ ...prev, nome: "" }));
    setDisciplinaIdInicial("");
    setNumeroInicialLote(1);
    setLetraInicialLote("A");
    setTurmaIdsSelecionadas([]);
  };

  const handlePrepararProximoPolo = () => {
    const qtdAtual = Math.max(1, Number(quantidadeLote) || 1);
    setConfirmModalOpen(false);
    setResultadoLote(null);
    setErroExecucaoLote("");
    if (formatoSufixo === "LETRA") {
      const codeAtual = String(letraInicialLote || "A").toUpperCase().charCodeAt(0);
      const proxCode = Math.min(90, codeAtual + qtdAtual);
      setLetraInicialLote(String.fromCharCode(proxCode));
    } else {
      const numAtual = Math.max(1, Number(numeroInicialLote) || 1);
      setNumeroInicialLote(Math.min(99, numAtual + qtdAtual));
    }
    setTurmaIdsSelecionadas([]);
  };

  const turmasFiltradasTurno = useMemo(() => {
    const turnoFormNorm = String(form.turno || "").trim().toLowerCase();
    const filtradas = turmasEscola.filter(
      (t) =>
        (!t.ano || Number(t.ano) === Number(form.ano_letivo)) &&
        (String(t.turno || "").trim().toLowerCase() === turnoFormNorm ||
          turnoFormNorm === "integral")
    );
    return [...filtradas].sort((a, b) => {
      const ordA = Number(a.serie_ordem) || 99;
      const ordB = Number(b.serie_ordem) || 99;
      if (ordA !== ordB) return ordA - ordB;
      return obterNomeTurma(a).localeCompare(obterNomeTurma(b), "pt-BR", {
        numeric: true,
        sensitivity: "base",
      });
    });
  }, [turmasEscola, form.ano_letivo, form.turno]);

  // Remove IDs órfãos caso o usuário troque Ano Letivo ou Turno após marcar turmas
  useEffect(() => {
    if (!open || turmasEscola.length === 0) return;
    const validIds = new Set(turmasFiltradasTurno.map((t) => Number(t.id)));
    setTurmaIdsSelecionadas((prev) => {
      const next = prev.filter((id) => validIds.has(Number(id)));
      return next.length === prev.length ? prev : next;
    });
  }, [open, turmasEscola.length, turmasFiltradasTurno]);

  // Atalhos inteligentes por Série e Polos (1ª metade / 2ª metade) para seleção em 1 clique
  const atalhosPolosESeries = useMemo(() => {
    if (turmasFiltradasTurno.length === 0) return [];
    const gruposMap = new Map();
    for (const t of turmasFiltradasTurno) {
      const serieKey = extrairSerieTurma(t);
      if (!gruposMap.has(serieKey)) {
        gruposMap.set(serieKey, []);
      }
      gruposMap.get(serieKey).push(t);
    }

    const chips = [];
    for (const [serieLabel, lista] of gruposMap.entries()) {
      const idsSerie = lista.map((t) => Number(t.id));
      chips.push({
        key: `serie_${serieLabel}`,
        label: `${serieLabel} (${lista.length})`,
        ids: idsSerie,
        isPolo: false,
      });

      if (lista.length >= 4) {
        const meio = Math.ceil(lista.length / 2);
        const polo1 = lista.slice(0, meio);
        const polo2 = lista.slice(meio);
        if (polo1.length >= 2 && polo2.length >= 2) {
          const p1Ini = extrairRotuloCurtoTurma(polo1[0], serieLabel);
          const p1Fim = extrairRotuloCurtoTurma(polo1[polo1.length - 1], serieLabel);
          const p2Ini = extrairRotuloCurtoTurma(polo2[0], serieLabel);
          const p2Fim = extrairRotuloCurtoTurma(polo2[polo2.length - 1], serieLabel);
          chips.push({
            key: `polo1_${serieLabel}`,
            label: `Polo 1: ${serieLabel} (${p1Ini}–${p1Fim})`,
            ids: polo1.map((t) => Number(t.id)),
            isPolo: true,
          });
          chips.push({
            key: `polo2_${serieLabel}`,
            label: `Polo 2: ${serieLabel} (${p2Ini}–${p2Fim})`,
            ids: polo2.map((t) => Number(t.id)),
            isPolo: true,
          });
        }
      }
    }
    return chips;
  }, [turmasFiltradasTurno]);

  const turmasSelecionadasNomes = useMemo(() => {
    const selSet = new Set(turmaIdsSelecionadas.map(Number));
    return turmasFiltradasTurno
      .filter((t) => selSet.has(Number(t.id)))
      .map((t) => obterNomeTurma(t));
  }, [turmasFiltradasTurno, turmaIdsSelecionadas]);

  return ReactDOM.createPortal(
    <>
      <div
        className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm transition-all"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl flex flex-col overflow-hidden border border-slate-100 animate-fadeIn max-h-[92vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header Premium */}
          <div className="bg-gradient-to-r from-indigo-700 via-purple-700 to-pink-700 p-6 flex justify-between items-center text-white relative overflow-hidden flex-shrink-0">
            <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full translate-x-20 -translate-y-20 blur-3xl pointer-events-none" />
            <div className="flex items-center gap-4 relative z-10">
              <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-md border border-white/20 shadow-inner">
                <UserGroupIcon className="w-7 h-7 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2 flex-wrap">
                  <span>
                    {agrupamento
                      ? "Editar Turma de Agrupamento"
                      : "Nova Turma de Agrupamento"}
                  </span>
                  {!agrupamento && loteAtivo && (
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-400/25 text-emerald-100 border border-emerald-300/50">
                      Modo Lote Ativo
                    </span>
                  )}
                </h2>
                <p className="text-indigo-100 text-xs mt-1">
                  Turma mista para recomposição/avanço, itinerários, eletivas e projetos
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="bg-white/10 hover:bg-white/20 p-2.5 rounded-full transition-all text-white z-10 cursor-pointer"
              title="Fechar"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>

          {/* Formulário com rolagem interna limpa */}
          <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
            {erro && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl font-medium">
                {erro}
              </div>
            )}

            {/* Barra Inteligente: Chave Criar em Lote (ON/OFF) — apenas na criação */}
            {!agrupamento && (
              <div
                className={`rounded-2xl border p-3.5 transition-all ${
                  loteAtivo
                    ? "bg-gradient-to-br from-indigo-50 via-purple-50/70 to-white border-indigo-300 shadow-sm"
                    : "bg-slate-50 border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`p-2 rounded-xl ${
                        loteAtivo
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "bg-white text-slate-500 border border-slate-200"
                      }`}
                    >
                      <Square3Stack3DIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                        <span>Criar Agrupamentos em Lote</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                            loteAtivo
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {loteAtivo ? "ON" : "OFF"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Gera múltiplos agrupamentos (ex.: T01 até T10) e já vincula a disciplina de uma só vez
                      </p>
                    </div>
                  </div>

                  {/* Pill Toggle ON/OFF */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={loteAtivo}
                    onClick={() => setLoteAtivo((v) => !v)}
                    className={`relative inline-flex h-7 w-14 flex-shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none ${
                      loteAtivo ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        loteAtivo ? "translate-x-8" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {/* Controles Expansíveis do Modo Lote */}
                {loteAtivo && (
                  <div className="mt-3.5 pt-3.5 border-t border-indigo-200/70 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {/* Quantidade */}
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                          Quantos Agrupamentos?
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setQuantidadeLote((q) => Math.max(1, (Number(q) || 1) - 1))
                            }
                            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                          >
                            <MinusIcon className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={maxQuantidadePermitida}
                            value={quantidadeLote}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              if (Number.isNaN(val)) setQuantidadeLote(1);
                              else
                                setQuantidadeLote(
                                  Math.min(Math.max(1, val), maxQuantidadePermitida)
                                );
                            }}
                            className="w-16 text-center px-2 py-1.5 rounded-xl border border-indigo-300 bg-white font-extrabold text-sm text-indigo-900 outline-none focus:ring-2 focus:ring-indigo-200"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setQuantidadeLote((q) =>
                                Math.min(maxQuantidadePermitida, (Number(q) || 1) + 1)
                              )
                            }
                            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                          >
                            <PlusIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {ATALHOS_QTD_LOTE.filter((n) => n <= maxQuantidadePermitida).map(
                            (n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setQuantidadeLote(n)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border transition cursor-pointer ${
                                  Number(quantidadeLote) === n
                                    ? "bg-indigo-600 text-white border-indigo-700"
                                    : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300"
                                }`}
                              >
                                {n}x
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      {/* Formato do Sufixo */}
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                          Padrão de Numeração
                        </label>
                        <div className="flex flex-col gap-1">
                          {FORMATOS_SUFIXO.map((f) => {
                            const ativo = formatoSufixo === f.value;
                            return (
                              <button
                                key={f.value}
                                type="button"
                                onClick={() => setFormatoSufixo(f.value)}
                                className={`px-2.5 py-1.5 rounded-xl border text-left text-xs font-bold flex items-center justify-between transition cursor-pointer ${
                                  ativo
                                    ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                                    : "bg-white text-slate-700 border-slate-200 hover:border-indigo-300"
                                }`}
                              >
                                <span>{f.label}</span>
                                <span
                                  className={`text-[10px] font-medium ${
                                    ativo ? "text-indigo-100" : "text-slate-400"
                                  }`}
                                >
                                  {f.desc}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Início da Sequência */}
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                          {formatoSufixo === "LETRA"
                            ? "Letra Inicial"
                            : "Número Inicial"}
                        </label>
                        {formatoSufixo === "LETRA" ? (
                          <select
                            value={letraInicialLote}
                            onChange={(e) => setLetraInicialLote(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-indigo-300 bg-white text-sm font-extrabold text-indigo-900 outline-none focus:ring-2 focus:ring-indigo-200"
                          >
                            {LETRAS_ALFABETO.map((letra) => (
                              <option key={letra} value={letra}>
                                Turma {letra}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={numeroInicialLote}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              setNumeroInicialLote(
                                Number.isNaN(val) ? 1 : Math.min(Math.max(1, val), 99)
                              );
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-indigo-300 bg-white text-sm font-extrabold text-indigo-900 outline-none focus:ring-2 focus:ring-indigo-200"
                          />
                        )}
                        <span className="text-[10px] text-slate-500 mt-1 block leading-tight">
                          {simulacaoLote.sufixoInicial && simulacaoLote.sufixoFinal
                            ? `Intervalo: ${simulacaoLote.sufixoInicial} até ${simulacaoLote.sufixoFinal}`
                            : "Ex.: T01 até T10 (ou comece de T02 se T01 já existir)"}
                        </span>
                      </div>
                    </div>

                    {/* Preview Instantâneo dos Chips */}
                    {simulacaoLote.itens.length > 0 && (
                      <div className="p-2.5 rounded-xl bg-white/90 border border-indigo-100">
                        <div className="flex items-center justify-between text-[11px] mb-1.5">
                          <span className="font-bold text-slate-700">
                            Prévia dos agrupamentos ({simulacaoLote.novas.length} novo
                            {simulacaoLote.novas.length === 1 ? "" : "s"}
                            {simulacaoLote.jaExistentes.length > 0
                              ? ` · ${simulacaoLote.jaExistentes.length} já existente(s)`
                              : ""}
                            ):
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                          {simulacaoLote.itens.map((it) => (
                            <span
                              key={it.nome}
                              className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
                                it.jaExiste
                                  ? "bg-amber-50 text-amber-700 border-amber-200 line-through"
                                  : "bg-emerald-50 text-emerald-800 border-emerald-200"
                              }`}
                              title={
                                it.jaExiste
                                  ? "Já cadastrado neste ano/turno/semestre (será preservado)"
                                  : "Será criado no lote"
                              }
                            >
                              {it.jaExiste ? "✓ " : "+ "}
                              {it.nome}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Nome / Nome Base */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  {loteAtivo
                    ? "Nome Base do Agrupamento (Prefixo)"
                    : "Nome do Agrupamento"}{" "}
                  <span className="text-red-500">*</span>
                </label>
                {loteAtivo && simulacaoLote.prefixo && (
                  <span className="text-[11px] font-semibold text-indigo-600">
                    Base: <strong>{simulacaoLote.prefixo}</strong>
                  </span>
                )}
              </div>
              <input
                type="text"
                required
                placeholder={
                  loteAtivo
                    ? "Ex: PRÁTICA DE LEITURA, PRÁTICA DE MATEMÁTICA, IFA ROBÓTICA..."
                    : "Ex: PRÁTICA DE LEITURA - T01, IFA Robótica A, Eletiva Astronomia..."
                }
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm font-semibold transition"
              />
              {loteAtivo && simulacaoLote.removeuSufixo && (
                <p className="text-[11px] text-emerald-700 mt-1 font-medium">
                  ✨ Sufixo final isolado automaticamente para não duplicar numeração: base{" "}
                  <strong>{simulacaoLote.prefixo}</strong>.
                </p>
              )}
            </div>

            {/* Vínculo Automático de Disciplina / Atividade já na Criação (Individual ou Lote) */}
            {!agrupamento && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-extrabold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                    <BookOpenIcon className="w-4 h-4 text-emerald-600" />
                    <span>
                      Vincular Disciplina / Atividade Automaticamente (Recomendado)
                    </span>
                  </label>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                    Dispensa clicar em &ldquo;Atividades&rdquo; card por card
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Componente Curricular / Disciplina
                    </label>
                    <select
                      value={disciplinaIdInicial}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDisciplinaIdInicial(val);
                        if (val) {
                          const disc = disciplinasEscola.find(
                            (d) => Number(d.id) === Number(val)
                          );
                          if (disc && !form.nome.trim()) {
                            setForm((prev) => ({ ...prev, nome: disc.nome }));
                          }
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white text-sm font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-200"
                    >
                      <option value="">
                        — Não vincular agora (adicionar depois no card) —
                      </option>
                      {disciplinasEscola.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.nome}
                          {d.etapa ? ` (${d.etapa})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Aulas / Semana
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      disabled={!disciplinaIdInicial}
                      value={cargaSemanalInicial}
                      onChange={(e) =>
                        setCargaSemanalInicial(
                          Math.min(Math.max(1, Number(e.target.value) || 1), 20)
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white text-sm font-extrabold text-emerald-900 text-center outline-none focus:ring-2 focus:ring-emerald-200 disabled:opacity-50"
                    />
                  </div>
                </div>

                {disciplinaSelecionadaObj && (
                  <p className="text-[11px] text-emerald-800 font-semibold">
                    ✅{" "}
                    {loteAtivo
                      ? `A disciplina "${disciplinaSelecionadaObj.nome}" (${cargaSemanalInicial} aula(s)/sem) será vinculada automaticamente nos ${simulacaoLote.novas.length} agrupamento(s) criados.`
                      : `A disciplina "${disciplinaSelecionadaObj.nome}" (${cargaSemanalInicial} aula(s)/sem) já entrará vinculada neste agrupamento.`}
                  </p>
                )}
              </div>
            )}

            {/* Grid: Tipo e Turno */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Tipo de Agrupamento
                </label>
                <select
                  value={form.tipo}
                  onChange={(e) => setForm({ ...form, tipo: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm font-medium transition bg-white"
                >
                  {TIPOS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Turno
                </label>
                <select
                  value={form.turno}
                  onChange={(e) => setForm({ ...form, turno: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm font-medium transition bg-white"
                >
                  {TURNOS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Grid: Ano Letivo, Semestre e Etapa */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Ano Letivo
                </label>
                <select
                  value={form.ano_letivo}
                  onChange={(e) =>
                    setForm({ ...form, ano_letivo: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm font-bold text-slate-800 transition bg-white"
                >
                  {Array.from(
                    new Set([
                      new Date().getFullYear() + 1,
                      new Date().getFullYear(),
                      Number(anoLetivoPadrao) || new Date().getFullYear(),
                      ...(form.ano_letivo ? [Number(form.ano_letivo)] : []),
                    ])
                  )
                    .filter((n) => Number.isInteger(n) && n >= 2020)
                    .sort((a, b) => b - a)
                    .map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Regime / Semestre
                </label>
                <select
                  value={form.semestre}
                  onChange={(e) =>
                    setForm({ ...form, semestre: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm font-medium transition bg-white"
                >
                  {SEMESTRES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Etapa de Ensino (Opcional)
                </label>
                <select
                  value={form.etapa_id}
                  onChange={(e) => setForm({ ...form, etapa_id: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm font-medium transition bg-white"
                >
                  <option value="">— Todas as etapas / Misto —</option>
                  {etapas.map((et) => (
                    <option key={et.id} value={et.id}>
                      {et.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Grid: Capacidade de Alunos e Status */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Capacidade Máxima por Agrupamento (Vagas)
                </label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  placeholder="Ex: 33 (opcional)"
                  value={form.capacidade}
                  onChange={(e) => setForm({ ...form, capacidade: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm font-medium transition"
                />
                <span className="text-[11px] text-slate-400 mt-0.5 block">
                  Deixe em branco para vagas livres
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Status
                </label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none text-sm font-medium transition bg-white"
                >
                  {STATUS_OPCOES.map((st) => (
                    <option key={st.value} value={st.value}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Seletor Direto de Turmas Participantes (Sincronia de Horário mesmo com 0 alunos!) */}
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-1">
                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Turmas Participantes no Horário Simultâneo (
                  {turmaIdsSelecionadas.length} selecionada
                  {turmaIdsSelecionadas.length === 1 ? "" : "s"})
                </label>
                <div className="flex items-center gap-2">
                  {turmaIdsSelecionadas.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTurmaIdsSelecionadas([])}
                      className="text-[11px] font-bold text-rose-600 hover:text-rose-700 underline cursor-pointer"
                    >
                      Limpar seleção
                    </button>
                  )}
                  <span className="text-[11px] text-indigo-600 font-semibold">
                    Opcional · Sincroniza bloco no Gerador de Horários
                  </span>
                </div>
              </div>

              {/* Atalhos em 1 clique por Série e Polos (ex.: Polo 1 A–E / Polo 2 F–J) */}
              {atalhosPolosESeries.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pb-1.5 border-b border-slate-200/80">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mr-0.5">
                    Seleção rápida:
                  </span>
                  {atalhosPolosESeries.map((chip) => {
                    const exatoAtivo =
                      turmaIdsSelecionadas.length === chip.ids.length &&
                      chip.ids.every((id) => turmaIdsSelecionadas.includes(id));
                    return (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() =>
                          setTurmaIdsSelecionadas(exatoAtivo ? [] : chip.ids)
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition cursor-pointer ${
                          exatoAtivo
                            ? "bg-emerald-600 text-white border-emerald-700 shadow-sm"
                            : chip.isPolo
                            ? "bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100"
                            : "bg-white text-slate-700 border-slate-200 hover:border-indigo-300"
                        }`}
                      >
                        {exatoAtivo ? "✓ " : "⚡ "}
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pt-0.5">
                {turmasFiltradasTurno.map((t) => {
                  const tid = Number(t.id);
                  const checked = turmaIdsSelecionadas.includes(tid);
                  const nomeExibicao = obterNomeTurma(t);
                  return (
                    <button
                      key={tid}
                      type="button"
                      onClick={() =>
                        setTurmaIdsSelecionadas((prev) =>
                          prev.includes(tid)
                            ? prev.filter((x) => x !== tid)
                            : [...prev, tid]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                        checked
                          ? "bg-indigo-600 text-white border-indigo-700 shadow-sm"
                          : "bg-white text-slate-800 border-slate-300 hover:border-indigo-400"
                      }`}
                    >
                      {checked ? "✓ " : ""}
                      {nomeExibicao}
                    </button>
                  );
                })}
                {turmasFiltradasTurno.length === 0 && (
                  <span className="text-xs text-slate-400 italic">
                    Nenhuma turma regular cadastrada para o turno {form.turno} em{" "}
                    {form.ano_letivo}.
                  </span>
                )}
              </div>
            </div>

            {/* Rodapé com Ações */}
            <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                disabled={salvando}
                className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-sm transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold text-sm shadow-md shadow-indigo-200 transition disabled:opacity-50 cursor-pointer flex items-center gap-2"
              >
                {salvando ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Salvando…
                  </>
                ) : agrupamento ? (
                  "Salvar Alterações"
                ) : loteAtivo ? (
                  <>
                    <SparklesIcon className="w-4 h-4" />
                    <span>
                      Revisar e Criar {simulacaoLote.novas.length || quantidadeLote}{" "}
                      Agrupamento(s)
                    </span>
                  </>
                ) : (
                  "Criar Agrupamento"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* =====================================================================
          MODAL EXECUTIVO DE 2 ETAPAS: CONFIRMAÇÃO PRÉ-LOTE & COMPROVANTE
         ===================================================================== */}
      {confirmModalOpen && (
        <div
          className="fixed inset-0 z-[100005] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-fadeIn"
          onClick={() => !executingLote && setConfirmModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            {!resultadoLote ? (
              <>
                {/* Etapa 1: Revisão Executiva */}
                <div className="bg-gradient-to-r from-indigo-800 via-purple-800 to-indigo-900 p-6 text-white">
                  <div className="flex items-center gap-3">
                    <div className="p-3 rounded-2xl bg-white/15 border border-white/20">
                      <Square3Stack3DIcon className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-indigo-200">
                        Confirmação de Criação em Lote • {form.ano_letivo}
                      </span>
                      <h3 className="text-lg font-extrabold">
                        Criar {simulacaoLote.novas.length} Turma(s) de Agrupamento
                      </h3>
                    </div>
                  </div>
                </div>

                <div className="p-6 space-y-4">
                  {erroExecucaoLote && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-start gap-2">
                      <ExclamationTriangleIcon className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-500" />
                      <span>{erroExecucaoLote}</span>
                    </div>
                  )}

                  {/* Grade de Resumo */}
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-slate-400 font-bold uppercase text-[10px] block">
                        Turno & Ano Letivo
                      </span>
                      <span className="font-extrabold text-slate-800">
                        {form.turno} · {form.ano_letivo}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-slate-400 font-bold uppercase text-[10px] block">
                        Regime & Etapa
                      </span>
                      <span className="font-extrabold text-slate-800">
                        {semestreLabel.split(" ")[0]} · {etapaLabel}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-slate-400 font-bold uppercase text-[10px] block">
                        Tipo & Capacidade
                      </span>
                      <span className="font-extrabold text-slate-800">
                        {tipoLabel.split(" — ")[0]} ·{" "}
                        {form.capacidade ? `${form.capacidade} vagas` : "Vagas livres"}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                      <span className="text-emerald-700 font-bold uppercase text-[10px] block">
                        Disciplina Automática
                      </span>
                      <span className="font-extrabold text-emerald-900">
                        {disciplinaSelecionadaObj
                          ? `${disciplinaSelecionadaObj.nome} (${cargaSemanalInicial}h)`
                          : "Vincular depois"}
                      </span>
                    </div>
                  </div>

                  {/* Resumo das Turmas Simultâneas (Polo) */}
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Turmas Participantes no Bloco Simultâneo (
                      {turmasSelecionadasNomes.length}):
                    </div>
                    {turmasSelecionadasNomes.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {turmasSelecionadasNomes.map((nm) => (
                          <span
                            key={nm}
                            className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-900 border border-indigo-200 text-[11px] font-extrabold"
                          >
                            {nm}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 italic">
                        Nenhuma turma vinculada agora (pode ser vinculada depois ou na enturmação)
                      </span>
                    )}
                  </div>

                  {/* Lista das Turmas de Agrupamento */}
                  <div className="p-3.5 rounded-2xl bg-indigo-50/50 border border-indigo-100">
                    <div className="text-xs font-bold text-indigo-950 mb-2">
                      Agrupamentos que serão criados agora ({simulacaoLote.novas.length}):
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                      {simulacaoLote.novas.map((it) => (
                        <span
                          key={it.nome}
                          className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-900 font-bold text-xs shadow-sm"
                        >
                          {it.nome}
                        </span>
                      ))}
                    </div>
                    {simulacaoLote.jaExistentes.length > 0 && (
                      <p className="text-[11px] text-amber-700 font-semibold mt-2">
                        🛡️ {simulacaoLote.jaExistentes.length} agrupamento(s) já existente(s)
                        neste intervalo serão preservados sem duplicar.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={executingLote}
                      onClick={() => setConfirmModalOpen(false)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      Voltar e Ajustar
                    </button>
                    <button
                      type="button"
                      disabled={executingLote}
                      onClick={handleConfirmarCriacaoLote}
                      className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold text-xs shadow-md cursor-pointer flex items-center gap-2"
                    >
                      {executingLote ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Criando lote…</span>
                        </>
                      ) : (
                        <>
                          <CheckCircleIcon className="w-4 h-4" />
                          <span>
                            Confirmar e Criar {simulacaoLote.novas.length} Agrupamento(s)
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Etapa 2: Comprovante Executivo */}
                <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 p-6 text-white text-center">
                  <div className="w-14 h-14 rounded-2xl bg-white/20 border border-white/30 flex items-center justify-center mx-auto mb-3">
                    <CheckCircleIcon className="w-9 h-9 text-white" />
                  </div>
                  <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-100">
                    Lote Concluído com Sucesso • Ano Letivo {form.ano_letivo}
                  </span>
                  <h3 className="text-xl font-extrabold mt-0.5">
                    {resultadoLote.totalCriadas} Agrupamento(s) Criado(s)!
                  </h3>
                </div>

                <div className="p-6 space-y-4">
                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                      <div className="text-xl font-extrabold text-emerald-700">
                        {resultadoLote.totalCriadas}
                      </div>
                      <div className="text-[10px] font-bold uppercase text-emerald-800">
                        Criados
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                      <div className="text-xl font-extrabold text-indigo-700">
                        {resultadoLote.atividadesVinculadas || 0}
                      </div>
                      <div className="text-[10px] font-bold uppercase text-indigo-800">
                        Atividades Vinculadas
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xl font-extrabold text-slate-700">
                        {resultadoLote.totalIgnoradas || 0}
                      </div>
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        Preservados
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 max-h-36 overflow-y-auto">
                    <div className="flex flex-wrap gap-1.5">
                      {(resultadoLote.criadas || []).map((c) => (
                        <span
                          key={c.id || c.nome}
                          className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-800 font-bold text-xs"
                        >
                          ✓ {c.nome}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-2 pt-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handlePrepararProximoPolo}
                        className="px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-extrabold text-xs cursor-pointer"
                        title="Mantém a mesma disciplina e avança automaticamente a numeração (ex.: T06..T10) para selecionar o próximo Polo de turmas"
                      >
                        ⚡ Próximo Polo (Continuar Sequência)
                      </button>
                      <button
                        type="button"
                        onClick={handlePrepararNovoLote}
                        className="px-3.5 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold text-xs cursor-pointer"
                      >
                        + Outro Componente
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmModalOpen(false);
                        onClose();
                      }}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md cursor-pointer"
                    >
                      Concluir e Ver Agrupamentos
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>,
    document.body
  );
}
