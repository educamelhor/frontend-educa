// src/features/horarios-saas/HorariosLandingPage.jsx
// ============================================================================
// EDUCA HORÁRIOS — Landing Page B2B de Alta Conversão (/horarios)
// - Carregamento instantâneo (0ms splash) focado em Diretores e Coordenadores
// - Simulador interativo ao vivo: Grade 100% + Diagnóstico Inteligente 1-Clique + PDFs A4
// - Matriz comparativa direta contra softwares legados instalados (.exe / Urânia) e planilhas
// - Calculadora interativa de porte por número de turmas + links WhatsApp tagueados [EDUCA HORÁRIOS]
// ============================================================================

import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BoltIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  CpuChipIcon,
  PrinterIcon,
  ShieldCheckIcon,
  ArrowsRightLeftIcon,
  AcademicCapIcon,
  CalendarDaysIcon,
  SparklesIcon,
  ChevronDownIcon,
  ArrowRightIcon,
  PlayCircleIcon,
  DocumentTextIcon,
  ComputerDesktopIcon,
  ExclamationTriangleIcon,
  BuildingLibraryIcon,
} from "@heroicons/react/24/outline";
import api from "../../services/api";

// Vídeo oficial de demonstração (2m09s Full HD 1080p — Canal Oficial Educa.Melhor @sistemaeducamelhor)
const YOUTUBE_VIDEO_ID = "l9Z1Wy7AYsc";
const YOUTUBE_DEMO_EMBED_URL = `https://www.youtube.com/embed/${YOUTUBE_VIDEO_ID}?rel=0`;

const WHATSAPP_COMERCIAL_E164 = "5561999351166";
const WHATSAPP_COMERCIAL_DISPLAY = "(61) 99935-1166";

export function buildHorariosWhatsAppUrl(mensagemSemPrefixo) {
  const textoFinal = `[EDUCA HORÁRIOS] ${String(mensagemSemPrefixo || "").trim()}`;
  return `https://wa.me/${WHATSAPP_COMERCIAL_E164}?text=${encodeURIComponent(textoFinal)}`;
}

function WhatsAppSvgIcon({ className = "h-4 w-4 shrink-0" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.52 3.48A11.82 11.82 0 0 0 12.07 0C5.53 0 .21 5.32.21 11.86c0 2.09.55 4.13 1.59 5.93L0 24l6.38-1.67a11.84 11.84 0 0 0 5.68 1.45h.01c6.54 0 11.86-5.32 11.86-11.86 0-3.17-1.23-6.15-3.41-8.44ZM12.07 21.78h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.79.99 1.01-3.69-.24-.38a9.85 9.85 0 0 1-1.51-5.25c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 6.99 2.9a9.83 9.83 0 0 1 2.9 7c0 5.45-4.44 9.91-9.86 9.91Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.25-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
    </svg>
  );
}

function detectarOrigemCanal() {
  try {
    const sp = new URLSearchParams(window.location.search || "");
    const utm = sp.get("utm_source") || sp.get("origem") || sp.get("ref");
    if (utm) return String(utm).trim().slice(0, 60);
    const ref = String(document.referrer || "").trim();
    if (!ref) return "direto_ou_whatsapp";
    const host = new URL(ref).hostname.replace(/^www\./, "");
    if (host.includes("sistemaeducamelhor")) return "navegacao_interna";
    return host.slice(0, 60);
  } catch {
    return "direto";
  }
}

function registrarBeaconFunil(evento, detalhe = "") {
  api
    .post("/api/horarios-public/evento-funil", {
      evento,
      origem_canal: detectarOrigemCanal(),
      detalhe: String(detalhe || "").slice(0, 160) || undefined,
    })
    .catch(() => {});
}

function formatBRL(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function formatBRLDecimais(valor) {
  return Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const PLANOS_FALLBACK = [
  {
    codigo: "FAIXA_P",
    nome_plano: "Plano Porte P (Até 12 Turmas)",
    descricao: "Ideal para escolas compactas, educação infantil ou ensino médio enxuto até 12 turmas.",
    min_turmas: 1,
    max_turmas: 12,
    valor_ancora: 1190,
    valor_anual: 590,
    destaque: 0,
  },
  {
    codigo: "FAIXA_M",
    nome_plano: "Plano Porte M (13 a 30 Turmas)",
    descricao: "Sob medida para colégios particulares e escolas públicas de porte médio em 1 ou 2 turnos.",
    min_turmas: 13,
    max_turmas: 30,
    valor_ancora: 1890,
    valor_anual: 990,
    destaque: 1,
  },
  {
    codigo: "FAIXA_G",
    nome_plano: "Plano Porte G (31 a 60 Turmas)",
    descricao: "Alta capacidade para grandes escolas, ensino integral, blocos semestrais ou 3 turnos.",
    min_turmas: 31,
    max_turmas: 60,
    valor_ancora: 2690,
    valor_anual: 1590,
    destaque: 0,
  },
  {
    codigo: "FAIXA_REDE",
    nome_plano: "Complexo / Rede (61 a 200 Turmas)",
    descricao: "Operação pesada para grandes complexos educacionais acima de 60 turmas ativas.",
    min_turmas: 61,
    max_turmas: 200,
    valor_ancora: 3890,
    valor_anual: 2490,
    destaque: 0,
  },
];

const MATRIZ_COMPARATIVA = [
  {
    criterio: "Onde funciona e instalação",
    legado: "Preso a 1 computador Windows (.exe local, pendrive ou chave que trava na troca de PC).",
    manual: "Planilhas soltas com risco constante de apagar fórmulas sem perceber.",
    educa: "100% Web na nuvem. Acesse do PC da escola, do seu notebook em casa ou Mac em segundos.",
  },
  {
    criterio: "Quando a grade trava em 96% ou 98%",
    legado: "Caixa-preta: o programa para sem explicar qual professor ou turma causou o bloqueio.",
    manual: "Noites em claro caçando no olho onde está o choque de disponibilidade.",
    educa: "Diagnóstico Inteligente Anti-Travamento aponta o bloqueio exato + Solução em 1 Clique.",
  },
  {
    criterio: "Eliminação de 'janelas' e folgas docentes",
    legado: "Exige calibrar dezenas de pesos abstratos por tentativa e erro.",
    manual: "Quase impossível fechar todas as turmas e ainda limpar buracos na agenda.",
    educa: "Otimizador Pós-100% automático: compacta janelas, concentra dias livres e exibe relatório Antes × Depois.",
  },
  {
    criterio: "Eletivas, Itinerários e Turmas Unidas",
    legado: "Improvisos manuais travando aulas falsas para sincronizar professores.",
    manual: "Altíssimo risco de choque cruzado entre séries e salas.",
    educa: "Polos Simultâneos nativos: sincroniza múltiplas turmas e múltiplos professores no mesmo bloco.",
  },
  {
    criterio: "Regime Anual, Semestral (1º/2º Sem.) e Integral",
    legado: "Obriga duplicar bases separadas e dificulta professores compartilhados.",
    manual: "Retrabalho completo do zero na virada de julho.",
    educa: "Suporte nativo a matrizes anuais, blocos semestrais e tempo integral na mesma estrutura.",
  },
  {
    criterio: "Aulas Duplas (Geminadas) vs. Recreio",
    legado: "Frequentemente quebra aulas duplas colocando o intervalo no meio.",
    manual: "Revisão manual exaustiva turma por turma.",
    educa: "3 regimes de aulas duplas com barreira automática que proíbe partir geminadas no recreio.",
  },
  {
    criterio: "Professor Multi-Turno e Interjornada CLT (11h)",
    legado: "Enxerga cada turno isolado, gerando choque ou passivo trabalhista invisível.",
    manual: "Conferência manual sujeita a falha grave.",
    educa: "Auditoria automática por CPF: respeita transição entre turnos e descanso mínimo legal de 11h.",
  },
  {
    criterio: "Afastamento / Substituição no meio do ano",
    legado: "Trocar um docente com restrição diferente ameaça desmontar a escola inteira.",
    manual: "Caos na secretaria a cada licença médica.",
    educa: "Substituição Docente em 1 Clique com histórico auditável e reversão instantânea.",
  },
  {
    criterio: "Impressão Oficial de Secretaria",
    legado: "Layouts engessados dos anos 2000 e exportação limitada.",
    manual: "Quebra de página e retrabalho de formatação a cada ajuste.",
    educa: "PDF Vetorial A4: Mosaico compacto (8 ou 10/folha), Canhoto de Assinatura, Porta de Sala, Mural e Excel.",
  },
  {
    criterio: "Teste antes de contratar",
    legado: "Versões demo travadas em poucas turmas fictícias que não provam sua realidade.",
    manual: "—",
    educa: "Monte 100% da grade real da sua escola gratuitamente na tela antes de ativar a licença anual.",
  },
];

const DIFERENCIAIS_CARDS = [
  {
    badge: "FIM DA CAIXA-PRETA",
    titulo: "Diagnóstico Inteligente de Conflitos + Solução em 1 Clique",
    texto:
      "Quando uma restrição impossível impede os 100%, você não perde 3 madrugadas adivinhando. O sistema aponta na hora exatamente qual grupo de professores, turmas ou dias esgotou os horários e oferece botões para resolver em 1 clique.",
    icone: CpuChipIcon,
    cor: "from-amber-500/20 to-orange-500/10 border-amber-400/30 text-amber-300",
  },
  {
    badge: "QUALIDADE DE VIDA DOCENTE",
    titulo: "Otimizador Pós-100% (Zero Janelas + Folgas)",
    texto:
      "Fechar 100% das aulas é só o começo. Na etapa seguinte, o sistema refina automaticamente a grade já fechada para eliminar aulas vazias ('buracos') no meio da manhã/tarde e concentrar dias inteiros livres, mostrando o ganho Antes × Depois por professor.",
    icone: SparklesIcon,
    cor: "from-emerald-500/20 to-teal-500/10 border-emerald-400/30 text-emerald-300",
  },
  {
    badge: "REALIDADE DO DF & NOVO ENSINO MÉDIO",
    titulo: "Polos Simultâneos, Eletivas e Blocos Semestrais",
    texto:
      "Amarre múltiplas turmas e vários professores no mesmo horário para Eletivas, Trilhas, Itinerários Formativos, Educação Física cruzada ou Língua Estrangeira — tanto em escolas anuais quanto em regime semestral por blocos.",
    icone: AcademicCapIcon,
    cor: "from-indigo-500/20 to-blue-500/10 border-indigo-400/30 text-indigo-300",
  },
  {
    badge: "BLINDAGEM TRABALHISTA & MULTI-TURNO",
    titulo: "Interjornada CLT 11h, Salas Físicas e Coordenação",
    texto:
      " Evita alocar o mesmo CPF no último horário do Noturno e no 1º do Matutino seguinte, controla limite simultâneo de Laboratórios/Quadras e respeita dias de coordenação pedagógica por área do conhecimento.",
    icone: ShieldCheckIcon,
    cor: "from-sky-500/20 to-cyan-500/10 border-sky-400/30 text-sky-300",
  },
  {
    badge: "OPERAÇÃO O ANO INTEIRO",
    titulo: "Cofre de Cenários A/B/C & Substituição em 1 Clique",
    texto:
      "Compare 3 versões de horário lado a lado com nota pedagógica de 0 a 100 antes de publicar. Surgiu licença médica em maio? Transfira a carga para o substituto em 1 clique sem desarrumar as demais turmas.",
    icone: ArrowsRightLeftIcon,
    cor: "from-purple-500/20 to-fuchsia-500/10 border-purple-400/30 text-purple-300",
  },
  {
    badge: "PADRÃO OFICIAL DE SECRETARIA",
    titulo: "Impressão Vetorial A4 (Mosaico 10/folha, Canhoto e Mural)",
    texto:
      "Gere em 1 segundo o famoso Mosaico Compacto de Secretaria (8 ou 10 professores na mesma folha A4), fichas 2 por página com canhoto de assinatura de ciência, cartaz de Porta de Sala, Quadro Mural Panorâmico, modo P&B Laser e planilha Excel.",
    icone: PrinterIcon,
    cor: "from-rose-500/20 to-orange-500/10 border-rose-400/30 text-rose-300",
  },
];

const FAQ_ITEMS = [
  {
    pergunta: "Preciso instalar algum programa no Windows ou usar pendrive de licença?",
    resposta:
      "Não. O Educa Horários é 100% Web e processa toda a grade em alta velocidade direto na nuvem, sem exigir computador potente. Você pode começar a montar o horário no computador da direção na escola e continuar em casa no seu notebook pessoal ou Mac, sem depender de TI ou instaladores .exe.",
  },
  {
    pergunta: "Ainda não tenho o nome ou CPF de todos os professores de 2027. Consigo gerar o horário mesmo assim?",
    resposta:
      "Sim! Essa é uma das funções mais elogiadas por diretores e coordenadores em dezembro e janeiro. Nosso Setup Rápido BNCC cria automaticamente vagas genéricas por disciplina (ex.: Prof_MAT_1, Prof_PORT_1, Prof_HIST_1) já distribuídas nas turmas. Você fecha o horário completo agora e, quando os professores assumirem, substitui o nome em 1 clique.",
  },
  {
    pergunta: "Consigo travar aulas fixas manualmente ou fazer trocas finas depois de gerar?",
    resposta:
      "Totalmente. Você tem liberdade absoluta: pode fixar (pinar) aulas específicas antes de rodar o motor, bloquear horários de disponibilidade de cada professor (horistas que só trabalham Terça e Quinta, ou dias de coordenação por área) e também usar o Editor Visual Drag-and-Drop / Clique-Troca que avisa em tempo real se um movimento manual causaria choque.",
  },
  {
    pergunta: "Atende tanto Escolas Particulares quanto Escolas Públicas do DF (Anual, Semestral e Integral)?",
    resposta:
      "Sim. O motor foi projetado para suportar desde colégios particulares com professores horistas multi-escola e controle de interjornada CLT (11h), até escolas públicas de Ensino Fundamental, Médio Regular, Blocos Semestrais (1º e 2º Semestre), Tempo Integral e Escolas Cívico-Militares, incluindo Polos Simultâneos de Eletivas e Trilhas.",
  },
  {
    pergunta: "Como funciona o Teste Grátis? Existe limite artificial de 3 turmas?",
    resposta:
      "Não usamos demos falsas de 3 turmas. No Teste Grátis (7 dias, sem cartão de crédito), você cadastra todas as turmas reais do porte da sua escola e roda o motor até atingir 100% de alocação. Você audita na tela as primeiras turmas e agendas docentes 100% abertas para comprovar zero choques e zero janelas. Aprovando o resultado, basta ativar a Licença Anual para desbloquear a visualização integral de todas as turmas e liberar as exportações em PDF A4 e Excel.",
  },
  {
    pergunta: "O sistema emite Proposta Comercial oficial em PDF e aceita PIX, Cartão ou Boleto?",
    resposta:
      "Sim. Dentro do próprio painel de assinatura você baixa em 1 clique o Orçamento / Proposta Comercial Oficial em PDF com os dados da sua instituição para aprovação da direção ou mantenedora. O pagamento da anuidade pode ser feito via PIX (desbloqueio automático em segundos), Cartão ou Boleto Bancário Registrado FEBRABAN, com emissão de Nota Fiscal de Serviço Eletrônica (NFS-e).",
  },
  {
    pergunta: "Durante os 12 meses de licença posso gerar novas grades quantas vezes precisar?",
    resposta:
      "Sim, gerações e ajustes ilimitados durante todos os 365 dias de vigência! Se a modulação mudar em fevereiro, virar o semestre em julho ou professores entrarem de licença médica ao longo do ano, sua escola gera novos cenários, substitui docentes e reimprime os quadros oficiais sem pagar nenhum centavo extra.",
  },
];

const GRADE_PREVIEW_ROWS = [
  {
    aula: "1º • 07:15",
    seg: { disc: "Matemática", prof: "Prof. Carlos", cor: "bg-indigo-500/25 border-indigo-400/40 text-indigo-100", dupla: true },
    ter: { disc: "L. Portuguesa", prof: "Profa. Helena", cor: "bg-emerald-500/25 border-emerald-400/40 text-emerald-100", dupla: true },
    qua: { disc: "Física", prof: "Prof. Renato", cor: "bg-amber-500/25 border-amber-400/40 text-amber-100", dupla: true },
    qui: { disc: "História", prof: "Profa. Camila", cor: "bg-purple-500/25 border-purple-400/40 text-purple-100", dupla: false },
    sex: { disc: "Química", prof: "Prof. André", cor: "bg-sky-500/25 border-sky-400/40 text-sky-100", dupla: true },
  },
  {
    aula: "2º • 08:05",
    seg: { disc: "Matemática", prof: "Prof. Carlos", cor: "bg-indigo-500/25 border-indigo-400/40 text-indigo-100", dupla: true },
    ter: { disc: "L. Portuguesa", prof: "Profa. Helena", cor: "bg-emerald-500/25 border-emerald-400/40 text-emerald-100", dupla: true },
    qua: { disc: "Física", prof: "Prof. Renato", cor: "bg-amber-500/25 border-amber-400/40 text-amber-100", dupla: true },
    qui: { disc: "Geografia", prof: "Prof. Marcos", cor: "bg-rose-500/25 border-rose-400/40 text-rose-100", dupla: false },
    sex: { disc: "Química", prof: "Prof. André", cor: "bg-sky-500/25 border-sky-400/40 text-sky-100", dupla: true },
  },
  {
    aula: "3º • 08:55",
    seg: { disc: "Biologia", prof: "Profa. Lúcia", cor: "bg-teal-500/25 border-teal-400/40 text-teal-100", dupla: false },
    ter: { disc: "Inglês", prof: "Profa. Bia", cor: "bg-fuchsia-500/25 border-fuchsia-400/40 text-fuchsia-100", dupla: false },
    qua: { disc: "POLO ELETIVA", prof: "3 Turmas Unidas", cor: "bg-gradient-to-r from-amber-500/35 to-emerald-500/35 border-amber-300/60 text-white", dupla: false },
    qui: { disc: "Matemática", prof: "Prof. Carlos", cor: "bg-indigo-500/25 border-indigo-400/40 text-indigo-100", dupla: false },
    sex: { disc: "Ed. Física", prof: "Quadra 01", cor: "bg-orange-500/25 border-orange-400/40 text-orange-100", dupla: false },
  },
  {
    recreio: true,
    label: "☕ INTERVALO / RECREIO (09:45 – 10:05) • Barreira Automática Anti-Quebra de Aulas Duplas",
  },
  {
    aula: "4º • 10:05",
    seg: { disc: "L. Portuguesa", prof: "Profa. Helena", cor: "bg-emerald-500/25 border-emerald-400/40 text-emerald-100", dupla: true },
    ter: { disc: "Biologia", prof: "Profa. Lúcia", cor: "bg-teal-500/25 border-teal-400/40 text-teal-100", dupla: true },
    qua: { disc: "História", prof: "Profa. Camila", cor: "bg-purple-500/25 border-purple-400/40 text-purple-100", dupla: false },
    qui: { disc: "Redação", prof: "Profa. Helena", cor: "bg-emerald-500/25 border-emerald-400/40 text-emerald-100", dupla: true },
    sex: { disc: "Sociologia", prof: "Prof. Vitor", cor: "bg-cyan-500/25 border-cyan-400/40 text-cyan-100", dupla: false },
  },
  {
    aula: "5º • 10:55",
    seg: { disc: "L. Portuguesa", prof: "Profa. Helena", cor: "bg-emerald-500/25 border-emerald-400/40 text-emerald-100", dupla: true },
    ter: { disc: "Biologia", prof: "Profa. Lúcia", cor: "bg-teal-500/25 border-teal-400/40 text-teal-100", dupla: true },
    qua: { disc: "Geografia", prof: "Prof. Marcos", cor: "bg-rose-500/25 border-rose-400/40 text-rose-100", dupla: false },
    qui: { disc: "Redação", prof: "Profa. Helena", cor: "bg-emerald-500/25 border-emerald-400/40 text-emerald-100", dupla: true },
    sex: { disc: "Filosofia", prof: "Prof. Vitor", cor: "bg-cyan-500/25 border-cyan-400/40 text-cyan-100", dupla: false },
  },
];

export default function HorariosLandingPage() {
  const navigate = useNavigate();
  const [precificacao, setPrecificacao] = useState(null);
  const [abaPreview, setAbaPreview] = useState(() =>
    typeof window !== "undefined" && window.innerWidth < 768 ? "hall" : "grade"
  ); // No mobile abre direto no Destravamento 1-Toque (impacto visual imediato sem tabela larga)
  const [diaPreviewMobile, setDiaPreviewMobile] = useState("qua");
  const [hallCorrigido, setHallCorrigido] = useState(false);
  const [turmasSimuladas, setTurmasSimuladas] = useState(24);
  const [naturezaSimulada, setNaturezaSimulada] = useState("particular"); // "particular" | "publica"
  const [escolaPersonalizada, setEscolaPersonalizada] = useState("");
  const [gestorPersonalizado, setGestorPersonalizado] = useState("");
  const [veioDoWhatsApp, setVeioDoWhatsApp] = useState(false);
  const [mostrarWhatsAppFlutuante, setMostrarWhatsAppFlutuante] = useState(false);
  const [faqAberta, setFaqAberta] = useState(0);
  const [videoAberto, setVideoAberto] = useState(false);
  const [videoInlineAtivo, setVideoInlineAtivo] = useState(false);
  const [thumbVideoFallback, setThumbVideoFallback] = useState(false);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = "Educa Horários | Gerador Inteligente de Horários Escolares 100% Web";

    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc ? metaDesc.getAttribute("content") : null;
    if (metaDesc) {
      metaDesc.setAttribute(
        "content",
        "Feche 100% do horário escolar em minutos, sem janelas docentes e sem instalar nada no Windows. Diagnóstico Inteligente de Conflitos em 1 Clique, Eletivas, Semestral e PDFs A4."
      );
    }

    // Personalização inteligente via link (WhatsApp / LinkedIn / Convite VIP para escola específica)
    try {
      const sp = new URLSearchParams(window.location.search || "");
      const escParam = String(sp.get("escola") || "").trim().slice(0, 90);
      const gesParam = String(sp.get("gestor") || sp.get("diretor") || "").trim().slice(0, 60);
      const turmasParam = Number(sp.get("turmas") || 0);
      const origemParam = String(sp.get("origem") || "").trim().toLowerCase();
      const utmParam = String(sp.get("utm_source") || sp.get("ref") || "").toLowerCase();
      const ua = String(navigator.userAgent || "").toLowerCase();

      if (escParam) setEscolaPersonalizada(escParam);
      if (gesParam) setGestorPersonalizado(gesParam);
      if (turmasParam >= 1 && turmasParam <= 200) setTurmasSimuladas(turmasParam);
      if (origemParam === "publica" || origemParam === "particular") {
        setNaturezaSimulada(origemParam);
      }
      if (
        utmParam.includes("whats") ||
        utmParam.includes("wpp") ||
        utmParam.includes("zap") ||
        ua.includes("whatsapp")
      ) {
        setVeioDoWhatsApp(true);
      }
    } catch {}

    const onScroll = () => {
      setMostrarWhatsAppFlutuante(window.scrollY > 520);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    api
      .get("/api/horarios-public/planos")
      .then((res) => {
        if (res?.data?.precificacao) {
          setPrecificacao(res.data.precificacao);
        }
      })
      .catch(() => {});

    try {
      const jaContabilizado = sessionStorage.getItem("eh_landing_viewed_v1");
      if (!jaContabilizado) {
        sessionStorage.setItem("eh_landing_viewed_v1", "1");
        registrarBeaconFunil(
          "VIEW_LANDING",
          `${window.location.pathname}${window.location.search || ""}`
        );
      }
    } catch {
      registrarBeaconFunil("VIEW_LANDING", "/horarios");
    }

    return () => {
      window.removeEventListener("scroll", onScroll);
      document.title = prevTitle;
      if (metaDesc && prevDesc !== null) {
        metaDesc.setAttribute("content", prevDesc);
      }
    };
  }, []);

  const planos = useMemo(() => {
    const lista = precificacao?.planos;
    return Array.isArray(lista) && lista.length > 0 ? lista : PLANOS_FALLBACK;
  }, [precificacao]);

  const planoRecomendado = useMemo(() => {
    const n = Math.max(1, Number(turmasSimuladas || 1));
    const exato = planos.find(
      (p) => n >= Number(p.min_turmas || 1) && n <= Number(p.max_turmas || 999)
    );
    return exato || planos[planos.length - 1];
  }, [planos, turmasSimuladas]);

  const custoPorTurmaMes = useMemo(() => {
    const n = Math.max(1, Number(turmasSimuladas || 1));
    const valorAnual = Number(planoRecomendado?.valor_anual || 990);
    return valorAnual / 12 / n;
  }, [planoRecomendado, turmasSimuladas]);

  const irParaCriarConta = (codigoPlano = planoRecomendado?.codigo) => {
    registrarBeaconFunil(
      "CLICK_CTA_CADASTRO",
      `${codigoPlano || "AUTO"} • ${turmasSimuladas}t (${naturezaSimulada})${
        escolaPersonalizada ? ` • ${escolaPersonalizada}` : ""
      }`
    );
    const params = new URLSearchParams();
    if (codigoPlano) params.set("plano", codigoPlano);
    if (turmasSimuladas) params.set("turmas", String(turmasSimuladas));
    if (naturezaSimulada) params.set("origem", naturezaSimulada);
    if (escolaPersonalizada) params.set("escola", escolaPersonalizada);
    if (gestorPersonalizado) params.set("gestor", gestorPersonalizado);
    navigate(`/horarios/criar-conta?${params.toString()}`);
  };

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const abrirVideoDemoInline = (origem = "Vitrine Vídeo") => {
    registrarBeaconFunil(
      "CLICK_VIDEO_DEMO",
      `${origem} • ~${turmasSimuladas}t${escolaPersonalizada ? ` • ${escolaPersonalizada}` : ""}`
    );
    setVideoInlineAtivo(true);
    scrollToSection("demonstracao-video");
  };

  const abrirVideoDemoModal = (origem = "Modal Simulador") => {
    registrarBeaconFunil(
      "CLICK_VIDEO_DEMO",
      `${origem} • ~${turmasSimuladas}t${escolaPersonalizada ? ` • ${escolaPersonalizada}` : ""}`
    );
    setVideoAberto(true);
  };

  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-hidden bg-slate-950 text-white selection:bg-amber-400 selection:text-slate-950">
      {/* =====================================================================
          BARRA SUPERIOR FIXA (STICKY HEADER MOBILE-FIRST SEM QUEBRA DE LINHA)
         ===================================================================== */}
      <header className="sticky top-0 z-50 w-full bg-slate-950/92 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <Link to="/horarios" className="flex items-center gap-2 min-w-0 shrink">
            <div className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-amber-500/20">
              <ClockIcon className="h-4 w-4 sm:h-5 sm:w-5 text-slate-950 stroke-[2.5]" />
            </div>
            <div className="leading-tight min-w-0">
              <div className="font-extrabold text-sm sm:text-base tracking-tight text-white truncate">
                Educa <span className="text-amber-300">Horários</span>
              </div>
              <div className="text-[9px] sm:text-[10px] text-blue-200/75 font-semibold uppercase tracking-wider truncate">
                100% Web • Brasília/DF
              </div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-bold text-slate-300">
            <button
              type="button"
              onClick={() => scrollToSection("demonstracao-video")}
              className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 transition cursor-pointer"
            >
              <PlayCircleIcon className="h-4 w-4" />
              Vídeo na Prática (2 min)
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("comparativo")}
              className="hover:text-amber-300 transition cursor-pointer"
            >
              Comparativo Direto
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("diferenciais")}
              className="hover:text-amber-300 transition cursor-pointer"
            >
              6 Diferenciais Exclusivos
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("como-funciona")}
              className="hover:text-amber-300 transition cursor-pointer"
            >
              Como Funciona
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("planos")}
              className="hover:text-amber-300 transition cursor-pointer"
            >
              Planos Anuais
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("faq")}
              className="hover:text-amber-300 transition cursor-pointer"
            >
              Dúvidas
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <Link
              to="/login"
              className="whitespace-nowrap px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold text-blue-100 hover:text-white hover:bg-white/10 border border-white/15 transition"
            >
              <span className="sm:hidden">Entrar</span>
              <span className="hidden sm:inline">Já sou cliente (Entrar)</span>
            </Link>
            <button
              type="button"
              onClick={() => irParaCriarConta()}
              className="whitespace-nowrap px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 shadow-lg shadow-amber-500/20 transition cursor-pointer"
            >
              <span className="sm:hidden">Testar Grátis →</span>
              <span className="hidden sm:inline">Testar Grátis Agora →</span>
            </button>
          </div>
        </div>
      </header>

      {/* =====================================================================
          HERO SECTION — MOBILE-FIRST, PERSONALIZADA E ZERO CORTE LATERAL
         ===================================================================== */}
      <section className="relative w-full overflow-hidden pt-5 pb-12 sm:pt-12 sm:pb-20 border-b border-white/10">
        {/* Glows decorativos contidos (nunca expandem a largura do viewport no iOS) */}
        <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 w-full max-w-[820px] h-[360px] bg-indigo-600/25 blur-[120px] rounded-full" />
        <div className="pointer-events-none absolute top-20 right-0 w-64 sm:w-[360px] h-64 sm:h-[360px] bg-amber-500/15 blur-[110px] rounded-full" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
          {/* Coluna Esquerda: Recepção Personalizada + Headline Enxuta + Mini-Seletor de Porte + CTAs */}
          <div className="min-w-0 lg:col-span-6 space-y-4 sm:space-y-6">
            {escolaPersonalizada || gestorPersonalizado ? (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-400/20 via-indigo-500/20 to-emerald-500/15 border border-amber-400/45 shadow-lg">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                  ✨ Apresentação Preparada Sob Medida • Ano Letivo 2027
                </div>
                <div className="text-sm sm:text-base font-extrabold text-white mt-0.5 break-words">
                  {gestorPersonalizado ? `Olá, ${gestorPersonalizado}! ` : "Bem-vindo(a)! "}
                  {escolaPersonalizada
                    ? `Simulação pronta para ${escolaPersonalizada}`
                    : "Ambiente exclusivo para a direção escolar"}
                </div>
              </div>
            ) : (
              <div className="inline-flex max-w-full items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-200 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider">
                <span className="truncate">
                  {veioDoWhatsApp
                    ? "📱 Acesso Direto via WhatsApp • Safra 2027 • Brasília/DF"
                    : `⚡ ${precificacao?.lote_fundador_badge || "SAFRA ANO LETIVO 2027 • BRASÍLIA/DF"}`}
                </span>
              </div>
            )}

            <h1 className="text-[26px] sm:text-5xl font-extrabold tracking-tight leading-[1.15] break-words">
              Feche 100% do horário escolar em{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-orange-300 to-emerald-300">
                minutos, sem janelas
              </span>{" "}
              e sem programa preso ao Windows.
            </h1>

            <p className="text-sm sm:text-lg text-blue-100/85 leading-relaxed">
              Sem perder madrugadas quando a grade trava em 96%. O{" "}
              <strong className="text-white">Educa Horários</strong>{" "}
              <strong className="text-emerald-300">aponta na hora a causa exata de qualquer conflito</strong>,
              resolve em 1 clique e já gera o Mosaico Oficial A4 (10 professores/folha).
            </p>

            {/* Seletor Rápido Interativo no Topo (Personalização em 1 Toque no Celular, sem choque de anuidade cheia!) */}
            <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-indigo-400/30 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-extrabold text-indigo-200 uppercase tracking-wider">
                  🎯 Simule o porte da sua escola:
                </span>
                <span className="font-extrabold text-emerald-300 whitespace-nowrap">
                  ✓ Teste 100% Grátis
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: "Até 12t", sub: "Porte P", val: 10 },
                  { label: "13–30t", sub: "Porte M", val: 24 },
                  { label: "31–60t", sub: "Porte G", val: 42 },
                  { label: "61+ turmas", sub: "Complexo", val: 75 },
                ].map((op) => {
                  const ativo =
                    (op.val === 10 && turmasSimuladas <= 12) ||
                    (op.val === 24 && turmasSimuladas >= 13 && turmasSimuladas <= 30) ||
                    (op.val === 42 && turmasSimuladas >= 31 && turmasSimuladas <= 60) ||
                    (op.val === 75 && turmasSimuladas >= 61);
                  return (
                    <button
                      key={op.label}
                      type="button"
                      onClick={() => setTurmasSimuladas(op.val)}
                      className={`py-2 px-1.5 rounded-xl border text-center transition cursor-pointer ${
                        ativo
                          ? "bg-amber-400 text-slate-950 border-amber-300 font-extrabold shadow"
                          : "bg-slate-950/90 text-slate-300 border-white/10 hover:border-white/25 font-bold"
                      }`}
                    >
                      <div className="text-[11px] leading-tight">{op.label}</div>
                      <div
                        className={`text-[9px] leading-tight mt-0.5 ${
                          ativo ? "text-slate-800 font-extrabold" : "text-slate-500"
                        }`}
                      >
                        {op.sub}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300 pt-0.5">
                <span>
                  Investimento após aprovar:{" "}
                  <strong className="text-amber-300">
                    {formatBRLDecimais(custoPorTurmaMes)}/turma por mês
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setNaturezaSimulada((prev) => (prev === "particular" ? "publica" : "particular"))
                  }
                  className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-white/10 text-blue-200 border border-white/15 cursor-pointer shrink-0"
                >
                  {naturezaSimulada === "publica" ? "🏛️ Rede Pública (trocar)" : "🏫 Particular (trocar)"}
                </button>
              </div>
            </div>

            {/* 4 Pílulas Compactas em Grade 2x2 (metade da altura no iPhone, zero corte!) */}
            <div className="grid grid-cols-2 gap-2 text-[11px] sm:text-xs text-slate-200">
              <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-xl px-2.5 py-2 min-w-0">
                <CheckCircleIcon className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="leading-tight"><strong>Anual, Semestral</strong> e Integral</span>
              </div>
              <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-xl px-2.5 py-2 min-w-0">
                <CheckCircleIcon className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="leading-tight">Monte até <strong>sem CPF</strong> docente</span>
              </div>
              <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-xl px-2.5 py-2 min-w-0">
                <CheckCircleIcon className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="leading-tight"><strong>Eletivas</strong> e CLT 11h</span>
              </div>
              <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 rounded-xl px-2.5 py-2 min-w-0">
                <CheckCircleIcon className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="leading-tight"><strong>7 Dias Grátis</strong> s/ cartão</span>
              </div>
            </div>

            {/* CTAs Principais com Cores 100% Distintas: Âmbar/Ouro = Criar Conta | Verde Oficial = WhatsApp */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 pt-0.5">
              <button
                type="button"
                onClick={() => irParaCriarConta()}
                className="group flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 sm:py-4 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-300 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-extrabold text-sm sm:text-base shadow-xl shadow-amber-500/25 transition cursor-pointer"
              >
                <span>Criar Ambiente Grátis em 2 Min</span>
                <ArrowRightIcon className="h-4 w-4 sm:h-5 sm:w-5 stroke-[2.5] shrink-0 transition-transform group-hover:translate-x-1" />
              </button>

              <a
                href={buildHorariosWhatsAppUrl(
                  `Olá! Sou gestor(a)${
                    escolaPersonalizada ? ` da instituição ${escolaPersonalizada}` : ""
                  } (~${turmasSimuladas} turmas) e quero conhecer o Educa Horários para 2027.`
                )}
                onClick={() => registrarBeaconFunil("CLICK_WHATSAPP", `Hero • ~${turmasSimuladas}t`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 sm:py-4 rounded-2xl bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 transition"
              >
                <WhatsAppSvgIcon className="h-4 w-4 text-slate-950 shrink-0" />
                <span>Falar no WhatsApp (DF)</span>
              </a>
            </div>

            {YOUTUBE_DEMO_EMBED_URL && (
              <div>
                <button
                  type="button"
                  onClick={() => abrirVideoDemoInline("Hero CTA Vídeo")}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 border border-amber-400/35 text-amber-200 hover:text-white font-extrabold text-xs sm:text-sm transition cursor-pointer"
                >
                  <PlayCircleIcon className="h-5 w-5 text-amber-300 shrink-0" />
                  <span>Assistir Demonstração Oficial na Prática (2 min)</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-blue-200/75">
              <span>✓ Sem cartão no teste</span>
              <span>✓ Orçamento PDF em 1 clique</span>
              <span>✓ Brasília: {WHATSAPP_COMERCIAL_DISPLAY}</span>
            </div>
          </div>

          {/* Coluna Direita: Mini-App Interativo ao Vivo (100% Nativo no Mobile, Zero Corte!) */}
          <div className="min-w-0 lg:col-span-6">
            <div className="w-full rounded-3xl bg-slate-900/95 border border-white/15 shadow-2xl shadow-indigo-950/60 overflow-hidden">
              {/* Barra de janela estilo App Web + Seletor */}
              <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 bg-slate-950/85 border-b border-white/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80 shrink-0" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80 shrink-0" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80 shrink-0" />
                  <span className="ml-1.5 text-[10px] sm:text-[11px] font-bold text-slate-400 truncate">
                    Simulador ao Vivo • Toque nas abas abaixo
                  </span>
                </div>
                {YOUTUBE_DEMO_EMBED_URL ? (
                  <button
                    type="button"
                    onClick={() => abrirVideoDemoModal("Topo Simulador")}
                    className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-300 hover:text-amber-200 shrink-0 cursor-pointer"
                  >
                    <PlayCircleIcon className="h-4 w-4" />
                    Vídeo (2 min)
                  </button>
                ) : (
                  <span className="shrink-0 text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    Interativo
                  </span>
                )}
              </div>

              {/* 3 Abas Interativas do Produto (Rótulos curtos para caber perfeitamente em 360px) */}
              <div className="grid grid-cols-3 border-b border-white/10 bg-slate-900 text-[10px] sm:text-[11px] font-extrabold">
                <button
                  type="button"
                  onClick={() => setAbaPreview("hall")}
                  className={`py-2.5 sm:py-3 px-1.5 text-center transition cursor-pointer border-b-2 ${
                    abaPreview === "hall"
                      ? "border-amber-400 text-amber-300 bg-amber-500/10"
                      : "border-transparent text-slate-400 hover:text-white"
                  }`}
                >
                  ⚡ 97% → 100%
                </button>
                <button
                  type="button"
                  onClick={() => setAbaPreview("grade")}
                  className={`py-2.5 sm:py-3 px-1.5 text-center transition cursor-pointer border-b-2 ${
                    abaPreview === "grade"
                      ? "border-emerald-400 text-emerald-300 bg-emerald-500/10"
                      : "border-transparent text-slate-400 hover:text-white"
                  }`}
                >
                  📅 Grade 100%
                </button>
                <button
                  type="button"
                  onClick={() => setAbaPreview("impressao")}
                  className={`py-2.5 sm:py-3 px-1.5 text-center transition cursor-pointer border-b-2 ${
                    abaPreview === "impressao"
                      ? "border-indigo-400 text-indigo-300 bg-indigo-500/10"
                      : "border-transparent text-slate-400 hover:text-white"
                  }`}
                >
                  🖨️ Mosaico A4
                </button>
              </div>

              {/* CONTEÚDO DA ABA: GRADE 100% FECHADA (Cards Nativos por Dia no Mobile + Tabela Completa no Desktop) */}
              {abaPreview === "grade" && (
                <div className="p-3.5 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white">
                        1ª Série A — Ensino Médio • Matutino
                      </div>
                      <div className="text-[11px] text-slate-400">
                        28 turmas em 3,4s • Score: <strong className="text-emerald-300">98/100</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-extrabold">
                        ✓ 100%
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-[10px] font-extrabold">
                        0 JANELAS
                      </span>
                    </div>
                  </div>

                  {/* VISÃO MOBILE (< 640px): Seletor Nativo por Dia da Semana (Zero Rolagem Horizontal!) */}
                  <div className="sm:hidden space-y-2.5">
                    <div className="grid grid-cols-5 gap-1 bg-slate-950 p-1 rounded-xl border border-white/10">
                      {[
                        { id: "seg", rot: "Seg" },
                        { id: "ter", rot: "Ter" },
                        { id: "qua", rot: "Qua" },
                        { id: "qui", rot: "Qui" },
                        { id: "sex", rot: "Sex" },
                      ].map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDiaPreviewMobile(d.id)}
                          className={`py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                            diaPreviewMobile === d.id
                              ? "bg-emerald-400 text-slate-950 shadow"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          {d.rot}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      {GRADE_PREVIEW_ROWS.map((row, idx) => {
                        if (row.recreio) {
                          return (
                            <div
                              key={`m-rec-${idx}`}
                              className="text-center text-[10px] font-extrabold text-amber-200 bg-amber-500/15 border border-amber-400/30 rounded-xl py-1.5 px-2"
                            >
                              ☕ Recreio (09:45–10:05) • Nunca parte aulas duplas
                            </div>
                          );
                        }
                        const slot = row[diaPreviewMobile];
                        return (
                          <div
                            key={`m-${row.aula}`}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${slot.cor}`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-[10px] font-mono font-bold text-white/80 shrink-0">
                                {row.aula}
                              </span>
                              <span className="font-extrabold text-xs truncate">{slot.disc}</span>
                            </div>
                            <span className="text-[10px] font-semibold opacity-90 shrink-0">
                              {slot.prof}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* VISÃO DESKTOP (>= 640px): Tabela Completa Seg-Sex */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-white/10">
                          <th className="py-1.5 pr-2">Horário</th>
                          <th className="py-1.5 px-1">Seg</th>
                          <th className="py-1.5 px-1">Ter</th>
                          <th className="py-1.5 px-1">Qua</th>
                          <th className="py-1.5 px-1">Qui</th>
                          <th className="py-1.5 px-1">Sex</th>
                        </tr>
                      </thead>
                      <tbody className="text-[11px]">
                        {GRADE_PREVIEW_ROWS.map((row, idx) =>
                          row.recreio ? (
                            <tr key={`rec-${idx}`}>
                              <td colSpan={6} className="py-1.5 px-2">
                                <div className="text-center text-[10px] font-bold text-amber-200 bg-amber-500/15 border border-amber-400/30 rounded-lg py-1">
                                  {row.label}
                                </div>
                              </td>
                            </tr>
                          ) : (
                            <tr key={row.aula} className="border-b border-white/5">
                              <td className="py-1.5 pr-2 font-bold text-slate-300 whitespace-nowrap text-[10px]">
                                {row.aula}
                              </td>
                              {["seg", "ter", "qua", "qui", "sex"].map((dia) => {
                                const slot = row[dia];
                                return (
                                  <td key={dia} className="p-1">
                                    <div className={`rounded-lg border px-2 py-1.5 ${slot.cor}`}>
                                      <div className="font-extrabold text-[10px] leading-tight truncate">
                                        {slot.disc}
                                      </div>
                                      <div className="text-[9px] opacity-80 truncate">
                                        {slot.prof}
                                      </div>
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          )
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-300">
                    <span>✓ Geminadas protegidas do recreio</span>
                    <button
                      type="button"
                      onClick={() => setAbaPreview("hall")}
                      className="text-amber-300 hover:text-amber-200 font-extrabold underline cursor-pointer"
                    >
                      Testar destravamento 97% → 100% →
                    </button>
                  </div>
                </div>
              )}

              {/* CONTEÚDO DA ABA 2: DIAGNÓSTICO DE HALL INTERATIVO */}
              {abaPreview === "hall" && (
                <div className="p-5 space-y-4">
                  {!hallCorrigido ? (
                    <>
                      <div className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/40">
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                            <ExclamationTriangleIcon className="h-4 w-4" />
                            SIMULAÇÃO: Grade parou em 97,2% (Faltam 3 aulas)
                          </div>
                          <p className="text-xs text-amber-100/90 leading-relaxed">
                            Em softwares antigos, você ficaria no escuro tentando descobrir o porquê. Veja o que o{" "}
                            <strong>Diagnóstico Inteligente Educa</strong> entrega em 0,2s:
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-xs shrink-0">
                          97,2%
                        </span>
                      </div>

                      <div className="p-4 rounded-2xl bg-slate-950 border border-rose-400/35 space-y-2.5">
                        <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-300">
                          🔍 Causa Exata do Bloqueio Identificada Automaticamente:
                        </div>
                        <p className="text-xs text-slate-200 leading-relaxed">
                          Na <strong>Quarta-feira (1º e 2º horários)</strong>, as turmas{" "}
                          <span className="text-white font-bold">2ªA, 2ªB, 3ªA e 3ªB</span> possuem apenas{" "}
                          <span className="text-rose-300 font-bold">3 professores disponíveis</span> somados porque{" "}
                          <strong>Prof. Renato (Física)</strong> e <strong>Prof. Carlos (Matemática)</strong> estão marcados
                          simultaneamente em bloqueio externo.
                        </p>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => setHallCorrigido(true)}
                            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 font-extrabold text-xs shadow-lg transition cursor-pointer"
                          >
                            ⚡ Clique Aqui para Aplicar a Sugestão Cirúrgica (Liberar 1 janela na Quarta)
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="p-5 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-emerald-300">
                          <CheckCircleIcon className="h-5 w-5" />
                          Conflito Resolvido em 1,1s • Grade 100% Fechada!
                        </span>
                        <span className="px-3 py-1 rounded-lg bg-emerald-400 text-slate-950 font-extrabold text-xs">
                          100%
                        </span>
                      </div>
                      <p className="text-xs text-emerald-100/90 leading-relaxed">
                        As 3 aulas pendentes foram encaixadas sem quebrar nenhuma aula dupla, preservando a folga concentrada
                        da Profa. Helena na Sexta-feira e reduzindo as janelas da equipe de <strong>19 para apenas 1</strong>.
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setHallCorrigido(false)}
                          className="text-xs text-slate-300 underline cursor-pointer"
                        >
                          ↺ Repetir simulação do conflito
                        </button>
                        <button
                          type="button"
                          onClick={() => irParaCriarConta()}
                          className="px-4 py-2 rounded-xl bg-emerald-400 text-slate-950 font-extrabold text-xs cursor-pointer"
                        >
                          Testar com os Professores da Minha Escola →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CONTEÚDO DA ABA 3: IMPRESSÃO OFICIAL A4 & SUBSTITUIÇÃO */}
              {abaPreview === "impressao" && (
                <div className="p-5 space-y-3.5">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-white/10 space-y-1.5">
                      <div className="text-xs font-extrabold text-indigo-300 flex items-center gap-1.5">
                        <PrinterIcon className="h-4 w-4" />
                        Mosaico A4 de Secretaria (8 ou 10/folha)
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        O formato compacto clássico que todo diretor e secretário ama: 10 agendas docentes completas em uma
                        única folha A4 nítida, pronta para mural ou pasta da coordenação.
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-white/10 space-y-1.5">
                      <div className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                        <DocumentTextIcon className="h-4 w-4" />
                        Ficha Docente c/ Canhoto de Assinatura
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Imprime 2 professores por folha A4 já com termo formal de ciência de carga horária e linha pontilhada
                        para assinatura no início do semestre.
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-white/10 space-y-1.5">
                      <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                        <BuildingLibraryIcon className="h-4 w-4" />
                        Cartaz Porta de Sala &amp; Mural Panorâmico
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        1 turma por página com tipografia grande para colar na porta de cada sala de aula + visão panorâmica
                        geral da escola e planilha Excel (.xlsx).
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-950 border border-white/10 space-y-1.5">
                      <div className="text-xs font-extrabold text-purple-300 flex items-center gap-1.5">
                        <ArrowsRightLeftIcon className="h-4 w-4" />
                        Substituição de Afastamento em 1 Clique
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Professor entrou de atestado ou licença em abril? Substitua o titular pelo novo docente em 1 clique com
                        log de auditoria e botão de desfazer.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          MODAL DE VÍDEO DEMO (ATIVO QUANDO YOUTUBE_DEMO_EMBED_URL ESTIVER CONFIGURADA)
         ===================================================================== */}
      {videoAberto && YOUTUBE_DEMO_EMBED_URL && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setVideoAberto(false)}
        >
          <div
            className="w-full max-w-4xl bg-slate-900 rounded-3xl border border-white/20 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
              <span className="text-xs font-extrabold text-white">
                Demonstração Oficial • Educa Horários na Prática
              </span>
              <button
                type="button"
                onClick={() => setVideoAberto(false)}
                className="text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                ✕ Fechar
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={`${YOUTUBE_DEMO_EMBED_URL}&autoplay=1`}
                title="Demonstração Educa Horários"
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VITRINE EM VÍDEO FULL HD (2 MINUTOS — CARREGAMENTO INSTANTÂNEO 0ms)
         ===================================================================== */}
      {YOUTUBE_DEMO_EMBED_URL && (
        <section
          id="demonstracao-video"
          className="py-12 sm:py-16 bg-gradient-to-b from-slate-950 via-indigo-950/25 to-slate-950 border-b border-white/10"
        >
          <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
            <div className="text-center space-y-2 max-w-3xl mx-auto">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/35 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                <PlayCircleIcon className="h-4 w-4" />
                Demonstração Real • 2 Minutos • Full HD
              </span>
              <h2 className="text-xl sm:text-3xl font-extrabold text-white">
                Veja 600 aulas em 20 turmas fechando em 100% — do Setup Rápido aos PDFs A4 e Excel
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Sem cortes mágicos: telas reais do sistema rodando direto no navegador, sem instalar nada no Windows.
              </p>
            </div>

            <div className="rounded-3xl bg-slate-900/95 border border-amber-400/30 shadow-2xl shadow-indigo-950/70 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-950/90 border-b border-white/10 flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80 shrink-0" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80 shrink-0" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80 shrink-0" />
                  <span className="ml-1.5 font-bold text-slate-300 truncate">
                    Educa Horários 2027 • Demonstração Oficial Completa
                  </span>
                </div>
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 font-extrabold text-[10px]">
                  2:09 • 1080p
                </span>
              </div>

              <div className="relative aspect-video w-full bg-slate-950">
                {videoInlineAtivo ? (
                  <iframe
                    src={`${YOUTUBE_DEMO_EMBED_URL}&autoplay=1`}
                    title="Educa Horários 2027: Como Fechar 100% do Horário Escolar em Minutos"
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      registrarBeaconFunil(
                        "CLICK_VIDEO_DEMO",
                        `Player Principal • ~${turmasSimuladas}t${
                          escolaPersonalizada ? ` • ${escolaPersonalizada}` : ""
                        }`
                      );
                      setVideoInlineAtivo(true);
                    }}
                    aria-label="Reproduzir vídeo de demonstração do Educa Horários"
                    className="group relative w-full h-full block text-left cursor-pointer overflow-hidden"
                  >
                    <img
                      src={
                        thumbVideoFallback
                          ? `https://i.ytimg.com/vi/${YOUTUBE_VIDEO_ID}/hqdefault.jpg`
                          : `https://i.ytimg.com/vi/${YOUTUBE_VIDEO_ID}/maxresdefault.jpg`
                      }
                      onError={() => setThumbVideoFallback(true)}
                      alt="Demonstração Oficial Educa Horários 2027"
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent flex flex-col items-center justify-center p-4">
                      <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-full bg-amber-400 group-hover:bg-amber-300 text-slate-950 flex items-center justify-center shadow-2xl shadow-amber-500/50 ring-8 ring-amber-400/25 transition-transform duration-200 group-hover:scale-110">
                        <svg viewBox="0 0 24 24" fill="currentColor" className="h-8 w-8 sm:h-10 sm:w-10 ml-1">
                          <path d="M8 5.14v14l11-7-11-7z" />
                        </svg>
                      </div>
                      <span className="mt-3 px-3.5 py-1.5 rounded-full bg-slate-950/90 border border-amber-400/50 text-xs sm:text-sm font-extrabold text-white shadow-lg">
                        ▶ Toque para assistir na prática (2m09s)
                      </span>
                    </div>
                  </button>
                )}
              </div>

              <div className="p-3.5 sm:p-4 bg-slate-950/85 border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-slate-300">
                  <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">00:23 Setup BNCC s/ CPF</span>
                  <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">00:39 600 Aulas 100%</span>
                  <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">01:13 Mosaico A4 &amp; Mural</span>
                  <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">01:38 Excel 4 Abas</span>
                </div>
                <button
                  type="button"
                  onClick={() => irParaCriarConta()}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-extrabold text-xs shadow-lg transition cursor-pointer"
                >
                  <span>Testar Grátis na Minha Escola</span>
                  <ArrowRightIcon className="h-4 w-4 stroke-[2.5]" />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          SEÇÃO DOR REAL DE JANEIRO (POR QUE OS COORDENADORES ESTÃO MIGRANDO)
         ===================================================================== */}
      <section className="py-16 sm:py-20 bg-slate-900/60 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="max-w-3xl mx-auto text-center space-y-3">
            <span className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
              O Fim do Sofrimento Todo Mês de Janeiro e Julho
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold">
              Você reconhece algum destes 4 pesadelos na véspera da volta às aulas?
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              Softwares desenhados nos anos 90 cumpriram seu papel, mas a complexidade das escolas atuais mudou — e o seu
              fim de semana não precisa mais pagar essa conta.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                num: "01",
                titulo: "O pesadelo dos 96% sem explicação",
                desc: "O programa antigo roda por horas, para faltando 5 aulas e não diz quem está bloqueando quem. Você mexe numa aula e estraga outras quatro.",
              },
              {
                num: "02",
                titulo: "Refém de 1 único PC com Windows",
                desc: "O arquivo e a licença ficam presos num computador antigo da secretaria. Se formatar o PC ou você precisar ajustar de casa no domingo, trava tudo.",
              },
              {
                num: "03",
                titulo: "Professores reclamando de 'janelas'",
                desc: "A grade fecha, mas deixa o professor esperando 2 horários vazios sem receber no meio da manhã — gerando desgaste imediato na sala dos professores.",
              },
              {
                num: "04",
                titulo: "Eletivas, Semestral e Multi-Turno",
                desc: "Sincronizar turmas unidas, blocos de 1º/2º semestre, coordenação por área e professores que lecionam à noite e de manhã vira um campo minado.",
              },
            ].map((item) => (
              <div
                key={item.num}
                className="p-6 rounded-3xl bg-slate-950/90 border border-white/10 space-y-3 hover:border-amber-400/40 transition"
              >
                <span className="inline-block text-xs font-extrabold px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-400/30">
                  PROBLEMA {item.num}
                </span>
                <h3 className="text-base font-extrabold text-white">{item.titulo}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          MATRIZ COMPARATIVA DIRETA (LEGADOS / URÂNIA vs PLANILHA vs EDUCA HORÁRIOS)
         ===================================================================== */}
      <section id="comparativo" className="py-16 sm:py-24 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="max-w-3xl mx-auto text-center space-y-3">
            <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-300">
              Comparativo Técnico Transparente
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold">
              Por que diretores veteranos estão trocando softwares instalados pelo Educa Horários Web
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              Compare critério por critério o que muda na rotina da direção, coordenação e secretaria escolar:
            </p>
          </div>

          {/* VISÃO MOBILE (< 768px): Cards Comparativos Verticais Nativos (Zero Rolagem Horizontal!) */}
          <div className="md:hidden space-y-3">
            {MATRIZ_COMPARATIVA.map((row) => (
              <div
                key={`mob-comp-${row.criterio}`}
                className="p-4 rounded-2xl bg-slate-900/90 border border-white/15 space-y-2.5"
              >
                <div className="text-sm font-extrabold text-white">{row.criterio}</div>
                <div className="flex items-start gap-2 text-xs text-rose-200/85 bg-rose-500/10 border border-rose-400/20 rounded-xl p-2.5">
                  <XCircleIcon className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-extrabold text-rose-300 uppercase text-[10px] block">
                      Programas Antigos (.exe / Urânia)
                    </span>
                    <span>{row.legado}</span>
                  </div>
                </div>
                <div className="flex items-start gap-2 text-xs text-emerald-100 bg-emerald-500/15 border border-emerald-400/35 rounded-xl p-2.5">
                  <CheckCircleIcon className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-extrabold text-emerald-300 uppercase text-[10px] block">
                      ⚡ Educa Horários (100% Web)
                    </span>
                    <span className="font-semibold">{row.educa}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* VISÃO DESKTOP (>= 768px): Matriz Comparativa Completa de 4 Colunas */}
          <div className="hidden md:block overflow-x-auto rounded-3xl border border-white/15 bg-slate-900/70 shadow-2xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/15 bg-slate-950/90 text-xs uppercase tracking-wider">
                  <th className="p-4 sm:p-5 text-slate-300 font-extrabold w-[22%]">Critério Real da Escola</th>
                  <th className="p-4 sm:p-5 text-slate-400 font-bold w-[26%]">
                    <div className="flex items-center gap-1.5">
                      <ComputerDesktopIcon className="h-4 w-4 text-rose-400" />
                      <span>Softwares Antigos (.exe Windows / ex.: Urânia)</span>
                    </div>
                  </th>
                  <th className="p-4 sm:p-5 text-slate-400 font-bold w-[20%]">Planilha / Quadro Manual</th>
                  <th className="p-4 sm:p-5 text-emerald-300 font-extrabold w-[32%] bg-emerald-500/10 border-l border-emerald-400/30">
                    ⚡ Educa Horários (100% Web)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-xs">
                {MATRIZ_COMPARATIVA.map((row) => (
                  <tr key={row.criterio} className="hover:bg-white/[0.02] transition">
                    <td className="p-4 sm:p-5 font-extrabold text-white">{row.criterio}</td>
                    <td className="p-4 sm:p-5 text-slate-300 leading-relaxed">
                      <div className="flex items-start gap-2">
                        <XCircleIcon className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                        <span>{row.legado}</span>
                      </div>
                    </td>
                    <td className="p-4 sm:p-5 text-slate-400 leading-relaxed">{row.manual}</td>
                    <td className="p-4 sm:p-5 text-emerald-100 font-semibold leading-relaxed bg-emerald-500/[0.06] border-l border-emerald-400/25">
                      <div className="flex items-start gap-2">
                        <CheckCircleIcon className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{row.educa}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* =====================================================================
          OS 6 DIFERENCIAIS EXCLUSIVOS EDUCA HORÁRIOS
         ===================================================================== */}
      <section id="diferenciais" className="py-16 sm:py-24 bg-slate-900/50 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="max-w-3xl mx-auto text-center space-y-3">
            <span className="text-xs font-extrabold uppercase tracking-widest text-indigo-300">
              Engenharia de Ponta para Gestão Escolar
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold">
              6 recursos que transformam semanas de desgaste em 15 minutos de precisão
            </h2>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {DIFERENCIAIS_CARDS.map((card) => {
              const Icon = card.icone;
              return (
                <div
                  key={card.titulo}
                  className="p-6 rounded-3xl bg-slate-950 border border-white/10 flex flex-col justify-between gap-4 hover:border-white/25 transition shadow-xl"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-gradient-to-r border ${card.cor}`}
                      >
                        {card.badge}
                      </span>
                      <div className="h-10 w-10 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center">
                        <Icon className="h-5 w-5 text-white" />
                      </div>
                    </div>
                    <h3 className="text-lg font-extrabold text-white leading-snug">{card.titulo}</h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{card.texto}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          COMO FUNCIONA EM 3 PASSOS (DO ZERO À GRADE 100% EM MENOS DE 10 MINUTOS)
         ===================================================================== */}
      <section id="como-funciona" className="py-16 sm:py-20 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="max-w-3xl mx-auto text-center space-y-3">
            <span className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
              Implantação Relâmpago • Zero Burocracia
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold">
              Do cadastro à primeira grade 100% fechada em menos de 10 minutos
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                passo: "PASSO 1 • 2 MINUTOS",
                titulo: "Setup Rápido BNCC (Mesmo sem CPF dos Professores)",
                desc: "Escolha o segmento da escola (Fundamental, Médio, Semestral ou Integral) e a quantidade de turmas. O sistema monta automaticamente disciplinas, cargas e vagas docentes genéricas (Prof_MAT_1, Prof_PORT_1) ou importa da sua planilha.",
              },
              {
                passo: "PASSO 2 • 3 MINUTOS",
                titulo: "Marque Restrições, Folgas, Polos e Salas",
                desc: "Indique de forma visual quem não trabalha em determinado dia/horário, dias de coordenação por área, aulas duplas e eventuais turmas unidas (Eletivas). O validador avisa antes mesmo de gerar se houver conta impossível.",
              },
              {
                passo: "PASSO 3 • SEGUNDOS",
                titulo: "Gere em 100%, Compare Cenários A/B/C e Imprima",
                desc: "Rode o motor inteligente, aplique o Otimizador Pós-100% para zerar janelas, audite o resultado na tela e ative sua Licença Anual para exportar todos os PDFs Vetoriais A4 (Mosaico 10/folha, Canhotos, Mural) e Excel.",
              },
            ].map((etapa, idx) => (
              <div
                key={etapa.passo}
                className="relative p-6 rounded-3xl bg-gradient-to-b from-slate-900 to-slate-950 border border-white/15 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    {etapa.passo}
                  </span>
                  <span className="h-8 w-8 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 font-extrabold text-xs flex items-center justify-center">
                    {idx + 1}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-white">{etapa.titulo}</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{etapa.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SIMULADOR INTERATIVO DE PORTE & TABELA TRANSPARENTE DE PLANOS ANUAIS
         ===================================================================== */}
      <section id="planos" className="py-16 sm:py-24 bg-gradient-to-b from-slate-900/80 to-slate-950 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
          <div className="max-w-3xl mx-auto text-center space-y-3">
            <span className="inline-block px-3.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
              {precificacao?.lote_fundador_badge || "CONDIÇÃO ESPECIAL SAFRA 2027 • ANUIDADE FIXA SEM MENSALIDADE SURPRESA"}
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold">
              Mais barato que 1 único dia de retrabalho da sua coordenação
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              Licença anual completa (365 dias) com <strong>gerações ilimitadas</strong>, substituição docente o ano inteiro,
              cenários A/B/C e todos os relatórios A4 + Excel liberados.
            </p>
          </div>

          {/* Faixa de Ancoragem Real de Mercado (Educa quem nunca pediu orçamento em sistemas .exe tradicionais) */}
          <div className="max-w-4xl mx-auto p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-amber-500/12 via-indigo-950/70 to-emerald-500/12 border border-amber-400/35 shadow-xl">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  📊 Comparativo Real de Mercado (Safra 2027)
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  Softwares tradicionais de horário instalados no Windows (<code className="text-amber-200 font-bold">.exe</code>) operam com preço fechado sob orçamento telefônico cobrando entre{" "}
                  <strong className="text-rose-300 line-through">R$ 3.200,00 e R$ 4.500,00/ano</strong> para uma escola de ~40 turmas. No{" "}
                  <strong className="text-white">Educa Horários</strong>, você testa grátis sem compromisso e economiza{" "}
                  <strong className="text-emerald-300">mais de 60%</strong> com tabela pública transparente, Proposta Oficial A4 e Nota Fiscal.
                </p>
              </div>
              <div className="shrink-0 px-4 py-2.5 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-center self-stretch md:self-center flex flex-col justify-center">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-200">
                  Economia Real
                </span>
                <span className="text-lg sm:text-xl font-black text-emerald-300">
                  Até -62% / ano
                </span>
              </div>
            </div>
          </div>

          {/* Calculadora Interativa de Porte da Escola */}
          <div className="max-w-4xl mx-auto p-6 sm:p-8 rounded-3xl bg-slate-900 border border-indigo-400/35 shadow-2xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-300">
                  Simulador Instantâneo de Enquadramento
                </div>
                <h3 className="text-lg sm:text-xl font-extrabold text-white mt-0.5">
                  Quantas turmas ativas sua escola possui em 2027?
                </h3>
              </div>

              {/* Seletor Particular vs Pública (pré-preenche o cadastro!) */}
              <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-white/10 self-start">
                {[
                  { id: "particular", label: "🏫 Particular" },
                  { id: "publica", label: "🏛️ Pública" },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setNaturezaSimulada(op.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                      naturezaSimulada === op.id
                        ? "bg-indigo-600 text-white shadow"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-300 font-semibold">Arraste ou escolha um porte rápido:</span>
                <span className="px-3.5 py-1 rounded-xl bg-amber-400 text-slate-950 font-extrabold text-base">
                  {turmasSimuladas} {turmasSimuladas === 1 ? "turma" : "turmas"}
                </span>
              </div>

              <input
                type="range"
                min={4}
                max={100}
                value={turmasSimuladas}
                onChange={(e) => setTurmasSimuladas(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer h-2 bg-slate-800 rounded-lg"
              />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {[
                  { label: "Até 10 turmas", val: 10 },
                  { label: "20 turmas", val: 20 },
                  { label: "28 turmas", val: 28 },
                  { label: "45 turmas", val: 45 },
                  { label: "75 turmas", val: 75 },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setTurmasSimuladas(preset.val)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      turmasSimuladas === preset.val
                        ? "bg-amber-400/20 border-amber-400 text-amber-200"
                        : "bg-slate-950 border-white/10 text-slate-400 hover:text-white"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {planoRecomendado && (
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-indigo-500/15 to-slate-950 border border-emerald-400/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-extrabold text-emerald-300 uppercase tracking-wider">
                    ✓ Plano Ideal para {turmasSimuladas} Turmas: {planoRecomendado.nome_plano}
                  </div>
                  <div className="text-xs text-slate-200">
                    Equivale a apenas{" "}
                    <strong className="text-amber-300 text-sm">{formatBRLDecimais(custoPorTurmaMes)} por turma/mês</strong>{" "}
                    — com 12 meses de uso ilimitado e Orçamento Oficial em PDF em 1 clique.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => irParaCriarConta(planoRecomendado.codigo)}
                  className="w-full sm:w-auto shrink-0 px-5 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-extrabold text-xs shadow-lg transition cursor-pointer"
                >
                  Testar Grátis neste Porte →
                </button>
              </div>
            )}
          </div>

          {/* Grid dos 4 Planos Anuais */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {planos.map((p) => {
              const isRecomendado = planoRecomendado?.codigo === p.codigo;
              const isDestaque = Boolean(p.destaque);
              return (
                <div
                  key={p.codigo}
                  className={`relative rounded-3xl p-6 flex flex-col justify-between border transition ${
                    isRecomendado
                      ? "bg-gradient-to-b from-indigo-900/60 to-slate-950 border-amber-400 shadow-2xl shadow-amber-500/15 scale-[1.01]"
                      : isDestaque
                      ? "bg-slate-900/90 border-indigo-400/50"
                      : "bg-slate-950/90 border-white/15"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-300">
                        {p.min_turmas} a {p.max_turmas} turmas
                      </span>
                      {isRecomendado ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                          SEU PORTE
                        </span>
                      ) : isDestaque ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-[10px] font-extrabold">
                          MAIS ESCOLHIDO
                        </span>
                      ) : null}
                    </div>

                    <div>
                      <h3 className="text-lg font-extrabold text-white">{p.nome_plano}</h3>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">{p.descricao}</p>
                    </div>

                    <div className="pt-2 border-t border-white/10">
                      {Number(p.valor_ancora) > Number(p.valor_anual) && (
                        <div className="text-xs text-slate-400 line-through">
                          De {formatBRL(p.valor_ancora)}/ano
                        </div>
                      )}
                      <div className="flex items-baseline gap-1 mt-0.5">
                        <span className="text-3xl font-extrabold text-emerald-300">
                          {formatBRL(p.valor_anual)}
                        </span>
                        <span className="text-xs text-slate-300 font-semibold">/ano</span>
                      </div>
                      <div className="text-[11px] text-blue-200/75 mt-1">
                        Equivale a {formatBRL(Math.round(Number(p.valor_anual || 0) / 12))}/mês na anuidade
                      </div>
                    </div>

                    <ul className="space-y-2 text-xs text-slate-200 pt-2">
                      <li className="flex items-center gap-2">
                        <CheckCircleIcon className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span>Até <strong>{p.max_turmas} turmas ativas</strong></span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircleIcon className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span>Diagnóstico 1-Clique + Zero Janelas</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircleIcon className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span>Polos Eletivas, Semestral &amp; Integral</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircleIcon className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span>Cenários A/B/C &amp; Substituição 1-Clique</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircleIcon className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span>PDFs A4 (Mosaico 10/folha) + Excel</span>
                      </li>
                    </ul>
                  </div>

                  <div className="pt-6 space-y-2">
                    <button
                      type="button"
                      onClick={() => irParaCriarConta(p.codigo)}
                      className={`w-full py-3 rounded-xl font-extrabold text-xs transition cursor-pointer ${
                        isRecomendado
                          ? "bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg"
                          : "bg-white/10 hover:bg-white/20 text-white border border-white/15"
                      }`}
                    >
                      Começar Teste Grátis →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Faixa de Garantias Comerciais & Formas de Pagamento */}
          <div className="grid md:grid-cols-3 gap-4 pt-2 text-xs">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3">
              <DocumentTextIcon className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold text-white">Orçamento / Proposta em PDF em 1 Clique</div>
                <p className="text-slate-300 mt-0.5">
                  Precisa submeter o valor à mantenedora, direção ou conselho? Gere a Proposta Comercial Oficial timbrada
                  direto no sistema antes de pagar.
                </p>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3">
              <BoltIcon className="h-5 w-5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold text-white">PIX Instantâneo, Cartão ou Boleto FEBRABAN</div>
                <p className="text-slate-300 mt-0.5">
                  Pagou via PIX? O sistema audita a liquidação ao vivo e destrava todas as impressões A4 e Excel da sua
                  escola na mesma hora, inclusive fim de semana.
                </p>
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-start gap-3">
              <CalendarDaysIcon className="h-5 w-5 text-indigo-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-extrabold text-white">Cobertura Completa por 365 Dias</div>
                <p className="text-slate-300 mt-0.5">
                  Cobre a montagem inicial de janeiro/fevereiro, a virada do 2º semestre em julho e todas as trocas de
                  professores ao longo do ano letivo.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BLOCO DE AUTORIDADE LOCAL DF — "DESAFIO DA GRADE TRAVADA"
         ===================================================================== */}
      <section className="py-16 sm:py-20 border-b border-white/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <div className="p-6 sm:p-10 rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-emerald-950/70 border border-amber-400/40 shadow-2xl grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 items-center">
            <div className="min-w-0 md:col-span-8 space-y-3">
              <span className="inline-block px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[11px] font-extrabold uppercase tracking-wider">
                Atendimento Direto em Brasília / DF • Desafio Real
              </span>
              <h2 className="text-xl sm:text-3xl font-extrabold text-white leading-tight">
                Sua grade do ano passado deu dor de cabeça ou você quer ver o sistema rodando ao vivo em 10 minutos?
              </h2>
              <p className="text-sm text-blue-100/90 leading-relaxed">
                Você tem duas opções agora: criar seu ambiente gratuito em 2 minutos e testar por conta própria, ou chamar
                nossa equipe de Brasília no WhatsApp para uma demonstração prática e objetiva direto no porte da sua escola.
              </p>
            </div>
            <div className="min-w-0 md:col-span-4 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => irParaCriarConta()}
                className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-extrabold text-sm shadow-lg transition cursor-pointer"
              >
                Criar Conta Grátis Agora →
              </button>
              <a
                href={buildHorariosWhatsAppUrl(
                  `Olá! Sou gestor(a)${
                    escolaPersonalizada ? ` (${escolaPersonalizada})` : ""
                  } de uma escola (${naturezaSimulada === "publica" ? "Pública" : "Particular"}, ~${turmasSimuladas} turmas) e gostaria de agendar uma demonstração rápida de 10 minutos do Educa Horários.`
                )}
                onClick={() =>
                  registrarBeaconFunil(
                    "CLICK_WHATSAPP",
                    `Agendar Demo • ${turmasSimuladas}t (${naturezaSimulada})`
                  )
                }
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 px-5 rounded-2xl bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-lg transition"
              >
                <WhatsAppSvgIcon className="h-4 w-4 text-slate-950 shrink-0" />
                <span>Agendar Demo 10 min no WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          FAQ ESTRATÉGICO (QUEBRA DAS 7 OBJEÇÕES DE QUEM USA URÂNIA HÁ ANOS)
         ===================================================================== */}
      <section id="faq" className="py-16 sm:py-24 border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-10">
          <div className="text-center space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-widest text-indigo-300">
              Perguntas Frequentes de Diretores e Coordenadores
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold">
              Tudo o que você precisa saber antes de montar seu horário 2027
            </h2>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const aberta = faqAberta === idx;
              return (
                <div
                  key={item.pergunta}
                  className="rounded-2xl bg-slate-900/80 border border-white/10 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setFaqAberta(aberta ? -1 : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-white/[0.03] transition"
                  >
                    <span className="text-sm sm:text-base font-extrabold text-white">
                      {item.pergunta}
                    </span>
                    <ChevronDownIcon
                      className={`h-5 w-5 text-amber-300 shrink-0 transition-transform ${
                        aberta ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {aberta && (
                    <div className="px-5 pb-5 text-xs sm:text-sm text-slate-300 leading-relaxed border-t border-white/5 pt-3">
                      {item.resposta}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          RODAPÉ INSTITUCIONAL
         ===================================================================== */}
      <footer className="pt-10 pb-24 sm:pb-12 bg-slate-950 text-slate-400 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-amber-400 to-indigo-600 flex items-center justify-center">
              <ClockIcon className="h-4 w-4 text-slate-950 stroke-[2.5]" />
            </div>
            <div>
              <span className="font-extrabold text-white">Educa Horários</span> • Produto Oficial{" "}
              <Link to="/" className="text-blue-300 hover:underline">
                Educa.Melhor
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link to="/horarios/criar-conta" className="hover:text-white transition">
              Criar Conta Grátis
            </Link>
            <span>•</span>
            <Link to="/login" className="hover:text-white transition">
              Login da Escola
            </Link>
            <span>•</span>
            <Link to="/suporte" className="hover:text-white transition">
              Suporte
            </Link>
            <span>•</span>
            <Link to="/privacidade" className="hover:text-white transition">
              Privacidade
            </Link>
          </div>

          <div className="text-slate-500 text-center">
            © {new Date().getFullYear()} Educa.Melhor • Brasília/DF • WhatsApp {WHATSAPP_COMERCIAL_DISPLAY}
          </div>
        </div>
      </footer>

      {/* =====================================================================
          BOTÃO FLUTUANTE WHATSAPP (APARECE APENAS APÓS ROLAR O HERO — ZERO SOBREPOSIÇÃO NO IPHONE!)
         ===================================================================== */}
      {mostrarWhatsAppFlutuante && (
        <a
          href={buildHorariosWhatsAppUrl(
            `Olá! Vim pela página do Educa Horários${
              escolaPersonalizada ? ` (${escolaPersonalizada})` : ""
            } e gostaria de tirar uma dúvida rápida (escola com ~${turmasSimuladas} turmas).`
          )}
          onClick={() =>
            registrarBeaconFunil("CLICK_WHATSAPP", `Botão Flutuante • ${turmasSimuladas}t`)
          }
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Falar com Especialista Educa Horários no WhatsApp"
          style={{
            bottom: "max(1.15rem, calc(env(safe-area-inset-bottom, 0px) + 0.85rem))",
          }}
          className="fixed right-4 sm:right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#25D366] hover:bg-[#20bd5a] text-slate-950 font-extrabold text-xs shadow-2xl shadow-emerald-500/40 border border-emerald-200 transition hover:scale-105"
        >
          <WhatsAppSvgIcon className="h-4 w-4 text-slate-950 shrink-0" />
          <span className="hidden sm:inline">Dúvidas? WhatsApp Especialista</span>
          <span className="sm:hidden">WhatsApp DF</span>
        </a>
      )}
    </div>
  );
}
