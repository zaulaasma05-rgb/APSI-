import { NextRequest, NextResponse } from 'next/server';

const SPREADSHEET_ID_REGEX = /^[a-zA-Z0-9-_]{10,120}$/;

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

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return NextResponse.json(
      { error: 'Token autentikasi Google diperlukan.' },
      { status: 401 }
    );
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
    const safeId = extractSpreadsheetId(body.spreadsheetId || '');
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
    const safeId = extractSpreadsheetId(body.spreadsheetId || '');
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
