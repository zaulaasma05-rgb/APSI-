'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  CartItem,
  CustomerFeedback,
  DiningMode,
  GoogleUserInfo,
  IngredientStock,
  KitchenReportNotice,
  MenuCategory,
  MenuItem,
  MenuStation,
  Order,
  OrderStatus,
  PaymentMethod,
  SheetConnection,
} from '@/types/warkop';
import {
  INITIAL_INGREDIENTS,
  INITIAL_MENU_ITEMS,
} from '@/data/initialData';
import { formatDateWIB, formatTimeWIB } from '@/lib/format';
import {
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from '@/lib/firebaseAuth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '@/lib/firebaseDb';

interface PersistedState {
  ingredients: IngredientStock[];
  menuItems: MenuItem[];
  orders: Order[];
  feedbacks: CustomerFeedback[];
  kitchenNotices: KitchenReportNotice[];
  customQrisImage: string | null;
  nextOrderSeq: number;
  nextTrxSeq: number;
}

interface CreateOrderInput {
  customerName: string;
  orderNote: string;
  diningMode: DiningMode;
  cart: CartItem[];
  paymentMethod: PaymentMethod;
  cashReceived: number;
  applyTax: boolean;
  cashierName?: string;
}

interface WarkopContextValue {
  ingredients: IngredientStock[];
  menuItems: MenuItem[];
  orders: Order[];
  feedbacks: CustomerFeedback[];
  kitchenNotices: KitchenReportNotice[];
  customQrisImage: string | null;
  setCustomQrisImage: (dataUrl: string | null) => void;
  buzzerEnabled: boolean;
  setBuzzerEnabled: (val: boolean) => void;
  playKitchenChime: () => void;
  hydrated: boolean;
  now: number;
  isMenuItemAvailable: (item: MenuItem) => { available: boolean; reason?: string };
  createOrder: (input: CreateOrderInput) => Promise<Order>;
  markOrderSheetSynced: (orderId: string) => void;
  updateOrderStatus: (orderId: string, nextStatus: OrderStatus) => void;
  toggleOrderItemDone: (orderId: string, itemIdx: number) => void;
  toggleMenuAvailability: (menuId: string, reporter?: string, customNote?: string) => void;
  toggleIngredientAvailability: (
    ingredientId: string,
    reporter?: string,
    customNote?: string
  ) => void;
  addMenuItem: (item: {
    name: string;
    category: MenuCategory;
    station: MenuStation;
    price: number;
    imageUrl?: string;
  }) => Promise<void>;
  updateMenuItem: (
    menuId: string,
    patch: {
      name: string;
      category: MenuCategory;
      station: MenuStation;
      price: number;
      imageUrl?: string | null;
    }
  ) => Promise<void>;
  deleteMenuItem: (menuId: string) => void;
  submitFeedback: (
    orderId: string,
    customerName: string,
    rating: number,
    comment: string
  ) => void;
  resetAppData: () => void;
  toastMessage: { text: string; type: 'success' | 'info' | 'warning' } | null;
  showToast: (text: string, type?: 'success' | 'info' | 'warning') => void;

  // Google Auth & Google Sheets (for Owner Sales Export)
  googleUser: GoogleUserInfo | null;
  googleAuthenticated: boolean;
  isGoogleLoggingIn: boolean;
  sheetProviderMode: boolean;
  signInWithGoogle: () => Promise<boolean>;
  signOutGoogle: () => Promise<void>;
  sheetConnection: SheetConnection | null;
  isSheetBusy: boolean;
  createSalesSpreadsheet: (title?: string) => Promise<SheetConnection | null>;
  connectExistingSpreadsheet: (idOrUrl: string) => Promise<SheetConnection | null>;
  setSheetAutoSyncConfirmed: (confirmed: boolean) => void;
  disconnectSheet: () => void;
  appendOrderToSheet: (order: Order) => Promise<{ ok: boolean; error?: string }>;
  syncAllTodayToSheet: () => Promise<{ ok: boolean; count?: number; error?: string }>;
  exportOrdersToSheet: (
    ordersToExport: Order[]
  ) => Promise<{ ok: boolean; count?: number; error?: string }>;

  // Kasir Passcode Auth (strictly in memory)
  cashierName: string;
  setCashierName: (name: string) => void;
  kasirAuthState: 'loading' | 'claim' | 'login' | 'unlocked';
  kasirAuthenticated: boolean;
  refreshKasirAuthStatus: () => Promise<void>;
  submitKasirCode: (
    action: 'claim' | 'login',
    code: string
  ) => Promise<{ ok: boolean; error?: string }>;
  lockKasirSession: () => void;

  // Barista Passcode Auth (strictly in memory)
  baristaAuthState: 'loading' | 'claim' | 'login' | 'unlocked';
  baristaAuthenticated: boolean;
  refreshBaristaAuthStatus: () => Promise<void>;
  submitBaristaCode: (
    action: 'claim' | 'login',
    code: string
  ) => Promise<{ ok: boolean; error?: string }>;
  lockBaristaSession: () => void;

  // Owner Passcode Auth (strictly in memory)
  ownerAuthState: 'loading' | 'claim' | 'login' | 'unlocked';
  ownerAuthenticated: boolean;
  refreshOwnerAuthStatus: () => Promise<void>;
  submitOwnerCode: (
    action: 'claim' | 'login',
    code: string
  ) => Promise<{ ok: boolean; error?: string }>;
  lockOwnerSession: () => void;
  resetKasirCodeByOwner: () => Promise<{ ok: boolean; error?: string }>;
  resetBaristaCodeByOwner: () => Promise<{ ok: boolean; error?: string }>;
  resetOwnerCode: () => Promise<{ ok: boolean; error?: string }>;
}

const SHEET_META_KEY = 'warkop_digital_sheet_meta_v1';
const SSR_BASELINE_NOW = 1795834938000;

function orderToRow(o: Order): string[] {
  const modeLabel =
    o.diningMode === 'dine-in' ? 'Dine-In' : o.diningMode === 'takeaway' ? 'Bungkus' : 'Ojol';
  return [
    o.trxId,
    o.id,
    formatDateWIB(o.createdAt),
    formatTimeWIB(o.createdAt),
    `${o.customerName} (${modeLabel})`,
    o.items.map((it) => `${it.quantity}x ${it.name}`).join(', '),
    String(o.subtotal),
    String(o.tax),
    String(o.total),
    o.paymentMethod === 'cash' ? 'Tunai' : 'QRIS',
    o.cashierName,
  ];
}

const WarkopContext = createContext<WarkopContextValue | null>(null);

function buildDefaultState(): PersistedState {
  return {
    ingredients: INITIAL_INGREDIENTS,
    menuItems: INITIAL_MENU_ITEMS,
    orders: [],
    feedbacks: [],
    kitchenNotices: [],
    customQrisImage: null,
    nextOrderSeq: 1,
    nextTrxSeq: 1001,
  };
}

export function WarkopProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(() => buildDefaultState());
  const [hydrated, setHydrated] = useState(false);
  const [syncError, setSyncError] = useState<Error | null>(null);
  const [buzzerEnabled, setBuzzerEnabled] = useState(true);
  const [now, setNow] = useState<number>(SSR_BASELINE_NOW);
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    type: 'success' | 'info' | 'warning';
  } | null>(null);

  // Google Auth & Sheets states (token stays strictly in firebaseAuth.ts memory)
  const [googleUser, setGoogleUser] = useState<GoogleUserInfo | null>(null);
  const [googleAuthenticated, setGoogleAuthenticated] = useState(false);
  const [isGoogleLoggingIn, setIsGoogleLoggingIn] = useState(false);
  const [sheetConnection, setSheetConnection] = useState<SheetConnection | null>(null);
  const [isSheetBusy, setIsSheetBusy] = useState(false);
  const [sheetProviderMode, setSheetProviderMode] = useState(false);
  const sheetProviderModeRef = useRef(false);
  const sheetConnectionRef = useRef<SheetConnection | null>(null);

  // Kasir Auth states (session token kept strictly in JS state/ref memory)
  const [cashierName, setCashierName] = useState<string>('Staf Kasir');
  const [kasirAuthState, setKasirAuthState] = useState<
    'loading' | 'claim' | 'login' | 'unlocked'
  >('loading');
  const kasirTokenRef = useRef<string | null>(null);

  // Barista Auth states (session token kept strictly in JS state/ref memory)
  const [baristaAuthState, setBaristaAuthState] = useState<
    'loading' | 'claim' | 'login' | 'unlocked'
  >('loading');
  const baristaTokenRef = useRef<string | null>(null);

  // Owner Auth states (session token kept strictly in JS state/ref memory)
  const [ownerAuthState, setOwnerAuthState] = useState<
    'loading' | 'claim' | 'login' | 'unlocked'
  >('loading');
  const ownerTokenRef = useRef<string | null>(null);

  const stateRef = useRef<PersistedState>(state);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const showToast = useCallback(
    (text: string, type: 'success' | 'info' | 'warning' = 'success') => {
      setToastMessage({ text, type });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToastMessage(null);
      }, 3400);
    },
    []
  );

  const playKitchenChime = useCallback(() => {
    if (!buzzerEnabled || typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch {
      // Ignore browser autoplay restrictions
    }
  }, [buzzerEnabled]);

  useEffect(() => {
    const initialTick = setTimeout(() => {
      setNow(Date.now());
    }, 0);
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearTimeout(initialTick);
      clearInterval(interval);
    };
  }, []);

  // Initialize Firebase Google Auth listener + check Server Provider Sheet mode
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch('/api/sheets');
        const data = await res.json();
        if (active && data.providerMode && data.spreadsheetId) {
          sheetProviderModeRef.current = true;
          setSheetProviderMode(true);
          setGoogleUser({
            uid: 'provider-service-account',
            displayName: 'Akun Penyedia WARKOP POINT',
            email: data.providerEmail || 'warkoppoint.dpk@gmail.com',
          });
          setGoogleAuthenticated(true);
          const conn: SheetConnection = {
            spreadsheetId: data.spreadsheetId,
            title: data.title || 'Rekap Penjualan WARKOP POINT',
            sheetTitle: data.sheetTitle || 'Penjualan',
            spreadsheetUrl: data.spreadsheetUrl,
            autoSyncConfirmed: true,
          };
          sheetConnectionRef.current = conn;
          setSheetConnection(conn);
        }
      } catch {
        // Fallback to client Google Auth
      }
    })();

    const unsubscribe = initAuth(
      (user) => {
        if (sheetProviderModeRef.current) return;
        setGoogleUser({
          uid: user.uid,
          displayName: user.displayName || user.email || 'Staf Kasir',
          email: user.email || '',
          photoURL: user.photoURL || undefined,
        });
        setGoogleAuthenticated(true);
      },
      () => {
        if (sheetProviderModeRef.current) return;
        setGoogleUser(null);
        setGoogleAuthenticated(false);
      }
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Check Kasir passcode configuration on server
  const refreshKasirAuthStatus = useCallback(async () => {
    try {
      const headers: HeadersInit = {};
      if (kasirTokenRef.current) {
        headers.Authorization = `Bearer ${kasirTokenRef.current}`;
      }
      const res = await fetch('/api/kasir-auth', { headers });
      const data = await res.json();
      if (data.authenticated) {
        setKasirAuthState('unlocked');
      } else {
        setKasirAuthState(data.mode === 'claim' ? 'claim' : 'login');
      }
    } catch {
      setKasirAuthState('login');
    }
  }, []);

  // Check Barista passcode configuration on server
  const refreshBaristaAuthStatus = useCallback(async () => {
    try {
      const headers: HeadersInit = {};
      if (baristaTokenRef.current) {
        headers.Authorization = `Bearer ${baristaTokenRef.current}`;
      }
      const res = await fetch('/api/barista-auth', { headers });
      const data = await res.json();
      if (data.authenticated) {
        setBaristaAuthState('unlocked');
      } else {
        setBaristaAuthState(data.mode === 'claim' ? 'claim' : 'login');
      }
    } catch {
      setBaristaAuthState('login');
    }
  }, []);

  // Check Owner passcode configuration on server
  const refreshOwnerAuthStatus = useCallback(async () => {
    try {
      const headers: HeadersInit = {};
      if (ownerTokenRef.current) {
        headers.Authorization = `Bearer ${ownerTokenRef.current}`;
      }
      const res = await fetch('/api/owner-auth', { headers });
      const data = await res.json();
      if (data.authenticated) {
        setOwnerAuthState('unlocked');
      } else {
        setOwnerAuthState(data.mode === 'claim' ? 'claim' : 'login');
      }
    } catch {
      setOwnerAuthState('login');
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const redirectToken = sessionStorage.getItem('warkop_redirect_owner_token');
        if (redirectToken) {
          sessionStorage.removeItem('warkop_redirect_owner_token');
          ownerTokenRef.current = redirectToken;
        }
      } catch {
        // Ignore storage errors
      }
      void refreshKasirAuthStatus();
      void refreshBaristaAuthStatus();
      void refreshOwnerAuthStatus();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshKasirAuthStatus, refreshBaristaAuthStatus, refreshOwnerAuthStatus]);

  // Real-time Firestore database listeners (shared across all devices & roles)
  useEffect(() => {
    void testFirestoreConnection();

    const initTimer = setTimeout(() => {
      try {
        const rawSheet = localStorage.getItem(SHEET_META_KEY);
        if (rawSheet) {
          const parsedSheet = JSON.parse(rawSheet) as SheetConnection;
          if (parsedSheet?.spreadsheetId) {
            setSheetConnection(parsedSheet);
          }
        }
      } catch {
        // Ignore storage read error
      }
      setHydrated(true);
    }, 0);

    const captureSnapshotError = (error: unknown, op: OperationType, path: string) => {
      try {
        handleFirestoreError(error, op, path);
      } catch (err) {
        setSyncError(err instanceof Error ? err : new Error(String(err)));
      }
    };

    const unsubMenus = onSnapshot(
      query(collection(db, 'menus'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as MenuItem);
        setState((prev) => ({ ...prev, menuItems: items }));
      },
      (err) => captureSnapshotError(err, OperationType.LIST, 'menus')
    );

    const unsubIngredients = onSnapshot(
      query(collection(db, 'ingredients'), limit(150)),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as IngredientStock);
        setState((prev) => ({ ...prev, ingredients: items }));
      },
      (err) => captureSnapshotError(err, OperationType.LIST, 'ingredients')
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(400)),
      (snap) => {
        const items = snap.docs.map((d) => ({
          ...(d.data() as Order),
          docId: d.id,
        }));
        setState((prev) => ({ ...prev, orders: items }));
      },
      (err) => captureSnapshotError(err, OperationType.LIST, 'orders')
    );

    const unsubFeedbacks = onSnapshot(
      query(collection(db, 'feedbacks'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as CustomerFeedback);
        setState((prev) => ({ ...prev, feedbacks: items }));
      },
      (err) => captureSnapshotError(err, OperationType.LIST, 'feedbacks')
    );

    const unsubNotices = onSnapshot(
      query(collection(db, 'kitchenNotices'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as KitchenReportNotice);
        setState((prev) => ({ ...prev, kitchenNotices: items }));
      },
      (err) => captureSnapshotError(err, OperationType.LIST, 'kitchenNotices')
    );

    const unsubQris = onSnapshot(
      doc(db, 'settings', 'qris'),
      (snap) => {
        const qrisData = snap.exists() ? (snap.data().customQrisImage as string | null) : null;
        setState((prev) => ({
          ...prev,
          customQrisImage: typeof qrisData === 'string' ? qrisData : null,
        }));
      },
      (err) => captureSnapshotError(err, OperationType.GET, 'settings/qris')
    );

    return () => {
      clearTimeout(initTimer);
      unsubMenus();
      unsubIngredients();
      unsubOrders();
      unsubFeedbacks();
      unsubNotices();
      unsubQris();
    };
  }, []);

  if (syncError) {
    throw syncError;
  }

  const setCustomQrisImage = useCallback((dataUrl: string | null) => {
    void (async () => {
      try {
        await setDoc(doc(db, 'settings', 'qris'), { customQrisImage: dataUrl });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'settings/qris');
      }
    })();
  }, []);

  const isMenuItemAvailable = useCallback(
    (item: MenuItem): { available: boolean; reason?: string } => {
      if (!item.available) {
        return { available: false, reason: 'Dilaporkan habis oleh dapur/barista' };
      }
      for (const ingId of item.ingredientIds) {
        const ing = state.ingredients.find((i) => i.id === ingId);
        if (ing && !ing.available) {
          return { available: false, reason: `Bahan habis: ${ing.name}` };
        }
      }
      return { available: true };
    },
    [state.ingredients]
  );

  const createOrder = useCallback(
    async (input: CreateOrderInput): Promise<Order> => {
      const subtotal = input.cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
      const tax = input.applyTax ? Math.round(subtotal * 0.1) : 0;
      const total = subtotal + tax;
      const cashReceived = input.paymentMethod === 'cash' ? input.cashReceived : total;
      const cashChange = input.paymentMethod === 'cash' ? Math.max(0, cashReceived - total) : 0;
      const ts = Date.now();
      const countersRef = doc(db, 'settings', 'counters');

      try {
        const createdOrder = await runTransaction(db, async (tx) => {
          const countersSnap = await tx.get(countersRef);
          const seq = countersSnap.exists()
            ? Number(countersSnap.data().nextOrderSeq || 1)
            : 1;
          const trx = countersSnap.exists()
            ? Number(countersSnap.data().nextTrxSeq || 1001)
            : 1001;

          const orderNum = String(seq).padStart(3, '0');
          const orderDocId = `ord-${ts}-${seq}`;

          const orderPayload: Order = {
            docId: orderDocId,
            id: `#${orderNum}`,
            trxId: `#TRX-${trx}`,
            customerName: input.customerName.trim(),
            orderNote: input.orderNote.trim(),
            diningMode: input.diningMode,
            items: input.cart.map((c) => ({
              menuItemId: c.menuItemId,
              name: c.name,
              price: c.price,
              quantity: c.quantity,
              note: c.note || '',
              station: c.station,
              done: false,
            })),
            subtotal,
            tax,
            total,
            paymentMethod: input.paymentMethod,
            cashReceived,
            cashChange,
            status: 'pending',
            createdAt: ts,
            cashierName: input.cashierName || cashierName.trim() || 'Staf Kasir',
            sheetSynced: false,
          };

          tx.set(countersRef, { nextOrderSeq: seq + 1, nextTrxSeq: trx + 1 });
          tx.set(doc(db, 'orders', orderDocId), orderPayload);
          return orderPayload;
        });

        playKitchenChime();
        if (sheetProviderModeRef.current && sheetConnectionRef.current) {
          const activeConn = sheetConnectionRef.current;
          void (async () => {
            try {
              const res = await fetch('/api/sheets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'append',
                  spreadsheetId: activeConn.spreadsheetId,
                  sheetTitle: activeConn.sheetTitle,
                  rows: [orderToRow(createdOrder)],
                }),
              });
              if (res.ok && createdOrder.docId) {
                await updateDoc(doc(db, 'orders', createdOrder.docId), {
                  sheetSynced: true,
                });
              }
            } catch {
              // Non-blocking: order remains unsynced and can be retried from Owner Recap
            }
          })();
        }
        return createdOrder;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'orders');
      }
    },
    [cashierName, playKitchenChime]
  );

  const markOrderSheetSynced = useCallback((orderId: string) => {
    const target = stateRef.current.orders.find((o) => o.id === orderId);
    const targetDocId = target?.docId;
    if (!targetDocId) return;
    void (async () => {
      try {
        await updateDoc(doc(db, 'orders', targetDocId), { sheetSynced: true });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${targetDocId}`);
      }
    })();
  }, []);

  const updateOrderStatus = useCallback((orderId: string, nextStatus: OrderStatus) => {
    const target = stateRef.current.orders.find((o) => o.id === orderId);
    const targetDocId = target?.docId;
    if (!target || !targetDocId) return;

    const ts = Date.now();
    const patch: Record<string, unknown> = { status: nextStatus };

    if (nextStatus === 'preparing' && !target.startedAt) {
      patch.startedAt = ts;
    }
    if (nextStatus === 'ready' && !target.readyAt) {
      patch.readyAt = ts;
    }
    if (nextStatus === 'completed') {
      patch.completedAt = ts;
      patch.items = target.items.map((it) => ({ ...it, done: true }));
    } else if (target.completedAt !== undefined) {
      patch.completedAt = deleteField();
    }

    void (async () => {
      try {
        await updateDoc(doc(db, 'orders', targetDocId), patch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${targetDocId}`);
      }
    })();
  }, []);

  const toggleOrderItemDone = useCallback((orderId: string, itemIdx: number) => {
    const target = stateRef.current.orders.find((o) => o.id === orderId);
    const targetDocId = target?.docId;
    if (!target || !targetDocId) return;

    const nextItems = target.items.map((it, idx) =>
      idx === itemIdx ? { ...it, done: !it.done } : it
    );

    void (async () => {
      try {
        await updateDoc(doc(db, 'orders', targetDocId), { items: nextItems });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${targetDocId}`);
      }
    })();
  }, []);

  const toggleMenuAvailability = useCallback(
    (menuId: string, reporter = 'Owner', customNote?: string) => {
      const target = stateRef.current.menuItems.find((m) => m.id === menuId);
      if (!target) return;
      const nextAvail = !target.available;
      const ts = Date.now();
      const noticeId = `kn-${ts}-${Math.floor(Math.random() * 1000)}`;
      const notice: KitchenReportNotice = {
        id: noticeId,
        itemName: target.name,
        status: nextAvail ? 'tersedia' : 'habis',
        note:
          customNote?.trim() ||
          (nextAvail
            ? `${target.name} kembali tersedia untuk dipesan.`
            : `${target.name} dilaporkan habis oleh ${reporter}.`),
        createdAt: ts,
        reporter,
      };

      void (async () => {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'menus', menuId), { available: nextAvail });
          batch.set(doc(db, 'kitchenNotices', noticeId), notice);
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `menus/${menuId}`);
        }
      })();
    },
    []
  );

  const toggleIngredientAvailability = useCallback(
    (ingredientId: string, reporter = 'Owner', customNote?: string) => {
      const target = stateRef.current.ingredients.find((i) => i.id === ingredientId);
      if (!target) return;
      const nextAvail = !target.available;
      const ts = Date.now();
      const noticeId = `kn-${ts}-${Math.floor(Math.random() * 1000)}`;
      const notice: KitchenReportNotice = {
        id: noticeId,
        itemName: target.name,
        status: nextAvail ? 'tersedia' : 'habis',
        note:
          customNote?.trim() ||
          (nextAvail
            ? `Stok bahan ${target.name} tersedia kembali.`
            : `Bahan ${target.name} habis (${reporter}).`),
        createdAt: ts,
        reporter,
      };

      void (async () => {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'ingredients', ingredientId), { available: nextAvail });
          batch.set(doc(db, 'kitchenNotices', noticeId), notice);
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `ingredients/${ingredientId}`);
        }
      })();
    },
    []
  );

  const addMenuItem = useCallback(
    async (item: {
      name: string;
      category: MenuCategory;
      station: MenuStation;
      price: number;
      imageUrl?: string;
    }) => {
      const toneMap: Record<MenuCategory, MenuItem['imageTone']> = {
        'Kopi & Artisan': 'coffee',
        'Indomie & Nasi': 'noodle',
        'Camilan & Toast': 'toast',
        'Teh & Dingin': 'tea',
        Wedangan: 'ginger',
      };
      const ts = Date.now();
      const menuId = `menu-${ts}-${Math.floor(Math.random() * 1000)}`;
      const newMenu: MenuItem = {
        id: menuId,
        name: item.name.trim(),
        category: item.category,
        station: item.station,
        price: item.price,
        available: true,
        ingredientIds: [],
        imageTone: toneMap[item.category],
        ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
        createdAt: ts,
      };

      try {
        await setDoc(doc(db, 'menus', menuId), newMenu);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `menus/${menuId}`);
      }
    },
    []
  );

  const updateMenuItem = useCallback(
    async (
      menuId: string,
      patch: {
        name: string;
        category: MenuCategory;
        station: MenuStation;
        price: number;
        imageUrl?: string | null;
      }
    ) => {
      const toneMap: Record<MenuCategory, MenuItem['imageTone']> = {
        'Kopi & Artisan': 'coffee',
        'Indomie & Nasi': 'noodle',
        'Camilan & Toast': 'toast',
        'Teh & Dingin': 'tea',
        Wedangan: 'ginger',
      };
      const updatePayload: Record<string, unknown> = {
        name: patch.name.trim(),
        category: patch.category,
        station: patch.station,
        price: patch.price,
        imageTone: toneMap[patch.category],
      };
      if (patch.imageUrl === null) {
        updatePayload.imageUrl = deleteField();
      } else if (patch.imageUrl) {
        updatePayload.imageUrl = patch.imageUrl;
      }

      try {
        await updateDoc(doc(db, 'menus', menuId), updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `menus/${menuId}`);
      }
    },
    []
  );

  const deleteMenuItem = useCallback((menuId: string) => {
    void (async () => {
      try {
        await deleteDoc(doc(db, 'menus', menuId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `menus/${menuId}`);
      }
    })();
  }, []);

  const submitFeedback = useCallback(
    (orderId: string, customerName: string, rating: number, comment: string) => {
      const ts = Date.now();
      const fbId = `fb-${ts}-${Math.floor(Math.random() * 1000)}`;
      const fb: CustomerFeedback = {
        id: fbId,
        orderId,
        customerName,
        rating,
        comment,
        createdAt: ts,
      };
      void (async () => {
        try {
          await setDoc(doc(db, 'feedbacks', fbId), fb);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `feedbacks/${fbId}`);
        }
      })();
    },
    []
  );

  const resetAppData = useCallback(() => {
    void (async () => {
      try {
        const batch = writeBatch(db);
        stateRef.current.orders.forEach((o) => {
          if (o.docId) batch.delete(doc(db, 'orders', o.docId));
        });
        stateRef.current.feedbacks.forEach((f) => {
          batch.delete(doc(db, 'feedbacks', f.id));
        });
        stateRef.current.kitchenNotices.forEach((n) => {
          batch.delete(doc(db, 'kitchenNotices', n.id));
        });
        batch.set(doc(db, 'settings', 'counters'), {
          nextOrderSeq: 1,
          nextTrxSeq: 1001,
        });
        await batch.commit();
        showToast('Data pesanan & antrean berhasil dikembalikan ke awal.', 'info');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'reset');
      }
    })();
  }, [showToast]);

  // Google Auth methods (used for Google Sheets integration)
  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setIsGoogleLoggingIn(true);
    try {
      try {
        sessionStorage.setItem('warkop_redirect_tab', 'rekap');
        if (ownerTokenRef.current) {
          sessionStorage.setItem('warkop_redirect_owner_token', ownerTokenRef.current);
        }
      } catch {
        // Ignore storage errors
      }
      const res = await googleSignIn();
      if (res) {
        try {
          sessionStorage.removeItem('warkop_redirect_tab');
          sessionStorage.removeItem('warkop_redirect_owner_token');
        } catch {
          // Ignore storage errors
        }
        setGoogleUser({
          uid: res.user.uid,
          displayName: res.user.displayName || userFallbackName(res.user.email),
          email: res.user.email || '',
          photoURL: res.user.photoURL || undefined,
        });
        setGoogleAuthenticated(true);
        showToast(`Terhubung dengan Google (${res.user.displayName || res.user.email})`, 'success');
        return true;
      }
      return false;
    } catch (err) {
      try {
        sessionStorage.removeItem('warkop_redirect_tab');
        sessionStorage.removeItem('warkop_redirect_owner_token');
      } catch {
        // Ignore storage errors
      }
      const msg = err instanceof Error ? err.message : 'Login Google dibatalkan atau gagal.';
      showToast(msg, 'warning');
      return false;
    } finally {
      setIsGoogleLoggingIn(false);
    }
  }, [showToast]);

  const signOutGoogle = useCallback(async () => {
    await logoutGoogle();
    setGoogleUser(null);
    setGoogleAuthenticated(false);
    showToast('Akun Google telah keluar.', 'info');
  }, [showToast]);

  const saveSheetConnection = useCallback((conn: SheetConnection | null) => {
    sheetConnectionRef.current = conn;
    setSheetConnection(conn);
    try {
      if (conn) {
        localStorage.setItem(SHEET_META_KEY, JSON.stringify(conn));
      } else {
        localStorage.removeItem(SHEET_META_KEY);
      }
    } catch {
      // Ignore
    }
  }, []);

  const buildSheetHeaders = async (): Promise<HeadersInit | null> => {
    if (sheetProviderModeRef.current) {
      return { 'Content-Type': 'application/json' };
    }
    const token = await getAccessToken();
    if (!token) return null;
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  };

  const createSalesSpreadsheet = useCallback(
    async (title?: string): Promise<SheetConnection | null> => {
      const headers = await buildSheetHeaders();
      if (!headers) {
        showToast('Sesi Google berakhir. Silakan login ulang dengan Google.', 'warning');
        setGoogleAuthenticated(false);
        return null;
      }
      setIsSheetBusy(true);
      try {
        const res = await fetch('/api/sheets', {
          method: 'POST',
          headers,
          body: JSON.stringify({ action: 'create', title }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || 'Gagal membuat Google Sheet.', 'warning');
          return null;
        }
        const conn: SheetConnection = {
          spreadsheetId: data.spreadsheetId,
          title: data.title,
          sheetTitle: data.sheetTitle,
          spreadsheetUrl: data.spreadsheetUrl,
          autoSyncConfirmed: true,
        };
        saveSheetConnection(conn);
        showToast(`Google Sheet "${conn.title}" siap menerima catatan penjualan!`, 'success');
        return conn;
      } catch {
        showToast('Gagal menghubungi layanan Google Sheets.', 'warning');
        return null;
      } finally {
        setIsSheetBusy(false);
      }
    },
    [saveSheetConnection, showToast]
  );

  const connectExistingSpreadsheet = useCallback(
    async (idOrUrl: string): Promise<SheetConnection | null> => {
      const headers = await buildSheetHeaders();
      if (!headers) {
        showToast('Sesi Google berakhir. Silakan login ulang dengan Google.', 'warning');
        setGoogleAuthenticated(false);
        return null;
      }
      setIsSheetBusy(true);
      try {
        const res = await fetch('/api/sheets', {
          method: 'POST',
          headers,
          body: JSON.stringify({ action: 'verify', spreadsheetId: idOrUrl }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || 'Spreadsheet tidak ditemukan atau tidak ada akses.', 'warning');
          return null;
        }
        const conn: SheetConnection = {
          spreadsheetId: data.spreadsheetId,
          title: data.title,
          sheetTitle: data.sheetTitle,
          spreadsheetUrl: data.spreadsheetUrl,
          autoSyncConfirmed: true,
        };
        saveSheetConnection(conn);
        showToast(`Terhubung ke Google Sheet "${conn.title}".`, 'success');
        return conn;
      } catch {
        showToast('Gagal memverifikasi Google Sheet.', 'warning');
        return null;
      } finally {
        setIsSheetBusy(false);
      }
    },
    [saveSheetConnection, showToast]
  );

  const setSheetAutoSyncConfirmed = useCallback(
    (confirmed: boolean) => {
      if (!sheetConnection) return;
      saveSheetConnection({ ...sheetConnection, autoSyncConfirmed: confirmed });
    },
    [sheetConnection, saveSheetConnection]
  );

  const disconnectSheet = useCallback(() => {
    saveSheetConnection(null);
    showToast('Koneksi Google Sheet diputuskan.', 'info');
  }, [saveSheetConnection, showToast]);

  const appendOrderToSheet = useCallback(
    async (order: Order): Promise<{ ok: boolean; error?: string }> => {
      const activeConn = sheetConnection || sheetConnectionRef.current;
      if (!activeConn) {
        return { ok: false, error: 'Google Sheet belum dihubungkan.' };
      }
      const headers = await buildSheetHeaders();
      if (!headers) {
        return { ok: false, error: 'Token Google tidak aktif, silakan login ulang.' };
      }
      try {
        const res = await fetch('/api/sheets', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'append',
            spreadsheetId: activeConn.spreadsheetId,
            sheetTitle: activeConn.sheetTitle,
            rows: [orderToRow(order)],
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Gagal menulis baris ke Sheet.' };
        }
        markOrderSheetSynced(order.id);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Koneksi ke Google Sheets terputus.' };
      }
    },
    [sheetConnection, markOrderSheetSynced]
  );

  const exportOrdersToSheet = useCallback(
    async (
      ordersToExport: Order[]
    ): Promise<{ ok: boolean; count?: number; error?: string }> => {
      const activeConn = sheetConnection || sheetConnectionRef.current;
      if (!activeConn) {
        return { ok: false, error: 'Hubungkan Google Sheet terlebih dahulu.' };
      }
      const headers = await buildSheetHeaders();
      if (!headers) {
        return { ok: false, error: 'Token Google tidak aktif, silakan login Google ulang.' };
      }
      if (ordersToExport.length === 0) {
        return { ok: true, count: 0 };
      }
      setIsSheetBusy(true);
      try {
        const exportedIds = new Set(ordersToExport.map((o) => o.id));
        const res = await fetch('/api/sheets', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'append',
            spreadsheetId: activeConn.spreadsheetId,
            sheetTitle: activeConn.sheetTitle,
            rows: ordersToExport.map(orderToRow),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Gagal mengirim transaksi ke Sheet.' };
        }
        const batch = writeBatch(db);
        ordersToExport.forEach((o) => {
          if (o.docId) {
            batch.update(doc(db, 'orders', o.docId), { sheetSynced: true });
          }
        });
        await batch.commit();
        return { ok: true, count: ordersToExport.length };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server Google Sheets.' };
      } finally {
        setIsSheetBusy(false);
      }
    },
    [sheetConnection]
  );

  const syncAllTodayToSheet = useCallback(async (): Promise<{
    ok: boolean;
    count?: number;
    error?: string;
  }> => {
    const unsynced = state.orders.filter((o) => !o.sheetSynced);
    return exportOrdersToSheet(unsynced);
  }, [state.orders, exportOrdersToSheet]);

  // Kasir Passcode Auth methods
  const submitKasirCode = useCallback(
    async (
      action: 'claim' | 'login',
      code: string
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/kasir-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, code }),
        });
        const data = await res.json();
        if (!res.ok || !data.token) {
          return { ok: false, error: data.error || 'Kode akses tidak valid.' };
        }
        kasirTokenRef.current = data.token;
        setKasirAuthState('unlocked');
        showToast(
          action === 'claim'
            ? 'Kode Staf Kasir berhasil dibuat & layar POS terbuka!'
            : 'Akses Staf Kasir berhasil dibuka!',
          'success'
        );
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal memverifikasi kode ke server.' };
      }
    },
    [showToast]
  );

  const lockKasirSession = useCallback(() => {
    kasirTokenRef.current = null;
    void refreshKasirAuthStatus();
    showToast('Layar Staf Kasir dikunci kembali.', 'info');
  }, [refreshKasirAuthStatus, showToast]);

  // Barista Passcode Auth methods
  const submitBaristaCode = useCallback(
    async (
      action: 'claim' | 'login',
      code: string
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/barista-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, code }),
        });
        const data = await res.json();
        if (!res.ok || !data.token) {
          return { ok: false, error: data.error || 'Kode akses tidak valid.' };
        }
        baristaTokenRef.current = data.token;
        setBaristaAuthState('unlocked');
        showToast(
          action === 'claim'
            ? 'Kode Barista berhasil dibuat & layar KDS terbuka!'
            : 'Akses Barista & Dapur berhasil dibuka!',
          'success'
        );
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal memverifikasi kode ke server.' };
      }
    },
    [showToast]
  );

  const lockBaristaSession = useCallback(() => {
    baristaTokenRef.current = null;
    void refreshBaristaAuthStatus();
    showToast('Layar Barista dikunci kembali.', 'info');
  }, [refreshBaristaAuthStatus, showToast]);

  // Owner Passcode Auth methods
  const submitOwnerCode = useCallback(
    async (
      action: 'claim' | 'login',
      code: string
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/owner-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, code }),
        });
        const data = await res.json();
        if (!res.ok || !data.token) {
          return { ok: false, error: data.error || 'Kode akses tidak valid.' };
        }
        ownerTokenRef.current = data.token;
        setOwnerAuthState('unlocked');
        showToast(
          action === 'claim'
            ? 'Kode Owner berhasil dibuat & laporan terbuka!'
            : 'Akses Owner berhasil dibuka!',
          'success'
        );
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal memverifikasi kode ke server.' };
      }
    },
    [showToast]
  );

  const lockOwnerSession = useCallback(() => {
    ownerTokenRef.current = null;
    void refreshOwnerAuthStatus();
    showToast('Laporan Owner dikunci kembali.', 'info');
  }, [refreshOwnerAuthStatus, showToast]);

  const resetKasirCodeByOwner = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (!ownerTokenRef.current) {
      return { ok: false, error: 'Sesi Owner diperlukan untuk mereset kode Kasir.' };
    }
    try {
      const res = await fetch('/api/kasir-auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerTokenRef.current}`,
        },
        body: JSON.stringify({ action: 'reset' }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Gagal mereset kode Kasir.' };
      }
      kasirTokenRef.current = null;
      await refreshKasirAuthStatus();
      showToast('Kode Kasir direset. Staf dapat membuat kode baru saat masuk.', 'info');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Gagal menghubungi server untuk mereset kode Kasir.' };
    }
  }, [refreshKasirAuthStatus, showToast]);

  const resetBaristaCodeByOwner = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (!ownerTokenRef.current) {
      return { ok: false, error: 'Sesi Owner diperlukan untuk mereset kode Barista.' };
    }
    try {
      const res = await fetch('/api/barista-auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerTokenRef.current}`,
        },
        body: JSON.stringify({ action: 'reset' }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Gagal mereset kode Barista.' };
      }
      baristaTokenRef.current = null;
      await refreshBaristaAuthStatus();
      showToast('Kode Barista direset. Staf dapat membuat kode baru saat masuk.', 'info');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Gagal menghubungi server untuk mereset kode Barista.' };
    }
  }, [refreshBaristaAuthStatus, showToast]);

  const resetOwnerCode = useCallback(async (): Promise<{
    ok: boolean;
    error?: string;
  }> => {
    if (!ownerTokenRef.current) {
      return { ok: false, error: 'Sesi Owner diperlukan untuk mereset kode Owner.' };
    }
    try {
      const res = await fetch('/api/owner-auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerTokenRef.current}`,
        },
        body: JSON.stringify({ action: 'reset' }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Gagal mereset kode Owner.' };
      }
      ownerTokenRef.current = null;
      await refreshOwnerAuthStatus();
      showToast('Kode Owner direset. Silakan buat kode Owner yang baru.', 'info');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Gagal menghubungi server untuk mereset kode Owner.' };
    }
  }, [refreshOwnerAuthStatus, showToast]);

  return (
    <WarkopContext.Provider
      value={{
        ingredients: state.ingredients,
        menuItems: state.menuItems,
        orders: state.orders,
        feedbacks: state.feedbacks,
        kitchenNotices: state.kitchenNotices,
        customQrisImage: state.customQrisImage,
        setCustomQrisImage,
        buzzerEnabled,
        setBuzzerEnabled,
        playKitchenChime,
        hydrated,
        now,
        isMenuItemAvailable,
        createOrder,
        markOrderSheetSynced,
        updateOrderStatus,
        toggleOrderItemDone,
        toggleMenuAvailability,
        toggleIngredientAvailability,
        addMenuItem,
        updateMenuItem,
        deleteMenuItem,
        submitFeedback,
        resetAppData,
        toastMessage,
        showToast,
        googleUser,
        googleAuthenticated,
        isGoogleLoggingIn,
        sheetProviderMode,
        signInWithGoogle,
        signOutGoogle,
        sheetConnection,
        isSheetBusy,
        createSalesSpreadsheet,
        connectExistingSpreadsheet,
        setSheetAutoSyncConfirmed,
        disconnectSheet,
        appendOrderToSheet,
        syncAllTodayToSheet,
        exportOrdersToSheet,
        cashierName,
        setCashierName,
        kasirAuthState,
        kasirAuthenticated: kasirAuthState === 'unlocked',
        refreshKasirAuthStatus,
        submitKasirCode,
        lockKasirSession,
        baristaAuthState,
        baristaAuthenticated: baristaAuthState === 'unlocked',
        refreshBaristaAuthStatus,
        submitBaristaCode,
        lockBaristaSession,
        ownerAuthState,
        ownerAuthenticated: ownerAuthState === 'unlocked',
        refreshOwnerAuthStatus,
        submitOwnerCode,
        lockOwnerSession,
        resetKasirCodeByOwner,
        resetBaristaCodeByOwner,
        resetOwnerCode,
      }}
    >
      {children}
    </WarkopContext.Provider>
  );
}

function userFallbackName(email: string | null): string {
  return email || 'Staf Kasir';
}

export function useWarkop() {
  const ctx = useContext(WarkopContext);
  if (!ctx) throw new Error('useWarkop must be used inside WarkopProvider');
  return ctx;
}
