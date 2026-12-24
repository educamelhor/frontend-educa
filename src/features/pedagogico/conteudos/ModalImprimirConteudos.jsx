// src/features/pedagogico/conteudos/ModalImprimirConteudos.jsx
// ============================================================================
// Modal limpo e inteligente de Impressão / Exportação PDF dos Conteúdos v3.0.
// Pré-preenche automaticamente Disciplina, Série e Bimestre do contexto atual,
// permitindo ajustar os filtros em 1 clique antes de imprimir ou baixar o PDF.
// ============================================================================

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  Download,
  FileText,
  GraduationCap,
  Loader2,
  Printer,
  X,
} from "lucide-react";
import { SERIES_CATALOGO, getSeriesPorDisciplina } from "./conteudosCatalogo";
import { gerarPdfConteudosV3 } from "./gerarPdfConteudosV3";

const BIMESTRES_OPCOES = [
  { id: "TODOS", label: "Todos (1º ao 4º)", cor: "#0f172a" },
  { id: "1", label: "1º Bimestre", cor: "#1d4ed8" },
  { id: "2", label: "2º Bimestre", cor: "#d97706" },
  { id: "3", label: "3º Bimestre", cor: "#7c3aed" },
  { id: "4", label: "4º Bimestre", cor: "#059669" },
];

export default function ModalImprimirConteudos({
  open,
  onClose,
  disciplinas = [],
  disciplinaContexto = null,
  serieContexto = null,
  bimestreContexto = "TODOS",
  buscarEstruturaOficial,
  logoEsquerda = "",
  logoDireita = "",
}) {
  const [slugSel, setSlugSel] = useState("");
  const [serieSel, setSerieSel] = useState("TODAS"); // "TODAS" | "ETAPA_EF" | "ETAPA_EM" | "6ano".."3em"
  const [bimSel, setBimSel] = useState("TODOS");
  const [modoPdf, setModoPdf] = useState("pedagogico"); // "pedagogico" | "estudante"
  const [gerando, setGerando] = useState(null); // null | "imprimir" | "download"
  const [erro, setErro] = useState("");
  const [sucessoMsg, setSucessoMsg] = useState("");

  // Sincroniza pré-seleção com o ponto exato da jornada quando o modal abre
  useEffect(() => {
    if (!open) return;
    setErro("");
    setSucessoMsg("");
    const slugInicial = disciplinaContexto?.slug || disciplinas[0]?.slug || "";
    setSlugSel(slugInicial);
    setSerieSel(serieContexto?.codigo || "TODAS");
    setBimSel(
      bimestreContexto && bimestreContexto !== "TODOS" ? String(bimestreContexto) : "TODOS"
    );
  }, [open, disciplinaContexto, serieContexto, bimestreContexto, disciplinas]);

  const disciplinaObj = useMemo(
    () => disciplinas.find((d) => d.slug === slugSel) || null,
    [disciplinas, slugSel]
  );

  const seriesDaDisciplina = useMemo(
    () => getSeriesPorDisciplina(disciplinaObj),
    [disciplinaObj]
  );

  const temFundII = useMemo(
    () => seriesDaDisciplina.some((s) => s.etapa === "EF"),
    [seriesDaDisciplina]
  );
  const temMedio = useMemo(
    () => seriesDaDisciplina.some((s) => s.etapa === "EM"),
    [seriesDaDisciplina]
  );

  // Se o usuário trocar para uma disciplina que não tem a série antes selecionada, ajusta para "TODAS"
  useEffect(() => {
    if (!disciplinaObj) return;
    if (serieSel === "TODAS") return;
    if (serieSel === "ETAPA_EF" && temFundII) return;
    if (serieSel === "ETAPA_EM" && temMedio) return;
    const existe = seriesDaDisciplina.some((s) => s.codigo === serieSel);
    if (!existe) setSerieSel("TODAS");
  }, [disciplinaObj, serieSel, seriesDaDisciplina, temFundII, temMedio]);

  if (!open) return null;

  const resolverLabelSerie = () => {
    if (serieSel === "TODAS") return "Todas as séries";
    if (serieSel === "ETAPA_EF") return "Fundamental II (6º–9º Ano)";
    if (serieSel === "ETAPA_EM") return "Ensino Médio (1ª–3ª Série)";
    const found = SERIES_CATALOGO.find((s) => s.codigo === serieSel);
    return found ? found.label : serieSel;
  };

  const resolverLabelBimestre = () => {
    if (bimSel === "TODOS") return "1º ao 4º Bimestre";
    return `${bimSel}º Bimestre`;
  };

  const executarGeracao = async (acao) => {
    if (!disciplinaObj) {
      setErro("Selecione uma disciplina para gerar a impressão.");
      return;
    }

    try {
      setErro("");
      setSucessoMsg("");
      setGerando(acao);

      const params = { slug: disciplinaObj.slug };
      if (serieSel === "ETAPA_EF") {
        params.etapa = "EF";
      } else if (serieSel === "ETAPA_EM") {
        params.etapa = "EM";
      } else if (serieSel !== "TODAS") {
        params.serie = serieSel;
      }

      if (bimSel !== "TODOS") {
        params.bimestre = Number(bimSel);
      }

      const resp = await buscarEstruturaOficial(params);
      const capitulos = Array.isArray(resp?.capitulos) ? resp.capitulos : [];

      if (capitulos.length === 0) {
        setErro("Nenhum conteúdo encontrado para essa combinação de filtros.");
        return;
      }

      const info = await gerarPdfConteudosV3({
        capitulos,
        disciplinaNome: disciplinaObj.nome,
        serieLabel: resolverLabelSerie(),
        bimestreLabel: resolverLabelBimestre(),
        modo: modoPdf,
        acao,
        logoEsquerda,
        logoDireita,
      });

      setSucessoMsg(
        acao === "imprimir"
          ? `Documento pronto para impressão (${info.totalCapitulos} capítulos · ${info.totalPaginas} pág.).`
          : `PDF baixado com sucesso (${info.totalCapitulos} capítulos · ${info.totalPaginas} pág.).`
      );
    } catch (e) {
      setErro(e?.message || "Não foi possível gerar o documento. Tente novamente.");
    } finally {
      setGerando(null);
    }
  };

  return (
    <div
      className="cpv-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Imprimir ou Exportar Conteúdos Curriculares"
      onClick={onClose}
    >
      <div className="cpv-modal-box cpv-print-modal" onClick={(e) => e.stopPropagation()}>
        <div className="cpv-modal-header">
          <div className="cpv-modal-title-wrap">
            <div className="cpv-modal-shield cpv-print-icon-box">
              <Printer size={21} />
            </div>
            <div>
              <span className="cpv-modal-eyebrow">Exportação Vetorial • Grade Oficial v3.0</span>
              <h2 className="cpv-modal-title">Imprimir Conteúdos Curriculares</h2>
            </div>
          </div>
          <button
            type="button"
            className="cpv-modal-close"
            onClick={onClose}
            aria-label="Fechar modal de impressão"
          >
            <X size={18} />
          </button>
        </div>

        <div className="cpv-print-body">
          {/* Linha 1: Disciplina + Ano/Série */}
          <div className="cpv-print-row-2">
            <div className="cpv-print-field">
              <label htmlFor="cpv-print-disc" className="cpv-print-label">
                Disciplina
              </label>
              <select
                id="cpv-print-disc"
                value={slugSel}
                onChange={(e) => setSlugSel(e.target.value)}
                className="cpv-print-select"
                disabled={Boolean(gerando)}
              >
                {disciplinas.map((d) => (
                  <option key={d.slug} value={d.slug}>
                    {d.nome} ({d.areaLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="cpv-print-field">
              <label htmlFor="cpv-print-serie" className="cpv-print-label">
                Ano / Série
              </label>
              <select
                id="cpv-print-serie"
                value={serieSel}
                onChange={(e) => setSerieSel(e.target.value)}
                className="cpv-print-select"
                disabled={Boolean(gerando)}
              >
                <option value="TODAS">
                  Todas as séries ({seriesDaDisciplina.length})
                </option>
                {temFundII && temMedio && (
                  <option value="ETAPA_EF">Apenas Fundamental II (6º ao 9º Ano)</option>
                )}
                {temFundII && temMedio && (
                  <option value="ETAPA_EM">Apenas Ensino Médio (1ª à 3ª Série)</option>
                )}
                {seriesDaDisciplina.map((s) => (
                  <option key={s.codigo} value={s.codigo}>
                    {s.label} — {s.etapaCurta}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Linha 2: Bimestre */}
          <div className="cpv-print-field">
            <span className="cpv-print-label">Bimestre</span>
            <div className="cpv-print-bim-grid">
              {BIMESTRES_OPCOES.map((op) => {
                const ativo = bimSel === op.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    disabled={Boolean(gerando)}
                    onClick={() => setBimSel(op.id)}
                    className={`cpv-print-bim-btn ${ativo ? "is-active" : ""}`}
                    style={{ "--opt-color": op.cor }}
                  >
                    <span className="cpv-print-bim-dot" />
                    <span>{op.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Linha 3: Modelo do Documento */}
          <div className="cpv-print-field">
            <span className="cpv-print-label">Modelo do documento</span>
            <div className="cpv-print-modes">
              <button
                type="button"
                disabled={Boolean(gerando)}
                onClick={() => setModoPdf("pedagogico")}
                className={`cpv-print-mode-card ${modoPdf === "pedagogico" ? "is-active" : ""}`}
              >
                <div className="cpv-print-mode-head">
                  <BookOpen size={17} />
                  <span>Pedagógico / Docente</span>
                  {modoPdf === "pedagogico" && <Check size={15} className="cpv-mode-check" />}
                </div>
                <p>
                  Completo com Capítulos, Tópicos, códigos BNCC, descritores SAEB/ENEM e
                  transversalidade (Leis 10.639/03 e 11.645/08).
                </p>
              </button>

              <button
                type="button"
                disabled={Boolean(gerando)}
                onClick={() => setModoPdf("estudante")}
                className={`cpv-print-mode-card ${modoPdf === "estudante" ? "is-active" : ""}`}
              >
                <div className="cpv-print-mode-head">
                  <GraduationCap size={17} />
                  <span>Estudante / Famílias / Mural</span>
                  {modoPdf === "estudante" && <Check size={15} className="cpv-mode-check" />}
                </div>
                <p>
                  Visual limpo apenas com Bimestres, Capítulos e Tópicos de estudo — ideal para
                  entregar às famílias ou afixar em sala.
                </p>
              </button>
            </div>
          </div>

          {erro && <div className="cpv-print-alert is-error">{erro}</div>}
          {sucessoMsg && (
            <div className="cpv-print-alert is-success">
              <FileText size={15} />
              <span>{sucessoMsg}</span>
            </div>
          )}
        </div>

        <div className="cpv-print-footer">
          <button
            type="button"
            className="cpv-btn-ghost"
            onClick={onClose}
            disabled={Boolean(gerando)}
          >
            Fechar
          </button>

          <div className="cpv-print-footer-actions">
            <button
              type="button"
              className="cpv-btn-download"
              onClick={() => executarGeracao("download")}
              disabled={Boolean(gerando)}
            >
              {gerando === "download" ? (
                <Loader2 size={16} className="cpv-spin" />
              ) : (
                <Download size={16} />
              )}
              <span>Baixar PDF</span>
            </button>

            <button
              type="button"
              className="cpv-btn-print-primary"
              onClick={() => executarGeracao("imprimir")}
              disabled={Boolean(gerando)}
            >
              {gerando === "imprimir" ? (
                <Loader2 size={16} className="cpv-spin" />
              ) : (
                <Printer size={16} />
              )}
              <span>Imprimir agora</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
