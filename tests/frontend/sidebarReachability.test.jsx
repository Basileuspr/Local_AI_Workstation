import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { parseHTML } from 'linkedom';
import { afterEach, expect, it, vi } from 'vitest';
import SidebarNavigation from '../../src/components/SidebarNavigation';

let root;
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
  vi.unstubAllGlobals();
});

it('lets utilities scroll with grouped tabs in short panes and pins them again when space returns', async () => {
  const dom = parseHTML('<html><body><div id="sidebar"></div></body></html>');
  vi.stubGlobal('window', dom.window);
  vi.stubGlobal('document', dom.document);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  let measure;
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback) { measure = callback; }
    observe() {}
    disconnect() {}
  });
  const sidebar = document.getElementById('sidebar');
  sidebar.clientHeight = 720;
  root = createRoot(sidebar);
  await act(async () => root.render(<SidebarNavigation activeTab="chats" onSelect={() => {}} />));
  const body = sidebar.querySelector('.sidebar-nav-body');
  const tools = sidebar.querySelector('.sidebar-utilities');
  const chats = sidebar.querySelector('[data-sidebar-route="chats"]');
  expect(body.contains(tools) && body.contains(chats)).toBe(true);
  const search = sidebar.querySelector('[aria-label="Find a tab"]');
  expect(body.contains(search)).toBe(false);
  expect(search.dataset.noEmoji).toBe('true');
  tools.offsetHeight = 150;
  body.clientHeight = 127;
  await act(async () => measure());
  expect(body.classList.contains('scroll-utilities')).toBe(true);
  body.clientHeight = 460;
  await act(async () => measure());
  expect(body.classList.contains('scroll-utilities')).toBe(false);
});
