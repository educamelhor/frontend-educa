import React, { useState, useEffect } from 'react';
import api from '../../../services/api';

const CATALOGO_CANONICO_PADRAO = [
  { codigo: 'LGG_LP',         label: 'Língua Portuguesa',                      rotulo: 'Língua Portuguesa' },
  { codigo: 'LGG_RED',        label: 'Redação / Produção Textual',             rotulo: 'Redação / Produção Textual' },
  { codigo: 'LGG_LIT',        label: 'Literatura',                             rotulo: 'Literatura' },
  { codigo: 'LGG_ING',        label: 'Língua Inglesa',                         rotulo: 'Língua Inglesa' },
  { codigo: 'LGG_ESP',        label: 'Língua Espanhola',                       rotulo: 'Língua Espanhola' },
  { codigo: 'LGG_ART',        label: 'Arte / Artes',                           rotulo: 'Arte / Artes' },
  { codigo: 'LGG_EDF',        label: 'Educação Física',                        rotulo: 'Educação Física' },
  { codigo: 'MAT_MAT',        label: 'Matemática',                             rotulo: 'Matemática' },
  { codigo: 'MAT_GEOM',       label: 'Geometria / Desenho Geométrico',         rotulo: 'Geometria / Desenho Geométrico' },
  { codigo: 'CNT_CIE',        label: 'Ciências da Natureza',                   rotulo: 'Ciências da Natureza' },
  { codigo: 'CNT_BIO',        label: 'Biologia',                               rotulo: 'Biologia' },
  { codigo: 'CNT_FIS',        label: 'Física',                                 rotulo: 'Física' },
  { codigo: 'CNT_QUI',        label: 'Química',                                rotulo: 'Química' },
  { codigo: 'CHS_HIS',        label: 'História',                               rotulo: 'História' },
  { codigo: 'CHS_GEO',        label: 'Geografia',                              rotulo: 'Geografia' },
  { codigo: 'CHS_FIL',        label: 'Filosofia',                              rotulo: 'Filosofia' },
  { codigo: 'CHS_SOC',        label: 'Sociologia',                             rotulo: 'Sociologia' },
  { codigo: 'ER_REL',         label: 'Ensino Religioso',                       rotulo: 'Ensino Religioso' },
  { codigo: 'PV_VIDA',        label: 'Projeto de Vida',                        rotulo: 'Projeto de Vida' },
  { codigo: 'PD_I',           label: 'Parte Diversificada I',                  rotulo: 'Parte Diversificada I' },
  { codigo: 'PD_II',          label: 'Parte Diversificada II',                 rotulo: 'Parte Diversificada II' },
  { codigo: 'PD_III',         label: 'Parte Diversificada III',                rotulo: 'Parte Diversificada III' },
  { codigo: 'PD_LEITURA',     label: 'Práticas de Leitura e Escrita',          rotulo: 'Práticas de Leitura e Escrita' },
  { codigo: 'PD_MATEMATICA',  label: 'Práticas de Matemática',                 rotulo: 'Práticas de Matemática' },
  { codigo: 'PD_INTEGRADOR',  label: 'Projeto Integrador',                     rotulo: 'Projeto Integrador' },
  { codigo: 'IFA_ITINERARIO', label: 'Itinerário Formativo / Aprofundamento',  rotulo: 'Itinerário Formativo / Aprofundamento' },
  { codigo: 'ELETIVA_CUSTOM', label: 'Eletiva / Projeto / Componente Próprio', rotulo: 'Eletiva / Projeto / Componente Próprio' },
];

const TIPOS = [
  { value: 'REGULAR',             label: 'Regular (Base Nacional)' },
  { value: 'PARTE_DIVERSIFICADA', label: 'Parte Diversificada (Práticas / Projeto Integrador / PD)' },
  { value: 'IFA',                 label: 'IFA — Itinerário Formativo' },
  { value: 'PCA',                 label: 'PCA — Percurso Comum de Aprofundamento' },
  { value: 'ELETIVA',             label: 'Eletiva / Optativa' },
  { value: 'PROJETO',             label: 'Projeto Interdisciplinar (Turma de Agrupamento)' },
];

function ehNomeParteDiversificadaTurmaRegular(nomeBruto) {
  const n = String(nomeBruto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .toUpperCase()
    .trim();
  return (
    /\bPRATICAS?\s+DE\s+(?:LEITURA|MATEM|LINGUA\s+PORTUGUESA|PORTUGUES)\b/.test(n) ||
    /\bLEITURA\s+E\s+ESCRITA\b/.test(n) ||
    /\bPROJETOS?\s+INTEGRADOR(?:ES)?\b/.test(n) ||
    /\bPARTE\s+DIVERSIFICADA\b/.test(n) ||
    /^PD\s*[123I]{1,3}$/.test(n)
  );
}

// Modo de oferta: TURMA = cursada pela turma regular; AGRUPAMENTO = turma de agrupamento
// (alunos de turmas distintas). O padrão deriva do tipo, mas a escola pode alterar.
const MODOS_OFERTA = [
  { value: 'TURMA',       label: 'Turma regular (toda a turma cursa)' },
  { value: 'AGRUPAMENTO', label: 'Turma de agrupamento (alunos de turmas distintas)' },
];
const modoPadraoDoTipo = (tipo) => (['IFA', 'ELETIVA', 'PROJETO'].includes(tipo) ? 'AGRUPAMENTO' : 'TURMA');

export default function DisciplinaForm({ open, onClose, onSubmit, disciplina }) {
  const [form, setForm] = useState({
    nome: '',
    abreviatura: '',
    codigo_canonico: '',
    nome_oficial: '',
    tipo: 'REGULAR',
    modo_oferta: 'TURMA',
    carga: 1,
    etapa: 'GERAL',
    turno: 'INTEGRAL'
  });
  const [catalogoCanonico, setCatalogoCanonico] = useState(CATALOGO_CANONICO_PADRAO);
  const [tipoTouched, setTipoTouched] = useState(false);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.get('/api/disciplinas/catalogo-canonico')
      .then((res) => {
        const lista = Array.isArray(res.data) ? res.data : res.data?.catalogo;
        if (Array.isArray(lista) && lista.length > 0) {
          setCatalogoCanonico(lista);
        }
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (disciplina) {
      setTipoTouched(true);
      setForm({
        id: disciplina.id ?? null,
        nome: disciplina.nome ?? disciplina.disciplina ?? '',
        abreviatura: disciplina.abreviatura ?? '',
        codigo_canonico: disciplina.codigo_canonico ?? '',
        nome_oficial: disciplina.nome_oficial ?? '',
        tipo: disciplina.tipo ?? 'REGULAR',
        modo_oferta: disciplina.modo_oferta ?? modoPadraoDoTipo(disciplina.tipo),
        carga: disciplina.carga ?? 1,
        etapa: disciplina.etapa ?? 'GERAL',
        turno: disciplina.turno ?? 'INTEGRAL',
      });
    } else {
      setTipoTouched(false);
      setForm({
        id: null,
        nome: '',
        abreviatura: '',
        codigo_canonico: '',
        nome_oficial: '',
        tipo: 'REGULAR',
        modo_oferta: 'TURMA',
        carga: 1,
        etapa: 'GERAL',
        turno: 'INTEGRAL'
      });
      setErrors({});
    }
  }, [open, disciplina]);

  const handleChange = e => {
    const { name, value } = e.target;
    if (name === 'tipo') {
      setTipoTouched(true);
      setForm(f => ({ ...f, tipo: value, modo_oferta: modoPadraoDoTipo(value) }));
    } else if (name === 'nome') {
      setForm(f => {
        if (!f.id && !tipoTouched) {
          const isPd = ehNomeParteDiversificadaTurmaRegular(value);
          const nextTipo = isPd ? 'PARTE_DIVERSIFICADA' : 'REGULAR';
          return { ...f, nome: value, tipo: nextTipo, modo_oferta: modoPadraoDoTipo(nextTipo) };
        }
        return { ...f, nome: value };
      });
    } else {
      setForm(f => ({ ...f, [name]: value }));
    }
    if (errors[name]) setErrors(er => ({ ...er, [name]: undefined }));
  };

  const validate = () => {
    const errs = {};
    if (!form.nome.trim()) errs.nome = 'Nome da disciplina é obrigatório';
    return errs;
  };

  const handleSubmit = async e => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setSending(true);
    const ok = await onSubmit(form);
    setSending(false);
    if (ok) onClose();
  };

  if (!open) return null;

  const isEdit = !!form.id;

  const fieldStyle = hasError => ({
    width: '100%',
    padding: '11px 14px',
    border: hasError ? '2px solid #ef4444' : '1.5px solid #d1d5db',
    borderRadius: 10,
    fontSize: 15,
    color: '#111827',
    background: '#fff',
    outline: 'none',
    boxSizing: 'border-box',
    transition: 'border-color 0.2s, box-shadow 0.2s',
  });

  const onFocusStyle = e => {
    e.target.style.borderColor = '#3b82f6';
    e.target.style.boxShadow   = '0 0 0 3px rgba(59,130,246,0.12)';
  };
  const onBlurStyle = (hasError) => e => {
    e.target.style.borderColor = hasError ? '#ef4444' : '#d1d5db';
    e.target.style.boxShadow   = 'none';
  };

  return (
    <>
      {/* ── Overlay ───────────────────────────────────────────────────────── */}
      <div
        style={{
          position: 'fixed', inset: 0,
          background: 'rgba(15,23,42,0.55)',
          backdropFilter: 'blur(4px)',
          zIndex: 49,
        }}
        onClick={onClose}
      />

      {/* ── Modal ─────────────────────────────────────────────────────────── */}
      <div style={{
        position: 'fixed',
        top: '50%', left: '50%',
        transform: 'translate(-50%, -50%)',
        zIndex: 50,
        width: '100%',
        maxWidth: 500,
        padding: '0 16px',
      }}>
        <form
          onSubmit={handleSubmit}
          style={{
            background: 'linear-gradient(135deg, #ffffff 0%, #f8faff 100%)',
            borderRadius: 20,
            boxShadow: '0 25px 60px rgba(0,0,0,0.18), 0 4px 16px rgba(59,130,246,0.12)',
            border: '1px solid rgba(59,130,246,0.12)',
            overflow: 'hidden',
          }}
        >
          {/* ── Cabeçalho ─────────────────────────────────────────────────── */}
          <div style={{
            background: 'linear-gradient(135deg, #1e40af 0%, #3b82f6 50%, #06b6d4 100%)',
            padding: '22px 28px 18px',
            position: 'relative',
          }}>
            <div style={{ position:'absolute', top:-20, right:-20, width:100, height:100, background:'rgba(255,255,255,0.08)', borderRadius:'50%' }} />
            <div style={{ position:'absolute', bottom:-30, left:-15, width:80, height:80, background:'rgba(255,255,255,0.05)', borderRadius:'50%' }} />

            <div style={{ display:'flex', alignItems:'center', gap:12, position:'relative' }}>
              <div style={{ width:44, height:44, background:'rgba(255,255,255,0.2)', borderRadius:12, display:'flex', alignItems:'center', justifyContent:'center', fontSize:22 }}>
                📚
              </div>
              <div>
                <h2 style={{ margin:0, color:'#fff', fontSize:18, fontWeight:700, letterSpacing:'-0.3px' }}>
                  {isEdit ? 'Editar Disciplina' : 'Nova Disciplina'}
                </h2>
                <p style={{ margin:0, color:'rgba(255,255,255,0.75)', fontSize:13, marginTop:2 }}>
                  Catálogo Único de Disciplinas da Escola
                </p>
              </div>
            </div>
          </div>

          {/* ── Corpo ─────────────────────────────────────────────────────── */}
          <div style={{ padding: '22px 28px 8px' }}>

            {/* Disciplina + Abreviatura lado a lado */}
            <div style={{ display:'grid', gridTemplateColumns:'1.8fr 1.2fr', gap:14, marginBottom:16 }}>
              {/* Campo: Disciplina */}
              <div>
                <label style={{ display:'block', marginBottom:6, fontSize:13, fontWeight:600, color:'#374151', textTransform:'uppercase', letterSpacing:'0.5px' }}>
                  Disciplina <span style={{ color:'#ef4444' }}>*</span>
                </label>
                <input
                  name="nome"
                  value={form.nome}
                  onChange={handleChange}
                  placeholder="Ex: Português"
                  style={fieldStyle(errors.nome)}
                  onFocus={onFocusStyle}
                  onBlur={onBlurStyle(errors.nome)}
                />
                {errors.nome && <p style={{ margin:'4px 0 0', fontSize:12, color:'#ef4444' }}>⚠ {errors.nome}</p>}
              </div>

              {/* Campo: Abreviatura */}
              <div>
                <label style={{ display:'block', marginBottom:6, fontSize:13, fontWeight:600, color:'#374151', textTransform:'uppercase', letterSpacing:'0.5px' }}>
                  Abreviatura <span style={{ fontSize:11, color:'#9ca3af', fontWeight:400, textTransform:'none' }}>(opcional)</span>
                </label>
                <input
                  name="abreviatura"
                  value={form.abreviatura}
                  onChange={e => {
                    const val = e.target.value.toUpperCase();
                    setForm(f => ({ ...f, abreviatura: val }));
                  }}
                  placeholder="Ex: PORT"
                  maxLength={15}
                  style={fieldStyle(false)}
                  onFocus={onFocusStyle}
                  onBlur={onBlurStyle(false)}
                />
              </div>
            </div>

            {/* Campo: Tipo de Disciplina */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display:'block', marginBottom:6, fontSize:13, fontWeight:600, color:'#374151', textTransform:'uppercase', letterSpacing:'0.5px' }}>
                Tipo <span style={{ fontSize:10, color:'#9ca3af', fontWeight:400, textTransform:'none' }}>(categorização)</span>
              </label>
              <div style={{ position:'relative' }}>
                <select
                  name="tipo"
                  value={form.tipo || 'REGULAR'}
                  onChange={handleChange}
                  style={{ ...fieldStyle(false), paddingRight:34, appearance:'none', cursor:'pointer' }}
                  onFocus={onFocusStyle}
                  onBlur={onBlurStyle(false)}
                >
                  {TIPOS.map(op => (
                    <option key={op.value} value={op.value}>{op.label}</option>
                  ))}
                </select>
                <span style={{ position:'absolute', right:10, top:'50%', transform:'translateY(-50%)', pointerEvents:'none', color:'#6b7280', fontSize:11 }}>▼</span>
              </div>
              {(form.tipo === 'IFA' || form.tipo === 'PCA') && (
                <div style={{ marginTop:8, padding:'8px 12px', background:'#eff6ff', border:'1px solid #93c5fd', borderRadius:8 }}>
                  <p style={{ margin:0, fontSize:12, color:'#1d4ed8' }}>
                    💡 Para {form.tipo}s, use o nome completo no campo Disciplina acima (ex: "{form.tipo === 'IFA' ? 'IFA - PRODUÇÃO TEXTUAL E COMUNICAÇÃO' : 'PCA - PERCURSO COMUM DE APROFUNDAMENTO EM CIÊNCIAS DA NATUREZA'}").
                  </p>
                </div>
              )}
            </div>

            {/* Campo: Modo de oferta */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display:'block', marginBottom:6, fontSize:13, fontWeight:600, color:'#374151', textTransform:'uppercase', letterSpacing:'0.5px' }}>
                Modo de oferta <span style={{ fontSize:10, color:'#9ca3af', fontWeight:400, textTransform:'none' }}>(como a disciplina é cursada)</span>
              </label>
              <div style={{ position:'relative' }}>
                <select
                  name="modo_oferta"
                  value={form.modo_oferta || 'TURMA'}
                  onChange={handleChange}
                  style={{ ...fieldStyle(false), paddingRight:34, appearance:'none', cursor:'pointer' }}
                  onFocus={onFocusStyle}
                  onBlur={onBlurStyle(false)}
                >
                  {MODOS_OFERTA.map(op => (
                    <option key={op.value} value={op.value}>{op.label}</option>
                  ))}
                </select>
                <span style={{ position:'absolute', right:10, top:'50%', transform:'translateY(-50%)', pointerEvents:'none', color:'#6b7280', fontSize:11 }}>▼</span>
              </div>
              {form.tipo === 'PCA' && (
                <p style={{ margin:'6px 0 0', fontSize:11, color:'#6b7280' }}>
                  O Percurso Comum de Aprofundamento é, em regra, cursado por toda a turma (alinhado à Formação Geral Básica). A escola pode optar por oferecê-lo em agrupamento.
                </p>
              )}
              {form.tipo !== 'PCA' && form.modo_oferta === 'AGRUPAMENTO' && (
                <p style={{ margin:'6px 0 0', fontSize:11, color:'#6b7280' }}>
                  Esta disciplina será ofertada em Turmas de Agrupamento (Secretaria → Turmas), reunindo alunos de turmas distintas.
                </p>
              )}
            </div>

            {/* Campo: Identidade Canônica Nacional (BNCC / INEP) */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display:'block', marginBottom:6, fontSize:13, fontWeight:600, color:'#1e40af', textTransform:'uppercase', letterSpacing:'0.5px' }}>
                Componente Base Nacional <span style={{ fontSize:11, color:'#6b7280', fontWeight:400, textTransform:'none' }}>(Identidade Canônica BNCC — evita colisões de nomes)</span>
              </label>
              <div style={{ position:'relative' }}>
                <select
                  name="codigo_canonico"
                  value={form.codigo_canonico || ''}
                  onChange={handleChange}
                  style={{ ...fieldStyle(false), paddingRight:34, appearance:'none', cursor:'pointer' }}
                  onFocus={onFocusStyle}
                  onBlur={onBlurStyle(false)}
                >
                  <option value="">✨ Automático (inferir pelo nome e tipo da disciplina)</option>
                  {catalogoCanonico.map(item => (
                    <option key={item.codigo} value={item.codigo}>
                      {item.label || item.rotulo} [{item.codigo}]
                    </option>
                  ))}
                </select>
                <span style={{ position:'absolute', right:10, top:'50%', transform:'translateY(-50%)', pointerEvents:'none', color:'#6b7280', fontSize:11 }}>▼</span>
              </div>
            </div>

            {/* Campo: Padrão Oficial EDUCADF (Exclusivo conector PUBLICA_SEEDF) */}
            {localStorage.getItem("modo_contratacao") !== "HORARIOS_STANDALONE" &&
              localStorage.getItem("escola_origem") !== "particular" &&
              (!localStorage.getItem("tipo_rede") || localStorage.getItem("tipo_rede") === "PUBLICA_SEEDF") && (
              <div style={{ marginBottom: 16 }}>
                <label style={{ display:'block', marginBottom:6, fontSize:13, fontWeight:600, color:'#059669', textTransform:'uppercase', letterSpacing:'0.5px' }}>
                  Conector Externo <span style={{ fontSize:11, color:'#9ca3af', fontWeight:400, textTransform:'none' }}>(Opcional — Mapeamento EDUCADF)</span>
                </label>
                <input
                  name="nome_oficial"
                  list="seedf-disciplinas-form-list"
                  value={form.nome_oficial}
                  onChange={handleChange}
                  placeholder="Ex: LÍNGUA PORTUGUESA"
                  style={fieldStyle(false)}
                  onFocus={onFocusStyle}
                  onBlur={onBlurStyle(false)}
                />
                <datalist id="seedf-disciplinas-form-list">
                  <option value="LÍNGUA PORTUGUESA" />
                  <option value="MATEMÁTICA" />
                  <option value="CIÊNCIAS NATURAIS" />
                  <option value="HISTÓRIA" />
                  <option value="GEOGRAFIA" />
                  <option value="ARTES" />
                  <option value="EDUCAÇÃO FÍSICA" />
                  <option value="LEM/INGLÊS" />
                  <option value="LEM/ESPANHOL" />
                  <option value="PARTE DIVERSIFICADA I" />
                  <option value="PARTE DIVERSIFICADA II" />
                  <option value="PARTE DIVERSIFICADA III" />
                  <option value="PRÁTICAS DE LEITURA E ESCRITA" />
                  <option value="PRÁTICAS DE MATEMÁTICA" />
                  <option value="PROJETO INTEGRADOR" />
                  <option value="ENSINO RELIGIOSO" />
                  <option value="BIOLOGIA" />
                  <option value="FÍSICA" />
                  <option value="QUÍMICA" />
                  <option value="FILOSOFIA" />
                  <option value="SOCIOLOGIA" />
                </datalist>
              </div>
            )}

            {/* Banner explicativo de modelo limpo */}
            <div style={{
              padding: '10px 14px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 10,
              marginBottom: 10,
              fontSize: 12,
              color: '#64748b',
              lineHeight: 1.5
            }}>
              💡 <strong>Estrutura:</strong> A <em>Etapa</em> e o <em>Turno</em> estão vinculados às <strong>Turmas</strong>. A <em>Carga Horária Semanal</em> é definida de forma autônoma para cada turma no submenu <strong>Cargas Horárias</strong>.
            </div>

          </div>

          {/* ── Rodapé ────────────────────────────────────────────────────── */}
          <div style={{
            padding: '16px 28px 24px',
            display: 'flex', justifyContent: 'flex-end', gap: 10,
            borderTop: '1px solid #f0f0f0',
          }}>
            <button
              type="button"
              onClick={onClose}
              style={{ padding:'10px 22px', border:'1.5px solid #d1d5db', borderRadius:10, background:'#fff', color:'#374151', fontSize:14, fontWeight:600, cursor:'pointer', transition:'all 0.2s' }}
              onMouseEnter={e => { e.target.style.background='#f9fafb'; e.target.style.borderColor='#9ca3af'; }}
              onMouseLeave={e => { e.target.style.background='#fff'; e.target.style.borderColor='#d1d5db'; }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={sending}
              style={{
                padding:'10px 28px', border:'none', borderRadius:10,
                background: sending
                  ? 'linear-gradient(135deg, #93c5fd, #67e8f9)'
                  : 'linear-gradient(135deg, #1e40af 0%, #3b82f6 60%, #06b6d4 100%)',
                color:'#fff', fontSize:14, fontWeight:700,
                cursor: sending ? 'wait' : 'pointer',
                boxShadow: sending ? 'none' : '0 4px 14px rgba(59,130,246,0.4)',
                transition:'all 0.2s', letterSpacing:'0.2px',
              }}
              onMouseEnter={e => { if (!sending) { e.target.style.transform='translateY(-1px)'; e.target.style.boxShadow='0 6px 18px rgba(59,130,246,0.5)'; }}}
              onMouseLeave={e => { e.target.style.transform='none'; e.target.style.boxShadow = sending ? 'none' : '0 4px 14px rgba(59,130,246,0.4)'; }}
            >
              {sending ? '⏳ Salvando…' : isEdit ? '✔ Salvar Alterações' : '+ Cadastrar Disciplina'}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
