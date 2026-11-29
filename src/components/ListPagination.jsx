export default function ListPagination({
  currentPage = 1,
  totalItems = 0,
  pageSize = 8,
  onPageChange
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, safePage * pageSize);

  const getVisiblePages = () => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, idx) => idx + 1);
    }
    const pages = [1];
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    if (start > 2) pages.push('ellipsis-left');
    for (let p = start; p <= end; p += 1) {
      pages.push(p);
    }
    if (end < totalPages - 1) pages.push('ellipsis-right');
    pages.push(totalPages);
    return pages;
  };

  return (
    <nav className="list-pagination no-print" aria-label="Paginación del listado">
      <span className="list-pagination-summary aia-tabular">
        Mostrando <strong>{startItem}–{endItem}</strong> de <strong>{totalItems}</strong>
      </span>

      <div className="list-pagination-controls">
        <button
          type="button"
          className="list-page-btn list-page-nav"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          title="Página anterior"
          aria-label="Página anterior"
        >
          <span className="material-symbols-outlined">chevron_left</span>
        </button>

        {getVisiblePages().map((entry) =>
          typeof entry === 'string' ? (
            <span key={entry} className="list-page-ellipsis" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              className={`list-page-btn aia-tabular ${entry === safePage ? 'active' : ''}`}
              onClick={() => onPageChange(entry)}
              aria-current={entry === safePage ? 'page' : undefined}
              aria-label={`Ir a la página ${entry}`}
            >
              {entry}
            </button>
          )
        )}

        <button
          type="button"
          className="list-page-btn list-page-nav"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          title="Página siguiente"
          aria-label="Página siguiente"
        >
          <span className="material-symbols-outlined">chevron_right</span>
        </button>
      </div>
    </nav>
  );
}
