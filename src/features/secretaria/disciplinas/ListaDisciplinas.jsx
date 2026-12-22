import React, { useState, useEffect, useCallback } from 'react';
import api from '../../../services/api';
import { TrashIcon, PlusIcon } from '@heroicons/react/24/solid';
import DisciplinaForm from './DisciplinaForm';
import { PencilSquareIcon, ExclamationTriangleIcon } from "@heroicons/react/24/solid";
import { resolverSiglaDisciplina } from "../horarios/disciplinaSiglaHelper";

// ── Cores dos badges de etapa ────────────────────────────────────────────────
const ETAPA_STYLE = {
  INFANTIL:    { background: '#e0f2fe', color: '#0369a1', border: '1px solid #7dd3fc' },
  FUNDAMENTAL: { background: '#dcfce7', color: '#15803d', border: '1px solid #86efac' },
  'MÉDIO':     { background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d' },
  GERAL:       { background: '#f3f4f6', color: '#6b7280', border: '1px solid #d1d5db' },
};

// ── Cores dos badges de turno ─────────────────────────────────────────────────
const TURNO_STYLE = {
  DIURNO:     { background: '#f0f9ff', color: '#0369a1', border: '1px solid #7dd3fc' },
  INTEGRAL:   { background: '#fffbeb', color: '#b45309', border: '1px solid #fcd34d' },
  MATUTINO:   { background: '#ecfdf5', color: '#047857', border: '1px solid #6ee7b7' },
  VESPERTINO: { background: '#eff6ff', color: '#1d4ed8', border: '1px solid #93c5fd' },
  NOTURNO:    { background: '#1e1b4b', color: '#c7d2fe', border: '1px solid #4338ca' },
};

// ── Padrão Oficial SEEDF (EDUCADF) ───────────────────────────────────────────
const SEEDF_PADRAO_OPCOES = [
  'LÍNGUA PORTUGUESA',
  'MATEMÁTICA',
  'CIÊNCIAS NATURAIS',
  'HISTÓRIA',
  'GEOGRAFIA',
  'ARTES',
  'EDUCAÇÃO FÍSICA',
  'LEM/INGLÊS',
  'LEM/ESPANHOL',
  'PARTE DIVERSIFICADA I',
  'PARTE DIVERSIFICADA II',
  'PARTE DIVERSIFICADA III',
  'PRÁTICAS DE LEITURA E ESCRITA',
  'PRÁTICAS DE MATEMÁTICA',
  'PROJETO INTEGRADOR',
  'ENSINO RELIGIOSO',
  'BIOLOGIA',
  'FÍSICA',
  'QUÍMICA',
  'FILOSOFIA',
  'SOCIOLOGIA'
];

const sugerirPadraoOficial = (nomeLocal) => {
  const n = (nomeLocal || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .toUpperCase().trim();

  // 1) Novos componentes específicos da Parte Diversificada (SEEDF 2027) avaliados ANTES dos radicais BNCC
  if (/\bPRATICAS?\s+DE\s+(?:LEITURA|LINGUA\s+PORTUGUESA|PORTUGUES)\b/i.test(n) || /\bLEITURA\s+E\s+ESCRITA\b/i.test(n)) {
    return 'PRÁTICAS DE LEITURA E ESCRITA';
  }
  if (/\bPRATICAS?\s+DE\s+MATEM/i.test(n)) {
    return 'PRÁTICAS DE MATEMÁTICA';
  }
  if (/\bPROJETOS?\s+INTEGRADOR(?:ES)?\b/i.test(n)) {
    return 'PROJETO INTEGRADOR';
  }

  if (/PORTUGU/i.test(n) && !/\b(?:OFICINA|PRATICAS?)\b/i.test(n)) return 'LÍNGUA PORTUGUESA';
  if (/MATEM/i.test(n) && !/\b(?:OFICINA|FINANCEIRA|APLICADA|PRATICAS?)\b/i.test(n)) return 'MATEMÁTICA';
  if (/CIEN/i.test(n) && !/\b(?:SOCIAIS|COMPUTACAO|HUMANAS|PRATICAS?)\b/i.test(n)) return 'CIÊNCIAS NATURAIS';
  if (/HIST/i.test(n) && !/\bARTE/i.test(n)) return 'HISTÓRIA';
  if (/GEOG/i.test(n)) return 'GEOGRAFIA';
  if (/\bARTES?\b/i.test(n) && !/HIST/i.test(n) && !/\bPRATICAS?\b/i.test(n)) return 'ARTES';
  if (/\bFISIC/i.test(n) && /\b(?:ED|EDUC|EDUCACAO)\b/i.test(n)) return 'EDUCAÇÃO FÍSICA';
  if (/\bFISIC/i.test(n) && !/\b(?:ED|EDUC|EDUCACAO|PRATICAS?)\b/i.test(n) && !/QUIM/i.test(n)) return 'FÍSICA';
  if (/INGL/i.test(n) && !/\b(?:OFICINA|PRATICAS?)\b/i.test(n)) return 'LEM/INGLÊS';
  if (/ESPAN/i.test(n) && !/\b(?:OFICINA|PRATICAS?)\b/i.test(n)) return 'LEM/ESPANHOL';
  if (/RELIG/i.test(n)) return 'ENSINO RELIGIOSO';
  if (/BIOL/i.test(n) && !/\bPRATICAS?\b/i.test(n)) return 'BIOLOGIA';
  if (/\bQUIMIC/i.test(n) && !/\bPRATICAS?\b/i.test(n) && !/FISIC/i.test(n) && !/BIOQUIM/i.test(n)) return 'QUÍMICA';
  if (/FILOS/i.test(n)) return 'FILOSOFIA';
  if (/SOCIO/i.test(n) && !/\bCIENCIAS\b/i.test(n)) return 'SOCIOLOGIA';
  if (/(?:DIVERSIFICAD|PRATICA ESTUDANTIL|\bPD\b|\bPD[123]\b)/i.test(n)) {
    if (/\b(?:III|3)\b/i.test(n) || /\bPD\s*3\b/i.test(n)) return 'PARTE DIVERSIFICADA III';
    if (/\b(?:II|2)\b/i.test(n) || /\bPD\s*2\b/i.test(n)) return 'PARTE DIVERSIFICADA II';
    if (/\b(?:I|1)\b/i.test(n) || /\bPD\s*1\b/i.test(n) || /PRATICA ESTUDANTIL/i.test(n)) return 'PARTE DIVERSIFICADA I';
  }
  return '';
};

function EtapaBadge({ etapa }) {
  const st = ETAPA_STYLE[etapa?.toUpperCase()] || ETAPA_STYLE.GERAL;
  const label = etapa
    ? etapa.charAt(0).toUpperCase() + etapa.slice(1).toLowerCase()
    : 'Geral';
  return (
    <span style={{ ...st, display:'inline-block', padding:'2px 10px', borderRadius:20, fontSize:12, fontWeight:600 }}>
      {label}
    </span>
  );
}

function TurnoBadge({ turno }) {
  const TURNO_LABELS = { DIURNO:'Diurno', INTEGRAL:'Integral', MATUTINO:'Matutino', VESPERTINO:'Vespertino', NOTURNO:'Noturno' };
  const st = TURNO_STYLE[turno?.toUpperCase()] || TURNO_STYLE.INTEGRAL;
  return (
    <span style={{ ...st, display:'inline-block', padding:'2px 10px', borderRadius:20, fontSize:12, fontWeight:600 }}>
      {TURNO_LABELS[turno?.toUpperCase()] || turno || 'Integral'}
    </span>
  );
}

const TIPO_STYLE = {
  REGULAR:             { label: 'Regular', bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  PARTE_DIVERSIFICADA: { label: 'Parte Diversificada', bg: '#fdf4ff', color: '#a21caf', border: '#f5d0fe' },
  IFA:                 { label: 'IFA', bg: '#fef3c7', color: '#b45309', border: '#fde68a' },
  PCA:                 { label: 'PCA', bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' },
  ELETIVA:             { label: 'Eletiva', bg: '#ecfeff', color: '#0e7490', border: '#a5f3fc' },
  PROJETO:             { label: 'Projeto', bg: '#f5f3ff', color: '#6d28d9', border: '#ddd6fe' },
};

function TipoBadge({ tipo }) {
  const conf = TIPO_STYLE[tipo] || TIPO_STYLE.REGULAR;
  return (
    <span style={{
      display: 'inline-block',
      padding: '2px 8px',
      borderRadius: 12,
      fontSize: 11,
      fontWeight: 600,
      background: conf.bg,
      color: conf.color,
      border: `1px solid ${conf.border}`
    }}>
      {conf.label}
    </span>
  );
}

// ── Helpers de comparação de nomes ───────────────────────────────────────────
function normalizeStr(str = '') {
  return str.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[\s_\-]/g, '');
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = a[i-1] === b[j-1]
        ? dp[i-1][j-1]
        : 1 + Math.min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]);
  return dp[m][n];
}

// ─────────────────────────────────────────────────────────────
export default function ListaDisciplinas() {
  const [disciplinas, setDisciplinas]   = useState([]);
  const [loading, setLoading]           = useState(true);
  const [search, setSearch]             = useState('');
  const [isFormOpen, setFormOpen]       = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [toDeleteDisciplina, setToDeleteDisciplina] = useState(null);
  const [editingDisciplina, setEditingDisciplina]   = useState(null);

  // ── Modal de confirmação de similaridade ──────────────────────────────────
  const [similarModal, setSimilarModal] = useState(null);
  // similarModal = { dadosPendentes, nomeExistente, mensagem } | null

  // Normalização / Mapeamento
  const [normEtapaFiltro, setNormEtapaFiltro] = useState('TODOS');
  const [isNormalizationOpen, setIsNormalizationOpen] = useState(false);
  const [normalizationMap, setNormalizationMap] = useState({});
  const [savingNormalization, setSavingNormalization] = useState(false);

  // Sincroniza o mapa de normalização ao carregar ou abrir o modal
  useEffect(() => {
    const initialMap = {};
    disciplinas.forEach((d) => {
      initialMap[d.id] = d.nome_oficial || "";
    });
    setNormalizationMap(initialMap);
  }, [disciplinas, isNormalizationOpen]);

  // Salva normalizações de disciplinas via PATCH individual por disciplina
  const handleSaveNormalization = async () => {
    setSavingNormalization(true);
    try {
      await Promise.all(
        disciplinas.map(d =>
          api.patch(`/api/disciplinas/${d.id}/nome-oficial`, {
            nome_oficial: normalizationMap[d.id] || ""
          })
        )
      );

      // Recarrega
      const { data } = await api.get('/api/disciplinas');
      setDisciplinas(data);
      setIsNormalizationOpen(false);
      setSuccessMessage("✅ Normalização das disciplinas salva com sucesso!");
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (err) {
      console.error("Erro ao salvar normalização de disciplinas:", err);
      alert("❌ Erro ao salvar normalização de disciplinas.");
    } finally {
      setSavingNormalization(false);
    }
  };

  // Sugere preenchimento automático das correspondências padrão da SEEDF
  const handleAutoPreencherSugestoes = () => {
    let alterados = 0;
    setNormalizationMap(prev => {
      const updated = { ...prev };
      disciplinas.forEach(d => {
        if (!updated[d.id] || updated[d.id].trim() === '') {
          const sug = sugerirPadraoOficial(d.disciplina || d.nome);
          if (sug) {
            updated[d.id] = sug;
            alterados++;
          }
        }
      });
      return updated;
    });
    if (alterados > 0) {
      setSuccessMessage(`⚡ ${alterados} disciplina(s) preenchida(s) com correspondências da SEEDF!`);
      setTimeout(() => setSuccessMessage(''), 3500);
    }
  };

// ─────────────────────────────────────────────────────────────
  useEffect(() => {
    async function load() {
      const { data } = await api.get('/api/disciplinas');
      setDisciplinas(data);
      setLoading(false);
    }
    load();
  }, []);


// ─────────────────────────────────────────────────────────────
  const normalize = (str = '') =>
    str.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

  const term = normalize(search).trim();

  // Aliases: permite digitar abreviações ou variações comuns
  const ETAPA_ALIASES = {
    'infantil': 'infantil',
    'fund': 'fundamental', 'fundamental': 'fundamental',
    'medio': 'medio', 'médio': 'medio', 'ensino medio': 'medio',
    'geral': 'geral',
  };
  const TURNO_ALIASES = {
    'diurno': 'diurno',
    'integral': 'integral', 'int': 'integral',
    'mat': 'matutino', 'matutino': 'matutino', 'manha': 'matutino', 'manhã': 'matutino',
    'vesp': 'vespertino', 'vespertino': 'vespertino', 'tarde': 'vespertino',
    'not': 'noturno', 'noturno': 'noturno', 'noite': 'noturno',
  };

  const matchesDisciplina = (d) => {
    if (!term) return true;
    const nome    = normalize(d.disciplina ?? d.nome ?? '');
    const abrev   = normalize(d.abreviatura ?? '');
    const tipo    = normalize(d.tipo ?? '');
    const oficial = normalize(d.nome_oficial ?? '');
    const canon   = normalize(d.codigo_canonico ?? '');
    return nome.includes(term) || abrev.includes(term) || tipo.includes(term) || oficial.includes(term) || canon.includes(term);
  };

// ─────────────────────────────────────────────────────────────

  // ── Executa o save real no backend ───────────────────────────────────────
  const _executarSave = async (dados) => {
    if (dados.id) {
      await api.put(`/api/disciplinas/${dados.id}`, dados);
    } else {
      await api.post('/api/disciplinas', dados);
    }
    const { data } = await api.get('/api/disciplinas');
    setDisciplinas(data);
    setSuccessMessage('✅ Disciplina salva com sucesso!');
    setTimeout(() => setSuccessMessage(''), 3000);
    setFormOpen(false);
    setEditingDisciplina(null);
  };

  // ── Verifica similaridade e salva (ou abre modal de confirmação) ──────────
  const handleSaveDisciplina = async (dados) => {
    setLoading(true);
    try {
      const nomeOriginal = dados.nome ?? dados.disciplina ?? '';
      const nomeNovo     = normalizeStr(nomeOriginal);

      for (const d of disciplinas) {
        if (dados.id && d.id === dados.id) continue;

        const nomeExistente = normalizeStr(d.nome ?? d.disciplina ?? '');

        // Regra 1: nome EXATAMENTE igual na mesma escola → bloqueia
        if (nomeNovo === nomeExistente) {
          setSimilarModal({
            tipo: 'exato',
            dadosPendentes: null,
            nomeExistente: d.nome || d.disciplina,
            sugestao: null,
            mensagem: `Já existe a disciplina "${d.nome || d.disciplina}" cadastrada nesta escola.`,
          });
          setLoading(false);
          return false;
        }

        // Regra 2: nome similar (Levenshtein ≤ 2) → abre modal de confirmação
        const dist = levenshtein(nomeNovo, nomeExistente);
        if (dist > 0 && dist <= 2) {
          setSimilarModal({
            tipo: 'similar',
            dadosPendentes: dados,
            nomeExistente: d.nome || d.disciplina,
            sugestao: null,
            mensagem: `O nome "${nomeOriginal.trim()}" é muito parecido com "${d.nome || d.disciplina}". Deseja continuar?`,
          });
          setLoading(false);
          return false;
        }
      }

      await _executarSave(dados);
      return true;
    } catch (err) {
      console.error(err);
      setSimilarModal({
        tipo: 'exato', dadosPendentes: null, nomeExistente: '', sugestao: null,
        mensagem: err?.response?.data?.message || err?.response?.data?.error || 'Erro ao salvar disciplina.',
      });
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmarSimilar = async () => {
    if (!similarModal?.dadosPendentes) { setSimilarModal(null); return; }
    setLoading(true);
    const pendente = similarModal.dadosPendentes;
    setSimilarModal(null);
    try {
      await _executarSave(pendente);
    } catch (err) {
      console.error(err);
      const msg = err?.response?.data?.message || err?.response?.data?.error || 'Erro ao salvar disciplina.';
      setSimilarModal({
        tipo: 'exato', dadosPendentes: null, nomeExistente: '', sugestao: null,
        mensagem: msg,
      });
    } finally {
      setLoading(false);
    }
  };

// ─────────────────────────────────────────────────────────────
  async function handleDeleteDisciplinaConfirmed() {


  if (!toDeleteDisciplina) return;
  setLoading(true);
  try {
    await api.delete(`/api/disciplinas/${toDeleteDisciplina.id}`);
    const { data } = await api.get("/api/disciplinas");
    setDisciplinas(data);
    setSuccessMessage("✅ Disciplina excluída com sucesso!");
    setTimeout(() => setSuccessMessage(""), 3000);
  } catch (err) {
    console.error(err);
    const msgBackend = err?.response?.data?.message;
    alert(msgBackend || "Erro ao excluir disciplina.");
  } finally {
    setLoading(false);
    setToDeleteDisciplina(null);
  }
}


// ─────────────────────────────────────────────────────────────
  return (
    <div className="p-6">
      <h2 className="text-xl font-semibold mb-4">Cadastro de Disciplinas</h2>

      {loading && <p className="text-gray-600">Carregando disciplinas...</p>}

      {!loading && (
        <>
          {/* Botão e campo de busca */}
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setFormOpen(true)}
                className="bg-blue-600 text-white px-4 py-2 rounded flex items-center gap-2 hover:bg-blue-700 font-semibold text-sm"
              >
                <PlusIcon className="w-5 h-5" />
                Adicionar Disciplina
              </button>
              {localStorage.getItem("modo_contratacao") !== "HORARIOS_STANDALONE" &&
                localStorage.getItem("escola_origem") !== "particular" &&
                (!localStorage.getItem("tipo_rede") || localStorage.getItem("tipo_rede") === "PUBLICA_SEEDF") && (
                <button
                  onClick={() => setIsNormalizationOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-white text-gray-800 rounded border border-gray-200 hover:bg-gray-50 transition shadow-sm font-bold text-sm shadow-inner"
                  title="Mapeamento e Normalização de Disciplinas"
                >
                  <span className="text-orange-500 font-extrabold tracking-tight">EDUCA.MELHOR</span>
                  <span className="text-gray-400 font-light">/</span>
                  <span className="text-emerald-500 font-extrabold tracking-tight">EDUCADF</span>
                </button>
              )}
            </div>

            <input
              type="text"
              placeholder="🔍 Buscar por disciplina, abreviatura ou padrão..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="border rounded p-2 w-80 placeholder-gray-500"
            />
          </div>



          {/* BANNER DE SUCESSO */}
          {successMessage && (
            <div className="mb-4 p-3 bg-green-100 border border-green-300 text-green-800 rounded">
              {successMessage}
            </div>
          )}



          {/* Tabela */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse mt-4">
              <thead className="bg-blue-100">
                <tr>
                  <th className="p-2.5 border text-center font-semibold text-blue-950">Disciplina</th>
                  <th className="p-2.5 border text-center font-semibold text-blue-950">Abreviatura</th>
                  <th className="p-2.5 border text-center font-semibold text-blue-950">Tipo</th>
                  {localStorage.getItem("modo_contratacao") !== "HORARIOS_STANDALONE" &&
                    localStorage.getItem("escola_origem") !== "particular" &&
                    (!localStorage.getItem("tipo_rede") || localStorage.getItem("tipo_rede") === "PUBLICA_SEEDF") && (
                    <th className="p-2.5 border text-center font-semibold text-blue-950">Padrão Oficial (EDUCADF)</th>
                  )}
                  <th className="p-2.5 border text-center font-semibold text-blue-950">Ações</th>
                </tr>
              </thead>
              <tbody>
                {disciplinas
                  .filter(matchesDisciplina)
                  .map(d => (
                    <tr key={d.id} className="hover:bg-blue-50 transition-colors">
                      <td className="p-2.5 border text-center uppercase font-bold text-slate-800">
                        {d.disciplina || d.nome}
                      </td>
                      <td className="p-2.5 border text-center">
                        {d.abreviatura ? (
                          <span
                            className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-300"
                            title="Abreviatura personalizada cadastrada pela escola (usada nas grades e impressões)"
                          >
                            {String(d.abreviatura).toUpperCase()}
                          </span>
                        ) : (
                          <span
                            className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-50 text-slate-500 border border-dashed border-slate-300"
                            title="Sigla automática padrão usada nas grades e impressões (edite a disciplina se quiser personalizar)"
                          >
                            {resolverSiglaDisciplina(d.disciplina || d.nome)}
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 border text-center">
                        <div className="flex flex-col items-center gap-1">
                          <TipoBadge tipo={d.tipo} />
                          {d.codigo_canonico && (
                            <span
                              className="inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200"
                              title={`Identidade Canônica Relacional: ${d.codigo_canonico}`}
                            >
                              {d.codigo_canonico}
                            </span>
                          )}
                        </div>
                      </td>
                      {localStorage.getItem("modo_contratacao") !== "HORARIOS_STANDALONE" &&
                        localStorage.getItem("escola_origem") !== "particular" &&
                        (!localStorage.getItem("tipo_rede") || localStorage.getItem("tipo_rede") === "PUBLICA_SEEDF") && (
                        <td className="p-2.5 border text-center">
                          {d.nome_oficial ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              ✓ {d.nome_oficial}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-xs italic">Não mapeado</span>
                          )}
                        </td>
                      )}
                      <td className="p-2.5 border text-center space-x-2">
                        <button
                          onClick={() => {
                            setEditingDisciplina(d);
                            setFormOpen(true);
                          }}
                          className="text-blue-600 hover:text-blue-800"
                          title="Editar"
                        >
                          <PencilSquareIcon className="w-5 h-5 inline" />
                        </button>

                        <button
                          onClick={() => setToDeleteDisciplina(d)}
                          className="text-red-600 hover:text-red-800"
                          title="Excluir"
                        >
                          <TrashIcon className="w-5 h-5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Modal de cadastro — DisciplinaForm gerencia seu próprio overlay premium */}
      {isFormOpen && (
        <DisciplinaForm
          open={isFormOpen}
          onClose={() => {
            setFormOpen(false);
            setEditingDisciplina(null);
          }}
          onSubmit={handleSaveDisciplina}
          disciplina={editingDisciplina}
        />
      )}


      {/* Modal de exclusão */}
      {!!toDeleteDisciplina && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4">
            <div
              className="fixed inset-0 bg-black opacity-30"
              onClick={() => setToDeleteDisciplina(null)}
            />
            <div className="relative bg-white rounded-lg shadow-lg p-6 max-w-md w-full z-50">
              <div className="p-2 space-y-4">
                <h3 className="text-lg font-semibold">Confirmação</h3>
                <p>
                  Tem certeza que deseja excluir a disciplina{" "}
                  <strong>{toDeleteDisciplina?.disciplina || toDeleteDisciplina?.nome}</strong>
                  ?
                </p>
                <div className="flex justify-end space-x-2">
                  <button
                    onClick={() => setToDeleteDisciplina(null)}
                    className="px-4 py-2 bg-gray-200 rounded hover:bg-gray-300"
                  >
                    Não
                  </button>
                  <button
                    onClick={handleDeleteDisciplinaConfirmed}
                    className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
                  >
                    Sim, excluir
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* ── Modal de similaridade ────────────────────────────────────────────── */}
      {!!similarModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 60,
          background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        }}>
          <div style={{
            background: '#fff', borderRadius: 16, maxWidth: 440, width: '100%',
            boxShadow: '0 24px 60px rgba(0,0,0,0.22)',
            overflow: 'hidden',
          }}>
            {/* Cabeçalho */}
            <div style={{
              background: similarModal.tipo === 'exato'
                ? 'linear-gradient(135deg,#dc2626,#f87171)'
                : 'linear-gradient(135deg,#d97706,#fbbf24)',
              padding: '18px 22px',
              display: 'flex', alignItems: 'center', gap: 12,
            }}>
              <div style={{
                width: 38, height: 38, borderRadius: '50%',
                background: 'rgba(255,255,255,0.2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <ExclamationTriangleIcon style={{ width: 20, height: 20, color: '#fff' }} />
              </div>
              <div>
                <h3 style={{ margin: 0, color: '#fff', fontSize: 16, fontWeight: 700 }}>
                  {similarModal.tipo === 'exato' ? 'Disciplina já cadastrada' : 'Nome semelhante detectado'}
                </h3>
                <p style={{ margin: 0, color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 2 }}>
                  {similarModal.tipo === 'exato' ? 'Conflito de nome' : 'Confirme se são disciplinas distintas'}
                </p>
              </div>
            </div>

            {/* Corpo */}
            <div style={{ padding: '20px 24px' }}>
              <p style={{ margin: '0 0 12px', fontSize: 14, color: '#374151', lineHeight: 1.6 }}>
                {similarModal.mensagem}
              </p>

              {similarModal.sugestao && (
                <div style={{
                  background: '#f0fdf4', border: '1px solid #86efac',
                  borderRadius: 8, padding: '10px 14px', marginBottom: 12,
                }}>
                  <p style={{ margin: 0, fontSize: 13, color: '#15803d' }}>
                    💡 Sugestão: use <strong>"{similarModal.sugestao}"</strong> para diferenciá-la
                  </p>
                </div>
              )}

              {similarModal.tipo === 'similar' && (
                <div style={{
                  background: '#fffbeb', border: '1px solid #fcd34d',
                  borderRadius: 8, padding: '10px 14px',
                }}>
                  <p style={{ margin: 0, fontSize: 13, color: '#92400e' }}>
                    ⚠️ Se <strong>PCA</strong> e <strong>"{similarModal.nomeExistente}"</strong> são disciplinas diferentes
                    (ex: siglas distintas), clique em <em>"São distintas, criar mesmo assim"</em>.
                  </p>
                </div>
              )}
            </div>

            {/* Rodapé */}
            <div style={{
              padding: '12px 24px 20px',
              display: 'flex', justifyContent: 'flex-end', gap: 10,
              borderTop: '1px solid #f0f0f0',
              flexWrap: 'wrap',
            }}>
              <button
                onClick={() => setSimilarModal(null)}
                style={{
                  padding: '9px 20px', border: '1.5px solid #d1d5db',
                  borderRadius: 10, background: '#fff', color: '#374151',
                  fontSize: 14, fontWeight: 600, cursor: 'pointer',
                }}
              >
                {similarModal.tipo === 'exato' ? 'Entendido' : 'Cancelar'}
              </button>

              {similarModal.tipo === 'similar' && similarModal.dadosPendentes && (
                <button
                  onClick={handleConfirmarSimilar}
                  style={{
                    padding: '9px 20px', border: 'none', borderRadius: 10,
                    background: 'linear-gradient(135deg,#d97706,#f59e0b)',
                    color: '#fff', fontSize: 14, fontWeight: 700, cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(217,119,6,0.35)',
                  }}
                >
                  São distintas, criar mesmo assim
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* ── Modal de Normalização / Mapeamento de Disciplinas (EDUCA.MELHOR / EDUCADF) ── */}
      {isNormalizationOpen && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 60,
          background: 'rgba(15,23,42,0.6)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        }}>
          <div style={{
            background: '#fff', borderRadius: 16, maxWidth: 680, width: '100%',
            boxShadow: '0 24px 60px rgba(0,0,0,0.22)',
            overflow: 'hidden',
          }}>
            {/* Cabeçalho */}
            <div style={{
              background: 'linear-gradient(135deg, #1e3a8a, #3b82f6)',
              padding: '18px 22px',
              display: 'flex', alignItems: 'center',
              justifyContent: 'space-between',
            }}>
              <div>
                <h3 style={{ margin: 0, color: '#fff', fontSize: 16, fontWeight: 700 }}>
                  Mapeamento Global de Disciplinas
                </h3>
                <p style={{ margin: 0, color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 2 }}>
                  Integração bilateral entre EDUCA.MELHOR e o portal/boletim EDUCADF
                </p>
              </div>
              <button
                onClick={() => { setIsNormalizationOpen(false); setNormEtapaFiltro('TODOS'); }}
                style={{
                  border: 'none', background: 'none', color: '#fff',
                  fontSize: 22, cursor: 'pointer', fontWeight: 'bold'
                }}
              >
                ×
              </button>
            </div>

            {/* Sub-header com abas de etapa + estatísticas + botão */}
            <div style={{ padding: '12px 24px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
              {/* Abas de etapa */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                {['TODOS', 'FUNDAMENTAL', 'MÉDIO', 'GERAL', 'INFANTIL'].map(etapa => {
                  const count = etapa === 'TODOS'
                    ? disciplinas.length
                    : disciplinas.filter(d => (d.etapa || 'GERAL').toUpperCase() === etapa).length;
                  const mapeados = etapa === 'TODOS'
                    ? disciplinas.filter(d => (normalizationMap[d.id] || '').trim() !== '').length
                    : disciplinas.filter(d => (d.etapa || 'GERAL').toUpperCase() === etapa && (normalizationMap[d.id] || '').trim() !== '').length;
                  if (count === 0 && etapa !== 'TODOS') return null;
                  const isActive = normEtapaFiltro === etapa;
                  const ETAPA_ABA_COLORS = {
                    TODOS: { active: '#1e40af', bg: '#eff6ff', border: '#3b82f6' },
                    FUNDAMENTAL: { active: '#15803d', bg: '#f0fdf4', border: '#86efac' },
                    'MÉDIO': { active: '#92400e', bg: '#fffbeb', border: '#fcd34d' },
                    GERAL: { active: '#6b7280', bg: '#f3f4f6', border: '#d1d5db' },
                    INFANTIL: { active: '#0369a1', bg: '#e0f2fe', border: '#7dd3fc' },
                  };
                  const cor = ETAPA_ABA_COLORS[etapa] || ETAPA_ABA_COLORS.GERAL;
                  return (
                    <button
                      key={etapa}
                      onClick={() => setNormEtapaFiltro(etapa)}
                      style={{
                        padding: '4px 12px',
                        borderRadius: 20,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: `1.5px solid ${isActive ? cor.active : cor.border}`,
                        background: isActive ? cor.active : cor.bg,
                        color: isActive ? '#fff' : cor.active,
                        transition: 'all 0.15s',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      {etapa === 'TODOS' ? 'Todos' : etapa.charAt(0) + etapa.slice(1).toLowerCase()}
                      <span style={{
                        background: isActive ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.08)',
                        borderRadius: 10,
                        padding: '0 5px',
                        fontSize: 10,
                      }}>
                        {mapeados}/{count}
                      </span>
                    </button>
                  );
                })}
              </div>
              {/* Estatísticas globais + botão sugestão */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ fontSize: 11, color: '#475569' }}>
                  <span style={{ fontWeight: 700, color: '#1e293b' }}>
                    {disciplinas.filter(d => (normalizationMap[d.id] || '').trim() !== '').length} de {disciplinas.length}
                  </span>{' '}disciplinas mapeadas no total
                </div>
                <button
                  type="button"
                  onClick={handleAutoPreencherSugestoes}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-300 rounded-lg hover:bg-emerald-100 transition shadow-sm cursor-pointer"
                  title="Preenche automaticamente as correspondências padrão da SEEDF"
                >
                  ⚡ Sugerir Padrão SEEDF
                </button>
              </div>
            </div>


            {/* Corpo */}
            <div style={{ padding: '16px 24px', maxHeight: 380, overflowY: 'auto' }}>
              <p style={{ margin: '0 0 14px', fontSize: 12, color: '#6b7280', lineHeight: 1.5 }}>
                Mapeie o nome de cada disciplina local para a nomenclatura oficial do <strong>EDUCADF</strong>. Este mapeamento é <strong>bilateral</strong>: orienta o Robô no preenchimento do portal e na importação autônoma de boletins (PDF).
              </p>

              <div className="border border-gray-200 rounded-xl divide-y divide-gray-100 overflow-hidden bg-white">
                {disciplinas
                  .filter(d => normEtapaFiltro === 'TODOS' || (d.etapa || 'GERAL').toUpperCase() === normEtapaFiltro)
                  .map((d) => {
                  const valorAtual = normalizationMap[d.id] || "";
                  const estaMapeada = valorAtual.trim() !== "";
                  const sug = sugerirPadraoOficial(d.disciplina || d.nome);
                  return (
                    <div key={d.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50/50 transition-colors">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[10px] font-bold text-gray-400">NOME LOCAL (EDUCA.MELHOR)</span>
                          {estaMapeada ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              ✓ Mapeado
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              Pendente
                            </span>
                          )}
                        </div>
                        <span className="text-sm font-bold text-gray-800 uppercase block">{d.disciplina || d.nome}</span>
                        <div style={{ display: 'flex', gap: 4, marginTop: 3, flexWrap: 'wrap' }}>
                          {d.etapa && <EtapaBadge etapa={d.etapa} />}
                          {d.turno && <TurnoBadge turno={d.turno} />}
                          {d.abreviatura && (
                            <span style={{ background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', display: 'inline-block', padding: '2px 8px', borderRadius: 20, fontSize: 10, fontWeight: 700 }}>
                              {d.abreviatura}
                            </span>
                          )}
                        </div>
                        {!estaMapeada && sug && (
                          <button
                            type="button"
                            onClick={() => setNormalizationMap(prev => ({ ...prev, [d.id]: sug }))}
                            className="mt-1 text-[11px] text-blue-600 hover:text-blue-800 font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            💡 Sugestão: <u>{sug}</u>
                          </button>
                        )}
                      </div>
                      <div className="flex flex-col gap-1 sm:w-1/2">
                        <span className="text-[10px] font-bold text-emerald-600">PADRÃO OFICIAL (EDUCADF)</span>
                        <div className="relative">
                          <input
                            type="text"
                            list="seedf-disciplinas-opcoes"
                            value={valorAtual}
                            onChange={(e) => {
                              const val = e.target.value;
                              setNormalizationMap(prev => ({ ...prev, [d.id]: val }));
                            }}
                            placeholder="Ex: LÍNGUA PORTUGUESA"
                            className="rounded-lg border border-gray-200 p-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 w-full"
                          />
                          {valorAtual && (
                            <button
                              type="button"
                              onClick={() => setNormalizationMap(prev => ({ ...prev, [d.id]: "" }))}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs px-1"
                              title="Limpar"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {disciplinas.length === 0 && (
                  <div className="p-6 text-center text-gray-400 text-sm">
                    Nenhuma disciplina cadastrada.
                  </div>
                )}
              </div>

              <datalist id="seedf-disciplinas-opcoes">
                {SEEDF_PADRAO_OPCOES.map(opt => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            {/* Rodapé */}
            <div style={{
              padding: '12px 24px 18px',
              display: 'flex', justifyContent: 'flex-end', gap: 10,
              borderTop: '1px solid #f0f0f0',
            }}>
              <button
                onClick={() => { setIsNormalizationOpen(false); setNormEtapaFiltro('TODOS'); }}
                disabled={savingNormalization}
                style={{
                  padding: '9px 20px', border: '1.5px solid #d1d5db',
                  borderRadius: 10, background: '#fff', color: '#374151',
                  fontSize: 14, fontWeight: 600, cursor: 'pointer',
                  opacity: savingNormalization ? 0.5 : 1,
                }}
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveNormalization}
                disabled={savingNormalization}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md"
                style={{
                  padding: '9px 20px', border: 'none',
                  borderRadius: 10,
                  fontSize: 14, cursor: 'pointer',
                  opacity: savingNormalization ? 0.5 : 1,
                }}
              >
                {savingNormalization ? "Salvando..." : "Salvar Mapeamento"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}