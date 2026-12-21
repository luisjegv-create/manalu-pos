import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useInventory } from '../context/InventoryContext';
import { useOrder } from '../context/OrderContext';
import { useCustomers } from '../context/CustomerContext';
import { categories } from '../data/products';
import { isDrinksOnlyTable } from '../utils/orderClassification';
import {
    ArrowLeft,
    Trash2,
    Search,
    X,
    Wine,
    Plus,
    Minus,
    User,
    Star,
    Utensils,
    Send,
    Printer,
    CreditCard,
    FileText,
    MessageSquare,
    Banknote,
    Camera,
    Layers,
    ClipboardList,
    LayoutGrid,
    RefreshCw,
    Move,
    RotateCcw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { printBillTicket, printServiceTickets } from '../utils/printHelpers';
import { compressImage } from '../utils/imageHelpers';
import DeletedBillsModal from '../components/TPV/DeletedBillsModal';

// Modular Components
import CategoryTabs from '../components/TPV/CategoryTabs';
import ProductGrid from '../components/TPV/ProductGrid';
import OrderSummary from '../components/TPV/OrderSummary';
import PaymentModal from '../components/TPV/PaymentModal';
import PartialPaymentModal from '../components/TPV/PartialPaymentModal';
import ModifierModal from '../components/TPV/ModifierModal';
import ProductEditorModal from '../components/TPV/ProductEditorModal';

const BarTapas = () => {
    const navigate = useNavigate();
    const { salesProducts, ingredients, addProductWithRecipe, getProductCost, restaurantInfo: contextRestaurantInfo, checkProductAvailability, loading: inventoryLoading, forceSync, isSyncing } = useInventory();

    // Safety fallback for restaurant info
    const restaurantInfo = contextRestaurantInfo || {
        name: 'Luis Jesus García-Valcárcel López-Tofiño',
        businessName: 'Manalú "La Taberna"',
        address: 'Calle Principal, 123',
        nif: 'B12345678',
        logo: '/logo-principal.png'
    };
    const [searchParams] = useSearchParams();
    const {
        order,
        bill,
        addToOrder,
        removeFromOrder,
        updateQuantity,
        updateItemNote,
        toggleItemPriority,
        toggleItemToShare,
        toggleItemIndividual,
        toggleItemInvitation,
        toggleItemInvitationInBill,
        calculateTotal,
        calculateBillTotal,
        sendToKitchen,
        closeTable,
        payPartialTable,
        payValuePartialTable,
        calculateOrderTotal,
        removeProductFromBill,
        currentTable,
        tableBills, // Added to fix the reference error
        tableOrders, // Added to fix the reference error
        tablePaidAmounts,
        getTablePendingBalance,
        closeTableMixed,
        selectTable, // Added selectTable
        selectedCustomer,
        selectCustomer,
        serviceRequests, // Added serviceRequests
        clearServiceRequest, // Added clearServiceRequest
        reservations,
        forceClearTable,
        updateBillQuantity,
        updateDiners,
        renameTable,
        offlineSales,
        syncOfflineSales,
        deletedBillsLog = [],
        recoverDeletedBill
    } = useOrder();
    const { customers } = useCustomers();
    const [activeCategory, setActiveCategory] = useState('raciones');
    const [activeSubcategory, setActiveSubcategory] = useState(null);

    const [showTrashModal, setShowTrashModal] = useState(false);
    const [showCustomerSearch, setShowCustomerSearch] = useState(false);
    const [customerSearchQuery, setCustomerSearchQuery] = useState('');
    const [showTicket, setShowTicket] = useState(false);
    const [editingNoteId, setEditingNoteId] = useState(null);
    const [noteDraft, setNoteDraft] = useState('');
    const [qrOrderAlert, setQrOrderAlert] = useState(null);

    // Mobile Responsiveness State
    const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
    const [showOrderMobile, setShowOrderMobile] = useState(false);
    const [mobileActiveTab, setMobileActiveTab] = useState('menu'); // 'tables', 'menu', 'order'
    const [showMobileSearch, setShowMobileSearch] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isEditMode, setIsEditMode] = useState(false);

    useEffect(() => {
        const handleResize = () => {
            setIsMobile(window.innerWidth < 1024);
            if (window.innerWidth >= 1024) setShowOrderMobile(false);
        };
        window.addEventListener('resize', handleResize);

        return () => {
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    // Quick Mode Effect (Takeaway / Barra Rapida)
    const [quickTabs, setQuickTabs] = useState(() => {
        const saved = localStorage.getItem('manalu_quick_tabs');
        return saved ? JSON.parse(saved) : [{ id: 'direct-sale-1', name: 'Pedido 1' }];
    });

    useEffect(() => {
        localStorage.setItem('manalu_quick_tabs', JSON.stringify(quickTabs));
    }, [quickTabs]);

    useEffect(() => {
        const mode = searchParams.get('mode');
        if (mode === 'quick' && (!currentTable || !currentTable.id.startsWith('direct-sale'))) {
            // Select the last active tab, or the first one
            const activeTab = quickTabs[quickTabs.length - 1];
            selectTable({
                id: activeTab.id,
                name: activeTab.name,
                zone: 'direct',
                status: 'occupied'
            });
        }
    }, [searchParams, currentTable, selectTable, quickTabs]);

    const handleCreateTab = () => {
        const nextId = `direct-sale-${Date.now()}`;
        const nextNumber = quickTabs.length + 1;
        const newTab = { id: nextId, name: `Pedido ${nextNumber}` };
        setQuickTabs([...quickTabs, newTab]);
        selectTable({
            id: newTab.id,
            name: newTab.name,
            zone: 'direct',
            status: 'occupied'
        });
    };

    const handleSwitchTab = (tab) => {
        selectTable({
            id: tab.id,
            name: tab.name,
            zone: 'direct',
            status: 'occupied'
        });
    };

    const closeTabFallback = (tabId) => {
        // Find if it was a quick tab and we need to remove it
        if (tabId.startsWith('direct-sale')) {
            setQuickTabs(prev => {
                const nextTabs = prev.filter(t => t.id !== tabId);
                if (nextTabs.length === 0) {
                    // Create a fresh one if all are closed
                    const newId = `direct-sale-${Date.now()}`;
                    return [{ id: newId, name: 'Pedido 1' }];
                }
                return nextTabs;
            });
            // Let the context effect auto-select the new/last tab
        }
    };

    // New Product Creator State
    const [isAddingProduct, setIsAddingProduct] = useState(false);
    const [newProductForm, setNewProductForm] = useState({ name: '', price: 0, category: 'tapas', image: '🍽️', price_type: 'fixed' });
    const [newProductRecipe, setNewProductRecipe] = useState([]);

    // Modifiers State
    const [modifierModal, setModifierModal] = useState({ isOpen: false, product: null, selections: {} });

    // Partial Payment State
    const [partialPaymentModal, setPartialPaymentModal] = useState({
        isOpen: false,
        itemsToPay: []
    });

    // Discount and Invitation state
    const [discountPercent, setDiscountPercent] = useState(0);
    const [isInvitation, setIsInvitation] = useState(false);
    const [isFullInvoice, setIsFullInvoice] = useState(false);
    const [customerTaxData, setCustomerTaxData] = useState({ name: '', nif: '', address: '' });
    const [isClosing, setIsClosing] = useState(false);
    const [isSendingOrder, setIsSendingOrder] = useState(false);

    const handleProductClick = (product) => {
        if (product.price_type === 'weighted') {
            const gramsInput = prompt(`Peso en gramos para "${product.name}" (Precio: ${product.price.toFixed(2)}€/kg):`);
            if (gramsInput === null) return; // Cancelled
            const grams = parseFloat(gramsInput);
            if (isNaN(grams) || grams <= 0) {
                alert("Por favor, introduce un peso válido en gramos.");
                return;
            }
            // Calculate price based on grams: (grams / 1000) * price_per_kg
            const calculatedPrice = (grams / 1000) * product.price;
            
            // Add with calculated price and flag as modified to treat as a unique item
            addToOrder({ 
                ...product, 
                price: calculatedPrice, 
                name: `${product.name} (${grams}g)`,
                isModified: true, // Unique-ify
                weightGrams: grams
            });
            return;
        }

        if (product.modifiers && product.modifiers.length > 0) {
            // Open modal for modifiers
            setModifierModal({
                isOpen: true,
                product: product,
                selections: {} 
            });
        } else {
            // Normal add
            addToOrder(product);
        }
    };

    const handleConfirmModifiers = () => {
        if (!modifierModal.product) return;

        const productToAdd = {
            ...modifierModal.product,
            selectedModifiers: modifierModal.selections
        };

        addToOrder(productToAdd);
        setModifierModal({ isOpen: false, product: null, selections: {} });
    };

    const toggleModifier = (modName, option) => {
        setModifierModal(prev => {

            // Simple radio-like logic for now (one option per modifier group)
            return {
                ...prev,
                selections: { ...prev.selections, [modName]: option }
            };
        });
    };


    const handleConfirmPartialPayment = async (methodOrOptions, maybeMode = 'products', maybeCustomAmountVal = 0) => {
        if (!currentTable || isClosing) return;
        setIsClosing(true);
        let saleData = null;
        let itemsForTicket = [];
        let totalVal = 0;

        const isObjectCall = typeof methodOrOptions === 'object' && methodOrOptions !== null;
        const method = isObjectCall ? methodOrOptions.method : methodOrOptions;
        const mode = isObjectCall ? methodOrOptions.mode : maybeMode;
        const totalToPay = isObjectCall ? methodOrOptions.totalToPay : maybeCustomAmountVal;
        const rawAmountToPay = isObjectCall ? (methodOrOptions.rawAmount || methodOrOptions.totalToPay) : maybeCustomAmountVal;
        const tips = isObjectCall ? (methodOrOptions.tips || 0) : 0;
        const mixedDetails = isObjectCall ? methodOrOptions.mixedDetails : null;
        const cashReceived = isObjectCall ? (methodOrOptions.cashReceived || 0) : 0;
        const change = isObjectCall ? (methodOrOptions.change || 0) : 0;
        const dinerPartText = isObjectCall ? methodOrOptions.dinerPartText : (mode === 'equal' ? 'Partes Iguales' : 'Pago Parcial');

        try {
            if (mode === 'products') {
                itemsForTicket = partialPaymentModal.itemsToPay;
                totalVal = totalToPay > 0 ? totalToPay : calculateOrderTotal(itemsForTicket);
                saleData = await payPartialTable(
                    currentTable.id,
                    itemsForTicket,
                    method,
                    discountPercent,
                    isInvitation,
                    isFullInvoice ? customerTaxData : null,
                    tips,
                    mixedDetails
                );
            } else {
                totalVal = totalToPay;
                itemsForTicket = [{
                    id: 'partial-payment',
                    uniqueId: `partial-${Date.now()}`,
                    name: `PAGO PARCIAL (${dinerPartText})`,
                    price: rawAmountToPay,
                    quantity: 1
                }];
                saleData = await payValuePartialTable(
                    currentTable.id,
                    rawAmountToPay,
                    method,
                    discountPercent,
                    isInvitation,
                    isFullInvoice ? customerTaxData : null,
                    tips,
                    mixedDetails
                );
            }

            if (saleData) {
                const isFullySettled = saleData.remaining !== undefined ? saleData.remaining <= 0.01 : (!bill || bill.length === 0);
                const paymentDetails = {
                    isPartial: true,
                    dinerPartText,
                    method,
                    cashAmount: method === 'Mixto' ? (mixedDetails?.cashAmount || 0) : (method === 'Efectivo' ? totalVal : 0),
                    cardAmount: method === 'Mixto' ? (mixedDetails?.cardAmount || 0) : (method === 'Tarjeta' ? totalVal : 0),
                    cashReceived,
                    change,
                    remainingBalance: saleData.remaining !== undefined ? saleData.remaining : 0,
                    isFinal: isFullySettled
                };

                // Print immediately before state updates and navigation
                printBillTicket(
                    currentTable ? currentTable.name : 'Mesa',
                    itemsForTicket,
                    totalVal,
                    restaurantInfo,
                    discountPercent,
                    isInvitation,
                    saleData.ticket_number || (saleData.id ? saleData.id.slice(-8) : 'PARCIAL'),
                    isFullInvoice ? customerTaxData : null,
                    null,
                    cashReceived,
                    tips,
                    paymentDetails
                );

                setPartialPaymentModal({ isOpen: false, itemsToPay: [] });
                setDiscountPercent(0);
                setIsInvitation(false);
                setIsFullInvoice(false);

                // Delay the navigation if the table was fully paid
                if (isFullySettled) {
                    setTimeout(() => {
                        if (searchParams.get('mode') === 'quick') {
                            closeTabFallback(currentTable.id);
                            navigate('/bar-tapas?mode=quick');
                        } else {
                            navigate('/tables');
                        }
                    }, 500);
                }
            } else {
                alert('No se pudo procesar el pago parcial. Por favor, revisa los datos.');
            }
        } catch (err) {
            console.error("DEBUG - handleConfirmPartialPayment Failure:", err);
            alert(`⚠️ Error al procesar el pago:\n${err.message || 'Error desconocido'}\n\nPor favor, contacta con soporte o revisa la consola.`);
        } finally {
            setIsClosing(false);
        }
    };

    const updatePartialQuantity = (item, delta) => {
        setPartialPaymentModal(prev => {
            const existing = prev.itemsToPay.find(i => i.uniqueId === item.uniqueId);
            const billItem = bill.find(i => i.uniqueId === item.uniqueId);

            if (existing) {
                const newQuantity = Math.max(0, Math.min(billItem.quantity, existing.quantity + delta));
                if (newQuantity === 0) {
                    return { ...prev, itemsToPay: prev.itemsToPay.filter(i => i.uniqueId !== item.uniqueId) };
                }
                return {
                    ...prev,
                    itemsToPay: prev.itemsToPay.map(i => i.uniqueId === item.uniqueId ? { ...i, quantity: newQuantity } : i)
                };
            } else if (delta > 0) {
                return { ...prev, itemsToPay: [...prev.itemsToPay, { ...item, quantity: 1 }] };
            }
            return prev;
        });
    };

    const handleImageUpload = async (e) => {
        const file = e.target.files[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) { // Allow up to 5MB for upload as we'll compress it
                alert("La imagen es demasiado grande (máx 5MB).");
                return;
            }
            try {
                const compressedBase64 = await compressImage(file, 400, 0.6);
                setNewProductForm(prev => ({ ...prev, image: compressedBase64, imageFile: file }));
            } catch (err) {
                console.error("Error compressing image:", err);
                // Fallback to reader if compression fails
                const reader = new FileReader();
                reader.onloadend = () => {
                    setNewProductForm(prev => ({ ...prev, image: reader.result, imageFile: file }));
                };
                reader.readAsDataURL(file);
            }
        }
    };

    const handleSaveNewProduct = () => {
        if (!newProductForm.name || newProductForm.price <= 0) {
            alert('Por favor, introduce un nombre y precio válido.');
            return;
        }
        addProductWithRecipe(newProductForm, newProductRecipe);
        alert(' Producto creado correctamente y añadido a la carta.');
        setIsAddingProduct(false);
        setNewProductForm({ name: '', price: 0, category: activeCategory, image: '🍽️' });
        setNewProductRecipe([]);
        setActiveCategory(newProductForm.category);
    };

    const activeCategoryData = categories.find(cat => cat.id === activeCategory);
    const availableSubcategories = activeCategoryData?.subcategories || [];

    const filteredProducts = salesProducts.filter(p => {
        const matchesCategory = p.category === activeCategory;
        const matchesSubcategory = !activeSubcategory || p.subcategory === activeSubcategory;
        return matchesCategory && matchesSubcategory;
    });

    // Replace uses of setActiveCategory(cat.id) with a wrapper that also resets subcategory
    const handleCategoryChange = (catId) => {
        setActiveCategory(catId);
        setActiveSubcategory(null);
    };


    const handleSendOrder = async (isSilent = false, withoutPrinting = false) => {
        if (order.length === 0 || isSendingOrder) return;
        setIsSendingOrder(true);

        try {
            // Filter items
            const foodItems = order.filter(item => item.category !== 'bebidas' && item.category !== 'vinos');
            const drinkItems = order.filter(item => item.category === 'bebidas' || item.category === 'vinos');

            const tableName = currentTable ? currentTable.name : 'Barra';

            if (!withoutPrinting) {
                // Print combined tickets
                printServiceTickets(tableName, foodItems, drinkItems);
            }

            await sendToKitchen();
            if (!isSilent) {
                // Return to the active tickets screen so they can quickly serve the next customer
                if (searchParams.get('mode') === 'quick') {
                    navigate('/bar-tapas?mode=quick');
                } else {
                    navigate('/tables');
                }
            }
        } catch (err) {
            console.error("Error in handleSendOrder:", err);
            alert("Error al guardar la comanda.");
        } finally {
            setIsSendingOrder(false);
        }
    };

    const handleCloseTable = async (method = 'Efectivo', received = 0, tips = 0) => {
        if (!currentTable || isClosing) return;
        setIsClosing(true);

        try {
            const currentBill = [...bill]; // Snapshot for printing
            const total = totalBill;

            const saleData = await closeTable(currentTable.id, method, discountPercent, isInvitation, isFullInvoice ? customerTaxData : null, tips);
            if (saleData) {
                const paymentDetails = {
                    method,
                    cashAmount: method === 'Efectivo' ? total : 0,
                    cardAmount: method === 'Tarjeta' ? total : 0,
                    cashReceived: received,
                    change: Math.max(0, received - total),
                    remainingBalance: 0,
                    isFinal: true
                };

                // Print final ticket with ID
                printBillTicket(
                    currentTable ? currentTable.name : 'Mesa',
                    currentBill,
                    total,
                    restaurantInfo,
                    discountPercent,
                    isInvitation,
                    saleData.ticket_number || (saleData.id ? saleData.id.slice(-8) : 'FINAL'),
                    isFullInvoice ? customerTaxData : null,
                    null,
                    received,
                    tips,
                    paymentDetails
                );
                setShowTicket(false);
                setDiscountPercent(0);
                setIsInvitation(false);
                setIsFullInvoice(false);

                // Delay navigation to let the print iframe/popup load successfully
                setTimeout(() => {
                    if (searchParams.get('mode') === 'quick') {
                        closeTabFallback(currentTable.id);
                        navigate('/bar-tapas?mode=quick');
                    } else {
                        navigate('/tables');
                    }
                }, 500);
            } else {
                alert('Error al cerrar la mesa.');
            }
        } catch (err) {
            console.error("Error in handleCloseTable:", err);
            alert("Error al cerrar la mesa.");
        } finally {
            setIsClosing(false);
        }
    };

    const handleCloseTableMixed = async (argOrOptions, legacyCardAmount = 0, legacyDiscount = null, legacyInvitation = null, legacyCustomerData = null, legacyTips = 0, legacyCashReceived = 0) => {
        if (!currentTable || isClosing) return;
        setIsClosing(true);

        const isObj = typeof argOrOptions === 'object' && argOrOptions !== null;
        const cashAmount = parseFloat(isObj ? argOrOptions.cashAmount : argOrOptions) || 0;
        const cardAmount = parseFloat(isObj ? argOrOptions.cardAmount : legacyCardAmount) || 0;
        const cashReceived = parseFloat(isObj ? (argOrOptions.cashReceived || 0) : legacyCashReceived) || 0;
        const tips = parseFloat(isObj ? (argOrOptions.tips || 0) : legacyTips) || 0;
        const effDiscount = legacyDiscount !== null && !isObj ? legacyDiscount : discountPercent;
        const effInvitation = legacyInvitation !== null && !isObj ? legacyInvitation : isInvitation;
        const effCustomer = !isObj && legacyCustomerData ? legacyCustomerData : (isFullInvoice ? customerTaxData : null);

        try {
            const currentBill = [...bill];
            const total = cashAmount + cardAmount > 0 ? (cashAmount + cardAmount) : totalBill;

            const saleResult = await closeTableMixed(
                currentTable.id,
                cashAmount,
                cardAmount,
                effDiscount,
                effInvitation,
                effCustomer,
                tips
            );

            if (saleResult && saleResult.sales && saleResult.sales.length > 0) {
                const ticketNums = saleResult.sales.map(s => s.ticket_number).filter(Boolean).join(' / ');
                const paymentDetails = {
                    method: 'Mixto',
                    cashAmount,
                    cardAmount,
                    cashReceived,
                    change: Math.max(0, cashReceived - cashAmount),
                    remainingBalance: 0,
                    isFinal: true
                };

                printBillTicket(
                    currentTable ? currentTable.name : 'Mesa',
                    currentBill,
                    total,
                    restaurantInfo,
                    effDiscount,
                    effInvitation,
                    ticketNums || 'MIXTO',
                    effCustomer,
                    null,
                    cashReceived,
                    tips,
                    paymentDetails
                );

                setShowTicket(false);
                setDiscountPercent(0);
                setIsInvitation(false);
                setIsFullInvoice(false);

                setTimeout(() => {
                    if (searchParams.get('mode') === 'quick') {
                        closeTabFallback(currentTable.id);
                        navigate('/bar-tapas?mode=quick');
                    } else {
                        navigate('/tables');
                    }
                }, 500);
            } else {
                alert('Error al cerrar la mesa con pago mixto.');
            }
        } catch (err) {
            console.error("Error in handleCloseTableMixed:", err);
            alert(`⚠️ Error al cerrar mesa: ${err.message || 'Error desconocido'}`);
        } finally {
            setIsClosing(false);
        }
    };

    const handlePrintPreTicket = () => {
        if (!currentTable || !bill || bill.length === 0) return;
        printBillTicket(
            currentTable.name || 'Mesa',
            bill,
            totalBill,
            restaurantInfo,
            0,
            false,
            'PRE-CUENTA'
        );
    };

    const totalBill = calculateBillTotal();

    // Search Logic (Unified for Mobile Fullscreen and Desktop)
    const filteredProductsBySearch = searchQuery.trim() === ''
        ? []
        : salesProducts.filter(p => String(p.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(searchQuery.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()));

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100vh',
            overflow: 'hidden',
            position: 'relative',
            background: 'var(--color-bg)',
            color: 'var(--color-text-dark)'
        }}>

            {/* MAIN CONTENT AREA */}
            <div style={{
                flex: 1,
                display: 'flex',
                flexDirection: isMobile ? 'column' : 'row',
                overflow: 'hidden',
                paddingBottom: isMobile ? '85px' : 0 // Space for bottom nav
            }}>

                {/* LEFT SECTION: Catalog (Visible on desktop OR mobile 'menu' tab) */}
                {(!isMobile || mobileActiveTab === 'menu' || mobileActiveTab === 'tables') && (
                    <div style={{
                        flex: '1',
                        minWidth: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        borderRight: isMobile ? 'none' : '1px solid var(--glass-border)',
                        overflow: 'hidden'
                    }}>

                        {/* Service Requests Banner */}
                        <AnimatePresence>
                            {serviceRequests.length > 0 && (
                                <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    style={{
                                        overflow: 'hidden',
                                        background: '#fbbf24',
                                        color: '#000',
                                        padding: serviceRequests.length > 0 ? '1rem 2rem' : '0',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '0.5rem',
                                        borderBottom: '2px solid rgba(0,0,0,0.1)'
                                    }}
                                >
                                    {serviceRequests.map(req => (
                                        <div key={req.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <div style={{ fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                {req.type === 'waiter' ? '🛎️ LLAMADA:' : '🧾 CUENTA:'} {req.table_name || `Mesa ${req.table_id}`}
                                            </div>
                                            <button
                                                onClick={() => clearServiceRequest(req.id)}
                                                style={{
                                                    background: 'rgba(0,0,0,0.1)',
                                                    border: '1px solid black',
                                                    padding: '0.25rem 0.75rem',
                                                    borderRadius: '4px',
                                                    cursor: 'pointer',
                                                    fontWeight: 'bold',
                                                    fontSize: '0.8rem'
                                                }}
                                            >
                                                ATENDIDO
                                            </button>
                                        </div>
                                    ))}
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* Quick Order Tabs (Only visible in quick mode) */}
                        {searchParams.get('mode') === 'quick' && (
                            <div style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                padding: '1rem 1.5rem',
                                background: 'rgba(255,255,255,0.02)',
                                borderBottom: '1px solid var(--glass-border)',
                                overflowX: 'auto',
                                scrollbarWidth: 'none',
                                whiteSpace: 'nowrap'
                            }}>
                                {quickTabs.map(tab => {
                                    // Calculate total for this specific tab using context state
                                    const tabBill = tableBills[tab.id] || [];
                                    const tabOrder = tableOrders[tab.id] || [];
                                    const tabTotal = calculateOrderTotal([...tabBill, ...tabOrder]);
                                    const isActive = currentTable?.id === tab.id;

                                    return (
                                        <button
                                            key={tab.id}
                                            onClick={() => handleSwitchTab(tab)}
                                            style={{
                                                padding: '0.75rem 1.25rem',
                                                borderRadius: '8px',
                                                border: isActive ? '2px solid var(--color-primary)' : '1px solid var(--glass-border)',
                                                background: isActive ? 'rgba(59, 130, 246, 0.15)' : 'rgba(0,0,0,0.2)',
                                                color: isActive ? 'var(--color-primary)' : 'var(--color-text-muted)',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'center',
                                                minWidth: '120px',
                                                transition: 'all 0.2s',
                                                fontWeight: isActive ? 'bold' : 'normal'
                                            }}
                                        >
                                            <span style={{ fontSize: '0.9rem' }}>{tab.name}</span>
                                            {tabTotal > 0 && (
                                                <span style={{ fontSize: '1.1rem', marginTop: '0.2rem', color: isActive ? 'var(--color-primary)' : 'var(--color-text)' }}>
                                                    {tabTotal.toFixed(2)}€
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}

                                <button
                                    onClick={handleCreateTab}
                                    style={{
                                        padding: '0.75rem 1.25rem',
                                        borderRadius: '8px',
                                        border: '1px dashed var(--color-primary)',
                                        background: 'transparent',
                                        color: 'var(--color-primary)',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '0.5rem',
                                        minWidth: '120px',
                                        minHeight: '62px',
                                        transition: 'all 0.2s',
                                        fontWeight: 'bold'
                                    }}
                                >
                                    <Plus size={20} /> Nuevo
                                </button>
                            </div>
                        )}

                        <header className="header-card" style={{
                            padding: '0.75rem 1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'space-between', flexWrap: 'wrap'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                <button
                                    onClick={() => searchParams.get('mode') === 'quick' ? navigate('/') : navigate('/tables')}
                                    style={{
                                        display: 'flex', alignItems: 'center', gap: '0.5rem',
                                        background: 'var(--color-primary)', color: 'white',
                                        border: 'none', padding: '0.8rem 1.2rem', borderRadius: '12px',
                                        fontSize: '1.1rem', fontWeight: 'bold', cursor: 'pointer',
                                        boxShadow: '0 4px 15px rgba(59, 130, 246, 0.3)'
                                    }}
                                >
                                    <ArrowLeft size={24} /> <span>{searchParams.get('mode') === 'quick' ? 'Ventas' : 'Mesas'}</span>
                                </button>
                                <img src="/logo_new.png" alt="Logo" style={{ height: '50px', objectFit: 'contain' }} />
                                <div>
                                    <h1 style={{ margin: 0, fontSize: '1.5rem', color: 'var(--color-text-dark)' }}>
                                        {searchParams.get('mode') === 'quick' ? 'Barra rapida & Takeaway' : 'Gestión por mesas'}
                                    </h1>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                        <span style={{ color: 'var(--color-primary)', fontSize: '0.9rem', fontWeight: 'bold' }}>
                                            {searchParams.get('mode') === 'quick' ? currentTable?.name || 'Venta Directa' : (currentTable ? currentTable.name : 'Mesa no asignada')}
                                        </span>
                                        {currentTable && searchParams.get('mode') !== 'quick' && (
                                            isDrinksOnlyTable(currentTable) ? (
                                                <span style={{
                                                    fontSize: '0.75rem',
                                                    background: 'rgba(168, 85, 247, 0.2)',
                                                    color: '#c084fc',
                                                    padding: '2px 8px',
                                                    borderRadius: '6px',
                                                    border: '1px solid #a855f7',
                                                    fontWeight: 'bold'
                                                }}>
                                                    🍷 Solo Bebida
                                                </span>
                                            ) : (
                                                <span style={{
                                                    fontSize: '0.75rem',
                                                    background: 'rgba(59, 130, 246, 0.15)',
                                                    color: '#60a5fa',
                                                    padding: '2px 8px',
                                                    borderRadius: '6px',
                                                    border: '1px solid rgba(59, 130, 246, 0.3)',
                                                    fontWeight: 'bold'
                                                }}>
                                                    🍽️ Comida • 👥 {currentTable.diners || 1}
                                                </span>
                                            )
                                        )}
                                        {currentTable && searchParams.get('mode') !== 'quick' && (() => {
                                            const todayStr = new Date().toISOString().split('T')[0];
                                            const reservation = reservations.find(r =>
                                                (r.tableId === currentTable.id.toString() || r.tableId === currentTable.id) &&
                                                r.date === todayStr &&
                                                (r.status === 'confirmado' || r.status === 'sentado')
                                            );
                                            if (reservation) {
                                                return (
                                                    <span style={{
                                                        fontSize: '0.8rem',
                                                        background: 'rgba(245, 158, 11, 0.15)',
                                                        color: '#f59e0b',
                                                        padding: '2px 8px',
                                                        borderRadius: '4px',
                                                        border: '1px solid rgba(245, 158, 11, 0.3)',
                                                        fontWeight: 'bold'
                                                    }}>
                                                        RESERVA: {reservation.customerName} ({reservation.time})
                                                    </span>
                                                );
                                            }
                                            return null;
                                        })()}
                                    </div>
                                </div>
                            </div>

                            {/* Quick Mode Button (Added) */}
                            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                                {/* Database/Sync Status Indicator */}
                                <div 
                                    onClick={() => {
                                        const lastError = localStorage.getItem('manalu_last_sync_error');
                                        if (lastError) {
                                            alert(`Detalle del error de sincronización:\n\n${lastError}\n\nIntenta pulsar el botón de sincronización de nuevo.`);
                                        } else {
                                            alert("La sincronización con la base de datos se realizó correctamente. Si aún no ves las imágenes, recarga la página.");
                                        }
                                    }}
                                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', fontSize: '0.75rem', color: 'var(--color-text-muted)', marginRight: '0.5rem', cursor: 'pointer' }}
                                    title="Haz clic para ver el estado detallado de sincronización"
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: isSyncing ? '#f59e0b' : (salesProducts.filter(p => p.image && p.image.startsWith('data:image')).length > 0 ? '#10b981' : '#ef4444') }}></span>
                                        <span style={{ fontWeight: '600', color: isSyncing ? '#f59e0b' : (salesProducts.filter(p => p.image && p.image.startsWith('data:image')).length > 0 ? '#10b981' : '#ef4444') }}>
                                            {isSyncing ? 'Sincronizando...' : (salesProducts.filter(p => p.image && p.image.startsWith('data:image')).length > 0 ? 'Nube con Imágenes' : 'Modo local (Sin imágenes)')}
                                        </span>
                                    </div>
                                    <div style={{ opacity: 0.7, fontSize: '0.65rem', marginTop: '0.1rem' }}>
                                        Fotos: {salesProducts.filter(p => p.image && p.image.startsWith('data:image')).length}
                                    </div>
                                </div>
                                {offlineSales && offlineSales.length > 0 && (
                                    <button
                                        onClick={() => {
                                            if (window.confirm(`Tienes ${offlineSales.length} ventas guardadas localmente (sin conexión) pendientes de subir a la nube.\n\n¿Quieres intentar sincronizarlas ahora?`)) {
                                                syncOfflineSales();
                                            }
                                        }}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.35rem',
                                            background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                                            border: 'none',
                                            color: 'white',
                                            borderRadius: '8px',
                                            padding: '0.4rem 0.8rem',
                                            fontSize: '0.8rem',
                                            fontWeight: 'bold',
                                            cursor: 'pointer',
                                            boxShadow: '0 4px 10px rgba(245, 158, 11, 0.3)'
                                        }}
                                        title="Haz clic para sincronizar ventas pendientes"
                                    >
                                        <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: 'white' }}></span>
                                        <span>{offlineSales.length} Offline</span>
                                    </button>
                                )}
                                {/* Sync Button */}
                                <button
                                    onClick={forceSync}
                                    disabled={isSyncing}
                                    title="Forzar lectura de productos"
                                    style={{
                                        background: isSyncing ? 'rgba(59, 130, 246, 0.2)' : 'rgba(59, 130, 246, 0.1)',
                                        border: '1px solid #3b82f6',
                                        color: '#3b82f6',
                                        borderRadius: '8px',
                                        padding: '0.5rem',
                                        cursor: isSyncing ? 'wait' : 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    <RefreshCw size={20} className={isSyncing ? "spin-animation" : ""} />
                                </button>
                                {/* Papelera de Comandas Button */}
                                <button
                                    onClick={() => setShowTrashModal(true)}
                                    title="Papelera de seguridad y recuperación de comandas borradas"
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.4rem',
                                        background: deletedBillsLog?.length > 0 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(255, 255, 255, 0.05)',
                                        border: deletedBillsLog?.length > 0 ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid rgba(255, 255, 255, 0.1)',
                                        color: deletedBillsLog?.length > 0 ? '#f87171' : '#94a3b8',
                                        padding: '0.5rem 0.8rem',
                                        borderRadius: '8px',
                                        fontSize: '0.82rem',
                                        fontWeight: 'bold',
                                        cursor: 'pointer'
                                    }}
                                >
                                    <RotateCcw size={15} />
                                    <span>Papelera ({deletedBillsLog?.length || 0})</span>
                                </button>
                                {/* Desktop Search Bar */}
                                {!isMobile && (
                                    <div style={{ position: 'relative', marginRight: '0.5rem' }}>
                                        <Search size={22} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-primary)' }} />
                                        <input
                                            autoFocus
                                            type="text"
                                            placeholder="Buscar producto..."
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            style={{
                                                padding: '0.75rem 2.5rem 0.75rem 3rem',
                                                borderRadius: '12px',
                                                border: '2px solid var(--color-primary)',
                                                background: 'var(--color-bg)',
                                                color: 'var(--color-text)',
                                                fontSize: '1.1rem',
                                                width: '180px',
                                                outline: 'none',
                                                boxShadow: '0 0 10px rgba(59, 130, 246, 0.3)',
                                                transition: 'all 0.3s ease'
                                            }}
                                        />
                                        {searchQuery && (
                                            <button
                                                onClick={() => setSearchQuery('')}
                                                style={{
                                                    position: 'absolute',
                                                    right: '0.75rem',
                                                    top: '50%',
                                                    transform: 'translateY(-50%)',
                                                    background: 'transparent',
                                                    border: 'none',
                                                    color: 'var(--color-text-muted)',
                                                    cursor: 'pointer',
                                                    padding: '0.4rem',
                                                    borderRadius: '50%',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    transition: 'background 0.2s'
                                                }}
                                            >
                                                <X size={16} />
                                            </button>
                                        )}
                                    </div>
                                )}

                                {/* Removed Mobile Search Button from here */}
                                <button
                                    onClick={() => setIsEditMode(!isEditMode)}
                                    className="btn-primary"
                                    style={{
                                        background: isEditMode ? 'var(--color-primary)' : 'rgba(255,255,255,0.05)',
                                        border: `1px solid ${isEditMode ? 'var(--color-primary)' : 'rgba(255,255,255,0.2)'}`,
                                        color: isEditMode ? 'white' : 'var(--color-text-muted)',
                                        borderRadius: '8px',
                                        padding: '0.5rem 1rem',
                                        fontWeight: 'bold',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.5rem',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    <Move size={18} /> {isMobile ? '' : (isEditMode ? 'Hecho' : 'Ordenar')}
                                </button>
                                <button
                                    onClick={() => setIsAddingProduct(true)}
                                    className="btn-primary"
                                    style={{
                                        background: 'rgba(16, 185, 129, 0.2)',
                                        border: '1px solid #10b981',
                                        color: '#10b981',
                                        borderRadius: '8px',
                                        padding: '0.5rem 1rem',
                                        fontWeight: 'bold',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.5rem'
                                    }}
                                >
                                    <Plus size={18} /> {isMobile ? '' : 'Crear Producto'}
                                </button>
                            </div>
                        </header>

                        {/* Full Width Mobile Search Button */}
                        {isMobile && (
                            <div style={{ padding: '0.75rem 1.5rem', background: 'var(--color-bg)', borderBottom: '1px solid var(--glass-border)' }}>
                                <button
                                    onClick={() => setShowMobileSearch(true)}
                                    className="btn-primary"
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '0.75rem',
                                        padding: '1rem',
                                        width: '100%',
                                        borderRadius: '12px',
                                        background: 'var(--color-primary)',
                                        color: 'white',
                                        border: 'none',
                                        boxShadow: '0 4px 15px rgba(59, 130, 246, 0.3)',
                                        fontWeight: 'bold',
                                        fontSize: '1.1rem'
                                    }}
                                >
                                    <Search size={24} />
                                    <span>Buscar Producto...</span>
                                </button>
                            </div>
                        )}

                        {/* LEFT SECTION: Categories & Products */}
                        <div style={{ flex: 1, display: 'flex', flexDirection: isMobile ? 'column' : 'row', overflow: 'hidden' }}>
                            <div className="section-border-right">
                                <CategoryTabs
                                    categories={categories}
                                    activeCategory={activeCategory}
                                    setActiveCategory={handleCategoryChange}
                                    isMobile={isMobile}
                                />
                            </div>

                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                                {searchQuery.trim() !== '' && !isMobile ? (
                                    // SEARCH RESULTS VIEW (Desktop)
                                    <div style={{ padding: '1rem', flex: 1, overflowY: 'auto' }}>
                                        <h3 style={{
                                            fontSize: '1.2rem',
                                            margin: '0 0 1rem 0.5rem',
                                            color: 'var(--color-primary)',
                                            borderBottom: '1px solid var(--glass-border)',
                                            paddingBottom: '0.5rem',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.5rem'
                                        }}>
                                            <Search size={20} /> Resultados para "{searchQuery}"
                                        </h3>
                                        {filteredProductsBySearch.length > 0 ? (
                                            <ProductGrid
                                                products={filteredProductsBySearch}
                                                onProductClick={(p) => {
                                                    handleProductClick(p);
                                                    setSearchQuery(''); // Optional: clear search after adding
                                                }}
                                                getProductCost={getProductCost}
                                                checkProductAvailability={checkProductAvailability}
                                                isEditMode={isEditMode}
                                            />
                                        ) : (
                                            <div style={{ textAlign: 'center', color: 'var(--color-text-muted)', padding: '3rem 1rem' }}>
                                                <Search size={48} style={{ opacity: 0.2, marginBottom: '1rem' }} />
                                                <p>No se encontraron productos que coincidan con "{searchQuery}"</p>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    // NORMAL CATEGORY VIEW
                                    <>
                                        {availableSubcategories.length > 0 && (
                                            <div style={{
                                        display: 'flex',
                                        gap: '0.4rem',
                                        padding: '0.75rem',
                                        background: 'rgba(255,255,255,0.02)',
                                        borderBottom: '1px solid var(--glass-border)',
                                        overflowX: 'auto',
                                        whiteSpace: 'nowrap',
                                        scrollbarWidth: 'none'
                                    }}>
                                        <button
                                            onClick={() => setActiveSubcategory(null)}
                                            style={{
                                                padding: '0.5rem 1.25rem',
                                                borderRadius: '20px',
                                                border: '1px solid ' + (!activeSubcategory ? 'var(--color-primary)' : 'rgba(255,255,255,0.1)'),
                                                background: !activeSubcategory ? 'linear-gradient(135deg, #3b82f6, #2563eb)' : 'rgba(255,255,255,0.03)',
                                                color: !activeSubcategory ? 'white' : 'var(--color-text-muted)',
                                                cursor: 'pointer',
                                                fontSize: '0.8rem',
                                                fontWeight: 'bold',
                                                transition: 'all 0.2s',
                                                boxShadow: !activeSubcategory ? '0 4px 12px rgba(59, 130, 246, 0.3)' : 'none'
                                            }}
                                        >
                                            Todos
                                        </button>
                                        {availableSubcategories.map(sub => (
                                            <button
                                                key={sub}
                                                onClick={() => setActiveSubcategory(sub)}
                                                style={{
                                                                 padding: '0.5rem 1.25rem',
                                                borderRadius: '20px',
                                                border: '1px solid ' + (activeSubcategory === sub ? 'var(--color-primary)' : 'rgba(255,255,255,0.1)'),
                                                background: activeSubcategory === sub ? 'linear-gradient(135deg, #3b82f6, #2563eb)' : 'rgba(255,255,255,0.03)',
                                                color: activeSubcategory === sub ? 'white' : 'var(--color-text-muted)',
                                                cursor: 'pointer',
                                                fontSize: '0.8rem',
                                                fontWeight: 'bold',
                                                textTransform: 'capitalize',
                                                transition: 'all 0.2s',
                                                boxShadow: activeSubcategory === sub ? '0 4px 12px rgba(59, 130, 246, 0.3)' : 'none'
                                            }}
                                            >
                                                {sub}
                                            </button>
                                        ))}
                                    </div>
                                )}
                                {availableSubcategories.length > 0 && !activeSubcategory ? (
                                    <div style={{ flex: 1, overflowY: 'auto' }}>
                                        {[...availableSubcategories, 'Otros'].map(subcat => {
                                            const subcatProducts = filteredProducts.filter(p =>
                                                subcat === 'Otros'
                                                    ? !availableSubcategories.includes(p.subcategory)
                                                    : p.subcategory === subcat
                                            );

                                            if (subcatProducts.length === 0) return null;

                                            return (
                                                <div key={subcat} style={{ marginBottom: '1.5rem' }}>
                                                    <h3 style={{
                                                        fontSize: '1.2rem',
                                                        margin: '0 0 0.5rem 1rem',
                                                        color: '#fbbf24',
                                                        textTransform: 'uppercase',
                                                        borderBottom: '1px solid rgba(251, 191, 36, 0.3)',
                                                        paddingBottom: '0.2rem'
                                                    }}>
                                                        {subcat}
                                                    </h3>
                                                    <ProductGrid
                                                        products={subcatProducts}
                                                        onProductClick={handleProductClick}
                                                        getProductCost={getProductCost}
                                                        checkProductAvailability={checkProductAvailability}
                                                        isEditMode={isEditMode}
                                                    />
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                            <ProductGrid
                                                products={filteredProducts}
                                                onProductClick={handleProductClick}
                                                getProductCost={getProductCost}
                                                checkProductAvailability={checkProductAvailability}
                                                isEditMode={isEditMode}
                                            />
                                        )}
                                    </>
                                )}
                                
                                {!inventoryLoading && filteredProducts.length === 0 && searchQuery.trim() === '' && (
                                    <div style={{
                                        flex: 1,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '1.5rem',
                                        padding: '2rem',
                                        textAlign: 'center',
                                        color: 'var(--color-text-muted)'
                                    }}>
                                        <div style={{ fontSize: '4rem', opacity: 0.3 }}>🍽️</div>
                                        <div>
                                            <h3 style={{ color: 'var(--color-text-dark)', marginBottom: '0.5rem' }}>No hay productos en "{activeCategory}"</h3>
                                            <p style={{ maxWidth: '300px', margin: '0 auto' }}>Si crees que esto es un error, comprueba tu conexión a internet o intenta recargar la página.</p>
                                        </div>
                                        <button 
                                            onClick={forceSync}
                                            disabled={isSyncing}
                                            style={{
                                                padding: '0.75rem 2rem',
                                                background: 'var(--color-primary)',
                                                color: 'white',
                                                border: 'none',
                                                borderRadius: '12px',
                                                fontWeight: 'bold',
                                                cursor: isSyncing ? 'wait' : 'pointer',
                                                boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.5rem',
                                                opacity: isSyncing ? 0.7 : 1
                                            }}
                                        >
                                            <RefreshCw size={18} className={isSyncing ? "spin-animation" : ""} />
                                            {isSyncing ? 'Sincronizando...' : 'Recargar Productos'}
                                        </button>
                                    </div>
                                )}
                            </div>

                        </div>
                    </div>
                )}

                {/* RIGHT SECTION: Order Summary (Modular Redesign) */}
                {(!isMobile || mobileActiveTab === 'order') && (
                    <OrderSummary
                        isMobile={isMobile}
                        showOrderMobile={isMobile ? mobileActiveTab === 'order' : showOrderMobile}
                        setShowOrderMobile={(val) => isMobile ? setMobileActiveTab(val ? 'order' : 'menu') : setShowOrderMobile(val)}
                        selectedCustomer={selectedCustomer}
                        selectCustomer={selectCustomer}
                        showCustomerSearch={showCustomerSearch}
                        setShowCustomerSearch={setShowCustomerSearch}
                        customerSearchQuery={customerSearchQuery}
                        setCustomerSearchQuery={setCustomerSearchQuery}
                        customers={customers}
                        salesProducts={salesProducts}
                        addToOrder={addToOrder}
                        order={order}
                        bill={bill}
                        calculateTotal={calculateTotal}
                        calculateBillTotal={calculateBillTotal}
                        removeFromOrder={removeFromOrder}
                        updateQuantity={updateQuantity}
                        updateItemNote={updateItemNote}
                        toggleItemPriority={toggleItemPriority}
                        toggleItemToShare={toggleItemToShare}
                        toggleItemIndividual={toggleItemIndividual}
                        toggleItemInvitation={toggleItemInvitation}
                        toggleItemInvitationInBill={toggleItemInvitationInBill}
                        editingNoteId={editingNoteId}
                        setEditingNoteId={setEditingNoteId}
                        noteDraft={noteDraft}
                        setNoteDraft={setNoteDraft}
                        handleSendOrder={handleSendOrder}
                        setIsPaymentModalOpen={setShowTicket}
                        setPartialPaymentModal={setPartialPaymentModal}
                        handlePrintPreTicket={handlePrintPreTicket}
                        handleCloseTable={handleCloseTable}
                        currentTable={currentTable}
                        forceClearTable={forceClearTable}
                        updateBillQuantity={updateBillQuantity}
                        updateDiners={updateDiners}
                        renameTable={renameTable}
                        tablePaidAmount={tablePaidAmounts[currentTable?.id] || 0}
                        pendingBalance={getTablePendingBalance(currentTable?.id)}
                        isClosing={isClosing}
                        isSendingOrder={isSendingOrder}
                    />
                )}
            </div>

            {/* MOBILE BOTTOM NAVIGATION */}
            {isMobile && (
                <div style={{
                    position: 'fixed',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: '85px',
                    background: 'var(--color-surface)',
                    borderTop: '1px solid var(--border-strong)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-around',
                    zIndex: 100,
                    paddingBottom: 'env(safe-area-inset-bottom)',
                    boxShadow: '0 -10px 25px rgba(0,0,0,0.15)'
                }}>
                    <button
                        onClick={() => searchParams.get('mode') === 'quick' ? navigate('/') : navigate('/tables')}
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '0.4rem',
                            background: 'none',
                            border: 'none',
                            color: 'var(--color-text-muted)',
                            fontSize: '0.9rem'
                        }}
                    >
                        <Layers size={28} />
                        <span>{searchParams.get('mode') === 'quick' ? 'Inicio' : 'Mesas'}</span>
                    </button>

                    <button
                        onClick={() => setMobileActiveTab('menu')}
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '0.4rem',
                            background: 'none',
                            border: 'none',
                            color: mobileActiveTab === 'menu' ? 'var(--color-primary)' : 'var(--color-text-muted)',
                            fontSize: '0.9rem',
                            fontWeight: mobileActiveTab === 'menu' ? 'bold' : 'normal'
                        }}
                    >
                        <LayoutGrid size={28} />
                        <span>Carta</span>
                    </button>

                    <button
                        onClick={() => setMobileActiveTab('order')}
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '0.4rem',
                            background: 'none',
                            border: 'none',
                            color: mobileActiveTab === 'order' ? 'var(--color-primary)' : 'var(--color-text-muted)',
                            fontSize: '0.9rem',
                            fontWeight: mobileActiveTab === 'order' ? 'bold' : 'normal',
                            position: 'relative'
                        }}
                    >
                        <ClipboardList size={28} />
                        <span>Comanda</span>
                        {order.length > 0 && (
                            <span style={{
                                position: 'absolute',
                                top: '-8px',
                                right: '10px',
                                background: '#ef4444',
                                color: 'white',
                                fontSize: '0.75rem',
                                padding: '2px 6px',
                                borderRadius: '10px',
                                fontWeight: 'bold',
                                minWidth: '18px',
                                boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                            }}>
                                {order.length}
                            </span>
                        )}
                    </button>

                    <button
                        onClick={() => {
                            setMobileActiveTab('order');
                        }}
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '0.4rem',
                            background: 'none',
                            border: 'none',
                            color: 'var(--color-text-muted)',
                            fontSize: '0.9rem'
                        }}
                    >
                        <CreditCard size={28} />
                        <span>Cobrar</span>
                    </button>
                </div>
            )}
            {/* TICKET / CHECKOUT MODAL */}
            <PaymentModal
                isOpen={showTicket}
                onClose={() => { setShowTicket(false); setDiscountPercent(0); setIsInvitation(false); }}
                currentTable={currentTable}
                bill={bill}
                calculateBillTotal={calculateBillTotal}
                restaurantInfo={restaurantInfo}
                discountPercent={discountPercent}
                setDiscountPercent={setDiscountPercent}
                isInvitation={isInvitation}
                setIsInvitation={setIsInvitation}
                isFullInvoice={isFullInvoice}
                setIsFullInvoice={setIsFullInvoice}
                customerTaxData={customerTaxData}
                setCustomerTaxData={setCustomerTaxData}
                removeProductFromBill={removeProductFromBill}
                handleCloseTable={handleCloseTable}
                handleCloseTableMixed={handleCloseTableMixed}
                onCloseMixed={handleCloseTableMixed}
                onOpenSplitModal={() => { setShowTicket(false); setPartialPaymentModal({ isOpen: true, itemsToPay: [] }); }}
                tablePaidAmount={tablePaidAmounts[currentTable?.id] || 0}
                isClosing={isClosing}
            />

            {/* Quick Product Creator Modal */}
            <AnimatePresence>
                {isAddingProduct && (
                    <div style={{
                        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100
                    }}>
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="glass-panel"
                            style={{
                                padding: '2rem',
                                width: '90%',
                                maxWidth: '800px',
                                height: '90vh',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '1.5rem',
                                border: '1px solid var(--color-primary)',
                                overflowY: 'auto'
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem' }}>
                                <h2 style={{ margin: 0 }}>Crear Nuevo Producto y Escandallo</h2>
                                <button onClick={() => setIsAddingProduct(false)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}>
                                    <X size={24} />
                                </button>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
                                {/* Left Column: Product Details */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    <h3 style={{ color: 'var(--color-primary)' }}>1. Datos del Producto</h3>

                                    <div>
                                        <label>Nombre</label>
                                        <input
                                            type="text"
                                            value={newProductForm.name}
                                            onChange={(e) => setNewProductForm({ ...newProductForm, name: e.target.value })}
                                            className="glass-panel"
                                            style={{ width: '100%', padding: '0.75rem', marginTop: '0.5rem', color: 'white' }}
                                            placeholder="Ej: Plato Principal"
                                        />
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div>
                                            <label>Precio (€)</label>
                                            <input
                                                type="number"
                                                value={newProductForm.price}
                                                onChange={(e) => setNewProductForm({ ...newProductForm, price: parseFloat(e.target.value) || 0 })}
                                                className="glass-panel"
                                                style={{ width: '100%', padding: '0.75rem', marginTop: '0.5rem', color: 'white' }}
                                            />
                                        </div>
                                        <div>
                                            <label>Icono</label>
                                            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                                <input
                                                    type="text"
                                                    value={newProductForm.image}
                                                    onChange={(e) => setNewProductForm({ ...newProductForm, image: e.target.value })}
                                                    className="glass-panel"
                                                    style={{ width: '60px', padding: '0.75rem', marginTop: '0.5rem', color: 'white', textAlign: 'center', fontSize: '1.2rem' }}
                                                    placeholder="🍽️"
                                                />
                                                <div style={{ display: 'flex', gap: '0.25rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                                                    {['🍺', '🍷', '🍖', '🥘', '🍲', '🥗', '🥪', '🥔', '🍰', '☕', '🥤'].map(emoji => (
                                                        <button
                                                            key={emoji}
                                                            onClick={() => setNewProductForm({ ...newProductForm, image: emoji })}
                                                            style={{
                                                                background: 'rgba(255,255,255,0.1)',
                                                                border: 'none',
                                                                borderRadius: '4px',
                                                                cursor: 'pointer',
                                                                fontSize: '1.2rem',
                                                                padding: '0.25rem'
                                                            }}
                                                        >
                                                            {emoji}
                                                        </button>
                                                    ))}
                                                </div>
                                                <div style={{ marginTop: '1rem' }}>
                                                    <label className="btn-secondary" style={{ width: '100%', padding: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', cursor: 'pointer', border: '1px dashed var(--glass-border)' }}>
                                                        <Camera size={18} /> Hacer Foto / Subir
                                                        <input type="file" hidden accept="image/*" capture="environment" onChange={handleImageUpload} />
                                                    </label>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div>
                                        <label>Categoría</label>
                                        <select
                                            value={newProductForm.category}
                                            onChange={(e) => setNewProductForm({ ...newProductForm, category: e.target.value })}
                                            className="glass-panel"
                                            style={{ width: '100%', padding: '0.75rem', marginTop: '0.5rem', color: 'white', background: '#1e293b' }}
                                        >
                                            {categories.map(cat => (
                                                <option key={cat.id} value={cat.id}>{cat.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                {/* Right Column: Recipe Builder */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    <h3 style={{ color: '#10b981' }}>2. Escandallo (Receta)</h3>

                                    <div style={{ background: 'rgba(0,0,0,0.3)', padding: '1rem', borderRadius: '8px', minHeight: '200px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        {newProductRecipe.length === 0 ? (
                                            <p style={{ color: 'gray', textAlign: 'center', marginTop: '2rem' }}>Añade ingredientes abajo</p>
                                        ) : (
                                            newProductRecipe.map((item, idx) => {
                                                const ing = ingredients.find(i => i.id === item.ingredientId);
                                                return (
                                                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #333', paddingBottom: '0.5rem' }}>
                                                        <span style={{ fontSize: '0.9rem' }}>{ing?.name || 'Desconocido'}</span>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                            <input
                                                                type="number"
                                                                value={item.quantity}
                                                                onChange={(e) => {
                                                                    const updated = [...newProductRecipe];
                                                                    updated[idx].quantity = parseFloat(e.target.value) || 0;
                                                                    setNewProductRecipe(updated);
                                                                }}
                                                                style={{ width: '60px', padding: '0.25rem', background: '#333', border: 'none', color: 'white', textAlign: 'center' }}
                                                            />
                                                            <span style={{ fontSize: '0.8rem', color: 'gray' }}>{ing?.unit}</span>
                                                            <button
                                                                onClick={() => setNewProductRecipe(prev => prev.filter((_, i) => i !== idx))}
                                                                style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer' }}
                                                            >
                                                                <Trash2 size={16} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>

                                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto' }}>
                                        <select
                                            id="ing-select"
                                            className="glass-panel"
                                            style={{ flex: 1, padding: '0.5rem', color: 'white', background: '#1e293b' }}
                                        >
                                            <option value="">Seleccionar ingrediente...</option>
                                            {ingredients.map(ing => (
                                                <option key={ing.id} value={ing.id}>{ing.name} ({ing.unit})</option>
                                            ))}
                                        </select>
                                        <button
                                            className="btn-primary"
                                            onClick={() => {
                                                const select = document.getElementById('ing-select');
                                                const val = select.value;
                                                if (val) {
                                                    setNewProductRecipe(prev => [...prev, { ingredientId: val, quantity: 1 }]);
                                                    select.value = "";
                                                }
                                            }}
                                        >
                                            <Plus size={18} />
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div style={{ borderTop: '1px solid var(--glass-border)', paddingTop: '1rem', marginTop: 'auto', display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                                <button
                                    onClick={() => handleSaveNewProduct()}
                                    className="btn-primary"
                                    style={{ padding: '1rem 3rem', fontSize: '1.2rem' }}
                                >
                                    Guardar Producto
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>


            {/* PARTIAL PAYMENT MODAL */}
            <PartialPaymentModal
                isOpen={partialPaymentModal.isOpen}
                onClose={() => setPartialPaymentModal({ isOpen: false, itemsToPay: [] })}
                bill={bill}
                itemsToPay={partialPaymentModal.itemsToPay}
                updatePartialQuantity={updatePartialQuantity}
                discountPercent={discountPercent}
                setDiscountPercent={setDiscountPercent}
                isInvitation={isInvitation}
                setIsInvitation={setIsInvitation}
                isFullInvoice={isFullInvoice}
                setIsFullInvoice={setIsFullInvoice}
                customerTaxData={customerTaxData}
                setCustomerTaxData={setCustomerTaxData}
                handleConfirmPartialPayment={handleConfirmPartialPayment}
                onSelectAllProducts={() => {
                    const selectable = (bill || []).filter(i => i.id !== 'payment-credit' && i.category !== 'Pagos');
                    setPartialPaymentModal(prev => ({ ...prev, itemsToPay: selectable.map(i => ({ ...i })) }));
                }}
                onClearSelectedProducts={() => setPartialPaymentModal(prev => ({ ...prev, itemsToPay: [] }))}
                isClosing={isClosing}
                currentTable={currentTable}
                tablePaidAmount={tablePaidAmounts[currentTable?.id] || 0}
                pendingBalance={getTablePendingBalance(currentTable?.id)}
            />
            <AnimatePresence>
                {modifierModal.isOpen && modifierModal.product && (
                    <div style={{
                        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(5px)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200
                    }}>
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="glass-panel"
                            style={{
                                padding: '2rem',
                                width: '90%',
                                maxWidth: '500px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '1.5rem',
                                border: '1px solid var(--color-primary)'
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--glass-border)', paddingBottom: '1rem' }}>
                                <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    {modifierModal.product.image} {modifierModal.product.name}
                                </h2>
                                <button
                                    onClick={() => setModifierModal({ isOpen: false, product: null, selections: {} })}
                                    style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}
                                >
                                    <X size={24} />
                                </button>
                            </div>

                            <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
                                {modifierModal.product.modifiers.map((group, idx) => (
                                    <div key={idx} style={{ marginBottom: '1.5rem' }}>
                                        <h4 style={{ color: 'var(--color-secondary)', marginBottom: '0.75rem', borderBottom: '1px dashed rgba(255,255,255,0.1)', paddingBottom: '0.25rem' }}>
                                            {group.name}
                                        </h4>
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                                            {group.options.map((option, optIdx) => {
                                                const isSelected = modifierModal.selections[group.name] === option;
                                                return (
                                                    <button
                                                        key={optIdx}
                                                        onClick={() => toggleModifier(group.name, option)}
                                                        style={{
                                                            padding: '0.75rem',
                                                            borderRadius: '8px',
                                                            border: isSelected ? '1px solid #10b981' : '1px solid var(--glass-border)',
                                                            background: isSelected ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255,255,255,0.05)',
                                                            color: isSelected ? 'white' : '#94a3b8',
                                                            cursor: 'pointer',
                                                            textAlign: 'left',
                                                            fontWeight: isSelected ? 'bold' : 'normal'
                                                        }}
                                                    >
                                                        {option}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <button
                                className="btn-primary"
                                onClick={handleConfirmModifiers}
                                style={{ padding: '1rem', fontSize: '1.1rem', justifyContent: 'center' }}
                            >
                                Confirmar y Añadir
                            </button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
            {/* MOBILE FULL-SCREEN SEARCH */}
            <AnimatePresence>
                {showMobileSearch && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 20 }}
                        style={{
                            position: 'fixed',
                            inset: 0,
                            background: 'var(--color-bg)',
                            zIndex: 200,
                            display: 'flex',
                            flexDirection: 'column',
                            padding: '1rem'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
                            <div style={{ flex: 1, position: 'relative' }}>
                                <Search size={24} style={{ position: 'absolute', left: '1.25rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-primary)' }} />
                                <input
                                    autoFocus
                                    placeholder="Buscar producto..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    style={{
                                        width: '100%',
                                        padding: '1.25rem 1rem 1.25rem 3.5rem',
                                        background: 'var(--color-surface)',
                                        border: '2px solid var(--color-primary)',
                                        borderRadius: '16px',
                                        color: 'white',
                                        fontSize: '1.25rem',
                                        outline: 'none',
                                        boxShadow: '0 4px 15px rgba(59, 130, 246, 0.2)'
                                    }}
                                />
                            </div>
                            <button
                                onClick={() => {
                                    setShowMobileSearch(false);
                                    setSearchQuery('');
                                }}
                                style={{
                                    padding: '1.25rem',
                                    borderRadius: '16px',
                                    background: 'rgba(239, 68, 68, 0.15)',
                                    color: '#ef4444',
                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                }}
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <div style={{ flex: 1, overflowY: 'auto' }}>
                            {searchQuery.trim() !== '' && (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
                                    {filteredProductsBySearch.map(product => (
                                        <div
                                            key={product.id}
                                            onClick={() => {
                                                handleProductClick(product);
                                                setShowMobileSearch(false);
                                                setSearchQuery('');
                                                setMobileActiveTab('menu');
                                            }}
                                            style={{
                                                padding: '1rem',
                                                background: 'var(--color-surface)',
                                                borderRadius: '16px',
                                                border: '1px solid var(--glass-border)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'center',
                                                gap: '0.5rem',
                                                textAlign: 'center'
                                            }}
                                        >
                                            <div style={{ fontSize: '2rem' }}>{product.image}</div>
                                            <div style={{ fontWeight: 'bold', fontSize: '0.9rem' }}>{product.name}</div>
                                            <div style={{ color: 'var(--color-primary)', fontWeight: 'bold' }}>{product.price.toFixed(2)}€</div>
                                        </div>
                                    ))}
                                    {filteredProductsBySearch.length === 0 && (
                                        <div style={{ gridColumn: 'span 2', textAlign: 'center', color: 'var(--color-text-muted)', marginTop: '2rem' }}>
                                            No se han encontrado productos
                                        </div>
                                    )}
                                </div>
                            )}
                            {searchQuery.trim() === '' && (
                                <div style={{ textAlign: 'center', color: 'var(--color-text-muted)', marginTop: '4rem' }}>
                                    <Search size={48} style={{ opacity: 0.2, marginBottom: '1rem' }} />
                                    <p>Escribe el nombre de un artículo para buscarlo rápidamente</p>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* QR Order Alert Modal */}
            <AnimatePresence>
                {qrOrderAlert && (
                    <div style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.8)',
                        backdropFilter: 'blur(8px)',
                        zIndex: 9999,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '1rem'
                    }}>
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            style={{
                                background: '#1e293b',
                                border: '2px solid #fbbf24',
                                borderRadius: '24px',
                                padding: '2rem',
                                maxWidth: '400px',
                                width: '100%',
                                textAlign: 'center',
                                boxShadow: '0 20px 50px rgba(0,0,0,0.5), 0 0 0 4px rgba(251, 191, 36, 0.2)'
                            }}
                        >
                            <div style={{
                                width: '64px',
                                height: '64px',
                                borderRadius: '50%',
                                background: 'rgba(251, 191, 36, 0.2)',
                                color: '#fbbf24',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                margin: '0 auto 1.5rem auto'
                            }}>
                                <Send size={32} />
                            </div>
                            <h2 style={{ color: 'white', marginBottom: '0.5rem', fontSize: '1.5rem' }}>¡Nuevo Pedido Digital!</h2>
                            <p style={{ color: '#94a3b8', marginBottom: '2rem', fontSize: '1.1rem' }}>
                                La <strong style={{ color: '#fbbf24' }}>{qrOrderAlert.tableName}</strong> acaba de enviar una comanda desde su móvil.
                            </p>
                            <button
                                onClick={() => setQrOrderAlert(null)}
                                className="pulse-yellow"
                                style={{
                                    width: '100%',
                                    padding: '1rem',
                                    background: '#fbbf24',
                                    color: 'black',
                                    border: 'none',
                                    borderRadius: '16px',
                                    fontWeight: 'bold',
                                    fontSize: '1.1rem',
                                    cursor: 'pointer'
                                }}
                            >
                                Entendido
                            </button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <DeletedBillsModal
                isOpen={showTrashModal}
                onClose={() => setShowTrashModal(false)}
                deletedBills={deletedBillsLog}
                onRecover={recoverDeletedBill}
            />
        </div>
    );
};

export default BarTapas;
