export type TabKey = 'pos' | 'kds' | 'tracking' | 'rekap';

export type MenuCategory =
  | 'Kopi & Artisan'
  | 'Indomie & Nasi'
  | 'Camilan & Toast'
  | 'Teh & Dingin'
  | 'Wedangan';

export type MenuStation = 'barista' | 'kitchen';

export type OrderStatus = 'pending' | 'preparing' | 'ready' | 'completed';

export type PaymentMethod = 'cash' | 'qris';

export type DiningMode = 'dine-in' | 'takeaway' | 'ojol';

export type PeriodFilter = 'daily' | 'weekly' | 'monthly';

export interface IngredientStock {
  id: string;
  name: string;
  stockNote: string;
  available: boolean;
  station: MenuStation | 'umum';
}

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  station: MenuStation;
  price: number;
  available: boolean;
  ingredientIds: string[];
  defaultTag?: string;
  imageTone: 'coffee' | 'noodle' | 'toast' | 'tea' | 'ginger' | 'bottle';
  imageUrl?: string;
  createdAt?: number;
}

export interface CartItem {
  cartItemId: string;
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  note: string;
  station: MenuStation;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  note: string;
  station: MenuStation;
  done: boolean;
}

export interface Order {
  docId?: string;
  id: string; // e.g. "#001"
  trxId: string; // e.g. "#TRX-1001"
  customerName: string; // e.g. "Budi"
  orderNote: string; // overall order note from cashier
  diningMode: DiningMode;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  total: number;
  paymentMethod: PaymentMethod;
  cashReceived: number;
  cashChange: number;
  status: OrderStatus;
  createdAt: number;
  startedAt?: number;
  readyAt?: number;
  completedAt?: number;
  cashierName: string;
  sheetSynced?: boolean;
}

export interface CustomerFeedback {
  id: string;
  orderId: string;
  customerName: string;
  rating: number;
  comment: string;
  createdAt: number;
}

export interface KitchenReportNotice {
  id: string;
  itemName: string;
  status: 'habis' | 'tersedia';
  note: string;
  createdAt: number;
  reporter: string;
}

export interface SheetConnection {
  spreadsheetId: string;
  title: string;
  sheetTitle: string;
  spreadsheetUrl: string;
  autoSyncConfirmed: boolean;
}

export interface GoogleUserInfo {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
}
