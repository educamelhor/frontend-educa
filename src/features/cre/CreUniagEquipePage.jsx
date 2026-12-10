// src/features/cre/CreUniagEquipePage.jsx
// ============================================================================
// EDUCA.MELHOR — CRE > UNIAG > Equipe (/cre/uniag/equipe) — Padrão CLEAN + MODULAR
// Exclusivo da Chefe da UNIAG:
//   Nível 1: Resumo de cobertura + chips da equipe (a própria Chefe + servidores)
//   Nível 2: Ao clicar no membro → chips das escolas da Regional para montar a carteira
//   Nível 3: Salvar carteira (transferência explícita quando a escola é de outro membro)
// ============================================================================

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import {
  ArrowLeftIcon,
  UserPlusIcon,
  XMarkIcon,
  ClipboardDocumentIcon,
  EnvelopeIcon,
  NoSymbolIcon,
  MagnifyingGlassIcon,
} from "@heroicons/react/24/outline";
import api from "../../services/api";

const SITUACAO_META = {
  ativo: { label: "Ativo", cls: "bg-emerald-50 text-emerald-800 border-emerald-300" },
  pendente: { label: "Convite pendente", cls: "bg-amber-50 text-amber-900 border-amber-300" },
  bloqueado: { label: "Bloqueado", cls: "bg-rose-50 text-rose-800 border-rose-300" },
};

const PAGAMENTO_LABEL = {
  PAGO: "Módulo ativo",
  CORTESIA: "Módulo habilitado",
  VENCIDO: "Histórico habilitado",
  AGUARDANDO: "Em habilitação",
  SEM_CONTRATO: "Sem contabilidade vinculada",
};

function formatarCpf(raw) {
  const d = String(raw || "").replace(/\D/g, "").slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export default function CreUniagEquipePage() {
  const navigate = useNavigate();

  const [membros, setMembros] = useState([]);
  const [resumo, setResumo] = useState(null);
  const [escolas, setEscolas] = useState([]);
  const [carregando, setCarregando] = useState(true);

  const [membroSelId, setMembroSelId] = useState(null);
  const [selecao, setSelecao] = useState(new Set());
  const [busca, setBusca] = useState("");
  const [salvando, setSalvando] = useState(false);

  const [modalNovo, setModalNovo] = useState(false);
  const [novoNome, setNovoNome] = useState("");
  const [novoCpf, setNovoCpf] = useState("");
  const [novoEmail, setNovoEmail] = useState("");
  const [cadastrando, setCadastrando] = useState(false);
  const [linkGerado, setLinkGerado] = useState(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const [rEquipe, rEscolas] = await Promise.all([
        api.get("/api/cre/uniag/equipe"),
        api.get("/api/cre/uniag/equipe/escolas"),
      ]);
      setMembros(Array.isArray(rEquipe.data?.membros) ? rEquipe.data.membros : []);
      setResumo(rEquipe.data?.resumo || null);
      setEscolas(Array.isArray(rEscolas.data?.escolas) ? rEscolas.data.escolas : []);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Erro ao carregar a equipe da UNIAG.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const membroSel = membros.find((m) => m.id === membroSelId) || null;

  useEffect(() => {
    setSelecao(new Set(membroSel ? membroSel.escola_ids : []));
    setBusca("");
  }, [membroSelId, membroSel]);

  const alterou = useMemo(() => {
    if (!membroSel) return false;
    const orig = new Set(membroSel.escola_ids);
    if (orig.size !== selecao.size) return true;
    for (const id of selecao) if (!orig.has(id)) return true;
    return false;
  }, [membroSel, selecao]);

  const escolasFiltradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return escolas;
    return escolas.filter((e) => `${e.apelido} ${e.nome}`.toLowerCase().includes(t));
  }, [escolas, busca]);

  function alternarEscola(escId) {
    setSelecao((prev) => {
      const nova = new Set(prev);
      if (nova.has(escId)) nova.delete(escId);
      else nova.add(escId);
      return nova;
    });
  }

  async function salvarCarteira(transferir = false) {
    if (!membroSel) return;
    setSalvando(true);
    try {
      const { data } = await api.put(`/api/cre/uniag/equipe/${membroSel.id}/carteira`, {
        escola_ids: [...selecao],
        transferir,
      });
      toast.success(data?.message || "Carteira atualizada.");
      await carregar();
    } catch (err) {
      const resp = err?.response?.data;
      if (err?.response?.status === 409 && resp?.code === "ESCOLA_COM_OUTRO_RESPONSAVEL") {
        const lista = (resp.conflitos || [])
          .map((c) => `• ${c.escola_nome} (hoje com ${c.responsavel_nome})`)
          .join("\n");
        if (window.confirm(`Estas escolas já têm responsável:\n\n${lista}\n\nTransferir para ${membroSel.nome}?`)) {
          return await salvarCarteira(true);
        }
      } else {
        toast.error(resp?.message || "Erro ao salvar a carteira.");
      }
    } finally {
      setSalvando(false);
    }
  }

  async function cadastrarServidor(e) {
    e.preventDefault();
    setCadastrando(true);
    try {
      const { data } = await api.post("/api/cre/uniag/equipe", {
        nome: novoNome,
        cpf: novoCpf,
        email: novoEmail,
      });
      toast.success(data?.message || "Servidor(a) cadastrado(a).");
      setLinkGerado({ link: data?.link_ativacao, email_enviado: data?.email_enviado, nome: data?.nome });
      setNovoNome("");
      setNovoCpf("");
      setNovoEmail("");
      await carregar();
      if (data?.servidor_id) setMembroSelId(Number(data.servidor_id));
    } catch (err) {
      toast.error(err?.response?.data?.message || "Erro ao cadastrar servidor(a).");
    } finally {
      setCadastrando(false);
    }
  }

  async function reenviarConvite() {
    if (!membroSel) return;
    try {
      const { data } = await api.post(`/api/cre/uniag/equipe/${membroSel.id}/reenviar-convite`);
      toast.success(data?.message || "Novo convite gerado.");
      setLinkGerado({ link: data?.link_ativacao, email_enviado: data?.email_enviado, nome: membroSel.nome });
      setModalNovo(true);
      await carregar();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Erro ao gerar novo convite.");
    }
  }

  async function desligarServidor() {
    if (!membroSel) return;
    if (
      !window.confirm(
        `Desligar ${membroSel.nome}?\n\nO acesso é bloqueado imediatamente e as ${membroSel.escola_ids.length} escola(s) da carteira voltam para "sem responsável".`
      )
    ) {
      return;
    }
    try {
      const { data } = await api.post(`/api/cre/uniag/equipe/${membroSel.id}/desligar`);
      toast.success(data?.message || "Servidor(a) desligado(a).");
      setMembroSelId(null);
      await carregar();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Erro ao desligar servidor(a).");
    }
  }

  function copiarLink() {
    if (!linkGerado?.link) return;
    navigator.clipboard?.writeText(linkGerado.link);
    toast.success("Link de ativação copiado.");
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          onClick={() => navigate("/cre/uniag")}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-violet-950 bg-white border border-violet-200 hover:bg-violet-50 shadow-xs transition cursor-pointer"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          Prestação de Contas
        </button>

        <button
          type="button"
          onClick={() => {
            setLinkGerado(null);
            setModalNovo(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-violet-700 hover:bg-violet-800 shadow-xs transition cursor-pointer"
        >
          <UserPlusIcon className="w-4 h-4" />
          Novo servidor(a)
        </button>
      </div>

      {/* NÍVEL 1 (CLEAN): título + cobertura + chips da equipe */}
      <h1
        className="text-4xl sm:text-5xl font-bold text-center text-violet-950 mb-5"
        style={{ fontFamily: "'Montserrat', sans-serif" }}
      >
        Equipe UNIAG
      </h1>

      {resumo && (
        <div className="flex flex-wrap justify-center gap-3 mb-8 text-xs font-bold">
          <span className="px-3 py-1.5 rounded-lg bg-white border border-violet-200 text-violet-950">
            {resumo.total_escolas} escola(s) na Regional
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-800">
            {resumo.atribuidas} com responsável
          </span>
          <span
            className={`px-3 py-1.5 rounded-lg border ${
              resumo.sem_responsavel > 0
                ? "bg-rose-50 border-rose-300 text-rose-800"
                : "bg-white border-slate-200 text-slate-600"
            }`}
          >
            {resumo.sem_responsavel} sem responsável
          </span>
        </div>
      )}

      {carregando ? (
        <p className="text-center text-slate-500 py-8">Carregando equipe...</p>
      ) : (
        <div className="flex flex-wrap justify-center gap-4 mb-9">
          {membros.map((m) => {
            const ativo = membroSelId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMembroSelId(m.id)}
                className={`px-6 py-3.5 rounded-xl shadow-md transition transform hover:scale-105 cursor-pointer flex flex-col items-center min-w-[190px] ${
                  ativo
                    ? "bg-green-600 text-white"
                    : "bg-white text-violet-950 border border-violet-400 hover:bg-violet-50"
                }`}
              >
                <span className="text-sm sm:text-base font-semibold max-w-[220px] truncate">
                  {m.eh_chefe ? "Você (Chefe)" : m.nome}
                </span>
                <span className={`mt-1 text-[11px] font-semibold ${ativo ? "text-green-100" : "text-slate-500"}`}>
                  {m.escola_ids.length} escola(s)
                  {!m.eh_chefe && m.situacao !== "ativo" ? ` • ${SITUACAO_META[m.situacao]?.label || m.situacao}` : ""}
                </span>
              </button>
            );
          })}
          {membros.length <= 1 && (
            <p className="w-full text-center text-sm text-slate-500">
              Cadastre os servidores da UNIAG em <strong>Novo servidor(a)</strong> e distribua as escolas.
            </p>
          )}
        </div>
      )}

      {/* NÍVEL 2 (MODULAR): carteira do membro selecionado */}
      {membroSel && (
        <div className="bg-white rounded-xl shadow-md p-5 sm:p-6 space-y-5 border border-slate-200">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-violet-950">
                Carteira de {membroSel.eh_chefe ? "Você (Chefe)" : membroSel.nome}
              </h2>
              {!membroSel.eh_chefe && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span>{membroSel.email}</span>
                  {membroSel.cpf_mascarado && <span>• CPF {membroSel.cpf_mascarado}</span>}
                  <span
                    className={`px-2 py-0.5 rounded-full border font-bold ${
                      SITUACAO_META[membroSel.situacao]?.cls || ""
                    }`}
                  >
                    {membroSel.convite_expirado ? "Convite expirado" : SITUACAO_META[membroSel.situacao]?.label}
                  </span>
                </div>
              )}
            </div>

            {!membroSel.eh_chefe && (
              <div className="flex flex-wrap gap-2">
                {membroSel.situacao === "pendente" && (
                  <button
                    type="button"
                    onClick={reenviarConvite}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-violet-900 bg-violet-50 border border-violet-300 hover:bg-violet-100 cursor-pointer"
                  >
                    <EnvelopeIcon className="w-4 h-4" />
                    Reenviar convite
                  </button>
                )}
                <button
                  type="button"
                  onClick={desligarServidor}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-rose-800 bg-white border border-rose-300 hover:bg-rose-50 cursor-pointer"
                >
                  <NoSymbolIcon className="w-4 h-4" />
                  Desligar
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar escola..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>
            <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-green-600" /> Nesta carteira
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-slate-300" /> Com outro membro
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded border-2 border-dashed border-rose-400" /> Sem responsável
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {escolasFiltradas.map((esc) => {
              const marcada = selecao.has(esc.id);
              const deOutro = !marcada && esc.responsavel_id && esc.responsavel_id !== membroSel.id;
              const semResp = !marcada && !esc.responsavel_id;
              return (
                <button
                  key={esc.id}
                  type="button"
                  onClick={() => alternarEscola(esc.id)}
                  title={`${esc.nome} • ${PAGAMENTO_LABEL[esc.situacao_pagamento] || ""}${
                    esc.responsavel_nome ? ` • Responsável atual: ${esc.responsavel_nome}` : ""
                  }`}
                  className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    marcada
                      ? "bg-green-600 text-white shadow-md"
                      : deOutro
                      ? "bg-slate-200 text-slate-600 hover:bg-slate-300"
                      : semResp
                      ? "bg-white text-violet-950 border-2 border-dashed border-rose-400 hover:bg-rose-50"
                      : "bg-white text-violet-950 border border-violet-300"
                  }`}
                >
                  <span>{esc.apelido || esc.nome}</span>
                  {!esc.liberado_uniag && (
                    <span
                      className={`text-[9px] font-extrabold px-1 rounded ${
                        marcada ? "bg-white/25 text-white" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      PENDENTE
                    </span>
                  )}
                </button>
              );
            })}
            {escolasFiltradas.length === 0 && (
              <p className="text-sm text-slate-500">Nenhuma escola encontrada.</p>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-600">
              {selecao.size} escola(s) selecionada(s). As unidades aparecem na fila de análise do(a) servidor(a) assim que habilitadas com prestação vinculada.
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!alterou || salvando}
                onClick={() => setSelecao(new Set(membroSel.escola_ids))}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
              >
                Descartar
              </button>
              <button
                type="button"
                disabled={!alterou || salvando}
                onClick={() => salvarCarteira(false)}
                className="px-5 py-2 rounded-xl text-sm font-extrabold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 shadow-sm cursor-pointer"
              >
                {salvando ? "Salvando..." : "Salvar carteira"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: novo servidor(a) / link de ativação */}
      {modalNovo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 bg-violet-900 text-white flex items-center justify-between">
              <h2 className="text-lg font-bold">{linkGerado ? "Convite gerado" : "Novo servidor(a) da UNIAG"}</h2>
              <button
                type="button"
                onClick={() => {
                  setModalNovo(false);
                  setLinkGerado(null);
                }}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {linkGerado ? (
              <div className="p-6 space-y-4">
                <p className="text-sm text-slate-700">
                  {linkGerado.email_enviado
                    ? `O convite de ${linkGerado.nome} foi enviado por e-mail. Se preferir, copie o link abaixo.`
                    : `Não foi possível enviar o e-mail para ${linkGerado.nome}. Copie o link e envie manualmente (válido por 72h).`}
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={linkGerado.link || ""}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-slate-50"
                  />
                  <button
                    type="button"
                    onClick={copiarLink}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-bold text-white bg-violet-700 hover:bg-violet-800 cursor-pointer"
                  >
                    <ClipboardDocumentIcon className="w-4 h-4" />
                    Copiar
                  </button>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setModalNovo(false);
                      setLinkGerado(null);
                    }}
                    className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 cursor-pointer"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={cadastrarServidor} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nome completo *</label>
                  <input
                    type="text"
                    value={novoNome}
                    onChange={(e) => setNovoNome(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">CPF *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={novoCpf}
                      onChange={(e) => setNovoCpf(formatarCpf(e.target.value))}
                      placeholder="000.000.000-00"
                      required
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 placeholder:text-slate-400"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">E-mail institucional *</label>
                    <input
                      type="email"
                      value={novoEmail}
                      onChange={(e) => setNovoEmail(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  O convite de ativação (72h) é enviado para este e-mail. Depois de cadastrar, selecione o(a) servidor(a)
                  e marque as escolas da carteira.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalNovo(false)}
                    className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={cadastrando}
                    className="px-5 py-2 rounded-xl text-sm font-bold text-white bg-green-600 hover:bg-green-700 disabled:opacity-50 cursor-pointer"
                  >
                    {cadastrando ? "Cadastrando..." : "Cadastrar e enviar convite"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
