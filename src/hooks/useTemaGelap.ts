import { useSyncExternalStore } from 'react';

const gelap = () => document.documentElement.classList.contains('dark');

function pantau(beri: () => void) {
  const pengamat = new MutationObserver(beri);
  pengamat.observe(document.documentElement, { attributeFilter: ['class'] });
  return () => pengamat.disconnect();
}

/** Tema yang sedang tampil, untuk komponen yang tidak bisa memakai kelas `dark:`. */
export default function useTemaGelap(): boolean {
  return useSyncExternalStore(pantau, gelap);
}
