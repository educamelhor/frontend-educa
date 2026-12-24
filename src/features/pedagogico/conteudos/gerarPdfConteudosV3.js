// src/features/pedagogico/conteudos/gerarPdfConteudosV3.js
// ============================================================================
// EDUCA.MELHOR — Gerador Vetorial de PDF (Catálogo Curricular Oficial v3.0)
// 100% White-Label: utiliza logos dinâmicas (useEscolaLogos) e nome da escola
// logada no localStorage, sem hardcoding de rede ou escola única.
// Suporta 2 modelos:
//   - "pedagogico": Capítulos + BNCC + SAEB/ENEM + Leis 10.639/11.645 + Tópicos/Subtópicos
//   - "estudante":  Layout limpo para Estudantes, Famílias e Mural de Sala
// ============================================================================

import jsPDF from "jspdf";

const BIM_PDF_PALETTE = {
  1: { rgb: [29, 78, 216], soft: [239, 246, 255], border: [191, 219, 254] },
  2: { rgb: [180, 83, 9], soft: [255, 251, 235], border: [253, 230, 138] },
  3: { rgb: [109, 40, 217], soft: [245, 243, 255], border: [221, 214, 254] },
  4: { rgb: [4, 120, 87], soft: [236, 253, 245], border: [167, 243, 208] },
};

/**
 * Converte caracteres Unicode fora do Latin-1 (que quebram na fonte Helvetica
 * padrão do jsPDF, como símbolos matemáticos ℕ, ≤, ≥, → ou emojis 🌍/🪶)
 * em equivalentes limpos e legíveis para impressão.
 */
function sanitizePdfText(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/ℕ/g, "N")
    .replace(/ℤ/g, "Z")
    .replace(/ℚ/g, "Q")
    .replace(/ℝ/g, "R")
    .replace(/ℂ/g, "C")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/≠/g, "!=")
    .replace(/≈/g, "~=")
    .replace(/×/g, "x")
    .replace(/÷/g, "/")
    .replace(/·/g, ".")
    .replace(/•/g, "-")
    .replace(/→/g, "->")
    .replace(/↔/g, "<->")
    .replace(/←/g, "<-")
    .replace(/π/g, "pi")
    .replace(/Δ/g, "Delta")
    .replace(/α/g, "alfa")
    .replace(/β/g, "beta")
    .replace(/θ/g, "teta")
    .replace(/λ/g, "lambda")
    .replace(/Ω/g, "Ohm")
    .replace(/μ/g, "u")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/ⁿ/g, "^n")
    .replace(/⁻¹/g, "^-1")
    .replace(/⁻/g, "-")
    .replace(/⁰/g, "0")
    .replace(/¹/g, "1")
    .replace(/[–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function limparPrefixoBimestre(tituloVolume) {
  return sanitizePdfText(
    String(tituloVolume || "").replace(/^\s*[1-4][º°]?\s*bimestre\s*[:\-–—]?\s*/i, "")
  );
}

function loadImageAsDataUrl(src) {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        resolve({
          data: canvas.toDataURL("image/png"),
          w: img.naturalWidth,
          h: img.naturalHeight,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawPageHeader(doc, W, logos, meta) {
  const MX = 12;
  const CW = W - MX * 2;
  const cx = W / 2;

  // Fundo branco limpo
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, W, 43, "F");

  // Logos laterais dinâmicas da escola (White-Label)
  const maxLogoH = 16;
  const maxLogoW = 24;
  const drawLogo = (logo, isRight) => {
    if (!logo || !logo.w || !logo.h) return;
    let drawH = maxLogoH;
    let drawW = (logo.w / logo.h) * drawH;
    if (drawW > maxLogoW) {
      drawW = maxLogoW;
      drawH = (logo.h / logo.w) * drawW;
    }
    const y = 5 + (maxLogoH - drawH) / 2;
    const x = isRight ? W - MX - drawW : MX;
    try {
      doc.addImage(logo.data, "PNG", x, y, drawW, drawH);
    } catch {
      // ignora logo incompatível
    }
  };

  drawLogo(logos.left, false);
  drawLogo(logos.right, true);

  // Texto institucional central (dinâmico por escola)
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(meta.escolaNome).toUpperCase(), cx, 10.5, {
    align: "center",
    maxWidth: CW - 56,
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    meta.modo === "estudante"
      ? "GUIA DE CONTEUDOS CURRICULARES - ESTUDANTES E FAMILIAS"
      : "CONTEUDOS CURRICULARES - GRADE OFICIAL BNCC CONGELADA v3.0",
    cx,
    15.8,
    { align: "center" }
  );

  // Linha divisória elegante
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.line(MX, 22.5, W - MX, 22.5);

  // Faixa de metadados (4 colunas)
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(MX, 25, CW, 12.5, 2, 2, "F");

  const colW = CW / 4;
  const cols = [
    { label: "DISCIPLINA", val: sanitizePdfText(meta.disciplinaNome) },
    { label: "SERIE / ETAPA", val: sanitizePdfText(meta.serieLabel) },
    { label: "PERIODO", val: sanitizePdfText(meta.bimestreLabel) },
    { label: "EMISSAO", val: meta.hoje },
  ];

  cols.forEach((c, idx) => {
    const xPos = MX + colW * idx + colW / 2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    doc.text(c.label, xPos, 29.4, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.8);
    doc.setTextColor(255, 255, 255);
    doc.text(c.val, xPos, 34.4, { align: "center", maxWidth: colW - 4 });
  });
}

function drawAllFooters(doc, W, H, meta) {
  const totalPages = doc.getNumberOfPages();
  const MX = 12;

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.line(MX, H - 12, W - MX, H - 12);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${sanitizePdfText(meta.escolaNome)} - Grade Oficial BNCC v3.0 (${
        meta.modo === "estudante" ? "Versao Estudante/Mural" : "Versao Pedagogica"
      })`,
      MX,
      H - 7.5
    );

    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 65, 85);
    doc.text(`Pagina ${p} de ${totalPages}`, W - MX, H - 7.5, { align: "right" });
  }
}

/**
 * Gera o PDF vetorial estruturado a partir dos capítulos oficiais v3.0.
 */
export async function gerarPdfConteudosV3({
  capitulos = [],
  disciplinaNome = "Disciplina",
  serieLabel = "Todas as séries",
  bimestreLabel = "Todos os bimestres",
  modo = "pedagogico", // "pedagogico" | "estudante"
  acao = "download", // "download" | "imprimir"
  logoEsquerda = "",
  logoDireita = "",
}) {
  if (!Array.isArray(capitulos) || capitulos.length === 0) {
    throw new Error("Nenhum capítulo disponível para gerar o PDF com os filtros selecionados.");
  }

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const MX = 12;
  const CW = W - MX * 2;
  const PAGE_TOP = 43;
  const PAGE_BOTTOM = H - 17;

  const escolaNome =
    (typeof window !== "undefined" &&
      (localStorage.getItem("nome_escola") || localStorage.getItem("escola_apelido"))) ||
    "Sistema EDUCA.MELHOR";

  const hoje = new Date().toLocaleDateString("pt-BR");
  const meta = {
    escolaNome,
    disciplinaNome,
    serieLabel,
    bimestreLabel,
    hoje,
    modo,
  };

  // Carrega logos da escola em paralelo (sem bloquear em caso de falha)
  const [leftImg, rightImg] = await Promise.all([
    loadImageAsDataUrl(logoEsquerda),
    loadImageAsDataUrl(logoDireita),
  ]);
  const logos = { left: leftImg, right: rightImg };

  drawPageHeader(doc, W, logos, meta);
  let curY = PAGE_TOP;

  const ensureSpace = (neededMm) => {
    if (curY + neededMm > PAGE_BOTTOM) {
      doc.addPage();
      drawPageHeader(doc, W, logos, meta);
      curY = PAGE_TOP;
      return true;
    }
    return false;
  };

  // Agrupa por série (ordenada) e dentro de cada série por bimestre (1..4)
  const seriesMap = new Map();
  for (const cap of capitulos) {
    const sKey = cap.serie_codigo || "geral";
    if (!seriesMap.has(sKey)) {
      seriesMap.set(sKey, {
        serieCodigo: sKey,
        serieLabel: cap.serie_label || sKey,
        serieOrdem: Number(cap.serie_ordem || 0),
        etapa: cap.etapa === "EM" ? "Ensino Medio" : "Ensino Fundamental - Anos Finais",
        bimestres: new Map(),
      });
    }
    const sObj = seriesMap.get(sKey);
    const bNum = Number(cap.bimestre) || 1;
    if (!sObj.bimestres.has(bNum)) {
      sObj.bimestres.set(bNum, {
        bimestre: bNum,
        volumeTitulo: cap.volume_titulo || `${bNum}o Bimestre`,
        capitulos: [],
      });
    }
    sObj.bimestres.get(bNum).capitulos.push(cap);
  }

  const seriesOrdenadas = Array.from(seriesMap.values()).sort(
    (a, b) => a.serieOrdem - b.serieOrdem
  );
  const multiplasSeries = seriesOrdenadas.length > 1;

  for (let sIdx = 0; sIdx < seriesOrdenadas.length; sIdx++) {
    const serieGrupo = seriesOrdenadas[sIdx];

    if (multiplasSeries) {
      if (sIdx > 0) {
        ensureSpace(24);
        curY += 3;
      } else {
        ensureSpace(14);
      }

      // Faixa elegante divisória de Série quando o PDF contém múltiplas séries
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.roundedRect(MX, curY, CW, 8.5, 1.5, 1.5, "FD");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `${sanitizePdfText(serieGrupo.serieLabel).toUpperCase()}  |  ${serieGrupo.etapa}`,
        MX + 4,
        curY + 5.6
      );
      curY += 11.5;
    }

    const bimestresOrdenados = Array.from(serieGrupo.bimestres.values()).sort(
      (a, b) => a.bimestre - b.bimestre
    );

    for (const bimGrupo of bimestresOrdenados) {
      const pal = BIM_PDF_PALETTE[bimGrupo.bimestre] || BIM_PDF_PALETTE[1];
      const [r, g, b] = pal.rgb;
      const [sr, sg, sb] = pal.soft;
      const [br, bg, bb] = pal.border;

      const volLimpo = limparPrefixoBimestre(bimGrupo.volumeTitulo);
      const volLines = doc.splitTextToSize(volLimpo || `${bimGrupo.bimestre}o Bimestre`, CW - 42);
      const bannerH = Math.max(10.5, 5.5 + volLines.length * 4.1);

      // Garante cabeçalho do bimestre + início do 1º capítulo juntos
      ensureSpace(bannerH + 26);

      // Faixa do Bimestre com selo sólido colorido + título limpo
      doc.setFillColor(sr, sg, sb);
      doc.setDrawColor(br, bg, bb);
      doc.setLineWidth(0.4);
      doc.roundedRect(MX, curY, CW, bannerH, 2, 2, "FD");

      // Selo sólido do bimestre à esquerda
      doc.setFillColor(r, g, b);
      doc.roundedRect(MX + 1.8, curY + 1.8, 30, bannerH - 3.6, 1.5, 1.5, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      doc.text(`${bimGrupo.bimestre}o BIMESTRE`, MX + 16.8, curY + bannerH / 2 + 1.1, {
        align: "center",
      });

      // Título do volume
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(volLines, MX + 35, curY + 5.7);

      curY += bannerH + 4;

      // Renderiza cada capítulo do bimestre
      for (const cap of bimGrupo.capitulos) {
        const capNum = String(cap.capitulo_numero || "").padStart(2, "0");
        const capHeaderText = sanitizePdfText(`Capitulo ${capNum} - ${cap.titulo}`);
        const capTitleLines = doc.splitTextToSize(capHeaderText, CW - 8);

        // Metadados pedagógicos (somente no modo pedagógico)
        const bnccLine =
          modo === "pedagogico" && Array.isArray(cap.codigos_bncc) && cap.codigos_bncc.length > 0
            ? `BNCC: ${cap.codigos_bncc.join(", ")}`
            : "";
        const saebLine =
          modo === "pedagogico" &&
          Array.isArray(cap.descritores_saeb_enem) &&
          cap.descritores_saeb_enem.length > 0
            ? `Avaliacao: ${sanitizePdfText(cap.descritores_saeb_enem.join(" | "))}`
            : "";
        const leisFlags = [];
        if (modo === "pedagogico" && cap.transversalidade_afro) {
          leisFlags.push("Lei 10.639/03 (Afro-Brasileira)");
        }
        if (modo === "pedagogico" && cap.transversalidade_indigena) {
          leisFlags.push("Lei 11.645/08 (Indigena)");
        }
        const leisLine = leisFlags.length > 0 ? `Transversalidade: ${leisFlags.join(" | ")}` : "";

        const metaLinesAll = [bnccLine, saebLine, leisLine]
          .filter(Boolean)
          .flatMap((line) => doc.splitTextToSize(line, CW - 10));

        const headerBlockH = capTitleLines.length * 4.5 + metaLinesAll.length * 3.6 + 6;
        ensureSpace(headerBlockH + 12);

        // Barra lateral colorida + cabeçalho do capítulo
        doc.setFillColor(r, g, b);
        doc.rect(MX, curY, 1.8, headerBlockH - 1.5, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        doc.text(capTitleLines, MX + 4.5, curY + 4);

        let yMeta = curY + 4 + capTitleLines.length * 4.3;
        if (metaLinesAll.length > 0) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7.4);
          doc.setTextColor(71, 85, 105);
          doc.text(metaLinesAll, MX + 4.5, yMeta);
          yMeta += metaLinesAll.length * 3.6;
        }

        curY = yMeta + 1.5;

        // Tópicos e subtópicos
        for (const topico of cap.topicos || []) {
          const topTexto = sanitizePdfText(`${topico.codigo}  ${topico.texto}`);
          const topLines = doc.splitTextToSize(topTexto, CW - 10);
          ensureSpace(topLines.length * 4.1 + 3);

          doc.setFont("helvetica", "bold");
          doc.setFontSize(8.3);
          doc.setTextColor(30, 41, 59);
          doc.text(topLines, MX + 5.5, curY + 3.2);
          curY += topLines.length * 4.0 + 1.4;

          for (const sub of topico.subtopicos || []) {
            const subTags = [];
            if (modo === "pedagogico" && sub.transversalidade_afro) subTags.push("[10.639/03]");
            if (modo === "pedagogico" && sub.transversalidade_indigena) subTags.push("[11.645/08]");
            const suffix = subTags.length > 0 ? ` ${subTags.join(" ")}` : "";
            const subTexto = sanitizePdfText(`- ${sub.codigo} ${sub.texto}${suffix}`);
            const subLines = doc.splitTextToSize(subTexto, CW - 15);
            ensureSpace(subLines.length * 3.8 + 1.5);

            doc.setFont("helvetica", "normal");
            doc.setFontSize(7.9);
            doc.setTextColor(71, 85, 105);
            doc.text(subLines, MX + 10.5, curY + 2.8);
            curY += subLines.length * 3.8 + 0.9;
          }
        }

        // Linha separadora discreta entre capítulos
        curY += 2.2;
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.25);
        doc.line(MX + 2, curY, W - MX, curY);
        curY += 4.2;
      }

      curY += 2;
    }
  }

  drawAllFooters(doc, W, H, meta);

  const safeFilePart = (str) =>
    sanitizePdfText(str)
      .replace(/[^a-zA-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "");

  const filename = `Conteudos_${safeFilePart(disciplinaNome)}_${safeFilePart(
    serieLabel
  )}_${safeFilePart(bimestreLabel)}.pdf`;

  if (acao === "imprimir") {
    doc.autoPrint();
    const blobUrl = doc.output("bloburl");
    window.open(blobUrl, "_blank", "noopener,noreferrer");
  } else {
    doc.save(filename);
  }

  return { filename, totalCapitulos: capitulos.length, totalPaginas: doc.getNumberOfPages() };
}
