// src/features/financeiro/PillsDossiePdaf.jsx
// ============================================================================
// Pílulas compactas [OS] [NF] [CP] para abertura rápida do Dossiê Comprobatório
// Usado tanto pela Escola (PdafPage) quanto pela Auditoria Regional (CreUniagPage)
// ============================================================================

import React, { useState, useRef, useEffect } from "react";
import { toast } from "react-hot-toast";
import api from "../../services/api";
import { abrirDocumentoDossiePdaf, abrirDossieMescladoPdaf } from "./financeiroUtils";

const TIPOS_META = [
  {
    codigo: "OS_ORCAMENTOS",
    sigla: "OS",
    titulo: "Ordem de Serviço / 3 Orçamentos",
  },
  {
    codigo: "NOTA_FISCAL",
    sigla: "NF",
    titulo: "Nota Fiscal (NF-e / NFS-e)",
  },
  {
    codigo: "COMPROVANTE",
    sigla: "CP",
    titulo: "Comprovante(s) de Pagamento",
  },
];

export default function PillsDossiePdaf({
  documentos = [],
  isCre = false,
  escolaId = null,
  onAnexarFaltante = null,
}) {
  const [menuAbertoTipo, setMenuAbertoTipo] = useState(null);
  const [abrindoId, setAbrindoId] = useState(null);
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (!menuAbertoTipo) return;
    function handleFora(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setMenuAbertoTipo(null);
      }
    }
    document.addEventListener("mousedown", handleFora);
    return () => document.removeEventListener("mousedown", handleFora);
  }, [menuAbertoTipo]);

  async function handleAbrirDoc(doc) {
    setMenuAbertoTipo(null);
    setAbrindoId(doc.id);
    try {
      await abrirDocumentoDossiePdaf(api, doc.id, { escolaId, isCre });
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Não foi possível abrir o documento."
      );
    } finally {
      setAbrindoId(null);
    }
  }

  async function handleAbrirMesclado(docs, codigo) {
    setMenuAbertoTipo(null);
    setAbrindoId(`MESCLA_${codigo}`);
    try {
      await abrirDossieMescladoPdaf(
        api,
        docs.map((d) => d.id),
        { escolaId, isCre }
      );
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Não foi possível unir os documentos."
      );
    } finally {
      setAbrindoId(null);
    }
  }

  const listaDocs = Array.isArray(documentos) ? documentos : [];

  return (
    <div ref={wrapperRef} className="inline-flex items-center gap-1 relative">
      {TIPOS_META.map((meta) => {
        const doTipo = listaDocs.filter((d) => d.tipo_doc === meta.codigo);
        const temAnexo = doTipo.length > 0;

        if (!temAnexo) {
          const podeClicarAnexar = Boolean(onAnexarFaltante) && !isCre;
          return (
            <button
              key={meta.codigo}
              type="button"
              disabled={!podeClicarAnexar}
              onClick={() => podeClicarAnexar && onAnexarFaltante(meta.codigo)}
              title={
                podeClicarAnexar
                  ? `${meta.titulo}: pendente — clique para anexar`
                  : `${meta.titulo}: não anexado pela escola`
              }
              className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold tracking-tight border border-dashed transition ${
                podeClicarAnexar
                  ? "bg-slate-50 text-slate-400 border-slate-300 hover:border-blue-400 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
                  : "bg-slate-50 text-slate-300 border-slate-200 cursor-default"
              }`}
            >
              {meta.sigla}
            </button>
          );
        }

        const carregandoEste =
          doTipo.some((d) => d.id === abrindoId) ||
          abrindoId === `MESCLA_${meta.codigo}`;

        return (
          <div key={meta.codigo} className="relative inline-block">
            <button
              type="button"
              disabled={carregandoEste}
              onClick={() => {
                if (doTipo.length === 1) {
                  handleAbrirDoc(doTipo[0]);
                } else {
                  // Vários arquivos no mesmo card: abre UM único PDF mesclado (ordem de envio)
                  handleAbrirMesclado(doTipo, meta.codigo);
                }
              }}
              title={
                doTipo.length === 1
                  ? `Abrir ${meta.titulo}: ${doTipo[0].nome_original}`
                  : `${meta.titulo}: ${doTipo.length} arquivos — abre todos unidos em um único PDF`
              }
              className="px-1.5 py-0.5 rounded text-[10px] font-extrabold tracking-tight border bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-600 hover:text-white transition cursor-pointer disabled:opacity-50"
            >
              {carregandoEste
                ? "..."
                : doTipo.length > 1
                ? `${meta.sigla}·${doTipo.length}`
                : meta.sigla}
            </button>

            {menuAbertoTipo === meta.codigo && doTipo.length > 1 && (
              <div className="absolute left-0 top-full mt-1 z-40 w-60 rounded-xl bg-white shadow-xl border border-slate-200 py-1.5 text-left">
                <div className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  {meta.titulo}
                </div>
                {doTipo.map((arq, idx) => (
                  <button
                    key={arq.id}
                    type="button"
                    onClick={() => handleAbrirDoc(arq)}
                    className="w-full px-3 py-1.5 text-xs text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 flex items-center gap-2 truncate cursor-pointer"
                    title={arq.nome_original}
                  >
                    <span className="text-[10px] font-bold text-emerald-700 shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="truncate font-medium">
                      {arq.nome_original}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
