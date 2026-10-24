// Barramento simples de eventos entre módulos
const map = {};
export const bus = {
  on(ev, fn) { (map[ev] ||= []).push(fn); },
  emit(ev, ...a) { (map[ev] || []).forEach((f) => f(...a)); },
};
