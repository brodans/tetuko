// @vitest-environment jsdom
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useBackButton } from '../useBackButton';

/** Fungsi yang dipanggil MainActivity.kt, diambil dari index.html supaya yang diuji kode aslinya. */
function pasangBack(): () => boolean {
  const html = readFileSync('index.html', 'utf8');
  const isi = /window\.__tetukoBack = (function \(\) \{[\s\S]*?\n {8}\});/.exec(
    html,
  )![1];
  return new Function('window', `return ${isi}`)(window);
}

it('modal paling atas didahulukan, dan berhenti setelah ditutup', () => {
  const back = pasangBack();
  const halaman = vi.fn(() => true);
  const modal = vi.fn(() => true);
  renderHook(() => useBackButton(true, halaman));
  const { unmount } = renderHook(() => useBackButton(true, modal));
  expect(back()).toBe(true);
  expect(modal).toHaveBeenCalledOnce();
  expect(halaman).not.toHaveBeenCalled();
  unmount();
  back();
  expect(halaman).toHaveBeenCalledOnce();
});

it('tanpa penangan, aplikasi yang memutuskan', () => {
  (window as any).customBackHandlers.length = 0;
  expect(pasangBack()()).toBe(false);
});
