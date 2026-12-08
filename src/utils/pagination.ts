export function paginate<T>(items: T[], page: number, pageSize: number) {
  const pageCount = Math.ceil(items.length / pageSize);
  const currentPage = Math.max(0, Math.min(page, pageCount - 1));
  return {
    pageCount,
    currentPage,
    items: items.slice(currentPage * pageSize, (currentPage + 1) * pageSize),
  };
}
