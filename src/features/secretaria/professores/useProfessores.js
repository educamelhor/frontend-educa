import { useState, useEffect, useCallback } from "react";
import api from "../../../services/api";

export function useProfessores(anoLetivo) {
  const [professores, setProfessores] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchProfessores = useCallback(async () => {
    setLoading(true);
    try {
      const params = anoLetivo ? { ano_letivo: anoLetivo } : undefined;
      const res = await api.get("/api/professores", { params });
      setProfessores(res.data);
    } catch (err) {
      console.error("Erro ao buscar professores:", err);
    } finally {
      setLoading(false);
    }
  }, [anoLetivo]);

  useEffect(() => {
    fetchProfessores();
  }, [fetchProfessores]);

  const reload = () => {
    return fetchProfessores();
  };

  return { professores, loading, reload };
}
