/** Jam WIB di layar masuk. Di aplikasi presensi, jam adalah hal pertama yang dicari orang. */
import { useEffect, useState } from 'react';
import { getNowWIBTime } from '../lib/dateFormatter';

const tanggal = (d: Date) =>
  d.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export default function JamMasuk() {
  const [kini, setKini] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setKini(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="masuk-jam">
      <time>
        {getNowWIBTime(kini)}
        <small>WIB</small>
      </time>
      <span>{tanggal(kini)}</span>
    </div>
  );
}
