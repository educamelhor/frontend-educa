// src/features/plataforma/PlataformaContadores.jsx
import React, { useState, useEffect, useMemo, useCallback } from "react";
import { toast } from "react-hot-toast";
import api from "../../services/api";

function formatBRL(v) {
  return Number(v || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function maskCpf(val) {
  const d = String(val || "").replace(/\D/g, "").slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9, 11)}`;
}

function maskCnpj(val) {
  const d = String(val || "").replace(/\D/g, "").slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12, 14)}`;
}

function maskTelefone(val) {
  const d = String(val || "").replace(/\D/g, "").slice(0, 11);
  if (!d) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`;
}

function formatDoc(doc) {
  const d = String(doc || "").replace(/\D/g, "");
  if (d.length === 11) return maskCpf(d);
  if (d.length === 14) return maskCnpj(d);
  return doc || "—";
}

export default function PlataformaContadores() {
  const [escritorios, setEscritorios] = useState([]);
  const [catalogoUnidades, setCatalogoUnidades] = useState([]);
  const [precificacao, setPrecificacao] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [msg, setMsg] = useState(null);

  // Modal Criar / Editar Escritório
  const [modalForm, setModalForm] = useState(null); // { modo: 'criar' | 'editar', escritorio? }
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState("");
  const [ultimoConviteBanner, setUltimoConviteBanner] = useState(null);
  const [fTipoPessoa, setFTipoPessoa] = useState("PJ");
  const [fNomeExibicao, setFNomeExibicao] = useState("");
  const [fRazaoSocial, setFRazaoSocial] = useState("");
  const [fCpfCnpj, setFCpfCnpj] = useState("");
  const [fCrc, setFCrc] = useState("");
  const [fCrcUf, setFCrcUf] = useState("DF");
  const [fTelefone, setFTelefone] = useState("");
  const [fCidade, setFCidade] = useState("Brasília");
  const [fEstado, setFEstado] = useState("DF");
  const [fCiclo, setFCiclo] = useState("MENSAL");
  const [fContadorNome, setFContadorNome] = useState("");
  const [fContadorCpf, setFContadorCpf] = useState("");
  const [fContadorEmail, setFContadorEmail] = useState("");
  const [fCortesia, setFCortesia] = useState(false);
  const [fCortesiaAte, setFCortesiaAte] = useState("");
  const [fCortesiaMotivo, setFCortesiaMotivo] = useState("");

  // Modal Convite 72h
  const [modalConvite, setModalConvite] = useState(null);
  const [copiado, setCopiado] = useState(false);

  // Modal Carteira de Unidades (CEO Override)
  const [modalCarteira, setModalCarteira] = useState(null); // escritorio
  const [buscaUnidade, setBuscaUnidade] = useState("");
  const [filtroTipoUnidade, setFiltroTipoUnidade] = useState("todas");
  const [iniciaisCarteiraIds, setIniciaisCarteiraIds] = useState(new Set());
  const [selecionadasCarteiraIds, setSelecionadasCarteiraIds] = useState(new Set());
  const [ativarImediatoCeo, setAtivarImediatoCeo] = useState(true);
  const [permitirTransferencia, setPermitirTransferencia] = useState(false);
  const [diasCoberturaCeo, setDiasCoberturaCeo] = useState(30);
  const [salvandoCarteira, setSalvandoCarteira] = useState(false);

  const notificar = useCallback((texto, tipo = "ok") => {
    setMsg({ texto, tipo });
    setTimeout(() => setMsg(null), 6000);
  }, []);

  const carregarDados = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/api/plataforma/contadores");
      setEscritorios(Array.isArray(data?.escritorios) ? data.escritorios : []);
      setCatalogoUnidades(Array.isArray(data?.unidades_catalogo) ? data.unidades_catalogo : []);
      setPrecificacao(data?.precificacao || null);
    } catch (err) {
      notificar(
        err?.response?.data?.message || "Erro ao carregar escritórios contábeis.",
        "erro"
      );
    } finally {
      setLoading(false);
    }
  }, [notificar]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const escritoriosFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return escritorios;
    return escritorios.filter((e) =>
      [
        e.nome_exibicao,
        e.razao_social,
        e.cpf_cnpj,
        e.crc_registro,
        e.contador_nome,
        e.contador_email,
        e.cidade,
      ].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [escritorios, busca]);

  const kpis = useMemo(() => {
    const ativos = escritorios.filter((e) => e.status === "ativo");
    let unidadesAtivas = 0;
    let regionaisAtivas = 0;
    let mrrTotal = 0;
    let pendentesOtp = 0;

    for (const e of escritorios) {
      if (e.situacao_conta === "pendente") pendentesOtp += 1;
      unidadesAtivas += Number(e.resumo_carteira?.total_ativas || 0);
      regionaisAtivas += Number(e.resumo_carteira?.regionais_ativas || 0);
      mrrTotal += Number(e.resumo_carteira?.mrr_normalizado || 0);
    }

    return {
      escritoriosAtivos: ativos.length,
      unidadesAtivas,
      regionaisAtivas,
      pendentesOtp,
      mrrTotal,
    };
  }, [escritorios]);

  const abrirCriar = () => {
    setErroForm("");
    setFTipoPessoa("PJ");
    setFNomeExibicao("");
    setFRazaoSocial("");
    setFCpfCnpj("");
    setFCrc("");
    setFCrcUf("DF");
    setFTelefone("");
    setFCidade("Brasília");
    setFEstado("DF");
    setFCiclo("MENSAL");
    setFContadorNome("");
    setFContadorCpf("");
    setFContadorEmail("");
    setFCortesia(false);
    setFCortesiaAte("");
    setFCortesiaMotivo("");
    setModalForm({ modo: "criar" });
  };

  const abrirEditar = (esc) => {
    setErroForm("");
    setFTipoPessoa(esc.tipo_pessoa || "PJ");
    setFNomeExibicao(esc.nome_exibicao || "");
    setFRazaoSocial(esc.razao_social || "");
    setFCpfCnpj(formatDoc(esc.cpf_cnpj));
    setFCrc(esc.crc_registro || "");
    setFCrcUf(esc.crc_uf || "DF");
    setFTelefone(maskTelefone(esc.telefone || ""));
    setFCidade(esc.cidade || "Brasília");
    setFEstado(esc.estado || "DF");
    setFCiclo(esc.ciclo_preferido || "MENSAL");
    setFContadorNome(esc.contador_nome || "");
    setFContadorCpf(maskCpf(esc.contador_cpf || ""));
    setFContadorEmail(esc.contador_email || esc.email_cobranca || "");
    setFCortesia(Boolean(esc.cortesia_ceo));
    setFCortesiaAte(esc.cortesia_ate_iso || "");
    setFCortesiaMotivo(esc.cortesia_motivo || "");
    setModalForm({ modo: "editar", escritorio: esc });
  };

  const salvarEscritorio = async (e) => {
    e.preventDefault();
    setErroForm("");
    setSalvando(true);
    try {
      const payload = {
        tipo_pessoa: fTipoPessoa,
        nome_exibicao: fNomeExibicao.trim(),
        razao_social: fRazaoSocial.trim() || fNomeExibicao.trim(),
        cpf_cnpj: fCpfCnpj,
        crc_registro: fCrc.trim(),
        crc_uf: fCrcUf.trim() || "DF",
        telefone: fTelefone.trim(),
        cidade: fCidade.trim() || "Brasília",
        estado: fEstado.trim() || "DF",
        ciclo_preferido: fCiclo,
        contador_nome: fContadorNome.trim() || fNomeExibicao.trim(),
        contador_cpf: fContadorCpf || (fTipoPessoa === "PF" ? fCpfCnpj : ""),
        contador_email: fContadorEmail.trim().toLowerCase(),
        email_cobranca: fContadorEmail.trim().toLowerCase(),
        cortesia_ceo: fCortesia,
        cortesia_ate: fCortesia ? fCortesiaAte || null : null,
        cortesia_motivo: fCortesia ? fCortesiaMotivo || "Parceiro Piloto CEO" : null,
      };

      if (modalForm?.modo === "editar") {
        await api.put(`/api/plataforma/contadores/${modalForm.escritorio.id}`, payload);
        setModalForm(null);
        toast.success("Escritório contábil atualizado!");
        notificar("✅ Escritório contábil atualizado!");
      } else {
        const { data } = await api.post("/api/plataforma/contadores", payload);
        // Fecha o modal imediatamente sem abrir segundo modal bloqueante
        setModalForm(null);
        setCopiado(false);
        setUltimoConviteBanner(data);
        toast.success("Contador pré-cadastrado com sucesso!");
        notificar(
          data?.email_convite_enviado
            ? `✅ ${data.nome} pré-cadastrado(a) e convite enviado automaticamente para ${data.email}!`
            : `✅ ${data.nome} pré-cadastrado(a) com sucesso!`
        );
      }
      carregarDados();
    } catch (err) {
      const textoErro =
        err?.response?.data?.message || "Erro ao salvar escritório contábil.";
      setErroForm(textoErro);
      toast.error(textoErro);
    } finally {
      setSalvando(false);
    }
  };

  const regenerarConvite = async (esc) => {
    try {
      const { data } = await api.post(
        `/api/plataforma/contadores/${esc.id}/regenerar-convite`
      );
      setCopiado(false);
      setModalConvite(data);
      carregarDados();
    } catch (err) {
      notificar(
        `❌ ${err?.response?.data?.message || "Erro ao regenerar convite."}`,
        "erro"
      );
    }
  };

  const alterarStatusEscritorio = async (esc, novoStatus) => {
    const label =
      novoStatus === "bloqueado"
        ? "bloquear temporariamente"
        : novoStatus === "ativo"
        ? "reativar"
        : "encerrar definitivamente";
    if (!window.confirm(`Deseja ${label} o escritório "${esc.nome_exibicao}"?`)) return;
    try {
      await api.patch(`/api/plataforma/contadores/${esc.id}/status`, {
        status: novoStatus,
      });
      notificar(`✅ Status alterado para ${novoStatus}.`);
      carregarDados();
    } catch (err) {
      notificar(`❌ ${err?.response?.data?.message || "Erro ao alterar status."}`, "erro");
    }
  };

  // ── Modal Carteira de Unidades (Escolas UExL + Regionais UExR) ──
  const abrirModalCarteira = (esc) => {
    const idsAtuais = new Set(
      (esc.vinculos || [])
        .filter((v) => v.status_vinculo !== "ENCERRADO")
        .map((v) => Number(v.escola_id))
    );
    setIniciaisCarteiraIds(idsAtuais);
    setSelecionadasCarteiraIds(new Set(idsAtuais));
    setBuscaUnidade("");
    setFiltroTipoUnidade("todas");
    setAtivarImediatoCeo(true);
    setPermitirTransferencia(false);
    setDiasCoberturaCeo(
      esc.ciclo_preferido === "ANUAL" ? 365 : esc.ciclo_preferido === "SEMESTRAL" ? 180 : 30
    );
    setModalCarteira(esc);
  };

  const toggleUnidadeCarteira = (id) => {
    const idNum = Number(id);
    setSelecionadasCarteiraIds((prev) => {
      const next = new Set(prev);
      if (next.has(idNum)) next.delete(idNum);
      else next.add(idNum);
      return next;
    });
  };

  const unidadesFiltradasModal = useMemo(() => {
    if (!modalCarteira) return [];
    const q = buscaUnidade.trim().toLowerCase();
    return catalogoUnidades.filter((u) => {
      const idNum = Number(u.id);
      if (filtroTipoUnidade === "escolas" && u.eh_uex_regional) return false;
      if (filtroTipoUnidade === "regionais" && !u.eh_uex_regional) return false;
      if (filtroTipoUnidade === "deste_escritorio" && !selecionadasCarteiraIds.has(idNum)) {
        return false;
      }
      if (!q) return true;
      return [u.nome, u.apelido, u.cnpj, u.regional_label, u.escritorio_ativo_nome]
        .some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [modalCarteira, catalogoUnidades, buscaUnidade, filtroTipoUnidade, selecionadasCarteiraIds]);

  const diffCarteira = useMemo(() => {
    const vincular = [];
    const desvincular = [];
    selecionadasCarteiraIds.forEach((id) => {
      if (!iniciaisCarteiraIds.has(id)) vincular.push(id);
    });
    iniciaisCarteiraIds.forEach((id) => {
      if (!selecionadasCarteiraIds.has(id)) desvincular.push(id);
    });
    return { vincular, desvincular, total: vincular.length + desvincular.length };
  }, [selecionadasCarteiraIds, iniciaisCarteiraIds]);

  const salvarCarteiraCeo = async () => {
    if (!modalCarteira || diffCarteira.total === 0) return;
    setSalvandoCarteira(true);
    try {
      const { data } = await api.put(
        `/api/plataforma/contadores/${modalCarteira.id}/vinculos`,
        {
          vincular_ids: diffCarteira.vincular,
          desvincular_ids: diffCarteira.desvincular,
          ativar_imediato_ceo: ativarImediatoCeo,
          permitir_transferencia: permitirTransferencia,
          dias_cobertura: diasCoberturaCeo,
        }
      );
      notificar(`✅ ${data?.message || "Carteira atualizada!"}`);
      setModalCarteira(null);
      carregarDados();
    } catch (err) {
      notificar(
        `❌ ${err?.response?.data?.message || "Erro ao atualizar carteira."}`,
        "erro"
      );
    } finally {
      setSalvandoCarteira(false);
    }
  };

  const linkConvite = modalConvite?.convite_token
    ? `${window.location.origin}/ativar-diretor?token=${modalConvite.convite_token}`
    : "";

  const copiarConvite = () => {
    if (!linkConvite) return;
    navigator.clipboard?.writeText(linkConvite);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 6000);
  };

  const enviarConviteWhatsApp = () => {
    if (!linkConvite) return;
    const txt =
      `Olá, ${modalConvite?.nome || ""}! Seu escritório (${modalConvite?.escritorio_nome || "Contabilidade"}) ` +
      `foi pré-cadastrado no portal Educa.Melhor para gestão multi-escola da Prestação de Contas PDAF.\n\n` +
      `Ative seu acesso seguro em até 72h pelo link abaixo (o código OTP será enviado ao seu e-mail ${modalConvite?.email || ""}):\n${linkConvite}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-extrabold text-slate-900">
              Contadores & Escritórios (PDAF)
            </h1>
            {precificacao?.lote_fundador_ativo && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-amber-100 text-amber-900 border border-amber-300 shadow-sm">
                🔥 {precificacao.lote_fundador_badge || "LOTE FUNDADOR"}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Acesso multi-unidade exclusivo para Contadores privados atenderem Escolas Públicas (UExL) e Regionais (UExR).
          </p>
        </div>

        <button
          type="button"
          onClick={abrirCriar}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-sm transition"
        >
          + Pré-cadastrar Contador / Escritório
        </button>
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-xl border text-sm font-semibold ${
            msg.tipo === "erro"
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {msg.texto}
        </div>
      )}

      {ultimoConviteBanner?.convite_token && (
        <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-xs text-indigo-950">
            <strong>🔑 Link de ativação pronto para {ultimoConviteBanner.nome}:</strong>{" "}
            {ultimoConviteBanner.email_convite_enviado
              ? `enviado por e-mail para ${ultimoConviteBanner.email}.`
              : `vinculado ao e-mail ${ultimoConviteBanner.email}.`}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/ativar-diretor?token=${ultimoConviteBanner.convite_token}`;
                navigator.clipboard?.writeText(url);
                toast.success("Link de ativação copiado!");
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
            >
              📋 Copiar Link
            </button>
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/ativar-diretor?token=${ultimoConviteBanner.convite_token}`;
                const txt =
                  `Olá, ${ultimoConviteBanner.nome || ""}! Seu escritório (${ultimoConviteBanner.escritorio_nome || "Contabilidade"}) ` +
                  `foi pré-cadastrado no portal Educa.Melhor.\n\nAtive sua conta pelo link abaixo (o código OTP será enviado para ${ultimoConviteBanner.email}):\n${url}`;
                window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank", "noopener,noreferrer");
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              📲 WhatsApp
            </button>
            <button
              type="button"
              onClick={() => setUltimoConviteBanner(null)}
              className="px-2 py-1 text-slate-400 hover:text-slate-600 font-bold"
              title="Fechar aviso"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* KPIs Executivos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Escritórios Ativos
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {kpis.escritoriosAtivos}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {kpis.pendentesOtp} aguardando ativação OTP
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Unidades Ativas em Carteiras
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">
            {kpis.unidadesAtivas}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Escolas (UExL) + {kpis.regionaisAtivas} Regional(is) (UExR)
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            MRR Contábil Estimado
          </div>
          <div className="text-2xl font-extrabold text-indigo-700 mt-1">
            {formatBRL(kpis.mrrTotal)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Receita mensal normalizada (100% B2B)
          </div>
        </div>

        <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl border border-amber-200 p-4 shadow-sm">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
            Tabela Vigente por Unidade
          </div>
          <div className="text-sm font-bold text-slate-900 mt-1.5 space-y-0.5">
            {(precificacao?.planos || []).map((p) => (
              <div key={p.ciclo} className="flex items-center justify-between text-xs">
                <span className="text-slate-700">{p.nome_plano}:</span>
                <span>
                  {p.lote_fundador_ativo && p.valor_ancora_tabela > p.valor_por_unidade && (
                    <span className="line-through text-slate-400 mr-1.5">
                      {formatBRL(p.valor_ancora_tabela)}
                    </span>
                  )}
                  <strong className="text-emerald-700">{formatBRL(p.valor_por_unidade)}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Busca */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm">
        <input
          type="text"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="🔍 Buscar por nome do escritório, contador, CNPJ/CPF, CRC ou e-mail..."
          className="w-full px-3.5 py-2 text-sm text-slate-900 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Tabela de Escritórios Contábeis */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-slate-500 text-sm">
            Carregando escritórios contábeis...
          </div>
        ) : escritoriosFiltrados.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-slate-800 font-bold">
              Nenhum escritório contábil cadastrado
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Clique em <strong>+ Pré-cadastrar Contador / Escritório</strong> para gerar o convite seguro. O contador selecionará as escolas e CREs (UExR) atendidas e efetuará o pagamento consolidado.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="text-left px-4 py-3">Escritório / Documento</th>
                  <th className="text-left px-4 py-3">Contador Responsável</th>
                  <th className="text-left px-4 py-3">Carteira (Escolas & CREs)</th>
                  <th className="text-left px-4 py-3">Situação</th>
                  <th className="text-right px-4 py-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {escritoriosFiltrados.map((esc) => {
                  const res = esc.resumo_carteira || {};
                  return (
                    <tr key={esc.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900 flex items-center gap-2 flex-wrap">
                          <span>{esc.nome_exibicao}</span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                            {esc.tipo_pessoa}
                          </span>
                          {esc.cortesia_ceo && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-bold">
                              🎁 Cortesia CEO
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {formatDoc(esc.cpf_cnpj)}
                          {esc.crc_registro ? ` • CRC ${esc.crc_registro}/${esc.crc_uf || "DF"}` : ""}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-800">
                          {esc.contador_nome || "—"}
                        </div>
                        <div className="text-xs text-slate-500">
                          {esc.contador_email || esc.email_cobranca}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => abrirModalCarteira(esc)}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold transition"
                        >
                          <span>🏫 {res.escolas_ativas || 0} escola(s)</span>
                          <span>•</span>
                          <span>🏛️ {res.regionais_ativas || 0} CRE(s)</span>
                        </button>
                        {res.aguardando_pagamento > 0 && (
                          <div className="text-[11px] text-amber-700 font-semibold mt-1">
                            ⏳ {res.aguardando_pagamento} aguardando pagamento
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {esc.situacao_conta === "ativo" ? (
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                            Ativo
                          </span>
                        ) : esc.situacao_conta === "pendente" ? (
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                            {esc.convite_expirado ? "Convite Expirado" : "Aguardando OTP"}
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800">
                            {esc.situacao_conta}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                          <button
                            type="button"
                            onClick={() => abrirModalCarteira(esc)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                          >
                            Unidades
                          </button>

                          {esc.situacao_conta === "pendente" && (
                            <button
                              type="button"
                              onClick={() => regenerarConvite(esc)}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-bold text-indigo-700"
                            >
                              Link Convite
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => abrirEditar(esc)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                          >
                            Editar
                          </button>

                          {esc.status === "ativo" ? (
                            <button
                              type="button"
                              onClick={() => alterarStatusEscritorio(esc, "bloqueado")}
                              className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800"
                            >
                              Bloquear
                            </button>
                          ) : esc.status === "bloqueado" ? (
                            <button
                              type="button"
                              onClick={() => alterarStatusEscritorio(esc, "ativo")}
                              className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800"
                            >
                              Reativar
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL CRIAR / EDITAR ESCRITÓRIO CONTÁBIL */}
      {modalForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {modalForm.modo === "editar"
                    ? `Editar Escritório — ${modalForm.escritorio?.nome_exibicao}`
                    : "Pré-cadastrar Contador / Escritório Contábil"}
                </h2>
                <p className="text-xs text-slate-500">
                  Acesso multi-unidade restrito ao módulo Financeiro (PDAF) com verificação OTP por e-mail.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalForm(null)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={salvarEscritorio} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Natureza Jurídica
                  </label>
                  <select
                    value={fTipoPessoa}
                    onChange={(e) => {
                      const novoTipo = e.target.value;
                      setFTipoPessoa(novoTipo);
                      setFCpfCnpj((atual) =>
                        novoTipo === "PJ" ? maskCnpj(atual) : maskCpf(atual)
                      );
                    }}
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
                  >
                    <option value="PJ">PJ — Escritório (CNPJ)</option>
                    <option value="PF">PF — Autônomo (CPF)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nome do Escritório / Fantasia *
                  </label>
                  <input
                    type="text"
                    required
                    value={fNomeExibicao}
                    onChange={(e) => setFNomeExibicao(e.target.value)}
                    placeholder="Ex: Brasília Contabilidade Escolar"
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {fTipoPessoa === "PJ" ? "CNPJ do Escritório *" : "CPF do Contador *"}
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={fTipoPessoa === "PJ" ? 18 : 14}
                    value={fCpfCnpj}
                    onChange={(e) => {
                      const mascarado =
                        fTipoPessoa === "PJ"
                          ? maskCnpj(e.target.value)
                          : maskCpf(e.target.value);
                      setFCpfCnpj(mascarado);
                      if (fTipoPessoa === "PF") setFContadorCpf(mascarado);
                    }}
                    placeholder={fTipoPessoa === "PJ" ? "00.000.000/0001-00" : "000.000.000-00"}
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Registro CRC
                  </label>
                  <input
                    type="text"
                    value={fCrc}
                    onChange={(e) => setFCrc(e.target.value)}
                    placeholder="Ex: 025410/O"
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Ciclo Padrão
                  </label>
                  <select
                    value={fCiclo}
                    onChange={(e) => setFCiclo(e.target.value)}
                    className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
                  >
                    <option value="MENSAL">Mensal (R$ 15/unid.)</option>
                    <option value="SEMESTRAL">Semestral (R$ 70/unid.)</option>
                    <option value="ANUAL">Anual (R$ 120/unid.)</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <div className="text-xs font-extrabold uppercase text-slate-500 mb-3">
                  Titular Responsável pelo Login & OTP
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Nome Completo do Contador *
                    </label>
                    <input
                      type="text"
                      required
                      value={fContadorNome}
                      onChange={(e) => setFContadorNome(e.target.value)}
                      placeholder="Nome completo do titular"
                      className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      CPF do Contador *
                    </label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      maxLength={14}
                      value={fContadorCpf}
                      onChange={(e) => setFContadorCpf(maskCpf(e.target.value))}
                      placeholder="000.000.000-00"
                      className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      E-mail (Login + Faturas Asaas) *
                    </label>
                    <input
                      type="email"
                      required
                      value={fContadorEmail}
                      onChange={(e) => setFContadorEmail(e.target.value)}
                      placeholder="contato@escritorio.com.br"
                      className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      WhatsApp / Telefone
                    </label>
                    <input
                      type="text"
                      inputMode="tel"
                      maxLength={15}
                      value={fTelefone}
                      onChange={(e) => setFTelefone(maskTelefone(e.target.value))}
                      placeholder="(61) 99999-0000"
                      className="w-full px-3 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
              </div>

              {/* Cortesia Piloto CEO */}
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fCortesia}
                    onChange={(e) => setFCortesia(e.target.checked)}
                    className="h-4 w-4 rounded text-amber-600"
                  />
                  <span className="text-xs font-extrabold text-amber-950">
                    🎁 Conceder Cortesia Piloto CEO (isenta cobrança Asaas durante o período de cortesia)
                  </span>
                </label>

                {fCortesia && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-bold text-amber-900 mb-1">
                        Válida até (opcional)
                      </label>
                      <input
                        type="date"
                        value={fCortesiaAte}
                        onChange={(e) => setFCortesiaAte(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs text-slate-900 border border-amber-300 rounded-lg bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-amber-900 mb-1">
                        Motivo / Observação
                      </label>
                      <input
                        type="text"
                        value={fCortesiaMotivo}
                        onChange={(e) => setFCortesiaMotivo(e.target.value)}
                        placeholder="Ex: Piloto demonstração CRE Planaltina"
                        className="w-full px-3 py-1.5 text-xs text-slate-900 border border-amber-300 rounded-lg bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {erroForm && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-800">
                  ❌ {erroForm}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalForm(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-50"
                >
                  {salvando
                    ? "Salvando..."
                    : modalForm.modo === "editar"
                    ? "Salvar Alterações"
                    : "Pré-cadastrar e Gerar Convite"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CONVITE SEGURO 72H */}
      {modalConvite && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                🔑 Link de Ativação Gerado (72h)
              </h3>
              <button
                type="button"
                onClick={() => setModalConvite(null)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                ×
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 space-y-1">
              <div>
                <strong>Contador(a):</strong> {modalConvite.nome}
              </div>
              <div>
                <strong>E-mail vinculado (OTP):</strong> {modalConvite.email}
              </div>
              <p className="text-[11px] text-blue-700 pt-1">
                Por segurança Zero-Trust, somente quem tiver acesso à caixa de entrada de{" "}
                <strong>{modalConvite.email}</strong> conseguirá validar o código OTP e criar a senha.
              </p>
            </div>

            <div className="p-3 bg-slate-100 rounded-xl text-xs font-mono break-all text-slate-800 border border-slate-200">
              {linkConvite}
            </div>

            <div className="flex flex-wrap gap-2.5 justify-end">
              <button
                type="button"
                onClick={copiarConvite}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                {copiado ? "✓ Link Copiado!" : "📋 Copiar Link"}
              </button>
              <button
                type="button"
                onClick={enviarConviteWhatsApp}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                📲 Enviar por WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CARTEIRA DE UNIDADES (CEO OVERRIDE / TRANSFERÊNCIA) */}
      {modalCarteira && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Carteira de Unidades — {modalCarteira.nome_exibicao}
                </h3>
                <p className="text-xs text-slate-500">
                  O próprio contador pode selecionar e pagar suas unidades no painel dele. Use esta tela para vincular manualmente, conceder piloto ou transferir carteira entre contadores.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalCarteira(null)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                ×
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 space-y-3">
              <input
                type="text"
                value={buscaUnidade}
                onChange={(e) => setBuscaUnidade(e.target.value)}
                placeholder="Buscar escola pública (UExL) ou regional (UExR) por nome, sigla, CRE ou CNPJ..."
                className="w-full px-3.5 py-2 text-sm text-slate-900 border border-slate-300 rounded-xl"
              />

              <div className="flex items-center gap-2 flex-wrap">
                {[
                  { id: "todas", label: "Todas Elegíveis" },
                  { id: "escolas", label: "🏫 Escolas Públicas (UExL)" },
                  { id: "regionais", label: "🏛️ Regionais CRE (UExR)" },
                  {
                    id: "deste_escritorio",
                    label: `✓ Marcadas (${selecionadasCarteiraIds.size})`,
                  },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltroTipoUnidade(f.id)}
                    className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                      filtroTipoUnidade === f.id
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[46vh]">
              {unidadesFiltradasModal.map((u) => {
                const idNum = Number(u.id);
                const checked = selecionadasCarteiraIds.has(idNum);
                const deOutro =
                  u.escritorio_ativo_id &&
                  Number(u.escritorio_ativo_id) !== Number(modalCarteira.id);

                return (
                  <label
                    key={u.id}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition ${
                      checked
                        ? "bg-blue-50/80 border-blue-300"
                        : "bg-white border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleUnidadeCarteira(idNum)}
                        className="h-4 w-4 rounded text-blue-600"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-2">
                          <span>
                            {u.eh_uex_regional ? "🏛️" : "🏫"} {u.apelido || u.nome}
                          </span>
                          {u.eh_uex_regional ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-extrabold">
                              UExR • CRE
                            </span>
                          ) : u.regional_label ? (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                              {u.regional_label}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {u.nome}
                          {u.cnpj ? ` • CNPJ ${u.cnpj}` : ""}
                        </div>
                      </div>
                    </div>

                    {deOutro && (
                      <span className="shrink-0 text-[11px] px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-bold">
                        Em: {u.escritorio_ativo_nome}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 rounded-b-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ativarImediatoCeo}
                    onChange={(e) => setAtivarImediatoCeo(e.target.checked)}
                    className="h-4 w-4 rounded text-emerald-600"
                  />
                  <span>Ativar acesso PDAF imediatamente pelo CEO</span>
                </label>

                {ativarImediatoCeo && (
                  <select
                    value={diasCoberturaCeo}
                    onChange={(e) => setDiasCoberturaCeo(Number(e.target.value))}
                    className="px-2.5 py-1 border border-slate-300 rounded-lg bg-white text-slate-900 font-semibold"
                  >
                    <option value={30}>30 dias (Mensal)</option>
                    <option value={180}>180 dias (Semestral)</option>
                    <option value={365}>365 dias (Anual)</option>
                  </select>
                )}

                <label className="flex items-center gap-2 font-semibold text-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={permitirTransferencia}
                    onChange={(e) => setPermitirTransferencia(e.target.checked)}
                    className="h-4 w-4 rounded text-amber-600"
                  />
                  <span>Autorizar transferência se unidade estiver em outro escritório</span>
                </label>
              </div>

              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-slate-600">
                  +{diffCarteira.vincular.length} para vincular • −{diffCarteira.desvincular.length} para desvincular
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setModalCarteira(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold"
                  >
                    Fechar
                  </button>
                  <button
                    type="button"
                    disabled={salvandoCarteira || diffCarteira.total === 0}
                    onClick={salvarCarteiraCeo}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {salvandoCarteira ? "Salvando..." : "Salvar Vínculos da Carteira"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
