// Pequenos utilitários de interface
import { icon } from './icons.js';
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}

export function toast(msg, type = 'info', ms = 3200) {
  const box = $('#toasts');
  if (!box) return;
  const t = h('div', { class: 'toast ' + type }, msg);
  box.appendChild(t);
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

let modalSeq = 0;
export function modal(title, body, opts = {}) {
  const back = h('div', { class: 'modal-back' });
  const opener = document.activeElement;
  const close = () => {
    back.remove();
    opts.onClose?.();
    // devolve o foco para quem abriu o diálogo
    if (opener && document.contains(opener) && !document.querySelector('.modal-back')) opener.focus?.({ preventScroll: true });
  };
  const titleId = 'mdl' + ++modalSeq;
  const box = h('div', { class: 'modal ' + (opts.cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
    h('div', { class: 'modal-head' }, h('h2', { id: titleId }, title), h('button', { class: 'icon-btn', title: 'Fechar (Esc)', 'aria-label': 'Fechar', onclick: close }, icon('close', 18))),
    h('div', { class: 'modal-body' }, body));
  back.appendChild(box);
  back.addEventListener('pointerdown', (e) => { if (e.target === back && !opts.sticky) close(); });
  // Tab fica dentro do diálogo
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...box.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  document.body.appendChild(back);
  // foco inicial: botão principal, senão o primeiro campo, senão o fechar
  requestAnimationFrame(() => (box.querySelector('.btn.primary') || box.querySelector('.modal-body input, .modal-body button') || box.querySelector('.modal-head .icon-btn'))?.focus({ preventScroll: true }));
  return { close, el: box, back };
}

export function confirmBox(msg) {
  return new Promise((res) => {
    const m = modal('Confirmar', h('div', {},
      h('p', {}, msg),
      h('div', { class: 'row end' },
        h('button', { class: 'btn', onclick: () => { m.close(); res(false); } }, 'Cancelar'),
        h('button', { class: 'btn primary', onclick: () => { res(true); m.close(); } }, 'Confirmar'))), { cls: 'small', onClose: () => res(false) });
  });
}

export function busy(msg) {
  const el = h('div', { class: 'busy' }, h('div', { class: 'spinner' }), h('span', {}, msg));
  document.body.appendChild(el);
  return { set: (m) => (el.querySelector('span').textContent = m), done: () => el.remove() };
}
