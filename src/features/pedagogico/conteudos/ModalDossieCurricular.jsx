// src/features/pedagogico/conteudos/ModalDossieCurricular.jsx
// ============================================================================
// Modal limpo e tabulado para consulta institucional do Dossiê de Blindagem
// Curricular (v3.0) por Direção, Coordenação e Professores.
// ============================================================================

import React, { useState } from "react";
import { BookMarked, CheckCircle2, HelpCircle, Layers, ShieldCheck, X } from "lucide-react";
import {
  DOSSIE_CAMADAS,
  DOSSIE_MATRIZ_CONSOLIDADA,
  DOSSIE_OBJECOES,
  DOSSIE_PREREQUISITOS,
} from "./dossieBlindagemData";

const ABAS = [
  { id: "camadas", label: "4 Camadas Normativas", icon: ShieldCheck },
  { id: "matriz", label: "Matriz Consolidada (13/13)", icon: Layers },
  { id: "prereq", label: "Pré-Requisitos", icon: BookMarked },
  { id: "objecoes", label: "Guia Pedagógico", icon: HelpCircle },
];

export default function ModalDossieCurricular({ open, onClose }) {
  const [aba, setAba] = useState("camadas");

  if (!open) return null;

  return (
    <div
      className="cpv-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Dossiê de Blindagem Curricular v3.0"
      onClick={onClose}
    >
      <div className="cpv-modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="cpv-modal-header">
          <div className="cpv-modal-title-wrap">
            <div className="cpv-modal-shield">
              <ShieldCheck size={22} />
            </div>
            <div>
              <span className="cpv-modal-eyebrow">Documento Institucional • Catálogo Oficial v3.0</span>
              <h2 className="cpv-modal-title">Dossiê de Blindagem Curricular</h2>
            </div>
          </div>
          <button
            type="button"
            className="cpv-modal-close"
            onClick={onClose}
            aria-label="Fechar dossiê"
          >
            <X size={18} />
          </button>
        </div>

        <div className="cpv-modal-tabs" role="tablist">
          {ABAS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={aba === t.id}
                onClick={() => setAba(t.id)}
                className={`cpv-modal-tab ${aba === t.id ? "is-active" : ""}`}
              >
                <Icon size={15} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="cpv-modal-body">
          {aba === "camadas" && (
            <div className="cpv-dossie-grid">
              {DOSSIE_CAMADAS.map((camada) => (
                <div key={camada.numero} className="cpv-dossie-card">
                  <div className="cpv-dossie-card-head">
                    <span className="cpv-dossie-num">Camada {camada.numero}</span>
                    <h3>{camada.titulo}</h3>
                    <p>{camada.resumo}</p>
                  </div>
                  <ul>
                    {camada.itens.map((txt, idx) => (
                      <li key={idx}>
                        <CheckCircle2 size={14} className="cpv-dossie-check" />
                        <span>{txt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {aba === "matriz" && (
            <div className="cpv-dossie-table-wrap">
              <table className="cpv-dossie-table">
                <thead>
                  <tr>
                    <th>Disciplina</th>
                    <th>Segmento</th>
                    <th>Volumes</th>
                    <th>Capítulos</th>
                    <th>Habilidades BNCC Auditadas</th>
                  </tr>
                </thead>
                <tbody>
                  {DOSSIE_MATRIZ_CONSOLIDADA.map((row) => (
                    <tr key={row.disciplina}>
                      <td className="is-strong">{row.disciplina}</td>
                      <td>{row.segmento}</td>
                      <td className="is-center">{row.volumes}</td>
                      <td className="is-center">{row.capitulos}</td>
                      <td>{row.bncc}</td>
                    </tr>
                  ))}
                  <tr className="cpv-dossie-total-row">
                    <td>TOTAL CONGELADO (13/13)</td>
                    <td>6º Ano EF – 3ª Série EM</td>
                    <td className="is-center">272</td>
                    <td className="is-center">549</td>
                    <td>1.115 registros oficiais BNCC auditados</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {aba === "prereq" && (
            <div className="cpv-dossie-table-wrap">
              <table className="cpv-dossie-table">
                <thead>
                  <tr>
                    <th>Disciplina Fornecedora</th>
                    <th>Conteúdo-Base Entregue</th>
                    <th>Disciplina Consumidora</th>
                    <th>Aplicação Prática</th>
                  </tr>
                </thead>
                <tbody>
                  {DOSSIE_PREREQUISITOS.map((row, i) => (
                    <tr key={i}>
                      <td className="is-strong">{row.fornecedora}</td>
                      <td>{row.conteudo}</td>
                      <td className="is-strong">{row.consumidora}</td>
                      <td>{row.aplicacao}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {aba === "objecoes" && (
            <div className="cpv-objecoes-list">
              {DOSSIE_OBJECOES.map((item, idx) => (
                <div key={idx} className="cpv-objecao-card">
                  <div className="cpv-objecao-q">{item.objecao}</div>
                  <div className="cpv-objecao-a">{item.resposta}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
