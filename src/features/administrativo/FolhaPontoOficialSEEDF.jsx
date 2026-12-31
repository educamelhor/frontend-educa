// src/features/administrativo/FolhaPontoOficialSEEDF.jsx
// ============================================================================
// CLONE OFICIAL 1:1 DA FOLHA DE FREQUÊNCIA DA SEEDF (GDF)
// Contempla fielmente os 3 modelos oficiais do SIGEP / SEEDF:
//   1) EmitirFolha.pdf            -> Servidor Efetivo COM Função Gratificada
//   2) EmitirFolha_sem_função.pdf -> Servidor Efetivo SEM Função Gratificada
//   3) EmitirFolha_contrato.pdf   -> Professor / Servidor CONTRATO TEMPORÁRIO
// Renderiza exatamente 2 páginas A4 (Frente e Verso), 100% com estilos inline
// para fidelidade absoluta tanto em tela quanto na geração/impressão de PDF.
// ============================================================================

import React, { useMemo } from "react";
import {
  resolverTurnosFolhaSEEDF,
  isLancamentoPorTurnoUnicoLei,
  CATALOGO_CARGOS_SEEDF,
  FUNCOES_GRATIFICADAS_SEEDF,
  resolverEhPublicaSeedfAdmin,
  getVinculoLabelMultiRede,
} from "./useAdministrativoData";
import useEscolaLogos from "../../hooks/useEscolaLogos";
import brasaoDfImg from "./brasao-df.png";

const MESES_EXTENSO = [
  "JANEIRO",
  "FEVEREIRO",
  "MARÇO",
  "ABRIL",
  "MAIO",
  "JUNHO",
  "JULHO",
  "AGOSTO",
  "SETEMBRO",
  "OUTUBRO",
  "NOVEMBRO",
  "DEZEMBRO",
];

// Mapeia uma ocorrência ou status do ponto diário para o texto tracejado da coluna Assinatura (Pág. 1)
// e para o Código Oficial SIGEP de 5 dígitos (Pág. 2)
export function mapearOcorrenciaParaFolhaSEEDF(occ) {
  if (!occ) return null;
  const sub = String(occ.subtipo || "").toUpperCase();
  const tipo = String(occ.tipo || "").toLowerCase();
  const obs = String(occ.motivo || occ.observacao || "").toUpperCase();

  if (sub.includes("FERIAS") || sub.includes("FÉRIAS")) {
    return {
      textoAssinatura: "--- FERIAS ---",
      codigoSigep: "99902",
      descricaoCurta: "FÉRIAS REGULAMENTARES",
    };
  }
  if (sub.includes("TRE") || obs.includes("TRE")) {
    return {
      textoAssinatura: "--- ABONO TRE ---",
      codigoSigep: "00256",
      descricaoCurta: "ABONO TRE (SERV. ELEITORAL)",
    };
  }
  if (sub.includes("ANIVERSÁRIO") || sub.includes("ANIVERSARIO")) {
    return {
      textoAssinatura: "--- ABONO ANIVERSARIO ---",
      codigoSigep: "",
      descricaoCurta: "ABONO ANIVERSÁRIO",
    };
  }
  if (sub.includes("BIMESTRAL") || sub.includes("449")) {
    return {
      textoAssinatura: "--- ABONO LEI 449/93 ---",
      codigoSigep: "00219",
      descricaoCurta: "ABONO BIMESTRAL LEI 449/1993",
    };
  }
  if (tipo === "abono" || sub.includes("ABONO DE PONTO")) {
    return {
      textoAssinatura: "--- ABONO DE PONTO ---",
      codigoSigep: "00219",
      descricaoCurta: "ABONO DE PONTO ART. 151 LC 840",
    };
  }
  if (sub.includes("EXAME MEDICO") || sub.includes("118")) {
    return {
      textoAssinatura: "--- EXAME PREVENTIVO ---",
      codigoSigep: "00118",
      descricaoCurta: "EXAME MÉDICO PREV. ART. 62 LC 840",
    };
  }
  if (sub.includes("COMPARECIMENTO")) {
    return {
      textoAssinatura: "--- ATEST. COMPAREC. ---",
      codigoSigep: "",
      descricaoCurta: sub,
    };
  }
  if (tipo === "atestado") {
    return {
      textoAssinatura: "--- ATESTADO MEDICO ---",
      codigoSigep: "",
      descricaoCurta: sub || "ATESTADO MÉDICO DE ATÉ 03 DIAS",
    };
  }
  if (sub.includes("MATERNIDADE")) {
    return {
      textoAssinatura: "--- LIC. MATERNIDADE ---",
      codigoSigep: "",
      descricaoCurta: sub,
    };
  }
  if (sub.includes("PATERNIDADE")) {
    return {
      textoAssinatura: "--- LIC. PATERNIDADE ---",
      codigoSigep: "",
      descricaoCurta: sub,
    };
  }
  if (sub.includes("ADOTANTE")) {
    return {
      textoAssinatura: "--- LICENCA ADOTANTE ---",
      codigoSigep: "",
      descricaoCurta: sub,
    };
  }
  if (sub.includes("ACIDENTE")) {
    return {
      textoAssinatura: "--- LIC. ACIDENTE SERV ---",
      codigoSigep: "",
      descricaoCurta: sub,
    };
  }
  if (sub.includes("PESSOA DOENTE")) {
    return {
      textoAssinatura: "--- LIC. ACOMP. FAMILIA ---",
      codigoSigep: "",
      descricaoCurta: sub,
    };
  }
  if (
    sub.includes("PRÊMIO") ||
    sub.includes("PREMIO") ||
    sub.includes("ASSIDUIDADE")
  ) {
    return {
      textoAssinatura: "--- LICENCA PREMIO ---",
      codigoSigep: "",
      descricaoCurta: "LICENÇA PRÊMIO POR ASSIDUIDADE",
    };
  }
  if (
    sub.includes("LICENÇA SERVIDOR") ||
    sub.includes("LICENCA SERVIDOR") ||
    sub.includes("LICENÇA-SERVIDOR") ||
    sub.includes("LICENCA-SERVIDOR")
  ) {
    return {
      textoAssinatura: "--- LICENCA SERVIDOR ---",
      codigoSigep: "",
      descricaoCurta: "LICENÇA SERVIDOR",
    };
  }
  if (tipo === "licenca") {
    return {
      textoAssinatura: "--- LICENCA MEDICA ---",
      codigoSigep: "",
      descricaoCurta: sub || "LICENÇA MÉDICA OU ODONTOLÓGICA",
    };
  }
  if (sub.includes("SANGUE")) {
    return {
      textoAssinatura: "--- DOACAO DE SANGUE ---",
      codigoSigep: "",
      descricaoCurta: "AFAST. DOAÇÃO DE SANGUE ART. 62",
    };
  }
  if (sub.includes("CASAMENTO")) {
    return {
      textoAssinatura: "--- AFAST. CASAMENTO ---",
      codigoSigep: "",
      descricaoCurta: "AFAST. CASAMENTO ART. 62 LC 840",
    };
  }
  if (sub.includes("FALECIMENTO")) {
    return {
      textoAssinatura: "--- AFAST. FALECIMENTO ---",
      codigoSigep: "",
      descricaoCurta: "AFAST. FALECIMENTO ART. 62 LC 840",
    };
  }
  if (sub.includes("JURI")) {
    return {
      textoAssinatura: "--- SERVICO DE JURI ---",
      codigoSigep: "",
      descricaoCurta: "AFAST. JÚRI / SERV. OBRIGATÓRIO",
    };
  }
  if (sub.includes("ELEITORAL")) {
    return {
      textoAssinatura: "--- AFAST. ELEITORAL ---",
      codigoSigep: "00256",
      descricaoCurta: sub,
    };
  }
  if (
    sub.includes("FORMAÇÃO CONTINUADA") ||
    sub.includes("FORMACAO CONTINUADA") ||
    obs.includes("FORMAÇÃO CONTINUADA") ||
    obs.includes("FORMACAO CONTINUADA")
  ) {
    return {
      textoAssinatura: "--- FORMACAO CONTINUADA ---",
      codigoSigep: "",
      descricaoCurta: "FORMAÇÃO CONTINUADA",
    };
  }
  if (tipo === "afastamento") {
    return {
      textoAssinatura: "--- DISPENSA / AFAST. ---",
      codigoSigep: "",
      descricaoCurta: sub || "AFASTAMENTO LEGAL",
    };
  }
  if (sub.includes("PARALISACAO") || sub.includes("PARALISAÇÃO")) {
    return {
      textoAssinatura: "--- FALTA PARALISACAO ---",
      codigoSigep: "40034",
      descricaoCurta: "FALTA PARALISAÇÃO (40034)",
    };
  }
  if (sub.includes("HORAS NAO TRABALHADAS")) {
    return {
      textoAssinatura: "--- HORAS NAO TRAB. ---",
      codigoSigep: "40046",
      descricaoCurta: "HORAS NÃO TRABALHADAS (40046)",
    };
  }
  if (tipo === "ausencia" || sub.includes("FALTA")) {
    return {
      textoAssinatura: "--- FALTA ---",
      codigoSigep: "40010",
      descricaoCurta: sub || "FALTA (40010)",
    };
  }
  if (sub.includes("ADICIONAL NOTURNO")) {
    return {
      textoAssinatura: "",
      codigoSigep: "18077",
      descricaoCurta: "ADICIONAL NOTURNO (18077)",
    };
  }
  if (sub.includes("PONTO FACULTATIVO") || obs.includes("PONTO FACULTATIVO")) {
    return {
      textoAssinatura: "--- PONTO FACULTATIVO ---",
      codigoSigep: "",
      descricaoCurta: "PONTO FACULTATIVO",
    };
  }
  if (
    sub.includes("DIA LETIVO MÓVEL") ||
    sub.includes("DIA LETIVO MOVEL") ||
    obs.includes("DIA LETIVO MÓVEL")
  ) {
    return {
      textoAssinatura: "--- DIA LETIVO MOVEL ---",
      codigoSigep: "",
      descricaoCurta: "DIA LETIVO MÓVEL",
    };
  }
  if (sub.includes("RECESSO") || obs.includes("RECESSO")) {
    return {
      textoAssinatura: "--- RECESSO ---",
      codigoSigep: "",
      descricaoCurta: "RECESSO ESCOLAR",
    };
  }
  if (sub.includes("FERIADO") || obs.includes("FERIADO")) {
    return {
      textoAssinatura: "--- FERIADO ---",
      codigoSigep: "",
      descricaoCurta: "FERIADO",
    };
  }
  if (sub.includes("SUSP. DAS AULAS")) {
    return {
      textoAssinatura: "--- SUSP. DAS AULAS ---",
      codigoSigep: "",
      descricaoCurta: sub,
    };
  }
  if (sub.includes("NEGOCIAÇÃO INTERNA") || tipo === "negociacao") {
    return {
      textoAssinatura: "--- ACORDO / REPOSICAO ---",
      codigoSigep: "",
      descricaoCurta: sub || "NEGOCIAÇÃO INTERNA",
    };
  }

  return {
    textoAssinatura: `--- ${sub.slice(0, 18) || "OCORRENCIA"} ---`,
    codigoSigep: "",
    descricaoCurta: sub || "OCORRÊNCIA ADMINISTRATIVA",
  };
}

// Renderiza uma fileira horizontal de quadrículas abertas no topo (estilo formulário SIGEP da Pág. 2)
// IMPORTANTE: 100% inline styles (display: inline-flex, flexDirection: row) para nunca empilhar no PDF!
function QuadriculasSIGEP({ digitos = [], totalCaixas = 1 }) {
  const arr = Array.from({ length: totalCaixas }, (_, i) => digitos[i] ?? "");
  return (
    <div
      className="quadriculas-sigep-row"
      style={{
        display: "inline-flex",
        flexDirection: "row",
        flexWrap: "nowrap",
        alignItems: "center",
        verticalAlign: "middle",
      }}
    >
      {arr.map((char, idx) => (
        <div
          key={idx}
          style={{
            width: "19px",
            height: "22px",
            borderLeft: "1px solid #000",
            borderRight: idx === totalCaixas - 1 ? "1px solid #000" : "none",
            borderBottom: "1px solid #000",
            borderTop: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "11px",
            fontWeight: 400,
            fontFamily: "Arial, Helvetica, sans-serif",
            color: "#000",
            boxSizing: "border-box",
          }}
        >
          {char}
        </div>
      ))}
    </div>
  );
}

export default function FolhaPontoOficialSEEDF({
  servidor,
  mesReferencia = "2026-10",
  ocorrencias = [],
  pontoDiario = {},
  modeloForcado = "auto", // "auto" | "efetivo" | "efetivo_sem_funcao" | "temporario"
  dadosUnidade = {},
  preencherHorariosPonto = false,
  observacaoManual = "",
  onClicarDia = null,
  quebrarPaginaNoFinal = false,
  ehPublicaSeedf = null,
  perfilInstitucional = null,
}) {
  const { logos: logosCadastradasHook = [] } = useEscolaLogos();
  const isSeedf = useMemo(
    () =>
      typeof ehPublicaSeedf === "boolean"
        ? ehPublicaSeedf
        : resolverEhPublicaSeedfAdmin(perfilInstitucional),
    [ehPublicaSeedf, perfilInstitucional]
  );

  if (!servidor) return null;

  // Extrai Ano e Mês
  const [anoStr, mesStr] = String(mesReferencia || "2026-10").split("-");
  const anoNum = Number(anoStr) || new Date().getFullYear();
  const mesNum = Number(mesStr) || new Date().getMonth() + 1;
  const nomeMesExtenso = MESES_EXTENSO[mesNum - 1] || "OUTUBRO";
  const referenciaFormatada = `${nomeMesExtenso} / ${anoNum}`;
  const ultimoDiaMes = new Date(anoNum, mesNum, 0).getDate();

  // Determina o modelo a ser renderizado (em escolas particulares / não-SEEDF usa sempre o layout White-Label Institucional CLT)
  const vinculoNorm = String(servidor.vinculo || "").toLowerCase();
  const isTemporario =
    isSeedf &&
    (modeloForcado === "temporario" ||
      (modeloForcado === "auto" && vinculoNorm.includes("tempor")));

  // Determina se o servidor exerce função gratificada escolar (FGE — exclusivo de PUBLICA_SEEDF)
  const funcaoGratificadaServidor = useMemo(() => {
    if (!isSeedf) return "";
    if (modeloForcado === "efetivo_sem_funcao") return "";
    if (servidor.funcao_gratificada) {
      const fgeItem = FUNCOES_GRATIFICADAS_SEEDF.find(
        (f) => f.value === servidor.funcao_gratificada
      );
      if (fgeItem) return fgeItem.impressaoFolha || "";
      return String(servidor.funcao_gratificada).replace(/DFG-02/gi, "FGE-02");
    }
    const cargoUp = String(servidor.cargo || "").toUpperCase();
    if (cargoUp.includes("DIRETOR") && !cargoUp.includes("VICE")) {
      return "DIRETOR                                FGE-06";
    }
    if (cargoUp.includes("VICE")) {
      return "VICE-DIRETOR                           FGE-05";
    }
    if (cargoUp.includes("SUPERVISOR") && cargoUp.includes("NOTURNO")) {
      return "SUPERVISOR NOTURNO                     FGE-01";
    }
    if (cargoUp.includes("SUPERVISOR") && cargoUp.includes("PEDAG")) {
      return "SUPERVISOR PEDAGOGICO                  FGE-02";
    }
    if (cargoUp.includes("SUPERVISOR")) {
      return "SUPERVISOR ADMINISTRATIVO              FGE-02";
    }
    if (
      cargoUp.includes("CHEFE DE SECRETARIA") ||
      cargoUp.includes("SECRETÁRIO") ||
      cargoUp.includes("SECRETARIO")
    ) {
      return "CHEFE DE SECRETARIA                    FGE-02";
    }
    return "";
  }, [servidor, modeloForcado]);

  // Dados institucionais da Unidade Escolar (com isolamento White-Label para escolas particulares / não-SEEDF)
  const nomeEscolaContextual = useMemo(() => {
    const rawCfg = String(dadosUnidade.nomeEscola || "").trim();
    const rawPerfil = String(
      perfilInstitucional?.nome_escola ||
        localStorage.getItem("nome_escola") ||
        localStorage.getItem("escola_nome") ||
        ""
    ).trim();

    if (!isSeedf) {
      const upperCfg = rawCfg.toUpperCase();
      const ehDefaultSeedf =
        !rawCfg ||
        upperCfg.includes("CEF04") ||
        upperCfg === "CEF 04" ||
        upperCfg.includes("FUNDAMENTAL 04 DE PLANALTINA");
      return (ehDefaultSeedf ? rawPerfil : rawCfg).toUpperCase() || "INSTITUIÇÃO DE ENSINO";
    }

    const raw = (rawCfg || rawPerfil).toUpperCase();
    if (!raw || raw === "CEF04-CCMDF" || raw === "CEF 04" || raw.length < 18) {
      return "CENTRO DE ENSINO FUNDAMENTAL 04 DE PLANALTINA - COLEGIO CM";
    }
    return raw;
  }, [dadosUnidade.nomeEscola, perfilInstitucional, isSeedf]);

  const orgaoTitulo = useMemo(() => {
    const rawOrgao = String(dadosUnidade.orgaoTitulo || "").trim();
    if (!isSeedf) {
      if (
        !rawOrgao ||
        rawOrgao.toUpperCase() === "SECRETARIA DE ESTADO DE EDUCAÇÃO"
      ) {
        return nomeEscolaContextual;
      }
      return rawOrgao;
    }
    return rawOrgao || "SECRETARIA DE ESTADO DE EDUCAÇÃO";
  }, [dadosUnidade.orgaoTitulo, isSeedf, nomeEscolaContextual]);

  const cnpjOrgao = useMemo(() => {
    const rawCnpj = String(dadosUnidade.cnpjOrgao || "").trim();
    if (!isSeedf) {
      if (!rawCnpj || rawCnpj === "00.394.676/0001-07") {
        return String(perfilInstitucional?.cnpj_escola || "").trim();
      }
      return rawCnpj;
    }
    return rawCnpj || "00.394.676/0001-07";
  }, [dadosUnidade.cnpjOrgao, isSeedf, perfilInstitucional]);

  const uaCodigo = isSeedf ? dadosUnidade.ua || "007" : "";
  const creNome = isSeedf
    ? dadosUnidade.cre || "COORDENAÇÃO REGIONAL DE ENSINO DE PLANALTINA"
    : "";
  const codEstabelecimento = isSeedf
    ? dadosUnidade.codigoExercicio || "990230000043"
    : String(
        perfilInstitucional?.codigo_inep ||
          (dadosUnidade.codigoExercicio !== "990230000043"
            ? dadosUnidade.codigoExercicio
            : "") ||
          ""
      ).trim();
  const nomeEstabelecimento = nomeEscolaContextual;

  // Linha Lotação: personalizada (PASSO 21 — Item 3: quando divergir de Exercício, via Servidor ou Cabeçalho da Escola)
  const lotacaoPersonalizada = useMemo(() => {
    const codPadrao =
      String(dadosUnidade.codigoLotacaoPadrao || "").trim() || codEstabelecimento;

    if (servidor.exibir_lotacao_folha && String(servidor.setor || "").trim()) {
      const rawSetor = String(servidor.setor).trim().toUpperCase();
      const matchCod = rawSetor.match(/^(\d{6,15})\s*[-—:]?\s*(.+)$/);
      if (matchCod) {
        return {
          codigo: matchCod[1].trim(),
          nome: matchCod[2].trim(),
        };
      }
      return {
        codigo: codPadrao,
        nome: rawSetor,
      };
    }

    const nomeLotPadrao = String(dadosUnidade.nomeLotacaoPadrao || "")
      .trim()
      .toUpperCase();
    if (nomeLotPadrao) {
      return {
        codigo: codPadrao,
        nome: nomeLotPadrao,
      };
    }

    return null;
  }, [
    servidor.exibir_lotacao_folha,
    servidor.setor,
    dadosUnidade.codigoLotacaoPadrao,
    dadosUnidade.nomeLotacaoPadrao,
    codEstabelecimento,
  ]);

  // Configuração de Logo / Brasão do Cabeçalho (Isolamento White-Label via logoHelper.js: escolas particulares NUNCA exibem brasaoDfImg)
  const modoLogoCabecalho =
    dadosUnidade.modoLogoCabecalho || (isSeedf ? "brasao_gdf" : "logo_escola");
  const logoEscolaHookEsq = useMemo(() => {
    const row = Array.isArray(logosCadastradasHook)
      ? logosCadastradasHook.find((l) => l?.posicao === "esquerda")
      : null;
    return row?.url_header || row?.url_thumb || null;
  }, [logosCadastradasHook]);
  const logoEscolaHookDir = useMemo(() => {
    const row = Array.isArray(logosCadastradasHook)
      ? logosCadastradasHook.find((l) => l?.posicao === "direita")
      : null;
    return row?.url_header || row?.url_thumb || null;
  }, [logosCadastradasHook]);

  const srcLogoEsquerda =
    modoLogoCabecalho === "ocultar"
      ? null
      : modoLogoCabecalho === "personalizado" &&
        String(dadosUnidade.logoEsquerdaDataUrl || "").trim()
      ? String(dadosUnidade.logoEsquerdaDataUrl).trim()
      : isSeedf
      ? brasaoDfImg
      : String(dadosUnidade.logoEsquerdaDataUrl || "").trim() ||
        perfilInstitucional?.logo_esquerda_url ||
        logoEscolaHookEsq ||
        null;

  const srcLogoDireita =
    dadosUnidade.exibirLogoDireita &&
    String(dadosUnidade.logoDireitaDataUrl || "").trim()
      ? String(dadosUnidade.logoDireitaDataUrl).trim()
      : !isSeedf && dadosUnidade.exibirLogoDireita
      ? perfilInstitucional?.logo_direita_url || logoEscolaHookDir || null
      : null;

  // Configuração de Assinaturas (PASSO 20 — Responsável pelas Informações, Chefia Imediata e Superior)
  const imprimirAssinaturasNaFolha =
    dadosUnidade.imprimirAssinaturasNaFolha !== false;
  const respInfoNome = String(
    dadosUnidade.responsavelFrequenciaNome || ""
  )
    .trim()
    .toUpperCase();
  const respInfoCargo = String(
    dadosUnidade.responsavelFrequenciaCargo || ""
  )
    .trim()
    .toUpperCase();
  const chefiaNome = String(dadosUnidade.nomeChefiaImediata || "")
    .trim()
    .toUpperCase();
  const chefiaCargo = String(dadosUnidade.cargoChefiaImediata || "")
    .trim()
    .toUpperCase();
  const superiorNome = String(dadosUnidade.nomeSuperiorAssinatura || "")
    .trim()
    .toUpperCase();
  const superiorCargo = String(dadosUnidade.cargoSuperiorAssinatura || "")
    .trim()
    .toUpperCase();
  const temAlgumaAssinaturaPreenchida = Boolean(
    respInfoNome || chefiaNome || superiorNome
  );

  // Dados funcionais do servidor formatados para o cabeçalho oficial
  const matriculaTemValorReal =
    servidor.matricula &&
    !String(servidor.matricula).startsWith("PROF-") &&
    !String(servidor.matricula).startsWith("DIR-") &&
    !String(servidor.matricula).startsWith("EQP-") &&
    !String(servidor.matricula).startsWith("EQ-") &&
    !String(servidor.matricula).startsWith("TERC-") &&
    !String(servidor.matricula).startsWith("ADM-") &&
    !String(servidor.matricula).startsWith("CAD-");

  const matriculaOficial = matriculaTemValorReal
    ? servidor.matricula
    : !isSeedf
    ? servidor.matricula || "—"
    : isTemporario
    ? "7062701-0"
    : "0027596-4";

  const nomeServidorUpper = String(servidor.nome || "").toUpperCase();
  const chRaw = String(servidor.carga_horaria || "40h").toLowerCase();
  const chNumero = chRaw.includes("12x36")
    ? "40"
    : chRaw.replace(/\D/g, "") || "40";
  const isJornadaDupla = Number(chNumero) > 20;

  // Cargo/Especialidade e Disciplina dinâmicos (White-Label em escolas particulares vs Catálogo SIGEP em PUBLICA_SEEDF)
  const cargoBase = useMemo(() => {
    if (!isSeedf) {
      return String(servidor.cargo || "COLABORADOR(A)").trim().toUpperCase();
    }
    if (isTemporario) {
      return "PROFESSOR TEMPORARIO";
    }
    const itemCat = CATALOGO_CARGOS_SEEDF.find(
      (c) => c.id === servidor.cargo_catalogo_id
    );
    const padrao = String(servidor.padrao_carreira || "25").padStart(2, "0");
    const etapaPadraoJornada = Number(chNumero) === 20 ? "PV5" : "PQ5";
    const etapa = String(
      servidor.etapa_titulacao || etapaPadraoJornada
    ).toUpperCase();
    const codigoSigepPadrao = `${padrao}-${etapa}`;

    if (itemCat) {
      if (itemCat.exigePadraoSigep) {
        return `${itemCat.cargoSigep}     ${codigoSigepPadrao}`;
      }
      return itemCat.cargoSigep;
    }

    const cargoUp = String(servidor.cargo || "").toUpperCase();
    const catNorm = String(servidor.categoria || "").toLowerCase();

    if (cargoUp.includes("ORIENTADOR") || cargoUp.includes("PEDAGOGO")) {
      return `PEDAGOGO-ORIENTADOR EDUC.     ${codigoSigepPadrao}`;
    }
    if (
      catNorm === "professor" ||
      cargoUp.includes("PROFESSOR") ||
      (catNorm === "direcao" && !cargoUp.includes("SECRETARI"))
    ) {
      return `PROFESSOR DE EDUC. BASICA     ${codigoSigepPadrao}`;
    }
    if (
      cargoUp.includes("SECRETÁRIO") ||
      cargoUp.includes("SECRETARIO") ||
      cargoUp.includes("TECNICO") ||
      cargoUp.includes("TÉCNICO")
    ) {
      return "TECNICO DE GESTAO EDUCACIONAL";
    }
    if (catNorm === "terceirizado" || vinculoNorm === "terceirizado") {
      return cargoUp.split("—")[0].trim() || "PRESTADOR DE SERVICO TERCEIRIZADO";
    }
    return cargoUp.split("—")[0].trim() || `PROFESSOR DE EDUC. BASICA     ${codigoSigepPadrao}`;
  }, [isTemporario, servidor, vinculoNorm]);

  const disciplinaExtr = useMemo(() => {
    if (servidor.subcargo && String(servidor.subcargo).trim()) {
      return String(servidor.subcargo).trim().toUpperCase();
    }
    const c = String(servidor.cargo || "");
    if (c.includes("—")) return c.split("—")[1].trim().toUpperCase();
    if (c.includes("-")) return c.split("-")[1].trim().toUpperCase();
    return "";
  }, [servidor.subcargo, servidor.cargo]);

  // Determina os rótulos de Turno Esquerdo (1ª coluna) e Turno Direito (2ª coluna):
  // - Atuação em apenas 1 turno (ex: 20h, 30h, 12x36 ou turno único): sempre na 1ª coluna, 2ª coluna vazia.
  // - Atuação em 2 turnos (40h): ordem cronológica (Matutino+Vespertino, Matutino+Noturno, Vespertino+Noturno).
  const turnosCabecalho = useMemo(
    () => resolverTurnosFolhaSEEDF(servidor),
    [servidor]
  );

  // Filtra ocorrências do servidor que intersectam o mês de referência
  const inicioMesISO = `${anoStr}-${String(mesNum).padStart(2, "0")}-01`;
  const fimMesISO = `${anoStr}-${String(mesNum).padStart(2, "0")}-${String(
    ultimoDiaMes
  ).padStart(2, "0")}`;

  const ocorrenciasDoMes = useMemo(() => {
    return ocorrencias
      .filter((o) => {
        if (o.servidor_id !== servidor.id) return false;
        if (o.status === "cancelado") return false;
        const ini = String(o.data_inicio || "");
        const fim = String(o.data_fim || o.data_inicio || "");
        return ini <= fimMesISO && fim >= inicioMesISO;
      })
      .sort((a, b) =>
        String(a.data_inicio || "").localeCompare(String(b.data_inicio || ""))
      );
  }, [ocorrencias, servidor.id, inicioMesISO, fimMesISO]);

  // Constrói o mapa exatamente com os dias reais do mês de referência (28/29 em Fev, 30 em Abr/Jun/Set/Nov, 31 nos demais)
  const linhasDias = useMemo(() => {
    const diasCpipSet = new Set(
      isSeedf && Array.isArray(servidor.cpip_dias)
        ? servidor.cpip_dias.map(Number).filter((n) => n >= 1 && n <= 5)
        : []
    );
    const turnosCpipPorDia =
      servidor.cpip_turnos_por_dia &&
      typeof servidor.cpip_turnos_por_dia === "object"
        ? servidor.cpip_turnos_por_dia
        : {};
    const turnoCpipPadrao = servidor.cpip_turno || "Vespertino";

    const lista = [];
    for (let d = 1; d <= ultimoDiaMes; d++) {
      const diaStr = String(d).padStart(2, "0");
      const dataISO = `${anoStr}-${String(mesNum).padStart(2, "0")}-${diaStr}`;
      const diaExisteNoMes = true;

      let isFimDeSemana = false;
      let dow = -1;
      if (diaExisteNoMes) {
        const dtObj = new Date(anoNum, mesNum - 1, d, 12, 0, 0);
        dow = dtObj.getDay();
        isFimDeSemana = dow === 0 || dow === 6;
      }

      // Verifica todas as ocorrências ativas cobrindo este dia
      const occsDoDia = diaExisteNoMes
        ? ocorrenciasDoMes.filter((o) => {
            const ini = String(o.data_inicio || "");
            const fim = String(o.data_fim || o.data_inicio || "");
            return dataISO >= ini && dataISO <= fim;
          })
        : [];
      const occDia = occsDoDia[0] || null;

      // Verifica se há registro no ponto diário
      const regPonto = diaExisteNoMes
        ? pontoDiario?.[dataISO]?.[servidor.id]
        : null;

      const infoPontoFallback =
        occsDoDia.length === 0 &&
        regPonto &&
        regPonto.status &&
        regPonto.status !== "presente" &&
        regPonto.status !== "pendente"
          ? mapearOcorrenciaParaFolhaSEEDF({
              tipo: regPonto.status === "falta" ? "ausencia" : regPonto.status,
              subtipo: regPonto.observacao || regPonto.status.toUpperCase(),
              motivo: regPonto.observacao || "",
            })
          : null;

      const sombreado = !diaExisteNoMes || isFimDeSemana;

      let assinaturaEsq = "";
      let entradaEsq = "";
      let saidaEsq = "";
      let assinaturaDir = "";
      let entradaDir = "";
      let saidaDir = "";

      if (!diaExisteNoMes) {
        assinaturaEsq = "------------";
        entradaEsq = "------";
        saidaEsq = "------";
        if (!turnosCabecalho.unicoTurno) {
          assinaturaDir = "------------";
          entradaDir = "------";
          saidaDir = "------";
        }
      } else {
        // 1) Em dias úteis, aplica horários (se ativado) e CPIP na coluna correspondente
        if (!isFimDeSemana) {
          if (preencherHorariosPonto && regPonto) {
            entradaEsq = regPonto.entrada || "";
            saidaEsq = regPonto.saida || "";
            if (!turnosCabecalho.unicoTurno) {
              entradaDir = regPonto.entrada_t2 || regPonto.entrada_2 || "";
              saidaDir = regPonto.saida_t2 || regPonto.saida_2 || "";
            }
          }

          if (diasCpipSet.has(dow)) {
            if (turnosCabecalho.unicoTurno) {
              assinaturaEsq = "--- CPIP ---";
              entradaEsq = "------------";
              saidaEsq = "------------";
            } else {
              const turnoAlvo = String(
                turnosCpipPorDia[dow] ||
                  turnoCpipPadrao ||
                  turnosCabecalho.dir ||
                  "Vespertino"
              )
                .trim()
                .toLowerCase();
              const esqNorm = String(turnosCabecalho.esq || "Matutino")
                .trim()
                .toLowerCase();

              if (turnoAlvo === esqNorm) {
                assinaturaEsq = "--- CPIP ---";
                entradaEsq = "------------";
                saidaEsq = "------------";
              } else {
                assinaturaDir = "--- CPIP ---";
                entradaDir = "------------";
                saidaDir = "------------";
              }
            }
          }
        }

        // 2) Fallback do ponto diário (quando não há registro formal em ocorrencias)
        if (infoPontoFallback && infoPontoFallback.textoAssinatura) {
          assinaturaEsq = infoPontoFallback.textoAssinatura;
          entradaEsq = "------------";
          saidaEsq = "------------";
          if (!turnosCabecalho.unicoTurno) {
            assinaturaDir = infoPontoFallback.textoAssinatura;
            entradaDir = "------------";
            saidaDir = "------------";
          }
        }

        // 3) Ocorrências formais do dia:
        // - Servidor de 20h / turno único: SEMPRE apenas na 1ª coluna (2ª coluna vazia).
        // - Servidor de 40h (2 turnos):
        //   * Regra geral: imprime nas 2 colunas.
        //   * Exceção legal (Abono Bimestral Lei 449/1993 e Atestado Comparecimento Servidor):
        //     imprime exclusivamente na coluna do turno informado no lançamento.
        if (occsDoDia.length > 0) {
          const esqNorm = String(turnosCabecalho.esq || "Matutino")
            .trim()
            .toLowerCase();
          const dirNorm = String(turnosCabecalho.dir || "Vespertino")
            .trim()
            .toLowerCase();

          occsDoDia.forEach((occItem) => {
            const infoOcc = mapearOcorrenciaParaFolhaSEEDF(occItem);
            if (!infoOcc || !infoOcc.textoAssinatura) return;

            if (turnosCabecalho.unicoTurno) {
              assinaturaEsq = infoOcc.textoAssinatura;
              entradaEsq = "------------";
              saidaEsq = "------------";
              return;
            }

            if (isLancamentoPorTurnoUnicoLei(occItem.subtipo)) {
              const turnoLancado = String(occItem.turno_ocorrencia || "")
                .trim()
                .toLowerCase();
              if (turnoLancado && turnoLancado === dirNorm) {
                assinaturaDir = infoOcc.textoAssinatura;
                entradaDir = "------------";
                saidaDir = "------------";
              } else if (turnoLancado && turnoLancado === esqNorm) {
                assinaturaEsq = infoOcc.textoAssinatura;
                entradaEsq = "------------";
                saidaEsq = "------------";
              } else {
                // Caso legado sem turno gravado: aplica apenas na 1ª coluna (respeitando limite legal de 1 turno)
                assinaturaEsq = infoOcc.textoAssinatura;
                entradaEsq = "------------";
                saidaEsq = "------------";
              }
            } else {
              // Regra geral para 40h (2 turnos): preenche ambas as colunas
              assinaturaEsq = infoOcc.textoAssinatura;
              entradaEsq = "------------";
              saidaEsq = "------------";
              assinaturaDir = infoOcc.textoAssinatura;
              entradaDir = "------------";
              saidaDir = "------------";
            }
          });
        }
      }

      lista.push({
        dia: diaStr,
        dataISO,
        diaExisteNoMes,
        isFimDeSemana,
        sombreado,
        occDia,
        assinaturaEsq,
        entradaEsq,
        saidaEsq,
        assinaturaDir,
        entradaDir,
        saidaDir,
      });
    }
    return lista;
  }, [
    anoStr,
    mesNum,
    ultimoDiaMes,
    anoNum,
    ocorrenciasDoMes,
    pontoDiario,
    servidor.id,
    servidor.cpip_dias,
    servidor.cpip_turno,
    servidor.cpip_turnos_por_dia,
    turnosCabecalho,
    preencherHorariosPonto,
  ]);

  // Constrói as 6 linhas de quadrículas do RESUMO DA FREQUÊNCIA (Pág. 2 — Efetivo)
  const linhasResumoSigep = useMemo(() => {
    const comCodigoSigep = ocorrenciasDoMes.filter((occ) =>
      Boolean(mapearOcorrenciaParaFolhaSEEDF(occ)?.codigoSigep)
    );
    const preenchidas = comCodigoSigep.slice(0, 6).map((occ) => {
      const m = mapearOcorrenciaParaFolhaSEEDF(occ);
      const cod = String(m.codigoSigep).padStart(5, "0").slice(0, 5);
      let cargaDigito = !turnosCabecalho.unicoTurno && isJornadaDupla ? "3" : "1";
      if (!turnosCabecalho.unicoTurno && isLancamentoPorTurnoUnicoLei(occ.subtipo)) {
        const tOcc = String(occ.turno_ocorrencia || "").trim().toLowerCase();
        const dirNorm = String(turnosCabecalho.dir || "Vespertino").trim().toLowerCase();
        cargaDigito = tOcc && tOcc === dirNorm ? "2" : "1";
      }
      const iniBruto = String(occ.data_inicio || inicioMesISO);
      const fimBruto = String(occ.data_fim || occ.data_inicio || iniBruto);
      const iniEfetivo = iniBruto < inicioMesISO ? inicioMesISO : iniBruto;
      const fimEfetivo = fimBruto > fimMesISO ? fimMesISO : fimBruto;
      const iniDiaNum = Number(iniEfetivo.slice(8, 10)) || 1;
      const fimDiaNum = Math.min(
        ultimoDiaMes,
        Number(fimEfetivo.slice(8, 10)) || iniDiaNum
      );
      const diasNoMes = Math.max(1, fimDiaNum - iniDiaNum + 1);
      const qtdDias = String(diasNoMes).padStart(5, "0").slice(-5);
      const iniDia = String(iniDiaNum).padStart(2, "0");
      const fimDia = String(fimDiaNum).padStart(2, "0");

      return {
        oper: ["I"],
        codigo: cod.split(""),
        carga: [cargaDigito],
        meses: ["0", "1"],
        horasDias: qtdDias.split(""),
        diaInicio: iniDia.padStart(2, "0").split(""),
        diaFim: fimDia.padStart(2, "0").split(""),
      };
    });

    while (preenchidas.length < 6) {
      preenchidas.push({
        oper: [""],
        codigo: ["", "", "", "", ""],
        carga: [""],
        meses: ["", ""],
        horasDias: ["", "", "", "", ""],
        diaInicio: ["", ""],
        diaFim: ["", ""],
      });
    }
    return preenchidas;
  }, [
    ocorrenciasDoMes,
    isJornadaDupla,
    turnosCabecalho,
    inicioMesISO,
    fimMesISO,
    ultimoDiaMes,
  ]);

  // Filtra as Mensagens em Lote aplicáveis a este servidor e a este mês de referência
  const mensagensLoteAplicaveis = useMemo(() => {
    const lista = Array.isArray(dadosUnidade.mensagensEmLote)
      ? dadosUnidade.mensagensEmLote
      : [];
    return lista.filter((m) => {
      if (!m || m.ativo === false) return false;
      if (!String(m.texto || "").trim()) return false;
      if (m.mes_referencia && m.mes_referencia !== mesReferencia) return false;

      const pub = m.publico_alvo || "todos";
      if (pub === "todos") return true;
      if (pub === "professores") return servidor.categoria === "professor";
      if (pub === "efetivos") {
        return servidor.vinculo === "efetivo" || servidor.vinculo === "readaptado";
      }
      if (pub === "temporarios") {
        return String(servidor.vinculo || "").toLowerCase().includes("tempor");
      }
      if (pub === "apoio_adm") {
        return [
          "direcao",
          "pedagogico",
          "administrativo",
          "apoio",
          "terceirizado",
          "disciplinar",
        ].includes(servidor.categoria);
      }
      if (pub === "custom") {
        return (
          Array.isArray(m.servidores_ids) &&
          m.servidores_ids.includes(servidor.id)
        );
      }
      return true;
    });
  }, [dadosUnidade.mensagensEmLote, mesReferencia, servidor]);

  // Texto consolidado de Observações (listando ocorrências do mês + mensagens em lote + observação manual)
  const textoObservacoesConsolidado = useMemo(() => {
    const partes = [];
    const textosUnicos = new Set();
    const adicionarParte = (txt) => {
      const limpo = String(txt || "").trim();
      if (!limpo || textosUnicos.has(limpo)) return;
      textosUnicos.add(limpo);
      partes.push(limpo);
    };

    // Somente renderiza no quadro "Observações:" da Folha PDF quando o usuário preencheu o campo opcional de Justificativa/Observações
    ocorrenciasDoMes.forEach((o) => {
      const motivoLimpo = String(o.motivo || "").trim();
      if (!motivoLimpo || /^[.\-_—/]+$/.test(motivoLimpo)) return;

      if (/\b\d{1,2}\/\d{1,2}\b/.test(motivoLimpo)) {
        adicionarParte(motivoLimpo);
        return;
      }

      const dIni = String(o.data_inicio || "").slice(8, 10);
      const dFim = String(o.data_fim || o.data_inicio || "").slice(8, 10);
      const per =
        dIni === dFim
          ? `Dia ${dIni}/${String(mesNum).padStart(2, "0")}`
          : `Dias ${dIni} a ${dFim}/${String(mesNum).padStart(2, "0")}`;
      adicionarParte(`${per}: ${motivoLimpo}`);
    });

    mensagensLoteAplicaveis
      .filter((m) => !m.destino || m.destino === "observacoes" || m.destino === "ambos")
      .forEach((m) => adicionarParte(m.texto));

    if (dadosUnidade.observacaoPadraoFolha) {
      adicionarParte(dadosUnidade.observacaoPadraoFolha);
    }
    if (observacaoManual) {
      adicionarParte(observacaoManual);
    }
    return partes.join("  |  ");
  }, [
    ocorrenciasDoMes,
    mesNum,
    observacaoManual,
    dadosUnidade.observacaoPadraoFolha,
    mensagensLoteAplicaveis,
    turnosCabecalho,
  ]);

  // Texto do Quadro MENSAGEM no Verso da Folha (PASSO 22 — Item 4 + Mensagens em Lote)
  const textoMensagemVerso = useMemo(() => {
    const partes = [];
    const vistos = new Set();
    const add = (t) => {
      const limpo = String(t || "").trim();
      if (!limpo || vistos.has(limpo)) return;
      vistos.add(limpo);
      partes.push(limpo);
    };

    mensagensLoteAplicaveis
      .filter((m) => m.destino === "mensagem_verso" || m.destino === "ambos")
      .forEach((m) => add(m.texto));

    if (dadosUnidade.mensagemQuadroVerso) {
      add(dadosUnidade.mensagemQuadroVerso);
    }
    return partes.join("  |  ");
  }, [mensagensLoteAplicaveis, dadosUnidade.mensagemQuadroVerso]);

  return (
    <div
      className="folha-seedf-wrapper space-y-8 print:space-y-0"
      style={{
        fontFamily: "Arial, Helvetica, sans-serif",
        color: "#000000",
      }}
    >
      {/* ══════════════════════════════════════════════════════════════════════
          PÁGINA 1 — FRENTE DA FOLHA DE FREQUÊNCIA (EFETIVO OU TEMPORÁRIO)
         ══════════════════════════════════════════════════════════════════════ */}
      <div
        className="folha-seedf-page bg-white mx-auto shadow-md print:shadow-none"
        style={{
          width: "210mm",
          height: "296mm",
          maxHeight: "296mm",
          padding: "7mm 9mm",
          boxSizing: "border-box",
          pageBreakAfter: "always",
          breakAfter: "page",
          overflow: "hidden",
        }}
      >
        {/* ── CABEÇALHO MODELO 1: SERVIDOR EFETIVO (EmitirFolha.pdf) ──
            Dividido em DOIS blocos separados por micro-espaço, seguidos de
            micro-espaço antes da Tabela de Assinaturas (fiel ao PDF da SEEDF) */}
        {!isTemporario ? (
          <>
            {/* BLOCO 1 DO CABEÇALHO: Brasão Oficial GDF + Secretaria + Folha de Frequência / Referência */}
            <div
              style={{
                width: "100%",
                border: "1px solid #000",
                boxSizing: "border-box",
              }}
            >
              {/* Parte Superior: Brasão à esquerda + Título Centralizado + 2º Brasão opcional à direita */}
              <div
                style={{
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minHeight: "54px",
                  padding: "3px 10px",
                  borderBottom: "1px solid #000",
                  boxSizing: "border-box",
                }}
              >
                {srcLogoEsquerda && (
                  <img
                    src={srcLogoEsquerda}
                    alt="Brasão / Logo Institucional"
                    style={{
                      position: "absolute",
                      left: "14px",
                      top: "3px",
                      width: "46px",
                      height: "48px",
                      objectFit: "contain",
                    }}
                  />
                )}
                <div style={{ textAlign: "center" }}>
                  <div
                    style={{
                      fontSize: "19.5px",
                      fontWeight: 400,
                      letterSpacing: "0.3px",
                      lineHeight: 1.15,
                    }}
                  >
                    {orgaoTitulo}
                  </div>
                  {cnpjOrgao && (
                    <div style={{ fontSize: "11px", marginTop: "3px" }}>
                      CNPJ: {cnpjOrgao}
                    </div>
                  )}
                </div>
                {srcLogoDireita && (
                  <img
                    src={srcLogoDireita}
                    alt="2º Brasão / Logo da Escola"
                    style={{
                      position: "absolute",
                      right: "14px",
                      top: "3px",
                      width: "46px",
                      height: "48px",
                      objectFit: "contain",
                    }}
                  />
                )}
              </div>

              {/* Parte Inferior do Bloco 1: Folha de Frequência | REFERÊNCIA */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "2px 6px",
                  boxSizing: "border-box",
                }}
              >
                <div style={{ fontSize: "15.5px", fontWeight: 400 }}>
                  {isSeedf
                    ? "Folha de Frequência"
                    : "Folha Individual de Frequência e Ponto (CLT)"}
                </div>
                <div style={{ fontSize: "11.5px", paddingRight: "28px" }}>
                  <span>REFERÊNCIA:</span>
                  <span style={{ marginLeft: "14px", fontWeight: 400 }}>
                    {referenciaFormatada}
                  </span>
                </div>
              </div>
            </div>

            {/* MICRO-ESPAÇO (4px) + BLOCO 2: Dados da Escola e Dados do Servidor / Colaborador */}
            <div
              style={{
                width: "100%",
                border: "1px solid #000",
                marginTop: "4px",
                boxSizing: "border-box",
              }}
            >
              {/* Sub-bloco Escola */}
              <div
                style={{
                  padding: "4px 6px",
                  borderBottom: "1px solid #000",
                  fontSize: "11px",
                  lineHeight: 1.5,
                  boxSizing: "border-box",
                }}
              >
                {isSeedf ? (
                  <>
                    <div>
                      <span style={{ display: "inline-block", width: "42px" }}>
                        UA:
                      </span>
                      <span style={{ display: "inline-block", width: "46px" }}>
                        {uaCodigo}
                      </span>
                      <span>{creNome}</span>
                    </div>
                    {lotacaoPersonalizada && (
                      <div>
                        <span style={{ display: "inline-block", width: "70px" }}>
                          Lotação:
                        </span>
                        <span style={{ display: "inline-block", width: "120px" }}>
                          {lotacaoPersonalizada.codigo}
                        </span>
                        <span>{lotacaoPersonalizada.nome}</span>
                      </div>
                    )}
                    <div>
                      <span style={{ display: "inline-block", width: "70px" }}>
                        Exercício:
                      </span>
                      <span style={{ display: "inline-block", width: "120px" }}>
                        {codEstabelecimento}
                      </span>
                      <span>{nomeEstabelecimento}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: "12px",
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: 700 }}>
                          Unidade Escolar:
                        </span>{" "}
                        <span>{nomeEstabelecimento}</span>
                      </div>
                      {codEstabelecimento && (
                        <div>
                          <span style={{ fontWeight: 700 }}>Código INEP:</span>{" "}
                          <span>{codEstabelecimento}</span>
                        </div>
                      )}
                    </div>
                    {servidor.setor && (
                      <div>
                        <span style={{ fontWeight: 700 }}>
                          Setor / Departamento:
                        </span>{" "}
                        <span>{String(servidor.setor).toUpperCase()}</span>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Sub-bloco Servidor: Matrícula, Nome, Cargo/Especialidade, C.H. e Função */}
              <div
                style={{
                  padding: "4px 6px",
                  fontSize: "11px",
                  lineHeight: 1.55,
                  boxSizing: "border-box",
                }}
              >
                <div>
                  <span>Matrícula:</span>
                  <span
                    style={{
                      marginLeft: "12px",
                      display: "inline-block",
                      width: "92px",
                    }}
                  >
                    {matriculaOficial}
                  </span>
                  <span>Nome: &nbsp;{nomeServidorUpper}</span>
                </div>
                <div
                  style={{ display: "flex", justifyContent: "space-between" }}
                >
                  <div>
                    <span>Cargo/Especialidade: </span>
                    <span>{cargoBase}</span>
                  </div>
                  <div style={{ paddingRight: "48px" }}>
                    <span>C.H. &nbsp;{chNumero}</span>
                  </div>
                </div>
                <div>
                  <span style={{ display: "inline-block", width: "68px" }}>
                    Função:
                  </span>
                  <span>{funcaoGratificadaServidor}</span>
                </div>
              </div>
            </div>
          </>
        ) : (
          /* ── CABEÇALHO MODELO 2: CONTRATO TEMPORÁRIO (EmitirFolha_contrato.pdf) ── */
          <>
            {/* Bloco 1 Independente: Brasão à esquerda + Títulos + 2º Brasão opcional à direita */}
            <div
              style={{
                width: "100%",
                border: "1px solid #000",
                position: "relative",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: "62px",
                padding: "4px 10px",
                boxSizing: "border-box",
              }}
            >
              {srcLogoEsquerda && (
                <img
                  src={srcLogoEsquerda}
                  alt="Brasão / Logo Institucional"
                  style={{
                    position: "absolute",
                    left: "16px",
                    top: "3px",
                    width: "54px",
                    height: "54px",
                    objectFit: "contain",
                  }}
                />
              )}
              <div style={{ textAlign: "center", lineHeight: 1.25 }}>
                <div style={{ fontSize: "14.5px" }}>{orgaoTitulo}</div>
                <div style={{ fontSize: "14.5px" }}>{creNome}</div>
                <div style={{ fontSize: "15px" }}>
                  FOLHA DE FREQUÊNCIA - CONTRATO TEMPORÁRIO
                </div>
              </div>
              {srcLogoDireita && (
                <img
                  src={srcLogoDireita}
                  alt="2º Brasão / Logo da Escola"
                  style={{
                    position: "absolute",
                    right: "16px",
                    top: "3px",
                    width: "54px",
                    height: "54px",
                    objectFit: "contain",
                  }}
                />
              )}
            </div>

            {/* Micro-espaço (3px) + Bloco 2: Estabelecimento, Servidor e Cargo/Disciplina */}
            <div
              style={{
                width: "100%",
                marginTop: "3px",
                borderTop: "1px solid #000",
                borderLeft: "1px solid #000",
                borderRight: "1px solid #000",
                borderBottom: "none",
                boxSizing: "border-box",
              }}
            >
              {/* Faixa 2: Código do Estabelecimento | Nome do Estabelecimento | Referência */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "20% 58% 22%",
                  borderBottom: "1px solid #000",
                  fontSize: "10px",
                  boxSizing: "border-box",
                }}
              >
                <div
                  style={{ padding: "3px 6px", borderRight: "1px solid #000" }}
                >
                  <div style={{ fontSize: "9.5px" }}>
                    Código do Estabelecimento
                  </div>
                  <div style={{ fontSize: "11px", marginTop: "3px" }}>
                    {codEstabelecimento}
                  </div>
                </div>
                <div
                  style={{ padding: "3px 6px", borderRight: "1px solid #000" }}
                >
                  <div style={{ fontSize: "9.5px" }}>
                    Nome do Estabelecimento
                  </div>
                  <div
                    style={{
                      fontSize: "11px",
                      marginTop: "3px",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {nomeEstabelecimento}
                  </div>
                </div>
                <div style={{ padding: "3px 6px" }}>
                  <div style={{ fontSize: "9.5px" }}>Referência</div>
                  <div style={{ fontSize: "11px", marginTop: "3px" }}>
                    {referenciaFormatada}
                  </div>
                </div>
              </div>

              {/* Faixa 3: Matrícula/Inscrição | Nome */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "20% 80%",
                  borderBottom: "1px solid #000",
                  fontSize: "10px",
                  boxSizing: "border-box",
                }}
              >
                <div
                  style={{ padding: "3px 6px", borderRight: "1px solid #000" }}
                >
                  <div style={{ fontSize: "9.5px" }}>Matrícula/Inscrição</div>
                  <div style={{ fontSize: "11px", marginTop: "3px" }}>
                    {matriculaOficial}
                  </div>
                </div>
                <div style={{ padding: "3px 6px" }}>
                  <div style={{ fontSize: "9.5px" }}>Nome</div>
                  <div style={{ fontSize: "11px", marginTop: "3px" }}>
                    {nomeServidorUpper}
                  </div>
                </div>
              </div>

              {/* Faixa 4: CARGO, DISCIPLINA e LOTAÇÃO (quando personalizada) */}
              <div
                style={{
                  padding: "4px 6px",
                  fontSize: "10.5px",
                  lineHeight: 1.5,
                  boxSizing: "border-box",
                }}
              >
                <div>CARGO: &nbsp;&nbsp;&nbsp;{cargoBase}</div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                  }}
                >
                  <span>DISCIPLINA: &nbsp;{disciplinaExtr}</span>
                  {lotacaoPersonalizada && (
                    <span>
                      LOTAÇÃO: &nbsp;
                      {lotacaoPersonalizada.codigo
                        ? `${lotacaoPersonalizada.codigo} - `
                        : ""}
                      {lotacaoPersonalizada.nome}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* ── TABELA PRINCIPAL DOS 31 DIAS (100% ALINHADA HORIZONTALMENTE) ── */}
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            marginTop: isTemporario ? "0px" : "5px",
            border: "1px solid #000",
            tableLayout: "fixed",
            boxSizing: "border-box",
          }}
        >
          <colgroup>
            <col style={{ width: "4%" }} />
            <col style={{ width: "28%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "28%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "10%" }} />
          </colgroup>
          <thead>
            {/* Linha 1: TURNO: Matutino | TURNO: Vespertino */}
            <tr style={{ height: "21px" }}>
              <th
                style={{
                  border: "1px solid #000",
                  padding: "2px",
                }}
              />
              <th
                colSpan={3}
                style={{
                  border: "1px solid #000",
                  textAlign: "left",
                  padding: "2px 10px",
                  fontWeight: 400,
                  fontSize: "11.5px",
                }}
              >
                <span style={{ fontSize: "13px" }}>T</span>
                <span style={{ fontSize: "9.5px", letterSpacing: "0.5px" }}>
                  URNO:{" "}
                </span>
                <span style={{ fontSize: "12px" }}>{turnosCabecalho.esq}</span>
              </th>
              <th
                colSpan={3}
                style={{
                  border: "1px solid #000",
                  textAlign: "left",
                  padding: "2px 10px",
                  fontWeight: 400,
                  fontSize: "11.5px",
                }}
              >
                <span style={{ fontSize: "13px" }}>T</span>
                <span style={{ fontSize: "9.5px", letterSpacing: "0.5px" }}>
                  URNO:{" "}
                </span>
                <span style={{ fontSize: "12px" }}>{turnosCabecalho.dir}</span>
              </th>
            </tr>

            {/* Linha 2: Dia | Assinatura do Servidor | Entrada | Saída ... */}
            <tr style={{ height: "20px", fontSize: "10px" }}>
              <th
                style={{
                  border: "1px solid #000",
                  fontWeight: 400,
                  textAlign: "center",
                }}
              >
                Dia
              </th>
              <th
                style={{
                  border: "1px solid #000",
                  fontWeight: 400,
                  textAlign: "left",
                  paddingLeft: "14px",
                }}
              >
                Assinatura do Servidor
              </th>
              <th
                style={{
                  border: "1px solid #000",
                  fontWeight: 400,
                  textAlign: "center",
                }}
              >
                Entrada
              </th>
              <th
                style={{
                  border: "1px solid #000",
                  fontWeight: 400,
                  textAlign: "center",
                }}
              >
                Saída
              </th>
              <th
                style={{
                  border: "1px solid #000",
                  fontWeight: 400,
                  textAlign: "left",
                  paddingLeft: "14px",
                }}
              >
                Assinatura do Servidor
              </th>
              <th
                style={{
                  border: "1px solid #000",
                  fontWeight: 400,
                  textAlign: "center",
                }}
              >
                Entrada
              </th>
              <th
                style={{
                  border: "1px solid #000",
                  fontWeight: 400,
                  textAlign: "center",
                }}
              >
                Saída
              </th>
            </tr>
          </thead>

          <tbody>
            {linhasDias.map((row) => {
              const bgCell = row.sombreado ? "#bfbfbf" : "#ffffff";
              return (
                <tr
                  key={row.dia}
                  onClick={() => {
                    if (onClicarDia && row.diaExisteNoMes) {
                      onClicarDia(row.dataISO, row.occDia);
                    }
                  }}
                  title={
                    row.diaExisteNoMes && onClicarDia
                      ? `Clique para lançar ou editar ocorrência no dia ${row.dia}/${String(
                          mesNum
                        ).padStart(2, "0")}`
                      : undefined
                  }
                  className={
                    row.diaExisteNoMes && onClicarDia
                      ? "cursor-pointer hover:brightness-95 transition"
                      : ""
                  }
                  style={{
                    height: isTemporario ? "20.3px" : "19.8px",
                    backgroundColor: bgCell,
                    WebkitPrintColorAdjust: "exact",
                    printColorAdjust: "exact",
                    fontSize: "10px",
                  }}
                >
                  <td
                    style={{
                      border: "1px solid #000",
                      textAlign: "center",
                      fontSize: "10px",
                    }}
                  >
                    {row.dia}
                  </td>
                  <td
                    style={{
                      border: "1px solid #000",
                      textAlign: "center",
                      fontSize: "9.5px",
                      letterSpacing: "0.3px",
                    }}
                  >
                    {row.assinaturaEsq}
                  </td>
                  <td
                    style={{
                      border: "1px solid #000",
                      textAlign: "center",
                      fontSize: "9.5px",
                    }}
                  >
                    {row.entradaEsq}
                  </td>
                  <td
                    style={{
                      border: "1px solid #000",
                      textAlign: "center",
                      fontSize: "9.5px",
                    }}
                  >
                    {row.saidaEsq}
                  </td>
                  <td
                    style={{
                      border: "1px solid #000",
                      textAlign: "center",
                      fontSize: "9.5px",
                      letterSpacing: "0.3px",
                    }}
                  >
                    {row.assinaturaDir}
                  </td>
                  <td
                    style={{
                      border: "1px solid #000",
                      textAlign: "center",
                      fontSize: "9.5px",
                    }}
                  >
                    {row.entradaDir}
                  </td>
                  <td
                    style={{
                      border: "1px solid #000",
                      textAlign: "center",
                      fontSize: "9.5px",
                    }}
                  >
                    {row.saidaDir}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* ── RODAPÉ DA PÁGINA 1 (100% DA LARGURA DA TABELA) ── */}
        {!isTemporario ? (
          /* Efetivo: Caixa de Observações na Página 1 (100% alinhada com a tabela) */
          <div
            style={{
              width: "100%",
              border: "1px solid #000",
              marginTop: "5px",
              minHeight: lotacaoPersonalizada ? "70px" : "86px",
              padding: "5px 8px",
              fontSize: "11px",
              boxSizing: "border-box",
            }}
          >
            <div>Observações:</div>
            {textoObservacoesConsolidado && (
              <div
                style={{
                  fontSize: "9.5px",
                  marginTop: "4px",
                  lineHeight: 1.35,
                }}
              >
                {textoObservacoesConsolidado}
              </div>
            )}
          </div>
        ) : (
          /* Contrato Temporário (EmitirFolha_contrato.pdf): APENAS a Tabela OCORRÊNCIA | CARGA I | CARGA II na Página 1 */
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              marginTop: "16px",
              border: "1px solid #000",
              fontSize: "10.5px",
              boxSizing: "border-box",
            }}
          >
            <thead>
              <tr style={{ height: "20.5px" }}>
                <th
                  style={{
                    border: "1px solid #000",
                    fontWeight: 400,
                    width: "30%",
                    textAlign: "center",
                  }}
                >
                  OCORRÊNCIA
                </th>
                <th
                  style={{
                    border: "1px solid #000",
                    fontWeight: 400,
                    width: "36%",
                    textAlign: "center",
                  }}
                >
                  CARGA I (N° DE HORAS)
                </th>
                <th
                  style={{
                    border: "1px solid #000",
                    fontWeight: 400,
                    width: "34%",
                    textAlign: "center",
                  }}
                >
                  CARGA II (N° DE HORAS)
                </th>
              </tr>
            </thead>
            <tbody>
              {[0, 1, 2, 3].map((idx) => {
                const occ = ocorrenciasDoMes[idx];
                const m = occ ? mapearOcorrenciaParaFolhaSEEDF(occ) : null;
                return (
                  <tr key={idx} style={{ height: "20.5px" }}>
                    <td
                      style={{
                        border: "1px solid #000",
                        padding: "2px 6px",
                        fontSize: "9.5px",
                        textAlign: "left",
                      }}
                    >
                      {m ? m.descricaoCurta : ""}
                    </td>
                    <td
                      style={{
                        border: "1px solid #000",
                        textAlign: "center",
                        fontSize: "9.5px",
                      }}
                    >
                      {occ ? `${occ.dias || 1} dia(s)` : ""}
                    </td>
                    <td
                      style={{
                        border: "1px solid #000",
                        textAlign: "center",
                        fontSize: "9.5px",
                      }}
                    >
                      {occ && isJornadaDupla ? `${occ.dias || 1} dia(s)` : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          PÁGINA 2 — VERSO DA FOLHA DE FREQUÊNCIA (RESUMO / ASSINATURAS)
         ══════════════════════════════════════════════════════════════════════ */}
      <div
        className="folha-seedf-page bg-white mx-auto shadow-md print:shadow-none"
        style={{
          width: "210mm",
          height: "296mm",
          maxHeight: "296mm",
          padding: "7mm 9mm",
          boxSizing: "border-box",
          pageBreakAfter: quebrarPaginaNoFinal ? "always" : "auto",
          breakAfter: quebrarPaginaNoFinal ? "page" : "auto",
          overflow: "hidden",
        }}
      >
        {/* Cabeçalho Compacto da Página 2 */}
        <div
          style={{
            width: "100%",
            display: "grid",
            gridTemplateColumns: isSeedf
              ? "98px 46px 46px 1fr"
              : "115px 135px 52px 1fr",
            border: "1px solid #000",
            fontSize: "11px",
            boxSizing: "border-box",
          }}
        >
          <div style={{ padding: "5px 6px", borderRight: "1px solid #000" }}>
            <div>
              <span style={{ fontSize: "12.5px" }}>M</span>
              <span style={{ fontSize: "9px", letterSpacing: "0.3px" }}>
                ATRÍCULA
              </span>
            </div>
            <div style={{ fontWeight: 700, marginTop: "4px", fontSize: "11px" }}>
              {matriculaOficial}
            </div>
          </div>
          <div
            style={{
              padding: "5px 4px",
              borderRight: "1px solid #000",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: isSeedf ? "12px" : "9.5px" }}>
              {isSeedf ? "UA" : "REGIME / VÍNCULO"}
            </div>
            <div style={{ marginTop: "4px", fontSize: isSeedf ? "11px" : "9.5px", fontWeight: isSeedf ? 400 : 700 }}>
              {isSeedf
                ? uaCodigo
                : getVinculoLabelMultiRede(servidor.vinculo, false).toUpperCase()}
            </div>
          </div>
          <div
            style={{
              padding: "5px 4px",
              borderRight: "1px solid #000",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: "12px" }}>CH</div>
            <div style={{ marginTop: "4px", fontSize: "11px" }}>{chNumero}</div>
          </div>
          <div style={{ padding: "5px 8px" }}>
            <div>
              <span style={{ fontSize: "12.5px" }}>L</span>
              <span style={{ fontSize: "9px", letterSpacing: "0.2px" }}>
                ocal de{" "}
              </span>
              <span style={{ fontSize: "12.5px" }}>E</span>
              <span style={{ fontSize: "9px", letterSpacing: "0.2px" }}>
                xercício
              </span>
            </div>
            <div style={{ marginTop: "4px", fontSize: "11.5px" }}>
              {nomeEstabelecimento}
            </div>
          </div>
        </div>

        {!isSeedf ? (
          /* ── PÁGINA 2 MODELO INSTITUCIONAL WHITE-LABEL (CLT / ESCOLA PARTICULAR): SEM SIGEP E SEM CÓDIGOS SEEDF ── */
          <div
            style={{
              width: "100%",
              border: "1px solid #000",
              marginTop: "12px",
              padding: "8px 10px",
              fontSize: "10.5px",
              boxSizing: "border-box",
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: "8px" }}>
              RESUMO DE OCORRÊNCIAS E AUSÊNCIAS JUSTIFICADAS NO MÊS
            </div>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                border: "1px solid #000",
                fontSize: "10px",
              }}
            >
              <thead>
                <tr style={{ height: "22px", backgroundColor: "#f8fafc" }}>
                  <th
                    style={{
                      border: "1px solid #000",
                      padding: "2px 6px",
                      textAlign: "left",
                      width: "24%",
                    }}
                  >
                    Período
                  </th>
                  <th
                    style={{
                      border: "1px solid #000",
                      padding: "2px 6px",
                      textAlign: "left",
                      width: "48%",
                    }}
                  >
                    Classificação / Evento Trabalhista
                  </th>
                  <th
                    style={{
                      border: "1px solid #000",
                      padding: "2px 6px",
                      textAlign: "center",
                      width: "14%",
                    }}
                  >
                    Dias
                  </th>
                  <th
                    style={{
                      border: "1px solid #000",
                      padding: "2px 6px",
                      textAlign: "left",
                      width: "14%",
                    }}
                  >
                    Comprovante
                  </th>
                </tr>
              </thead>
              <tbody>
                {[0, 1, 2, 3, 4, 5].map((idx) => {
                  const occ = ocorrenciasDoMes[idx];
                  const dI = occ ? String(occ.data_inicio || "").slice(8, 10) : "";
                  const dF = occ
                    ? String(occ.data_fim || occ.data_inicio || "").slice(8, 10)
                    : "";
                  const perStr = occ
                    ? dI === dF
                      ? `${dI}/${String(mesNum).padStart(2, "0")}/${anoNum}`
                      : `${dI} a ${dF}/${String(mesNum).padStart(2, "0")}`
                    : "";
                  return (
                    <tr key={idx} style={{ height: "22px" }}>
                      <td style={{ border: "1px solid #000", padding: "2px 6px" }}>
                        {perStr}
                      </td>
                      <td style={{ border: "1px solid #000", padding: "2px 6px" }}>
                        {occ ? occ.subtipo : ""}
                      </td>
                      <td
                        style={{
                          border: "1px solid #000",
                          padding: "2px 6px",
                          textAlign: "center",
                        }}
                      >
                        {occ ? `${occ.dias || 1}` : ""}
                      </td>
                      <td style={{ border: "1px solid #000", padding: "2px 6px" }}>
                        {occ?.documento_ref || ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div
              style={{
                border: "1px solid #000",
                marginTop: "12px",
                minHeight: "110px",
                padding: "6px 8px",
                fontSize: "10px",
              }}
            >
              <div style={{ fontWeight: 700 }}>
                Observações / Comunicados de Recursos Humanos:
              </div>
              {textoObservacoesConsolidado && (
                <div style={{ marginTop: "6px", lineHeight: 1.4 }}>
                  {textoObservacoesConsolidado}
                </div>
              )}
              {textoMensagemVerso && (
                <div
                  style={{
                    marginTop: "6px",
                    lineHeight: 1.35,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {textoMensagemVerso}
                </div>
              )}
            </div>
          </div>
        ) : !isTemporario ? (
          /* ── PÁGINA 2 MODELO EFETIVO: RESUMO DA FREQUÊNCIA + TABELA DE CÓDIGOS ── */
          <>
            {/* Quadro RESUMO DA FREQUÊNCIA (Quadrículas SIGEP perfeitamente alinhadas na horizontal) */}
            <div
              style={{
                width: "100%",
                borderLeft: "1px solid #000",
                borderRight: "1px solid #000",
                borderBottom: "1px solid #000",
                padding: "6px 10px 14px 10px",
                boxSizing: "border-box",
              }}
            >
              <div style={{ fontSize: "10.5px", marginBottom: "14px" }}>
                RESUMO DA FREQUÊNCIA
              </div>

              <div style={{ paddingLeft: "34px", paddingRight: "22px" }}>
                {/* Títulos das Colunas de Quadrículas */}
                <div
                  style={{
                    display: "flex",
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: "9.5px",
                    marginBottom: "5px",
                  }}
                >
                  <span style={{ width: "26px" }}>Oper.</span>
                  <span style={{ width: "95px" }}>Código</span>
                  <span style={{ width: "30px" }}>Carga</span>
                  <span style={{ width: "46px" }}>Nº meses</span>
                  <span style={{ width: "95px" }}>Nº de horas/dias</span>
                  <span style={{ width: "44px" }}>Dia início</span>
                  <span style={{ width: "44px" }}>Dia fim</span>
                </div>

                {/* 6 Fileiras Horizontais de Quadrículas */}
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "7px",
                  }}
                >
                  {linhasResumoSigep.map((ln, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                      }}
                    >
                      <QuadriculasSIGEP digitos={ln.oper} totalCaixas={1} />
                      <QuadriculasSIGEP digitos={ln.codigo} totalCaixas={5} />
                      <QuadriculasSIGEP digitos={ln.carga} totalCaixas={1} />
                      <QuadriculasSIGEP digitos={ln.meses} totalCaixas={2} />
                      <QuadriculasSIGEP
                        digitos={ln.horasDias}
                        totalCaixas={5}
                      />
                      <QuadriculasSIGEP
                        digitos={ln.diaInicio}
                        totalCaixas={2}
                      />
                      <QuadriculasSIGEP digitos={ln.diaFim} totalCaixas={2} />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Micro-espaço + Quadro LEGENDA e TABELA DE CÓDIGOS */}
            <div
              style={{
                width: "100%",
                border: "1px solid #000",
                marginTop: "6px",
                padding: "6px 8px 8px 8px",
                fontSize: "10px",
                boxSizing: "border-box",
              }}
            >
              <div style={{ fontSize: "9.5px", marginBottom: "6px" }}>
                LEGENDA:
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  paddingRight: "80px",
                  marginBottom: "6px",
                  fontSize: "10.5px",
                }}
              >
                <span>Oper. &nbsp;(operação)</span>
                <span>I &nbsp;- &nbsp;Inclusão</span>
                <span>A &nbsp;- &nbsp;Alteração</span>
                <span>E &nbsp;- &nbsp;Exclusão</span>
              </div>

              <div style={{ fontSize: "10px", marginBottom: "5px" }}>
                Tabela de Códigos
              </div>

              {/* Tabela Interna de Códigos */}
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  border: "1px solid #000",
                  fontSize: "9.5px",
                  boxSizing: "border-box",
                  textAlign: "left",
                }}
              >
                <thead>
                  <tr
                    style={{ height: "20px", borderBottom: "1px solid #000" }}
                  >
                    <th
                      style={{
                        borderRight: "1px solid #000",
                        width: "42px",
                        fontWeight: 400,
                        textAlign: "left",
                        paddingLeft: "4px",
                      }}
                    >
                      Código
                    </th>
                    <th
                      style={{
                        borderRight: "1px solid #000",
                        width: "44%",
                        fontWeight: 400,
                        textAlign: "left",
                        paddingLeft: "6px",
                      }}
                    >
                      Descrição
                    </th>
                    <th
                      style={{
                        borderRight: "1px solid #000",
                        width: "42px",
                        fontWeight: 400,
                        textAlign: "left",
                        paddingLeft: "4px",
                      }}
                    >
                      Código
                    </th>
                    <th
                      style={{
                        fontWeight: 400,
                        textAlign: "left",
                        paddingLeft: "8px",
                      }}
                    >
                      Descrição
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td
                      style={{
                        borderRight: "1px solid #000",
                        padding: "4px",
                        verticalAlign: "top",
                        lineHeight: 1.65,
                        textAlign: "left",
                      }}
                    >
                      <div>10264</div>
                      <div>10265</div>
                      <div>10270</div>
                      <div style={{ marginBottom: "9px" }}>10368</div>
                      <div style={{ marginBottom: "9px" }}>10384</div>
                      <div>10267</div>
                      <div>10268</div>
                      <div>10528</div>
                    </td>
                    <td
                      style={{
                        borderRight: "1px solid #000",
                        padding: "4px 6px",
                        verticalAlign: "top",
                        lineHeight: 1.38,
                        textAlign: "left",
                      }}
                    >
                      <div style={{ marginBottom: "3px" }}>
                        Gratificação por exercício Zona Rural - GAZR (CPMDF)
                      </div>
                      <div style={{ marginBottom: "3px" }}>
                        Gratificação de Atividade de Ensino Especial - GAEE
                      </div>
                      <div style={{ marginBottom: "3px" }}>
                        Gratificação de Atividade Pedagógica - GAPED
                      </div>
                      <div style={{ marginBottom: "3px" }}>
                        Gratificação de Atividade de Docência em Estabelecimento
                        de Ensino Diferenciado – GADEED
                      </div>
                      <div style={{ marginBottom: "3px" }}>
                        Gratificação de Atividade de Docência em Estabelecimento
                        de Restrição de Liberdade – GADERL
                      </div>
                      <div style={{ marginBottom: "3px" }}>
                        Gratificação de Atividade de Ensino Especial – GAEE
                        (CAE)
                      </div>
                      <div style={{ marginBottom: "3px" }}>
                        Gratificação de Atividade Zona Rural - GAZR (CAE)
                      </div>
                      <div>
                        Gratificação de Atividade de Suporte Educacional – GASE
                      </div>
                    </td>
                    <td
                      style={{
                        borderRight: "1px solid #000",
                        padding: "4px",
                        verticalAlign: "top",
                        lineHeight: 1.8,
                        textAlign: "left",
                      }}
                    >
                      <div>118</div>
                      <div>219</div>
                      <div>256</div>
                      <div>18077</div>
                      <div>40010</div>
                      <div>40034</div>
                      <div>40046</div>
                    </td>
                    <td
                      style={{
                        padding: "4px 6px",
                        verticalAlign: "top",
                        lineHeight: 1.8,
                        textAlign: "left",
                      }}
                    >
                      <div>Exame Preventivo, LC 840/2011, art. 62</div>
                      <div>Abono de ponto anual</div>
                      <div>TRE</div>
                      <div>Adicional Noturno</div>
                      <div>Falta</div>
                      <div>Falta paralisação</div>
                      <div>Horas não trabalhadas</div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  paddingRight: "90px",
                  marginTop: "6px",
                }}
              >
                <span>Carga:</span>
                <span>1 &nbsp;- &nbsp;Carga I</span>
                <span>2 &nbsp;- &nbsp;Carga II</span>
                <span>3 &nbsp;- &nbsp;Ambas as cargas</span>
              </div>
              <div style={{ marginTop: "4px" }}>
                <span style={{ display: "inline-block", width: "115px" }}>
                  Nº de meses:
                </span>
                <span>Previsão do período a ser incluído.</span>
              </div>
            </div>
          </>
        ) : (
          /* ── PÁGINA 2 MODELO CONTRATO TEMPORÁRIO: QUADRO DE OBSERVAÇÕES ── */
          <div
            style={{
              width: "100%",
              border: "1px solid #000",
              marginTop: "14px",
              minHeight: "104px",
              padding: "4px 8px",
              fontSize: "9.5px",
              boxSizing: "border-box",
            }}
          >
            <div>Observações:</div>
            {textoObservacoesConsolidado && (
              <div style={{ marginTop: "6px", lineHeight: 1.4 }}>
                {textoObservacoesConsolidado}
              </div>
            )}
            {textoMensagemVerso && (
              <div
                style={{
                  marginTop: textoObservacoesConsolidado ? "4px" : "6px",
                  lineHeight: 1.35,
                  whiteSpace: "pre-wrap",
                }}
              >
                {textoMensagemVerso}
              </div>
            )}
          </div>
        )}

        {/* ── QUADRO DE ASSINATURAS (3 CAIXAS LADO A LADO — NO VERSO / PÁGINA 2) ── */}
        <div
          style={{
            width: "100%",
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: isTemporario ? "8px" : "6px",
            marginTop: isTemporario ? "16px" : "6px",
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              border: "1px solid #000",
              height: isTemporario ? "98px" : "84px",
              padding: isTemporario ? "6px 10px" : "5px 8px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              fontSize: isTemporario ? "11px" : "10px",
              boxSizing: "border-box",
            }}
          >
            <div>Responsável pelas informações</div>
            <div style={{ textAlign: "center" }}>
              <div style={{ borderTop: "1px solid #000", paddingTop: "3px" }}>
                {imprimirAssinaturasNaFolha && respInfoNome ? (
                  <>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: "8.5px",
                        lineHeight: 1.15,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {respInfoNome}
                    </div>
                    <div
                      style={{
                        fontSize: "7.8px",
                        lineHeight: 1.1,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {respInfoCargo || "Assinatura / matrícula"}
                    </div>
                  </>
                ) : (
                  "Assinatura / matrícula"
                )}
              </div>
            </div>
          </div>

          <div
            style={{
              border: "1px solid #000",
              height: isTemporario ? "98px" : "84px",
              padding: isTemporario ? "6px 10px" : "5px 8px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              fontSize: isTemporario ? "11px" : "10px",
              boxSizing: "border-box",
            }}
          >
            <div>Assinatura da Chefia</div>
            <div style={{ textAlign: "center" }}>
              <div style={{ borderTop: "1px solid #000", paddingTop: "3px" }}>
                {imprimirAssinaturasNaFolha && chefiaNome ? (
                  <>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: "8.5px",
                        lineHeight: 1.15,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {chefiaNome}
                    </div>
                    <div
                      style={{
                        fontSize: "7.8px",
                        lineHeight: 1.1,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {chefiaCargo || "Assinatura / carimbo"}
                    </div>
                  </>
                ) : (
                  "Assinatura / carimbo"
                )}
              </div>
            </div>
          </div>

          <div
            style={{
              border: "1px solid #000",
              height: isTemporario ? "98px" : "84px",
              padding: isTemporario ? "6px 10px" : "5px 8px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              fontSize: isTemporario ? "11px" : "10px",
              boxSizing: "border-box",
            }}
          >
            <div>Assinatura do Superior</div>
            <div style={{ textAlign: "center" }}>
              <div style={{ borderTop: "1px solid #000", paddingTop: "3px" }}>
                {imprimirAssinaturasNaFolha && superiorNome ? (
                  <>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: "8.5px",
                        lineHeight: 1.15,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {superiorNome}
                    </div>
                    <div
                      style={{
                        fontSize: "7.8px",
                        lineHeight: 1.1,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {superiorCargo || "Assinatura / carimbo"}
                    </div>
                  </>
                ) : (
                  "Assinatura / carimbo"
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── QUADRO MENSAGEM (APENAS NO MODELO EFETIVO SEEDF) ── */}
        {isSeedf && !isTemporario && (
          <div
            style={{
              width: "100%",
              border: "1px solid #000",
              marginTop: "6px",
              height: "138px",
              padding: "6px 10px",
              fontSize: "11px",
              boxSizing: "border-box",
              overflow: "hidden",
            }}
          >
            <div>MENSAGEM</div>
            {textoMensagemVerso && (
              <div
                style={{
                  fontSize: "10px",
                  marginTop: "6px",
                  lineHeight: 1.4,
                  whiteSpace: "pre-wrap",
                }}
              >
                {textoMensagemVerso}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
