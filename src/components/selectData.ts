export const namedOptions = (items: Record<string, { name: string }>) =>
  Object.entries(items).map(([value, { name }]) => ({ value, label: name }))

export const genreOptions = (items: Record<string, { name: string; genre: string }>) =>
  [...new Set(Object.values(items).map((item) => item.genre))].map((group) => ({
    group,
    items: Object.entries(items)
      .filter(([, item]) => item.genre === group)
      .map(([value, { name }]) => ({ value, label: name })),
  }))
