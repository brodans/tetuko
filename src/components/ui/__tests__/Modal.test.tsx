// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ConfirmDialog, Modal } from '../Modal';

let akar: Root;
beforeEach(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  akar = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => akar.unmount());
  document.body.innerHTML = '';
});
const escape = () =>
  act(() => {
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
  });

it('Escape hanya menutup modal yang paling atas', () => {
  const tutupBawah = vi.fn();
  const tutupAtas = vi.fn();
  const tampil = (atas: boolean) =>
    act(() =>
      akar.render(
        <>
          <Modal open title="Bawah" onClose={tutupBawah}>
            a
          </Modal>
          <Modal open={atas} title="Atas" onClose={tutupAtas}>
            b
          </Modal>
        </>,
      ),
    );
  tampil(true);
  escape();
  expect(tutupAtas).toHaveBeenCalledOnce();
  expect(tutupBawah).not.toHaveBeenCalled();

  tampil(false);
  escape();
  expect(tutupBawah).toHaveBeenCalledOnce();
});

it('gulir halaman terkunci sampai modal terakhir ditutup', () => {
  const tampil = (a: boolean, b: boolean) =>
    act(() =>
      akar.render(
        <>
          <Modal open={a} title="A" onClose={() => {}}>
            a
          </Modal>
          <Modal open={b} title="B" onClose={() => {}}>
            b
          </Modal>
        </>,
      ),
    );
  tampil(true, true);
  expect(document.body.style.overflow).toBe('hidden');
  tampil(true, false);
  expect(document.body.style.overflow).toBe('hidden');
  tampil(false, false);
  expect(document.body.style.overflow).toBe('');
});

it('konfirmasi yang sedang diproses tidak bisa ditekan dua kali', () => {
  const lanjut = vi.fn();
  act(() =>
    akar.render(
      <ConfirmDialog
        open
        loading
        title="Hapus?"
        message="Dihapus permanen."
        onConfirm={lanjut}
        onCancel={() => {}}
      />,
    ),
  );
  const tombol = [...document.querySelectorAll('button')];
  expect(tombol.length).toBe(2);
  expect(tombol.every((t) => t.disabled)).toBe(true);
});
