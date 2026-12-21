function parsePage(query, defaultLimit = 10, maxLimit = 50) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || defaultLimit, 1), maxLimit);
  return { page, limit, skip: (page - 1) * limit };
}

const pageMeta = (totalItems, page, limit) => ({
  totalItems,
  currentPage: page,
  pageSize: limit,
  totalPages: Math.max(Math.ceil(totalItems / limit), 1),
});

module.exports = { parsePage, pageMeta };
