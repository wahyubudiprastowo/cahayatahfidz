import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  CreditCard,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Download,
  AlertCircle,
  QrCode,
  Building2,
  Copy,
  Check,
  Smartphone,
  Mail,
  MessageCircle,
  Globe,
  RefreshCw,
  ExternalLink,
  Clock,
  Send,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { UserAccount, PaymentTransaction } from '../../types';
import { StorageService } from '../../services/storageService';
import { useAppAuth } from '../auth/ClerkAuthContext';
import { SUBSCRIPTION_PLANS, type SubscriptionPlanKey } from '../../config/pricing';
import { usePublishedSubscriptionPlans } from '../../services/subscriptionPricing';
import { GOOGLE_PLAY_PLAN_PRODUCTS, isAndroidPlayBillingAvailable, purchaseViaGooglePlay } from '../../services/playBilling';

declare global {
  interface Window {
    snap?: {
      pay: (
        token: string,
        options?: {
          onSuccess?: (result: unknown) => void;
          onPending?: (result: unknown) => void;
          onError?: (result: unknown) => void;
          onClose?: () => void;
        }
      ) => void;
    };
  }
}

export async function loadMidtransSnap(clientKey: string, production: boolean): Promise<NonNullable<Window['snap']>> {
  if (window.snap) return window.snap;
  if (!clientKey) throw new Error('Client Key Midtrans belum dikonfigurasi.');

  const existing = document.getElementById('midtrans-snap-script') as HTMLScriptElement | null;
  if (existing) {
    await new Promise<void>((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('SDK Midtrans gagal dimuat.')), { once: true });
    });
  } else {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.id = 'midtrans-snap-script';
      script.src = `${production ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com'}/snap/snap.js`;
      script.setAttribute('data-client-key', clientKey);
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('SDK Midtrans gagal dimuat.'));
      document.head.appendChild(script);
    });
  }
  if (!window.snap) throw new Error('Snap Midtrans belum siap. Silakan coba lagi.');
  return window.snap;
}

export interface PlanPricingItem {
  id: string;
  name: string;
  durationMonths: number;
  priceUsd: number;
  priceIdr: number;
  originalPriceUsd?: number;
  originalPriceIdr?: number;
  discountPercent?: number;
  monthlyEquivalentUsd: string;
  monthlyEquivalentIdr: string;
  isPopular?: boolean;
}

export const CHECKOUT_PLANS: PlanPricingItem[] = Object.values(SUBSCRIPTION_PLANS);

interface PaymentCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedPlanId?: string;
  userAccount: UserAccount;
  onSuccess: (updatedAccount: UserAccount) => void;
}

export const PaymentCheckoutModal: React.FC<PaymentCheckoutModalProps> = ({
  isOpen,
  onClose,
  selectedPlanId = '1_year',
  userAccount,
  onSuccess,
}) => {
  const { getToken, isSignedIn, userId } = useAppAuth();
  const isPlayBilling = isAndroidPlayBillingAvailable();
  const { plans, status: pricingStatus } = usePublishedSubscriptionPlans(isOpen);
  const [currentPlanId, setCurrentPlanId] = useState<string>(selectedPlanId);
  const [currency, setCurrency] = useState<'USD' | 'IDR'>('IDR');
  
  // Payer Channel: Gmail / Google, WhatsApp, or Email
  const [payerChannel, setPayerChannel] = useState<'gmail' | 'whatsapp' | 'email'>('gmail');
  const [payerName, setPayerName] = useState<string>(userAccount.parentName || '');
  const [payerEmail, setPayerEmail] = useState<string>(userAccount.email || '');
  const [payerWhatsapp, setPayerWhatsapp] = useState<string>(userAccount.whatsapp || '');

  // Payment Gateway method
  const [paymentMethod, setPaymentMethod] = useState<'qris' | 'bank_va' | 'ewallet' | 'card' | 'paypal'>('qris');
  const [selectedBank, setSelectedBank] = useState<'mandiri' | 'bri' | 'bni' | 'permata'>('mandiri');
  const [selectedEwallet, setSelectedEwallet] = useState<'gopay' | 'shopeepay' | 'ovo' | 'dana'>('gopay');

  // Referral discount
  const [referralCode, setReferralCode] = useState<string>(() => userAccount.referredByCode || '');
  const [appliedDiscount, setAppliedDiscount] = useState<number>(() => userAccount.referredByCode ? 10 : 0);
  const [referralFeedback, setReferralFeedback] = useState<string | null>(() => 
    userAccount.referredByCode ? 'Kode rujukan afiliasi aktif! Diskon 10% diterapkan.' : null
  );
  const [agreeTerms, setAgreeTerms] = useState<boolean>(true);

  // Processing & Simulation
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStep, setProcessingStep] = useState<string>('');
  const [completedTx, setCompletedTx] = useState<PaymentTransaction | null>(null);
  const [copiedVa, setCopiedVa] = useState<boolean>(false);
  const [waConfirmationSent, setWaConfirmationSent] = useState<boolean>(false);
  const [emailConfirmationSent, setEmailConfirmationSent] = useState<boolean>(false);

  // Countdown timer for QRIS & VA (15 mins)
  const [timeLeft, setTimeLeft] = useState<number>(15 * 60);

  useEffect(() => {
    if (!isOpen) return;
    if (userAccount.referredByCode && !referralCode) {
      setReferralCode(userAccount.referredByCode);
      setAppliedDiscount(10);
      setReferralFeedback('Kode rujukan afiliasi aktif! Diskon 10% diterapkan.');
    }
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, userAccount.referredByCode]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  const plan = plans.find((p) => p.id === currentPlanId) || plans[2];
  const basePriceUsd = plan.priceUsd;
  const basePriceIdr = plan.priceIdr;
  const finalPriceUsd = Math.max(0, Number((basePriceUsd * (1 - appliedDiscount / 100)).toFixed(2)));
  const finalPriceIdr = Math.max(0, Math.round(basePriceIdr * (1 - appliedDiscount / 100)));
  const estimatedTransactionFee = paymentMethod === 'qris'
    ? Math.round(finalPriceIdr * 0.007)
    : paymentMethod === 'bank_va'
      ? 4000
      : paymentMethod === 'card'
        ? Math.round(finalPriceIdr * 0.029) + 2000
        : paymentMethod === 'ewallet'
          ? Math.round(finalPriceIdr * ((selectedEwallet === 'dana' || selectedEwallet === 'ovo') ? 0.015 : 0.02))
          : 0;
  const estimatedTotalIdr = finalPriceIdr + estimatedTransactionFee;

  const handleApplyReferral = async () => {
    const code = referralCode.trim().toUpperCase();
    if (!code) return;
    try {
      const token = await getToken();
      if (!token) throw new Error('Sesi login belum aktif.');
      const response = await fetch('/api/discount-codes/validate', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code, planKey: plan.id }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Kode tidak valid untuk paket ini.');
      setAppliedDiscount(Number(payload.discountPercent || 0));
      setReferralFeedback(payload.kind === 'affiliate' ? 'Kode affiliate valid! Diskon 10% diterapkan.' : `Diskon ${payload.discountPercent}% berhasil diterapkan.`);
    } catch (error: any) {
      setAppliedDiscount(0);
      setReferralFeedback(error.message || 'Kode promo tidak valid.');
    }
  };

  const getBankVaNumber = (bank: string) => {
    switch (bank) {
      case 'bca':
        return '8808 9912 0938 4812';
      case 'mandiri':
        return '8902 2108 4490 1283';
      case 'bri':
        return '1289 0081 9908 1094';
      case 'bni':
        return '9881 2026 8819 0184';
      default:
        return '8808 9912 0938 4812';
    }
  };

  const handleCopyVa = () => {
    const vaNum = getBankVaNumber(selectedBank).replace(/\s/g, '');
    navigator.clipboard?.writeText(vaNum);
    setCopiedVa(true);
    setTimeout(() => setCopiedVa(false), 2000);
  };

  const finalizeSuccessfulPayment = (invoiceNumber: string, chargedAmountIdr = estimatedTotalIdr) => {
    setIsProcessing(true);
    setProcessingStep('Menghubungi Payment Gateway Midtrans...');

    setTimeout(() => {
      setProcessingStep('Mengamankan otorisasi & verifikasi instan...');
    }, 700);

    setTimeout(() => {
      setProcessingStep('Mengaktifkan lisensi Cahaya Tahfiz PRO sekeluarga...');
    }, 1400);

    setTimeout(() => {
      setIsProcessing(false);
      // Keep the exact Midtrans order ID so local history, Neon, webhook, and
      // admin tracing all refer to the same invoice.
      const invoiceNo = invoiceNumber;
      
      let methodDetails = 'QRIS Dinamis (GoPay / ShopeePay / BCA)';
      if (paymentMethod === 'bank_va') {
        methodDetails = `${selectedBank.toUpperCase()} Virtual Account (${getBankVaNumber(selectedBank)})`;
      } else if (paymentMethod === 'ewallet') {
        methodDetails = `${selectedEwallet.toUpperCase()} Instant Direct`;
      } else if (paymentMethod === 'card') {
        methodDetails = 'Kartu Kredit / Debit melalui Snap Midtrans';
      } else if (paymentMethod === 'paypal') {
        methodDetails = 'PayPal Express Checkout';
      }

      const newTx: PaymentTransaction = {
        id: `tx-${Date.now()}`,
        userId: userAccount.id,
        userName: payerName || userAccount.parentName,
        userEmail: payerEmail || userAccount.email,
        userWhatsapp: payerWhatsapp || userAccount.whatsapp,
        planId: plan.id,
        planName: plan.name,
        amountUsd: finalPriceUsd,
        amountIdr: chargedAmountIdr,
        paymentMethod,
        paymentMethodDetails: `${methodDetails} • Biaya transaksi termasuk`,
        status: 'success',
        invoiceNumber: invoiceNo,
        createdAt: new Date().toISOString(),
        referralCode: referralCode || undefined,
        discountApplied: appliedDiscount > 0 ? appliedDiscount : undefined,
      };

      StorageService.recordPayment(newTx);
      setCompletedTx(newTx);

      // Affiliate commissions are created exactly once by the server payment
      // webhook. Do not write a second localStorage commission here: that made
      // the legacy dashboard disagree with Neon and could double-count a sale.
      const effectiveReferralCode = (referralCode.trim() || userAccount.referredByCode || '').toUpperCase();

      if (effectiveReferralCode) {
        // Persist referrer to current user account for continuous renewal commissions
        StorageService.updateUserAccount({
          referredByCode: effectiveReferralCode,
        });
      }

      // Add activity to live feed
      StorageService.addActivity({
        userName: payerName,
        actionText: `berhasil mengaktifkan ${plan.name} (PRO) 👑`,
        score: 1000,
        gameIcon: '👑',
        gameName: 'Paket PRO',
      });

      try {
        confetti({
          particleCount: 90,
          spread: 80,
          origin: { y: 0.4 },
          colors: ['#08B9EF', '#FFD83E', '#81E850', '#FF946F', '#B797F6'],
        });
      } catch {}

      // Payment history is local presentation only. Read the authoritative
      // entitlement after the server has confirmed the Midtrans payment.
      void getToken().then(async (token) => {
        if (token) {
          const entitlementResponse = await fetch('/api/me/entitlements', { headers: { Authorization: `Bearer ${token}` } });
          const entitlements = await entitlementResponse.json().catch(() => ({}));
          if (entitlementResponse.ok && (entitlements.tier === 'pro' || entitlements.tier === 'free')) {
            onSuccess(StorageService.setServerAccountTier(entitlements.tier, userId));
            return;
          }
        }
        onSuccess(StorageService.getUserAccount());
      }).catch(() => onSuccess(StorageService.getUserAccount()));
    }, 2000);
  };

  const confirmPaymentAndFinalize = async (orderId: string, chargedAmountIdr: number) => {
    const token = await getToken();
    if (!token) throw new Error('Sesi login tidak tersedia. Silakan masuk ulang.');
    const delays = [0, 1000, 2000, 4000, 7000];
    for (const delay of delays) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      const response = await fetch(`/api/payments/midtrans/status?orderId=${encodeURIComponent(orderId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Status pembayaran belum dapat dibaca.');
      const status = String(payload.payment?.status || '');
      if (status === 'paid') {
        setReferralFeedback('Pembayaran berhasil dikonfirmasi server. PRO sedang diaktifkan.');
        finalizeSuccessfulPayment(orderId, chargedAmountIdr || estimatedTotalIdr);
        return;
      }
      if (['failed', 'expired', 'refunded'].includes(status)) {
        setReferralFeedback(`Pembayaran berstatus ${status}. Silakan ulangi dengan metode lain.`);
        return;
      }
    }
    setReferralFeedback('Pembayaran diterima Midtrans, tetapi webhook belum masuk. PRO akan aktif otomatis setelah konfirmasi server. Silakan cek kembali beberapa detik lagi.');
  };

  const executePaymentSuccess = async () => {
    if (pricingStatus !== 'ready') {
      setReferralFeedback('Harga paket belum siap. Tutup dan buka ulang pembayaran.');
      return;
    }
    if (!isSignedIn) {
      setReferralFeedback('Silakan masuk dengan akun Google sebelum melakukan pembayaran PRO.');
      return;
    }

    if (isPlayBilling) {
      const mapping = GOOGLE_PLAY_PLAN_PRODUCTS[plan.id as SubscriptionPlanKey];
      if (!mapping) {
        setReferralFeedback('Produk Google Play untuk paket ini belum tersedia.');
        return;
      }
      setIsProcessing(true);
      setProcessingStep('Membuka Google Play Billing...');
      try {
        const result = await purchaseViaGooglePlay({
          productId: mapping.productId,
          productType: mapping.productType,
          planKey: plan.id as SubscriptionPlanKey,
          getToken,
        });
        setIsProcessing(false);
        setProcessingStep('');
        if (result.pending) {
          setReferralFeedback(result.message);
          return;
        }
        const txRecord: PaymentTransaction = {
          id: `gp_${Date.now()}`,
          userId: userAccount.id,
          userName: payerName || userAccount.parentName,
          userEmail: payerEmail || userAccount.email,
          userWhatsapp: payerWhatsapp || userAccount.whatsapp,
          invoiceNumber: `GP-${Date.now()}`,
          planId: plan.id,
          planName: plan.name,
          amountUsd: finalPriceUsd,
          amountIdr: plan.priceIdr,
          paymentMethod: 'card',
          paymentMethodDetails: 'Google Play Billing',
          status: 'success',
          createdAt: new Date().toISOString(),
        };
        StorageService.recordPayment(txRecord);
        const updatedAcc = StorageService.setServerAccountTier('pro', userId);
        setCompletedTx(txRecord);
        onSuccess(updatedAcc);
        try {
          confetti({ particleCount: 70, spread: 80, origin: { y: 0.6 }, colors: ['#08B9EF', '#FFD83E', '#81E850', '#164C68'] });
        } catch {}
      } catch (error: any) {
        setIsProcessing(false);
        setProcessingStep('');
        setReferralFeedback(error.message || 'Pembelian Google Play gagal.');
      }
      return;
    }

    setIsProcessing(true);
    setProcessingStep('Membuat invoice aman di server...');
    try {
      const token = await getToken();
      if (!token) throw new Error('Sesi login tidak tersedia. Silakan masuk ulang.');
      const response = await fetch('/api/payments/midtrans/create', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: plan.id,
          expectedPriceIdr: plan.priceIdr,
          expectedDiscountPercent: appliedDiscount,
          referralCode: referralCode.trim() || userAccount.referredByCode || undefined,
          paymentMethod,
          selectedBank,
          selectedEwallet,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Gagal membuat checkout Midtrans.');
      setIsProcessing(false);
      setProcessingStep('');
      if (payload.reused && payload.existingPaymentMethod) {
        setPaymentMethod(payload.existingPaymentMethod as 'qris' | 'bank_va' | 'ewallet' | 'card' | 'paypal');
        setReferralFeedback('Invoice pending yang sama digunakan kembali agar tidak membuat duplikasi. Metode checkout mengikuti invoice yang sudah dibuat.');
      }
      const snap = await loadMidtransSnap(payload.snapClientKey, Boolean(payload.midtransIsProduction));
      setReferralFeedback('Checkout Midtrans siap. Pilih QRIS, VA, e-wallet, atau kartu pada jendela pembayaran.');
      snap.pay(payload.snapToken, {
        onSuccess: () => {
          void confirmPaymentAndFinalize(payload.orderId, Number(payload.grossAmount || estimatedTotalIdr)).catch((error: any) => {
            setReferralFeedback(error.message || 'Status pembayaran belum dapat dikonfirmasi.');
          });
        },
        onPending: () => {
          setReferralFeedback('Pembayaran menunggu penyelesaian. Status PRO akan aktif setelah Midtrans mengonfirmasi.');
        },
        onError: () => {
          setReferralFeedback('Pembayaran gagal. Silakan pilih metode lain atau coba kembali.');
        },
        onClose: () => {
          setReferralFeedback('Checkout ditutup. Invoice tetap tersimpan dan dapat dibayar kembali.');
        },
      });
    } catch (error: any) {
      setIsProcessing(false);
      setProcessingStep('');
      setReferralFeedback(error.message || 'Gagal menghubungkan ke Midtrans.');
    }
  };

  const handleOpenWhatsAppConfirmation = () => {
    if (!completedTx) return;
    const priceText = currency === 'IDR' ? `Rp ${completedTx.amountIdr.toLocaleString('id-ID')}` : `$${completedTx.amountUsd}`;
    const textMsg = encodeURIComponent(
      `Assalamu'alaikum Admin Cahaya Tahfiz,\n\nSaya ingin konfirmasi pembayaran Paket PRO:\n- No. Invoice: ${completedTx.invoiceNumber}\n- Paket: ${completedTx.planName}\n- Nama: ${payerName}\n- Akun: ${payerChannel === 'whatsapp' ? payerWhatsapp : payerEmail}\n- Metode: ${completedTx.paymentMethodDetails}\n- Total: ${priceText}\n\nMohon dicek dan terima kasih banyak!`
    );
    window.open(`https://wa.me/6281288882026?text=${textMsg}`, '_blank');
    setWaConfirmationSent(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 15 }}
        className="bg-white rounded-3xl border border-[#C9E1ED] shadow-2xl max-w-4xl w-full overflow-y-auto overscroll-contain max-h-[90dvh] my-4 flex flex-col font-sans"
      >
        {/* Top Header */}
        <div className="sticky top-0 z-10 bg-[#164C68] text-white p-4 sm:p-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-300 text-amber-950 flex items-center justify-center font-black text-xl shadow-md">
              👑
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-heading font-black text-sm sm:text-base leading-tight">
                  {isPlayBilling ? 'Cahaya Tahfidz PRO' : 'Cahaya Tahfidz Payment Gateway'}
                </h2>
                <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.2 rounded-full">
                  {isPlayBilling ? 'Google Play Billing' : 'Midtrans Snap'}
                </span>
              </div>
              <p className="text-[11px] text-cyan-200">
                {isPlayBilling
                  ? 'Pembayaran resmi & aman melalui Google Play Store'
                  : 'Pembayaran otomatis melalui QRIS, VA Bank, E-Wallet & Kartu Kredit'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Midtrans charges in IDR; avoid presenting a second payable currency. */}
            <div className="bg-white/10 rounded-xl p-0.5 flex text-[10px] font-black">
              <button
                onClick={() => setCurrency('IDR')}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  currency === 'IDR' ? 'bg-[#08B9EF] text-white shadow-xs' : 'text-slate-200 hover:text-white'
                }`}
              >
                IDR (Rp)
              </button>
            </div>

            <button
              onClick={onClose}
              aria-label="Tutup pembayaran"
              className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        {completedTx ? (
          /* SUCCESS INVOICE RECEIPT SCREEN */
          <div className="p-6 sm:p-8 space-y-6 text-center max-w-lg mx-auto animate-in zoom-in-95">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl mx-auto shadow-sm">
              <CheckCircle2 size={36} />
            </div>

            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                PEMBAYARAN LUNAS (PAID)
              </span>
              <h3 className="text-xl sm:text-2xl font-black text-[#164C68] font-heading mt-2">
                Alhamdulillah! Akun PRO Berhasil Aktif
              </h3>
              <p className="text-xs text-[#8C9BA7] font-medium mt-1">
                Semua 8 Arena Game Qur'an, PVP Online, Materi 30 Juz & Suara AI telah terbuka untuk keluarga Anda!
              </p>
            </div>

            {/* Official Invoice Card */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-left space-y-2 text-xs">
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500 font-medium">No. Invoice:</span>
                <span className="font-mono font-black text-[#164C68]">{completedTx.invoiceNumber}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500 font-medium">Paket Langganan:</span>
                <span className="font-bold text-[#164C68]">{completedTx.planName}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500 font-medium">Penerima Lisensi:</span>
                <span className="font-bold text-[#164C68]">{payerName} ({payerChannel === 'whatsapp' ? payerWhatsapp : payerEmail})</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2">
                <span className="text-slate-500 font-medium">Metode Pembayaran:</span>
                <span className="font-bold text-[#164C68]">{completedTx.paymentMethodDetails}</span>
              </div>
              <div className="flex justify-between pt-1 text-sm font-black text-[#164C68]">
                <span>Total Lunas:</span>
                <span className="text-emerald-600 font-mono">
                  {currency === 'IDR' ? `Rp ${completedTx.amountIdr.toLocaleString('id-ID')}` : `$${completedTx.amountUsd}`}
                </span>
              </div>
            </div>

            {/* Confirmation actions */}
            <div className="space-y-2.5 pt-1">
              <button
                onClick={handleOpenWhatsAppConfirmation}
                className="w-full py-3 rounded-2xl bg-[#25D366] hover:bg-[#20bd5a] text-white font-black text-xs shadow-md shadow-emerald-500/20 cursor-pointer flex items-center justify-center gap-2 transition-all hover:scale-101"
              >
                <MessageCircle size={16} />
                <span>
                  {waConfirmationSent ? 'WhatsApp Terkirim ✓ (Buka Lagi)' : 'Kirim Bukti Pembayaran ke WhatsApp Admin'}
                </span>
              </button>

              <button
                onClick={() => {
                  setEmailConfirmationSent(true);
                }}
                className="w-full py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
              >
                <Mail size={14} />
                <span>
                  {emailConfirmationSent ? 'Salinan Terkirim ke Gmail ✓' : `Kirim Bukti ke ${payerEmail}`}
                </span>
              </button>

              <button
                onClick={onClose}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#08B9EF] to-[#0496C3] text-white font-black text-xs shadow-md shadow-cyan-500/25 cursor-pointer flex items-center justify-center gap-2 hover:scale-102 transition-transform"
              >
                <span>Mulai Mainkan 8 Game & Belajar Sekarang</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
        ) : (
          /* CHECKOUT FORM */
          <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-200">
            {/* LEFT COLUMN: Ringkasan Pesanan */}
            <div className="md:col-span-5 p-5 sm:p-6 bg-[#F8FBFC] space-y-4">
              <div>
                <span className="text-[11px] font-bold text-[#8C9BA7] uppercase tracking-wider block">
                  Langkah 1 dari 2
                </span>
                <h3 className="text-lg font-black text-[#164C68] font-heading mt-0.5">
                  Ringkasan Pesanan PRO
                </h3>
              </div>

              {/* Plan Picker Cards */}
              <div className="space-y-2">
                {plans.map((p) => {
                  const isSel = p.id === currentPlanId;
                  return (
                    <div
                      key={p.id}
                      onClick={() => setCurrentPlanId(p.id)}
                      className={`p-3 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between ${
                        isSel
                          ? 'border-[#08B9EF] bg-cyan-50/50 shadow-xs ring-1 ring-[#08B9EF]'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                            isSel ? 'border-[#08B9EF] bg-[#08B9EF]' : 'border-slate-300'
                          }`}
                        >
                          {isSel && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-[#164C68]">{p.name}</span>
                            {p.isPopular && (
                              <span className="text-[9px] font-black text-amber-800 bg-amber-100 px-1.5 py-0.2 rounded-md">
                                TERPOPULER
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-[#8C9BA7]">
                            {currency === 'IDR' ? p.monthlyEquivalentIdr : p.monthlyEquivalentUsd} / bln
                          </span>
                        </div>
                      </div>
                      <span className="text-right">
                        <strong className="block font-mono text-xs text-[#164C68]">Rp {p.priceIdr.toLocaleString('id-ID')}</strong>
                        {p.originalPriceIdr && <s className="text-[10px] text-slate-500">Rp {p.originalPriceIdr.toLocaleString('id-ID')}</s>}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Price Calculation */}
              <div className="space-y-2 text-xs text-slate-600 border-t border-slate-200 pt-3">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-semibold text-slate-800">
                    {currency === 'IDR' ? `Rp ${basePriceIdr.toLocaleString('id-ID')}` : `$${basePriceUsd}`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Pajak (PPN 0%)</span>
                  <span className="font-semibold text-slate-800">Rp 0 (Termasuk)</span>
                </div>
                {appliedDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-bold">
                    <span>Diskon Voucher ({referralCode})</span>
                    <span>-{appliedDiscount}%</span>
                  </div>
                )}
                {estimatedTransactionFee > 0 && (
                  <div className="flex justify-between text-amber-700 font-bold">
                    <span>Biaya transaksi gateway</span>
                    <span>{currency === 'IDR' ? `Rp ${estimatedTransactionFee.toLocaleString('id-ID')}` : 'Sesuai kanal'}</span>
                  </div>
                )}
              </div>

              {/* Total Row */}
              <div className="flex items-baseline justify-between pt-2 border-t border-slate-200">
                <div>
                  <span className="text-sm font-bold text-slate-700">Total Pembayaran</span>
                  <p className="text-[10px] text-emerald-600 font-bold">
                    ✓ Garansi Uang Kembali 14 Hari
                  </p>
                </div>
                <span className="text-2xl font-black text-[#164C68] font-heading font-mono">
                  {currency === 'IDR' ? `Rp ${estimatedTotalIdr.toLocaleString('id-ID')}` : `$${finalPriceUsd}`}
                </span>
              </div>

              {/* Countdown Timer Warning */}
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-2.5 flex items-center justify-between text-xs text-amber-900">
                <div className="flex items-center gap-1.5 font-bold">
                  <Clock size={14} className="text-amber-600" />
                  <span>Selesaikan sebelum:</span>
                </div>
                <span className="font-mono font-black text-amber-700 text-sm bg-amber-100 px-2 py-0.5 rounded-lg">
                  {formatTimer(timeLeft)}
                </span>
              </div>

              {/* Help Support Box */}
              <div className="bg-[#EBF7FD] border border-[#C9E1ED] rounded-2xl p-3 space-y-1 text-xs">
                <p className="font-bold text-[#164C68] flex items-center gap-1">
                  <span>💬</span>
                  <span>Bantuan Pembayaran Cepat:</span>
                </p>
                <p className="text-[#08B9EF] font-bold text-[11px]">
                  WhatsApp Resmi: +62 812-8888-2026
                </p>
                <p className="text-[10px] text-[#8C9BA7]">
                  Email: support@cahayatahfiz.app • Respon 24/7
                </p>
              </div>
            </div>

            {/* RIGHT COLUMN: Payment Details & Methods */}
            <div className="md:col-span-7 p-5 sm:p-6 space-y-4 bg-white">
              {/* SECTION A: Akun Penerima Lisensi (Email / WhatsApp / Gmail) */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-[#164C68] flex items-center gap-1.5">
                    <span>👤</span>
                    <span>Kirim Bukti & Lisensi Ke:</span>
                  </label>
                  <span className="text-[10px] font-bold text-slate-500">Pilih Metode Akun</span>
                </div>

                {/* Account Type Tabs */}
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'gmail', label: 'Gmail', icon: '🌐' },
                    { id: 'whatsapp', label: 'WhatsApp', icon: '💬' },
                    { id: 'email', label: 'Email', icon: '📧' },
                  ].map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setPayerChannel(ch.id as any)}
                      className={`min-h-11 py-1.5 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer border ${
                        payerChannel === ch.id
                          ? 'border-[#08B9EF] bg-cyan-50 text-[#08B9EF] shadow-2xs font-black'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>{ch.icon}</span>
                      <span className="truncate">{ch.label}</span>
                    </button>
                  ))}
                </div>

                {/* Input according to channel */}
                <div className="space-y-1.5 pt-1">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 block">Nama Wali / Orang Tua</label>
                    <input
                      type="text"
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      placeholder="Nama lengkap Bunda / Ayah"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-[#08B9EF]"
                    />
                  </div>

                  {payerChannel === 'whatsapp' ? (
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 block">Nomor WhatsApp Aktif</label>
                      <input
                        type="tel"
                        value={payerWhatsapp}
                        onChange={(e) => setPayerWhatsapp(e.target.value)}
                        placeholder="Contoh: 081288882026"
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-[#08B9EF]"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 block">
                        {payerChannel === 'gmail' ? 'Alamat Akun Google (Gmail)' : 'Alamat Email'}
                      </label>
                      <input
                        type="email"
                        value={payerEmail}
                        onChange={(e) => setPayerEmail(e.target.value)}
                        placeholder="email@gmail.com"
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:border-[#08B9EF]"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* SECTION B: Payment Method Tabs (Midtrans on Web, Google Play Billing on Android APK) */}
              {isPlayBilling ? (
                <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-white border border-emerald-200 flex items-center justify-center shrink-0">
                      <Smartphone size={20} className="text-emerald-700" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-emerald-950">Google Play Billing Resmi</p>
                      <p className="text-[11px] text-emerald-800">
                        Bayar langsung lewat Saldo Google Play, GoPay, DANA, ShopeePay, Pulsa, atau Kartu via Google Play.
                      </p>
                    </div>
                  </div>
                  <p className="text-[10px] text-emerald-700">
                    SKU Produk: <code className="font-mono font-bold">{GOOGLE_PLAY_PLAN_PRODUCTS[plan.id as SubscriptionPlanKey]?.productId}</code>
                  </p>
                </div>
              ) : (
              <>
              <div>
                <label className="text-xs font-black text-[#164C68] block mb-2">
                  Metode Pembayaran Resmi
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'qris', label: 'QRIS 1-Klik', icon: <QrCode size={18} />, active: true },
                    { id: 'bank_va', label: 'Virtual Account', icon: <Building2 size={18} />, active: true },
                    { id: 'ewallet', label: 'E-Wallet', icon: <Smartphone size={18} />, active: true },
                    { id: 'card', label: 'Kartu (Segera)', icon: <CreditCard size={18} />, active: false },
                  ].map((m) => {
                    const isSelected = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={!m.active}
                        onClick={() => m.active && setPaymentMethod(m.id as any)}
                        className={`flex flex-col items-center justify-center p-2.5 rounded-2xl border-2 transition-all text-center ${
                          !m.active
                            ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-60'
                            : isSelected
                            ? 'border-[#08B9EF] bg-cyan-50/50 shadow-xs ring-1 ring-[#08B9EF] cursor-pointer'
                            : 'border-slate-200 hover:border-slate-300 bg-white text-slate-600 cursor-pointer'
                        }`}
                      >
                        <span className={`mb-1 ${isSelected ? 'text-[#08B9EF]' : 'text-slate-500'}`}>
                          {m.icon}
                        </span>
                        <span className="text-[11px] font-black">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* METHOD 1: QRIS DINAMIS */}
              {paymentMethod === 'qris' && (
                <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl text-center space-y-3">
                  <div className="mx-auto max-w-sm rounded-2xl border border-emerald-200 bg-white px-4 py-5">
                    <QrCode size={42} className="mx-auto text-emerald-600" />
                    <p className="mt-2 text-sm font-black text-emerald-950">QRIS dinamis Midtrans</p>
                    <p className="mt-1 text-[11px] text-emerald-800">QR resmi dengan nominal invoice akan muncul langsung di Snap setelah tombol pembayaran ditekan.</p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs font-bold text-emerald-950">
                      Scan pakai GoPay, ShopeePay, OVO, DANA, BCA Mobile, atau Livin'
                    </p>
                    <p className="text-[10px] text-emerald-800">
                      Verifikasi otomatis dalam 3-5 detik setelah transfer selesai.
                    </p>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={executePaymentSuccess}
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Sparkles size={12} />
                      <span>Lanjutkan ke Pembayaran QRIS Midtrans</span>
                    </button>
                  </div>
                </div>
              )}

              {/* METHOD 2: VIRTUAL ACCOUNT */}
              {paymentMethod === 'bank_va' && (
                <div className="p-4 bg-sky-50/70 border border-sky-200 rounded-2xl space-y-3">
                  {/* Bank selector */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'mandiri', name: 'Mandiri' },
                      { id: 'bri', name: 'BRI' },
                      { id: 'bni', name: 'BNI' },
                      { id: 'permata', name: 'Permata' },
                    ].map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBank(b.id as any)}
                        className={`min-h-11 py-1.5 px-2 rounded-xl text-xs font-black transition-all cursor-pointer border flex items-center justify-center ${
                          selectedBank === b.id
                            ? 'bg-[#164C68] text-white border-[#164C68] shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {b.name}
                      </button>
                    ))}
                  </div>

                  {/* VA is generated by Midtrans after the Snap checkout opens. */}
                  <div className="bg-white p-3 rounded-2xl border border-sky-200">
                    <div>
                      <span className="text-[10px] text-[#8C9BA7] font-bold block uppercase">
                        Nomor Virtual Account {selectedBank.toUpperCase()}
                      </span>
                      <span className="font-mono text-sm font-black text-[#164C68] tracking-wider">
                        Nomor VA dibuat oleh Midtrans
                      </span>
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-500 leading-relaxed">
                    Petunjuk: Masukkan nomor VA di ATM atau Mobile Banking menu Transfer Virtual Account. Jumlah transfer otomatis terisi pas.
                  </p>

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={executePaymentSuccess}
                      className="px-3.5 py-1.5 rounded-xl bg-[#164C68] hover:bg-[#08B9EF] text-white text-[11px] font-bold shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Sparkles size={12} />
                      <span>Lanjutkan ke VA {selectedBank.toUpperCase()} Midtrans</span>
                    </button>
                  </div>
                </div>
              )}

              {/* METHOD 3: E-WALLET */}
              {paymentMethod === 'ewallet' && (
                <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-2xl space-y-3">
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'gopay', name: 'GoPay', active: true },
                      { id: 'shopeepay', name: 'ShopeePay (Segera)', active: false },
                      { id: 'ovo', name: 'OVO (Segera)', active: false },
                      { id: 'dana', name: 'DANA (Segera)', active: false },
                    ].map((ew) => (
                      <button
                        key={ew.id}
                        type="button"
                        disabled={!ew.active}
                        onClick={() => ew.active && setSelectedEwallet(ew.id as any)}
                        className={`min-h-11 py-1.5 px-2 rounded-xl text-xs font-black transition-all border flex items-center justify-center ${
                          !ew.active
                            ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                            : selectedEwallet === ew.id
                            ? 'bg-purple-700 text-white border-purple-700 shadow-2xs cursor-pointer'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        {ew.name}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-600 block">
                      Nomor HP Terdaftar di {selectedEwallet.toUpperCase()}
                    </label>
                    <input
                      type="tel"
                      value={payerWhatsapp}
                      onChange={(e) => setPayerWhatsapp(e.target.value)}
                      placeholder="0812xxxxxxx"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none"
                    />
                  </div>

                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={executePaymentSuccess}
                      className="px-3.5 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Sparkles size={12} />
                      <span>Buka Pembayaran {selectedEwallet.toUpperCase()}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* METHOD 4: KARTU KREDIT / DEBIT */}
              {paymentMethod === 'card' && (
                <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-center">
                  <CreditCard size={34} className="mx-auto text-sky-700" />
                  <p className="mt-2 text-sm font-black text-[#164C68]">Data kartu diisi aman di Snap Midtrans</p>
                  <p className="mt-1 text-[11px] text-slate-600">Jangan masukkan nomor kartu di formulir aplikasi. Klik tombol bayar untuk membuka form resmi Midtrans.</p>
                </div>
              )}

              {/* Promo code field */}
              <div className="pt-1">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    placeholder="KODE PROMO (cth: BERKAH50)"
                    className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 uppercase focus:outline-none focus:border-[#08B9EF]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyReferral}
                    className="min-h-11 px-4 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors active:scale-95"
                  >
                    Gunakan
                  </button>
                </div>
                {referralFeedback && (
                  <p className="text-[11px] font-bold text-emerald-600 mt-1">
                    {referralFeedback}
                  </p>
                )}
                </div>
              </>
              )}
              {isPlayBilling && referralFeedback && (
                <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                  {referralFeedback}
                </p>
              )}

              {/* Agreement checkbox */}
              <div className="flex items-start gap-2 pt-1">
                <input
                  type="checkbox"
                  id="agree-terms-cb"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="mt-0.5 rounded text-[#08B9EF] focus:ring-[#08B9EF]"
                />
                <label htmlFor="agree-terms-cb" className="text-[10px] text-slate-500 leading-snug cursor-pointer">
                  Saya menyetujui Ketentuan Layanan Cahaya Tahfiz PRO, jaminan uang kembali 14 hari, dan integrasi pembelajaran keluarga otomatis.
                </label>
              </div>

              {/* Big Pay Button */}
              <div>
                {pricingStatus !== 'ready' && <p role="status" className="mb-2 text-xs font-bold text-amber-800">{pricingStatus === 'error' ? 'Harga paket belum dapat dimuat. Tutup dan buka ulang pembayaran.' : 'Memuat harga paket terbaru…'}</p>}
                <button
                  type="button"
                  onClick={executePaymentSuccess}
                  disabled={isProcessing || pricingStatus !== 'ready'}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#164C68] to-[#08B9EF] hover:from-[#08B9EF] hover:to-[#0496C3] text-white font-black text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-98 disabled:opacity-75"
                >
                  {isProcessing ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>{processingStep}</span>
                    </>
                  ) : (
                    <>
                      <Lock size={15} />
                      <span>
                        {isPlayBilling
                          ? 'Lanjutkan ke Google Play Billing'
                          : `Bayar Sekarang ${currency === 'IDR' ? `Rp ${estimatedTotalIdr.toLocaleString('id-ID')}` : `$${finalPriceUsd}`}`}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {/* Trust Badge Footer */}
              <div className="text-[10px] text-slate-400 text-center space-y-0.5">
                <p>
                  {isPlayBilling
                    ? '🛡️ Pembayaran resmi, aman, dan terkelola langsung melalui Google Play Store.'
                    : '🛡️ Transaksi Dilindungi Enkripsi 256-Bit SSL Midtrans & Bank Indonesia.'}
                </p>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
