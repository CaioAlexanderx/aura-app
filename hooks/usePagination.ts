import { useState, useMemo, useEffect } from "react";

export function usePagination<T>(items: T[], pageSize = 20, resetKey?: string | number) {
  // Guarda o primeiro produto da página, e não o número dela: se o tamanho da página
  // mudar, a pessoa continua vendo o que estava vendo.
  const [primeiro, setPrimeiro] = useState(0);
  const page = Math.floor(primeiro / pageSize) + 1;

  // Reset to page 1 whenever the reset key changes (e.g. search/filter changes)
  useEffect(() => {
    setPrimeiro(0);
  }, [resetKey]);

  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const paginated = useMemo(
    () => items.slice((safePage - 1) * pageSize, safePage * pageSize),
    [items, safePage, pageSize]
  );

  function goTo(p: number) {
    setPrimeiro((Math.max(1, Math.min(totalPages, p)) - 1) * pageSize);
  }

  return { paginated, page: safePage, totalPages, total: items.length, goTo, primeiro: Math.min(primeiro, Math.max(0, items.length - 1)), irAoItem: setPrimeiro };
}
