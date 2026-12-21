import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../utils/supabaseClient';
import { printServiceTickets } from '../utils/printHelpers';
import { useInventory } from './InventoryContext';
import { useCustomers } from './CustomerContext';
import { useEvents } from './EventContext';
import { isDrinksOnlySale, isDrinksOnlyTable } from '../utils/orderClassification';

const OrderContext = createContext();

// eslint-disable-next-line react-refresh/only-export-components
export const useOrder = () => useContext(OrderContext);

export const OrderProvider = ({ children }) => {
    const { deductStockForOrder, incrementTicketNumber, restaurantInfo, updateLocalTicketNumber } = useInventory();
    const { recordSale } = useCustomers();
    const { reservations } = useEvents();
    const checkoutInProgress = React.useRef({});

    const stripItem = (item) => {
        if (!item) return item;
        // Solo conservamos lo estrictamente necesario para la comanda y el ticket
        // Eliminamos la propiedad 'image' que es la que ocupa el 99% del espacio
        const { 
            id, name, price, category, quantity, uniqueId, 
            selectedModifiers, isModified, itemStatus, startTime, 
            isInvitation, isTip, isNote, timestamp, subcategory,
            allergens, quantitySet // Algunos metadatos pequeños son aceptables
        } = item;
        return { 
            id, name, price, category, quantity, uniqueId, 
            selectedModifiers, isModified, itemStatus, startTime, 
            isInvitation, isTip, isNote, timestamp, subcategory,
            allergens, quantitySet
        };
    };

    // Helper for safe parsing
    const safeParse = (key, fallback) => {
        try {
            const saved = localStorage.getItem(key);
            if (!saved) return fallback;
            return JSON.parse(saved);
        } catch (e) {
            console.error(`Error parsing ${key}:`, e);
            return fallback;
        }
    };

    // Helper for safe storage (prevent QuotaExceededError crashes)
    const safeSetItem = (key, value) => {
        try {
            localStorage.setItem(key, value);
        } catch (e) {
            console.error(`Error saving ${key} to localStorage:`, e);
            if (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED') {
                // Modified message to be more concise and useful
                alert(`⚠️ MEMORIA LLENA EN EL NAVEGADOR ⚠️\n\nEl sistema tiene demasiados datos temporales guardados.\n\nSOLUCIÓN:\n1. Ve a Configuración.\n2. Pulsa en "Limpiar Temporales y Caché".\n3. Las comandas actuales NO se perderán.`);
            }
        }
    };

    // Active orders (Drafts) - Keep in localStorage for low latency/offline safety during rush
    const [tableOrders, setTableOrders] = useState(() => safeParse('manalu_table_orders', {}));

    const [tableBills, setTableBills] = useState(() => safeParse('manalu_table_bills', {}));
    const [tablePaidAmounts, setTablePaidAmounts] = useState(() => safeParse('manalu_table_paid_amounts', {}));

    // Audit and Deleted Bills Log (Recovery Trash Bin)
    const [deletedBillsLog, setDeletedBillsLog] = useState(() => safeParse('manalu_deleted_bills_log', []));
    const lastKitchenSendTimes = React.useRef({});

    // Active Orders/Tickets state
    const [tables, setTables] = useState(() => {
        const parsed = safeParse('manalu_tables', []);
        const currentOrders = safeParse('manalu_table_orders', {});
        const currentBills = safeParse('manalu_table_bills', {});
        
        // Purge all old static 'free' tables, keeping only occupied ones (active tickets)
        const activeTickets = parsed.filter(t => t.status !== 'free' || currentOrders[t.id] || currentBills[t.id]);
        safeSetItem('manalu_tables', JSON.stringify(activeTickets));
        return activeTickets;
    });

    // Cloud Synchronized States
    const [kitchenOrders, setKitchenOrders] = useState([]);
    const [salesHistory, setSalesHistory] = useState(() => {
        try {
            const saved = localStorage.getItem('manalu_sales_history_local');
            if (saved) {
                const parsed = JSON.parse(saved);
                return parsed.map(s => ({ ...s, date: new Date(s.date) }));
            }
        } catch (e) {
            console.error("Error loading local sales history:", e);
        }
        return [];
    });
    const [cashCloses, setCashCloses] = useState([]);
    const [serviceRequests, setServiceRequests] = useState([]);

    // Local Loader state
    const [isLoading, setLoadingState] = useState(false);
    const [activeQrAlert, setActiveQrAlert] = useState(null);
    const [syncStatus, setSyncStatus] = useState({
        sales: { count: 0, error: null },
        kitchen: { count: 0, error: null },
        closes: { count: 0, error: null },
        totalSales: 0,
        lastSync: null,
        isSyncing: false,
        progress: 0,
        totalSteps: 7
    });

    // --- OFFLINE / RESILIENT MODE STATES & LOGIC ---
    const [offlineSales, setOfflineSales] = useState(() => safeParse('manalu_pending_offline_sales', []));
    const [isSyncingOffline, setIsSyncingOffline] = useState(false);

    useEffect(() => {
        safeSetItem('manalu_pending_offline_sales', JSON.stringify(offlineSales));
    }, [offlineSales]);

    const syncOfflineSales = async () => {
        if (offlineSales.length === 0 || isSyncingOffline) return;
        setIsSyncingOffline(true);
        console.log(`[Offline Sync] Iniciando sincronización de ${offlineSales.length} ventas offline...`);
        
        let successCount = 0;
        const remainingSales = [...offlineSales];
        
        for (let i = 0; i < offlineSales.length; i++) {
            const sale = offlineSales[i];
            try {
                const saleRecord = {
                    total: sale.total,
                    payment_method: sale.payment_method,
                    items: sale.items,
                    table_id: sale.table_id,
                    ticket_number: sale.ticket_number,
                    customer_info: sale.customer_info,
                    card_tips: sale.card_tips || 0,
                    diners: sale.diners || 1,
                    created_at: sale.created_at || new Date().toISOString()
                };

                // Try uploading to Supabase
                let { data, error } = await supabase.from('sales').insert([saleRecord]).select();

                // If ticket number duplicate conflict
                if (error && error.message.includes('ticket_number') && (error.message.includes('duplicate') || error.message.includes('viola'))) {
                    console.log(`[Offline Sync] Conflicto de Ticket Nº ${sale.ticket_number} duplicado, resolviendo...`);
                    const freshTicketNumber = await incrementTicketNumber();
                    if (freshTicketNumber) {
                        saleRecord.ticket_number = freshTicketNumber;
                        const retry = await supabase.from('sales').insert([saleRecord]).select();
                        data = retry.data;
                        error = retry.error;
                    }
                }

                // If missing column fallback
                if (error && (error.message.includes('card_tips') || error.message.includes('customer_info') || error.message.includes('ticket_number') || error.message.includes('diners') || error.message.includes('column')) && (error.message.includes('does not exist') || error.message.includes('schema cache'))) {
                    const fallbackRecord = { ...saleRecord };
                    delete fallbackRecord.card_tips;
                    delete fallbackRecord.customer_info;
                    delete fallbackRecord.ticket_number;
                    delete fallbackRecord.diners;
                    const retryFallback = await supabase.from('sales').insert([fallbackRecord]).select();
                    data = retryFallback.data;
                    error = retryFallback.error;
                }

                if (error) {
                    console.error(`[Offline Sync] Error al subir venta offline:`, error);
                    break; // Stop sync list to keep order integrity
                }

                if (data && data.length > 0) {
                    successCount++;
                    // Remove by offline id
                    const index = remainingSales.findIndex(s => s.id === sale.id);
                    if (index !== -1) remainingSales.splice(index, 1);
                }
            } catch (err) {
                console.error(`[Offline Sync] Excepción al sincronizar venta:`, err);
                break;
            }
        }

        setOfflineSales(remainingSales);
        setIsSyncingOffline(false);

        if (successCount > 0) {
            console.log(`[Offline Sync] Sincronización exitosa: ${successCount} ventas subidas.`);
            alert(`Sincronización completada: Se han subido ${successCount} venta(s) pendiente(s) a la nube.`);
        }
    };

    // Auto-sync effect loop
    useEffect(() => {
        const handleOnline = () => {
            console.log("[Offline Sync] Red online detectada, iniciando sincronización...");
            syncOfflineSales();
        };
        window.addEventListener('online', handleOnline);
        
        const interval = setInterval(() => {
            if (navigator.onLine && offlineSales.length > 0 && !isSyncingOffline) {
                syncOfflineSales();
            }
        }, 45000);

        return () => {
            window.removeEventListener('online', handleOnline);
            clearInterval(interval);
        };
    }, [offlineSales, isSyncingOffline]);

    const syncWithCloud = async () => {
        if (syncStatus.isSyncing) return;
        setLoadingState(true);
        setSyncStatus(prev => ({ ...prev, isSyncing: true, progress: 0, totalSteps: 14 }));
        
        try {
            // 1. Fetch Sales in Chunks (Last 14 Days so two full weekends of services are always accessible)
            let allCloudSales = [];
            let syncError = null;

            for (let i = 0; i < 14; i++) {
                setSyncStatus(prev => ({ ...prev, progress: i + 1 }));
                
                const start = new Date();
                start.setDate(start.getDate() - i);
                start.setHours(0, 0, 0, 0);
                
                const end = new Date();
                end.setDate(end.getDate() - i + 1);
                end.setHours(0, 0, 0, 0);

                const { data: dayData, error: dayError } = await supabase
                    .from('sales')
                    .select('*')
                    .gte('created_at', start.toISOString())
                    .lt('created_at', end.toISOString())
                    .order('created_at', { ascending: false });

                if (dayError) {
                    console.error(`Error syncing day ${i}:`, dayError);
                    syncError = dayError.message;
                    // Don't break, try next day
                } else if (dayData && dayData.length > 0) {
                    const mapped = dayData.map(s => {
                        const parsedItems = typeof s.items === 'string'
                            ? (s.items.startsWith('[') ? JSON.parse(s.items) : [])
                            : (Array.isArray(s.items) ? s.items : []);
                        const tipFromItems = parsedItems
                            .filter(it => it && (it.isTip || it.id === 'tip-record'))
                            .reduce((sum, it) => sum + ((parseFloat(it.price) || 0) * (parseFloat(it.quantity) || 1)), 0);
                        const isDrinks = isDrinksOnlySale({ ...s, items: parsedItems });
                        const dinersVal = isDrinks ? 0 : (s.diners === 0 || s.diners === '0' ? 0 : (parseInt(s.diners) || 1));
                        return {
                            ...s,
                            date: new Date(s.created_at),
                            total: parseFloat(s.total || s.total_amount || 0),
                            items: parsedItems,
                            paymentMethod: s.payment_method || s.paymentMethod || 'Efectivo',
                            tableId: s.table_id || s.tableId,
                            card_tips: parseFloat(s.card_tips) || tipFromItems || 0,
                            diners: dinersVal,
                            isDrinksOnly: isDrinks,
                            orderType: isDrinks ? 'drinks' : 'dining'
                        };
                    });
                    allCloudSales = [...allCloudSales, ...mapped];
                }
            }

            // Sync result
            if (allCloudSales.length > 0) {
                setSalesHistory(prev => {
                    // Merge cloud with local, updating existing IDs and keeping offline/older local records
                    const cloudIds = new Set(allCloudSales.map(s => s.id));
                    const localOnly = prev.filter(s => !cloudIds.has(s.id));
                    const updated = [...allCloudSales, ...localOnly]
                        .sort((a, b) => new Date(b.date) - new Date(a.date))
                        .slice(0, 1500);
                    
                    // Persist to local storage
                    safeSetItem('manalu_sales_history_local', JSON.stringify(updated));
                    return updated;
                });
            }
            
            setSyncStatus(prev => ({ 
                ...prev, 
                sales: { count: allCloudSales.length, error: syncError }, 
                totalSales: allCloudSales.length,
                lastSync: new Date().toISOString()
            }));

            // 2. Fetch Kitchen Orders (Last 24 Hours only to avoid stale data)
            const twentyFourHoursAgo = new Date();
            twentyFourHoursAgo.setDate(twentyFourHoursAgo.getDate() - 1);

            const { data: kitchenData, error: kitchenError } = await supabase.from('kitchen_orders')
                .select('*')
                .or('status.eq.pending,status.eq.ready')
                .gte('created_at', twentyFourHoursAgo.toISOString())
                .order('created_at', { ascending: true });
            if (kitchenError) {
                setSyncStatus(prev => ({ ...prev, kitchen: { count: 0, error: kitchenError.message } }));
            } else if (kitchenData) {
                const mappedKitchen = kitchenData.map(o => ({
                    ...o,
                    items: typeof o.items === 'string' ? (o.items.startsWith('[') ? JSON.parse(o.items) : []) : (o.items || []),
                    timestamp: new Date(o.created_at),
                    table: o.table_name,
                    customer: typeof o.customer_info === 'string' ? (o.customer_info.startsWith('{') ? JSON.parse(o.customer_info) : null) : o.customer_info
                }));
                setKitchenOrders(mappedKitchen);
                setSyncStatus(prev => ({ ...prev, kitchen: { count: mappedKitchen.length, error: null } }));
            }

            // 3. Fetch Cash Closes
            const { data: closeData, error: closeError } = await supabase.from('cash_closes').select('*').order('created_at', { ascending: false }).limit(50);
            if (closeError) {
                setSyncStatus(prev => ({ ...prev, closes: { count: 0, error: closeError.message } }));
            } else if (closeData) {
                const mappedCloses = closeData.map(c => ({
                    ...c,
                    id: c.id,
                    date: new Date(c.created_at),
                    total: c.total_ventas,
                    salesCount: c.sales_count
                }));
                setCashCloses(mappedCloses);
                setSyncStatus(prev => ({ ...prev, closes: { count: mappedCloses.length, error: null } }));
            }

            // 4. Fetch Service Requests
            const { data: requestData } = await supabase.from('service_requests')
                .select('*')
                .eq('status', 'pending')
                .order('created_at', { ascending: false });
            if (requestData) {
                const validRequests = [];
                for (const req of requestData) {
                    if (req.type === 'new_order' && req.payload) {
                        try {
                            const cartItems = typeof req.payload === 'string' ? JSON.parse(req.payload) : req.payload;

                            // We update tableBills for the POS
                            setTableBills(prev => {
                                const currentBill = prev[req.table_id] || [];
                                const newBill = [...currentBill];
                                cartItems.forEach(newItem => {
                                    const cleanItem = stripItem(newItem);
                                    const existingInBill = newBill.find(b => b.id === cleanItem.id && !b.isModified && !cleanItem.isModified);
                                    if (existingInBill) {
                                        existingInBill.quantity += cleanItem.quantity;
                                    } else {
                                        newBill.push(cleanItem);
                                    }
                                });
                                return { ...prev, [req.table_id]: newBill };
                            });
                            // Mark table as occupied
                            setTables(prev => prev.map(t =>
                                String(t.id) === String(req.table_id)
                                    ? { ...t, status: 'occupied', lastActionAt: new Date().toISOString() }
                                    : t
                            ));

                            await supabase.from('service_requests').update({ status: 'cleared' }).eq('id', req.id).eq('status', 'pending');
                        } catch (err) {
                            console.error("Error processing auto-order payload:", err);
                            validRequests.push(req);
                        }
                    } else {
                        validRequests.push(req);
                    }
                }
                setServiceRequests(validRequests);
            }
            setSyncStatus(prev => ({ ...prev, lastSync: new Date().toISOString() }));
        } catch (err) {
            console.error("Error crítico de sincronización:", err);
        } finally {
            setLoadingState(false);
            setSyncStatus(prev => ({ ...prev, isSyncing: false }));
        }
    };

    useEffect(() => {
        syncWithCloud();

        // 5. Setup Cross-Tab Synchronization
        const handleStorageChange = (e) => {
            if (e.key === 'manalu_table_bills' && e.newValue) {
                try {
                    const nextBills = JSON.parse(e.newValue);
                    setTableBills(prev => {
                        if (JSON.stringify(prev) === JSON.stringify(nextBills)) return prev;
                        return nextBills;
                    });
                } catch (err) {
                    console.error("Error syncing tableBills from storage:", err);
                }
            }
            if (e.key === 'manalu_tables' && e.newValue) {
                try {
                    const nextTables = JSON.parse(e.newValue);
                    setTables(prev => {
                        if (JSON.stringify(prev) === JSON.stringify(nextTables)) return prev;
                        return nextTables;
                    });
                } catch (err) {
                    console.error("Error syncing tables from storage:", err);
                }
            }
        };

        window.addEventListener('storage', handleStorageChange);

        // Realtime subscriptions
        const kitchenSubscription = supabase
            .channel('kitchen-updates')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'kitchen_orders' }, () => {
                syncWithCloud();
            })
            .subscribe();

        const salesSubscription = supabase
            .channel('sales-updates')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'sales' }, (payload) => {
                const newSale = {
                    ...payload.new,
                    date: new Date(payload.new.created_at),
                    total: parseFloat(payload.new.total || payload.new.total_amount || 0),
                    items: typeof payload.new.items === 'string' ? (payload.new.items.startsWith('[') ? JSON.parse(payload.new.items) : []) : (payload.new.items || []),
                    paymentMethod: payload.new.payment_method || payload.new.paymentMethod || 'Efectivo',
                    tableId: payload.new.table_id || payload.new.tableId
                };
                setSalesHistory(prev => [newSale, ...prev]);
            })
            .subscribe();

        const serviceSubscription = supabase
            .channel('service-updates')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'service_requests' }, (payload) => {
                 syncWithCloud();
            })
            .subscribe();

        return () => {
            window.removeEventListener('storage', handleStorageChange);
            supabase.removeChannel(kitchenSubscription);
            supabase.removeChannel(salesSubscription);
            supabase.removeChannel(serviceSubscription);
        };
    }, []);

    // --- ONE-TIME CLEANUP FOR LOCALSTORAGE (REMOVE IMAGES FROM ORDERS) ---
    useEffect(() => {
        const cleanupOldOrders = () => {
            let modified = false;
            
            // Cleanup tableOrders
            const currentOrders = safeParse('manalu_table_orders', {});
            const newOrders = {};
            Object.keys(currentOrders).forEach(tableId => {
                newOrders[tableId] = currentOrders[tableId].map(item => {
                    if (item.image) {
                        modified = true;
                        return stripItem(item);
                    }
                    return item;
                });
            });
            if (modified) setTableOrders(newOrders);

            // Cleanup tableBills
            const currentBills = safeParse('manalu_table_bills', {});
            const newBills = {};
            let billsModified = false;
            Object.keys(currentBills).forEach(tableId => {
                newBills[tableId] = currentBills[tableId].map(item => {
                    if (item.image) {
                        billsModified = true;
                        return stripItem(item);
                    }
                    return item;
                });
            });
            if (billsModified) {
                setTableBills(newBills);
                modified = true;
            }

            if (modified) console.log("🧹 Mantenimiento de almacenamiento: Imágenes eliminadas de comandas activas.");
        };

        // Run after a short delay to ensure initial state is loaded
        const timer = setTimeout(cleanupOldOrders, 2000);
        return () => clearTimeout(timer);
    }, []);

    // --- AUTO-BACKUP SYSTEM ---
    useEffect(() => {
        const autoBackup = () => {
            const hasData = tables.length > 0 || Object.keys(tableOrders).length > 0 || Object.keys(tableBills).length > 0;
            if (!hasData) return;

            const snapshot = {
                tables,
                tableOrders,
                tableBills,
                timestamp: new Date().toISOString()
            };
            // Local snapshot (Level 1)
            safeSetItem('manalu_last_good_state', JSON.stringify(snapshot));
            
            // Cloud mirror (Level 2) - Every 3 minutes to kitchen_orders (completed, invisible to KDS)
            const lastCloudBackup = localStorage.getItem('manalu_last_cloud_backup');
            const now = new Date();
            if (!lastCloudBackup || (now - new Date(lastCloudBackup)) > 180000) {
                supabase.from('kitchen_orders').insert([{
                    table_name: 'AUTO_MIRROR_BACKUP',
                    items: JSON.stringify({ _is_system_snapshot: true, snapshot }),
                    status: 'completed'
                }]).then(() => {
                    localStorage.setItem('manalu_last_cloud_backup', now.toISOString());
                }).catch(() => {});
            }
        };

        const timer = setTimeout(autoBackup, 4000); // Wait 4s after any change to stabilize
        return () => clearTimeout(timer);
    }, [tables, tableOrders, tableBills]);

    // Persistence Effects for local-only state (Drafts)
    useEffect(() => {
        safeSetItem('manalu_tables', JSON.stringify(tables));
    }, [tables]);

    useEffect(() => {
        safeSetItem('manalu_table_orders', JSON.stringify(tableOrders));
    }, [tableOrders]);

    useEffect(() => {
        safeSetItem('manalu_table_bills', JSON.stringify(tableBills));
    }, [tableBills]);

    useEffect(() => {
        safeSetItem('manalu_table_paid_amounts', JSON.stringify(tablePaidAmounts));
    }, [tablePaidAmounts]);

    const getTablePendingBalance = (tableId) => {
        if (!tableId) return 0;
        const rawBill = (tableBills[tableId] || []).filter(i => i.id !== 'payment-credit' && i.category !== 'Pagos');
        const billTotal = rawBill.reduce((sum, item) => sum + (item.isInvitation ? 0 : (item.price * item.quantity)), 0);
        const paid = tablePaidAmounts[tableId] || 0;
        return Math.max(0, billTotal - paid);
    };

    const [currentTable, setCurrentTable] = useState(null);
    const [selectedCustomer, setSelectedCustomer] = useState(null);

    const order = currentTable ? (tableOrders[currentTable.id] || []) : [];
    const bill = currentTable ? (tableBills[currentTable.id] || []) : [];

    const selectTable = (table) => {
        setCurrentTable(table);
    };

    const addToOrder = (product) => {
        if (!currentTable) return;
        const tableId = currentTable.id;

        setTableOrders(prev => {
            const currentTableOrder = prev[tableId] || [];

            if (product.selectedModifiers && Object.keys(product.selectedModifiers).length > 0) {
                const newItem = {
                    ...product,
                    quantity: 1,
                    uniqueId: `${product.id}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                    isModified: true
                };
                return { ...prev, [tableId]: [...currentTableOrder, newItem] };
            }

            const cleanProduct = stripItem(product);
            
            // Modified merging logic: Only merge if ID AND PRICE are the same.
            // This prevents weighted products with different totals from collapsing.
            const existingItem = currentTableOrder.find(item => 
                item.id === cleanProduct.id && 
                Math.abs(item.price - cleanProduct.price) < 0.001 && // Compare with float safety
                !item.isModified && 
                !cleanProduct.isModified
            );

            let nextOrder;
            if (existingItem) {
                nextOrder = currentTableOrder.map(item =>
                    (item.id === cleanProduct.id && Math.abs(item.price - cleanProduct.price) < 0.001 && !item.isModified)
                        ? { ...item, quantity: item.quantity + 1 }
                        : item
                );
            } else {
                nextOrder = [...currentTableOrder, { ...cleanProduct, quantity: 1, uniqueId: `${cleanProduct.id}-${Date.now()}` }];
            }
            return { ...prev, [tableId]: nextOrder };
        });

        if (currentTable.status === 'free') {
            updateTableStatus(tableId, 'occupied');
        }
    };

    const removeFromOrder = (uniqueId) => {
        if (!currentTable) return;
        setTableOrders(prev => ({
            ...prev,
            [currentTable.id]: (prev[currentTable.id] || []).filter(item => item.uniqueId !== uniqueId)
        }));
    };

    const updateQuantity = (uniqueId, delta) => {
        if (!currentTable) return;
        setTableOrders(prev => {
            const currentOrder = (prev[currentTable.id] || []).map(item => {
                if (item.uniqueId === uniqueId) {
                    const newQuantity = Math.max(0, item.quantity + delta);
                    return { ...item, quantity: newQuantity };
                }
                return item;
            }).filter(item => item.quantity > 0);
            return { ...prev, [currentTable.id]: currentOrder };
        });
    };

    const clearOrder = () => {
        if (!currentTable) return;
        setTableOrders(prev => {
            const next = { ...prev };
            delete next[currentTable.id];
            return next;
        });
    };

    const updateTableStatus = (tableId, status) => {
        // En el nuevo sistema, si un ticket queda "libre", lo destruimos para limpiar pantalla
        if (status === 'free') {
            deleteTable(tableId);
        } else {
            const now = new Date().toISOString();
            setTables(prev => prev.map(t =>
                t.id === tableId
                    ? { ...t, status, lastActionAt: status === 'occupied' ? now : t.lastActionAt }
                    : t
            ));
            setCurrentTable(prev => {
                if (prev && prev.id === tableId) {
                    return { ...prev, status, lastActionAt: status === 'occupied' ? now : prev.lastActionAt };
                }
                return prev;
            });
        }
    };

    const sendToKitchen = async () => {
        if (!currentTable || order.length === 0) return;

        // Anti-duplicate protection: Ignore rapid re-sends within 2.5s for the same table
        const nowMs = Date.now();
        const lastSent = lastKitchenSendTimes.current[currentTable.id] || 0;
        if (nowMs - lastSent < 2500) {
            console.warn("sendToKitchen blocked: duplicate send prevented for table", currentTable.id);
            return;
        }
        lastKitchenSendTimes.current[currentTable.id] = nowMs;

        // Take a snapshot and clear order state immediately to prevent duplicate sends on network latency
        const orderSnapshot = [...order];
        const customerSnapshot = selectedCustomer;
        clearOrder();
        setSelectedCustomer(null);

        try {
            deductStockForOrder(orderSnapshot);
        } catch (e) {
            console.error("Error deducting stock:", e);
        }

        try {
            if (customerSnapshot) {
                recordSale(customerSnapshot.id, calculateOrderTotal(orderSnapshot), orderSnapshot);
            }
        } catch (e) {
            console.error("Error recording sale for customer:", e);
        }

        // Filter items for kitchen: exclude drinks and wines
        const kitchenItems = orderSnapshot
            .filter(item => item.category !== 'bebidas' && item.category !== 'vinos')
            .map(item => ({
                ...item,
                itemStatus: 'pending', // Individual item tracking
                startTime: new Date().toISOString()
            }));

        const safeTableName = currentTable.name || currentTable.id || 'Barra';

        if (kitchenItems.length > 0) {
            // Save to Supabase (KDS)
            try {
                const { data, error } = await supabase.from('kitchen_orders').insert([{
                    table_name: safeTableName,
                    items: JSON.stringify(kitchenItems),
                    customer_info: customerSnapshot ? JSON.stringify(customerSnapshot) : null,
                    status: 'pending'
                }]).select();

                if (!error && data) {
                    const newKo = {
                        ...data[0],
                        items: kitchenItems,
                        timestamp: new Date(data[0].created_at),
                        table: data[0].table_name,
                        customer: customerSnapshot
                    };
                    setKitchenOrders(prev => [...prev, newKo]);
                }
            } catch (err) {
                console.error("Error sending to kitchen:", err);
            }
        }

        try {
            // Always update bill (even if only drinks/wines)
            setTableBills(prev => {
                const currentBill = prev[currentTable.id] || [];
                const newBill = [...currentBill];
                orderSnapshot.forEach(newItem => {
                    const cleanItem = stripItem(newItem);
                    const existingInBill = newBill.find(b => b.id === cleanItem.id && !b.isModified && !cleanItem.isModified);
                    if (existingInBill) {
                        existingInBill.quantity += cleanItem.quantity;
                    } else {
                        newBill.push(cleanItem);
                    }
                });
                return { ...prev, [currentTable.id]: newBill };
            });
        } catch (e) {
            console.error("Error updating table bills:", e);
        }

        // Update table activity
        setTables(prev => prev.map(t =>
            t.id === currentTable.id
                ? { ...t, lastActionAt: new Date().toISOString() }
                : t
        ));
    };

    const closeTable = async (tableId, paymentMethod = 'Efectivo', discountPercent = 0, isInvitation = false, customerData = null, tips = 0) => {
        if (checkoutInProgress.current[tableId]) {
            console.warn("Mesa ya en proceso de cobro:", tableId);
            return null;
        }
        try {
            const rawBill = tableBills[tableId] || [];
            const rawDraft = tableOrders[tableId] || [];

            // BULLETPROOF MERGE: Combine both draft order and sent bill so NO item is ever omitted
            const combinedBill = [...rawBill];
            rawDraft.forEach(draftItem => {
                const cleanItem = stripItem(draftItem);
                const existing = combinedBill.find(b => b.id === cleanItem.id && !b.isModified && !cleanItem.isModified);
                if (existing) {
                    existing.quantity += cleanItem.quantity;
                } else {
                    combinedBill.push(cleanItem);
                }
            });

            const finalBill = combinedBill.filter(i => i.id !== 'payment-credit' && i.category !== 'Pagos');
            const cardTips = parseFloat(tips) || 0;

            if (finalBill && finalBill.length > 0) {
                try {
                    const billTotal = calculateOrderTotal(finalBill);
                    const alreadyPaid = tablePaidAmounts[tableId] || 0;
                    const pendingTotal = Math.max(0, billTotal - alreadyPaid);
                    const discountAmount = (pendingTotal * discountPercent) / 100;
                    const total = isInvitation ? 0 : Math.max(0, pendingTotal - discountAmount);

                    // Assign sequential ticket number
                    const ticketNumber = await incrementTicketNumber();

                    const tableObj = tables.find(t => t.id === tableId);
                    const isDrinks = isDrinksOnlyTable(tableObj);
                    const diners = isDrinks ? 0 : (tableObj ? (parseInt(tableObj.diners) || 1) : 1);

                    const customerPayload = {
                        ...(customerData || {}),
                        isDrinksOnly: isDrinks,
                        orderType: isDrinks ? 'drinks' : 'dining',
                        tableName: tableObj?.name || 'Mesa'
                    };

                    // Build sale record
                    const saleRecord = {
                        total,
                        payment_method: paymentMethod,
                        items: JSON.stringify(finalBill),
                        table_id: tableId,
                        ticket_number: ticketNumber,
                        customer_info: JSON.stringify(customerPayload),
                        card_tips: cardTips,
                        diners: diners
                    };

                    // Save to Supabase with 10s timeout
                    const insertPromise = supabase.from('sales').insert([saleRecord]).select();
                    const timeoutPromise = new Promise((_, reject) => 
                        setTimeout(() => reject(new Error("Tiempo de espera agotado al registrar venta en la nube")), 10000)
                    );
                    let { data, error } = await Promise.race([insertPromise, timeoutPromise]);

                    // Fallback for missing columns (card_tips, customer_info, ticket_number, diners)
                    if (error && (error.message.includes('card_tips') || error.message.includes('customer_info') || error.message.includes('ticket_number') || error.message.includes('diners') || error.message.includes('column')) && (error.message.includes('does not exist') || error.message.includes('schema cache'))) {
                        console.log("Fallback: missing column detected, retrying...");
                        const fallbackBill = [...finalBill];
                        if (cardTips > 0) {
                            fallbackBill.push({ id: 'tip-record', name: 'Propina', quantity: 1, price: cardTips, isTip: true });
                        }
                        if (customerData) {
                            fallbackBill.push({ id: 'customer-record', name: `Cliente: ${customerData.name || customerData.phone || 'Genérico'}`, quantity: 1, price: 0, isNote: true });
                        }
                        const retryRecord = { ...saleRecord, items: JSON.stringify(fallbackBill) };
                        delete retryRecord.card_tips;
                        delete retryRecord.customer_info;
                        delete retryRecord.ticket_number;
                        delete retryRecord.diners;
                        
                        const retryPromise = supabase.from('sales').insert([retryRecord]).select();
                        const retryTimeoutPromise = new Promise((_, reject) => 
                            setTimeout(() => reject(new Error("Tiempo de espera agotado al reintentar registro de venta")), 10000)
                        );
                        const { data: retryData, error: retryError } = await Promise.race([retryPromise, retryTimeoutPromise]);
                        data = retryData;
                        error = retryError;
                    }

                    if (error) {
                        console.error("DEBUG - closeTable Supabase Error:", error);
                        throw new Error(`Error en base de datos: ${error.message}`);
                    }

                    if (data && data.length > 0) {
                        const newSale = {
                            ...data[0],
                            date: new Date(data[0].created_at),
                            total: parseFloat(data[0].total),
                            items: JSON.parse(data[0].items),
                            paymentMethod: data[0].payment_method,
                            tableId: data[0].table_id,
                            ticket_number: data[0].ticket_number || ticketNumber,
                            card_tips: parseFloat(data[0].card_tips) || cardTips,
                            diners: data[0].diners !== undefined && data[0].diners !== null ? parseInt(data[0].diners) : diners,
                            isDrinksOnly: isDrinks,
                            orderType: isDrinks ? 'drinks' : 'dining'
                        };
                        
                        setSalesHistory(prev => {
                            const updated = [newSale, ...prev].slice(0, 500);
                            safeSetItem('manalu_sales_history_local', JSON.stringify(updated));
                            return updated;
                        });

                        // Update customer loyalty if applicable
                        if (customerData && customerData.id) {
                            recordSale(customerData.id, total);
                        }

                        // Clear table / Destroy Ticket
                        setTableOrders(prev => {
                            const next = { ...prev };
                            delete next[tableId];
                            return next;
                        });
                        setTableBills(prev => {
                            const next = { ...prev };
                            delete next[tableId];
                            return next;
                        });
                        setTablePaidAmounts(prev => {
                            const next = { ...prev };
                            delete next[tableId];
                            return next;
                        });
                        setTables(prev => prev.filter(t => t.id !== tableId));
                        if (currentTable && currentTable.id === tableId) {
                            setCurrentTable(null);
                        }
                        
                        // NEW: Cleanup any left-over kitchen orders in local state for this table so it doesn't appear occupied
                        const tableObj = tables.find(t => t.id === tableId);
                        if (tableObj) {
                            setKitchenOrders(prev => prev.filter(ko => ko.table !== tableObj.name));
                            // Mark all kitchen orders for this table as completed in DB
                            try {
                                await supabase.from('kitchen_orders')
                                    .update({ status: 'completed' })
                                    .eq('table_name', tableObj.name)
                                    .neq('status', 'completed');
                            } catch (e) {
                                console.error("Error clearing kitchen orders on closeTable:", e);
                            }
                        }

                        return newSale;
                    }
                } catch (err) {
                    console.error("DEBUG - closeTable Failure. Falling back to OFFLINE mode:", err);
                    
                    const billTotal = calculateOrderTotal(finalBill);
                    const alreadyPaid = tablePaidAmounts[tableId] || 0;
                    const pendingTotal = Math.max(0, billTotal - alreadyPaid);
                    const discountAmount = (pendingTotal * discountPercent) / 100;
                    const total = isInvitation ? 0 : Math.max(0, pendingTotal - discountAmount);
                    const tableObj = tables.find(t => t.id === tableId);
                    const isDrinks = isDrinksOnlyTable(tableObj);
                    const diners = isDrinks ? 0 : (tableObj ? (parseInt(tableObj.diners) || 1) : 1);
                    const customerPayload = {
                        ...(customerData || {}),
                        isDrinksOnly: isDrinks,
                        orderType: isDrinks ? 'drinks' : 'dining',
                        tableName: tableObj?.name || 'Mesa'
                    };
                    
                    // Assign sequential ticket number
                    const nextLocalTicketNumber = (restaurantInfo.last_ticket_number || 0) + 1;
                    
                    const offlineSale = {
                        id: `offline-${Date.now()}`,
                        total,
                        payment_method: paymentMethod,
                        items: JSON.stringify(finalBill),
                        table_id: tableId,
                        ticket_number: nextLocalTicketNumber,
                        customer_info: JSON.stringify(customerPayload),
                        card_tips: cardTips,
                        diners: diners,
                        isDrinksOnly: isDrinks,
                        orderType: isDrinks ? 'drinks' : 'dining',
                        created_at: new Date().toISOString(),
                        isOffline: true
                    };

                    // Append to offline sales queue
                    setOfflineSales(prev => [...prev, offlineSale]);

                    // Append to local sales history so it's visible in list
                    const localSaleForHistory = {
                        ...offlineSale,
                        date: new Date(offlineSale.created_at),
                        total: parseFloat(offlineSale.total),
                        items: finalBill,
                        paymentMethod: offlineSale.payment_method,
                        tableId: offlineSale.table_id,
                        ticket_number: offlineSale.ticket_number,
                        card_tips: offlineSale.card_tips,
                        diners: offlineSale.diners,
                        isDrinksOnly: isDrinks,
                        orderType: isDrinks ? 'drinks' : 'dining'
                    };
                    
                    setSalesHistory(prev => {
                        const updated = [localSaleForHistory, ...prev].slice(0, 500);
                        safeSetItem('manalu_sales_history_local', JSON.stringify(updated));
                        return updated;
                    });

                    // Update last ticket number locally
                    updateLocalTicketNumber(nextLocalTicketNumber);

                    // Clear table / Destroy Ticket locally
                    setTableOrders(prev => {
                        const next = { ...prev };
                        delete next[tableId];
                        return next;
                    });
                    setTableBills(prev => {
                        const next = { ...prev };
                        delete next[tableId];
                        return next;
                    });
                    setTablePaidAmounts(prev => {
                        const next = { ...prev };
                        delete next[tableId];
                        return next;
                    });
                    setTables(prev => prev.filter(t => t.id !== tableId));
                    if (currentTable && currentTable.id === tableId) {
                        setCurrentTable(null);
                    }

                    // Clean up kitchen orders locally
                    if (tableObj) {
                        setKitchenOrders(prev => prev.filter(ko => ko.table !== tableObj.name));
                    }

                    alert(`⚠️ MESA COBRADA EN MODO SIN CONEXIÓN (OFFLINE) ⚠️\n\nEl cobro se ha registrado localmente con el Ticket Nº ${nextLocalTicketNumber}.\n\nSe subirá automáticamente a la nube cuando vuelva la conexión.`);

                    return localSaleForHistory;
                }
            }

            // Cleanup if bill was empty
            updateTableStatus(tableId, 'free');
            const tableObj = tables.find(t => t.id === tableId);
            if (tableObj) {
                setKitchenOrders(prev => prev.filter(ko => ko.table !== tableObj.name));
                supabase.from('kitchen_orders')
                    .update({ status: 'completed' })
                    .eq('table_name', tableObj.name)
                    .neq('status', 'completed')
                    .then();
            }
            
            if (currentTable && currentTable.id === tableId) {
                setCurrentTable(null);
            }
            return null;
        } finally {
            delete checkoutInProgress.current[tableId];
        }
    };

    const forceClearTable = (tableId, reason = 'Eliminada manualmente') => {
        const orderItems = tableOrders[tableId] || [];
        const billItems = tableBills[tableId] || [];
        const tableObj = tables.find(t => t.id === tableId);
        const tableName = tableObj ? tableObj.name : `Mesa ${tableId}`;
        const totalAmount = [...orderItems, ...billItems].reduce((sum, item) => sum + (item.isInvitation ? 0 : ((item.price || 0) * (item.quantity || 1))), 0);

        // ALWAYS archive to trash log if there were any items
        if (orderItems.length > 0 || billItems.length > 0) {
            const trashRecord = {
                id: `trash-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                tableId,
                tableName,
                orderItems,
                billItems,
                totalAmount,
                reason,
                deletedAt: new Date().toISOString(),
                isRecovered: false
            };
            const existingLog = safeParse('manalu_deleted_bills_log', []);
            const updatedLog = [trashRecord, ...existingLog].slice(0, 100);
            safeSetItem('manalu_deleted_bills_log', JSON.stringify(updatedLog));
            setDeletedBillsLog(updatedLog);

            // Cloud mirror to kitchen_orders (completed, invisible to KDS)
            try {
                supabase.from('kitchen_orders').insert([{
                    table_name: `[PAPELERA] ${tableName}`,
                    items: JSON.stringify({ _is_trash_backup: true, trashRecord }),
                    status: 'completed'
                }]).then();
            } catch (e) {
                console.error("Error archiving deleted bill to cloud:", e);
            }
        }

        setTableOrders(prev => {
            const next = { ...prev };
            delete next[tableId];
            return next;
        });
        setTableBills(prev => {
            const next = { ...prev };
            delete next[tableId];
            return next;
        });
        setTablePaidAmounts(prev => {
            const next = { ...prev };
            delete next[tableId];
            return next;
        });

        // Destruir ticket completamente
        setTables(prev => prev.filter(t => t.id !== tableId && t.linkedTo !== tableId));

        if (tableObj) {
            setKitchenOrders(prev => prev.filter(ko => ko.table !== tableObj.name));
            supabase.from('kitchen_orders')
                .update({ status: 'completed' })
                .eq('table_name', tableObj.name)
                .neq('status', 'completed')
                .then();
        }

        if (currentTable && currentTable.id === tableId) {
            setCurrentTable(null);
        }
    };

    const recoverDeletedBill = (trashId) => {
        const log = safeParse('manalu_deleted_bills_log', []);
        const target = log.find(entry => entry.id === trashId);
        if (!target) return false;

        const restoredTableId = target.tableId || `table-${Date.now()}`;
        const restoredTableName = target.tableName || 'Mesa Recuperada';

        // Add back to active tables if not already present
        setTables(prev => {
            if (prev.find(t => t.id === restoredTableId)) return prev;
            return [...prev, {
                id: restoredTableId,
                name: restoredTableName,
                zone: 'pedidos',
                status: 'occupied',
                diners: 1,
                lastActionAt: new Date().toISOString()
            }];
        });

        // Restore bill
        if (target.billItems && target.billItems.length > 0) {
            setTableBills(prev => ({
                ...prev,
                [restoredTableId]: target.billItems
            }));
        }

        // Restore draft order
        if (target.orderItems && target.orderItems.length > 0) {
            setTableOrders(prev => ({
                ...prev,
                [restoredTableId]: target.orderItems
            }));
        }

        // Mark as recovered
        const updatedLog = log.map(entry => entry.id === trashId ? { ...entry, isRecovered: true } : entry);
        safeSetItem('manalu_deleted_bills_log', JSON.stringify(updatedLog));
        setDeletedBillsLog(updatedLog);

        return true;
    };

    const closeTableMixed = async (tableId, cashAmount, cardAmount, discountPercent = 0, isInvitation = false, customerData = null, tips = 0) => {
        if (checkoutInProgress.current[tableId]) {
            console.warn("Mesa ya en proceso de cobro:", tableId);
            return null;
        }
        checkoutInProgress.current[tableId] = true;

        try {
            const rawBill = tableBills[tableId] || [];
            const rawDraft = tableOrders[tableId] || [];

            // BULLETPROOF MERGE: Combine both draft order and sent bill
            const combinedBill = [...rawBill];
            rawDraft.forEach(draftItem => {
                const cleanItem = stripItem(draftItem);
                const existing = combinedBill.find(b => b.id === cleanItem.id && !b.isModified && !cleanItem.isModified);
                if (existing) {
                    existing.quantity += cleanItem.quantity;
                } else {
                    combinedBill.push(cleanItem);
                }
            });

            const finalBill = combinedBill.filter(i => i.id !== 'payment-credit' && i.category !== 'Pagos');
            const cardTips = parseFloat(tips) || 0;
            const tableObj = tables.find(t => t.id === tableId);
            const isDrinks = isDrinksOnlyTable(tableObj);
            const diners = isDrinks ? 0 : (tableObj ? (parseInt(tableObj.diners) || 1) : 1);
            const customerPayload = {
                ...(customerData || {}),
                isDrinksOnly: isDrinks,
                orderType: isDrinks ? 'drinks' : 'dining',
                tableName: tableObj?.name || 'Mesa'
            };
            const cashVal = parseFloat(cashAmount) || 0;
            const cardVal = parseFloat(cardAmount) || 0;
            const totalToCharge = cashVal + cardVal;

            const salesCreated = [];
            let ticketNumber1 = null;
            let ticketNumber2 = null;

            const insertSaleWithTimeout = async (record) => {
                const runInsert = (rec) => Promise.race([
                    supabase.from('sales').insert([rec]).select(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error("Tiempo de espera agotado al registrar pago mixto")), 10000))
                ]);
                let { data, error } = await runInsert(record);
                if (error && (error.message.includes('card_tips') || error.message.includes('customer_info') || error.message.includes('ticket_number') || error.message.includes('diners') || error.message.includes('column')) && (error.message.includes('does not exist') || error.message.includes('schema cache'))) {
                    const retryRec = { ...record };
                    delete retryRec.card_tips;
                    delete retryRec.customer_info;
                    delete retryRec.ticket_number;
                    delete retryRec.diners;
                    const retryRes = await runInsert(retryRec);
                    data = retryRes.data;
                    error = retryRes.error;
                }
                if (error) throw new Error(error.message);
                return data;
            };

            const mixedSecondaryItems = [{
                id: 'mixed-payment-part',
                uniqueId: `mixed-card-${Date.now()}`,
                name: 'PAGO MIXTO (PARTE TARJETA)',
                price: 0,
                quantity: 1,
                category: 'Pagos',
                isNote: true
            }];

            // 1. Efectivo part
            if (cashVal > 0) {
                ticketNumber1 = await incrementTicketNumber();
                const cashRecord = {
                    total: cashVal,
                    payment_method: 'Efectivo',
                    items: JSON.stringify(finalBill),
                    table_id: tableId,
                    ticket_number: ticketNumber1,
                    customer_info: JSON.stringify(customerPayload),
                    card_tips: 0,
                    diners
                };

                const cashData = await insertSaleWithTimeout(cashRecord);

                if (cashData && cashData.length > 0) {
                    const s = {
                        ...cashData[0],
                        date: new Date(cashData[0].created_at),
                        total: parseFloat(cashData[0].total),
                        items: typeof cashData[0].items === 'string' ? JSON.parse(cashData[0].items) : cashData[0].items,
                        paymentMethod: 'Efectivo',
                        tableId,
                        ticket_number: cashData[0].ticket_number || ticketNumber1,
                        card_tips: 0,
                        diners: cashData[0].diners !== undefined && cashData[0].diners !== null ? parseInt(cashData[0].diners) : diners,
                        isDrinksOnly: isDrinks,
                        orderType: isDrinks ? 'drinks' : 'dining'
                    };
                    salesCreated.push(s);
                }
            }

            // 2. Tarjeta part (avoid duplicating diners/items if cash part already recorded them)
            if (cardVal > 0) {
                const isSecondaryPart = cashVal > 0;
                const cardItems = isSecondaryPart ? mixedSecondaryItems : finalBill;
                const cardDiners = isSecondaryPart ? 0 : diners;
                ticketNumber2 = await incrementTicketNumber();
                const cardRecord = {
                    total: cardVal,
                    payment_method: 'Tarjeta',
                    items: JSON.stringify(cardItems),
                    table_id: tableId,
                    ticket_number: ticketNumber2,
                    customer_info: JSON.stringify({ ...customerPayload, isMixedSecondaryPart: isSecondaryPart }),
                    card_tips: cardTips,
                    diners: cardDiners
                };

                const cardData = await insertSaleWithTimeout(cardRecord);

                if (cardData && cardData.length > 0) {
                    const s = {
                        ...cardData[0],
                        date: new Date(cardData[0].created_at),
                        total: parseFloat(cardData[0].total),
                        items: typeof cardData[0].items === 'string' ? JSON.parse(cardData[0].items) : cardData[0].items,
                        paymentMethod: 'Tarjeta',
                        tableId,
                        ticket_number: cardData[0].ticket_number || ticketNumber2,
                        card_tips: cardTips,
                        diners: cardDiners,
                        isDrinksOnly: isDrinks,
                        orderType: isDrinks ? 'drinks' : 'dining'
                    };
                    salesCreated.push(s);
                }
            }

            if (salesCreated.length > 0) {
                setSalesHistory(prev => {
                    const updated = [...salesCreated, ...prev].slice(0, 1500);
                    safeSetItem('manalu_sales_history_local', JSON.stringify(updated));
                    return updated;
                });
            }

            if (customerData && customerData.id) {
                recordSale(customerData.id, totalToCharge);
            }

            // Clear table state
            setTableOrders(prev => {
                const next = { ...prev };
                delete next[tableId];
                return next;
            });
            setTableBills(prev => {
                const next = { ...prev };
                delete next[tableId];
                return next;
            });
            setTablePaidAmounts(prev => {
                const next = { ...prev };
                delete next[tableId];
                return next;
            });
            setTables(prev => prev.filter(t => t.id !== tableId));
            if (currentTable && currentTable.id === tableId) {
                setCurrentTable(null);
            }

            // Cleanup kitchen orders
            if (tableObj) {
                setKitchenOrders(prev => prev.filter(ko => ko.table !== tableObj.name));
                try {
                    await supabase.from('kitchen_orders')
                        .update({ status: 'completed' })
                        .eq('table_name', tableObj.name)
                        .neq('status', 'completed');
                } catch (e) {
                    console.error("Error clearing kitchen orders on closeTableMixed:", e);
                }
            }

            const ticketDisplay = ticketNumber1 && ticketNumber2 ? `${ticketNumber1} / ${ticketNumber2}` : (ticketNumber1 || ticketNumber2 || 'MIXTO');
            return {
                success: true,
                ticket_number: ticketDisplay,
                sales: salesCreated
            };
        } catch (err) {
            console.error("DEBUG - closeTableMixed Failure. Falling back to OFFLINE mode:", err);

            const rawBill = tableBills[tableId] || [];
            const rawDraft = tableOrders[tableId] || [];
            const combinedBill = [...rawBill];
            rawDraft.forEach(draftItem => {
                const cleanItem = stripItem(draftItem);
                const existing = combinedBill.find(b => b.id === cleanItem.id && !b.isModified && !cleanItem.isModified);
                if (existing) existing.quantity += cleanItem.quantity;
                else combinedBill.push(cleanItem);
            });
            const finalBill = combinedBill.filter(i => i.id !== 'payment-credit' && i.category !== 'Pagos');
            const cardTips = parseFloat(tips) || 0;
            const tableObj = tables.find(t => t.id === tableId);
            const isDrinks = isDrinksOnlyTable(tableObj);
            const diners = isDrinks ? 0 : (tableObj ? (parseInt(tableObj.diners) || 1) : 1);
            const customerPayload = {
                ...(customerData || {}),
                isDrinksOnly: isDrinks,
                orderType: isDrinks ? 'drinks' : 'dining',
                tableName: tableObj?.name || 'Mesa'
            };
            const cashVal = parseFloat(cashAmount) || 0;
            const cardVal = parseFloat(cardAmount) || 0;
            let localTicketSeq = restaurantInfo.last_ticket_number || 0;
            const offlineSalesCreated = [];

            const mixedSecondaryItems = [{
                id: 'mixed-payment-part',
                uniqueId: `mixed-card-${Date.now()}`,
                name: 'PAGO MIXTO (PARTE TARJETA)',
                price: 0,
                quantity: 1,
                category: 'Pagos',
                isNote: true
            }];

            if (cashVal > 0) {
                localTicketSeq += 1;
                offlineSalesCreated.push({
                    id: `offline-${Date.now()}-cash`,
                    total: cashVal,
                    payment_method: 'Efectivo',
                    paymentMethod: 'Efectivo',
                    items: finalBill,
                    table_id: tableId,
                    tableId,
                    ticket_number: localTicketSeq,
                    customer_info: JSON.stringify(customerPayload),
                    card_tips: 0,
                    diners,
                    isDrinksOnly: isDrinks,
                    orderType: isDrinks ? 'drinks' : 'dining',
                    created_at: new Date().toISOString(),
                    date: new Date(),
                    isOffline: true
                });
            }

            if (cardVal > 0) {
                const isSecondaryPart = cashVal > 0;
                localTicketSeq += 1;
                offlineSalesCreated.push({
                    id: `offline-${Date.now()}-card`,
                    total: cardVal,
                    payment_method: 'Tarjeta',
                    paymentMethod: 'Tarjeta',
                    items: isSecondaryPart ? mixedSecondaryItems : finalBill,
                    table_id: tableId,
                    tableId,
                    ticket_number: localTicketSeq,
                    customer_info: JSON.stringify({ ...customerPayload, isMixedSecondaryPart: isSecondaryPart }),
                    card_tips: cardTips,
                    diners: isSecondaryPart ? 0 : diners,
                    isDrinksOnly: isDrinks,
                    orderType: isDrinks ? 'drinks' : 'dining',
                    created_at: new Date().toISOString(),
                    date: new Date(),
                    isOffline: true
                });
            }

            if (offlineSalesCreated.length > 0) {
                updateLocalTicketNumber(localTicketSeq);
                setOfflineSales(prev => [...prev, ...offlineSalesCreated.map(s => ({ ...s, items: JSON.stringify(s.items) }))]);
                setSalesHistory(prev => {
                    const updated = [...offlineSalesCreated, ...prev].slice(0, 1500);
                    safeSetItem('manalu_sales_history_local', JSON.stringify(updated));
                    return updated;
                });
            }

            setTableOrders(prev => { const next = { ...prev }; delete next[tableId]; return next; });
            setTableBills(prev => { const next = { ...prev }; delete next[tableId]; return next; });
            setTablePaidAmounts(prev => { const next = { ...prev }; delete next[tableId]; return next; });
            setTables(prev => prev.filter(t => t.id !== tableId));
            if (currentTable && currentTable.id === tableId) setCurrentTable(null);
            if (tableObj) setKitchenOrders(prev => prev.filter(ko => ko.table !== tableObj.name));

            const ticketDisplay = offlineSalesCreated.map(s => s.ticket_number).join(' / ') || 'MIXTO';
            alert(`⚠️ PAGO MIXTO REGISTRADO SIN CONEXIÓN (OFFLINE) ⚠️\n\nTickets Nº ${ticketDisplay} guardados localmente.\nSe subirán automáticamente cuando vuelva la conexión.`);

            return {
                success: true,
                ticket_number: ticketDisplay,
                sales: offlineSalesCreated
            };
        } finally {
            delete checkoutInProgress.current[tableId];
        }
    };

    const payPartialTable = async (tableId, partialItems, paymentMethod = 'Efectivo', discountPercent = 0, isInvitation = false, customerData = null, tips = 0, mixedDetails = null) => {
        const cardTips = parseFloat(tips) || 0;
        if (!partialItems || partialItems.length === 0) return null;

        try {
            const rawTotal = calculateOrderTotal(partialItems);
            const discountAmount = isInvitation ? rawTotal : (rawTotal * (parseFloat(discountPercent) || 0) / 100);
            const total = Math.max(0, rawTotal - discountAmount);

            const salesCreated = [];
            let ticketNumber1 = null;
            let ticketNumber2 = null;

            const tableObj = tables.find(t => t.id === tableId);
            const isDrinks = isDrinksOnlyTable(tableObj);
            const diners = isDrinks ? 0 : (tableObj ? (parseInt(tableObj.diners) || 1) : 1);
            const customerPayload = {
                ...(customerData || {}),
                isDrinksOnly: isDrinks,
                orderType: isDrinks ? 'drinks' : 'dining',
                tableName: tableObj?.name || 'Mesa'
            };

            const insertPartialWithTimeout = async (record) => {
                const runInsert = (rec) => Promise.race([
                    supabase.from('sales').insert([rec]).select(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error("Tiempo de espera agotado al registrar pago parcial")), 10000))
                ]);
                let { data, error } = await runInsert(record);
                if (error && (error.message.includes('card_tips') || error.message.includes('customer_info') || error.message.includes('ticket_number') || error.message.includes('diners') || error.message.includes('column')) && (error.message.includes('does not exist') || error.message.includes('schema cache'))) {
                    const retryRec = { ...record };
                    delete retryRec.card_tips;
                    delete retryRec.customer_info;
                    delete retryRec.ticket_number;
                    delete retryRec.diners;
                    const retryRes = await runInsert(retryRec);
                    data = retryRes.data;
                    error = retryRes.error;
                }
                if (error) throw new Error(error.message);
                return data;
            };

            const mixedSecondaryItems = [{
                id: 'mixed-payment-part',
                uniqueId: `mixed-card-${Date.now()}`,
                name: 'PAGO MIXTO (PARTE TARJETA)',
                price: 0,
                quantity: 1,
                category: 'Pagos',
                isNote: true
            }];

            if (paymentMethod === 'Mixto' && mixedDetails) {
                const cashVal = parseFloat(mixedDetails.cashAmount) || 0;
                const cardVal = parseFloat(mixedDetails.cardAmount) || 0;

                // 1. Efectivo part
                if (cashVal > 0) {
                    ticketNumber1 = await incrementTicketNumber();
                    const cashRecord = {
                        total: cashVal,
                        payment_method: 'Efectivo',
                        items: JSON.stringify(partialItems),
                        table_id: tableId,
                        ticket_number: ticketNumber1,
                        customer_info: JSON.stringify(customerPayload),
                        card_tips: 0,
                        diners
                    };

                    const cashData = await insertPartialWithTimeout(cashRecord);

                    if (cashData && cashData.length > 0) {
                        salesCreated.push({
                            ...cashData[0],
                            date: new Date(cashData[0].created_at),
                            total: parseFloat(cashData[0].total),
                            items: partialItems,
                            paymentMethod: 'Efectivo',
                            tableId,
                            ticket_number: cashData[0].ticket_number || ticketNumber1,
                            diners,
                            isDrinksOnly: isDrinks,
                            orderType: isDrinks ? 'drinks' : 'dining'
                        });
                    }
                }

                // 2. Tarjeta part
                if (cardVal > 0) {
                    const isSecondaryPart = cashVal > 0;
                    const cardItems = isSecondaryPart ? mixedSecondaryItems : partialItems;
                    const cardDiners = isSecondaryPart ? 0 : diners;
                    ticketNumber2 = await incrementTicketNumber();
                    const cardRecord = {
                        total: cardVal,
                        payment_method: 'Tarjeta',
                        items: JSON.stringify(cardItems),
                        table_id: tableId,
                        ticket_number: ticketNumber2,
                        customer_info: JSON.stringify({ ...customerPayload, isMixedSecondaryPart: isSecondaryPart }),
                        card_tips: cardTips,
                        diners: cardDiners
                    };

                    const cardData = await insertPartialWithTimeout(cardRecord);

                    if (cardData && cardData.length > 0) {
                        salesCreated.push({
                            ...cardData[0],
                            date: new Date(cardData[0].created_at),
                            total: parseFloat(cardData[0].total),
                            items: cardItems,
                            paymentMethod: 'Tarjeta',
                            tableId,
                            ticket_number: cardData[0].ticket_number || ticketNumber2,
                            card_tips: cardTips,
                            diners: cardDiners,
                            isDrinksOnly: isDrinks,
                            orderType: isDrinks ? 'drinks' : 'dining'
                        });
                    }
                }
            } else {
                // Standard single payment
                const ticketNumber = await incrementTicketNumber();
                ticketNumber1 = ticketNumber;
                const saleRecord = {
                    total,
                    payment_method: paymentMethod,
                    items: JSON.stringify(partialItems),
                    table_id: tableId,
                    ticket_number: ticketNumber,
                    customer_info: JSON.stringify(customerPayload),
                    card_tips: cardTips,
                    diners
                };

                const data = await insertPartialWithTimeout(saleRecord);

                if (data && data.length > 0) {
                    salesCreated.push({
                        ...data[0],
                        date: new Date(data[0].created_at),
                        total: parseFloat(data[0].total),
                        items: partialItems,
                        paymentMethod: data[0].payment_method,
                        tableId: data[0].table_id,
                        ticket_number: data[0].ticket_number || ticketNumber,
                        card_tips: cardTips,
                        diners,
                        isDrinksOnly: isDrinks,
                        orderType: isDrinks ? 'drinks' : 'dining'
                    });
                }
            }

            if (salesCreated.length > 0) {
                setSalesHistory(prev => [...salesCreated, ...prev]);

                const currentBill = tableBills[tableId] || [];
                const nextBill = currentBill.map(item => {
                    const paidItem = partialItems.find(p => p.uniqueId === item.uniqueId);
                    if (paidItem) {
                        return { ...item, quantity: item.quantity - paidItem.quantity };
                    }
                    return item;
                }).filter(item => item.quantity > 0);
                const remaining = Math.max(0, calculateOrderTotal(nextBill) - (tablePaidAmounts[tableId] || 0));

                // Update bill: deduct paid quantities
                setTableBills(prev => {
                    if (nextBill.length === 0 || remaining <= 0.01) {
                        updateTableStatus(tableId, 'free');
                        if (currentTable && currentTable.id === tableId) setCurrentTable(null);
                        setTablePaidAmounts(prevPa => {
                            const nextPa = { ...prevPa };
                            delete nextPa[tableId];
                            return nextPa;
                        });
                        const tableObj = tables.find(t => t.id === tableId);
                        if (tableObj) {
                            setKitchenOrders(prevKo => prevKo.filter(ko => ko.table !== tableObj.name));
                        }
                        const next = { ...prev };
                        delete next[tableId];
                        return next;
                    }
                    return { ...prev, [tableId]: nextBill };
                });

                return {
                    ...salesCreated[0],
                    sales: salesCreated,
                    ticket_number: salesCreated.map(s => s.ticket_number).filter(Boolean).join(' / '),
                    remaining
                };
            }
        } catch (err) {
            console.error("DEBUG - payPartialTable Failure. Falling back to OFFLINE mode:", err);
            
            if (partialItems && partialItems.length > 0) {
                const rawTotal = calculateOrderTotal(partialItems);
                const discountAmount = isInvitation ? rawTotal : (rawTotal * (parseFloat(discountPercent) || 0) / 100);
                const total = Math.max(0, rawTotal - discountAmount);
                const tableObj = tables.find(t => t.id === tableId);
                const isDrinks = isDrinksOnlyTable(tableObj);
                const diners = isDrinks ? 0 : (tableObj ? (parseInt(tableObj.diners) || 1) : 1);
                let localSeq = restaurantInfo.last_ticket_number || 0;
                const mixedSecondaryItems = [{
                    id: 'mixed-payment-part',
                    uniqueId: `mixed-card-${Date.now()}`,
                    name: 'PAGO MIXTO (PARTE TARJETA)',
                    price: 0,
                    quantity: 1,
                    category: 'Pagos',
                    isNote: true
                }];

                const offlineSalesList = [];
                if (paymentMethod === 'Mixto' && mixedDetails) {
                    const cashVal = parseFloat(mixedDetails.cashAmount) || 0;
                    const cardVal = parseFloat(mixedDetails.cardAmount) || 0;

                    if (cashVal > 0) {
                        localSeq += 1;
                        offlineSalesList.push({
                            id: `offline-${Date.now()}-cash`,
                            total: cashVal,
                            payment_method: 'Efectivo',
                            paymentMethod: 'Efectivo',
                            items: partialItems,
                            table_id: tableId,
                            tableId,
                            ticket_number: localSeq,
                            card_tips: 0,
                            diners,
                            isDrinksOnly: isDrinks,
                            orderType: isDrinks ? 'drinks' : 'dining',
                            created_at: new Date().toISOString(),
                            date: new Date(),
                            isOffline: true
                        });
                    }
                    if (cardVal > 0) {
                        const isSecondaryPart = cashVal > 0;
                        localSeq += 1;
                        offlineSalesList.push({
                            id: `offline-${Date.now()}-card`,
                            total: cardVal,
                            payment_method: 'Tarjeta',
                            paymentMethod: 'Tarjeta',
                            items: isSecondaryPart ? mixedSecondaryItems : partialItems,
                            table_id: tableId,
                            tableId,
                            ticket_number: localSeq,
                            card_tips: cardTips,
                            diners: isSecondaryPart ? 0 : diners,
                            isDrinksOnly: isDrinks,
                            orderType: isDrinks ? 'drinks' : 'dining',
                            created_at: new Date().toISOString(),
                            date: new Date(),
                            isOffline: true
                        });
                    }
                } else {
                    localSeq += 1;
                    offlineSalesList.push({
                        id: `offline-${Date.now()}`,
                        total,
                        payment_method: paymentMethod,
                        paymentMethod,
                        items: partialItems,
                        table_id: tableId,
                        tableId,
                        ticket_number: localSeq,
                        card_tips: cardTips,
                        diners,
                        isDrinksOnly: isDrinks,
                        orderType: isDrinks ? 'drinks' : 'dining',
                        created_at: new Date().toISOString(),
                        date: new Date(),
                        isOffline: true
                    });
                }

                updateLocalTicketNumber(localSeq);
                setOfflineSales(prev => [...prev, ...offlineSalesList.map(s => ({ ...s, items: JSON.stringify(s.items) }))]);
                setSalesHistory(prev => [...offlineSalesList, ...prev]);

                const currentBill = tableBills[tableId] || [];
                const nextBill = currentBill.map(item => {
                    const paidItem = partialItems.find(p => p.uniqueId === item.uniqueId);
                    if (paidItem) {
                        return { ...item, quantity: item.quantity - paidItem.quantity };
                    }
                    return item;
                }).filter(item => item.quantity > 0);
                const remaining = Math.max(0, calculateOrderTotal(nextBill) - (tablePaidAmounts[tableId] || 0));

                setTableBills(prev => {
                    if (nextBill.length === 0 || remaining <= 0.01) {
                        updateTableStatus(tableId, 'free');
                        if (currentTable && currentTable.id === tableId) setCurrentTable(null);
                        setTablePaidAmounts(prevPa => {
                            const nextPa = { ...prevPa };
                            delete nextPa[tableId];
                            return nextPa;
                        });
                        if (tableObj) {
                            setKitchenOrders(prevKo => prevKo.filter(ko => ko.table !== tableObj.name));
                        }
                        const next = { ...prev };
                        delete next[tableId];
                        return next;
                    }
                    return { ...prev, [tableId]: nextBill };
                });

                return {
                    ...offlineSalesList[0],
                    sales: offlineSalesList,
                    ticket_number: offlineSalesList.map(s => s.ticket_number).join(' / '),
                    remaining
                };
            }
            return null;
        }
        return null;
    };

    const payValuePartialTable = async (tableId, amount, paymentMethod = 'Efectivo', discountPercent = 0, isInvitation = false, customerData = null, tips = 0, mixedDetails = null) => {
        if (amount <= 0) return null;
        const cardTips = parseFloat(tips) || 0;

        try {
            const itemsToPay = [{
                id: 'partial-payment',
                uniqueId: `partial-${Date.now()}`,
                name: 'PAGO PARCIAL (A CUENTA)',
                price: amount,
                quantity: 1
            }];

            const discountAmount = isInvitation ? amount : (amount * (parseFloat(discountPercent) || 0) / 100);
            const finalToPay = Math.max(0, amount - discountAmount);

            const salesCreated = [];
            let ticketNumber1 = null;
            let ticketNumber2 = null;

            const tableObj = tables.find(t => t.id === tableId);
            const isDrinks = isDrinksOnlyTable(tableObj);
            const diners = isDrinks ? 0 : (tableObj ? (parseInt(tableObj.diners) || 1) : 1);
            const customerPayload = {
                ...(customerData || {}),
                isDrinksOnly: isDrinks,
                orderType: isDrinks ? 'drinks' : 'dining',
                tableName: tableObj?.name || 'Mesa'
            };

            const insertValuePartialWithTimeout = async (record) => {
                const runInsert = (rec) => Promise.race([
                    supabase.from('sales').insert([rec]).select(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error("Tiempo de espera agotado al registrar pago parcial")), 10000))
                ]);
                let { data, error } = await runInsert(record);
                if (error && (error.message.includes('card_tips') || error.message.includes('customer_info') || error.message.includes('ticket_number') || error.message.includes('diners') || error.message.includes('column')) && (error.message.includes('does not exist') || error.message.includes('schema cache'))) {
                    const retryRec = { ...record };
                    delete retryRec.card_tips;
                    delete retryRec.customer_info;
                    delete retryRec.ticket_number;
                    delete retryRec.diners;
                    const retryRes = await runInsert(retryRec);
                    data = retryRes.data;
                    error = retryRes.error;
                }
                if (error) throw new Error(error.message);
                return data;
            };

            const mixedSecondaryItems = [{
                id: 'mixed-payment-part',
                uniqueId: `mixed-card-${Date.now()}`,
                name: 'PAGO MIXTO (PARTE TARJETA)',
                price: 0,
                quantity: 1,
                category: 'Pagos',
                isNote: true
            }];

            if (paymentMethod === 'Mixto' && mixedDetails) {
                const cashVal = parseFloat(mixedDetails.cashAmount) || 0;
                const cardVal = parseFloat(mixedDetails.cardAmount) || 0;

                if (cashVal > 0) {
                    ticketNumber1 = await incrementTicketNumber();
                    const cashRecord = {
                        total: cashVal,
                        payment_method: 'Efectivo',
                        items: JSON.stringify(itemsToPay),
                        table_id: tableId,
                        ticket_number: ticketNumber1,
                        customer_info: JSON.stringify(customerPayload),
                        card_tips: 0,
                        diners
                    };
                    const cashData = await insertValuePartialWithTimeout(cashRecord);
                    if (cashData && cashData.length > 0) {
                        salesCreated.push({
                            ...cashData[0],
                            date: new Date(cashData[0].created_at),
                            total: parseFloat(cashData[0].total),
                            items: itemsToPay,
                            paymentMethod: 'Efectivo',
                            tableId,
                            ticket_number: cashData[0].ticket_number || ticketNumber1,
                            diners,
                            isDrinksOnly: isDrinks,
                            orderType: isDrinks ? 'drinks' : 'dining'
                        });
                    }
                }

                if (cardVal > 0) {
                    const isSecondaryPart = cashVal > 0;
                    const cardItems = isSecondaryPart ? mixedSecondaryItems : itemsToPay;
                    const cardDiners = isSecondaryPart ? 0 : diners;
                    ticketNumber2 = await incrementTicketNumber();
                    const cardRecord = {
                        total: cardVal,
                        payment_method: 'Tarjeta',
                        items: JSON.stringify(cardItems),
                        table_id: tableId,
                        ticket_number: ticketNumber2,
                        customer_info: JSON.stringify({ ...customerPayload, isMixedSecondaryPart: isSecondaryPart }),
                        card_tips: cardTips,
                        diners: cardDiners
                    };
                    const cardData = await insertValuePartialWithTimeout(cardRecord);
                    if (cardData && cardData.length > 0) {
                        salesCreated.push({
                            ...cardData[0],
                            date: new Date(cardData[0].created_at),
                            total: parseFloat(cardData[0].total),
                            items: cardItems,
                            paymentMethod: 'Tarjeta',
                            tableId,
                            ticket_number: cardData[0].ticket_number || ticketNumber2,
                            card_tips: cardTips,
                            diners: cardDiners,
                            isDrinksOnly: isDrinks,
                            orderType: isDrinks ? 'drinks' : 'dining'
                        });
                    }
                }
            } else {
                const ticketNumber = await incrementTicketNumber();
                ticketNumber1 = ticketNumber;
                const saleRecord = {
                    total: finalToPay,
                    payment_method: paymentMethod,
                    items: JSON.stringify(itemsToPay),
                    table_id: tableId,
                    ticket_number: ticketNumber,
                    customer_info: JSON.stringify(customerPayload),
                    card_tips: cardTips,
                    diners
                };
                const data = await insertValuePartialWithTimeout(saleRecord);
                if (data && data.length > 0) {
                    salesCreated.push({
                        ...data[0],
                        date: new Date(data[0].created_at),
                        total: parseFloat(data[0].total),
                        items: itemsToPay,
                        paymentMethod: data[0].payment_method,
                        tableId: data[0].table_id,
                        ticket_number: data[0].ticket_number || ticketNumber,
                        card_tips: cardTips,
                        diners,
                        isDrinksOnly: isDrinks,
                        orderType: isDrinks ? 'drinks' : 'dining'
                    });
                }
            }

            if (salesCreated.length > 0) {
                setSalesHistory(prev => [...salesCreated, ...prev]);

                if (customerData && customerData.id) {
                    recordSale(customerData.id, finalToPay);
                }

                const currentBill = (tableBills[tableId] || []).filter(i => i.id !== 'payment-credit' && i.category !== 'Pagos');
                const billTotal = calculateOrderTotal(currentBill);
                const prevPaid = tablePaidAmounts[tableId] || 0;
                const newPaid = prevPaid + amount;
                const remaining = Math.max(0, billTotal - newPaid);

                if (remaining <= 0.01) {
                    updateTableStatus(tableId, 'free');
                    if (currentTable && currentTable.id === tableId) setCurrentTable(null);
                    setTableBills(prev => {
                        const next = { ...prev };
                        delete next[tableId];
                        return next;
                    });
                    setTablePaidAmounts(prev => {
                        const next = { ...prev };
                        delete next[tableId];
                        return next;
                    });
                    const tableObj = tables.find(t => t.id === tableId);
                    if (tableObj) {
                        setKitchenOrders(prev => prev.filter(ko => ko.table !== tableObj.name));
                    }
                } else {
                    setTablePaidAmounts(prev => ({
                        ...prev,
                        [tableId]: newPaid
                    }));
                    setTableBills(prev => ({
                        ...prev,
                        [tableId]: currentBill
                    }));
                }

                return {
                    ...salesCreated[0],
                    sales: salesCreated,
                    ticket_number: salesCreated.map(s => s.ticket_number).filter(Boolean).join(' / '),
                    remaining,
                    billTotal,
                    paidSoFar: newPaid
                };
            }
        } catch (err) {
            console.error("DEBUG - payValuePartialTable Failure. Falling back to OFFLINE mode:", err);
            
            const itemsToPay = [{
                id: 'partial-payment',
                uniqueId: `partial-${Date.now()}`,
                name: 'PAGO PARCIAL (A CUENTA)',
                price: amount,
                quantity: 1
            }];
            const discountAmount = isInvitation ? amount : (amount * (parseFloat(discountPercent) || 0) / 100);
            const finalToPay = Math.max(0, amount - discountAmount);

            const tableObjOffline = tables.find(t => t.id === tableId);
            const isDrinksOffline = isDrinksOnlyTable(tableObjOffline);
            const dinersOffline = isDrinksOffline ? 0 : (tableObjOffline ? (parseInt(tableObjOffline.diners) || 1) : 1);
            let localSeq = restaurantInfo.last_ticket_number || 0;
            const mixedSecondaryItemsOffline = [{
                id: 'mixed-payment-part',
                uniqueId: `mixed-card-${Date.now()}`,
                name: 'PAGO MIXTO (PARTE TARJETA)',
                price: 0,
                quantity: 1,
                category: 'Pagos',
                isNote: true
            }];

            const offlineSalesList = [];
            if (paymentMethod === 'Mixto' && mixedDetails) {
                const cashVal = parseFloat(mixedDetails.cashAmount) || 0;
                const cardVal = parseFloat(mixedDetails.cardAmount) || 0;

                if (cashVal > 0) {
                    localSeq += 1;
                    offlineSalesList.push({
                        id: `offline-${Date.now()}-cash`,
                        total: cashVal,
                        payment_method: 'Efectivo',
                        paymentMethod: 'Efectivo',
                        items: itemsToPay,
                        table_id: tableId,
                        tableId,
                        ticket_number: localSeq,
                        customer_info: customerData ? JSON.stringify(customerData) : null,
                        card_tips: 0,
                        diners: dinersOffline,
                        isDrinksOnly: isDrinksOffline,
                        orderType: isDrinksOffline ? 'drinks' : 'dining',
                        created_at: new Date().toISOString(),
                        date: new Date(),
                        isOffline: true
                    });
                }
                if (cardVal > 0) {
                    const isSecondaryPart = cashVal > 0;
                    localSeq += 1;
                    offlineSalesList.push({
                        id: `offline-${Date.now()}-card`,
                        total: cardVal,
                        payment_method: 'Tarjeta',
                        paymentMethod: 'Tarjeta',
                        items: isSecondaryPart ? mixedSecondaryItemsOffline : itemsToPay,
                        table_id: tableId,
                        tableId,
                        ticket_number: localSeq,
                        customer_info: customerData ? JSON.stringify(customerData) : null,
                        card_tips: cardTips,
                        diners: isSecondaryPart ? 0 : dinersOffline,
                        isDrinksOnly: isDrinksOffline,
                        orderType: isDrinksOffline ? 'drinks' : 'dining',
                        created_at: new Date().toISOString(),
                        date: new Date(),
                        isOffline: true
                    });
                }
            } else {
                localSeq += 1;
                offlineSalesList.push({
                    id: `offline-${Date.now()}`,
                    total: finalToPay,
                    payment_method: paymentMethod,
                    paymentMethod,
                    items: itemsToPay,
                    table_id: tableId,
                    tableId,
                    ticket_number: localSeq,
                    customer_info: customerData ? JSON.stringify(customerData) : null,
                    card_tips: cardTips,
                    diners: dinersOffline,
                    isDrinksOnly: isDrinksOffline,
                    orderType: isDrinksOffline ? 'drinks' : 'dining',
                    created_at: new Date().toISOString(),
                    date: new Date(),
                    isOffline: true
                });
            }

            updateLocalTicketNumber(localSeq);
            setOfflineSales(prev => [...prev, ...offlineSalesList.map(s => ({ ...s, items: JSON.stringify(s.items) }))]);
            setSalesHistory(prev => [...offlineSalesList, ...prev]);

            const currentBill = (tableBills[tableId] || []).filter(i => i.id !== 'payment-credit' && i.category !== 'Pagos');
            const billTotal = calculateOrderTotal(currentBill);
            const prevPaid = tablePaidAmounts[tableId] || 0;
            const newPaid = prevPaid + amount;
            const remaining = Math.max(0, billTotal - newPaid);

            if (remaining <= 0.01) {
                updateTableStatus(tableId, 'free');
                if (currentTable && currentTable.id === tableId) setCurrentTable(null);
                setTableBills(prev => {
                    const next = { ...prev };
                    delete next[tableId];
                    return next;
                });
                setTablePaidAmounts(prev => {
                    const next = { ...prev };
                    delete next[tableId];
                    return next;
                });
                const tableObj = tables.find(t => t.id === tableId);
                if (tableObj) {
                    setKitchenOrders(prev => prev.filter(ko => ko.table !== tableObj.name));
                }
            } else {
                setTablePaidAmounts(prev => ({
                    ...prev,
                    [tableId]: newPaid
                }));
                setTableBills(prev => ({
                    ...prev,
                    [tableId]: currentBill
                }));
            }

            return {
                ...offlineSalesList[0],
                sales: offlineSalesList,
                ticket_number: offlineSalesList.map(s => s.ticket_number).join(' / '),
                remaining,
                billTotal,
                paidSoFar: newPaid
            };
        }
        return null;
    };
    const { returnStockForItems } = useInventory(); // Ensure it's available

    const updateBillQuantity = (tableId, uniqueId, delta) => {
        setTableBills(prev => {
            const currentBill = prev[tableId] || [];
            const item = currentBill.find(i => i.uniqueId === uniqueId);

            if (!item) return prev;

            const newQuantity = item.quantity + delta;

            if (newQuantity <= 0) {
                // Return stock for the remaining quantity
                returnStockForItems([{ ...item, quantity: item.quantity }]);
                
                const nextBill = currentBill.filter(i => i.uniqueId !== uniqueId);
                if (nextBill.length === 0 && (!tableOrders[tableId] || tableOrders[tableId].length === 0)) {
                    updateTableStatus(tableId, 'free');
                }
                return { ...prev, [tableId]: nextBill };
            } else {
                // Update stock based on delta
                if (delta > 0) {
                    deductStockForOrder([{ ...item, quantity: delta }]);
                } else if (delta < 0) {
                    returnStockForItems([{ ...item, quantity: Math.abs(delta) }]);
                }

                const nextBill = currentBill.map(i =>
                    i.uniqueId === uniqueId ? { ...i, quantity: newQuantity } : i
                );
                return { ...prev, [tableId]: nextBill };
            }
        });
    };

    const removeProductFromBill = (tableId, uniqueId, quantityToRemove) => {
        updateBillQuantity(tableId, uniqueId, -quantityToRemove);
    };

    const selectCustomer = (customer) => {
        setSelectedCustomer(customer);
    };

    const markOrderReady = async (orderId) => {
        try {
            const { error } = await supabase.from('kitchen_orders').update({ status: 'ready' }).eq('id', orderId);
            if (error) throw error;

            setKitchenOrders(prev => prev.map(o =>
                o.id === orderId ? { ...o, status: 'ready', items: (o.items || []).map(i => ({ ...i, itemStatus: 'ready' })) } : o
            ));
        } catch (err) {
            console.error(err);
        }
    };

    const updateKitchenItemStatus = async (orderId, itemUniqueId, newStatus) => {
        try {
            const orderIndex = kitchenOrders.findIndex(o => o.id === orderId);
            if (orderIndex === -1) return;

            const targetOrder = kitchenOrders[orderIndex];
            const updatedItems = targetOrder.items.map(item =>
                item.uniqueId === itemUniqueId ? { ...item, itemStatus: newStatus } : item
            );

            // Check if all items are ready
            const allItemsReady = updatedItems.every(item => item.itemStatus === 'ready');
            const newOrderStatus = allItemsReady ? 'ready' : targetOrder.status;

            const { error } = await supabase.from('kitchen_orders').update({
                items: JSON.stringify(updatedItems),
                status: newOrderStatus
            }).eq('id', orderId);

            if (error) throw error;

            setKitchenOrders(prev => prev.map(o =>
                o.id === orderId ? { ...o, items: updatedItems, status: newOrderStatus } : o
            ));
        } catch (err) {
            console.error("Error updating kitchen item status:", err);
        }
    };

    const removeOrder = async (orderId) => {
        try {
            const { error } = await supabase.from('kitchen_orders').update({ status: 'archived' }).eq('id', orderId);
            if (error) throw error;
            setKitchenOrders(prev => prev.filter(o => o.id !== orderId));
        } catch (err) {
            console.error(err);
        }
    };

    const updateItemNote = (uniqueId, note) => {
        if (!currentTable) return;
        setTableOrders(prev => {
            const currentOrder = prev[currentTable.id] || [];
            const nextOrder = currentOrder.map(item =>
                item.uniqueId === uniqueId ? { ...item, notes: note } : item
            );
            return { ...prev, [currentTable.id]: nextOrder };
        });
    };

    const toggleItemPriority = (uniqueId) => {
        if (!currentTable) return;
        setTableOrders(prev => {
            const currentOrder = prev[currentTable.id] || [];
            const nextOrder = currentOrder.map(item =>
                item.uniqueId === uniqueId ? { ...item, isPriority: !item.isPriority } : item
            );
            return { ...prev, [currentTable.id]: nextOrder };
        });
    };

    const toggleItemToShare = (uniqueId) => {
        if (!currentTable) return;
        setTableOrders(prev => {
            const currentOrder = prev[currentTable.id] || [];
            const nextOrder = currentOrder.map(item =>
                item.uniqueId === uniqueId ? { ...item, isShared: !item.isShared, isIndividual: false } : item
            );
            return { ...prev, [currentTable.id]: nextOrder };
        });
    };

    const toggleItemIndividual = (uniqueId) => {
        if (!currentTable) return;
        setTableOrders(prev => {
            const currentOrder = prev[currentTable.id] || [];
            const nextOrder = currentOrder.map(item =>
                item.uniqueId === uniqueId ? { ...item, isIndividual: !item.isIndividual, isShared: false } : item
            );
            return { ...prev, [currentTable.id]: nextOrder };
        });
    };

    const toggleItemInvitation = (uniqueId) => {
        if (!currentTable) return;
        setTableOrders(prev => {
            const currentOrder = prev[currentTable.id] || [];
            const nextOrder = currentOrder.map(item =>
                item.uniqueId === uniqueId ? { ...item, isInvitation: !item.isInvitation } : item
            );
            return { ...prev, [currentTable.id]: nextOrder };
        });
    };

    const toggleItemInvitationInBill = (uniqueId) => {
        if (!currentTable) return;
        setTableBills(prev => {
            const currentBill = prev[currentTable.id] || [];
            const nextBill = currentBill.map(item =>
                item.uniqueId === uniqueId ? { ...item, isInvitation: !item.isInvitation } : item
            );
            return { ...prev, [currentTable.id]: nextBill };
        });
    };

    const calculateOrderTotal = (items) => {
        return items.reduce((total, item) => total + (item.isInvitation ? 0 : (item.price * item.quantity)), 0);
    };

    const addTable = (zoneId, name, dinersCount = 1, isDrinksOnly = false) => {
        const isDrinks = isDrinksOnly || dinersCount === 0 || dinersCount === '0';
        const newTable = {
            id: `table-${Date.now()}`,
            zoneId,
            name: name || (isDrinks ? 'Solo Bebida' : 'Pedido'),
            status: 'occupied',
            lastActionAt: new Date().toISOString(),
            diners: isDrinks ? 0 : (parseInt(dinersCount) || 1),
            isDrinksOnly: isDrinks,
            orderType: isDrinks ? 'drinks' : 'dining'
        };
        setTables(prev => [...prev, newTable]);
        return newTable;
    };

    const updateTableType = (tableId, isDrinksOnly, dinersCount = 1) => {
        const isDrinks = !!isDrinksOnly;
        const dinersVal = isDrinks ? 0 : Math.max(1, parseInt(dinersCount) || 1);
        const updates = {
            isDrinksOnly: isDrinks,
            orderType: isDrinks ? 'drinks' : 'dining',
            diners: dinersVal
        };
        updateTableDetails(tableId, updates);
    };

    const deleteTable = (tableId) => {
        setTables(prev => prev.filter(t => t.id !== tableId));
        // Cleanup associated data
        setTableOrders(prev => {
            const next = { ...prev };
            delete next[tableId];
            return next;
        });
    };

    const performCashClose = async (totals) => {
        try {
            console.log("DEBUG - performCashClose starting with:", totals);
            const closeRecord = {
                total_efectivo: parseFloat(totals.efectivo || 0),
                total_tarjeta: parseFloat(totals.tarjeta || 0),
                total_ventas: parseFloat(totals.total || 0),
                sales_count: parseInt(totals.salesCount || 0),
                notes: totals.notes || '',
                fondo_caja: parseFloat(totals.fondo_caja || 0)
            };

            let { data, error } = await supabase.from('cash_closes').insert([closeRecord]).select();

            // Fallback for missing columns (fondo_caja or sales_count)
            if (error && (error.message.includes('fondo_caja') || error.message.includes('sales_count')) && (error.message.includes('does not exist') || error.message.includes('schema cache'))) {
                console.warn("Fallback: missing column in cash_closes table, retrying without new columns...");
                const retryRecord = { 
                    total_efectivo: closeRecord.total_efectivo,
                    total_tarjeta: closeRecord.total_tarjeta,
                    total_ventas: closeRecord.total_ventas,
                    notes: closeRecord.notes + (totals.fondo_caja ? ` | Fondo: ${totals.fondo_caja}€` : '')
                };
                const { data: retryData, error: retryError } = await supabase.from('cash_closes').insert([retryRecord]).select();
                data = retryData;
                error = retryError;
            }

            if (error) {
                console.error("DEBUG - performCashClose Supabase Error:", error);
                throw error;
            }

            if (data && data.length > 0) {
                const newClose = {
                    ...data[0],
                    date: new Date(data[0].created_at),
                    efectivo: data[0].total_efectivo,
                    tarjeta: data[0].total_tarjeta,
                    total: data[0].total_ventas,
                    salesCount: data[0].sales_count || totals.salesCount,
                    fondo_caja: data[0].fondo_caja || totals.fondo_caja
                };
                setCashCloses(prev => [newClose, ...prev]);
                return newClose;
            }
        } catch (err) {
            console.error("DEBUG - performCashClose Failure:", err);
            // Return error object for UI feedback
            return { error: err.message || "Error desconocido al guardar el cierre" };
        }
        return null;
    };

    const deleteCashClose = async (closeId) => {
        if (!confirm("⚠️ ¿Estás seguro de que quieres borrar este registro de cierre? Esto NO borrará las ventas, solo permitirá que los datos vuelvan a aparecer en los reportes del día.")) return false;
        try {
            const { error } = await supabase.from('cash_closes').delete().eq('id', closeId);
            if (error) throw error;
            setCashCloses(prev => prev.filter(c => c.id !== closeId));
            return true;
        } catch (err) {
            console.error("Error deleting cash close:", err);
            return false;
        }
    };

    const deleteSale = async (saleId) => {
        try {
            const { error } = await supabase.from('sales').delete().eq('id', saleId);
            if (error) throw error;
            setSalesHistory(prev => prev.filter(s => s.id !== saleId));
            return true;
        } catch (err) {
            console.error("Error deleting sale:", err);
            return false;
        }
    };

    const updateTableDetails = (tableId, updates) => {
        setTables(prev => prev.map(t =>
            t.id === tableId ? { ...t, ...updates } : t
        ));
        setCurrentTable(prev => {
            if (prev && prev.id === tableId) {
                return { ...prev, ...updates };
            }
            return prev;
        });
    };

    const renameTable = async (tableId, newName) => {
        if (!newName || newName.trim() === '') return;
        
        const table = tables.find(t => t.id === tableId);
        if (!table) return;

        const oldName = table.name;
        const trimmedNewName = newName.trim();

        // 1. Update kitchen_orders in Supabase (Realtime will update other devices)
        try {
            await supabase.from('kitchen_orders')
                .update({ table_name: trimmedNewName })
                .eq('table_name', oldName)
                .neq('status', 'completed')
                .neq('status', 'archived');
        } catch (e) {
            console.error("Error updating kitchen orders names:", e);
        }

        // 2. Update local state
        updateTableDetails(tableId, { name: trimmedNewName });
    };

    const updateDiners = (tableId, count) => {
        const num = parseInt(count);
        if (isNaN(num) || num <= 0) {
            updateTableDetails(tableId, { diners: 0, isDrinksOnly: true, orderType: 'drinks' });
        } else {
            updateTableDetails(tableId, { diners: num, isDrinksOnly: false, orderType: 'dining' });
        }
    };

    const requestService = async (tableId, tableName, type) => {
        try {
            const { error } = await supabase.from('service_requests').insert([{
                table_id: tableId,
                table_name: tableName,
                type,
                status: 'pending'
            }]);
            if (error) throw error;
            return true;
        } catch (err) {
            console.error("Error requesting service:", err);
            return false;
        }
    };

    const clearServiceRequest = async (requestId) => {
        try {
            const { error } = await supabase.from('service_requests').update({ status: 'cleared' }).eq('id', requestId);
            if (error) throw error;
            setServiceRequests(prev => prev.filter(r => r.id !== requestId));
            return true;
        } catch (err) {
            console.error("Error clearing service request:", err);
            return false;
        }
    };

    const submitCustomerOrder = async (tableId, tableName, cartItems) => {
        if (!cartItems || cartItems.length === 0) return false;

        // Deduct stock
        deductStockForOrder(cartItems);

        // Filter items for kitchen: exclude drinks and wines
        const kitchenItems = cartItems
            .filter(item => item.category !== 'bebidas' && item.category !== 'vinos')
            .map(item => ({
                ...item,
                itemStatus: 'pending',
                startTime: new Date().toISOString()
            }));

        if (kitchenItems.length > 0) {
            // Save to Supabase (KDS)
            try {
                const { data, error } = await supabase.from('kitchen_orders').insert([{
                    table_name: tableName,
                    items: JSON.stringify(kitchenItems),
                    customer_info: null,
                    status: 'pending'
                }]).select();

                if (!error && data) {
                    const newKo = {
                        ...data[0],
                        items: kitchenItems,
                        timestamp: new Date(data[0].created_at),
                        table: data[0].table_name,
                        customer: null
                    };
                    setKitchenOrders(prev => [...prev, newKo]);
                }
            } catch (err) {
                console.error("Error sending customer order to kitchen:", err);
                return false;
            }
        }

        // Send order payload via service_requests so the real POS can add it to the bill
        try {
            await supabase.from('service_requests').insert([{
                table_id: tableId,
                table_name: tableName,
                type: 'new_order',
                payload: JSON.stringify(cartItems),
                status: 'pending'
            }]);
        } catch (err) {
            console.error("Error sending service request for new order:", err);
        }

        // Update table activity
        updateTableStatus(tableId, 'occupied');

        return true;
    };

    const transferTable = (sourceTableId, targetTableId) => {
        if (sourceTableId === targetTableId) return;

        // 1. Move Orders (Borrador)
        setTableOrders(prev => {
            const next = { ...prev };
            const sourceOrders = next[sourceTableId] || [];
            if (sourceOrders.length > 0) {
                const targetOrders = next[targetTableId] || [];
                next[targetTableId] = [...targetOrders, ...sourceOrders];
            }
            delete next[sourceTableId];
            return next;
        });

        // 2. Move Bills (Enviados)
        setTableBills(prev => {
            const next = { ...prev };
            const sourceBill = next[sourceTableId] || [];
            if (sourceBill.length > 0) {
                const targetBill = next[targetTableId] || [];
                
                // Combine bills matching quantities where possible
                const combined = [...targetBill];
                sourceBill.forEach(sourceItem => {
                   const existing = combined.find(i => i.id === sourceItem.id && !i.isModified && !sourceItem.isModified);
                   if (existing) {
                       existing.quantity += sourceItem.quantity;
                   } else {
                       combined.push({ ...sourceItem });
                   }
                });

                next[targetTableId] = combined;
            }
            delete next[sourceTableId];
            return next;
        });

        // 3. Update Table Status
        const targetTable = tables.find(t => t.id === targetTableId);
        
        setTables(prev => prev.map(t => {
            if (t.id === sourceTableId) {
                return { ...t, status: 'free', lastActionAt: null }; // Free source
            }
            if (t.id === targetTableId) {
                return { ...t, status: 'occupied', lastActionAt: new Date().toISOString() }; // Occupy target
            }
            return t;
        }));
        
        // 4. Update Kitchen Orders (Optional: Change the name of the pending kitchen tickets to the new table)
        if (targetTable) {
             const sourceTableRecord = tables.find(t => t.id === sourceTableId);
             if(sourceTableRecord) {
                 // Best effort local update for kitchen orders (they would need a DB call to be fully effective across devices)
                 setKitchenOrders(prev => prev.map(ko => 
                     ko.table === sourceTableRecord.name ? { ...ko, table: targetTable.name } : ko
                 ));
                 
                 // Async DB update for KDS
                 supabase.from('kitchen_orders')
                     .update({ table_name: targetTable.name })
                     .eq('table_name', sourceTableRecord.name)
                     .then();
             }
        }

        if (currentTable && currentTable.id === sourceTableId) {
            setCurrentTable(null);
        }
    };

    const mergeTables = (sourceTableId, targetTableId) => {
        if (sourceTableId === targetTableId) return;

        const sourceTable = tables.find(t => t.id === sourceTableId);
        const targetTable = tables.find(t => t.id === targetTableId);
        
        if (!sourceTable || !targetTable) return;

        // 1. Move Orders into the Target Table
        setTableOrders(prev => {
            const next = { ...prev };
            const sourceOrders = next[sourceTableId] || [];
            if (sourceOrders.length > 0) {
                const targetOrders = next[targetTableId] || [];
                next[targetTableId] = [...targetOrders, ...sourceOrders];
            }
            delete next[sourceTableId];
            return next;
        });

        // 2. Move Bills into the Target Table
        setTableBills(prev => {
            const next = { ...prev };
            const sourceBill = next[sourceTableId] || [];
            if (sourceBill.length > 0) {
                const targetBill = next[targetTableId] || [];
                const combined = [...targetBill];
                sourceBill.forEach(sourceItem => {
                    const existing = combined.find(i => i.id === sourceItem.id && !i.isModified && !sourceItem.isModified);
                    if (existing) {
                        existing.quantity += sourceItem.quantity;
                    } else {
                        combined.push({ ...sourceItem });
                    }
                });
                next[targetTableId] = combined;
            }
            delete next[sourceTableId];
            return next;
        });

        // 3. Update Kitchen Orders names temporarily
        setKitchenOrders(prev => prev.map(ko => 
            (ko.table === sourceTable.name) ? { ...ko, table: targetTable.name } : ko
        ));
        
        // Async DB update for KDS
        supabase.from('kitchen_orders')
            .update({ table_name: targetTable.name })
            .eq('table_name', sourceTable.name)
            .then();

        // 4. Link Tables (source -> target) and Update Name
        setTables(prev => {
            const sourceT = prev.find(t => t.id === sourceTableId);
            const targetT = prev.find(t => t.id === targetTableId);
            if (!sourceT || !targetT) return prev;

            const sourceNum = sourceT.name.replace(/[^\d]/g, '');
            const targetCurrentName = targetT.name;
            const originalName = targetT.originalName || targetT.name;
            
            // Generate composite name: "Mesa 1/5" or "Mesa 1/2/5"
            // We take the existing name of target, extract the numbers, and add the new one
            const prefix = originalName.match(/^[^\d]*/) ? originalName.match(/^[^\d]*/)[0] : 'Mesa ';
            const targetNums = targetCurrentName.replace(prefix, '').split('/');
            if (!targetNums.includes(sourceNum)) {
                targetNums.unshift(sourceNum);
            }
            const newCompositeName = `${prefix}${targetNums.join('/')}`;
            const updatedTarget = { 
                ...targetT, 
                status: 'occupied', 
                name: newCompositeName, 
                originalName: originalName,
                lastActionAt: new Date().toISOString() 
            };

            if (currentTable && currentTable.id === sourceTableId) {
                setCurrentTable(updatedTarget);
            }

            return prev.map(t => {
                if (t.id === sourceTableId) {
                    return { ...t, status: 'occupied', linkedTo: targetTableId };
                }
                if (t.id === targetTableId) {
                    return updatedTarget;
                }
                return t;
            });
        });
    };

    const splitTable = (tableId) => {
        const table = tables.find(t => t.id === tableId);
        if (!table) return;

        // If it's a "slave" table, just unlink it
        if (table.linkedTo) {
            const targetId = table.linkedTo;
            setTables(prev => {
                const sourceT = prev.find(t => t.id === tableId);
                const targetT = prev.find(t => t.id === targetId);
                if (!sourceT || !targetT) return prev;

                const sourceNum = sourceT.name.replace(/[^\d]/g, '');
                const originalName = targetT.originalName || targetT.name;
                const prefix = originalName.match(/^[^\d]*/) ? originalName.match(/^[^\d]*/)[0] : 'Mesa ';
                
                // Remove the source number from the composite target name
                const targetNums = targetT.name.replace(prefix, '').split('/').filter(n => n !== sourceNum);
                const newName = targetNums.length > 0 ? `${prefix}${targetNums.join('/')}` : originalName;

                return prev.map(t => {
                    if (t.id === tableId) return { ...t, linkedTo: null, status: 'free' };
                    if (t.id === targetId) return { ...t, name: newName };
                    return t;
                });
            });
            return;
        }

        // If it's a "master" table, unlink everyone pointing to it and restore name
        setTables(prev => prev.map(t => 
            (t.linkedTo === tableId || t.id === tableId) 
                ? { ...t, linkedTo: null, status: 'free', name: t.originalName || t.name } 
                : t
        ));

        if (currentTable && currentTable.id === tableId) {
            setCurrentTable(null);
        }
    };

    return (
        <OrderContext.Provider value={{
            order,
            bill,
            tables,
            tableOrders,
            tableBills,
            kitchenOrders,
            currentTable,
            selectedCustomer,
            selectTable,
            selectCustomer,
            addToOrder,
            removeFromOrder,
            updateQuantity,
            updateItemNote,
            toggleItemPriority,
            toggleItemToShare,
            toggleItemIndividual,
            toggleItemInvitation,
            toggleItemInvitationInBill,
            clearOrder,
            calculateTotal: () => calculateOrderTotal(order),
            calculateBillTotal: (items = null) => {
                if (items) return calculateOrderTotal(items);
                if (!currentTable) return 0;
                const rawBill = (tableBills[currentTable.id] || []).filter(i => i.id !== 'payment-credit' && i.category !== 'Pagos');
                const bTotal = calculateOrderTotal(rawBill);
                const paid = tablePaidAmounts[currentTable.id] || 0;
                return Math.max(0, bTotal - paid);
            },
            sendToKitchen,
            submitCustomerOrder,
            updateKitchenItemStatus,
            markOrderReady,
            closeTable,
            closeTableMixed,
            forceClearTable,
            deletedBillsLog,
            recoverDeletedBill,
            payPartialTable,
            payValuePartialTable,
            tablePaidAmounts,
            getTablePendingBalance,
            calculateOrderTotal,
            removeProductFromBill,
            updateBillQuantity,
            removeOrder,
            addTable,
            renameTable,
            deleteTable,
            deleteSale,
            updateTableDetails,
            syncStatus,
            isLoading,
            salesHistory,
            cashCloses,
            serviceRequests,
            requestService,
            clearServiceRequest,
            reservations, // Also expose reservations here for convenience
            activeQrAlert,
            setActiveQrAlert,
            transferTable,
            mergeTables,
            splitTable,
            deleteCashClose,
            performCashClose,
            syncWithCloud,
            updateDiners,
            updateTableType,
            offlineSales,
            syncOfflineSales,
            // --- BACKUP & RECOVERY ---
            saveEmergencyBackup: () => {
                const snapshot = {
                    tables,
                    tableOrders,
                    tableBills,
                    timestamp: new Date().toISOString()
                };
                safeSetItem('manalu_emergency_backup', JSON.stringify(snapshot));
                // Optional: Mirror to cloud
                supabase.from('service_requests').insert([{
                    table_id: 'SYSTEM',
                    table_name: 'BACKUP_SNAPSHOT',
                    type: 'system_backup',
                    payload: JSON.stringify(snapshot),
                    status: 'pending'
                }]).then();
                console.log("💾 Backup de emergencia guardado.");
            },
            restoreFromBackup: (backupData) => {
                if (!backupData) return false;
                try {
                    if (backupData.tables) setTables(backupData.tables);
                    if (backupData.tableOrders) setTableOrders(backupData.tableOrders);
                    if (backupData.tableBills) setTableBills(backupData.tableBills);
                    return true;
                } catch (e) {
                    console.error("Error al restaurar backup:", e);
                    return false;
                }
            }
        }}>
            {children}
        </OrderContext.Provider>
    );
};
