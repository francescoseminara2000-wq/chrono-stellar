import { Request, Response } from 'express';
import { OrderService } from '../services/OrderService';
import { PushService } from '../services/PushService';
import { prisma } from '../lib/prisma';

export class OrderController {
    private orderService: OrderService;
    private pushService: PushService;

    constructor() {
        this.orderService = new OrderService();
        this.pushService = new PushService();
    }

    async create(req: Request, res: Response) {
        try {
            const settings = await prisma.storeSettings.findFirst();
            if (settings?.showcaseMode) {
                return res.status(403).json({
                    error: 'Il negozio è attualmente in modalità vetrina. Gli acquisti sono temporaneamente sospesi.'
                });
            }

            const { userId, items, paymentMethod, deliveryMethod, shippingAddress, deliveryNotes, customerName, customerEmail, shippingCost, customerPhone, latitude, longitude, scheduledDate, scheduledTime, registerUser, street, civic, city, zipCode, useWallet, couponCode } = req.body;

            // Validate minimal guest info
            if (!userId && (!customerName || !customerEmail)) {
                return res.status(400).json({ error: 'Customer name and email are required for guest checkout' });
            }

            const order = await this.orderService.createOrder(
                items,
                paymentMethod,
                { method: deliveryMethod, address: shippingAddress, notes: deliveryNotes, shippingCost, latitude, longitude, scheduledDate, scheduledTime },
                { userId, name: customerName, email: customerEmail, phone: customerPhone, registerUser, street, civic, city, zipCode, useWallet, couponCode }
            );

            // Create admin notification
            try {
                const message = `L'ordine #${order.id} è stato inviato da ${customerName || 'un cliente'}.`;
                await prisma.notification.create({
                    data: {
                        type: 'NEW_ORDER',
                        title: 'Nuovo Ordine Ricevuto',
                        message,
                    }
                });

                // Invia Push agli admin
                await this.pushService.sendToAdmins('Nuovo Ordine Ricevuto', message, `/admin/orders?id=${order.id}`);
            } catch (notifyError) {
                console.error('Failed to create notification:', notifyError);
            }

            res.status(201).json(order);
        } catch (error: any) {
            console.error('Error creating order:', error);
            res.status(400).json({ error: error.message });
        }
    }
    async list(req: Request, res: Response) {
        try {
            const orders = await prisma.order.findMany({
                include: {
                    user: true,
                    items: {
                        include: {
                            product: true
                        }
                    }
                },
                orderBy: { createdAt: 'desc' }
            });
            res.json(orders);
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    }
    async listMyOrders(req: Request, res: Response) {
        try {
            // @ts-ignore - user is added by auth middleware
            const userId = req.user?.userId;
            if (!userId) {
                return res.status(401).json({ error: 'Unauthorized' });
            }

            const orders = await this.orderService.getUserOrders(userId);
            res.json(orders);
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    }

    async cancel(req: Request, res: Response) {
        try {
            // @ts-ignore
            const userId = req.user?.userId;
            const orderId = parseInt(req.params.id);

            if (!userId) return res.status(401).json({ error: 'Unauthorized' });
            if (isNaN(orderId)) return res.status(400).json({ error: 'Invalid order ID' });

            await this.orderService.cancelOrder(orderId, userId);
            res.json({ message: 'Order cancelled successfully' });
        } catch (error: any) {
            res.status(400).json({ error: error.message });
        }
    }

    async delete(req: Request, res: Response) {
        try {
            const id = parseInt(req.params.id);
            if (isNaN(id)) {
                return res.status(400).json({ error: 'Invalid order ID' });
            }

            // Delete order items, transactions and then the order itself in a transaction
            await prisma.$transaction(async (tx) => {
                await tx.orderItem.deleteMany({ where: { orderId: id } });
                await tx.transaction.deleteMany({ where: { orderId: id } });
                await tx.order.delete({ where: { id } });
            });

            res.json({ message: 'Order deleted successfully' });
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    }

    async bulkDelete(req: Request, res: Response) {
        try {
            const { ids } = req.body; // Expecting { ids: number[] }
            if (!Array.isArray(ids) || ids.length === 0) {
                return res.status(400).json({ error: 'IDs array is required' });
            }

            await prisma.$transaction(async (tx) => {
                await tx.orderItem.deleteMany({ where: { orderId: { in: ids.map(Number) } } });
                await tx.transaction.deleteMany({ where: { orderId: { in: ids.map(Number) } } });
                await tx.order.deleteMany({ where: { id: { in: ids.map(Number) } } });
            });

            res.json({ message: `Deleted ${ids.length} orders` });
        } catch (error: any) {
            res.status(500).json({ error: error.message });
        }
    }

    async getPublicApprovalDetails(req: Request, res: Response) {
        try {
            const id = parseInt(req.params.id);
            const token = req.query.token as string;

            if (isNaN(id)) {
                return res.status(400).json({ error: 'ID ordine non valido' });
            }

            const order: any = await prisma.order.findUnique({
                where: { id },
                include: {
                    items: {
                        include: {
                            product: true
                        }
                    }
                }
            });

            if (!order) {
                return res.status(404).json({ error: 'Ordine non trovato' });
            }

            if (order.approvalToken && token) {
                if (String(order.approvalToken).trim() !== String(token).trim()) {
                    return res.status(403).json({ error: 'Token di autorizzazione non valido' });
                }
            }

            const storeSettings: any = await prisma.storeSettings.findFirst();

            const estTotal = order.estimatedTotal || 1;
            const finalTotal = order.finalTotal || estTotal;
            const diffPercent = Number((((finalTotal - estTotal) / estTotal) * 100).toFixed(1));

            res.json({
                order: {
                    id: order.id,
                    customerName: order.customerName,
                    customerEmail: order.customerEmail,
                    customerPhone: order.customerPhone,
                    status: order.status,
                    paymentMethod: order.paymentMethod,
                    deliveryMethod: order.deliveryMethod,
                    shippingAddress: order.shippingAddress,
                    deliveryNotes: order.deliveryNotes,
                    scheduledDate: order.scheduledDate,
                    scheduledTime: order.scheduledTime,
                    estimatedTotal: order.estimatedTotal,
                    finalTotal: order.finalTotal,
                    shippingCost: order.shippingCost,
                    discountAmount: order.discountAmount,
                    walletAmountUsed: order.walletAmountUsed,
                    approvalStatus: order.approvalStatus || 'NONE',
                    approvalToken: order.approvalToken,
                    customerApprovedAt: order.customerApprovedAt,
                    createdAt: order.createdAt,
                    items: order.items
                },
                diffPercent,
                tolerancePercent: storeSettings?.weighingTolerancePercent ?? 10,
                storeInfo: {
                    siteName: storeSettings?.siteName || 'Ortofrutta Butti',
                    logoUrl: storeSettings?.logoUrl,
                    contactPhone: storeSettings?.contactPhone,
                    contactEmail: storeSettings?.contactEmail,
                    contactAddress: storeSettings?.contactAddress,
                    openingHours: storeSettings?.openingHours
                }
            });
        } catch (error: any) {
            console.error('Error in getPublicApprovalDetails:', error);
            res.status(500).json({ error: error.message });
        }
    }

    async processCustomerApproval(req: Request, res: Response) {
        try {
            const id = parseInt(req.params.id);
            const { action, token } = req.body; // action: 'ACCEPT' | 'REJECT'

            if (isNaN(id)) {
                return res.status(400).json({ error: 'ID ordine non valido' });
            }

            const order: any = await prisma.order.findUnique({
                where: { id }
            });

            if (!order) {
                return res.status(404).json({ error: 'Ordine non trovato' });
            }

            if (order.approvalToken && token) {
                if (String(order.approvalToken).trim() !== String(token).trim()) {
                    return res.status(403).json({ error: 'Token di autorizzazione non valido' });
                }
            }

            const { RevolutPaymentStrategy } = require('../infrastructure/payment/RevolutStrategy');
            const revolutStrategy = new RevolutPaymentStrategy();

            if (action === 'ACCEPT') {
                const updated = await prisma.order.update({
                    where: { id },
                    data: {
                        approvalStatus: 'CUSTOMER_APPROVED',
                        customerApprovedAt: new Date()
                    } as any
                });

                // Esegui la cattura definitiva del pagamento Revolut se presente
                try {
                    await revolutStrategy.capture(id, order.finalTotal || order.estimatedTotal);
                } catch (payErr) {
                    console.error('[OrderController] Revolut capture error:', payErr);
                }

                // Notify admin via Notification
                try {
                    await prisma.notification.create({
                        data: {
                            type: 'APPROVAL_ACCEPTED',
                            title: `Pesatura Approvata per Ordine #${id}`,
                            message: `Il cliente ${order.customerName || ''} ha accettato la variazione di pesatura dell'ordine #${id}.`
                        }
                    });
                } catch (e) {
                    console.error('Notification creation failed:', e);
                }

                // Emit real-time SSE listener event for admin dashboard
                try {
                    const { orderEventBus } = require('../services/OrderEventBus');
                    orderEventBus.emit('order:approval_changed', updated);
                } catch (e) {
                    console.error('Failed to emit order:approval_changed:', e);
                }

                return res.json({ message: 'Pesatura approvata con successo!', approvalStatus: 'CUSTOMER_APPROVED', order: updated });
            } else if (action === 'REJECT') {
                // Sblocca l'intero importo sulla carta Revolut ed annulla l'ordine
                try {
                    await revolutStrategy.cancel(id);
                } catch (payErr) {
                    console.error('[OrderController] Revolut pre-auth release error:', payErr);
                }

                const updated = await prisma.order.update({
                    where: { id },
                    data: {
                        status: 'CANCELLED',
                        approvalStatus: 'CUSTOMER_REJECTED'
                    } as any
                });

                // Invia notifica WhatsApp di conferma annullamento e sblocco fondi
                const customerPhone = order.customerPhone || order.user?.phone;
                if (customerPhone) {
                    try {
                        const { WhatsAppService } = require('../services/WhatsAppService');
                        const waService = WhatsAppService.getInstance();
                        const cancelMsg = `Ciao ${order.customerName || 'Cliente'}, come da te richiesto l'ordine #${id} è stato annullato. ❌\n\nL'importo pre-autorizzato sulla tua carta è stato completamente sbloccato senza alcun addebito.\n\nPer qualsiasi informazione siamo a tua disposizione!`;
                        await waService.sendMessage(customerPhone, cancelMsg);
                    } catch (waErr) {
                        console.error('[OrderController] Failed to send cancellation WhatsApp:', waErr);
                    }
                }

                try {
                    await prisma.notification.create({
                        data: {
                            type: 'APPROVAL_REJECTED',
                            title: `Ordine #${id} Annullato dal Cliente (Fondi Sbloccati)`,
                            message: `Il cliente ${order.customerName || ''} ha rifiutato la pesatura dell'ordine #${id}. L'ordine è stato annullato e la pre-autorizzazione sulla carta è stata sbloccata.`
                        }
                    });
                } catch (e) {
                    console.error('Notification creation failed:', e);
                }

                // Emit real-time SSE listener event for admin dashboard
                try {
                    const { orderEventBus } = require('../services/OrderEventBus');
                    orderEventBus.emit('order:approval_changed', updated);
                } catch (e) {
                    console.error('Failed to emit order:approval_changed:', e);
                }

                return res.json({ message: 'Ordine annullato con successo. I fondi autorizzati sulla tua carta sono stati completamente sbloccati.', approvalStatus: 'CUSTOMER_REJECTED', order: updated });
            } else {
                return res.status(400).json({ error: 'Azione non valida' });
            }
        } catch (error: any) {
            console.error('Error in processCustomerApproval:', error);
            res.status(500).json({ error: error.message });
        }
    }
}
