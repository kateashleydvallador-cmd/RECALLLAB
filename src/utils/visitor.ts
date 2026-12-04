const VISITOR_STORAGE_KEY = 'recalllab_visitor_id';

export function getVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `vis_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
        : `vis_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
    localStorage.setItem(VISITOR_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `vis_ephemeral_${Date.now().toString(36)}`;
  }
}
