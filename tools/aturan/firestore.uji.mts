/** Uji `firestore.rules` di emulator: `npm run test:aturan`. */
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let lingkungan: RulesTestEnvironment;
let tamu: Firestore;
let admin: Firestore;
let orangLain: Firestore;

const tagihan = {
  username: 'budi',
  status: 'menunggu',
  nominal: 25_000,
  durasi: 1,
};

beforeAll(async () => {
  lingkungan = await initializeTestEnvironment({
    projectId: 'tetuko-uji',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  const sebagai = (uid?: string) =>
    (uid
      ? lingkungan.authenticatedContext(uid)
      : lingkungan.unauthenticatedContext()
    ).firestore() as unknown as Firestore;
  tamu = sebagai();
  admin = sebagai('uid-admin');
  orangLain = sebagai('uid-lain');
});

beforeEach(async () => {
  await lingkungan.clearFirestore();
  await lingkungan.withSecurityRulesDisabled(async (konteks) => {
    const db = konteks.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'tetuko_admin/uid-admin'), { aktif: true });
    await setDoc(doc(db, 'settings/app_auth'), { passwordHash: 'x' });
    await setDoc(doc(db, 'tetuko_users/u1'), { username: 'budi' });
    await setDoc(doc(db, 'tetuko_langganan/budi'), { masaAkhir: '2027' });
    await setDoc(doc(db, 'tetuko_tagihan/t1'), tagihan);
  });
});

afterAll(() => lingkungan.cleanup());

describe('langganan', () => {
  it('bisa diperiksa siapa pun, tetapi tidak bisa diperpanjang sendiri', async () => {
    await assertSucceeds(getDoc(doc(tamu, 'tetuko_langganan/budi')));
    for (const db of [tamu, orangLain]) {
      await assertFails(
        setDoc(doc(db, 'tetuko_langganan/budi'), { gratis: true }),
      );
      await assertFails(getDocs(collection(db, 'tetuko_langganan')));
    }
    await assertSucceeds(
      setDoc(doc(admin, 'tetuko_langganan/budi'), { gratis: true }),
    );
  });
});

describe('tagihan', () => {
  it('pengguna membuat, mengonfirmasi, dan membatalkan', async () => {
    await assertSucceeds(setDoc(doc(tamu, 'tetuko_tagihan/t2'), tagihan));
    await assertSucceeds(
      updateDoc(doc(tamu, 'tetuko_tagihan/t2'), { dikonfirmasiAt: 'kini' }),
    );
    await assertSucceeds(
      updateDoc(doc(tamu, 'tetuko_tagihan/t2'), { status: 'batal' }),
    );
  });

  it('pengguna tidak bisa melunasi, mengubah nominal, atau menghapus', async () => {
    const t1 = doc(tamu, 'tetuko_tagihan/t1');
    await assertFails(updateDoc(t1, { status: 'lunas' }));
    await assertFails(updateDoc(t1, { nominal: 1 }));
    await assertFails(deleteDoc(t1));
    await assertFails(
      setDoc(doc(tamu, 'tetuko_tagihan/t3'), { ...tagihan, status: 'lunas' }),
    );
    await assertSucceeds(
      updateDoc(doc(admin, 'tetuko_tagihan/t1'), { status: 'lunas' }),
    );
  });
});

describe('akun', () => {
  it('masuk mencari satu username tanpa bisa mengunduh semuanya', async () => {
    const users = collection(tamu, 'tetuko_users');
    await assertSucceeds(
      getDocs(query(users, where('username', '==', 'budi'), limit(1))),
    );
    await assertFails(getDocs(users));
    await assertSucceeds(getDocs(collection(admin, 'tetuko_users')));
  });

  it('hanya admin yang mengubah akun, kata sandi admin, dan pengaturan', async () => {
    for (const jalur of [
      'tetuko_users/u1',
      'settings/app_auth',
      'tetuko_pengaturan/billing',
    ]) {
      await assertFails(setDoc(doc(tamu, jalur), { a: 1 }));
      await assertFails(setDoc(doc(orangLain, jalur), { a: 1 }));
      await assertSucceeds(setDoc(doc(admin, jalur), { a: 1 }));
    }
  });

  it('tidak ada yang bisa mengangkat dirinya menjadi admin', async () => {
    for (const db of [tamu, orangLain, admin])
      await assertFails(
        setDoc(doc(db, 'tetuko_admin/uid-lain'), { aktif: true }),
      );
  });
});

describe('data milik perangkat', () => {
  it('kredensial server dan cadangan preset tetap berjalan', async () => {
    for (const jalur of ['settings/login_jatim__budi', 'cloud_sync/p__budi']) {
      await assertSucceeds(setDoc(doc(tamu, jalur), { encrypted: 'x' }));
      await assertSucceeds(getDoc(doc(tamu, jalur)));
    }
    await assertFails(getDocs(collection(tamu, 'settings')));
    await assertFails(getDocs(collection(tamu, 'cloud_sync')));
  });
});
