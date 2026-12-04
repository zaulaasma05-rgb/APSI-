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
  createOrder: (input: CreateOrderInput) => Order;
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
  }) => void;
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

const STORAGE_KEY = 'warkop_point_state_v3';
const SHEET_META_KEY = 'warkop_digital_sheet_meta_v1';
const CHANNEL_NAME = 'warkop-digital-sync';
const SSR_BASELINE_NOW = 1795834938000;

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

  const channelRef = useRef<BroadcastChannel | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // Initialize Firebase Google Auth listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setGoogleUser({
          uid: user.uid,
          displayName: user.displayName || user.email || 'Staf Kasir',
          email: user.email || '',
          photoURL: user.photoURL || undefined,
        });
        setGoogleAuthenticated(true);
      },
      () => {
        setGoogleUser(null);
        setGoogleAuthenticated(false);
      }
    );
    return () => unsubscribe();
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
      void refreshKasirAuthStatus();
      void refreshBaristaAuthStatus();
      void refreshOwnerAuthStatus();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshKasirAuthStatus, refreshBaristaAuthStatus, refreshOwnerAuthStatus]);

  // Load persisted Warkop state & Sheet metadata (never tokens!)
  useEffect(() => {
    const initTimer = setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as PersistedState;
          if (parsed && Array.isArray(parsed.menuItems) && Array.isArray(parsed.orders)) {
            setState({
              ...parsed,
              kitchenNotices: Array.isArray(parsed.kitchenNotices)
                ? parsed.kitchenNotices
                : [],
              feedbacks: Array.isArray(parsed.feedbacks) ? parsed.feedbacks : [],
              customQrisImage:
                typeof parsed.customQrisImage === 'string' ? parsed.customQrisImage : null,
            });
          } else {
            const fresh = buildDefaultState();
            setState(fresh);
            localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
          }
        } else {
          const fresh = buildDefaultState();
          setState(fresh);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
        }

        const rawSheet = localStorage.getItem(SHEET_META_KEY);
        if (rawSheet) {
          const parsedSheet = JSON.parse(rawSheet) as SheetConnection;
          if (parsedSheet?.spreadsheetId) {
            setSheetConnection(parsedSheet);
          }
        }
      } catch {
        setState(buildDefaultState());
      }
      setHydrated(true);
    }, 0);

    let ch: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(CHANNEL_NAME);
      channelRef.current = ch;
      ch.onmessage = (event) => {
        if (event.data && event.data.type === 'SYNC_STATE' && event.data.payload) {
          setState(event.data.payload as PersistedState);
        }
      };
    }

    return () => {
      clearTimeout(initTimer);
      ch?.close();
    };
  }, []);

  const persistAndBroadcast = useCallback((next: PersistedState) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      channelRef.current?.postMessage({ type: 'SYNC_STATE', payload: next });
    } catch {
      // Ignore storage errors
    }
  }, []);

  const updateState = useCallback(
    (updater: (prev: PersistedState) => PersistedState) => {
      setState((prev) => {
        const next = updater(prev);
        if (hydrated) {
          persistAndBroadcast(next);
        }
        return next;
      });
    },
    [hydrated, persistAndBroadcast]
  );

  const setCustomQrisImage = useCallback(
    (dataUrl: string | null) => {
      updateState((prev) => ({
        ...prev,
        customQrisImage: dataUrl,
      }));
    },
    [updateState]
  );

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
    (input: CreateOrderInput): Order => {
      const subtotal = input.cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
      const tax = input.applyTax ? Math.round(subtotal * 0.1) : 0;
      const total = subtotal + tax;
      const cashReceived = input.paymentMethod === 'cash' ? input.cashReceived : total;
      const cashChange = input.paymentMethod === 'cash' ? Math.max(0, cashReceived - total) : 0;

      const orderNum = String(state.nextOrderSeq).padStart(3, '0');
      const trxNum = String(state.nextTrxSeq);
      const newOrder: Order = {
        id: `#${orderNum}`,
        trxId: `#TRX-${trxNum}`,
        customerName: input.customerName.trim(),
        orderNote: input.orderNote.trim(),
        diningMode: input.diningMode,
        items: input.cart.map((c) => ({
          menuItemId: c.menuItemId,
          name: c.name,
          price: c.price,
          quantity: c.quantity,
          note: c.note,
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
        createdAt: Date.now(),
        cashierName: input.cashierName || cashierName.trim() || 'Staf Kasir',
        sheetSynced: false,
      };

      updateState((prev) => ({
        ...prev,
        orders: [newOrder, ...prev.orders],
        nextOrderSeq: prev.nextOrderSeq + 1,
        nextTrxSeq: prev.nextTrxSeq + 1,
      }));

      playKitchenChime();
      return newOrder;
    },
    [state.nextOrderSeq, state.nextTrxSeq, cashierName, updateState, playKitchenChime]
  );

  const markOrderSheetSynced = useCallback(
    (orderId: string) => {
      updateState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId ? { ...o, sheetSynced: true } : o
        ),
      }));
    },
    [updateState]
  );

  const updateOrderStatus = useCallback(
    (orderId: string, nextStatus: OrderStatus) => {
      const ts = Date.now();
      updateState((prev) => ({
        ...prev,
        orders: prev.orders.map((order) => {
          if (order.id !== orderId) return order;
          return {
            ...order,
            status: nextStatus,
            startedAt: nextStatus === 'preparing' ? order.startedAt || ts : order.startedAt,
            readyAt: nextStatus === 'ready' ? order.readyAt || ts : order.readyAt,
            completedAt: nextStatus === 'completed' ? ts : undefined,
            items:
              nextStatus === 'completed'
                ? order.items.map((it) => ({ ...it, done: true }))
                : order.items,
          };
        }),
      }));
    },
    [updateState]
  );

  const toggleOrderItemDone = useCallback(
    (orderId: string, itemIdx: number) => {
      updateState((prev) => ({
        ...prev,
        orders: prev.orders.map((order) => {
          if (order.id !== orderId) return order;
          const nextItems = order.items.map((it, idx) =>
            idx === itemIdx ? { ...it, done: !it.done } : it
          );
          return { ...order, items: nextItems };
        }),
      }));
    },
    [updateState]
  );

  const toggleMenuAvailability = useCallback(
    (menuId: string, reporter = 'Owner', customNote?: string) => {
      updateState((prev) => {
        const target = prev.menuItems.find((m) => m.id === menuId);
        const nextAvail = target ? !target.available : true;
        const nextNotices = target
          ? [
              {
                id: `kn-${Date.now()}`,
                itemName: target.name,
                status: (nextAvail ? 'tersedia' : 'habis') as 'tersedia' | 'habis',
                note:
                  customNote?.trim() ||
                  (nextAvail
                    ? `${target.name} kembali tersedia untuk dipesan.`
                    : `${target.name} dilaporkan habis oleh ${reporter}.`),
                createdAt: Date.now(),
                reporter,
              },
              ...prev.kitchenNotices,
            ].slice(0, 15)
          : prev.kitchenNotices;

        return {
          ...prev,
          menuItems: prev.menuItems.map((m) =>
            m.id === menuId ? { ...m, available: !m.available } : m
          ),
          kitchenNotices: nextNotices,
        };
      });
    },
    [updateState]
  );

  const toggleIngredientAvailability = useCallback(
    (ingredientId: string, reporter = 'Owner', customNote?: string) => {
      updateState((prev) => {
        const target = prev.ingredients.find((i) => i.id === ingredientId);
        const nextAvail = target ? !target.available : true;
        const nextNotices = target
          ? [
              {
                id: `kn-${Date.now()}`,
                itemName: target.name,
                status: (nextAvail ? 'tersedia' : 'habis') as 'tersedia' | 'habis',
                note:
                  customNote?.trim() ||
                  (nextAvail
                    ? `Stok bahan ${target.name} tersedia kembali.`
                    : `Bahan ${target.name} habis (${reporter}).`),
                createdAt: Date.now(),
                reporter,
              },
              ...prev.kitchenNotices,
            ].slice(0, 15)
          : prev.kitchenNotices;

        return {
          ...prev,
          ingredients: prev.ingredients.map((ing) =>
            ing.id === ingredientId ? { ...ing, available: !ing.available } : ing
          ),
          kitchenNotices: nextNotices,
        };
      });
    },
    [updateState]
  );

  const addMenuItem = useCallback(
    (item: { name: string; category: MenuCategory; station: MenuStation; price: number }) => {
      const toneMap: Record<MenuCategory, MenuItem['imageTone']> = {
        'Kopi & Artisan': 'coffee',
        'Indomie & Nasi': 'noodle',
        'Camilan & Toast': 'toast',
        'Teh & Dingin': 'tea',
        Wedangan: 'ginger',
      };
      const newMenu: MenuItem = {
        id: `menu-${Date.now()}`,
        name: item.name.trim(),
        category: item.category,
        station: item.station,
        price: item.price,
        available: true,
        ingredientIds: [],
        imageTone: toneMap[item.category],
      };
      updateState((prev) => ({
        ...prev,
        menuItems: [newMenu, ...prev.menuItems],
      }));
    },
    [updateState]
  );

  const deleteMenuItem = useCallback(
    (menuId: string) => {
      updateState((prev) => ({
        ...prev,
        menuItems: prev.menuItems.filter((m) => m.id !== menuId),
      }));
    },
    [updateState]
  );

  const submitFeedback = useCallback(
    (orderId: string, customerName: string, rating: number, comment: string) => {
      const fb: CustomerFeedback = {
        id: `fb-${Date.now()}`,
        orderId,
        customerName,
        rating,
        comment,
        createdAt: Date.now(),
      };
      updateState((prev) => ({
        ...prev,
        feedbacks: [fb, ...prev.feedbacks],
      }));
    },
    [updateState]
  );

  const resetAppData = useCallback(() => {
    const fresh = buildDefaultState();
    setState(fresh);
    persistAndBroadcast(fresh);
    showToast('Data pesanan & stok berhasil dikembalikan ke awal.', 'info');
  }, [persistAndBroadcast, showToast]);

  // Google Auth methods (used for Google Sheets integration)
  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setIsGoogleLoggingIn(true);
    try {
      const res = await googleSignIn();
      if (res) {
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

  const createSalesSpreadsheet = useCallback(
    async (title?: string): Promise<SheetConnection | null> => {
      const token = await getAccessToken();
      if (!token) {
        showToast('Sesi Google berakhir. Silakan login ulang dengan Google.', 'warning');
        setGoogleAuthenticated(false);
        return null;
      }
      setIsSheetBusy(true);
      try {
        const res = await fetch('/api/sheets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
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
      const token = await getAccessToken();
      if (!token) {
        showToast('Sesi Google berakhir. Silakan login ulang dengan Google.', 'warning');
        setGoogleAuthenticated(false);
        return null;
      }
      setIsSheetBusy(true);
      try {
        const res = await fetch('/api/sheets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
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

  const orderToRow = (o: Order): string[] => {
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
  };

  const appendOrderToSheet = useCallback(
    async (order: Order): Promise<{ ok: boolean; error?: string }> => {
      if (!sheetConnection) {
        return { ok: false, error: 'Google Sheet belum dihubungkan.' };
      }
      const token = await getAccessToken();
      if (!token) {
        return { ok: false, error: 'Token Google tidak aktif, silakan login ulang.' };
      }
      try {
        const res = await fetch('/api/sheets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'append',
            spreadsheetId: sheetConnection.spreadsheetId,
            sheetTitle: sheetConnection.sheetTitle,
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
      if (!sheetConnection) {
        return { ok: false, error: 'Hubungkan Google Sheet terlebih dahulu.' };
      }
      const token = await getAccessToken();
      if (!token) {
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
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            action: 'append',
            spreadsheetId: sheetConnection.spreadsheetId,
            sheetTitle: sheetConnection.sheetTitle,
            rows: ordersToExport.map(orderToRow),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Gagal mengirim transaksi ke Sheet.' };
        }
        updateState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) =>
            exportedIds.has(o.id) ? { ...o, sheetSynced: true } : o
          ),
        }));
        return { ok: true, count: ordersToExport.length };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server Google Sheets.' };
      } finally {
        setIsSheetBusy(false);
      }
    },
    [sheetConnection, updateState]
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
        deleteMenuItem,
        submitFeedback,
        resetAppData,
        toastMessage,
        showToast,
        googleUser,
        googleAuthenticated,
        isGoogleLoggingIn,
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
