import { Moon, Sun } from 'lucide-react';

/** Tombol ganti tema yang sama di semua layar. */
export default function TombolTema({
  isDarkMode,
  onToggle,
}: {
  isDarkMode: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDarkMode ? 'Mode terang' : 'Mode gelap'}
      title={isDarkMode ? 'Mode terang' : 'Mode gelap'}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-500/10 transition-colors"
    >
      {isDarkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}
