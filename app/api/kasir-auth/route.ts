import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import {
  getEnvPasscode,
  getRoleStore,
  hashPasscode,
  resetRoleStore,
  signRoleSessionToken,
  verifyRoleToken,
} from '@/lib/passcodeAuth';

export async function GET(req: NextRequest) {
  const store = getRoleStore('kasir');
  const envCode = getEnvPasscode('kasir');
  const isConfigured = Boolean(envCode) || Boolean(store.claimedHash);
  const authenticated = verifyRoleToken('kasir', req.headers.get('Authorization'));

  return NextResponse.json({
    configured: isConfigured,
    envControlled: Boolean(envCode),
    mode: isConfigured ? 'login' : 'claim',
    authenticated,
  });
}

export async function POST(req: NextRequest) {
  const store = getRoleStore('kasir');
  const envCode = getEnvPasscode('kasir');

  let body: { action?: 'claim' | 'login' | 'reset'; code?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Permintaan tidak valid.' }, { status: 400 });
  }

  if (body.action === 'reset') {
    const authHeader = req.headers.get('Authorization');
    const isAuthorized =
      verifyRoleToken('owner', authHeader) || verifyRoleToken('kasir', authHeader);
    if (!isAuthorized) {
      return NextResponse.json(
        { error: 'Otorisasi Owner atau Kasir diperlukan untuk mereset kode.' },
        { status: 401 }
      );
    }
    if (envCode) {
      return NextResponse.json(
        {
          error:
            'Kode Kasir dikelola melalui Secrets (KASIR_PASSCODE). Ubah atau hapus langsung di panel Settings → Secrets.',
        },
        { status: 409 }
      );
    }
    resetRoleStore('kasir');
    return NextResponse.json({
      success: true,
      mode: 'claim',
      message: 'Kode Kasir berhasil direset. Silakan buat kode baru.',
    });
  }

  const code = (body.code || '').trim();
  if (code.length < 4 || code.length > 32) {
    return NextResponse.json(
      { error: 'Kode Kasir harus terdiri dari 4–32 karakter.' },
      { status: 400 }
    );
  }

  if (body.action === 'claim') {
    if (envCode || store.claimedHash) {
      return NextResponse.json(
        { error: 'Kode Kasir sudah diatur sebelumnya. Silakan masukkan kode.' },
        { status: 409 }
      );
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = hashPasscode(code, salt).toString('hex');
    store.claimedSalt = salt;
    store.claimedHash = derived;

    const token = signRoleSessionToken('kasir', store.sessionSecret);
    return NextResponse.json({
      success: true,
      token,
      message: 'Kode Kasir berhasil dibuat dan diaktifkan.',
    });
  }

  if (body.action === 'login') {
    if (envCode) {
      const salt = 'warkop-kasir-env-verify';
      const inputBuf = hashPasscode(code, salt);
      const targetBuf = hashPasscode(envCode, salt);
      if (!crypto.timingSafeEqual(inputBuf, targetBuf)) {
        return NextResponse.json(
          { error: 'Kode akses Staf Kasir salah.' },
          { status: 401 }
        );
      }
      return NextResponse.json({
        success: true,
        token: signRoleSessionToken('kasir', store.sessionSecret),
      });
    }

    if (!store.claimedHash || !store.claimedSalt) {
      return NextResponse.json(
        { error: 'Kode Kasir belum diatur. Buat kode akses pertama kali.' },
        { status: 400 }
      );
    }

    const inputBuf = hashPasscode(code, store.claimedSalt);
    const targetBuf = Buffer.from(store.claimedHash, 'hex');
    if (
      inputBuf.length !== targetBuf.length ||
      !crypto.timingSafeEqual(inputBuf, targetBuf)
    ) {
      return NextResponse.json(
        { error: 'Kode akses Staf Kasir salah.' },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      token: signRoleSessionToken('kasir', store.sessionSecret),
    });
  }

  return NextResponse.json({ error: 'Aksi tidak valid.' }, { status: 400 });
}
