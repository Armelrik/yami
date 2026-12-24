"use client";
import { useState } from "react";
const PER_PAGE = 10;
// Découpe une liste en pages de dix ; la barre n'apparaît qu'au-delà.
export function usePages<T>(items: T[], label: string) {
  const [wanted, turn] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / PER_PAGE)),
    page = Math.min(wanted, pages);
  return {
    turn,
    shown: items.slice((page - 1) * PER_PAGE, page * PER_PAGE),
    pager: pages > 1 && (
      <div className="pages" role="navigation" aria-label={label}>
        <button
          type="button"
          className="ghost"
          disabled={page === 1}
          onClick={() => turn(page - 1)}
        >
          Précédent
        </button>
        <span>
          Page {page} sur {pages}
        </span>
        <button
          type="button"
          className="ghost"
          disabled={page === pages}
          onClick={() => turn(page + 1)}
        >
          Suivant
        </button>
      </div>
    ),
  };
}
