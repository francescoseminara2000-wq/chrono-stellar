import React, { useState, useEffect } from 'react';
import { useCartStore } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import { useAppState } from '../store/useAppState';
import { Truck, Store, Eye, LogIn, User, ShoppingBag, Scale, AlertTriangle, X as XIcon, Clock, CreditCard, CheckCircle2, Tag, Package, Sparkles, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useToastStore } from '../store/useToastStore';

import { sanitizeImageUrl } from '../utils/imageUrl';
import { SearchableSelect } from '../components/admin/SearchableSelect';
import { motion } from 'framer-motion';
import { AppleLoader } from '../components/ui/AppleLoader';

interface CheckoutFormData {
    name: string;
    email: string;
    phone: string;
    street: string;
    civic: string;
    city: string;
    zip: string;
    notes: string;
    latitude?: number;
    longitude?: number;
}

export const Checkout = () => {
    const { items, getEstimatedTotal, clearCart, updateQuantity, removeItem } = useCartStore();
    const { user, token } = useAuthStore();
    const { settings } = useAppState();
    const addToast = useToastStore((state) => state.addToast);

    // Persisted states from localStorage

    const [deliveryMethod, setDeliveryMethod] = useState<'PICKUP' | 'DELIVERY'>(() => {
        const saved = localStorage.getItem('checkout_deliveryMethod');
        return (saved === 'PICKUP' || saved === 'DELIVERY') ? saved : 'PICKUP';
    });

    const [formData, setFormData] = useState<CheckoutFormData>(() => {
        const saved = localStorage.getItem('checkout_formData');
        if (saved) {
            try { return JSON.parse(saved); } catch {}
        }
        return {
            name: '',
            email: '',
            phone: '+39 ',
            street: '',
            civic: '',
            city: '',
            zip: '',
            notes: '',
            latitude: undefined,
            longitude: undefined
        };
    });

    const [selectedDate, setSelectedDate] = useState<string>(() => {
        return localStorage.getItem('checkout_selectedDate') || '';
    });

    const [selectedTimeSlot, setSelectedTimeSlot] = useState<string>(() => {
        return localStorage.getItem('checkout_selectedTimeSlot') || '09:00 - 11:00';
    });

    const [registerUser, setRegisterUser] = useState<boolean>(() => {
        const saved = localStorage.getItem('checkout_registerUser');
        return saved === 'true';
    });

    const [changeAddress, setChangeAddress] = useState<boolean>(() => {
        const saved = localStorage.getItem('checkout_changeAddress');
        return saved === 'true';
    });

    const [paymentMethod, setPaymentMethod] = useState<'COD' | 'REVOLUT'>(() => {
        const saved = localStorage.getItem('checkout_paymentMethod');
        return (saved as any) || 'COD';
    });

    const [revolutCheckoutUrl, setRevolutCheckoutUrl] = useState<string | null>(null);
    const [lastOrderId, setLastOrderId] = useState<number | null>(null);
    const [simulatedSuccess, setSimulatedSuccess] = useState(false);
    const [showRevolutModal, setShowRevolutModal] = useState(false);
    const [isPayingRevolut, setIsPayingRevolut] = useState(false);

    const [deliveryZones, setDeliveryZones] = useState<any[]>([]);
    const [shippingCost, setShippingCost] = useState(0);
    const [submitted, setSubmitted] = useState(false);
    const [submittedSummary, setSubmittedSummary] = useState<{
        orderId?: number;
        deliveryMethod: 'PICKUP' | 'DELIVERY';
        address: string;
        date: string;
        timeSlot?: string;
        total: number;
        itemsCount: number;
        customerName: string;
        customerPhone: string;
        paymentMethod: string;
    } | null>(null);
    const [availableDates, setAvailableDates] = useState<Array<{ date: string; label: string }>>([]);

    // Save states to localStorage

    useEffect(() => {
        localStorage.setItem('checkout_paymentMethod', paymentMethod);
    }, [paymentMethod]);

    useEffect(() => {
        localStorage.setItem('checkout_deliveryMethod', deliveryMethod);
    }, [deliveryMethod]);

    useEffect(() => {
        localStorage.setItem('checkout_formData', JSON.stringify(formData));
    }, [formData]);

    useEffect(() => {
        localStorage.setItem('checkout_selectedDate', selectedDate);
    }, [selectedDate]);

    useEffect(() => {
        localStorage.setItem('checkout_selectedTimeSlot', selectedTimeSlot);
    }, [selectedTimeSlot]);

    useEffect(() => {
        localStorage.setItem('checkout_registerUser', registerUser.toString());
    }, [registerUser]);

    useEffect(() => {
        localStorage.setItem('checkout_changeAddress', changeAddress.toString());
    }, [changeAddress]);

    // Fetch available dates based on delivery method and selected city
    useEffect(() => {
        if (deliveryMethod === 'DELIVERY' && !formData.city) {
            setAvailableDates([]);
            setSelectedDate('');
            return;
        }

        const query = deliveryMethod === 'DELIVERY'
            ? `?method=DELIVERY&city=${encodeURIComponent(formData.city)}`
            : `?method=PICKUP`;

        fetch(`/api/logistics/available-dates${query}`)
            .then(res => {
                if (!res.ok) throw new Error();
                return res.json();
            })
            .then((dates: Array<{ date: string; label: string }>) => {
                setAvailableDates(dates);
                // Pre-select first date if current selection is empty or not in the list
                if (dates.length > 0) {
                    const isSelectedValid = dates.some(d => d.date === selectedDate);
                    if (!selectedDate || !isSelectedValid) {
                        setSelectedDate(dates[0].date);
                    }
                } else {
                    setSelectedDate('');
                }
            })
            .catch(err => {
                console.error('Error fetching available dates:', err);
                setAvailableDates([]);
                setSelectedDate('');
            });
    }, [deliveryMethod, formData.city]);

    // Fetch Delivery Zones
    useEffect(() => {
        fetch(`/api/delivery-zones`)
            .then(res => res.json())
            .then(data => setDeliveryZones(data))
            .catch(console.error);
    }, []);

    // Auto-fill form data when user logs in (only if draft is empty)
    useEffect(() => {
        if (user) {
            setFormData(prev => {
                const hasDraft = prev.name || prev.phone !== '+39 ';
                if (hasDraft) return prev;
                return {
                    ...prev,
                    name: user.name || '',
                    email: user.email || '',
                    phone: user.phone || '',
                    street: user.street || '',
                    civic: user.civic || '',
                    city: user.city || '',
                    zip: user.zipCode || '',
                    latitude: user.latitude || undefined,
                    longitude: user.longitude || undefined
                };
            });

            // Set shipping cost if city is populated
            if (user.city) {
                const zone = deliveryZones.find(z => z.city === user.city);
                if (zone) {
                    setShippingCost(zone.shippingCost);
                }
            }
        }
    }, [user, deliveryZones]);

    // Sync address fields with user profile if not overriding
    useEffect(() => {
        if (user && !changeAddress) {
            setFormData(prev => ({
                ...prev,
                street: user.street || '',
                civic: user.civic || '',
                city: user.city || '',
                zip: user.zipCode || '',
                latitude: user.latitude || undefined,
                longitude: user.longitude || undefined
            }));
        }
    }, [user, changeAddress]);

    // Automatically enable override if profile address is missing
    useEffect(() => {
        if (user && (!user.street || !user.city)) {
            setChangeAddress(true);
        }
    }, [user]);

    // Handle City Selection
    const handleCityChange = (selectedCity: string) => {
        const zone = deliveryZones.find(z => z.city === selectedCity);
        if (zone) {
            setFormData(prev => ({
                ...prev,
                city: zone.city,
                zip: zone.zipCode
            }));
            setShippingCost(zone.shippingCost);
        } else {
            setFormData(prev => ({ ...prev, city: selectedCity }));
            setShippingCost(0);
        }
    };

    // Reset shipping cost if Pickup
    useEffect(() => {
        if (deliveryMethod === 'PICKUP') {
            setShippingCost(0);
        } else {
            const zone = deliveryZones.find(z => z.city === formData.city);
            if (zone) setShippingCost(zone.shippingCost);
        }
    }, [deliveryMethod, formData.city, deliveryZones]);

    const [useWallet, setUseWallet] = useState<boolean>(true);
    const [couponInput, setCouponInput] = useState('');
    const [appliedCoupon, setAppliedCoupon] = useState<any>(null);
    const [couponDiscount, setCouponDiscount] = useState<number>(0);
    const [couponLoading, setCouponLoading] = useState(false);
    const [couponError, setCouponError] = useState<string | null>(null);

    const itemsSubtotal = getEstimatedTotal();
    const discountAmount = appliedCoupon ? couponDiscount : 0;
    const subtotalAfterCoupon = Math.max(0, itemsSubtotal - discountAmount);
    const rawTotal = subtotalAfterCoupon + shippingCost;
    const userWallet = user?.walletBalance || 0;
    const walletDeduction = (user && useWallet && userWallet > 0) ? Math.min(userWallet, rawTotal) : 0;
    const total = Math.max(0, rawTotal - walletDeduction);
    const isEstimated = items.some(i => i.isVariableWeight);

    const handleApplyCoupon = async () => {
        const cleanCode = couponInput.trim().toUpperCase();
        if (!cleanCode) return;
        setCouponLoading(true);
        setCouponError(null);
        try {
            const res = await fetch('/api/coupons/validate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: JSON.stringify({
                    code: cleanCode,
                    cartSubtotal: itemsSubtotal,
                    customerEmail: user?.email || formData.email
                })
            });

            const data = await res.json();
            if (res.ok && data.valid) {
                setAppliedCoupon(data.coupon);
                setCouponDiscount(data.discountAmount);
                setCouponInput('');
                addToast(`Codice sconto ${data.coupon.code} applicato (-${data.formattedDiscount})!`, 'success');
            } else {
                setCouponError(data.error || 'Codice sconto non valido.');
                addToast(data.error || 'Codice sconto non valido.', 'error');
            }
        } catch (err) {
            setCouponError('Errore durante la verifica del codice.');
        } finally {
            setCouponLoading(false);
        }
    };

    const handleRemoveCoupon = () => {
        setAppliedCoupon(null);
        setCouponDiscount(0);
        setCouponError(null);
        addToast('Codice sconto rimosso.', 'info');
    };

    // Stock issues found: { id, name, requested, available, unitType }
    const [stockIssues, setStockIssues] = useState<Array<{
        id: number; name: string;
        requested: number; available: number; unitType: string;
    }>>([]);
    const [showStockModal, setShowStockModal] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [validationError, setValidationError] = useState('');

    const checkStock = async (): Promise<boolean> => {
        try {
            const res = await fetch(`/api/products`);
            const available: any[] = await res.json();
            const issues: typeof stockIssues = [];

            for (const item of items) {
                const stock = available.find(p => p.id === item.id);
                if (!stock) {
                    issues.push({ id: item.id, name: item.name, requested: item.quantity, available: 0, unitType: item.unitType });
                } else if (!stock.allowBackorder && item.quantity > stock.stockQuantity) {
                    issues.push({ id: item.id, name: item.name, requested: item.quantity, available: stock.stockQuantity, unitType: item.unitType });
                }
            }
            setStockIssues(issues);
            return issues.length === 0;
        } catch {
            return true;
        }
    };

    const handleAutoFix = () => {
        for (const issue of stockIssues) {
            if (issue.available <= 0) {
                removeItem(issue.id);
            } else {
                updateQuantity(issue.id, issue.available);
            }
        }
        setStockIssues([]);
        setShowStockModal(false);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setValidationError('');

        if (deliveryMethod === 'DELIVERY') {
            if (!formData.city) {
                setValidationError('Seleziona il comune di consegna.');
                return;
            }
            if (!formData.street.trim()) {
                setValidationError('Inserisci la via o piazza per la consegna.');
                return;
            }
        }
        if (!selectedDate) {
            setValidationError('Seleziona la data per la consegna o il ritiro.');
            return;
        }
        if (!formData.name.trim()) {
            setValidationError('Inserisci il tuo nome e cognome.');
            return;
        }
        if (!user && !formData.email.trim()) {
            setValidationError('Inserisci il tuo indirizzo email.');
            return;
        }
        if (!formData.phone.trim() || formData.phone.trim() === '+39') {
            setValidationError('Inserisci il tuo numero di telefono per i messaggi WhatsApp.');
            return;
        }

        setIsSubmitting(true);

        const isValid = await checkStock();
        if (!isValid) {
            setIsSubmitting(false);
            setShowStockModal(true);
            return;
        }

        const orderData = {
            userId: user?.id || null,
            customerName: user?.name || formData.name,
            customerEmail: user?.email || formData.email,
            items: items.map(i => ({ id: i.id, quantity: i.quantity, orderedUnit: i.unitType })),
            paymentMethod: paymentMethod,
            deliveryMethod,
            shippingAddress: deliveryMethod === 'DELIVERY'
                ? `${formData.street}, ${formData.civic} - ${formData.zip} ${formData.city}`
                : 'PICKUP',
            deliveryNotes: formData.notes,
            shippingCost: shippingCost,
            customerPhone: user?.phone || formData.phone,
            latitude: formData.latitude,
            longitude: formData.longitude,
            scheduledDate: selectedDate || null,
            scheduledTime: selectedTimeSlot || null,
            registerUser: !user && registerUser,
            street: formData.street,
            civic: formData.civic,
            city: formData.city,
            zipCode: formData.zip,
            useWallet: Boolean(useWallet && walletDeduction > 0),
            couponCode: appliedCoupon ? appliedCoupon.code : undefined
        };

        try {
            const res = await fetch(`/api/orders`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(orderData)
            });

            if (res.ok) {
                const createdOrder = await res.json();
                if (createdOrder?.id) {
                    setLastOrderId(createdOrder.id);
                }
                const revolutUrl = createdOrder?.transaction?.metadata?.checkoutUrl;
                if (revolutUrl) {
                    setRevolutCheckoutUrl(revolutUrl);
                }

                // Salva lo snapshot dell'ordine per la schermata di conferma potenziata
                setSubmittedSummary({
                    orderId: createdOrder?.id,
                    deliveryMethod,
                    address: deliveryMethod === 'DELIVERY'
                        ? `${formData.street}, ${formData.civic} - ${formData.zip} ${formData.city}`
                        : 'Via don Giovanni Minzoni, 9 - Sirone (LC)',
                    date: selectedDate,
                    timeSlot: selectedTimeSlot,
                    total: total,
                    itemsCount: items.length,
                    customerName: user?.name || formData.name,
                    customerPhone: user?.phone || formData.phone,
                    paymentMethod: paymentMethod,
                });

                // Attesa di 3.2s per consentire al video della mela di completare il ciclo con ritmo armonico
                await new Promise(resolve => setTimeout(resolve, 3200));
                setIsSubmitting(false);
                setSubmitted(true);
                clearCart();
                // Clear localStorage drafts
                localStorage.removeItem('checkout_step');
                localStorage.removeItem('checkout_deliveryMethod');
                localStorage.removeItem('checkout_formData');
                localStorage.removeItem('checkout_selectedDate');
                localStorage.removeItem('checkout_selectedTimeSlot');
                localStorage.removeItem('checkout_registerUser');
                localStorage.removeItem('checkout_changeAddress');
                setRegisterUser(false);
                setChangeAddress(false);
            } else {
                setIsSubmitting(false);
                const errData = await res.json().catch(() => ({}));
                alert(errData.error || 'Errore durante l\'ordine');
            }
        } catch (err) {
            setIsSubmitting(false);
            console.error(err);
            alert('Errore di connessione');
        }
    };

    if (isSubmitting) {
        return (
            <div className="min-h-screen bg-nature-50 flex items-center justify-center p-4">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-white p-8 sm:p-10 rounded-3xl shadow-xl max-w-md w-full text-center flex flex-col items-center border border-gray-100"
                >
                    <AppleLoader 
                        size="xl" 
                        text="Invio dell'ordine..." 
                        subtext="Stiamo verificando la disponibilità e registrando la tua spesa fresca" 
                    />
                </motion.div>
            </div>
        );
    }

    if (submitted) {
        const orderIdDisplay = submittedSummary?.orderId || lastOrderId;
        const displayTotal = submittedSummary?.total !== undefined 
            ? ((submittedSummary.total) / 100).toFixed(2)
            : ((getEstimatedTotal() / 100) + shippingCost).toFixed(2);

        return (
            <div className="min-h-screen bg-gradient-to-br from-nature-50 via-gray-50 to-emerald-50/40 py-10 sm:py-16 px-4 flex items-center justify-center">
                <motion.div 
                    initial={{ opacity: 0, y: 20, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                    className="max-w-2xl w-full bg-white/95 backdrop-blur-md rounded-3xl shadow-xl border border-emerald-100/90 overflow-hidden"
                >
                    {/* Header di Successo Celebrativo */}
                    <div className="relative p-6 sm:p-8 text-center bg-gradient-to-b from-emerald-50/90 via-white to-transparent border-b border-emerald-100/60 overflow-hidden">
                        {/* Glow decorativo */}
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-80 h-36 bg-emerald-400/15 rounded-full blur-3xl pointer-events-none" />

                        <motion.div 
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ type: "spring", stiffness: 400, damping: 20, delay: 0.1 }}
                            className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-4 shadow-inner border-4 border-white"
                        >
                            <CheckCircle2 size={46} className="stroke-[2.5]" />
                        </motion.div>

                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/80 text-emerald-850 text-xs font-black uppercase tracking-wider mb-2">
                            <Sparkles size={13} className="text-emerald-700" /> Ordine Ricevuto con Successo
                        </div>

                        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
                            Grazie per il tuo ordine!
                        </h1>

                        <p className="text-gray-500 text-xs sm:text-sm font-medium mt-1.5 max-w-md mx-auto leading-relaxed">
                            Abbiamo preso in carico la tua spesa. I nostri operatori selezioneranno i migliori prodotti freschi di giornata.
                        </p>

                        {orderIdDisplay && (
                            <div className="mt-4 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gray-100/90 border border-gray-200 text-xs font-black text-gray-800 shadow-2xs">
                                <span>Codice Ordine:</span>
                                <span className="font-mono text-emerald-700 font-bold">#{orderIdDisplay}</span>
                            </div>
                        )}
                    </div>

                    <div className="p-6 sm:p-8 space-y-6">
                        {/* Revolut Pay Integration se attiva */}
                        {revolutCheckoutUrl && (
                            simulatedSuccess ? (
                                <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-2 animate-in fade-in duration-300">
                                    <div className="font-extrabold text-emerald-800 text-sm flex items-center justify-center gap-2">
                                        <CheckCircle2 size={18} className="text-emerald-600" /> Pagamento Ricevuto con Successo!
                                    </div>
                                    <p className="text-xs text-emerald-700 font-medium">
                                        La transazione Revolut Pay è stata verificata e l'ordine è in preparazione.
                                    </p>
                                </div>
                            ) : (
                                <div className="p-5 bg-emerald-50/80 border border-emerald-200 rounded-2xl space-y-3 text-left">
                                    <div className="font-extrabold text-nature-900 text-sm flex items-center gap-2">
                                        <CreditCard size={18} className="text-nature-600" /> Completa il Pagamento Online
                                    </div>
                                    <p className="text-xs text-gray-600 leading-relaxed">
                                        Clicca sul pulsante sottostante per aprire la finestra di pagamento sicuro **Revolut Pay**:
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setShowRevolutModal(true)}
                                        className="inline-flex items-center justify-center gap-2 bg-emerald-800 hover:bg-emerald-700 text-white px-6 py-3.5 rounded-xl font-extrabold text-sm shadow-md transition-all w-full cursor-pointer active:scale-[0.98]"
                                    >
                                        💳 Apri Finestra di Pagamento Revolut
                                    </button>
                                </div>
                            )
                        )}

                        {/* Card Dettagli Riepilogo Consegna / Ritiro */}
                        <div className="bg-slate-50/90 rounded-2xl p-5 border border-gray-200/70 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-200/70">
                                <div className="flex items-center gap-3">
                                    {deliveryMethod === 'DELIVERY' ? (
                                        <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 shadow-2xs">
                                            <Truck size={20} />
                                        </div>
                                    ) : (
                                        <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 shadow-2xs">
                                            <Store size={20} />
                                        </div>
                                    )}
                                    <div>
                                        <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block">
                                            Modalità Scelta
                                        </span>
                                        <p className="text-sm font-black text-gray-900">
                                            {deliveryMethod === 'DELIVERY' ? 'Consegna a Domicilio' : 'Ritiro in Negozio (Sirone)'}
                                        </p>
                                    </div>
                                </div>

                                <div className="sm:text-right bg-white sm:bg-transparent p-2.5 sm:p-0 rounded-xl border sm:border-0 border-gray-100">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block">
                                        Data Prevista
                                    </span>
                                    <span className="text-sm font-black text-emerald-800 flex items-center sm:justify-end gap-1.5">
                                        <Clock size={13} className="text-emerald-600 shrink-0" />
                                        {submittedSummary?.date || selectedDate || 'In preparazione'}
                                    </span>
                                </div>
                            </div>

                            {/* Dettagli Indirizzo & Fascia */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                                <div>
                                    <span className="font-bold text-gray-400 block mb-0.5 text-[11px]">Destinazione:</span>
                                    <p className="font-extrabold text-gray-800 flex items-start gap-1.5">
                                        <MapPin size={14} className="text-emerald-700 shrink-0 mt-0.5" />
                                        <span>{submittedSummary?.address || (deliveryMethod === 'DELIVERY' ? `${formData.street}, ${formData.civic} - ${formData.city}` : 'Via don Giovanni Minzoni, 9 - Sirone (LC)')}</span>
                                    </p>
                                </div>

                                <div>
                                    <span className="font-bold text-gray-400 block mb-0.5 text-[11px]">Fascia Oraria Consegna:</span>
                                    <p className="font-extrabold text-gray-800 flex items-center gap-1.5">
                                        <Clock size={14} className="text-emerald-700 shrink-0" />
                                        <span>{submittedSummary?.timeSlot || selectedTimeSlot || 'Mattina'}</span>
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Cosa succede adesso (Timeline 3 step rassicurante) */}
                        <div className="space-y-3">
                            <h4 className="text-xs font-black uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                                <Sparkles size={14} className="text-emerald-600" /> Cosa succede adesso?
                            </h4>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="p-3.5 bg-emerald-50/50 rounded-2xl border border-emerald-100 space-y-1.5">
                                    <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black text-xs shadow-2xs">1</div>
                                    <h5 className="font-black text-xs text-gray-900">Conferma Spesa</h5>
                                    <p className="text-[11px] text-gray-500 leading-snug">Riceverai un riepilogo su WhatsApp ed email con i dettagli.</p>
                                </div>
                                <div className="p-3.5 bg-emerald-50/50 rounded-2xl border border-emerald-100 space-y-1.5">
                                    <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black text-xs shadow-2xs">2</div>
                                    <h5 className="font-black text-xs text-gray-900">Selezione & Pesatura</h5>
                                    <p className="text-[11px] text-gray-500 leading-snug">Raccogliamo e pesiamo i prodotti freschi per calcolare il totale esatto.</p>
                                </div>
                                <div className="p-3.5 bg-emerald-50/50 rounded-2xl border border-emerald-100 space-y-1.5">
                                    <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black text-xs shadow-2xs">3</div>
                                    <h5 className="font-black text-xs text-gray-900">Consegna o Ritiro</h5>
                                    <p className="text-[11px] text-gray-500 leading-snug">Ti avvisiamo non appena la spesa è in partenza per la consegna.</p>
                                </div>
                            </div>
                        </div>

                        {/* Pulsanti Azione Primari */}
                        <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
                            <Link 
                                to="/orders" 
                                className="w-full sm:flex-1 py-3.5 px-6 rounded-2xl bg-emerald-800 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer"
                            >
                                <Package size={17} /> I Miei Ordini
                            </Link>

                            <Link 
                                to="/shop" 
                                className="w-full sm:flex-1 py-3.5 px-6 rounded-2xl bg-white hover:bg-gray-50 active:scale-[0.99] text-gray-800 font-extrabold text-sm flex items-center justify-center gap-2 border border-gray-200 transition-all cursor-pointer shadow-xs"
                            >
                                <ShoppingBag size={17} className="text-emerald-700" /> Torna allo Shop
                            </Link>
                        </div>
                    </div>
                </motion.div>

                {/* Revolut Pay Popup Modal Overlay */}
                {showRevolutModal && (
                    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
                        <div className="bg-white max-w-md w-full rounded-3xl shadow-2xl overflow-hidden border border-nature-100 animate-in zoom-in-95 duration-200">
                            {/* Modal Header */}
                            <div className="bg-nature-900 text-white p-5 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-2xl bg-emerald-500 text-nature-950 font-black text-sm flex items-center justify-center shadow-md">R</div>
                                    <div>
                                        <h3 className="font-extrabold text-sm text-white leading-tight">Revolut Pay Checkout</h3>
                                        <p className="text-[10px] text-nature-300">Ortofrutta Butti • Pagamento Sicuro SSL</p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowRevolutModal(false)}
                                    className="w-8 h-8 rounded-full bg-nature-800 hover:bg-nature-700 text-nature-200 flex items-center justify-center transition-colors cursor-pointer"
                                >
                                    <XIcon size={16} />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="p-6 space-y-5">
                                <div className="bg-nature-50/70 p-4 rounded-2xl border border-nature-200/70 flex items-center justify-between">
                                    <span className="text-xs font-bold text-gray-600">Importo Ordine</span>
                                    <span className="text-lg font-black text-nature-900">€ {displayTotal}</span>
                                </div>

                                <button
                                    type="button"
                                    disabled={isPayingRevolut}
                                    onClick={async () => {
                                        setIsPayingRevolut(true);
                                        await new Promise(r => setTimeout(r, 1200));
                                        if (lastOrderId) {
                                            await fetch('/api/revolut/simulate', {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ orderId: lastOrderId })
                                            });
                                            setSimulatedSuccess(true);
                                        }
                                        setIsPayingRevolut(false);
                                        setShowRevolutModal(false);
                                    }}
                                    className="w-full bg-emerald-800 hover:bg-emerald-700 text-white font-extrabold py-3.5 rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-50 active:scale-[0.98]"
                                >
                                    {isPayingRevolut ? (
                                        <>
                                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                            Conferma Pagamento in corso...
                                        </>
                                    ) : (
                                        <>
                                            🔒 Conferma e Paga Ordine
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    if (settings?.showcaseMode) {
        return (
            <div className="max-w-3xl mx-auto px-4 py-12 md:py-20">
                <div className="bg-white rounded-3xl p-8 md:p-12 shadow-sm border border-gray-100 text-center">
                    <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-5">
                        <Eye size={32} />
                    </div>
                    <h1 className="font-script text-3xl md:text-4xl text-nature-900 mb-3">Modalità Vetrina Attiva</h1>
                    <p className="text-gray-600 text-sm md:text-base mb-8">
                        Il checkout e gli acquisti sono temporaneamente sospesi. Puoi comunque continuare a consultare tutti i prodotti del negozio.
                    </p>
                    <Link
                        to="/shop"
                        className="inline-block bg-nature-900 text-white font-bold px-8 py-3.5 rounded-xl hover:bg-nature-800 transition-colors shadow-lg"
                    >
                        Torna al Catalogo
                    </Link>
                </div>
            </div>
        );
    }

    if (items.length === 0) {
        return (
            <div className="max-w-7xl mx-auto px-4 py-20 text-center">
                <h2 className="text-2xl font-bold text-gray-400">Il carrello è vuoto</h2>
                <a href="/shop" className="text-nature-600 underline mt-4 inline-block">Torna a fare la spesa</a>
            </div>
        );
    }

    return (
        <>
            <div className="bg-gradient-to-br from-nature-50 via-gray-50 to-emerald-50/30 min-h-screen py-6 md:py-12">
                <div className="max-w-7xl mx-auto px-4 sm:px-6">
                    {/* Header */}
                    <div className="text-center mb-8">
                        <span className="text-emerald-700 font-mono text-xs font-black uppercase tracking-widest block mb-1">Cassa Veloce</span>
                        <h1 className="text-3xl md:text-5xl font-black text-gray-900 tracking-tight">Checkout Ordine</h1>
                        <p className="text-gray-500 text-xs md:text-sm mt-1">Verifica i dati e conferma la spesa con un click</p>
                    </div>

                    <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
                        {/* Main Checkout Section (2 Columns width on Desktop) */}
                        <div className="lg:col-span-2 space-y-6">
                            
                            {/* SECTION 1: Metodo di Ricezione & Data/Fascia Oraria */}
                            <div className="bg-white p-5 md:p-7 rounded-3xl shadow-md border border-gray-100 space-y-5">
                                <h3 className="font-black text-lg md:text-xl text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-3">
                                    <Store size={22} className="text-emerald-600" /> 1. Metodo di Ricezione & Data
                                </h3>

                                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                                    <button
                                        type="button"
                                        onClick={() => setDeliveryMethod('PICKUP')}
                                        className={`p-4 md:p-5 rounded-2xl border-2 flex flex-col items-center gap-2 transition-all cursor-pointer ${
                                            deliveryMethod === 'PICKUP'
                                                ? 'border-emerald-600 bg-emerald-50/80 text-emerald-950 shadow-sm ring-2 ring-emerald-600/20 font-black'
                                                : 'border-gray-200 text-gray-600 hover:border-gray-300 bg-white'
                                        }`}
                                    >
                                        <Store className="w-8 h-8" />
                                        <span className="font-black text-sm md:text-base">Ritiro in Negozio</span>
                                        <span className="text-[10px] text-emerald-700 font-bold bg-emerald-100 px-2 py-0.5 rounded-md">GRATIS</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setDeliveryMethod('DELIVERY')}
                                        className={`p-4 md:p-5 rounded-2xl border-2 flex flex-col items-center gap-2 transition-all cursor-pointer ${
                                            deliveryMethod === 'DELIVERY'
                                                ? 'border-emerald-600 bg-emerald-50/80 text-emerald-950 shadow-sm ring-2 ring-emerald-600/20 font-black'
                                                : 'border-gray-200 text-gray-600 hover:border-gray-300 bg-white'
                                        }`}
                                    >
                                        <Truck className="w-8 h-8" />
                                        <span className="font-black text-sm md:text-base">Consegna a Domicilio</span>
                                        <span className="text-[10px] text-gray-500 font-bold">A casa tua</span>
                                    </button>
                                </div>

                                {/* Select City (If Delivery) */}
                                {deliveryMethod === 'DELIVERY' && (
                                    <div className="space-y-2 pt-2">
                                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">Comune di Consegna *</label>
                                        {user && !changeAddress ? (
                                            <div className="p-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-gray-900 font-bold flex items-center justify-between">
                                                <span>📍 {formData.city || 'Nessun comune registrato'}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setChangeAddress(true)}
                                                    className="text-xs text-emerald-700 font-black hover:underline cursor-pointer"
                                                >
                                                    Cambia
                                                </button>
                                            </div>
                                        ) : (
                                            <SearchableSelect
                                                options={[
                                                    { value: '', label: 'Seleziona Comune' },
                                                    ...deliveryZones.map(zone => ({
                                                        value: zone.city,
                                                        label: `${zone.city} (+€${(zone.shippingCost / 100).toFixed(2)})`
                                                    }))
                                                ]}
                                                value={formData.city}
                                                onChange={handleCityChange}
                                                placeholder="Seleziona Comune"
                                            />
                                        )}
                                    </div>
                                )}

                                {/* Date & Time Slot Selection */}
                                <div className="p-4 rounded-2xl bg-gray-50/80 border border-gray-100 space-y-4">
                                    <div>
                                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                            <Clock size={14} className="text-emerald-600" /> Data Richiesta per il {deliveryMethod === 'DELIVERY' ? 'Consegna' : 'Ritiro'} *
                                        </label>
                                        {availableDates.length === 0 ? (
                                            <p className="text-xs text-amber-700 font-bold bg-amber-50 p-3 rounded-xl">
                                                {deliveryMethod === 'DELIVERY' && !formData.city ? 'Seleziona un comune per vedere le date disponibili.' : 'Nessuna data disponibile.'}
                                            </p>
                                        ) : (
                                            <SearchableSelect
                                                options={availableDates.map(d => ({ value: d.date, label: d.label }))}
                                                value={selectedDate}
                                                onChange={setSelectedDate}
                                                placeholder="Seleziona Data"
                                            />
                                        )}
                                    </div>

                                    {selectedDate && availableDates.length > 0 && (
                                        <div className="pt-3 border-t border-gray-200/70 space-y-2">
                                            <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                                                <Clock size={14} className="text-emerald-600" /> Fascia Oraria *
                                            </label>
                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                                {(settings?.deliveryTimeSlots || '09:00 - 11:00, 11:00 - 13:00, 15:00 - 17:00, 17:00 - 19:00')
                                                    .split(',')
                                                    .map(s => s.trim())
                                                    .filter(Boolean)
                                                    .map(slot => (
                                                        <button
                                                            key={slot}
                                                            type="button"
                                                            onClick={() => setSelectedTimeSlot(slot)}
                                                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                                                                selectedTimeSlot === slot
                                                                    ? 'bg-emerald-800 text-white border-emerald-800 shadow-sm font-black'
                                                                    : 'bg-white text-gray-800 border-gray-200 hover:border-emerald-300 font-bold'
                                                            }`}
                                                        >
                                                            <span className="text-xs">{slot}</span>
                                                            <Clock size={12} className={selectedTimeSlot === slot ? 'text-emerald-300' : 'text-gray-400'} />
                                                        </button>
                                                    ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* SECTION 2: Dati Cliente & Indirizzo */}
                            <div className="bg-white p-5 md:p-7 rounded-3xl shadow-md border border-gray-100 space-y-4">
                                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                                    <h3 className="font-black text-lg md:text-xl text-gray-900 flex items-center gap-2">
                                        <User size={22} className="text-emerald-600" /> 2. Dati Cliente & Indirizzo
                                    </h3>
                                    {!user && (
                                        <Link to="/login" className="text-xs text-emerald-700 font-black flex items-center gap-1 hover:underline">
                                            <LogIn size={14} /> Accedi
                                        </Link>
                                    )}
                                </div>

                                {user && !changeAddress ? (
                                    <div className="bg-emerald-50/60 border border-emerald-200/80 p-4 rounded-2xl space-y-2">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <div className="w-8 h-8 rounded-full bg-emerald-600 text-white font-black text-xs flex items-center justify-center">
                                                    {user.name ? user.name[0].toUpperCase() : 'U'}
                                                </div>
                                                <div>
                                                    <span className="font-black text-gray-900 text-sm block">{user.name}</span>
                                                    <span className="text-xs text-gray-500">{user.email} • {user.phone || formData.phone}</span>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setChangeAddress(true)}
                                                className="text-xs bg-white text-emerald-800 border border-emerald-300 px-3 py-1.5 rounded-xl font-bold hover:bg-emerald-100 transition-all cursor-pointer"
                                            >
                                                Modifica Dati
                                            </button>
                                        </div>

                                        {deliveryMethod === 'DELIVERY' && (
                                            <div className="pt-2 border-t border-emerald-200/60 text-xs font-bold text-gray-700">
                                                <span>🏠 Indirizzo: </span>
                                                <span>{formData.street} {formData.civic}, {formData.zip} {formData.city}</span>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Nome e Cognome *</label>
                                                <input
                                                    required
                                                    type="text"
                                                    placeholder="Mario Rossi"
                                                    className="w-full p-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none text-sm font-bold text-gray-900"
                                                    value={formData.name}
                                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Cellulare / WhatsApp *</label>
                                                <input
                                                    required
                                                    type="tel"
                                                    placeholder="+39 340 0000000"
                                                    className="w-full p-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none text-sm font-bold text-gray-900"
                                                    value={formData.phone}
                                                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                                />
                                            </div>
                                        </div>

                                        {!user && (
                                            <div>
                                                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Indirizzo Email *</label>
                                                <input
                                                    required
                                                    type="email"
                                                    placeholder="mario@example.com"
                                                    className="w-full p-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none text-sm font-bold text-gray-900"
                                                    value={formData.email}
                                                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                                                />
                                            </div>
                                        )}

                                        {deliveryMethod === 'DELIVERY' && (
                                            <div className="grid grid-cols-3 gap-3">
                                                <div className="col-span-2">
                                                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Via / Piazza *</label>
                                                    <input
                                                        required
                                                        type="text"
                                                        placeholder="Via Roma"
                                                        className="w-full p-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none text-sm font-bold text-gray-900"
                                                        value={formData.street}
                                                        onChange={e => setFormData({ ...formData, street: e.target.value })}
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">Civico</label>
                                                    <input
                                                        type="text"
                                                        placeholder="15"
                                                        className="w-full p-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none text-sm font-bold text-gray-900"
                                                        value={formData.civic}
                                                        onChange={e => setFormData({ ...formData, civic: e.target.value })}
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* SECTION 3: Metodo di Pagamento & Note */}
                            <div className="bg-white p-5 md:p-7 rounded-3xl shadow-md border border-gray-100 space-y-4">
                                <h3 className="font-black text-lg md:text-xl text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-3">
                                    <CreditCard size={22} className="text-emerald-600" /> 3. Metodo di Pagamento
                                </h3>

                                {/* Wallet Credit Banner if user has balance */}
                                {user && userWallet > 0 && (
                                    <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200">
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3">
                                                <span className="text-2xl">💳</span>
                                                <div>
                                                    <div className="font-black text-sm text-emerald-950">
                                                        Saldo Account Disponibile: € {(userWallet / 100).toFixed(2)}
                                                    </div>
                                                    <div className="text-xs text-emerald-700">
                                                        {walletDeduction >= rawTotal
                                                            ? 'Il tuo saldo copre il 100% dell\'ordine! Nessun ulteriore pagamento richiesto.'
                                                            : `Verranno scalati € ${(walletDeduction / 100).toFixed(2)} dal tuo saldo. Residuo da pagare: € ${(total / 100).toFixed(2)}`}
                                                    </div>
                                                </div>
                                            </div>
                                            <label className="flex items-center gap-2 cursor-pointer bg-white px-3 py-1.5 rounded-xl border border-emerald-300 shadow-sm shrink-0">
                                                <input
                                                    type="checkbox"
                                                    checked={useWallet}
                                                    onChange={(e) => setUseWallet(e.target.checked)}
                                                    className="w-4 h-4 accent-emerald-600 rounded"
                                                />
                                                <span className="text-xs font-bold text-emerald-900">Usa Saldo</span>
                                            </label>
                                        </div>
                                    </div>
                                )}

                                {total === 0 && walletDeduction > 0 ? (
                                    <div className="p-4 rounded-2xl bg-emerald-100/70 border border-emerald-300 text-emerald-900 text-sm font-bold flex items-center gap-2">
                                        <span>🎉</span>
                                        <span>Questo ordine verrà interamente saldato con il saldo del tuo conto.</span>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setPaymentMethod('COD')}
                                        className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-3 ${
                                            paymentMethod === 'COD'
                                                ? 'border-emerald-600 bg-emerald-50/80 text-emerald-950 shadow-sm ring-2 ring-emerald-600/20 font-black'
                                                : 'border-gray-200 bg-white hover:border-gray-300'
                                        }`}
                                    >
                                        <span className="text-2xl">💵</span>
                                        <div>
                                            <div className="font-black text-sm">Contanti / POS</div>
                                            <div className="text-[11px] text-gray-500">Alla consegna o al ritiro bancario</div>
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setPaymentMethod('REVOLUT')}
                                        className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer flex items-center gap-3 ${
                                            paymentMethod === 'REVOLUT'
                                                ? 'border-indigo-600 bg-indigo-50/80 text-indigo-950 shadow-sm ring-2 ring-indigo-600/20 font-black'
                                                : 'border-gray-200 bg-white hover:border-gray-300'
                                        }`}
                                    >
                                        <span className="text-2xl">💳</span>
                                        <div>
                                            <div className="font-black text-sm">Revolut Pay / Carta</div>
                                            <div className="text-[11px] text-gray-500">Pagamento digitale sicuro online</div>
                                        </div>
                                    </button>
                                </div>
                                )}

                                <div className="pt-2">
                                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">Note aggiuntive (Opzionale)</label>
                                    <textarea
                                        placeholder="Note di consegna, citofono o istruzioni speciali per il corriere..."
                                        rows={2}
                                        className="w-full p-3 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none text-xs sm:text-sm font-bold text-gray-900"
                                        value={formData.notes}
                                        onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                    />
                                </div>
                                <div className="pt-3">
                                    <button
                                        type="submit"
                                        disabled={isSubmitting}
                                        className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black rounded-2xl shadow-xl shadow-emerald-600/20 text-base md:text-lg tracking-wide transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2"
                                    >
                                        {isSubmitting ? 'Invio Ordine in corso...' : `🛒 Conferma e Invia Ordine • € ${(total / 100).toFixed(2)}`}
                                    </button>
                                </div>

                                {validationError && (
                                    <div className="p-4 bg-red-50 text-red-700 text-xs sm:text-sm font-bold rounded-2xl border border-red-200 flex items-center gap-2 animate-in fade-in duration-200">
                                        <AlertTriangle size={18} className="shrink-0" />
                                        <span>{validationError}</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Order Sidebar Summary (Sticky 1 Column on Desktop) */}
                        <div className="lg:col-span-1">
                                <div className="bg-white p-6 rounded-3xl shadow-xl border border-gray-100 sticky top-24 space-y-6">
                                    <h3 className="font-black text-xl text-gray-900 pb-3 border-b border-gray-100 flex items-center gap-2">
                                        <ShoppingBag size={20} className="text-emerald-600" /> Il tuo Ordine ({items.length})
                                    </h3>

                                    <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                                {items.map(item => (
                                    <div key={item.id} className="flex gap-4 items-center p-1.5 rounded-xl">
                                        {/* Image */}
                                        <div className="w-14 h-14 rounded-xl bg-gray-50 overflow-hidden flex-shrink-0 border border-gray-100 flex items-center justify-center">
                                            {item.imageUrl ? (
                                                <img src={sanitizeImageUrl(item.imageUrl)} alt={item.name} className="w-full h-full object-cover" />
                                            ) : (
                                                <ShoppingBag size={20} className="text-gray-300" />
                                            )}
                                        </div>

                                        {/* Details */}
                                        <div className="flex-1 min-w-0">
                                            <h4 className="font-bold text-nature-900 line-clamp-1 text-sm">{item.name}</h4>
                                            <p className="text-xs text-gray-500 mt-0.5">
                                                {item.quantity} {item.unitType === 'PZ' ? 'pz' : item.unitType}
                                                {item.isVariableWeight && item.unitType === 'PZ' ? ` (circa ${(item.quantity * item.stepAmount).toFixed(1)} kg)` : ''} x € {(item.priceCents / 100).toFixed(2)}
                                            </p>
                                        </div>

                                        {/* Total Price */}
                                        <div className="font-bold text-nature-900 text-sm whitespace-nowrap">
                                            € {((item.priceCents * item.quantity * ((item.isVariableWeight && item.unitType === 'PZ') ? item.stepAmount : 1)) / 100).toFixed(2)}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Coupon Input Box */}
                            <div className="pt-4 border-t border-gray-100">
                                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                                    <Tag size={14} className="text-emerald-600" /> Hai un codice sconto?
                                </label>
                                {appliedCoupon ? (
                                    <div className="flex items-center justify-between p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono font-black text-xs text-emerald-900 bg-white px-2 py-0.5 rounded-lg border border-emerald-200">
                                                {appliedCoupon.code}
                                            </span>
                                            <span className="text-xs font-bold text-emerald-700">
                                                - € {(discountAmount / 100).toFixed(2)}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleRemoveCoupon}
                                            className="text-gray-400 hover:text-red-500 p-1 cursor-pointer"
                                            title="Rimuovi codice"
                                        >
                                            <XIcon size={16} />
                                        </button>
                                    </div>
                                ) : (
                                    <div className="space-y-1">
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                placeholder="Inserisci codice..."
                                                value={couponInput}
                                                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        handleApplyCoupon();
                                                    }
                                                }}
                                                className="flex-1 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono font-bold uppercase focus:ring-2 focus:ring-emerald-500 focus:bg-white focus:outline-none"
                                            />
                                            <button
                                                type="button"
                                                disabled={couponLoading || !couponInput.trim()}
                                                onClick={handleApplyCoupon}
                                                className="px-4 py-2 bg-gray-900 hover:bg-black disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
                                            >
                                                {couponLoading ? 'Verifico...' : 'Applica'}
                                            </button>
                                        </div>
                                        {couponError && (
                                            <p className="text-[11px] text-red-600 font-medium pl-1">
                                                {couponError}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-3 pt-3 border-t border-gray-100">
                                <div className="flex justify-between text-gray-600 text-sm">
                                    <span>Subtotale</span>
                                    <span>€ {(itemsSubtotal / 100).toFixed(2)}</span>
                                </div>

                                {discountAmount > 0 && (
                                    <div className="flex justify-between text-emerald-600 font-bold text-sm bg-emerald-50 px-2 py-1 rounded-lg">
                                        <span>Sconto ({appliedCoupon?.code})</span>
                                        <span>- € {(discountAmount / 100).toFixed(2)}</span>
                                    </div>
                                )}

                                <div className="flex justify-between text-gray-600 text-sm">
                                    <span>Spedizione</span>
                                    <span className={shippingCost === 0 ? 'text-green-600 font-medium' : ''}>
                                        {shippingCost > 0 ? `€ ${(shippingCost / 100).toFixed(2)}` : 'Gratis'}
                                    </span>
                                </div>

                                {walletDeduction > 0 && (
                                    <div className="flex justify-between text-emerald-600 font-bold text-sm bg-emerald-50 px-2 py-1 rounded-lg">
                                        <span>Saldo Account Utilizzato</span>
                                        <span>- € {(walletDeduction / 100).toFixed(2)}</span>
                                    </div>
                                )}

                                <div className="flex justify-between font-bold text-2xl text-nature-900 pt-2">
                                    <span>Totale {walletDeduction > 0 ? 'da Pagare' : ''}</span>
                                    <span>€ {(total / 100).toFixed(2)}</span>
                                </div>

                                {isEstimated && (
                                    <div className="bg-yellow-50 text-yellow-800 text-xs p-3.5 rounded-xl border border-yellow-100 flex gap-2 items-start mt-3">
                                        <Scale size={14} className="mt-0.5 flex-shrink-0" />
                                        <span>Il prezzo finale potrebbe variare leggermente dopo la pesatura dei prodotti freschi.</span>
                                    </div>
                                )}

                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black rounded-2xl shadow-xl shadow-emerald-600/20 text-base transition-all active:scale-[0.98] cursor-pointer mt-4"
                                >
                                    {isSubmitting ? 'Invio Ordine...' : `Conferma Ordine • € ${(total / 100).toFixed(2)}`}
                                </button>

                            </div>
                        </div>
                    </div>
                </form>
            </div>
        </div>

            {/* Stock Warning Modal */}
            {showStockModal && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
                        {/* Header */}
                        <div className="bg-amber-50 px-6 pt-6 pb-4 flex items-start gap-4">
                            <div className="w-12 h-12 bg-amber-100 rounded-2xl flex items-center justify-center shrink-0">
                                <AlertTriangle size={24} className="text-amber-600" />
                            </div>
                            <div>
                                <h2 className="font-bold text-lg text-gray-900">Scorte insufficienti</h2>
                                <p className="text-sm text-gray-500 mt-0.5">
                                    Alcuni articoli nel carrello superano la disponibilità attuale. Vuoi correggere automaticamente le quantità?
                                </p>
                            </div>
                            <button onClick={() => setShowStockModal(false)} className="ml-auto text-gray-400 hover:text-gray-600 shrink-0">
                                <XIcon size={20} />
                            </button>
                        </div>

                        {/* Issue list */}
                        <div className="px-6 py-4 space-y-3 max-h-64 overflow-y-auto">
                            {stockIssues.map(issue => {
                                const unit = issue.unitType === 'KG' ? 'kg' : issue.unitType === 'PZ' ? 'pz' : 'conf';
                                return (
                                    <div key={issue.id} className="flex items-center gap-3 bg-red-50 rounded-2xl px-4 py-3">
                                        <div className="flex-1 min-w-0">
                                            <p className="font-bold text-gray-900 text-sm truncate">{issue.name}</p>
                                            <p className="text-xs text-gray-500 mt-0.5">
                                                Richiesti: <span className="font-bold text-red-600">{issue.requested} {unit}</span>
                                                {' → '}
                                                {issue.available > 0
                                                    ? <span className="font-bold text-green-600">ridotto a {issue.available} {unit}</span>
                                                    : <span className="font-bold text-red-600">rimosso (esaurito)</span>
                                                }
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Actions */}
                        <div className="px-6 pb-6 flex gap-3">
                            <button
                                onClick={() => setShowStockModal(false)}
                                className="flex-1 py-3 rounded-2xl font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors"
                            >
                                Annulla
                            </button>
                            <button
                                onClick={handleAutoFix}
                                className="flex-1 py-3 rounded-2xl font-bold text-white bg-nature-600 hover:bg-nature-700 shadow-lg shadow-nature-200 transition-all active:scale-95"
                            >
                                ✓ Correggi Carrello
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};
