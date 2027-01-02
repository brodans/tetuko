/** Ornamen latar halaman masuk dan pilih server: lingkaran di kanan atas, gelombang di bawah. */
export default function LatarMasuk() {
  return (
    <div className="login-ornament" aria-hidden="true">
      <span />
      <span />
      <span />
      <svg viewBox="0 0 1440 160" preserveAspectRatio="none">
        <path
          className="wave"
          d="M0 8C230 14 330 118 700 120S1180 96 1440 152V160H0Z"
        />
        <path className="line" d="M0 8C230 14 330 118 700 120" />
      </svg>
    </div>
  );
}
