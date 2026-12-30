// src/features/secretaria/turmas/TurmaForm.jsx
import React, { useState, useEffect, useMemo } from "react";
import ReactDOM from "react-dom";
import {
  XMarkIcon,
  BuildingOffice2Icon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  SparklesIcon,
  Square3Stack3DIcon,
  PlusIcon,
  MinusIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/solid";
import api from "../../../services/api";
import CleanIntInput from "../../../components/ui/CleanIntInput";

const LETRAS_ALFABETO = Array.from({ length: 26 }, (_, i) =>
  String.fromCharCode(65 + i)
);
const ATALHOS_QUANTIDADE_LOTE = [2, 3, 5, 8, 10, 12];

function anoLetivoPadrao() {
  const hoje = new Date();
  if (
    typeof window !== "undefined" &&
    localStorage.getItem("modo_contratacao") === "HORARIOS_STANDALONE"
  ) {
    return hoje.getMonth() >= 9 ? hoje.getFullYear() + 1 : hoje.getFullYear();
  }
  const mes = hoje.getMonth() + 1;
  return mes <= 1 ? hoje.getFullYear() - 1 : hoje.getFullYear();
}

function normalizarChaveComparacao(str = "") {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

/**
 * Isola o prefixo base do lote sem duplicar a letra final caso o usuário digite
 * "8º ANO A" (preservando algarismos romanos de séries como "INFANTIL I", "1º SEGMENTO").
 */
function extrairPrefixoBaseTurmaLote(nomeBruto = "", serieBruta = "") {
  const raw = String(nomeBruto || "").replace(/\s+/g, " ").trim().toUpperCase();
  const ser = String(serieBruta || "").replace(/\s+/g, " ").trim().toUpperCase();

  if (!raw) {
    return { prefixo: ser, letraDetectada: null, removeuLetraFinal: false };
  }

  if (ser) {
    const serNorm = normalizarChaveComparacao(ser);
    const mComSerie = raw.match(/^(.+?)[\s\-–]+([A-Z])$/);
    if (mComSerie && normalizarChaveComparacao(mComSerie[1]) === serNorm) {
      return {
        prefixo: mComSerie[1].trim(),
        letraDetectada: mComSerie[2],
        removeuLetraFinal: true,
      };
    }
  }

  const mPadrao = raw.match(
    /^(.+?(?:\bANO|\bS[EÉ]RIE|\bPER[IÍ]ODO|\bSEGMENTO|\bETAPA|\bINFANTIL\s+(?:I{1,3}|IV|V)|\bTURMA\s*\d*))[\s\-–]+([A-Z])$/i
  );
  if (mPadrao) {
    return {
      prefixo: mPadrao[1].trim(),
      letraDetectada: mPadrao[2].toUpperCase(),
      removeuLetraFinal: true,
    };
  }

  const mGenerico = raw.match(/^(.+?)[\s\-–]+([A-Z])$/);
  if (mGenerico) {
    const base = mGenerico[1].trim();
    const letra = mGenerico[2].toUpperCase();
    const ehRomanoDeSerie =
      (letra === "I" || letra === "V") &&
      /\b(?:INFANTIL|MATERNAL|BERCARIO|BERÇÁRIO|SEGMENTO|ETAPA|CICLO|MODULO|MÓDULO)$/i.test(
        base
      );
    if (!ehRomanoDeSerie) {
      return {
        prefixo: base,
        letraDetectada: letra,
        removeuLetraFinal: true,
      };
    }
  }

  return { prefixo: raw, letraDetectada: null, removeuLetraFinal: false };
}

export default function TurmaForm({
  open,
  onClose,
  onSubmit,
  onSubmitLote,
  turma,
  turmasExistentes = [],
  anoSelecionado,
  anosDisponiveis = [],
}) {
  const anoPadrao = anoLetivoPadrao();
  const anoInicial = String(anoSelecionado || anoPadrao);
  const [etapasList, setEtapasList] = useState([]);
  const [politicaRegime, setPoliticaRegime] = useState(null);

  useEffect(() => {
    if (open) {
      api
        .get("/api/etapas")
        .then((res) => setEtapasList(res.data || []))
        .catch((err) => console.error("Erro ao buscar etapas no TurmaForm:", err));
    }
  }, [open]);

  const [form, setForm] = useState({
    escola_id: "",
    nome: "",
    etapa: "",
    ano: anoInicial,
    turno: "",
    serie: "",
    regime: "anual",
  });

  // Estados da Criação Inteligente em Lote (exclusivos para nova turma)
  const [loteAtivo, setLoteAtivo] = useState(false);
  const [quantidadeLote, setQuantidadeLote] = useState(5);
  const [letraInicialLote, setLetraInicialLote] = useState("A");
  const [letraTouchedManual, setLetraTouchedManual] = useState(false);
  const [nomeAutoDaSerie, setNomeAutoDaSerie] = useState(false);

  // Modal Prêmium de Confirmação & Comprovante Executivo
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [executingLote, setExecutingLote] = useState(false);
  const [erroExecucaoLote, setErroExecucaoLote] = useState("");
  const [resultadoLote, setResultadoLote] = useState(null);

  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);

  const opcoesSerie = {
    INFANTIL: [
      "BERÇÁRIO",
      "MATERNAL I",
      "MATERNAL II",
      "1º PERÍODO",
      "2º PERÍODO",
    ],
    FUNDAMENTAL: [
      "1º ANO",
      "2º ANO",
      "3º ANO",
      "4º ANO",
      "5º ANO",
      "6º ANO",
      "7º ANO",
      "8º ANO",
      "9º ANO",
    ],
    MÉDIO: ["1ª SÉRIE", "2ª SÉRIE", "3ª SÉRIE"],
    EJA: [
      "1º SEGMENTO",
      "2º SEGMENTO",
      "3º SEGMENTO",
      "1ª ETAPA",
      "2ª ETAPA",
      "3ª ETAPA",
    ],
  };

  const normalizarTexto = (str = "") =>
    String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[º°ª]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();

  const getOpcoesSerieParaEtapa = (etapa) => {
    if (!etapa) return null;
    const etp = String(etapa).trim().toUpperCase();
    if (etp.includes("INFANTIL") || etp.includes("CRECHE")) {
      return opcoesSerie.INFANTIL;
    }
    if (etp.includes("FUNDAMENTAL")) {
      return opcoesSerie.FUNDAMENTAL;
    }
    if (etp.includes("MÉDIO") || etp.includes("MEDIO")) {
      return opcoesSerie.MÉDIO;
    }
    if (etp.includes("EJA")) {
      return opcoesSerie.EJA;
    }
    return opcoesSerie[etp] || null;
  };

  useEffect(() => {
    if (!open) return;

    const escolaIdLogin = localStorage.getItem("escola_id") || "";
    setConfirmModalOpen(false);
    setExecutingLote(false);
    setErroExecucaoLote("");
    setResultadoLote(null);

    if (turma) {
      const etapaTurma = turma.etapa ? String(turma.etapa).trim().toUpperCase() : "";
      const serieOriginal = turma.serie ? String(turma.serie).trim() : "";
      const opcoesDisponiveis = getOpcoesSerieParaEtapa(etapaTurma) || [];

      const optEncontrada = opcoesDisponiveis.find(
        (op) => normalizarTexto(op) === normalizarTexto(serieOriginal)
      );

      setLoteAtivo(false);
      setForm({
        id: turma.id ?? null,
        escola_id: turma.escola_id ?? escolaIdLogin ?? "",
        nome: turma.nome ?? turma.turma ?? "",
        etapa: etapaTurma,
        ano: String(turma.ano ?? anoInicial),
        turno: turma.turno?.toUpperCase() ?? "",
        serie: optEncontrada || (serieOriginal ? serieOriginal.toUpperCase() : ""),
        regime: turma.regime ? String(turma.regime).trim().toLowerCase() : "anual",
      });
      setErrors({});
    } else {
      setLoteAtivo(false);
      setQuantidadeLote(5);
      setLetraInicialLote("A");
      setLetraTouchedManual(false);
      setNomeAutoDaSerie(false);
      setForm({
        escola_id: escolaIdLogin,
        nome: "",
        etapa: "",
        ano: anoInicial,
        turno: "",
        serie: "",
        regime: "anual",
      });
      setErrors({});
    }
  }, [open, turma, anoInicial]);

  useEffect(() => {
    if (!open || !form.ano) return;
    let cancelado = false;
    api
      .get("/api/turmas/politica", { params: { ano: form.ano } })
      .then((res) => {
        if (!cancelado) setPoliticaRegime(res.data?.politica || null);
      })
      .catch(() => {
        if (!cancelado) setPoliticaRegime(null);
      });
    return () => {
      cancelado = true;
    };
  }, [open, form.ano]);

  const bloqueioSemestralEmRegular = useMemo(() => {
    if (!politicaRegime?.em_regular?.forcar_anual) return false;
    const combinado = `${form.etapa || ""} | ${form.serie || ""} | ${form.nome || ""}`
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase();
    const ehEjaOuModular =
      /\bEJA\b|\bSEGMENTO\b|\bJOVENS E ADULTOS\b|\bMODULAR\b|\bSUBSEQUENTE\b/.test(
        combinado
      );
    if (ehEjaOuModular) return false;
    return /\bMEDIO\b|\b[123][ªA°º]?\s*SERIE\b/.test(combinado);
  }, [politicaRegime, form.etapa, form.serie, form.nome]);

  useEffect(() => {
    if (bloqueioSemestralEmRegular && form.regime === "semestral") {
      setForm((f) => ({ ...f, regime: "anual" }));
    }
  }, [bloqueioSemestralEmRegular, form.regime]);

  const maxPermitidoPelaLetra = useMemo(() => {
    const code = (letraInicialLote || "A").charCodeAt(0);
    if (code < 65 || code > 90) return 26;
    return 90 - code + 1;
  }, [letraInicialLote]);

  // Ajusta automaticamente a quantidade caso o usuário mude para uma letra próxima ao Z
  useEffect(() => {
    if (Number(quantidadeLote) > maxPermitidoPelaLetra) {
      setQuantidadeLote(maxPermitidoPelaLetra);
    }
  }, [maxPermitidoPelaLetra, quantidadeLote]);

  // Calcula em tempo real o plano do lote + cruzamento com turmas já existentes no (ano, turno)
  const simulacaoLote = useMemo(() => {
    const infoPrefixo = extrairPrefixoBaseTurmaLote(form.nome, form.serie);
    const prefixo = infoPrefixo.prefixo;
    const qtdNum = Number(quantidadeLote);
    const qtdValida =
      Number.isInteger(qtdNum) && qtdNum >= 1
        ? Math.min(qtdNum, maxPermitidoPelaLetra)
        : 0;
    const codeIni = (letraInicialLote || "A").charCodeAt(0);

    const anoAlvo = String(form.ano || "").trim();
    const turnoAlvo = normalizarChaveComparacao(form.turno);

    const setExistentes = new Set();
    if (anoAlvo && turnoAlvo && Array.isArray(turmasExistentes)) {
      for (const t of turmasExistentes) {
        if (
          String(t?.ano || "").trim() === anoAlvo &&
          normalizarChaveComparacao(t?.turno) === turnoAlvo
        ) {
          setExistentes.add(normalizarChaveComparacao(t?.turma || t?.nome));
        }
      }
    }

    const itens = [];
    if (prefixo && qtdValida >= 1) {
      for (let i = 0; i < qtdValida; i++) {
        const letra = String.fromCharCode(codeIni + i);
        const nomeGerado = `${prefixo} ${letra}`;
        const jaExiste = setExistentes.has(normalizarChaveComparacao(nomeGerado));
        itens.push({
          ordem: i + 1,
          letra,
          nome: nomeGerado,
          jaExiste,
        });
      }
    }

    const novas = itens.filter((i) => !i.jaExiste);
    const jaExistentes = itens.filter((i) => i.jaExiste);
    const letraFinal =
      qtdValida >= 1 ? String.fromCharCode(codeIni + qtdValida - 1) : letraInicialLote;

    return {
      prefixo,
      letraDetectadaNoNome: infoPrefixo.letraDetectada,
      removeuLetraFinal: infoPrefixo.removeuLetraFinal,
      letraInicial: letraInicialLote,
      letraFinal,
      quantidadeValida: qtdValida,
      itens,
      novas,
      jaExistentes,
    };
  }, [
    form.nome,
    form.serie,
    form.ano,
    form.turno,
    quantidadeLote,
    letraInicialLote,
    maxPermitidoPelaLetra,
    turmasExistentes,
  ]);

  const handleToggleLote = (novoEstado) => {
    const ativar = typeof novoEstado === "boolean" ? novoEstado : !loteAtivo;
    setLoteAtivo(ativar);
    if (ativar) {
      const { prefixo, letraDetectada } = extrairPrefixoBaseTurmaLote(
        form.nome,
        form.serie
      );
      if (letraDetectada && !letraTouchedManual) {
        setLetraInicialLote(letraDetectada);
      }
      if (!form.nome.trim() && form.serie.trim()) {
        setForm((f) => ({ ...f, nome: f.serie.trim().toUpperCase() }));
        setNomeAutoDaSerie(true);
      } else if (prefixo && letraDetectada) {
        setForm((f) => ({ ...f, nome: prefixo }));
      }
      setErrors((errs) => ({ ...errs, nome: undefined, lote: undefined }));
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "nome") {
      setNomeAutoDaSerie(false);
      // Se estiver em modo lote e o usuário digitar "8º ANO F" sem ter travado letra manual, sincroniza a letra F
      if (loteAtivo && !letraTouchedManual) {
        const { letraDetectada } = extrairPrefixoBaseTurmaLote(value, form.serie);
        if (letraDetectada) {
          setLetraInicialLote(letraDetectada);
        }
      }
      setForm((f) => ({ ...f, nome: value }));
    } else if (name === "serie") {
      setForm((f) => {
        const deveAtualizarNomeBase =
          loteAtivo && (!f.nome.trim() || nomeAutoDaSerie);
        if (deveAtualizarNomeBase && value) {
          setNomeAutoDaSerie(true);
          return { ...f, serie: value, nome: value.trim().toUpperCase() };
        }
        return { ...f, serie: value };
      });
    } else {
      setForm((f) => ({ ...f, [name]: value }));
    }

    if (errors[name]) {
      setErrors((errs) => ({ ...errs, [name]: undefined }));
    }
  };

  const validate = () => {
    const errs = {};
    if (loteAtivo) {
      if (!simulacaoLote.prefixo) {
        errs.nome = "Informe o nome base da turma (ex.: 8º ANO)";
      }
      const qtdNum = Number(quantidadeLote);
      if (!Number.isInteger(qtdNum) || qtdNum < 1 || qtdNum > maxPermitidoPelaLetra) {
        errs.lote = `Informe uma quantidade entre 1 e ${maxPermitidoPelaLetra} turmas (até a letra Z).`;
      }
    } else if (!form.nome.trim()) {
      errs.nome = "Nome da turma é obrigatório";
    }

    if (!form.etapa) errs.etapa = "Etapa é obrigatória";
    if (!form.ano) errs.ano = "Ano é obrigatório";
    if (!form.turno) errs.turno = "Turno é obrigatório";
    if (!form.serie) errs.serie = "Série é obrigatória";
    return errs;
  };

  const montarPayloadBase = () => {
    const escolaIdLocal = localStorage.getItem("escola_id") || "";
    const etapaLimpa = form.etapa.trim().toUpperCase();
    const etapaMatch = etapasList.find(
      (etp) => String(etp?.nome || "").trim().toUpperCase() === etapaLimpa
    );
    return {
      ...(form.id ? { id: form.id } : {}),
      nome: form.nome.trim().toUpperCase(),
      etapa: etapaLimpa,
      etapa_id: etapaMatch?.id ?? null,
      ano: String(form.ano).trim(),
      turno: form.turno.trim().toUpperCase(),
      serie: form.serie.trim().toUpperCase(),
      regime: form.regime || "anual",
      _escola_id_local: escolaIdLocal,
    };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }

    // Modo Lote → Abre o Modal Prêmium de Confirmação Executiva antes de gravar
    if (!turma && loteAtivo) {
      setErroExecucaoLote("");
      setResultadoLote(null);
      setConfirmModalOpen(true);
      return;
    }

    setSending(true);
    const dados = montarPayloadBase();

    let result = false;
    try {
      result = await onSubmit(dados);
    } finally {
      setSending(false);
    }

    if (typeof result === "boolean") {
      if (result) onClose();
      return;
    }

    if (result && typeof result === "object") {
      if (result.ok) onClose();
      if (result.ok === false && result.message) {
        alert(result.message);
      }
    }
  };

  const handleConfirmarCriacaoLote = async () => {
    if (!onSubmitLote || executingLote) return;
    if (simulacaoLote.novas.length === 0) return;

    setExecutingLote(true);
    setErroExecucaoLote("");

    const base = montarPayloadBase();
    const payloadLote = {
      prefixo: simulacaoLote.prefixo,
      nome: simulacaoLote.prefixo,
      letra_inicial: simulacaoLote.letraInicial,
      quantidade: simulacaoLote.quantidadeValida,
      etapa: base.etapa,
      etapa_id: base.etapa_id,
      ano: base.ano,
      turno: base.turno,
      serie: base.serie,
      regime: base.regime,
    };

    try {
      const resp = await onSubmitLote(payloadLote);
      if (resp?.ok) {
        setResultadoLote(resp.data || {
          totalCriadas: simulacaoLote.novas.length,
          totalIgnoradas: simulacaoLote.jaExistentes.length,
          criadas: simulacaoLote.novas.map((n, idx) => ({ id: idx, nome: n.nome })),
          ignoradas: simulacaoLote.jaExistentes.map((n, idx) => ({ id: idx, nome: n.nome })),
        });
      } else {
        setErroExecucaoLote(
          resp?.message || "Não foi possível concluir a criação do lote."
        );
      }
    } catch (err) {
      console.error("Erro inesperado ao confirmar lote:", err);
      setErroExecucaoLote("Ocorreu um erro inesperado ao comunicar com o servidor.");
    } finally {
      setExecutingLote(false);
    }
  };

  const handlePrepararNovoLote = () => {
    setConfirmModalOpen(false);
    setResultadoLote(null);
    setErroExecucaoLote("");
    setLetraInicialLote("A");
    setLetraTouchedManual(false);
    setNomeAutoDaSerie(false);
    setForm((f) => ({
      ...f,
      nome: "",
      serie: "",
    }));
  };

  if (!open) return null;

  return ReactDOM.createPortal(
    <>
      <div
        className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm transition-all"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-3xl shadow-2xl w-full max-w-xl flex flex-col overflow-hidden border border-slate-100 animate-fadeIn"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header Premium com Gradiente */}
          <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-cyan-800 p-6 flex justify-between items-center text-white relative overflow-hidden flex-shrink-0">
            <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full translate-x-20 -translate-y-20 blur-3xl pointer-events-none" />
            <div className="flex items-center gap-4 relative z-10">
              <div className="bg-white/20 p-3 rounded-2xl backdrop-blur-md border border-white/20 shadow-inner">
                <BuildingOffice2Icon className="w-7 h-7 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                  {turma ? "Editar Turma Regular" : "Nova Turma Regular"}
                  {!turma && loteAtivo && (
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-100 border border-emerald-300/40">
                      Modo Lote
                    </span>
                  )}
                </h2>
                <p className="text-blue-100 text-xs mt-1">
                  Cadastro e modulação da turma para a base curricular nacional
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

          {/* Formulário */}
          <form
            onSubmit={handleSubmit}
            className="p-6 space-y-4 overflow-y-auto max-h-[82vh]"
          >
            {/* Nome da Turma / Prefixo Base */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  {loteAtivo ? "Nome Base da Turma (Prefixo)" : "Nome da Turma"}{" "}
                  <span className="text-red-500">*</span>
                </label>
                {loteAtivo && simulacaoLote.prefixo && (
                  <span className="text-[11px] font-semibold text-indigo-600">
                    Prefixo: <strong>{simulacaoLote.prefixo}</strong>
                  </span>
                )}
              </div>
              <input
                type="text"
                name="nome"
                placeholder={
                  loteAtivo
                    ? "Ex: 8º ANO, 1ª SÉRIE, INFANTIL II..."
                    : "Ex: 1º ANO A, 2º ANO B, INFANTIL I..."
                }
                value={form.nome}
                onChange={handleChange}
                className={`w-full px-4 py-2.5 rounded-xl border text-sm font-semibold uppercase transition outline-none ${
                  errors.nome
                    ? "border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-100"
                    : "border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                }`}
              />
              {loteAtivo && simulacaoLote.removeuLetraFinal && (
                <p className="text-[11px] text-emerald-700 mt-1 font-medium">
                  ✨ Letra final isolada automaticamente: gerando sobre a base{" "}
                  <strong>{simulacaoLote.prefixo}</strong> (sem duplicar letra).
                </p>
              )}
              {errors.nome && (
                <p className="text-red-600 text-xs mt-1 font-medium">{errors.nome}</p>
              )}
            </div>

            {/* Grid: Etapa e Turno */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Etapa de Ensino <span className="text-red-500">*</span>
                </label>
                <select
                  name="etapa"
                  value={form.etapa}
                  onChange={(e) => {
                    handleChange(e);
                    setForm((f) => ({
                      ...f,
                      serie: "",
                      ...(nomeAutoDaSerie ? { nome: "" } : {}),
                    }));
                  }}
                  className={`w-full px-3 py-2.5 rounded-xl border text-sm font-medium transition bg-white outline-none uppercase ${
                    errors.etapa
                      ? "border-red-400 focus:border-red-500"
                      : "border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  }`}
                >
                  <option value="">— Selecione a etapa —</option>
                  {etapasList.length > 0 ? (
                    etapasList.map((etp) => (
                      <option key={etp.id} value={etp.nome.toUpperCase()}>
                        {etp.nome}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="INFANTIL">Infantil</option>
                      <option value="FUNDAMENTAL">Fundamental</option>
                      <option value="MÉDIO">Médio</option>
                    </>
                  )}
                </select>
                {errors.etapa && (
                  <p className="text-red-600 text-xs mt-1 font-medium">{errors.etapa}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Turno <span className="text-red-500">*</span>
                </label>
                <select
                  name="turno"
                  value={form.turno}
                  onChange={handleChange}
                  className={`w-full px-3 py-2.5 rounded-xl border text-sm font-medium transition bg-white outline-none uppercase ${
                    errors.turno
                      ? "border-red-400 focus:border-red-500"
                      : "border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  }`}
                >
                  <option value="">— Selecione o turno —</option>
                  <option value="MATUTINO">Matutino</option>
                  <option value="VESPERTINO">Vespertino</option>
                  <option value="NOTURNO">Noturno</option>
                  <option value="INTEGRAL">Integral</option>
                </select>
                {errors.turno && (
                  <p className="text-red-600 text-xs mt-1 font-medium">{errors.turno}</p>
                )}
              </div>
            </div>

            {/* Grid: Ano Letivo e Série */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Ano Letivo <span className="text-red-500">*</span>
                </label>
                {(() => {
                  const setAnos = new Set([anoPadrao, anoPadrao + 1]);
                  (anosDisponiveis || []).forEach((a) => {
                    const n = Number(a);
                    if (Number.isInteger(n) && (turma || n >= anoPadrao)) setAnos.add(n);
                  });
                  if (form.ano && Number.isInteger(Number(form.ano))) {
                    setAnos.add(Number(form.ano));
                  }
                  const opcoesAno = Array.from(setAnos).sort((a, b) => b - a);
                  return (
                    <select
                      name="ano"
                      value={String(form.ano)}
                      onChange={handleChange}
                      className={`w-full px-3 py-2.5 rounded-xl border text-sm font-bold transition bg-white outline-none ${
                        errors.ano
                          ? "border-red-400 focus:border-red-500"
                          : "border-slate-300 text-slate-800 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      }`}
                    >
                      {opcoesAno.map((a) => (
                        <option key={a} value={String(a)}>
                          {a}
                        </option>
                      ))}
                    </select>
                  );
                })()}
                {errors.ano && (
                  <p className="text-red-600 text-xs mt-1 font-medium">{errors.ano}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Série / Ano Escolar <span className="text-red-500">*</span>
                </label>
                {(() => {
                  const opcoes = getOpcoesSerieParaEtapa(form.etapa);
                  if (opcoes && opcoes.length > 0) {
                    const valorNormalizado = normalizarTexto(form.serie);
                    const optionCorrespondente = opcoes.find(
                      (op) => normalizarTexto(op) === valorNormalizado
                    );
                    const selectedVal = optionCorrespondente || form.serie;

                    return (
                      <select
                        name="serie"
                        value={selectedVal}
                        onChange={handleChange}
                        className={`w-full px-3 py-2.5 rounded-xl border text-sm font-medium transition bg-white outline-none uppercase ${
                          errors.serie
                            ? "border-red-400 focus:border-red-500"
                            : "border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                        }`}
                      >
                        <option value="">— Selecione a série —</option>
                        {opcoes.map((serie, idx) => (
                          <option key={idx} value={serie}>
                            {serie}
                          </option>
                        ))}
                        {form.serie && !optionCorrespondente && (
                          <option value={form.serie}>{form.serie}</option>
                        )}
                      </select>
                    );
                  }
                  return (
                    <input
                      type="text"
                      name="serie"
                      placeholder="Ex: 1ª SÉRIE, 6º ANO..."
                      value={form.serie}
                      onChange={handleChange}
                      className={`w-full px-4 py-2.5 rounded-xl border text-sm font-medium transition outline-none uppercase ${
                        errors.serie
                          ? "border-red-400 focus:border-red-500"
                          : "border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      }`}
                    />
                  );
                })()}
                {errors.serie && (
                  <p className="text-red-600 text-xs mt-1 font-medium">{errors.serie}</p>
                )}
              </div>
            </div>

            {/* ── SEÇÃO CRIAÇÃO INTELIGENTE EM LOTE (Pill OFF / ON) ── */}
            {!turma && (
              <div
                className={`rounded-2xl border-2 transition-all duration-200 overflow-hidden ${
                  loteAtivo
                    ? "border-indigo-500 bg-gradient-to-br from-indigo-50/80 via-white to-emerald-50/40 shadow-md shadow-indigo-100/60"
                    : "border-slate-200 bg-slate-50/70 hover:border-slate-300"
                }`}
              >
                {/* Barra superior com Badge/Pill ON/OFF */}
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${
                        loteAtivo
                          ? "bg-indigo-600 text-white shadow-sm"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      <Square3Stack3DIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                          Criar Turmas em Lote
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                          Inteligente
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        Gere múltiplas turmas da mesma série e turno em sequência (A, B, C…)
                      </p>
                    </div>
                  </div>

                  {/* Botão Badge / Pill ON - OFF */}
                  <button
                    type="button"
                    onClick={() => handleToggleLote(!loteAtivo)}
                    aria-pressed={loteAtivo}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-wider border transition-all cursor-pointer flex-shrink-0 ${
                      loteAtivo
                        ? "bg-emerald-600 text-white border-emerald-700 shadow-sm shadow-emerald-200"
                        : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full transition-colors ${
                        loteAtivo ? "bg-white animate-pulse" : "bg-slate-400"
                      }`}
                    />
                    <span>{loteAtivo ? "ON" : "OFF"}</span>
                  </button>
                </div>

                {/* Painel expandido quando ON */}
                {loteAtivo && (
                  <div className="px-4 pb-4 pt-2 border-t border-indigo-100/80 space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {/* Campo 1: Quantas turmas */}
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                          Quantas Turmas? <span className="text-red-500">*</span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setQuantidadeLote((q) => Math.max(1, (Number(q) || 1) - 1))
                            }
                            disabled={Number(quantidadeLote) <= 1}
                            className="w-9 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center disabled:opacity-40 cursor-pointer transition"
                            title="Diminuir"
                          >
                            <MinusIcon className="w-4 h-4" />
                          </button>
                          <CleanIntInput
                            min={1}
                            max={maxPermitidoPelaLetra}
                            fallback={1}
                            value={quantidadeLote}
                            onChangeValue={(num) => setQuantidadeLote(num)}
                            className="w-full h-10 px-3 rounded-xl border border-indigo-300 bg-white text-center text-sm font-extrabold text-indigo-950 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setQuantidadeLote((q) =>
                                Math.min(maxPermitidoPelaLetra, (Number(q) || 0) + 1)
                              )
                            }
                            disabled={Number(quantidadeLote) >= maxPermitidoPelaLetra}
                            className="w-9 h-10 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center disabled:opacity-40 cursor-pointer transition"
                            title="Aumentar"
                          >
                            <PlusIcon className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Atalhos rápidos de quantidade */}
                        <div className="flex flex-wrap items-center gap-1 mt-2">
                          <span className="text-[10px] font-semibold text-slate-400 mr-0.5">
                            Rápido:
                          </span>
                          {ATALHOS_QUANTIDADE_LOTE.filter(
                            (n) => n <= maxPermitidoPelaLetra
                          ).map((n) => {
                            const ativo = Number(quantidadeLote) === n;
                            return (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setQuantidadeLote(n)}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition cursor-pointer ${
                                  ativo
                                    ? "bg-indigo-600 text-white shadow-xs"
                                    : "bg-white border border-slate-200 text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                                }`}
                              >
                                {n}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Campo 2: Qual a turma / letra inicial */}
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1">
                          Turma Inicial (Letra) <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={letraInicialLote}
                          onChange={(e) => {
                            setLetraTouchedManual(true);
                            setLetraInicialLote(e.target.value);
                          }}
                          className="w-full h-10 px-3 rounded-xl border border-indigo-300 bg-white text-sm font-extrabold text-indigo-950 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 outline-none cursor-pointer"
                        >
                          {LETRAS_ALFABETO.map((letra) => (
                            <option key={letra} value={letra}>
                              Letra {letra}
                              {simulacaoLote.prefixo
                                ? ` — Inicia em ${simulacaoLote.prefixo} ${letra}`
                                : ""}
                            </option>
                          ))}
                        </select>

                        <div className="mt-2 flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">
                            Intervalo:{" "}
                            <strong className="text-indigo-700">
                              Letra {simulacaoLote.letraInicial} até{" "}
                              {simulacaoLote.letraFinal}
                            </strong>
                          </span>
                          <span className="text-slate-400">
                            Máx: {maxPermitidoPelaLetra}
                          </span>
                        </div>
                      </div>
                    </div>

                    {errors.lote && (
                      <p className="text-red-600 text-xs font-semibold">{errors.lote}</p>
                    )}

                    {/* Pré-visualização ao vivo dos chips gerados */}
                    <div className="rounded-xl bg-white/90 border border-indigo-100 p-3 space-y-2">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          Prévia da Sequência
                        </span>
                        {simulacaoLote.itens.length > 0 && (
                          <div className="flex items-center gap-1.5 text-[11px] font-bold">
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {simulacaoLote.novas.length} nova(s)
                            </span>
                            {simulacaoLote.jaExistentes.length > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                {simulacaoLote.jaExistentes.length} já existente(s)
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {simulacaoLote.itens.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                          {simulacaoLote.itens.map((item) => (
                            <span
                              key={item.nome}
                              title={
                                item.jaExiste
                                  ? "Já cadastrada neste ano e turno (será preservada sem duplicar)"
                                  : "Nova turma a ser criada"
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                item.jaExiste
                                  ? "bg-amber-50 text-amber-800 border-amber-200 line-through decoration-amber-500/70"
                                  : "bg-indigo-50/80 text-indigo-900 border-indigo-200"
                              }`}
                            >
                              <span>{item.nome}</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic">
                          Preencha o nome base ou selecione a série para visualizar as
                          turmas que serão geradas.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Regime Letivo (Anual vs Semestral) */}
            <div className="pt-1">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                Regime de Oferta
              </label>
              <div className="grid grid-cols-2 gap-3">
                {[
                  {
                    value: "anual",
                    label: "🗓️ Anual",
                    desc: "Grade e matriz iguais nos dois semestres",
                  },
                  {
                    value: "semestral",
                    label: "📅 Semestral",
                    desc: "Grade e modulação distintas por semestre",
                  },
                ].map((op) => {
                  const isSelected = form.regime === op.value;
                  const desabilitadoPorPolitica =
                    op.value === "semestral" && bloqueioSemestralEmRegular;
                  return (
                    <button
                      key={op.value}
                      type="button"
                      disabled={desabilitadoPorPolitica}
                      onClick={() => {
                        if (!desabilitadoPorPolitica) {
                          setForm((f) => ({ ...f, regime: op.value }));
                        }
                      }}
                      className={`flex flex-col items-center text-center p-3.5 rounded-2xl border-2 transition-all ${
                        desabilitadoPorPolitica
                          ? "border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-70"
                          : isSelected
                          ? "border-indigo-600 bg-indigo-50/70 text-indigo-900 shadow-sm cursor-pointer"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
                      }`}
                    >
                      <span className="text-sm font-bold">{op.label}</span>
                      <span className="text-[11px] text-slate-500 mt-1 leading-snug">
                        {op.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
              {bloqueioSemestralEmRegular && (
                <p className="text-[11px] text-indigo-700 font-medium mt-2">
                  ℹ️ Regime anual aplicado automaticamente conforme política curricular vigente para o Ensino Médio Regular em {form.ano} (a modalidade EJA permanece semestral).
                </p>
              )}
            </div>

            {/* Rodapé com Ações */}
            <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                disabled={sending}
                className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-sm transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={sending}
                className={`px-6 py-2.5 rounded-xl text-white font-bold text-sm shadow-md transition disabled:opacity-50 cursor-pointer flex items-center gap-2 ${
                  !turma && loteAtivo
                    ? "bg-gradient-to-r from-indigo-600 via-blue-600 to-emerald-600 hover:from-indigo-700 hover:to-emerald-700 shadow-indigo-100"
                    : "bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-700 hover:from-blue-700 hover:to-indigo-700 shadow-indigo-100"
                }`}
              >
                {sending ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Salvando…</span>
                  </>
                ) : turma ? (
                  "Salvar Alterações"
                ) : loteAtivo ? (
                  <>
                    <SparklesIcon className="w-4 h-4" />
                    <span>
                      Revisar e Criar Lote (
                      {simulacaoLote.quantidadeValida || 0}{" "}
                      {simulacaoLote.quantidadeValida === 1 ? "Turma" : "Turmas"})
                    </span>
                  </>
                ) : (
                  "Cadastrar Turma"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* =====================================================================
          MODAL PRÊMIUM DE CONFIRMAÇÃO EXECUTIVA & COMPROVANTE DE LOTE
         ===================================================================== */}
      {confirmModalOpen && (
        <div
          className="fixed inset-0 z-[100001] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md transition-all"
          onClick={() => {
            if (!executingLote && !resultadoLote) setConfirmModalOpen(false);
          }}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-200/80 animate-fadeIn flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {resultadoLote ? (
              /* ── ESTÁGIO 2: COMPROVANTE PRÊMIUM DE LOTE CONCLUÍDO ── */
              <>
                <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-cyan-800 p-6 text-white relative overflow-hidden">
                  <div className="absolute -top-12 -right-12 w-56 h-56 bg-emerald-300/20 rounded-full blur-3xl pointer-events-none" />
                  <div className="flex items-center justify-between relative z-10">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center shadow-inner">
                        <CheckCircleIcon className="w-9 h-9 text-emerald-100" />
                      </div>
                      <div>
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-white/20 text-emerald-50 mb-1">
                          ✨ Operação Concluída com Sucesso
                        </span>
                        <h3 className="text-xl font-extrabold tracking-tight text-white">
                          {resultadoLote.totalCriadas}{" "}
                          {resultadoLote.totalCriadas === 1
                            ? "Nova Turma Criada"
                            : "Novas Turmas Criadas em Lote"}
                        </h3>
                        <p className="text-emerald-100 text-xs mt-0.5">
                          Ano Letivo {form.ano} • Turno {form.turno} • Série {form.serie}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto">
                  {/* Resumo Numérico do Comprovante */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-3.5 text-center">
                      <span className="block text-2xl font-black text-emerald-700">
                        {resultadoLote.totalCriadas}
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                        Turmas Criadas
                      </span>
                    </div>
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-center">
                      <span className="block text-lg font-extrabold text-slate-800 uppercase pt-1">
                        {form.turno}
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Turno Vinculado
                      </span>
                    </div>
                    <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3.5 text-center">
                      <span className="block text-2xl font-black text-indigo-700">
                        {form.ano}
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                        Ano Letivo
                      </span>
                    </div>
                  </div>

                  {/* Lista das Turmas Gravadas */}
                  <div>
                    <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-600 mb-2">
                      Turmas Gravadas e Prontas para Modulação
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                      {(resultadoLote.criadas || []).map((tItem, idx) => (
                        <div
                          key={tItem.id || tItem.nome || idx}
                          className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50/60 border border-emerald-200 text-emerald-950 font-bold text-xs"
                        >
                          <CheckCircleIcon className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                          <span className="truncate">{tItem.nome}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {(resultadoLote.totalIgnoradas || 0) > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                      <strong>{resultadoLote.totalIgnoradas} turma(s)</strong> deste
                      intervalo já existiam no turno {form.turno} ({form.ano}) e foram
                      preservadas intactas, sem duplicidade.
                    </div>
                  )}
                </div>

                <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handlePrepararNovoLote}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-300 bg-white hover:bg-indigo-50 text-indigo-700 font-bold text-xs transition cursor-pointer shadow-xs"
                  >
                    <ArrowPathIcon className="w-4 h-4" />
                    <span>+ Criar Outro Lote ({form.ano})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setConfirmModalOpen(false);
                      onClose();
                    }}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-extrabold text-sm shadow-md shadow-emerald-200 transition cursor-pointer"
                  >
                    Concluir e Ver Lista
                  </button>
                </div>
              </>
            ) : (
              /* ── ESTÁGIO 1: REVISÃO EXECUTIVA PRÉ-GRAVAÇÃO ── */
              <>
                <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 p-6 text-white relative overflow-hidden">
                  <div className="absolute -top-16 -right-10 w-64 h-64 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
                  <div className="flex items-start justify-between gap-4 relative z-10">
                    <div className="flex items-center gap-4">
                      <div className="w-13 h-13 p-3 rounded-2xl bg-gradient-to-br from-indigo-500/30 to-emerald-400/20 backdrop-blur-md border border-white/20 shadow-inner flex items-center justify-center">
                        <SparklesIcon className="w-7 h-7 text-emerald-300" />
                      </div>
                      <div>
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-indigo-500/30 text-indigo-100 border border-indigo-400/30 mb-1">
                          Confirmação Executiva de Lote
                        </span>
                        <h3 className="text-xl font-extrabold tracking-tight text-white">
                          Confirmar Criação de {simulacaoLote.novas.length}{" "}
                          {simulacaoLote.novas.length === 1 ? "Nova Turma" : "Novas Turmas"}
                        </h3>
                        <p className="text-indigo-200 text-xs mt-0.5">
                          Revise os parâmetros estruturais antes de gravar no banco de
                          dados
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={executingLote}
                      onClick={() => setConfirmModalOpen(false)}
                      className="bg-white/10 hover:bg-white/20 p-2 rounded-full text-white transition cursor-pointer disabled:opacity-40"
                      title="Voltar ao formulário"
                    >
                      <XMarkIcon className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="p-6 space-y-5 overflow-y-auto">
                  {/* Cards Executivos de Resumo (4 KPIs) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-3">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Série & Etapa
                      </span>
                      <span className="block text-sm font-extrabold text-slate-900 mt-0.5 uppercase truncate">
                        {form.serie}
                      </span>
                      <span className="block text-[11px] font-semibold text-indigo-600 uppercase truncate">
                        {form.etapa}
                      </span>
                    </div>

                    <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-3">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Turno & Regime
                      </span>
                      <span className="block text-sm font-extrabold text-slate-900 mt-0.5 uppercase">
                        {form.turno}
                      </span>
                      <span className="block text-[11px] font-semibold text-slate-500 uppercase">
                        Regime {form.regime}
                      </span>
                    </div>

                    <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200/80 p-3">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-indigo-500">
                        Ano Letivo
                      </span>
                      <span className="block text-xl font-black text-indigo-900 mt-0.5">
                        {form.ano}
                      </span>
                    </div>

                    <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/80 p-3">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                        Sequência
                      </span>
                      <span className="block text-base font-black text-emerald-900 mt-0.5">
                        {simulacaoLote.letraInicial} → {simulacaoLote.letraFinal}
                      </span>
                      <span className="block text-[11px] font-semibold text-emerald-700">
                        {simulacaoLote.novas.length} a criar
                      </span>
                    </div>
                  </div>

                  {/* Mapa Visual de Todas as Turmas do Intervalo */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                        Mapa das Turmas a Gerar ({simulacaoLote.prefixo}{" "}
                        {simulacaoLote.letraInicial} até {simulacaoLote.prefixo}{" "}
                        {simulacaoLote.letraFinal})
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        Total no intervalo: {simulacaoLote.itens.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto p-3 rounded-2xl bg-slate-50/80 border border-slate-200">
                      {simulacaoLote.itens.map((item) => (
                        <div
                          key={item.nome}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition ${
                            item.jaExiste
                              ? "bg-amber-50/90 border-amber-200 text-amber-900"
                              : "bg-white border-slate-200/90 text-slate-900 shadow-2xs"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-md text-[10px] font-extrabold flex items-center justify-center flex-shrink-0 ${
                                item.jaExiste
                                  ? "bg-amber-200 text-amber-900"
                                  : "bg-indigo-100 text-indigo-700"
                              }`}
                            >
                              {String(item.ordem).padStart(2, "0")}
                            </span>
                            <span
                              className={`font-extrabold truncate ${
                                item.jaExiste ? "line-through opacity-75" : ""
                              }`}
                            >
                              {item.nome}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md flex-shrink-0 ${
                              item.jaExiste
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {item.jaExiste ? "Existe" : "Nova"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Avisos Inteligentes de Deduplicação / Segurança */}
                  {simulacaoLote.novas.length === 0 ? (
                    <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-xs">
                      <ExclamationTriangleIcon className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          Todas as turmas deste intervalo já estão cadastradas!
                        </p>
                        <p className="mt-0.5 text-red-700">
                          As turmas de <strong>{simulacaoLote.itens[0]?.nome}</strong> até{" "}
                          <strong>
                            {simulacaoLote.itens[simulacaoLote.itens.length - 1]?.nome}
                          </strong>{" "}
                          já existem no turno <strong>{form.turno}</strong> em{" "}
                          <strong>{form.ano}</strong>. Volte e ajuste a{" "}
                          <strong>Letra Inicial</strong> ou o <strong>Turno</strong>.
                        </p>
                      </div>
                    </div>
                  ) : simulacaoLote.jaExistentes.length > 0 ? (
                    <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                      <ExclamationTriangleIcon className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          Proteção Anti-Duplicidade Ativa ({simulacaoLote.jaExistentes.length}{" "}
                          turma já existente detectada)
                        </p>
                        <p className="mt-0.5 text-amber-800">
                          As turmas marcadas como <em>Existe</em> serão preservadas sem
                          duplicação. Apenas as{" "}
                          <strong>{simulacaoLote.novas.length} novas turmas</strong> serão
                          criadas agora.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-indigo-50/60 border border-indigo-100 text-[11px] text-indigo-900 font-medium">
                      <CheckCircleIcon className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                      <span>
                        Gravação transacional atômica: todas as{" "}
                        <strong>{simulacaoLote.novas.length} turmas</strong> receberão
                        automaticamente vínculo canônico de etapa e ordem de série.
                      </span>
                    </div>
                  )}

                  {erroExecucaoLote && (
                    <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-800">
                      ❌ {erroExecucaoLote}
                    </div>
                  )}
                </div>

                {/* Rodapé do Modal de Confirmação */}
                <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={executingLote}
                    onClick={() => setConfirmModalOpen(false)}
                    className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs transition cursor-pointer disabled:opacity-50"
                  >
                    ← Voltar e Ajustar
                  </button>

                  <button
                    type="button"
                    disabled={executingLote || simulacaoLote.novas.length === 0}
                    onClick={handleConfirmarCriacaoLote}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 hover:from-emerald-700 hover:to-cyan-800 text-white font-extrabold text-sm shadow-lg shadow-emerald-200/70 transition disabled:opacity-40 cursor-pointer flex items-center gap-2"
                  >
                    {executingLote ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Criando Lote…</span>
                      </>
                    ) : (
                      <>
                        <CheckCircleIcon className="w-4 h-4" />
                        <span>
                          Confirmar e Criar {simulacaoLote.novas.length}{" "}
                          {simulacaoLote.novas.length === 1 ? "Turma" : "Turmas"}
                        </span>
                      </>
                    )}
                  </button>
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
