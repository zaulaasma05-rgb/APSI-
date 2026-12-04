'use client';

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { Order, TabKey } from '@/types/warkop';
import { WarkopProvider, useWarkop } from '@/context/WarkopContext';
import CashierAuthGate from './CashierAuthGate';
import BaristaAuthGate from './BaristaAuthGate';
import OwnerAuthGate from './OwnerAuthGate';
import TopBar from './TopBar';
import PosScreen from './PosScreen';
import KdsScreen from './KdsScreen';
import TrackingScreen from './TrackingScreen';
import OwnerRecapScreen from './OwnerRecapScreen';
import ReceiptModal from './ReceiptModal';
import FirestoreErrorBoundary from './FirestoreErrorBoundary';

function WarkopShell() {
  const {
    toastMessage,
    kasirAuthenticated,
    baristaAuthenticated,
    ownerAuthenticated,
  } = useWarkop();
  const [activeTab, setActiveTab] = useState<TabKey>('tracking');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  useEffect(() => {
    try {
      const savedTab = sessionStorage.getItem('warkop_redirect_tab');
      if (savedTab === 'rekap') {
        sessionStorage.removeItem('warkop_redirect_tab');
        setActiveTab('rekap');
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const isAuthorizedForCurrentTab =
    activeTab === 'tracking' ||
    (activeTab === 'pos' && kasirAuthenticated) ||
    (activeTab === 'kds' && baristaAuthenticated) ||
    (activeTab === 'rekap' && ownerAuthenticated);

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <div className="min-h-screen flex flex-col min-w-0">
        <TopBar
          activeTab={activeTab}
          isAuthorized={isAuthorizedForCurrentTab}
          onSelectTab={(tab) => setActiveTab(tab)}
          onBackToTracking={() => setActiveTab('tracking')}
        />

        <main className="flex-1 w-full">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'tracking' && <TrackingScreen />}

              {activeTab === 'pos' &&
                (kasirAuthenticated ? (
                  <PosScreen onOrderCreated={(order) => setReceiptOrder(order)} />
                ) : (
                  <CashierAuthGate onBackToPortal={() => setActiveTab('tracking')} />
                ))}

              {activeTab === 'kds' &&
                (baristaAuthenticated ? (
                  <KdsScreen />
                ) : (
                  <BaristaAuthGate onBackToPortal={() => setActiveTab('tracking')} />
                ))}

              {activeTab === 'rekap' &&
                (ownerAuthenticated ? (
                  <OwnerRecapScreen onOpenReceipt={(order) => setReceiptOrder(order)} />
                ) : (
                  <OwnerAuthGate onBackToPortal={() => setActiveTab('tracking')} />
                ))}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Receipt Preview & Print Modal (for Kasir & Owner) */}
      <ReceiptModal order={receiptOrder} onClose={() => setReceiptOrder(null)} />

      {/* Global Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-5 right-5 z-[70] bg-on-surface text-surface px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 max-w-sm"
            role="status"
          >
            {toastMessage.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-primary-fixed shrink-0" />
            )}
            {toastMessage.type === 'info' && (
              <Info className="w-4 h-4 text-primary-fixed shrink-0" />
            )}
            {toastMessage.type === 'warning' && (
              <AlertTriangle className="w-4 h-4 text-secondary-container shrink-0" />
            )}
            <span className="text-xs font-medium leading-snug">{toastMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function WarkopApp() {
  return (
    <FirestoreErrorBoundary>
      <WarkopProvider>
        <WarkopShell />
      </WarkopProvider>
    </FirestoreErrorBoundary>
  );
}
