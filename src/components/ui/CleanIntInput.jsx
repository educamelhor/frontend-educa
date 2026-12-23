// src/components/ui/CleanIntInput.jsx
import React, { useState, useEffect } from "react";

/**
 * Input numérico inteiro sem os defeitos nativos de <input type="number"> no React/Chrome:
 * 1) Permite apagar completamente o "0" com Backspace/Delete (campo fica vazio durante edição).
 * 2) Remove zeros à esquerda na hora ("0" + "12" vira "12", nunca "012" ou "08").
 * 3) Bloqueia números negativos ("-") aplicando fallback imediato (0).
 * 4) Ao sair do campo vazio (onBlur), aplica fallback automático (padrão 0).
 */
export default function CleanIntInput({
  value,
  onChangeValue,
  min = 0,
  max = 9999,
  fallback = 0,
  disabled = false,
  placeholder = "",
  className = "",
  title = "",
  name = "",
}) {
  const safeMin = Math.max(0, Number(min) || 0);
  const safeMax = Math.max(safeMin, Number(max) || 9999);
  const safeFallback = Math.min(
    safeMax,
    Math.max(safeMin, Number(fallback ?? safeMin) || 0)
  );

  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => {
    if (value === "" || value === null || value === undefined) return String(safeFallback);
    const n = parseInt(value, 10);
    return Number.isNaN(n) || n < 0 ? String(safeFallback) : String(n);
  });

  useEffect(() => {
    if (!focused) {
      if (value === "" || value === null || value === undefined) {
        setDraft(String(safeFallback));
      } else {
        const n = parseInt(value, 10);
        setDraft(Number.isNaN(n) || n < 0 ? String(safeFallback) : String(n));
      }
    }
  }, [value, focused, safeFallback]);

  const handleChange = (e) => {
    const raw = String(e.target.value ?? "");

    if (raw.trim() === "") {
      setDraft("");
      onChangeValue?.(safeFallback);
      return;
    }

    if (raw.includes("-")) {
      setDraft(String(safeFallback));
      onChangeValue?.(safeFallback);
      return;
    }

    const digits = raw.replace(/\D/g, "");
    if (!digits) {
      setDraft("");
      onChangeValue?.(safeFallback);
      return;
    }

    let num = parseInt(digits, 10);
    if (Number.isNaN(num) || num < 0) num = 0;
    if (num > safeMax) num = safeMax;

    setDraft(String(num));
    onChangeValue?.(num);
  };

  const handleBlur = () => {
    setFocused(false);
    if (draft === "") {
      setDraft(String(safeFallback));
      onChangeValue?.(safeFallback);
      return;
    }
    let num = parseInt(draft, 10);
    if (Number.isNaN(num) || num < 0) num = safeFallback;
    if (num < safeMin) num = safeMin;
    if (num > safeMax) num = safeMax;
    setDraft(String(num));
    onChangeValue?.(num);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (e.key === "-" || e.key === "+" || e.key === "e" || e.key === "E") {
      e.preventDefault();
      if (e.key === "-") {
        setDraft(String(safeFallback));
        onChangeValue?.(safeFallback);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const cur = draft === "" ? safeFallback : parseInt(draft, 10) || 0;
      const next = Math.min(safeMax, cur + 1);
      setDraft(String(next));
      onChangeValue?.(next);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const cur = draft === "" ? safeFallback : parseInt(draft, 10) || 0;
      const next = Math.max(safeMin, cur - 1);
      setDraft(String(next));
      onChangeValue?.(next);
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      name={name || undefined}
      disabled={disabled}
      placeholder={placeholder || undefined}
      title={title || undefined}
      value={focused ? draft : draft === "" ? String(safeFallback) : draft}
      onFocus={() => {
        setFocused(true);
        const n = parseInt(value, 10);
        setDraft(Number.isNaN(n) || n < 0 ? String(safeFallback) : String(n));
      }}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={className}
    />
  );
}
