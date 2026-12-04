import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9-_]{10,120}$/;
const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

interface ServiceAccountConfig {
  clientEmail: string;
  privateKey: string;
  spreadsheetId: string | null;
  providerEmail: string;
}

let cachedServiceToken: { token: string; expiresAt: number } | null = null;

function getServiceAccountConfig(): ServiceAccountConfig | null {
  let clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() || '';
  let privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim() || '';

  const rawJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        client_email?: string;
        private_key?: string;
      };
      if (parsed.client_email) clientEmail = parsed.client_email.trim();
      if (parsed.private_key) privateKey = parsed.private_key.trim();
    } catch {
      return null;
    }
  }

  if (!clientEmail || !privateKey) return null;
  privateKey = privateKey.replace(/\\n/g, '\n');

  const rawSheetId = process.env.GOOGLE_SHEET_ID?.trim() || '';
  const spreadsheetId = rawSheetId ? extractSpreadsheetId(rawSheetId) : null;
  const providerEmail =
    process.env.GOOGLE_PROVIDER_EMAIL?.trim() || 'warkoppoint.dpk@gmail.com';

  return { clientEmail, privateKey, spreadsheetId, providerEmail };
}

async function getServiceAccountAccessToken(
  cfg: ServiceAccountConfig
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedServiceToken && cachedServiceToken.expiresAt - 60 > nowSec) {
    return cachedServiceToken.token;
  }

  const header = Buffer.from(
    JSON.stringify({ alg: 'RS256', typ: 'JWT' })
  ).toString('base64url');
  const claim = Buffer.from(
    JSON.stringify({
      iss: cfg.clientEmail,
      scope: SHEETS_SCOPE,
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  ).toString('base64url');

  const signingInput = `${header}.${claim}`;
  const signature = crypto
    .createSign('RSA-SHA256')
    .update(signingInput)
    .sign(cfg.privateKey, 'base64url');

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${signingInput}.${signature}`,
    }),
  });

  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ||
        data.error ||
        'Gagal mendapatkan token Service Account Google.'
    );
  }

  cachedServiceToken = {
    token: data.access_token,
    expiresAt: nowSec + (data.expires_in || 3600),
  };
  return data.access_token;
}

const SHEET_HEADERS = [
  'ID Transaksi',
  'No Antrean',
  'Tanggal Transaksi',
  'Waktu (WIB)',
  'Nama Customer & Layanan',
  'Daftar Item',
  'Subtotal',
  'PB1 (10%)',
  'Total',
  'Metode Bayar',
  'Kasir',
];

function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const candidate = urlMatch ? urlMatch[1] : trimmed;
  return SPREADSHEET_ID_REGEX.test(candidate) ? candidate : null;
}

export async function GET() {
  const cfg = getServiceAccountConfig();
  if (!cfg || !cfg.spreadsheetId) {
    return NextResponse.json({ providerMode: false });
  }

  try {
    const token = await getServiceAccountAccessToken(cfg);
    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${cfg.spreadsheetId}?fields=properties.title,sheets.properties.title`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const meta = await metaRes.json();
    if (!metaRes.ok) {
      return NextResponse.json(
        {
          providerMode: false,
          error: meta?.error?.message || 'Spreadsheet penyedia tidak dapat diakses.',
        },
        { status: metaRes.status }
      );
    }

    const firstSheetTitle = meta.sheets?.[0]?.properties?.title || 'Penjualan';
    return NextResponse.json({
      providerMode: true,
      providerEmail: cfg.providerEmail,
      spreadsheetId: cfg.spreadsheetId,
      title: meta.properties?.title || 'Rekap Penjualan WARKOP POINT',
      sheetTitle: firstSheetTitle,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${cfg.spreadsheetId}`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        providerMode: false,
        error:
          err instanceof Error
            ? err.message
            : 'Gagal menghubungkan akun penyedia Google Sheets.',
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const cfg = getServiceAccountConfig();
  let authHeader = req.headers.get('Authorization');

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    if (!cfg) {
      return NextResponse.json(
        { error: 'Token autentikasi Google diperlukan.' },
        { status: 401 }
      );
    }
    try {
      const token = await getServiceAccountAccessToken(cfg);
      authHeader = `Bearer ${token}`;
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Gagal autentikasi akun penyedia Google.',
        },
        { status: 500 }
      );
    }
  }

  let body: {
    action?: 'create' | 'verify' | 'append';
    spreadsheetId?: string;
    sheetTitle?: string;
    title?: string;
    rows?: string[][];
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Format permintaan tidak valid.' }, { status: 400 });
  }

  const { action } = body;

  if (action === 'create') {
    const spreadsheetTitle = (body.title || 'Rekap Penjualan WARKOP POINT').slice(0, 80);
    const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties: { title: spreadsheetTitle },
        sheets: [{ properties: { title: 'Penjualan' } }],
      }),
    });

    const created = await createRes.json();
    if (!createRes.ok) {
      return NextResponse.json(
        { error: created?.error?.message || 'Gagal membuat Google Spreadsheet.' },
        { status: createRes.status }
      );
    }

    const newId = created.spreadsheetId as string;
    const actualSheetTitle =
      created.sheets?.[0]?.properties?.title || 'Penjualan';

    // Write header row
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${newId}/values/${encodeURIComponent(
        `${actualSheetTitle}!A1:K1`
      )}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: [SHEET_HEADERS],
        }),
      }
    );

    return NextResponse.json({
      spreadsheetId: newId,
      title: created.properties?.title || spreadsheetTitle,
      sheetTitle: actualSheetTitle,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${newId}`,
    });
  }

  if (action === 'verify') {
    const safeId = extractSpreadsheetId(
      body.spreadsheetId || cfg?.spreadsheetId || ''
    );
    if (!safeId) {
      return NextResponse.json(
        { error: 'ID atau URL Google Spreadsheet tidak valid.' },
        { status: 400 }
      );
    }

    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${safeId}?fields=properties.title,sheets.properties.title`,
      {
        headers: { Authorization: authHeader },
      }
    );

    const meta = await metaRes.json();
    if (!metaRes.ok) {
      return NextResponse.json(
        { error: meta?.error?.message || 'Spreadsheet tidak dapat diakses.' },
        { status: metaRes.status }
      );
    }

    const firstSheetTitle = meta.sheets?.[0]?.properties?.title;
    if (!firstSheetTitle) {
      return NextResponse.json(
        { error: 'Spreadsheet tidak memiliki tab sheet.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      spreadsheetId: safeId,
      title: meta.properties?.title || 'Spreadsheet Warkop',
      sheetTitle: firstSheetTitle,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${safeId}`,
    });
  }

  if (action === 'append') {
    const safeId = extractSpreadsheetId(
      body.spreadsheetId || cfg?.spreadsheetId || ''
    );
    if (!safeId) {
      return NextResponse.json(
        { error: 'ID Google Spreadsheet tidak valid.' },
        { status: 400 }
      );
    }

    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length === 0 || rows.length > 100) {
      return NextResponse.json(
        { error: 'Jumlah baris transaksi tidak valid.' },
        { status: 400 }
      );
    }

    // Fetch actual first sheet title if not provided
    let targetSheetTitle = body.sheetTitle?.trim();
    if (!targetSheetTitle) {
      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${safeId}?fields=sheets.properties.title`,
        { headers: { Authorization: authHeader } }
      );
      if (!metaRes.ok) {
        return NextResponse.json(
          { error: 'Gagal membaca metadata tab Google Sheet.' },
          { status: metaRes.status }
        );
      }
      const meta = await metaRes.json();
      targetSheetTitle = meta.sheets?.[0]?.properties?.title;
    }

    if (!targetSheetTitle) {
      return NextResponse.json(
        { error: 'Nama tab sheet tidak ditemukan.' },
        { status: 400 }
      );
    }

    // Ensure header row exists on empty sheets (or empty legacy 10-col header without data)
    try {
      const headerCheckRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${encodeURIComponent(
          `${targetSheetTitle}!A1:K2`
        )}`,
        { headers: { Authorization: authHeader } }
      );
      if (headerCheckRes.ok) {
        const headerData = await headerCheckRes.json();
        const existingValues: string[][] = Array.isArray(headerData.values)
          ? headerData.values
          : [];
        const isEmptySheet = existingValues.length === 0;
        const isEmptyLegacyHeaderOnly =
          existingValues.length === 1 &&
          existingValues[0][0] === 'ID Transaksi' &&
          existingValues[0][2] === 'Waktu (WIB)';
        if (isEmptySheet || isEmptyLegacyHeaderOnly) {
          await fetch(
            `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${encodeURIComponent(
              `${targetSheetTitle}!A1:K1`
            )}?valueInputOption=USER_ENTERED`,
            {
              method: 'PUT',
              headers: {
                Authorization: authHeader,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ values: [SHEET_HEADERS] }),
            }
          );
        }
      }
    } catch {
      // Non-blocking header check
    }

    const appendRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${encodeURIComponent(
        `${targetSheetTitle}!A:K`
      )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          values: rows,
        }),
      }
    );

    const appendData = await appendRes.json();
    if (!appendRes.ok) {
      return NextResponse.json(
        { error: appendData?.error?.message || 'Gagal mencatat ke Google Sheets.' },
        { status: appendRes.status }
      );
    }

    return NextResponse.json({
      success: true,
      updatedRange: appendData.updates?.updatedRange,
      updatedRows: appendData.updates?.updatedRows || rows.length,
    });
  }

  return NextResponse.json({ error: 'Aksi tidak dikenali.' }, { status: 400 });
}
