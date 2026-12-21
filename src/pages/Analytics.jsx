import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    LayoutDashboard,
    FileText,
    UtensilsCrossed,
    Wallet,
    ArrowLeft,
    TrendingUp,
    Users,
    DollarSign,
    ChevronRight,
    Search,
    Download,
    CheckCircle,
    AlertCircle,
    Info,
    Menu,
    Trash2,
    Printer,
    Receipt,
    Calendar,
    X as CloseIcon,
    Calculator,
    Coins,
    Plus,
    Sun,
    Moon,
    Clock,
    Zap
} from 'lucide-react';
import CashCalculator from '../components/CashCalculator';
import { useOrder } from '../context/OrderContext';
import { useInventory } from '../context/InventoryContext';
import { printBillTicket, printCashCloseTicket } from '../utils/printHelpers';
import ExpenseManagement from '../components/Inventory/ExpenseManagement';
import StaffExpensesManagement from '../components/Inventory/StaffExpensesManagement';
import { isDrinksOnlySale } from '../utils/orderClassification';

const SidebarItem = ({ id, icon: Icon, label, activeSection, setActiveSection, colors }) => (
    <button
        onClick={() => setActiveSection(id)}
        style={{
            display: 'flex', alignItems: 'center', gap: '0.75rem',
            width: '100%', padding: '1rem',
            background: activeSection === id ? colors.primary : 'transparent',
            color: activeSection === id ? 'white' : colors.textMuted,
            border: 'none', borderRadius: '12px', cursor: 'pointer',
            fontWeight: activeSection === id ? '700' : '500',
            transition: 'all 0.2s',
            boxShadow: activeSection === id ? '0 4px 12px rgba(59, 130, 246, 0.25)' : 'none'
        }}
    >
        <Icon size={20} />
        <span>{label}</span>
        {activeSection === id && <ChevronRight size={16} style={{ marginLeft: 'auto' }} />}
    </button>
);

const Analytics = () => {
    const navigate = useNavigate();
    const { salesHistory, cashCloses, performCashClose, deleteSale, deleteCashClose, syncWithCloud, syncStatus } = useOrder();
    const { salesProducts, getProductCost, expenses, addExpense, deleteExpense, restaurantInfo } = useInventory();

    const getLocalDateKey = useCallback((dateInput = new Date()) => {
        const d = new Date(dateInput);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }, []);

    const [activeSection, setActiveSection] = useState('dashboard'); // dashboard | sales | menu | cash
    const [dateRange, setDateRange] = useState('today');
    const [salesTypeFilter, setSalesTypeFilter] = useState('all'); // 'all' | 'dining' | 'drinks'
    const [startDate, setStartDate] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    const [endDate, setEndDate] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    const [searchTerm, setSearchTerm] = useState('');
    const [startHour, setStartHour] = useState(0);
    const [endHour, setEndHour] = useState(23);

    // Quick Service Review states (e.g. "Viernes Tarde", "Sábado Mañana")
    const [serviceSplitHour, setServiceSplitHour] = useState(() => {
        const saved = parseInt(localStorage.getItem('manalu_service_split_hour'), 10);
        return !isNaN(saved) && saved >= 15 && saved <= 20 ? saved : 18;
    });
    const [selectedServiceDay, setSelectedServiceDay] = useState(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    const [selectedServiceShift, setSelectedServiceShift] = useState(() => {
        return new Date().getHours() >= 18 ? 'evening' : 'morning';
    }); // 'morning' | 'evening' | 'full'

    useEffect(() => {
        localStorage.setItem('manalu_service_split_hour', String(serviceSplitHour));
    }, [serviceSplitHour]);

    const getServiceBounds = useCallback((dateStr, shift, splitHr = serviceSplitHour) => {
        const [y, m, d] = (dateStr || getLocalDateKey()).split('-').map(Number);
        const start = new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
        const end = new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999);

        if (shift === 'morning') {
            start.setHours(6, 0, 0, 0);
            end.setHours(splitHr - 1, 59, 59, 999);
        } else if (shift === 'evening') {
            // Includes after-midnight sales up to 05:59 of the next day (hospitality night shift)
            start.setHours(splitHr, 0, 0, 0);
            end.setDate(end.getDate() + 1);
            end.setHours(5, 59, 59, 999);
        } else {
            // Full hospitality day: 06:00 to 05:59 next morning
            start.setHours(6, 0, 0, 0);
            end.setDate(end.getDate() + 1);
            end.setHours(5, 59, 59, 999);
        }
        return { start, end };
    }, [serviceSplitHour, getLocalDateKey]);

    const formatServiceDayLabel = useCallback((dateStr) => {
        if (!dateStr) return '';
        const [y, m, d] = dateStr.split('-').map(Number);
        const dt = new Date(y, (m || 1) - 1, d || 1);
        const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const fullDayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
        const monthNames = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
        const todayKey = getLocalDateKey(new Date());
        const yest = new Date();
        yest.setDate(yest.getDate() - 1);
        const yestKey = getLocalDateKey(yest);
        return {
            short: dateStr === todayKey ? `Hoy (${dayNames[dt.getDay()]} ${d})` : dateStr === yestKey ? `Ayer (${dayNames[dt.getDay()]} ${d})` : `${dayNames[dt.getDay()]} ${d}/${String(m).padStart(2, '0')}`,
            full: `${fullDayNames[dt.getDay()]} ${d} ${monthNames[(m || 1) - 1]}`,
            dayShort: `${dayNames[dt.getDay()]} ${d}`
        };
    }, [getLocalDateKey]);

    const selectedServiceLabel = useMemo(() => {
        const dayInfo = formatServiceDayLabel(selectedServiceDay);
        const shiftName = selectedServiceShift === 'morning'
            ? `Mañana / Comidas (06:00 - ${String(serviceSplitHour - 1).padStart(2, '0')}:59)`
            : selectedServiceShift === 'evening'
                ? `Tarde / Noche (${String(serviceSplitHour).padStart(2, '0')}:00 - 05:59)`
                : 'Jornada Completa (06:00 - 05:59)';
        return `${dayInfo.full} · ${shiftName}`;
    }, [selectedServiceDay, selectedServiceShift, serviceSplitHour, formatServiceDayLabel]);

    // Precompute recent 10 days breakdown (morning vs evening) for instant 1-click access
    const recentServiceSummaries = useMemo(() => {
        const days = [];
        const base = new Date();
        for (let i = 0; i < 10; i++) {
            const dt = new Date(base);
            dt.setDate(base.getDate() - i);
            const dateStr = getLocalDateKey(dt);
            const mBounds = getServiceBounds(dateStr, 'morning', serviceSplitHour);
            const eBounds = getServiceBounds(dateStr, 'evening', serviceSplitHour);

            let morningRev = 0, morningCount = 0;
            let eveningRev = 0, eveningCount = 0;

            (salesHistory || []).forEach(s => {
                const sd = new Date(s.date);
                if (sd >= mBounds.start && sd <= mBounds.end) {
                    morningRev += parseFloat(s.total || s.total_amount || 0) || 0;
                    morningCount += 1;
                } else if (sd >= eBounds.start && sd <= eBounds.end) {
                    eveningRev += parseFloat(s.total || s.total_amount || 0) || 0;
                    eveningCount += 1;
                }
            });

            const labels = formatServiceDayLabel(dateStr);
            days.push({
                dateStr,
                shortLabel: labels.short,
                fullLabel: labels.full,
                dayShort: labels.dayShort,
                morningRev,
                morningCount,
                eveningRev,
                eveningCount,
                totalRev: morningRev + eveningRev,
                totalCount: morningCount + eveningCount
            });
        }
        return days;
    }, [salesHistory, serviceSplitHour, getLocalDateKey, getServiceBounds, formatServiceDayLabel]);

    // Selected day's morning/evening summary (works even for older dates picked in the date picker)
    const activeDayServiceBreakdown = useMemo(() => {
        const existing = recentServiceSummaries.find(d => d.dateStr === selectedServiceDay);
        if (existing) return existing;
        const mBounds = getServiceBounds(selectedServiceDay, 'morning', serviceSplitHour);
        const eBounds = getServiceBounds(selectedServiceDay, 'evening', serviceSplitHour);
        let morningRev = 0, morningCount = 0, eveningRev = 0, eveningCount = 0;
        (salesHistory || []).forEach(s => {
            const sd = new Date(s.date);
            if (sd >= mBounds.start && sd <= mBounds.end) {
                morningRev += parseFloat(s.total || s.total_amount || 0) || 0;
                morningCount += 1;
            } else if (sd >= eBounds.start && sd <= eBounds.end) {
                eveningRev += parseFloat(s.total || s.total_amount || 0) || 0;
                eveningCount += 1;
            }
        });
        const labels = formatServiceDayLabel(selectedServiceDay);
        return {
            dateStr: selectedServiceDay,
            shortLabel: labels.short,
            fullLabel: labels.full,
            dayShort: labels.dayShort,
            morningRev, morningCount, eveningRev, eveningCount,
            totalRev: morningRev + eveningRev,
            totalCount: morningCount + eveningCount
        };
    }, [recentServiceSummaries, selectedServiceDay, salesHistory, serviceSplitHour, getServiceBounds, formatServiceDayLabel]);

    // Recent active services list (chips like "Sáb 19 · Tarde", "Sáb 19 · Mañana", "Vie 18 · Tarde")
    const recentActiveServices = useMemo(() => {
        const chips = [];
        recentServiceSummaries.forEach(day => {
            if (day.eveningCount > 0) {
                chips.push({
                    key: `${day.dateStr}-evening`,
                    dateStr: day.dateStr,
                    shift: 'evening',
                    title: `${day.dayShort} · Tarde`,
                    revenue: day.eveningRev,
                    count: day.eveningCount
                });
            }
            if (day.morningCount > 0) {
                chips.push({
                    key: `${day.dateStr}-morning`,
                    dateStr: day.dateStr,
                    shift: 'morning',
                    title: `${day.dayShort} · Mañana`,
                    revenue: day.morningRev,
                    count: day.morningCount
                });
            }
        });
        return chips.slice(0, 8);
    }, [recentServiceSummaries]);

    const handleSelectQuickService = (dateStr, shift) => {
        setSelectedServiceDay(dateStr);
        setSelectedServiceShift(shift);
        setDateRange('quick_service');
    };

    // Products Sold Sorting & Filtering
    const [productSortField, setProductSortField] = useState('sold'); // sold | revenue | profit | name
    const [productSortAsc, setProductSortAsc] = useState(false);
    const [productSearch, setProductSearch] = useState('');

    // State for invoice generation and expanding sales
    const [invoiceModal, setInvoiceModal] = useState({ isOpen: false, sale: null, customerData: { name: '', nif: '', address: '' } });
    const [expandedSale, setExpandedSale] = useState(null);

    // Start / End Service States & Handlers
    const [serviceStatus, setServiceStatus] = useState(() => {
        const start = localStorage.getItem('manalu_service_start');
        const end = localStorage.getItem('manalu_service_end');
        const isActive = localStorage.getItem('manalu_service_active') === 'true';
        return { start, end, isActive };
    });

    const handleStartService = () => {
        if (confirm('¿Deseas iniciar un nuevo servicio de bar en este momento?')) {
            const nowIso = new Date().toISOString();
            localStorage.setItem('manalu_service_start', nowIso);
            localStorage.removeItem('manalu_service_end');
            localStorage.setItem('manalu_service_active', 'true');
            
            setServiceStatus({
                start: nowIso,
                end: null,
                isActive: true
            });
            setDateRange('service');
        }
    };

    const handleEndService = () => {
        if (confirm('¿Deseas finalizar el servicio de bar actual?')) {
            const nowIso = new Date().toISOString();
            localStorage.setItem('manalu_service_end', nowIso);
            localStorage.setItem('manalu_service_active', 'false');
            
            setServiceStatus(prev => ({
                ...prev,
                end: nowIso,
                isActive: false
            }));
            setDateRange('service');
        }
    };

    // Light Theme Colors
    const colors = useMemo(() => ({
        bg: '#f1f5f9',
        surface: '#ffffff',
        text: '#1e293b',
        textMuted: '#64748b',
        border: 'rgba(0,0,0,0.08)',
        primary: '#4f46e5', // Vibrant Indigo for Card/General
        success: '#059669', // Solid Emerald for Cash
        danger: '#dc2626',
        warning: '#d97706'
    }), []);

    // Mobile Responsiveness
    const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);
    const [showMobileMenu, setShowMobileMenu] = useState(false);

    React.useEffect(() => {
        const handleResize = () => {
            setIsMobile(window.innerWidth < 1024);
            if (window.innerWidth >= 1024) setShowMobileMenu(false);
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    useEffect(() => {
        console.log("Analytics mounted. salesHistory:", salesHistory?.length);
    }, [salesHistory]);

    // --- SHARED HELPERS ---
    const getFilteredSalesInRange = useCallback((unit = 'today', offset = 0, altStart = null, altEnd = null) => {
        if (!salesHistory || !Array.isArray(salesHistory)) return [];

        const now = new Date();
        let start = new Date();
        let end = new Date();

        if (unit === 'quick_service') {
            const [y, m, d] = (selectedServiceDay || getLocalDateKey()).split('-').map(Number);
            const targetDate = new Date(y, (m || 1) - 1, d || 1);
            if (offset > 0) {
                // Compare with the exact same service 7 days earlier (e.g. this Friday evening vs last Friday evening)
                targetDate.setDate(targetDate.getDate() - (offset * 7));
            }
            const targetKey = getLocalDateKey(targetDate);
            const bounds = getServiceBounds(targetKey, selectedServiceShift, serviceSplitHour);
            return salesHistory.filter(s => {
                const sd = new Date(s.date);
                return sd >= bounds.start && sd <= bounds.end;
            });
        }

        if (unit === 'shift') {
            // "Jornada Actual" - since the last Z-report
            if (cashCloses && cashCloses.length > 0) {
                const latestClose = [...cashCloses].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
                start = new Date(latestClose.date);
            } else {
                start = new Date(now);
                start.setHours(0, 0, 0, 0);
            }
            end = new Date(now);
        } else if (unit === 'service') {
            const startStr = localStorage.getItem('manalu_service_start');
            const endStr = localStorage.getItem('manalu_service_end');
            const isActive = localStorage.getItem('manalu_service_active') === 'true';
            if (startStr) {
                start = new Date(startStr);
                end = (endStr && !isActive) ? new Date(endStr) : new Date(now);
            } else {
                start = new Date(now);
                start.setHours(0, 0, 0, 0);
                end = new Date(now);
                end.setHours(23, 59, 59, 999);
            }
        } else if (unit === 'custom') {
            start = new Date(altStart || startDate);
            start.setHours(0,0,0,0);
            end = new Date(altEnd || endDate);
            end.setHours(23,59,59,999);
        } else if (unit === 'today') {
            const shiftDate = new Date(now);
            shiftDate.setDate(now.getDate() - offset);
            start = new Date(shiftDate);
            start.setHours(0, 0, 0, 0);
            end = new Date(shiftDate);
            end.setHours(23, 59, 59, 999);
        } else if (unit === 'all') {
            return salesHistory;
        } else if (unit === 'week') {
            const weekOffset = offset * 7;
            start.setDate(now.getDate() - 7 - weekOffset);
            start.setHours(0, 0, 0, 0);
            end.setDate(now.getDate() - weekOffset);
            end.setHours(23, 59, 59, 999);
        } else if (unit === 'month') {
            start.setMonth(now.getMonth() - offset - 1);
            start.setHours(0, 0, 0, 0);
            end.setMonth(now.getMonth() - offset);
            end.setHours(23, 59, 59, 999);
        }

        return salesHistory.filter(s => {
            const d = new Date(s.date);
            const matchesDate = unit === 'all' || (d >= start && d <= end);
            
            // Hourly filter only applies if we are looking at a specific day or custom range
            // For custom ranges spanning multiple days, it still works but behavior is "every day in that range at those hours"
            const hour = d.getHours();
            const matchesHour = hour >= startHour && hour <= endHour;
            
            return matchesDate && matchesHour;
        });
    }, [salesHistory, startDate, endDate, cashCloses, startHour, endHour, selectedServiceDay, selectedServiceShift, serviceSplitHour, getLocalDateKey, getServiceBounds]);

    const handleDeleteSale = async (id) => {
        if (confirm("¿Estás seguro de que quieres borrar esta venta? Esta acción no se puede deshacer.")) {
            const success = await deleteSale(id);
            if (success) {
                // The history updates automatically via context
            } else {
                alert("Error al borrar la venta.");
            }
        }
    };

    const handleReprint = (sale) => {
        const custData = sale.customer_data ? JSON.parse(sale.customer_data) : null;
        printBillTicket(
            (sale.tableId || 'Venta').toString().replace('table-', 'T'),
            typeof sale.items === 'string' ? JSON.parse(sale.items) : (sale.items || []),
            parseFloat(sale.total || sale.total_amount || 0),
            restaurantInfo || {},
            sale.discount_percent || 0,
            sale.is_invitation || false,
            sale.ticket_number || (sale.id || '').toString().slice(-8),
            custData,
            0.10, // Default tax
            parseFloat(sale.total || 0), // Assuming amount received was at least the total 
            parseFloat(sale.card_tips || 0)
        );
    };

    const filteredSales = useMemo(() => {
        let sales = [];
        if (dateRange === 'shift') sales = getFilteredSalesInRange('shift');
        else if (dateRange === 'yesterday') sales = getFilteredSalesInRange('today', 1);
        else if (dateRange === 'custom') sales = getFilteredSalesInRange('custom');
        else sales = getFilteredSalesInRange(dateRange, 0);

        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            sales = sales.filter(s => 
                (s.ticket_number || '').toLowerCase().includes(term) ||
                (s.tableId || '').toLowerCase().includes(term) ||
                (s.total || 0).toString().includes(term) ||
                (s.id || '').toLowerCase().includes(term)
            );
        }
        return sales;
    }, [dateRange, getFilteredSalesInRange, searchTerm]);

    const comparisonSales = useMemo(() => {
        if (dateRange === 'yesterday') return getFilteredSalesInRange('today', 2);
        if (dateRange === 'custom') return [];
        return getFilteredSalesInRange(dateRange, 1);
    }, [dateRange, getFilteredSalesInRange]);

    const isSingleDay = useMemo(() => {
        return dateRange === 'today' || dateRange === 'yesterday' || dateRange === 'shift' || dateRange === 'service' || (dateRange === 'custom' && startDate === endDate);
    }, [dateRange, startDate, endDate]);

    const handlePrintReport = () => {
        const periodLabel = dateRange === 'quick_service' ? `Servicio ${formatServiceDayLabel(selectedServiceDay).full}` :
                          dateRange === 'shift' ? 'Turno Actual' : 
                          dateRange === 'today' ? 'Hoy' : 
                          dateRange === 'yesterday' ? 'Ayer' : 
                          dateRange === 'service' ? 'Servicio de Bar' : 
                          dateRange === 'custom' ? `Personalizado (${startDate})` : 'Reporte General';
        
        const periodHours = dateRange === 'quick_service'
            ? (selectedServiceShift === 'morning'
                ? `Mañana (06:00 - ${String(serviceSplitHour - 1).padStart(2, '0')}:59)`
                : selectedServiceShift === 'evening'
                    ? `Tarde/Noche (${String(serviceSplitHour).padStart(2, '0')}:00 - 05:59)`
                    : 'Jornada Completa (06:00 - 05:59)')
            : (isSingleDay ? `${startHour.toString().padStart(2, '0')}:00 - ${endHour.toString().padStart(2, '0')}:59` : 'Día Completo');

        const periodInfo = {
            label: periodLabel,
            hours: periodHours
        };

        import('../utils/printHelpers').then(module => {
            module.printDailyReport(dashboardStats, categoryStats, periodInfo, restaurantInfo || {});
        });
    };

    const handlePrintTicketReport = () => {
        const periodLabel = dateRange === 'quick_service' ? `Servicio ${formatServiceDayLabel(selectedServiceDay).full}` :
                          dateRange === 'shift' ? 'Turno Actual' : 
                          dateRange === 'today' ? 'Hoy' : 
                          dateRange === 'yesterday' ? 'Ayer' : 
                          dateRange === 'service' ? 'Servicio de Bar' : 
                          dateRange === 'custom' ? `Personalizado` : 'Reporte General';
        
        const periodHours = dateRange === 'quick_service'
            ? (selectedServiceShift === 'morning'
                ? `Mañana (06:00 - ${String(serviceSplitHour - 1).padStart(2, '0')}:59)`
                : selectedServiceShift === 'evening'
                    ? `Tarde/Noche (${String(serviceSplitHour).padStart(2, '0')}:00 - 05:59)`
                    : 'Jornada Completa')
            : (isSingleDay ? `${startHour.toString().padStart(2, '0')}:00 - ${endHour.toString().padStart(2, '0')}:59` : 'Día Completo');

        const periodInfo = {
            label: periodLabel,
            hours: periodHours
        };

        import('../utils/printHelpers').then(module => {
            module.printDailyTicketReport(dashboardStats, categoryStats, periodProductsSold, periodInfo, restaurantInfo || {});
        });
    };

    // --- DASHBOARD DATA ---
    const dashboardStats = useMemo(() => {
        const getPeriodStats = (sales, exps) => {
            const revenue = sales.reduce((acc, s) => acc + (parseFloat(s.total || s.total_amount) || 0), 0);
            const totalDiscounts = sales.reduce((acc, s) => acc + (parseFloat(s.discount_amount) || 0) + (s.is_invitation ? (parseFloat(s.original_total) || 0) : 0), 0); // Need original_total handled if invitation

            const productCost = sales.reduce((acc, s) => {
                if (!s.items || !Array.isArray(s.items)) return acc;
                return acc + s.items.reduce((itemAcc, item) => {
                    if (item.category === 'Pagos' || item.id === 'mixed-payment-part' || item.isNote) return itemAcc;
                    const cost = item.isWine ? (item.purchasePrice || 0) : getProductCost(item.id);
                    return itemAcc + (cost * (item.quantity || 1));
                }, 0);
            }, 0);
            
            // Separate Sueldos (staff expenses) from other general expenses
            const staffExp = (exps || []).filter(e => e.category === 'Sueldos').reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);
            const otherExp = (exps || []).filter(e => e.category !== 'Sueldos').reduce((acc, e) => acc + (parseFloat(e.amount) || 0), 0);
            const generalExp = staffExp + otherExp;

            return { revenue, productCost, staffExp, otherExp, generalExp, totalDiscounts, net: revenue - productCost - generalExp };
        };

        const getFilteredExpsInRange = (unit = 'today', offset = 0) => {
            const now = new Date();
            let start = new Date();
            let end = new Date();
            start.setHours(0, 0, 0, 0);
            end.setHours(23, 59, 59, 999);

            if (unit === 'quick_service') {
                const [y, m, d] = (selectedServiceDay || getLocalDateKey()).split('-').map(Number);
                start = new Date(y, (m || 1) - 1, (d || 1) - (offset * 7), 0, 0, 0, 0);
                end = new Date(y, (m || 1) - 1, (d || 1) - (offset * 7), 23, 59, 59, 999);
            } else if (unit === 'yesterday') {
                start.setDate(now.getDate() - 1 - offset);
                end.setDate(now.getDate() - 1 - offset);
            } else if (unit === 'today') {
                start.setDate(now.getDate() - offset);
                end.setDate(now.getDate() - offset);
            } else if (unit === 'custom') {
                start = new Date(startDate);
                start.setHours(0, 0, 0, 0);
                end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
            } else if (unit === 'week') {
                start.setDate(now.getDate() - 7 - (offset * 7));
                end.setDate(now.getDate() - (offset * 7));
            } else if (unit === 'month') {
                start.setMonth(now.getMonth() - offset);
                start.setDate(1);
                end.setMonth(now.getMonth() - offset + 1);
                end.setDate(0);
            }

            return expenses.filter(e => {
                const d = new Date(e.date);
                return d >= start && d <= end;
            });
        };

        const currentExps = getFilteredExpsInRange(dateRange, 0);
        const prevExps = getFilteredExpsInRange(dateRange, 1);

        const currentStats = getPeriodStats(filteredSales, currentExps);
        const prevStats = getPeriodStats(comparisonSales, prevExps);

        const totalRevenue = currentStats.revenue;
        const prevRevenue = prevStats.revenue;
        const revenueChange = prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : 0;

        const netProfit = currentStats.net;
        const netChange = Math.abs(prevStats.net) > 0 ? ((currentStats.net - prevStats.net) / Math.abs(prevStats.net)) * 100 : 0;

        const ticketCount = filteredSales.length;
        const prevTicketCount = comparisonSales.length;
        const ticketChange = prevTicketCount > 0 ? ((ticketCount - prevTicketCount) / prevTicketCount) * 100 : 0;

        const avgTicket = ticketCount > 0 ? totalRevenue / ticketCount : 0;
        const prevAvgTicket = prevTicketCount > 0 ? prevRevenue / prevTicketCount : 0;
        const avgChange = prevAvgTicket > 0 ? ((avgTicket - prevAvgTicket) / prevAvgTicket) * 100 : 0;

        // Payment Split
        const cashRaw = filteredSales.reduce((acc, s) => {
            if (s.paymentMethod === 'Efectivo') return acc + (parseFloat(s.total) || 0);
            if (s.paymentMethod === 'Mixto' && s.cash_amount) return acc + (parseFloat(s.cash_amount) || 0);
            return acc;
        }, 0);
        const cardRaw = filteredSales.reduce((acc, s) => {
            if (s.paymentMethod === 'Tarjeta') return acc + (parseFloat(s.total) || 0);
            if (s.paymentMethod === 'Mixto' && s.card_amount) return acc + (parseFloat(s.card_amount) || 0);
            return acc;
        }, 0);
        const cardTipsRaw = filteredSales.reduce((acc, s) => acc + (parseFloat(s.card_tips) || 0), 0);

        // Hourly Heatmap Data (0-23h)
        const hours = new Array(24).fill(0);
        filteredSales.forEach(s => {
            const h = new Date(s.date).getHours();
            hours[h] += (parseFloat(s.total) || 0);
        });
        const maxHour = Math.max(...hours, 1); // Avoid div by 0

        // Separate Dining vs Drinks
        const diningSales = filteredSales.filter(s => !isDrinksOnlySale(s));
        const drinksSales = filteredSales.filter(s => isDrinksOnlySale(s));

        const diningRevenue = diningSales.reduce((acc, s) => acc + (parseFloat(s.total || s.total_amount) || 0), 0);
        const drinksRevenue = drinksSales.reduce((acc, s) => acc + (parseFloat(s.total || s.total_amount) || 0), 0);

        const diningTicketCount = diningSales.length;
        const drinksTicketCount = drinksSales.length;

        // Diners: only dining tables count comensales (respect explicit 0 on secondary mixed-payment parts)
        const getSafeDiners = (s) => (s.diners === 0 || s.diners === '0') ? 0 : (parseInt(s.diners) || 1);
        const diningDiners = diningSales.reduce((acc, s) => acc + getSafeDiners(s), 0);
        const diningAvgTicket = diningTicketCount > 0 ? diningRevenue / diningTicketCount : 0;
        const diningAvgPerDiner = diningDiners > 0 ? diningRevenue / diningDiners : 0;
        const drinksAvgTicket = drinksTicketCount > 0 ? drinksRevenue / drinksTicketCount : 0;

        // Comparison period breakdown
        const prevDiningSales = comparisonSales.filter(s => !isDrinksOnlySale(s));
        const prevDrinksSales = comparisonSales.filter(s => isDrinksOnlySale(s));
        const prevDiningRevenue = prevDiningSales.reduce((acc, s) => acc + (parseFloat(s.total || s.total_amount) || 0), 0);
        const prevDiningTicketCount = prevDiningSales.length;
        const prevDiningDiners = prevDiningSales.reduce((acc, s) => acc + getSafeDiners(s), 0);
        const prevDiningAvgTicket = prevDiningTicketCount > 0 ? prevDiningRevenue / prevDiningTicketCount : 0;
        const prevDiningAvgPerDiner = prevDiningDiners > 0 ? prevDiningRevenue / prevDiningDiners : 0;

        const diningAvgChange = prevDiningAvgTicket > 0 ? ((diningAvgTicket - prevDiningAvgTicket) / prevDiningAvgTicket) * 100 : 0;
        const diningDinersChange = prevDiningDiners > 0 ? ((diningDiners - prevDiningDiners) / prevDiningDiners) * 100 : 0;
        const diningAvgPerDinerChange = prevDiningAvgPerDiner > 0 ? ((diningAvgPerDiner - prevDiningAvgPerDiner) / prevDiningAvgPerDiner) * 100 : 0;

        // Global Diners Stats
        const totalDiners = filteredSales.reduce((acc, s) => acc + (isDrinksOnlySale(s) ? 0 : getSafeDiners(s)), 0);
        const prevTotalDiners = comparisonSales.reduce((acc, s) => acc + (isDrinksOnlySale(s) ? 0 : getSafeDiners(s)), 0);
        const dinersChange = prevTotalDiners > 0 ? ((totalDiners - prevTotalDiners) / prevTotalDiners) * 100 : 0;

        const avgPerDiner = totalDiners > 0 ? totalRevenue / totalDiners : 0;
        const prevAvgPerDiner = prevTotalDiners > 0 ? prevRevenue / prevTotalDiners : 0;
        const avgPerDinerChange = prevAvgPerDiner > 0 ? ((avgPerDiner - prevAvgPerDiner) / prevAvgPerDiner) * 100 : 0;

        return {
            totalRevenue, revenueChange,
            netProfit, netChange,
            ticketCount, ticketChange,
            avgTicket, avgChange,
            totalDiners, dinersChange,
            avgPerDiner, avgPerDinerChange,
            cashRaw, cardRaw, cardTipsRaw,
            totalDiscounts: currentStats.totalDiscounts,
            productCost: currentStats.productCost,
            staffExp: currentStats.staffExp,
            otherExp: currentStats.otherExp,
            hours, maxHour,
            // Separate food tables vs drink-only stats
            diningSales, drinksSales,
            diningRevenue, drinksRevenue,
            diningTicketCount, drinksTicketCount,
            diningDiners, prevDiningDiners,
            diningAvgTicket, prevDiningAvgTicket, diningAvgChange,
            diningAvgPerDiner, prevDiningAvgPerDiner, diningAvgPerDinerChange, diningDinersChange,
            drinksAvgTicket
        };
    }, [filteredSales, comparisonSales, expenses, getProductCost, dateRange, selectedServiceDay, startDate, endDate, getLocalDateKey]);

    const categoryStats = useMemo(() => {
        const stats = {
            'Comida': { revenue: 0, count: 0, color: colors.primary },
            'Bebida': { revenue: 0, count: 0, color: colors.success },
            'Vinos': { revenue: 0, count: 0, color: colors.warning },
            'Otros': { revenue: 0, count: 0, color: colors.textMuted }
        };

        filteredSales.forEach(sale => {
            const items = typeof sale.items === 'string' ? JSON.parse(sale.items || '[]') : (sale.items || []);
            items.forEach(item => {
                if (item.category === 'Pagos' || item.id === 'mixed-payment-part' || item.isNote) return;
                let cat = 'Otros';
                const lowerCat = String(item.category || '').toLowerCase();
                const lowerName = String(item.name || '').toLowerCase();
                
                if (lowerCat.includes('bebida') || lowerCat.includes('refresco')  || lowerCat.includes('café') || lowerCat.includes('cafe') || lowerCat.includes('cerveza') || lowerCat.includes('copa') || lowerCat.includes('agua')) cat = 'Bebida';
                else if (lowerCat.includes('vino')) cat = 'Vinos';
                else if (lowerCat.includes('raciones') || lowerCat.includes('tapas') || lowerCat.includes('comida') || lowerCat.includes('postre') || lowerCat.includes('bocadillo') || lowerCat.includes('bocata') || lowerCat.includes('hamburguesa') || lowerCat.includes('plato') || lowerCat.includes('pescado') || lowerCat.includes('marisco') || lowerCat.includes('carne')) cat = 'Comida';
                else if (lowerName.includes('cerveza') || lowerName.includes('caña') || lowerName.includes('doble')) cat = 'Bebida';
                
                if (!stats[cat]) stats[cat] = { revenue: 0, count: 0, color: colors.textMuted };
                stats[cat].revenue += (parseFloat(item.price) * (item.quantity || 1));
                stats[cat].count += (item.quantity || 1);
            });
        });

        return Object.entries(stats).map(([name, data]) => ({ name, ...data }));
    }, [filteredSales, colors]);

    // --- DAILY EVOLUTION DATA ---
    const dailyEvolution = useMemo(() => {
        const groups = {};
        filteredSales.forEach(sale => {
            const d = new Date(sale.date);
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            const dateStr = `${year}-${month}-${day}`;
            if (!groups[dateStr]) {
                groups[dateStr] = { date: dateStr, revenue: 0, count: 0 };
            }
            groups[dateStr].revenue += parseFloat(sale.total) || 0;
            groups[dateStr].count += 1;
        });
        return Object.values(groups).sort((a, b) => a.date.localeCompare(b.date));
    }, [filteredSales]);

    // --- WEEKDAY STATS DATA ---
    const weekdayStats = useMemo(() => {
        const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const stats = days.map((name, index) => ({ name, index, revenue: 0, count: 0 }));
        filteredSales.forEach(sale => {
            const d = new Date(sale.date);
            const dayIdx = d.getDay();
            stats[dayIdx].revenue += parseFloat(sale.total) || 0;
            stats[dayIdx].count += 1;
        });
        // Return Monday to Sunday order
        return [stats[1], stats[2], stats[3], stats[4], stats[5], stats[6], stats[0]];
    }, [filteredSales]);

    // --- PRODUCTS SOLD DATA ---
    const periodProductsSold = useMemo(() => {
        const productMap = {};
        filteredSales.forEach(sale => {
            const items = typeof sale.items === 'string' ? JSON.parse(sale.items || '[]') : (sale.items || []);
            items.forEach(item => {
                if (!item.id || item.category === 'Pagos' || item.id === 'mixed-payment-part' || item.isNote) return;
                if (!productMap[item.id]) {
                    productMap[item.id] = {
                        id: item.id,
                        name: item.name,
                        category: item.category || 'Otros',
                        sold: 0,
                        revenue: 0,
                        cost: item.isWine ? (item.purchasePrice || 0) : getProductCost(item.id),
                        price: parseFloat(item.price) || 0
                    };
                }
                productMap[item.id].sold += parseInt(item.quantity) || 0;
                productMap[item.id].revenue += (parseInt(item.quantity) || 0) * (parseFloat(item.price) || 0);
            });
        });
        return Object.values(productMap).map(p => {
            const totalCost = p.cost * p.sold;
            const profit = p.revenue - totalCost;
            return {
                ...p,
                totalCost,
                profit
            };
        });
    }, [filteredSales, getProductCost]);

    const sortedPeriodProducts = useMemo(() => {
        let list = [...periodProductsSold];
        if (productSearch) {
            const term = productSearch.toLowerCase();
            list = list.filter(p => p.name.toLowerCase().includes(term) || p.category.toLowerCase().includes(term));
        }
        list.sort((a, b) => {
            let valA = a[productSortField];
            let valB = b[productSortField];
            if (typeof valA === 'string') {
                return productSortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
            }
            return productSortAsc ? valA - valB : valB - valA;
        });
        return list;
    }, [periodProductsSold, productSortField, productSortAsc, productSearch]);

    const exportProductsCSV = () => {
        const headers = ["Producto", "Categoria", "Unidades Vendidas", "Ingresos", "Coste Total", "Margen"];
        const rows = periodProductsSold.sort((a, b) => b.sold - a.sold).map(p => [
            p.name,
            p.category,
            p.sold,
            p.revenue.toFixed(2),
            p.totalCost.toFixed(2),
            p.profit.toFixed(2)
        ]);

        let csvContent = "data:text/csv;charset=utf-8,\uFEFF"
            + headers.join(",") + "\n"
            + rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(",")).join("\n");

        const data = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", data);
        link.setAttribute("download", `productos_vendidos_${dateRange}_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const exportToCSV = () => {
        const headers = ["Fecha", "ID", "Mesa", "Metodo", "Total"];
        const rows = filteredSales.map(s => [
            new Date(s.date).toLocaleString(),
            s.id,
            s.tableId,
            s.paymentMethod,
            s.total
        ]);

        let csvContent = "data:text/csv;charset=utf-8,"
            + headers.join(",") + "\n"
            + rows.map(e => e.join(",")).join("\n");

        const data = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", data);
        link.setAttribute("download", `ventas_${dateRange}_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // --- MENU ENGINEERING DATA ---
    const menuMatrix = useMemo(() => {
        const productStats = {};
        salesProducts.forEach(p => {
            productStats[p.id] = { ...p, sold: 0, revenue: 0, cost: getProductCost(p.id) };
        });

        filteredSales.forEach(sale => {
            const items = typeof sale.items === 'string' ? JSON.parse(sale.items || '[]') : (sale.items || []);
            items.forEach(item => {
                if (productStats[item.id]) {
                    productStats[item.id].sold += item.quantity;
                    productStats[item.id].revenue += item.quantity * item.price;
                }
            });
        });

        const items = Object.values(productStats).filter(i => i.sold > 0); // Only active items
        const totalSold = items.reduce((acc, i) => acc + i.sold, 0);
        const avgPop = items.length ? totalSold / items.length : 0;

        const totalMargin = items.reduce((acc, i) => acc + (i.revenue - (i.cost * i.sold)), 0);
        const avgMargin = totalSold ? totalMargin / totalSold : 0;

        return items.map(item => {
            const itemMargin = item.price - item.cost;
            const isHighPop = item.sold >= avgPop;
            const isHighMargin = itemMargin >= avgMargin;
            let type = 'Perro';
            if (isHighPop && isHighMargin) type = 'Estrella';
            else if (isHighPop) type = 'Vaca Lechera';
            else if (isHighMargin) type = 'Puzzle';
            return { ...item, type, margin: itemMargin };
        }).sort((a, b) => b.revenue - a.revenue);
    }, [filteredSales, salesProducts, getProductCost]);

    const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
    const [showCalculator, setShowCalculator] = useState(false);
    const [countedCash, setCountedCash] = useState(() => localStorage.getItem('manalu_counted_cash') || '');
    const [closeNotes, setCloseNotes] = useState('');
    const [startingCash, setStartingCash] = useState(() => localStorage.getItem('manalu_starting_cash') || '150');

    useEffect(() => {
        if (startingCash !== undefined && startingCash !== null) {
            localStorage.setItem('manalu_starting_cash', startingCash);
        }
    }, [startingCash]);

    useEffect(() => {
        if (countedCash !== undefined && countedCash !== null) {
            localStorage.setItem('manalu_counted_cash', countedCash);
        }
    }, [countedCash]);

    // Quick Expense Modal State
    const [quickExpenseModal, setQuickExpenseModal] = useState({ isOpen: false, type: 'staff' });
    const [quickExpForm, setQuickExpForm] = useState({ concept: '', amount: '', paymentMethod: 'Efectivo', category: 'Sueldos', notes: '' });

    const handleSaveQuickExpense = async (e) => {
        e.preventDefault();
        if (!quickExpForm.concept || !quickExpForm.amount) {
            alert('Por favor, indica el concepto y el importe del gasto.');
            return;
        }
        const amountNum = parseFloat(quickExpForm.amount);
        if (isNaN(amountNum) || amountNum <= 0) {
            alert('El importe debe ser un valor numérico mayor a 0.');
            return;
        }
        const todayStr = new Date().toISOString().split('T')[0];
        await addExpense({
            concept: quickExpForm.concept,
            amount: amountNum,
            category: quickExpenseModal.type === 'staff' ? 'Sueldos' : (quickExpForm.category || 'Varios'),
            date: todayStr,
            paymentMethod: quickExpForm.paymentMethod || 'Efectivo',
            status: 'Pagado',
            notes: quickExpForm.notes || ''
        });

        setQuickExpForm({ concept: '', amount: '', paymentMethod: 'Efectivo', category: 'Sueldos', notes: '' });
        setQuickExpenseModal({ isOpen: false, type: 'staff' });
    };

    // Calculate Today's Expenses Breakdown
    const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
    const todayExpenses = useMemo(() => {
        return (expenses || []).filter(e => {
            if (!e.date) return false;
            const eDate = new Date(e.date).toISOString().split('T')[0];
            return eDate === todayStr;
        });
    }, [expenses, todayStr]);

    const todayStaffExp = useMemo(() => {
        return todayExpenses
            .filter(e => e.category === 'Sueldos')
            .reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
    }, [todayExpenses]);

    const todayOtherExp = useMemo(() => {
        return todayExpenses
            .filter(e => e.category !== 'Sueldos')
            .reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
    }, [todayExpenses]);

    const todayTotalExp = todayStaffExp + todayOtherExp;

    const todayCashExpenses = useMemo(() => {
        return todayExpenses
            .filter(e => String(e.paymentMethod || e.payment_method || 'Efectivo').toLowerCase() === 'efectivo')
            .reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0);
    }, [todayExpenses]);

    const expectedCash = (dashboardStats.cashRaw || 0) + (parseFloat(startingCash) || 0) - todayCashExpenses;
    const discrepancy = parseFloat(countedCash || 0) - expectedCash;
    const realNetProfit = (dashboardStats.totalRevenue || 0) - todayTotalExp;

    return (
        <div style={{ 
            display: 'flex', 
            flexDirection: isMobile ? 'column' : 'row', 
            height: '100vh', 
            background: colors.bg, 
            color: colors.text, 
            overflow: 'hidden',
            fontFamily: "'Inter', sans-serif"
        }}>

            <AnimatePresence>
                {isCloseModalOpen && (
                    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', backdropFilter: 'blur(8px)' }}>
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            style={{ 
                                maxWidth: showCalculator ? '900px' : '550px', 
                                width: '100%', 
                                padding: '2rem', 
                                background: colors.surface, borderRadius: '24px',
                                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
                                border: `1px solid ${colors.border}`,
                                maxHeight: '90vh',
                                overflowY: 'auto',
                                transition: 'max-width 0.3s ease'
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                                <h2 style={{ fontSize: '1.5rem', fontWeight: '900', color: colors.text, margin: 0 }}>Cierre de Caja (Z)</h2>
                                <button 
                                    onClick={() => setIsCloseModalOpen(false)}
                                    style={{ background: 'none', border: 'none', color: colors.textMuted, cursor: 'pointer' }}
                                >
                                    <CloseIcon size={24} />
                                </button>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: showCalculator ? '1fr 1fr' : '1fr', gap: '2rem' }}>
                                {/* Left Side: Summaries and Inputs */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div style={{ padding: '1rem', background: '#f8fafc', borderRadius: '16px', border: `1px solid ${colors.border}` }}>
                                            <div style={{ fontSize: '0.75rem', color: colors.textMuted, fontWeight: '700', textTransform: 'uppercase' }}>Ventas Sistema</div>
                                            <div style={{ fontSize: '1.25rem', fontWeight: '900', color: colors.text }}>{dashboardStats.totalRevenue.toFixed(2)}€</div>
                                        </div>
                                        <div style={{ padding: '1rem', background: '#f8fafc', borderRadius: '16px', border: `1px solid ${colors.border}` }}>
                                            <div style={{ fontSize: '0.75rem', color: colors.textMuted, fontWeight: '700', textTransform: 'uppercase' }}>Cobro Tarjeta</div>
                                            <div style={{ fontSize: '1.25rem', fontWeight: '900', color: colors.primary }}>{dashboardStats.cardRaw.toFixed(2)}€</div>
                                        </div>
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div>
                                            <label style={{ display: 'block', color: colors.textMuted, fontSize: '0.8rem', marginBottom: '0.5rem', fontWeight: '700' }}>FONDO INICIAL (CAMBIO)</label>
                                            <input
                                                type="number"
                                                style={{ 
                                                    width: '100%', padding: '0.85rem', fontSize: '1.1rem', textAlign: 'center', 
                                                    background: '#f8fafc', border: `2px solid ${colors.border}`, 
                                                    borderRadius: '12px', color: colors.primary, outline: 'none', fontWeight: '800'
                                                }}
                                                value={startingCash}
                                                onChange={(e) => setStartingCash(e.target.value)}
                                            />
                                        </div>
                                        <div>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                                <label style={{ color: colors.textMuted, fontSize: '0.8rem', fontWeight: '700' }}>EFECTIVO CONTADO</label>
                                                <button 
                                                    onClick={() => setShowCalculator(!showCalculator)}
                                                    style={{ 
                                                        background: showCalculator ? colors.primary : 'transparent', 
                                                        border: `1px solid ${colors.primary}`,
                                                        color: showCalculator ? 'white' : colors.primary,
                                                        borderRadius: '6px', padding: '2px 8px', fontSize: '0.7rem',
                                                        fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px'
                                                    }}
                                                >
                                                    <Calculator size={12} /> {showCalculator ? 'Ocultar' : 'Calcular'}
                                                </button>
                                            </div>
                                            <input
                                                type="number"
                                                placeholder={`Esperado: ${expectedCash.toFixed(2)}€`}
                                                style={{ 
                                                    width: '100%', padding: '0.85rem', fontSize: '1.1rem', textAlign: 'center', 
                                                    background: '#f8fafc', border: `2px solid ${Math.abs(discrepancy) < 0.05 ? colors.success : (countedCash ? colors.danger : colors.border)}`, 
                                                    borderRadius: '12px', color: colors.success, outline: 'none', fontWeight: '900'
                                                }}
                                                value={countedCash}
                                                onChange={(e) => setCountedCash(e.target.value)}
                                            />
                                        </div>
                                                                 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div style={{
                                            padding: '1rem',
                                            background: Math.abs(discrepancy) < 0.05 ? 'rgba(16, 185, 129, 0.05)' : 'rgba(239, 68, 68, 0.05)',
                                            borderRadius: '16px',
                                            textAlign: 'center',
                                            border: `1px dashed ${Math.abs(discrepancy) < 0.05 ? colors.success : colors.danger}`
                                        }}>
                                            <div style={{ fontSize: '0.75rem', color: colors.textMuted, fontWeight: '700' }}>DESCUADRE DE CAJA</div>
                                            <div style={{ fontSize: '1.4rem', fontWeight: '900', color: Math.abs(discrepancy) < 0.05 ? colors.success : colors.danger }}>
                                                {discrepancy > 0 ? '+' : ''}{discrepancy.toFixed(2)}€
                                            </div>
                                        </div>

                                        <div style={{
                                            padding: '1rem',
                                            background: 'rgba(79, 70, 229, 0.05)',
                                            borderRadius: '16px',
                                            textAlign: 'center',
                                            border: `1px dashed ${colors.primary}`
                                        }}>
                                            <div style={{ fontSize: '0.75rem', color: colors.primary, fontWeight: '700' }}>RECAUDACIÓN A RETIRAR</div>
                                            <div style={{ fontSize: '1.4rem', fontWeight: '900', color: colors.primary }}>
                                                {Math.max(0, parseFloat(countedCash || 0) - parseFloat(startingCash || 0)).toFixed(2)}€
                                            </div>
                                        </div>
                                    </div>

                                    <div>
                                        <label style={{ display: 'block', color: colors.textMuted, fontSize: '0.8rem', marginBottom: '0.5rem', fontWeight: '700' }}>NOTAS / OBSERVACIONES</label>
                                        <textarea
                                            style={{ 
                                                width: '100%', padding: '0.85rem', height: '70px', background: '#f8fafc', 
                                                border: `1px solid ${colors.border}`, borderRadius: '12px', outline: 'none', 
                                                resize: 'none', color: colors.text, fontSize: '0.9rem' 
                                            }}
                                            value={closeNotes}
                                            onChange={(e) => setCloseNotes(e.target.value)}
                                            placeholder="Ej: Cambio ajustado en billetes..."
                                        />
                                    </div>

                                    <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                                        <button
                                            onClick={() => setIsCloseModalOpen(false)}
                                            style={{ 
                                                flex: 1, padding: '1rem', background: 'white', 
                                                border: `1px solid ${colors.border}`, borderRadius: '12px', 
                                                color: colors.textMuted, cursor: 'pointer', fontWeight: '700' 
                                            }}
                                        >
                                            Cerrar
                                        </button>
                                        <button
                                            onClick={async () => {
                                                const finalClose = {
                                                    efectivo: parseFloat(countedCash || 0),
                                                    efectivo_esperado: expectedCash,
                                                    fondo_caja: parseFloat(startingCash || 0),
                                                    tarjeta: dashboardStats.cardRaw,
                                                    cardTips: dashboardStats.cardTipsRaw,
                                                    total: dashboardStats.totalRevenue,
                                                    notes: closeNotes,
                                                    salesCount: dashboardStats.ticketCount
                                                };
                                                const result = await performCashClose(finalClose);
                                                if (result && !result.error) {
                                                    printCashCloseTicket(result, restaurantInfo);
                                                    setIsCloseModalOpen(false);
                                                    localStorage.removeItem('manalu_counted_cash');
                                                    setCountedCash('');
                                                    alert("✅ Cierre Z guardado e impreso correctamente");
                                                } else {
                                                    alert(`❌ Error al guardar el cierre: ${result?.error || "Desconocido"}`);
                                                }
                                            }}
                                            disabled={!countedCash}
                                            style={{ 
                                                flex: 2, padding: '1rem', background: colors.success, 
                                                border: 'none', borderRadius: '12px', color: 'white', 
                                                fontWeight: '900', cursor: 'pointer',
                                                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                                                opacity: !countedCash ? 0.5 : 1
                                            }}
                                        >
                                            REALIZAR CIERRE Z
                                        </button>
                                    </div>                   </div>
                                </div>

                                {/* Right Side: Calculator (Conditional) */}
                                {showCalculator && (
                                    <motion.div
                                        initial={{ opacity: 0, x: 20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        style={{ borderLeft: `1px solid ${colors.border}`, paddingLeft: '1rem' }}
                                    >
                                        <CashCalculator 
                                            colors={colors} 
                                            onTotalChange={(total) => setCountedCash(total > 0 ? total.toString() : '')} 
                                        />
                                    </motion.div>
                                )}
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>


            {/* MOBILE TOP BAR */}
            {isMobile && (
                <div style={{
                    padding: '0.75rem 1rem',
                    background: colors.surface,
                    borderBottom: `1px solid ${colors.border}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    zIndex: 1100,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
                }}>
                    <button
                        onClick={() => setShowMobileMenu(true)}
                        style={{ background: 'none', border: 'none', color: colors.text, cursor: 'pointer' }}
                    >
                        <Menu size={24} />
                    </button>
                    <img src="/logo-principal.png" alt="Logo" style={{ height: '32px' }} />
                    <div style={{ width: '24px' }} /> {/* Spacer */}
                </div>
            )}

            {/* SIDEBAR */}
            <div style={{
                width: isMobile ? '280px' : '260px',
                borderRight: `1px solid ${colors.border}`,
                padding: '1.5rem',
                display: isMobile ? (showMobileMenu ? 'flex' : 'none') : 'flex',
                flexDirection: 'column',
                position: isMobile ? 'fixed' : 'relative',
                top: 0,
                left: 0,
                height: '100%',
                background: colors.surface,
                zIndex: 1000,
                boxShadow: isMobile ? '4px 0 20px rgba(0,0,0,0.1)' : 'none'
            }}>

                {isMobile && (
                    <button
                        onClick={() => setShowMobileMenu(false)}
                        style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'none', border: 'none', color: '#94a3b8' }}
                    >
                        <CloseIcon size={24} />
                    </button>
                )}

                {/* Logo Area (Hidden on mobile as it is in top bar) */}
                {!isMobile && (
                    <div style={{ marginBottom: '2rem', display: 'flex', justifyContent: 'center' }}>
                        <img src="/logo-principal.png" alt="Logo" style={{ width: '120px', opacity: 0.9 }} />
                    </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '2.5rem', color: colors.primary, paddingLeft: '0.5rem' }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(59, 130, 246, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <TrendingUp size={18} />
                    </div>
                    <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '800', color: colors.text }}>Manalu Intel</h2>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
                    <SidebarItem id="dashboard" icon={LayoutDashboard} label="Dashboard" activeSection={activeSection} setActiveSection={setActiveSection} colors={colors} />
                    <SidebarItem id="daily_control" icon={Calculator} label="Control Diario & Balance" activeSection={activeSection} setActiveSection={setActiveSection} colors={colors} />
                    <SidebarItem id="sales" icon={Receipt} label="Ventas" activeSection={activeSection} setActiveSection={setActiveSection} colors={colors} />
                    <SidebarItem id="products" icon={UtensilsCrossed} label="Prod. Vendidos" activeSection={activeSection} setActiveSection={setActiveSection} colors={colors} />
                    <SidebarItem id="menu" icon={TrendingUp} label="Ingeniería Menú" activeSection={activeSection} setActiveSection={setActiveSection} colors={colors} />
                    <SidebarItem id="cash" icon={Wallet} label="Caja y Z" activeSection={activeSection} setActiveSection={setActiveSection} colors={colors} />
                    <SidebarItem id="expenses" icon={DollarSign} label="Gastos Gral." activeSection={activeSection} setActiveSection={setActiveSection} colors={colors} />
                    <SidebarItem id="staff_expenses" icon={Users} label="Gastos Personal" activeSection={activeSection} setActiveSection={setActiveSection} colors={colors} />
                </div>

                <button
                    onClick={() => navigate('/tables')}
                    style={{
                        marginTop: 'auto', display: 'flex', alignItems: 'center', gap: '0.75rem',
                        background: 'transparent', border: `1px solid ${colors.border}`, color: colors.textMuted,
                        padding: '1rem', borderRadius: '12px', cursor: 'pointer',
                        fontWeight: '700', fontSize: '1rem', transition: 'all 0.2s'
                    }}
                    onMouseOver={(e) => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.color = colors.text; }}
                    onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = colors.textMuted; }}
                >
                    <ArrowLeft size={18} /> Volver al TPV
                </button>
            </div>

            {/* OVERLAY FOR MOBILE SIDEBAR */}
            {isMobile && showMobileMenu && (
                <div
                    onClick={() => setShowMobileMenu(false)}
                    style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 999 }}
                />
            )}

            {/* MAIN CONTENT */}
            <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '1rem' : '2rem' }}>

                {/* HEADER & DATE FILTER */}
                <header style={{
                    display: 'flex',
                    flexDirection: isMobile ? 'column' : 'row',
                    justifyContent: 'space-between',
                    alignItems: isMobile ? 'stretch' : 'center',
                    marginBottom: '2.5rem',
                    gap: '1.5rem'
                }}>
                    <div>
                        <h1 style={{ margin: 0, fontSize: isMobile ? '1.75rem' : '2.25rem', fontWeight: '800', color: colors.text, letterSpacing: '-0.02em' }}>
                            {activeSection === 'dashboard' && 'Panel Principal'}
                            {activeSection === 'daily_control' && 'Control Diario & Balance'}
                            {activeSection === 'sales' && 'Reporte de Ventas'}
                            {activeSection === 'products' && 'Productos Vendidos'}
                            {activeSection === 'menu' && 'Ingeniería de Menú'}
                            {activeSection === 'cash' && 'Gestión de Efectivo'}
                            {activeSection === 'expenses' && 'Gastos Generales'}
                            {activeSection === 'staff_expenses' && 'Gastos de Personal'}
                        </h1>
                        <p style={{ color: colors.textMuted, marginTop: '0.35rem', fontSize: '1rem', fontWeight: '500' }}>
                           {dateRange === 'quick_service'
                               ? `${selectedServiceShift === 'morning' ? '☀️' : selectedServiceShift === 'evening' ? '🌙' : '📅'} Servicio: ${selectedServiceLabel}`
                               : dateRange === 'shift' ? '✨ Jornada Actual (Desde último cierre)' : dateRange === 'service' ? '🚀 Servicio Activo/Registrado' : `Periodo: ${dateRange === 'today' ? 'Hoy' : dateRange === 'yesterday' ? 'Ayer' : dateRange === 'week' ? 'Semana' : dateRange === 'month' ? 'Mes' : dateRange === 'all' ? 'Todo' : 'Personalizado'}`}
                        </p>
                    </div>

                    <div style={{
                        display: 'flex',
                        flexDirection: isMobile ? 'column' : 'row',
                        gap: '1rem',
                        alignItems: 'center'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                            {syncStatus.isSyncing && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#4f46e5', fontSize: '0.9rem' }}>
                                    <div className="spin-animation">🔄</div> 
                                    Sincronizando día {syncStatus.progress} de {syncStatus.totalSteps}...
                                </div>
                            )}
                            <button
                                onClick={syncWithCloud}
                                disabled={syncStatus.isSyncing}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '0.5rem',
                                    background: 'rgba(79, 70, 229, 0.15)', color: '#4f46e5',
                                    border: '1px solid #4f46e5', padding: '0.5rem 1rem', borderRadius: '8px',
                                    cursor: 'pointer', fontWeight: 'bold'
                                }}
                            >
                                Refrescar Datos
                            </button>
                            <button
                                onClick={() => navigate('/')}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '0.5rem',
                                    background: 'var(--color-surface)', color: 'var(--color-text)',
                                    border: '1px solid var(--border-strong)', padding: '0.5rem 1rem', borderRadius: '8px',
                                    cursor: 'pointer', fontWeight: 'bold'
                                }}
                            >
                                <ArrowLeft size={18} /> Volver
                            </button>
                        </div>
                        {!isMobile && (activeSection === 'sales' || activeSection === 'products') && (
                            <button
                                onClick={activeSection === 'products' ? exportProductsCSV : exportToCSV}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '0.5rem',
                                    padding: '0.75rem 1.25rem', background: 'white',
                                    color: colors.text, border: `1px solid ${colors.border}`,
                                    borderRadius: '12px', cursor: 'pointer', fontWeight: '700',
                                    boxShadow: '0 2px 4px rgba(0,0,0,0.04)', transition: 'all 0.2s',
                                    fontSize: '0.9rem'
                                }}
                            >
                                <Download size={18} /> Exportar
                            </button>
                        )}

                        <div style={{ 
                            display: 'flex', padding: '0.35rem', gap: '0.35rem', flexWrap: 'wrap',
                            background: colors.surface, borderRadius: '14px', border: `1px solid ${colors.border}`,
                            boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
                        }}>
                            {['shift', 'service', 'today', 'yesterday', 'week', 'month', 'all', 'custom'].map(r => (
                                <button
                                    key={r}
                                    onClick={() => setDateRange(r)}
                                    style={{
                                        padding: '0.5rem 1rem',
                                        border: 'none',
                                        borderRadius: '10px',
                                        background: dateRange === r ? colors.primary : 'transparent',
                                        color: dateRange === r ? 'white' : colors.textMuted,
                                        fontSize: '0.8rem', fontWeight: '700',
                                        cursor: 'pointer', transition: 'all 0.2s', textTransform: 'capitalize'
                                    }}
                                >
                                    {r === 'shift' ? 'Turno' : r === 'service' ? 'Servicio' : r === 'today' ? 'Hoy' : r === 'yesterday' ? 'Ayer' : r === 'week' ? 'Semana' : r === 'month' ? 'Mes' : r === 'all' ? 'Todo' : '📅'}
                                </button>
                            ))}
                        </div>

                        {isSingleDay && (
                            <div style={{ 
                                display: 'flex', padding: '0.35rem', gap: '0.5rem', alignItems: 'center',
                                background: colors.surface, borderRadius: '14px', border: `1px solid ${colors.border}`,
                                boxShadow: '0 2px 8px rgba(0,0,0,0.03)', fontSize: '0.8rem', fontWeight: '700', color: colors.textMuted
                            }}>
                                <Calculator size={14} style={{ marginLeft: '0.5rem' }} />
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                    <select 
                                        value={startHour} 
                                        onChange={(e) => setStartHour(parseInt(e.target.value))}
                                        style={{ border: 'none', background: 'transparent', fontWeight: '800', color: colors.primary, outline: 'none', cursor: 'pointer' }}
                                    >
                                        {Array.from({ length: 24 }).map((_, i) => (
                                            <option key={i} value={i}>{i.toString().padStart(2, '0')}:00</option>
                                        ))}
                                    </select>
                                    <span>→</span>
                                    <select 
                                        value={endHour} 
                                        onChange={(e) => setEndHour(parseInt(e.target.value))}
                                        style={{ border: 'none', background: 'transparent', fontWeight: '800', color: colors.primary, outline: 'none', cursor: 'pointer' }}
                                    >
                                        {Array.from({ length: 24 }).map((_, i) => (
                                            <option key={i} value={i}>{i.toString().padStart(2, '0')}:59</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        )}

                        <button
                            onClick={handlePrintReport}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '0.5rem',
                                padding: '0.65rem 1rem', background: colors.primary,
                                color: 'white', border: 'none',
                                borderRadius: '12px', cursor: 'pointer', fontWeight: '800',
                                boxShadow: '0 4px 10px rgba(79, 70, 229, 0.25)', transition: 'all 0.2s',
                                fontSize: '0.85rem'
                            }}
                        >
                            <Printer size={18} /> Reporte
                        </button>

                        <button
                            onClick={handlePrintTicketReport}
                            style={{
                                display: 'flex', alignItems: 'center', gap: '0.5rem',
                                padding: '0.65rem 1rem', background: colors.success,
                                color: 'white', border: 'none',
                                borderRadius: '12px', cursor: 'pointer', fontWeight: '800',
                                boxShadow: '0 4px 10px rgba(5, 150, 105, 0.25)', transition: 'all 0.2s',
                                fontSize: '0.85rem'
                            }}
                        >
                            <Receipt size={18} /> Imprimir Tíquet
                        </button>

                        {dateRange === 'custom' && (
                            <div style={{ 
                                padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem',
                                background: 'white', borderRadius: '14px', border: `1px solid ${colors.border}`,
                                boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
                            }}>
                                <Calendar size={18} color={colors.textMuted} />
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <input 
                                        type="date" 
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                        style={{ background: 'transparent', border: 'none', color: colors.text, fontSize: '0.85rem', outline: 'none', width: '120px', fontWeight: '600' }}
                                    />
                                    <span style={{ color: colors.textMuted, fontSize: '0.8rem' }}>→</span>
                                    <input 
                                        type="date" 
                                        value={endDate}
                                        onChange={(e) => setEndDate(e.target.value)}
                                        style={{ background: 'transparent', border: 'none', color: colors.text, fontSize: '0.85rem', outline: 'none', width: '120px', fontWeight: '600' }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </header>

                {/* --- QUICK SERVICE REVIEW BAR (Viernes Tarde, Sábado Mañana, etc.) --- */}
                {['dashboard', 'daily_control', 'sales', 'products', 'menu', 'cash'].includes(activeSection) && (
                    <div style={{
                        marginBottom: '1.75rem',
                        background: colors.surface,
                        borderRadius: '20px',
                        padding: isMobile ? '1rem' : '1.25rem 1.5rem',
                        border: dateRange === 'quick_service' ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
                        boxShadow: dateRange === 'quick_service' ? '0 8px 24px rgba(79, 70, 229, 0.12)' : '0 4px 12px rgba(0,0,0,0.03)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '1rem'
                    }}>
                        {/* Top Row: Title + Split Hour selector */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                <span style={{
                                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                    width: '30px', height: '30px', borderRadius: '10px',
                                    background: 'rgba(79, 70, 229, 0.12)', color: colors.primary
                                }}>
                                    <Zap size={16} />
                                </span>
                                <span style={{ fontWeight: '900', fontSize: '0.95rem', color: colors.text }}>
                                    Revisión Rápida de Servicios
                                </span>
                                {dateRange === 'quick_service' && (
                                    <span style={{
                                        background: colors.primary, color: 'white',
                                        padding: '0.2rem 0.65rem', borderRadius: '20px',
                                        fontSize: '0.75rem', fontWeight: '800'
                                    }}>
                                        {selectedServiceShift === 'morning' ? '☀️' : selectedServiceShift === 'evening' ? '🌙' : '📅'} {selectedServiceLabel}
                                    </span>
                                )}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: colors.textMuted, fontWeight: '700' }}>
                                <Clock size={14} />
                                <span>Corte Mañana/Tarde:</span>
                                <select
                                    value={serviceSplitHour}
                                    onChange={(e) => setServiceSplitHour(parseInt(e.target.value, 10))}
                                    style={{
                                        padding: '0.25rem 0.5rem', borderRadius: '8px',
                                        border: `1px solid ${colors.border}`, background: '#f8fafc',
                                        color: colors.primary, fontWeight: '800', fontSize: '0.8rem', cursor: 'pointer', outline: 'none'
                                    }}
                                    title="Hora en la que termina el turno de comidas y empieza el de tarde/noche"
                                >
                                    {[16, 17, 18, 19, 20].map(h => (
                                        <option key={h} value={h}>{h}:00h</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* 1-Click Recent Services Chips (Only shifts with recorded sales) */}
                        {recentActiveServices.length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
                                <span style={{ fontSize: '0.75rem', fontWeight: '800', color: colors.textMuted, whiteSpace: 'nowrap' }}>
                                    Últimos servicios:
                                </span>
                                {recentActiveServices.map(srv => {
                                    const isActiveChip = dateRange === 'quick_service' && selectedServiceDay === srv.dateStr && selectedServiceShift === srv.shift;
                                    const isMorning = srv.shift === 'morning';
                                    return (
                                        <button
                                            key={srv.key}
                                            onClick={() => handleSelectQuickService(srv.dateStr, srv.shift)}
                                            style={{
                                                display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                                                padding: '0.45rem 0.85rem', borderRadius: '12px',
                                                border: isActiveChip
                                                    ? `2px solid ${isMorning ? '#d97706' : '#4f46e5'}`
                                                    : `1px solid ${colors.border}`,
                                                background: isActiveChip
                                                    ? (isMorning ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'linear-gradient(135deg, #4f46e5, #6366f1)')
                                                    : (isMorning ? 'rgba(245, 158, 11, 0.08)' : 'rgba(79, 70, 229, 0.07)'),
                                                color: isActiveChip ? 'white' : colors.text,
                                                cursor: 'pointer', whiteSpace: 'nowrap',
                                                fontSize: '0.8rem', fontWeight: '800', transition: 'all 0.2s',
                                                boxShadow: isActiveChip ? '0 4px 12px rgba(79, 70, 229, 0.25)' : 'none'
                                            }}
                                        >
                                            <span>{isMorning ? '☀️' : '🌙'}</span>
                                            <span>{srv.title}</span>
                                            <span style={{
                                                padding: '0.1rem 0.45rem', borderRadius: '6px', fontSize: '0.72rem', fontWeight: '900',
                                                background: isActiveChip ? 'rgba(255,255,255,0.22)' : 'white',
                                                color: isActiveChip ? 'white' : (isMorning ? '#b45309' : colors.primary)
                                            }}>
                                                {srv.revenue.toFixed(0)}€ · {srv.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {/* Day Strip + Morning / Evening / Full Shift Selector */}
                        <div style={{
                            display: 'flex', flexDirection: 'column', gap: '0.75rem',
                            paddingTop: '0.5rem', borderTop: `1px dashed ${colors.border}`
                        }}>
                            {/* Last 7 days + custom date picker */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                {recentServiceSummaries.slice(0, 7).map(day => {
                                    const isDaySelected = dateRange === 'quick_service' && selectedServiceDay === day.dateStr;
                                    return (
                                        <button
                                            key={day.dateStr}
                                            onClick={() => {
                                                // Auto-pick the shift that has sales if current shift is empty
                                                let nextShift = selectedServiceShift;
                                                if (nextShift === 'morning' && day.morningCount === 0 && day.eveningCount > 0) nextShift = 'evening';
                                                else if (nextShift === 'evening' && day.eveningCount === 0 && day.morningCount > 0) nextShift = 'morning';
                                                handleSelectQuickService(day.dateStr, nextShift);
                                            }}
                                            style={{
                                                padding: '0.45rem 0.75rem',
                                                borderRadius: '10px',
                                                border: isDaySelected ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
                                                background: isDaySelected ? 'rgba(79, 70, 229, 0.12)' : (day.totalCount > 0 ? '#f8fafc' : 'transparent'),
                                                color: isDaySelected ? colors.primary : (day.totalCount > 0 ? colors.text : colors.textMuted),
                                                fontWeight: isDaySelected ? '900' : '700',
                                                fontSize: '0.78rem',
                                                cursor: 'pointer',
                                                display: 'flex', alignItems: 'center', gap: '0.35rem',
                                                transition: 'all 0.15s'
                                            }}
                                        >
                                            <span>{day.shortLabel}</span>
                                            {day.totalRev > 0 && (
                                                <span style={{
                                                    fontSize: '0.7rem', fontWeight: '800',
                                                    color: isDaySelected ? colors.primary : colors.success
                                                }}>
                                                    {day.totalRev.toFixed(0)}€
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}

                                {/* Any other date input */}
                                <div style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                                    padding: '0.35rem 0.65rem', borderRadius: '10px',
                                    border: `1px solid ${colors.border}`, background: '#f8fafc'
                                }}>
                                    <Calendar size={14} color={colors.textMuted} />
                                    <input
                                        type="date"
                                        value={selectedServiceDay}
                                        onChange={(e) => {
                                            if (e.target.value) {
                                                handleSelectQuickService(e.target.value, selectedServiceShift);
                                            }
                                        }}
                                        style={{
                                            border: 'none', background: 'transparent', outline: 'none',
                                            fontSize: '0.78rem', fontWeight: '700', color: colors.text, cursor: 'pointer'
                                        }}
                                        title="Elegir cualquier otra fecha para revisar sus servicios"
                                    />
                                </div>
                            </div>

                            {/* 3 Shift Buttons for the chosen day */}
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
                                gap: '0.65rem'
                            }}>
                                <button
                                    onClick={() => handleSelectQuickService(selectedServiceDay, 'morning')}
                                    style={{
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                        padding: '0.7rem 1rem', borderRadius: '14px', cursor: 'pointer',
                                        border: (dateRange === 'quick_service' && selectedServiceShift === 'morning')
                                            ? '2px solid #d97706'
                                            : `1px solid ${colors.border}`,
                                        background: (dateRange === 'quick_service' && selectedServiceShift === 'morning')
                                            ? 'linear-gradient(135deg, #f59e0b, #d97706)'
                                            : '#fffbeb',
                                        color: (dateRange === 'quick_service' && selectedServiceShift === 'morning') ? 'white' : '#92400e',
                                        transition: 'all 0.2s', textAlign: 'left'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <Sun size={18} />
                                        <div>
                                            <div style={{ fontWeight: '900', fontSize: '0.85rem' }}>
                                                Mañana / Comidas
                                            </div>
                                            <div style={{ fontSize: '0.7rem', opacity: 0.85 }}>
                                                06:00 - {String(serviceSplitHour - 1).padStart(2, '0')}:59 · {activeDayServiceBreakdown.morningCount} tkts
                                            </div>
                                        </div>
                                    </div>
                                    <div style={{ fontWeight: '900', fontSize: '1.05rem' }}>
                                        {activeDayServiceBreakdown.morningRev.toFixed(2)}€
                                    </div>
                                </button>

                                <button
                                    onClick={() => handleSelectQuickService(selectedServiceDay, 'evening')}
                                    style={{
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                        padding: '0.7rem 1rem', borderRadius: '14px', cursor: 'pointer',
                                        border: (dateRange === 'quick_service' && selectedServiceShift === 'evening')
                                            ? '2px solid #4f46e5'
                                            : `1px solid ${colors.border}`,
                                        background: (dateRange === 'quick_service' && selectedServiceShift === 'evening')
                                            ? 'linear-gradient(135deg, #4f46e5, #3730a3)'
                                            : '#eef2ff',
                                        color: (dateRange === 'quick_service' && selectedServiceShift === 'evening') ? 'white' : '#312e81',
                                        transition: 'all 0.2s', textAlign: 'left'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <Moon size={18} />
                                        <div>
                                            <div style={{ fontWeight: '900', fontSize: '0.85rem' }}>
                                                Tarde / Noche
                                            </div>
                                            <div style={{ fontSize: '0.7rem', opacity: 0.85 }}>
                                                {String(serviceSplitHour).padStart(2, '0')}:00 - 05:59 · {activeDayServiceBreakdown.eveningCount} tkts
                                            </div>
                                        </div>
                                    </div>
                                    <div style={{ fontWeight: '900', fontSize: '1.05rem' }}>
                                        {activeDayServiceBreakdown.eveningRev.toFixed(2)}€
                                    </div>
                                </button>

                                <button
                                    onClick={() => handleSelectQuickService(selectedServiceDay, 'full')}
                                    style={{
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                        padding: '0.7rem 1rem', borderRadius: '14px', cursor: 'pointer',
                                        border: (dateRange === 'quick_service' && selectedServiceShift === 'full')
                                            ? '2px solid #059669'
                                            : `1px solid ${colors.border}`,
                                        background: (dateRange === 'quick_service' && selectedServiceShift === 'full')
                                            ? 'linear-gradient(135deg, #10b981, #059669)'
                                            : '#ecfdf5',
                                        color: (dateRange === 'quick_service' && selectedServiceShift === 'full') ? 'white' : '#065f46',
                                        transition: 'all 0.2s', textAlign: 'left'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <Calendar size={18} />
                                        <div>
                                            <div style={{ fontWeight: '900', fontSize: '0.85rem' }}>
                                                Jornada Completa
                                            </div>
                                            <div style={{ fontSize: '0.7rem', opacity: 0.85 }}>
                                                {activeDayServiceBreakdown.dayShort} (06:00 - 05:59) · {activeDayServiceBreakdown.totalCount} tkts
                                            </div>
                                        </div>
                                    </div>
                                    <div style={{ fontWeight: '900', fontSize: '1.05rem' }}>
                                        {activeDayServiceBreakdown.totalRev.toFixed(2)}€
                                    </div>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* --- DASHBOARD VIEW --- */}
                {activeSection === 'dashboard' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                        
                        {/* SERVICE STATUS CONTROLLER */}
                        <div style={{
                            display: 'flex',
                            flexDirection: isMobile ? 'column' : 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '1.25rem 1.75rem',
                            background: colors.surface,
                            borderRadius: '20px',
                            border: `1px solid ${colors.border}`,
                            boxShadow: '0 4px 12px rgba(0,0,0,0.02)',
                            gap: '1rem'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <div style={{
                                    width: '12px', height: '12px', borderRadius: '50%',
                                    background: serviceStatus.isActive ? colors.success : '#94a3b8',
                                    boxShadow: serviceStatus.isActive ? `0 0 10px ${colors.success}` : 'none'
                                }} />
                                <div>
                                    <div style={{ fontWeight: '800', color: colors.text, fontSize: '1rem' }}>
                                        {serviceStatus.isActive ? 'Servicio Activo' : 'Fuera de Servicio'}
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: colors.textMuted, marginTop: '0.15rem' }}>
                                        {serviceStatus.isActive 
                                            ? `Iniciado a las ${new Date(serviceStatus.start).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})} (${new Date(serviceStatus.start).toLocaleDateString()})`
                                            : serviceStatus.start && serviceStatus.end
                                                ? `Último servicio: ${new Date(serviceStatus.start).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})} - ${new Date(serviceStatus.end).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})} (${new Date(serviceStatus.start).toLocaleDateString()})`
                                                : 'No hay servicios registrados hoy.'
                                        }
                                    </div>
                                </div>
                            </div>
                            
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                {!serviceStatus.isActive ? (
                                    <button
                                        onClick={handleStartService}
                                        style={{
                                            padding: '0.65rem 1.25rem', background: colors.primary, color: 'white',
                                            border: 'none', borderRadius: '12px', cursor: 'pointer', fontWeight: '800',
                                            fontSize: '0.85rem', boxShadow: '0 4px 10px rgba(79, 70, 229, 0.2)'
                                        }}
                                    >
                                        🚀 Iniciar Servicio
                                    </button>
                                ) : (
                                    <button
                                        onClick={handleEndService}
                                        style={{
                                            padding: '0.65rem 1.25rem', background: colors.danger, color: 'white',
                                            border: 'none', borderRadius: '12px', cursor: 'pointer', fontWeight: '800',
                                            fontSize: '0.85rem', boxShadow: '0 4px 10px rgba(220, 38, 38, 0.2)'
                                        }}
                                    >
                                        🛑 Finalizar Servicio
                                    </button>
                                )}
                                
                                {serviceStatus.start && (
                                    <button
                                        onClick={() => setDateRange('service')}
                                        style={{
                                            padding: '0.65rem 1.25rem', 
                                            background: dateRange === 'service' ? colors.primary : 'transparent',
                                            color: dateRange === 'service' ? 'white' : colors.textMuted,
                                            border: `1px solid ${dateRange === 'service' ? colors.primary : colors.border}`,
                                            borderRadius: '12px', cursor: 'pointer', fontWeight: '800',
                                            fontSize: '0.85rem', transition: 'all 0.2s'
                                        }}
                                    >
                                        Ver Números de Servicio
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* SHIFT INFO BANNER */}
                        {dateRange === 'shift' && cashCloses && cashCloses.length > 0 && (
                            <div style={{ 
                                padding: '1rem 1.5rem', 
                                background: 'rgba(79, 70, 229, 0.1)', 
                                border: `1px solid rgba(79, 70, 229, 0.2)`,
                                borderRadius: '16px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '1rem',
                                color: colors.primary
                            }}>
                                <Info size={20} />
                                <div style={{ fontSize: '0.95rem', fontWeight: '600' }}>
                                    Mostrando datos desde el último cierre: <span style={{ fontWeight: '800' }}>{new Date([...cashCloses].sort((a,b) => new Date(b.date) - new Date(a.date))[0].date).toLocaleString()}</span>
                                </div>
                                <div style={{ marginLeft: 'auto', fontSize: '0.8rem', opacity: 0.8 }}>
                                    Las ventas después de medianoche están incluidas en este reporte.
                                </div>
                            </div>
                        )}

                        {/* SALES TYPE FILTER (TODAS | COMIDA | SOLO BEBIDA) */}
                        <div style={{
                            display: 'flex',
                            gap: '0.75rem',
                            background: colors.surface,
                            padding: '0.6rem 1rem',
                            borderRadius: '16px',
                            border: `1px solid ${colors.border}`,
                            boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                            flexWrap: 'wrap',
                            alignItems: 'center'
                        }}>
                            <span style={{ fontSize: '0.85rem', fontWeight: '800', color: colors.textMuted, marginRight: '0.25rem' }}>
                                Separar Números:
                            </span>
                            <button
                                onClick={() => setSalesTypeFilter('all')}
                                style={{
                                    padding: '0.5rem 1.1rem',
                                    borderRadius: '10px',
                                    border: 'none',
                                    background: salesTypeFilter === 'all' ? colors.primary : '#f1f5f9',
                                    color: salesTypeFilter === 'all' ? 'white' : colors.text,
                                    fontWeight: '800',
                                    fontSize: '0.85rem',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                    boxShadow: salesTypeFilter === 'all' ? '0 4px 12px rgba(79, 70, 229, 0.25)' : 'none'
                                }}
                            >
                                📊 Todas ({dashboardStats.ticketCount})
                            </button>
                            <button
                                onClick={() => setSalesTypeFilter('dining')}
                                style={{
                                    padding: '0.5rem 1.1rem',
                                    borderRadius: '10px',
                                    border: 'none',
                                    background: salesTypeFilter === 'dining' ? '#059669' : '#f1f5f9',
                                    color: salesTypeFilter === 'dining' ? 'white' : colors.text,
                                    fontWeight: '800',
                                    fontSize: '0.85rem',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                    boxShadow: salesTypeFilter === 'dining' ? '0 4px 12px rgba(5, 150, 105, 0.25)' : 'none'
                                }}
                            >
                                🍽️ Mesas Comida ({dashboardStats.diningTicketCount})
                            </button>
                            <button
                                onClick={() => setSalesTypeFilter('drinks')}
                                style={{
                                    padding: '0.5rem 1.1rem',
                                    borderRadius: '10px',
                                    border: 'none',
                                    background: salesTypeFilter === 'drinks' ? '#7c3aed' : '#f1f5f9',
                                    color: salesTypeFilter === 'drinks' ? 'white' : colors.text,
                                    fontWeight: '800',
                                    fontSize: '0.85rem',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                    boxShadow: salesTypeFilter === 'drinks' ? '0 4px 12px rgba(124, 58, 237, 0.25)' : 'none'
                                }}
                            >
                                🍷 Solo Bebida ({dashboardStats.drinksTicketCount})
                            </button>
                        </div>

                        {/* KPI CARDS */}
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(3, 1fr)',
                            gap: isMobile ? '1rem' : '1.5rem'
                        }}>
                            <div style={{ 
                                padding: '1.5rem', background: colors.surface, borderRadius: '20px', 
                                boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}`,
                                transition: 'transform 0.2s'
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                                    <span style={{ color: colors.textMuted, fontSize: '0.85rem', fontWeight: '700' }}>
                                        {salesTypeFilter === 'dining' ? 'Ventas Comida' : salesTypeFilter === 'drinks' ? 'Ventas Solo Bebida' : 'Ventas Brutas'}
                                    </span>
                                    <div style={{ padding: '0.5rem', borderRadius: '10px', background: 'rgba(79, 70, 229, 0.2)', color: colors.primary }}>
                                        <DollarSign size={18} />
                                    </div>
                                </div>
                                <div style={{ fontSize: '1.75rem', fontWeight: '900', color: colors.text }}>
                                    {(salesTypeFilter === 'dining' ? dashboardStats.diningRevenue : salesTypeFilter === 'drinks' ? dashboardStats.drinksRevenue : dashboardStats.totalRevenue).toFixed(2)}€
                                </div>
                                <div style={{ 
                                    fontSize: '0.75rem', fontWeight: '700', marginTop: '0.5rem',
                                    color: colors.textMuted,
                                    display: 'flex', alignItems: 'center', gap: '0.25rem'
                                }}>
                                    {salesTypeFilter === 'all' ? (
                                        <span>🍽️ {dashboardStats.diningRevenue.toFixed(2)}€ comida | 🍷 {dashboardStats.drinksRevenue.toFixed(2)}€ bebida</span>
                                    ) : (
                                        <span>{salesTypeFilter === 'dining' ? '🍽️ Excluye tiques de solo bebida' : '🍷 Exclusivamente consumiciones'}</span>
                                    )}
                                </div>
                            </div>

                            <div style={{ 
                                padding: '1.5rem', background: colors.surface, borderRadius: '20px', 
                                boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}`
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                                    <span style={{ color: colors.textMuted, fontSize: '0.85rem', fontWeight: '700' }}>Beneficio Neto</span>
                                    <div style={{ padding: '0.5rem', borderRadius: '10px', background: 'rgba(5, 150, 105, 0.2)', color: colors.success }}>
                                        <TrendingUp size={18} />
                                    </div>
                                </div>
                                <div style={{ fontSize: '1.75rem', fontWeight: '900', color: dashboardStats.netProfit >= 0 ? colors.success : colors.danger }}>
                                    {dashboardStats.netProfit.toFixed(2)}€
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '0.5rem' }}>
                                    <div style={{ 
                                        fontSize: '0.8rem', fontWeight: '800', 
                                        color: dashboardStats.netChange >= 0 ? colors.success : colors.danger 
                                    }}>
                                        {dashboardStats.netChange >= 0 ? '↑' : '↓'} {Math.abs(dashboardStats.netChange).toFixed(1)}%
                                    </div>
                                    {dashboardStats.totalDiscounts > 0 && (
                                        <div style={{ fontSize: '0.7rem', color: colors.danger, fontWeight: '700', padding: '0.15rem 0.4rem', background: 'rgba(239, 68, 68, 0.15)', borderRadius: '6px' }}>
                                            Dec: -{dashboardStats.totalDiscounts.toFixed(2)}€
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div style={{ 
                                padding: '1.5rem', background: colors.surface, borderRadius: '20px', 
                                boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}`
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                                    <span style={{ color: colors.textMuted, fontSize: '0.85rem', fontWeight: '700' }}>
                                        {salesTypeFilter === 'dining' ? 'Mesas Comida' : salesTypeFilter === 'drinks' ? 'Cuentas Solo Bebida' : 'Total Tickets'}
                                    </span>
                                    <div style={{ padding: '0.5rem', borderRadius: '10px', background: 'rgba(79, 70, 229, 0.2)', color: colors.primary }}>
                                        <FileText size={18} />
                                    </div>
                                </div>
                                <div style={{ fontSize: '1.75rem', fontWeight: '900', color: colors.text }}>
                                    {salesTypeFilter === 'dining' ? dashboardStats.diningTicketCount : salesTypeFilter === 'drinks' ? dashboardStats.drinksTicketCount : dashboardStats.ticketCount}
                                </div>
                                <div style={{ 
                                    fontSize: '0.75rem', fontWeight: '700', marginTop: '0.5rem',
                                    color: colors.textMuted
                                }}>
                                    🍽️ {dashboardStats.diningTicketCount} comidas | 🍷 {dashboardStats.drinksTicketCount} bebidas
                                </div>
                            </div>

                            {/* TICKET MEDIO (COMPUTED REAL DINING AVERAGE) */}
                            <div style={{ 
                                padding: '1.5rem', background: colors.surface, borderRadius: '20px', 
                                boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: `2px solid ${salesTypeFilter === 'drinks' ? '#a855f7' : '#f59e0b'}`
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                                    <span style={{ color: colors.textMuted, fontSize: '0.85rem', fontWeight: '800' }}>
                                        {salesTypeFilter === 'drinks' ? 'Ticket Medio Solo Bebida' : 'Ticket Medio Mesas (Comida)'}
                                    </span>
                                    <div style={{ padding: '0.5rem', borderRadius: '10px', background: salesTypeFilter === 'drinks' ? 'rgba(168, 85, 247, 0.2)' : 'rgba(217, 119, 6, 0.2)', color: salesTypeFilter === 'drinks' ? '#7c3aed' : colors.warning }}>
                                        <Users size={18} />
                                    </div>
                                </div>
                                <div style={{ fontSize: '1.75rem', fontWeight: '900', color: colors.text }}>
                                    {(salesTypeFilter === 'drinks' ? dashboardStats.drinksAvgTicket : dashboardStats.diningAvgTicket).toFixed(2)}€
                                </div>
                                <div style={{ 
                                    fontSize: '0.75rem', fontWeight: '700', marginTop: '0.5rem',
                                    color: colors.textMuted
                                }}>
                                    {salesTypeFilter === 'drinks' ? (
                                        <span>🍷 Promedio exclusivo de cuentas de bebida</span>
                                    ) : (
                                        <span>🍽️ Comida: <b style={{ color: '#059669' }}>{dashboardStats.diningAvgTicket.toFixed(2)}€</b> | 🍷 Bebida: <b style={{ color: '#7c3aed' }}>{dashboardStats.drinksAvgTicket.toFixed(2)}€</b></span>
                                    )}
                                </div>
                            </div>

                            <div style={{ 
                                padding: '1.5rem', background: colors.surface, borderRadius: '20px', 
                                boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}`
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                                    <span style={{ color: colors.textMuted, fontSize: '0.85rem', fontWeight: '700' }}>Comensales (Comida)</span>
                                    <div style={{ padding: '0.5rem', borderRadius: '10px', background: 'rgba(5, 150, 105, 0.2)', color: colors.success }}>
                                        <Users size={18} />
                                    </div>
                                </div>
                                <div style={{ fontSize: '1.75rem', fontWeight: '900', color: colors.text }}>
                                    {salesTypeFilter === 'drinks' ? 0 : dashboardStats.diningDiners}
                                </div>
                                <div style={{ 
                                    fontSize: '0.75rem', fontWeight: '700', marginTop: '0.5rem',
                                    color: colors.textMuted
                                }}>
                                    {salesTypeFilter === 'drinks' ? '0 comensales en solo bebida' : '👥 En mesas de comida (excluye tiques de barra)'}
                                </div>
                            </div>

                            <div style={{ 
                                padding: '1.5rem', background: colors.surface, borderRadius: '20px', 
                                boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}`
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                                    <span style={{ color: colors.textMuted, fontSize: '0.85rem', fontWeight: '700' }}>Promedio / Persona</span>
                                    <div style={{ padding: '0.5rem', borderRadius: '10px', background: 'rgba(217, 119, 6, 0.2)', color: colors.warning }}>
                                        <Users size={18} />
                                    </div>
                                </div>
                                <div style={{ fontSize: '1.75rem', fontWeight: '900', color: colors.text }}>
                                    {salesTypeFilter === 'drinks' ? '-' : `${dashboardStats.diningAvgPerDiner.toFixed(2)}€`}
                                </div>
                                <div style={{ 
                                    fontSize: '0.75rem', fontWeight: '700', marginTop: '0.5rem',
                                    color: colors.textMuted
                                }}>
                                    {salesTypeFilter === 'drinks' ? 'No aplica a solo bebida' : '🍽️ Gasto real por persona que comió'}
                                </div>
                            </div>
                        </div>

                        {/* P&L SUMMARY CARD */}
                        <div style={{ 
                            background: colors.surface, borderRadius: '24px', border: `1px solid ${colors.border}`,
                            padding: '1.75rem', marginTop: '1.5rem', boxShadow: '0 4px 12px rgba(0,0,0,0.02)'
                        }}>
                            <h3 style={{ margin: '0 0 1.25rem 0', fontSize: '1.1rem', fontWeight: '800', color: colors.text, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <TrendingUp size={20} color={colors.success} /> Resumen de Rendimiento (P&G)
                            </h3>
                            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(5, 1fr)', gap: '1rem', alignItems: 'center' }}>
                                <div style={{ padding: '0.75rem 1rem', background: '#f8fafc', borderRadius: '12px', border: `1px solid ${colors.border}` }}>
                                    <div style={{ fontSize: '0.75rem', fontWeight: '700', color: colors.textMuted, marginBottom: '0.25rem' }}>INGRESOS</div>
                                    <div style={{ fontSize: '1.2rem', fontWeight: '800', color: colors.text }}>+{dashboardStats.totalRevenue.toFixed(2)}€</div>
                                </div>
                                <div style={{ padding: '0.75rem 1rem', background: '#f8fafc', borderRadius: '12px', border: `1px solid ${colors.border}` }}>
                                    <div style={{ fontSize: '0.75rem', fontWeight: '700', color: colors.textMuted, marginBottom: '0.25rem' }}>COSTE PRODUCTO</div>
                                    <div style={{ fontSize: '1.2rem', fontWeight: '800', color: colors.danger }}>-{dashboardStats.productCost.toFixed(2)}€</div>
                                </div>
                                <div style={{ padding: '0.75rem 1rem', background: '#f8fafc', borderRadius: '12px', border: `1px solid ${colors.border}` }}>
                                    <div style={{ fontSize: '0.75rem', fontWeight: '700', color: colors.textMuted, marginBottom: '0.25rem' }}>GASTOS PERSONAL</div>
                                    <div style={{ fontSize: '1.2rem', fontWeight: '800', color: colors.danger }}>-{dashboardStats.staffExp.toFixed(2)}€</div>
                                </div>
                                <div style={{ padding: '0.75rem 1rem', background: '#f8fafc', borderRadius: '12px', border: `1px solid ${colors.border}` }}>
                                    <div style={{ fontSize: '0.75rem', fontWeight: '700', color: colors.textMuted, marginBottom: '0.25rem' }}>GASTOS GENERALES</div>
                                    <div style={{ fontSize: '1.2rem', fontWeight: '800', color: colors.danger }}>-{dashboardStats.otherExp.toFixed(2)}€</div>
                                </div>
                                <div style={{ padding: '0.75rem 1rem', background: `${colors.success}08`, borderRadius: '12px', border: `2px solid ${colors.success}30` }}>
                                    <div style={{ fontSize: '0.75rem', fontWeight: '800', color: colors.success, marginBottom: '0.25rem' }}>BENEFICIO NETO</div>
                                    <div style={{ fontSize: '1.2rem', fontWeight: '900', color: colors.success }}>{dashboardStats.netProfit.toFixed(2)}€</div>
                                </div>
                            </div>
                        </div>

                        {/* CHARTS ROW */}
                        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr', gap: isMobile ? '1.5rem' : '1.5rem' }}>
                            {/* HOURLY HEATMAP */}
                            <div style={{ padding: '1.5rem', background: colors.surface, borderRadius: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}` }}>
                                <h3 style={{ marginBottom: '1.5rem', fontSize: '1.1rem', fontWeight: '800', color: colors.text }}>Ventas por Hora</h3>
                                <div style={{ display: 'flex', alignItems: 'flex-end', height: '180px', gap: '4px', paddingBottom: '1.5rem' }}>
                                    {dashboardStats.hours.map((val, h) => (
                                        <div key={h} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', height: '100%', justifyContent: 'flex-end' }}>
                                            <div 
                                                title={`${h}h: ${val.toFixed(2)}€`}
                                                style={{
                                                    width: '100%',
                                                    height: `${(val / dashboardStats.maxHour) * 100}%`,
                                                    background: val > 0 ? colors.primary : '#f1f5f9',
                                                    borderRadius: '4px 4px 0 0',
                                                    transition: 'all 0.3s ease',
                                                    minHeight: val > 0 ? '4px' : '2px',
                                                    boxShadow: val > 0 ? '0 -2px 8px rgba(59, 130, 246, 0.2)' : 'none'
                                                }} 
                                            />
                                            {h % 4 === 0 && <span style={{ fontSize: '0.65rem', color: colors.textMuted, fontWeight: '700' }}>{h}h</span>}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* PAYMENT MIX */}
                            <div style={{ padding: '1.5rem', background: colors.surface, borderRadius: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}` }}>
                                <h3 style={{ marginBottom: '1.5rem', fontSize: '1.1rem', fontWeight: '800', color: colors.text }}>Métodos de Pago</h3>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                                    {[
                                        { label: 'Tarjeta', value: dashboardStats.cardRaw, color: colors.primary, icon: Printer },
                                        { label: 'Efectivo', value: dashboardStats.cashRaw, color: colors.success, icon: Wallet },
                                        { label: 'Propina (TJ)', value: dashboardStats.cardTipsRaw, color: colors.warning, icon: TrendingUp }
                                    ].map((pm, idx) => (
                                        <div key={idx}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem', fontWeight: '700' }}>
                                                <span style={{ color: colors.text }}>{pm.label}</span>
                                                <span style={{ color: pm.color }}>{pm.value.toFixed(2)}€</span>
                                            </div>
                                            <div style={{ height: '8px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                                                <div style={{ 
                                                    width: `${(pm.value / (dashboardStats.totalRevenue + (pm.label.includes('Propina') ? pm.value : 0) || 1)) * 100}%`, 
                                                    height: '100%', background: pm.color, borderRadius: '4px' 
                                                }} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* DAILY EVOLUTION AND WEEKDAY ROW */}
                        {dailyEvolution.length > 1 && (
                            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr', gap: isMobile ? '1.5rem' : '1.5rem' }}>
                                {/* DAILY EVOLUTION */}
                                <div style={{ padding: '1.5rem', background: colors.surface, borderRadius: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}` }}>
                                    <h3 style={{ marginBottom: '1.5rem', fontSize: '1.1rem', fontWeight: '800', color: colors.text }}>Evolución Diaria</h3>
                                    <div style={{ display: 'flex', alignItems: 'flex-end', height: '180px', gap: '8px', paddingBottom: '1.5rem', overflowX: 'auto' }}>
                                        {(() => {
                                            const maxDailyRevenue = Math.max(...dailyEvolution.map(d => d.revenue), 1);
                                            return dailyEvolution.map((dayData, idx) => {
                                                const parts = dayData.date.split('-');
                                                const shortDate = parts.length === 3 ? `${parts[2]}/${parts[1]}` : dayData.date;
                                                return (
                                                    <div key={idx} style={{ flex: 1, minWidth: '45px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem', height: '100%', justifyContent: 'flex-end' }}>
                                                        <div style={{ fontSize: '0.65rem', fontWeight: '800', color: colors.text }}>{dayData.revenue.toFixed(0)}€</div>
                                                        <div 
                                                            title={`${dayData.date}: ${dayData.revenue.toFixed(2)}€ (${dayData.count} tickets)`}
                                                            style={{
                                                                width: '100%',
                                                                height: `${(dayData.revenue / maxDailyRevenue) * 75}%`,
                                                                background: colors.primary,
                                                                borderRadius: '4px 4px 0 0',
                                                                transition: 'all 0.3s ease',
                                                                minHeight: '4px',
                                                                boxShadow: '0 -2px 6px rgba(79, 70, 229, 0.15)'
                                                            }} 
                                                        />
                                                        <span style={{ fontSize: '0.65rem', color: colors.textMuted, fontWeight: '700' }}>{shortDate}</span>
                                                    </div>
                                                );
                                            });
                                        })()}
                                    </div>
                                </div>

                                {/* WEEKDAY STATS */}
                                <div style={{ padding: '1.5rem', background: colors.surface, borderRadius: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}` }}>
                                    <h3 style={{ marginBottom: '1.5rem', fontSize: '1.1rem', fontWeight: '800', color: colors.text }}>Ventas por Día de Semana</h3>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                        {(() => {
                                            const maxWeekdayRevenue = Math.max(...weekdayStats.map(d => d.revenue), 1);
                                            return weekdayStats.map((dayData, idx) => (
                                                <div key={idx}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.15rem', fontSize: '0.8rem', fontWeight: '700' }}>
                                                        <span style={{ color: colors.text }}>{dayData.name}</span>
                                                        <span style={{ color: colors.primary }}>{dayData.revenue.toFixed(0)}€ <span style={{ fontSize: '0.65rem', color: colors.textMuted }}>({dayData.count} tkts)</span></span>
                                                    </div>
                                                    <div style={{ height: '6px', background: '#f1f5f9', borderRadius: '3px', overflow: 'hidden' }}>
                                                        <div style={{ 
                                                            width: `${(dayData.revenue / maxWeekdayRevenue) * 100}%`, 
                                                            height: '100%', background: dayData.revenue > 0 ? colors.primary : '#e2e8f0', borderRadius: '3px' 
                                                        }} />
                                                    </div>
                                                </div>
                                            ));
                                        })()}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* CATEGORY SUMMARY CARDS */}
                        <div style={{ padding: '1.5rem', background: colors.surface, borderRadius: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}` }}>
                            <h3 style={{ marginBottom: '1.5rem', fontSize: '1.1rem', fontWeight: '800', color: colors.text }}>Reparto por Categoría</h3>
                            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap: '1rem' }}>
                                {categoryStats.map((cat, idx) => (
                                    <div key={idx} style={{ padding: '1rem', background: '#f8fafc', borderRadius: '16px', border: `1px solid ${colors.border}`, borderLeft: `5px solid ${cat.color}` }}>
                                        <div style={{ fontSize: '0.75rem', fontWeight: '800', color: colors.textMuted, marginBottom: '0.25rem' }}>{cat.name.toUpperCase()}</div>
                                        <div style={{ fontSize: '1.25rem', fontWeight: '900', color: colors.text }}>{cat.revenue.toFixed(2)}€</div>
                                        <div style={{ fontSize: '0.7rem', color: colors.textMuted, marginTop: '0.25rem' }}>{cat.count} uds. vendidas</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* --- DAILY CONTROL & BALANCE VIEW --- */}
                {activeSection === 'daily_control' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>

                        {/* TOP BANNER / CAMBIO INICIAL Y FINAL */}
                        <div style={{
                            background: colors.surface,
                            borderRadius: '24px',
                            padding: isMobile ? '1.25rem' : '1.75rem',
                            border: `1px solid ${colors.border}`,
                            boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
                            display: 'grid',
                            gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)',
                            gap: '1.25rem',
                            alignItems: 'center'
                        }}>
                            {/* Cambio Inicial Card */}
                            <div style={{ padding: '1.25rem', background: '#f8fafc', borderRadius: '16px', border: `1px solid ${colors.border}` }}>
                                <div style={{ fontSize: '0.8rem', color: colors.textMuted, fontWeight: '700', textTransform: 'uppercase', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <Coins size={18} color={colors.warning} /> Cambio Inicial (Apertura)
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <input
                                        type="number"
                                        value={startingCash}
                                        onChange={(e) => setStartingCash(e.target.value)}
                                        placeholder="150.00"
                                        style={{
                                            fontSize: '1.5rem', fontWeight: '900', color: colors.warning,
                                            background: 'transparent', border: 'none', borderBottom: `2px solid ${colors.warning}`,
                                            width: '110px', outline: 'none'
                                        }}
                                    />
                                    <span style={{ fontSize: '1.3rem', fontWeight: '900', color: colors.warning }}>€</span>
                                </div>
                                <p style={{ margin: '0.4rem 0 0 0', fontSize: '0.75rem', color: colors.textMuted }}>Fondo en metálico al abrir el servicio.</p>
                            </div>

                            {/* Cambio Final Contado Card */}
                            <div style={{ padding: '1.25rem', background: '#f8fafc', borderRadius: '16px', border: `2px solid ${countedCash ? colors.success : colors.border}` }}>
                                <div style={{ fontSize: '0.8rem', color: colors.textMuted, fontWeight: '700', textTransform: 'uppercase', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                        <Wallet size={18} color={colors.success} /> Cambio Final (Cierre)
                                    </span>
                                    <button
                                        onClick={() => setIsCloseModalOpen(true)}
                                        style={{ background: `${colors.success}15`, border: `1px solid ${colors.success}`, color: colors.success, borderRadius: '6px', padding: '2px 8px', fontSize: '0.7rem', fontWeight: '800', cursor: 'pointer' }}
                                    >
                                        🧮 Arqueo Z
                                    </button>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <input
                                        type="number"
                                        value={countedCash}
                                        onChange={(e) => setCountedCash(e.target.value)}
                                        placeholder={`Esp: ${expectedCash.toFixed(2)}€`}
                                        style={{
                                            fontSize: '1.5rem', fontWeight: '900', color: colors.success,
                                            background: 'transparent', border: 'none', borderBottom: `2px solid ${colors.success}`,
                                            width: '110px', outline: 'none'
                                        }}
                                    />
                                    <span style={{ fontSize: '1.3rem', fontWeight: '900', color: colors.success }}>€</span>
                                </div>
                                <div style={{ margin: '0.4rem 0 0 0', fontSize: '0.75rem', color: colors.textMuted, display: 'flex', justifyContent: 'space-between' }}>
                                    <span>Esperado: {expectedCash.toFixed(2)}€</span>
                                    {countedCash && (
                                        <span style={{ fontWeight: '800', color: Math.abs(discrepancy) < 0.05 ? colors.success : colors.danger }}>
                                            {discrepancy >= 0 ? '+' : ''}{discrepancy.toFixed(2)}€
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Service Status & Actions */}
                            <div style={{ padding: '1.25rem', background: serviceStatus.isActive ? `${colors.success}10` : '#f8fafc', borderRadius: '16px', border: `1px solid ${serviceStatus.isActive ? colors.success + '40' : colors.border}` }}>
                                <div style={{ fontSize: '0.8rem', color: serviceStatus.isActive ? colors.success : colors.textMuted, fontWeight: '700', textTransform: 'uppercase', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <Calendar size={18} /> Estado Servicio
                                </div>
                                <div style={{ fontWeight: '800', fontSize: '1rem', color: colors.text, marginBottom: '0.5rem' }}>
                                    {serviceStatus.isActive ? '🟢 Servicio Activo' : '🔴 Servicio Inactivo'}
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    {!serviceStatus.isActive ? (
                                        <button onClick={handleStartService} style={{ padding: '0.5rem 0.85rem', background: colors.success, color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer', fontSize: '0.8rem' }}>
                                            ▶ Iniciar
                                        </button>
                                    ) : (
                                        <button onClick={handleEndService} style={{ padding: '0.5rem 0.85rem', background: colors.danger, color: 'white', border: 'none', borderRadius: '8px', fontWeight: '800', cursor: 'pointer', fontSize: '0.8rem' }}>
                                            ⏹ Finalizar
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Quick Add Expense Buttons */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                                <button
                                    onClick={() => {
                                        setQuickExpForm({ concept: '', amount: '', paymentMethod: 'Efectivo', category: 'Sueldos', notes: '' });
                                        setQuickExpenseModal({ isOpen: true, type: 'staff' });
                                    }}
                                    style={{
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                                        padding: '0.65rem', background: colors.primary, color: 'white',
                                        border: 'none', borderRadius: '10px', fontWeight: '800', cursor: 'pointer',
                                        boxShadow: '0 3px 8px rgba(79, 70, 229, 0.2)', fontSize: '0.8rem'
                                    }}
                                >
                                    <Plus size={16} /> Gasto Personal (Camareros)
                                </button>
                                <button
                                    onClick={() => {
                                        setQuickExpForm({ concept: '', amount: '', paymentMethod: 'Efectivo', category: 'Varios', notes: '' });
                                        setQuickExpenseModal({ isOpen: true, type: 'general' });
                                    }}
                                    style={{
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                                        padding: '0.65rem', background: '#0284c7', color: 'white',
                                        border: 'none', borderRadius: '10px', fontWeight: '800', cursor: 'pointer',
                                        boxShadow: '0 3px 8px rgba(2, 132, 199, 0.2)', fontSize: '0.8rem'
                                    }}
                                >
                                    <Plus size={16} /> Gasto Vario (Hielo/Pan)
                                </button>
                            </div>
                        </div>

                        {/* LIVE FINANCIAL CARDS SUMMARY */}
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)',
                            gap: '1.25rem'
                        }}>
                            {/* Facturación Bruta */}
                            <div style={{ background: colors.surface, padding: '1.5rem', borderRadius: '20px', border: `1px solid ${colors.border}`, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                                <div style={{ fontSize: '0.8rem', color: colors.textMuted, fontWeight: '700', textTransform: 'uppercase' }}>Facturación Bruta (Hoy)</div>
                                <div style={{ fontSize: '1.8rem', fontWeight: '900', color: colors.text, margin: '0.4rem 0' }}>{(dashboardStats.totalRevenue || 0).toFixed(2)}€</div>
                                <div style={{ fontSize: '0.8rem', color: colors.textMuted, display: 'flex', justifyContent: 'space-between' }}>
                                    <span>💵 Efectivo: {(dashboardStats.cashRaw || 0).toFixed(2)}€</span>
                                    <span>💳 Tarjeta: {(dashboardStats.cardRaw || 0).toFixed(2)}€</span>
                                </div>
                            </div>

                            {/* Gastos de Personal */}
                            <div style={{ background: colors.surface, padding: '1.5rem', borderRadius: '20px', border: `1px solid ${colors.border}`, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                                <div style={{ fontSize: '0.8rem', color: colors.danger, fontWeight: '700', textTransform: 'uppercase' }}>Gastos Personal (Hoy)</div>
                                <div style={{ fontSize: '1.8rem', fontWeight: '900', color: colors.danger, margin: '0.4rem 0' }}>-{todayStaffExp.toFixed(2)}€</div>
                                <div style={{ fontSize: '0.8rem', color: colors.textMuted }}>Sueldos y extras anotados hoy</div>
                            </div>

                            {/* Gastos Varios */}
                            <div style={{ background: colors.surface, padding: '1.5rem', borderRadius: '20px', border: `1px solid ${colors.border}`, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                                <div style={{ fontSize: '0.8rem', color: colors.warning, fontWeight: '700', textTransform: 'uppercase' }}>Gastos Varios (Hoy)</div>
                                <div style={{ fontSize: '1.8rem', fontWeight: '900', color: colors.warning, margin: '0.4rem 0' }}>-{todayOtherExp.toFixed(2)}€</div>
                                <div style={{ fontSize: '0.8rem', color: colors.textMuted }}>Compras puntuales e imprevistos</div>
                            </div>

                            {/* Efectivo Esperado en Caja */}
                            <div style={{ background: colors.surface, padding: '1.5rem', borderRadius: '20px', border: `2px dashed ${colors.success}`, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                                <div style={{ fontSize: '0.8rem', color: colors.success, fontWeight: '800', textTransform: 'uppercase' }}>Efectivo Esperado en Caja</div>
                                <div style={{ fontSize: '1.8rem', fontWeight: '900', color: colors.success, margin: '0.4rem 0' }}>{expectedCash.toFixed(2)}€</div>
                                <div style={{ fontSize: '0.75rem', color: colors.textMuted }}>Fondo ({startingCash}€) + Efec. ({(dashboardStats.cashRaw || 0).toFixed(2)}€) - Gastos Efec. ({todayCashExpenses.toFixed(2)}€)</div>
                            </div>
                        </div>

                        {/* NET PROFIT HIGHLIGHT CARD */}
                        <div style={{
                            background: realNetProfit >= 0 
                                ? 'linear-gradient(135deg, #059669 0%, #047857 100%)' 
                                : 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)',
                            padding: isMobile ? '1.5rem' : '2.25rem',
                            borderRadius: '24px',
                            color: 'white',
                            display: 'flex',
                            flexDirection: isMobile ? 'column' : 'row',
                            justifyContent: 'space-between',
                            alignItems: isMobile ? 'flex-start' : 'center',
                            boxShadow: realNetProfit >= 0 ? '0 10px 25px rgba(5, 150, 105, 0.3)' : '0 10px 25px rgba(220, 38, 38, 0.3)',
                            gap: '1.5rem'
                        }}>
                            <div>
                                <div style={{ fontSize: '0.9rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', opacity: 0.9 }}>
                                    🚀 INGRESO NETO REAL DEL DÍA / SERVICIO (Facturación - Gastos Totales)
                                </div>
                                <div style={{ fontSize: isMobile ? '2.25rem' : '3.25rem', fontWeight: '900', marginTop: '0.25rem' }}>
                                    {realNetProfit.toFixed(2)}€
                                </div>
                                <div style={{ fontSize: '0.9rem', opacity: 0.85, marginTop: '0.25rem' }}>
                                    Facturación Bruta ({(dashboardStats.totalRevenue || 0).toFixed(2)}€) - Total Gastos ({todayTotalExp.toFixed(2)}€)
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '1rem', width: isMobile ? '100%' : 'auto' }}>
                                <button
                                    onClick={() => {
                                        printCashCloseTicket({
                                            salesCount: dashboardStats.ticketCount,
                                            tarjeta: dashboardStats.cardRaw,
                                            efectivo: dashboardStats.cashRaw,
                                            cardTips: dashboardStats.cardTipsRaw,
                                            fondo_caja: parseFloat(startingCash || 0),
                                            total: dashboardStats.totalRevenue,
                                            staffExp: todayStaffExp,
                                            otherExp: todayOtherExp,
                                            totalExp: todayTotalExp,
                                            cashExpenses: todayCashExpenses,
                                            efectivo_esperado: expectedCash,
                                            netProfit: realNetProfit,
                                            date: new Date()
                                        }, restaurantInfo);
                                    }}
                                    style={{
                                        flex: isMobile ? 1 : 'none',
                                        padding: '1rem 1.5rem',
                                        background: 'white',
                                        color: realNetProfit >= 0 ? '#047857' : '#b91c1c',
                                        border: 'none', borderRadius: '16px',
                                        fontWeight: '900', fontSize: '1rem', cursor: 'pointer',
                                        boxShadow: '0 4px 15px rgba(0,0,0,0.15)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem'
                                    }}
                                >
                                    <Printer size={20} /> Imprimir Balance Z
                                </button>
                                <button
                                    onClick={() => setIsCloseModalOpen(true)}
                                    style={{
                                        flex: isMobile ? 1 : 'none',
                                        padding: '1rem 1.5rem',
                                        background: 'rgba(255,255,255,0.2)',
                                        color: 'white',
                                        border: '1px solid rgba(255,255,255,0.4)', borderRadius: '16px',
                                        fontWeight: '900', fontSize: '1rem', cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem'
                                    }}
                                >
                                    <Receipt size={20} /> Ejecutar Cierre Z
                                </button>
                            </div>
                        </div>

                        {/* LIVE TABLE OF TODAY'S EXPENSES */}
                        <div style={{ background: colors.surface, borderRadius: '24px', padding: isMobile ? '1.5rem' : '2rem', border: `1px solid ${colors.border}`, boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '800', color: colors.text }}>Gastos Anotados Hoy ({todayExpenses.length})</h3>
                                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: colors.textMuted }}>Registro detallado de salidas de dinero registradas en la fecha actual.</p>
                                </div>
                            </div>

                            {todayExpenses.length === 0 ? (
                                <div style={{ padding: '3rem', textAlign: 'center', color: colors.textMuted, background: '#f8fafc', borderRadius: '16px', border: `1px dashed ${colors.border}` }}>
                                    No se han registrado gastos de personal ni gastos varios para el día de hoy.
                                </div>
                            ) : (
                                <div style={{ overflowX: 'auto' }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                                        <thead>
                                            <tr style={{ borderBottom: `2px solid ${colors.border}`, textAlign: 'left', color: colors.textMuted }}>
                                                <th style={{ padding: '0.75rem 1rem' }}>Concepto</th>
                                                <th style={{ padding: '0.75rem 1rem' }}>Categoría</th>
                                                <th style={{ padding: '0.75rem 1rem' }}>Forma de Pago</th>
                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Importe</th>
                                                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Acción</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {todayExpenses.map(exp => (
                                                <tr key={exp.id} style={{ borderBottom: `1px solid ${colors.border}` }}>
                                                    <td style={{ padding: '0.85rem 1rem', fontWeight: '700', color: colors.text }}>
                                                        {exp.concept || exp.description}
                                                        {exp.notes && <div style={{ fontSize: '0.75rem', color: colors.textMuted, fontWeight: 'normal' }}>{exp.notes}</div>}
                                                    </td>
                                                    <td style={{ padding: '0.85rem 1rem' }}>
                                                        <span style={{
                                                            padding: '0.25rem 0.65rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '800',
                                                            background: exp.category === 'Sueldos' ? `${colors.primary}15` : `${colors.warning}15`,
                                                            color: exp.category === 'Sueldos' ? colors.primary : colors.warning
                                                        }}>
                                                            {exp.category === 'Sueldos' ? 'Personal' : (exp.category || 'Varios')}
                                                        </span>
                                                    </td>
                                                    <td style={{ padding: '0.85rem 1rem', fontWeight: '600', color: colors.textMuted }}>
                                                        {exp.paymentMethod || exp.payment_method || 'Efectivo'}
                                                    </td>
                                                    <td style={{ padding: '0.85rem 1rem', textAlign: 'right', fontWeight: '900', color: colors.danger }}>
                                                        -{(parseFloat(exp.amount) || 0).toFixed(2)}€
                                                    </td>
                                                    <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                                                        <button
                                                            onClick={() => {
                                                                if (confirm(`¿Eliminar el gasto "${exp.concept || exp.description}"?`)) {
                                                                    deleteExpense(exp.id);
                                                                }
                                                            }}
                                                            style={{ background: 'none', border: 'none', color: colors.danger, cursor: 'pointer', padding: '0.4rem', borderRadius: '8px' }}
                                                        >
                                                            <Trash2 size={18} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>

                    </div>
                )}

                {/* --- SALES VIEW --- */}
                {activeSection === 'sales' && (
                    <div style={{ padding: isMobile ? '0.5rem' : '0' }}>
                        {/* SEARCH BAR */}
                        <div style={{ 
                            marginBottom: '1.5rem', background: colors.surface, borderRadius: '16px', 
                            padding: '0.75rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}`
                        }}>
                             <Search size={20} color={colors.textMuted} />
                             <input 
                                type="text"
                                placeholder="Buscar por ticket, mesa, importe..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', fontSize: '1rem', color: colors.text, fontWeight: '500' }}
                             />
                             {searchTerm && <button onClick={() => setSearchTerm('')} style={{ background: 'none', border: 'none', color: colors.textMuted, cursor: 'pointer' }}><CloseIcon size={18}/></button>}
                        </div>

                        {/* FILTER PILLS FOR TRANSACTIONS VIEW */}
                        <div style={{
                            display: 'flex',
                            gap: '0.75rem',
                            marginBottom: '1.5rem',
                            flexWrap: 'wrap',
                            alignItems: 'center'
                        }}>
                            <span style={{ fontSize: '0.85rem', fontWeight: '800', color: colors.textMuted, marginRight: '0.25rem' }}>
                                Filtrar tipo:
                            </span>
                            <button
                                onClick={() => setSalesTypeFilter('all')}
                                style={{
                                    padding: '0.5rem 1rem',
                                    borderRadius: '10px',
                                    border: `1px solid ${salesTypeFilter === 'all' ? 'transparent' : colors.border}`,
                                    background: salesTypeFilter === 'all' ? colors.primary : colors.surface,
                                    color: salesTypeFilter === 'all' ? 'white' : colors.text,
                                    fontWeight: '800',
                                    fontSize: '0.85rem',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                    boxShadow: salesTypeFilter === 'all' ? '0 4px 12px rgba(79, 70, 229, 0.25)' : 'none'
                                }}
                            >
                                📊 Todas ({filteredSales.length})
                            </button>
                            <button
                                onClick={() => setSalesTypeFilter('dining')}
                                style={{
                                    padding: '0.5rem 1rem',
                                    borderRadius: '10px',
                                    border: `1px solid ${salesTypeFilter === 'dining' ? 'transparent' : colors.border}`,
                                    background: salesTypeFilter === 'dining' ? '#059669' : colors.surface,
                                    color: salesTypeFilter === 'dining' ? 'white' : colors.text,
                                    fontWeight: '800',
                                    fontSize: '0.85rem',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                    boxShadow: salesTypeFilter === 'dining' ? '0 4px 12px rgba(5, 150, 105, 0.25)' : 'none'
                                }}
                            >
                                🍽️ Mesas Comida ({filteredSales.filter(s => !isDrinksOnlySale(s)).length})
                            </button>
                            <button
                                onClick={() => setSalesTypeFilter('drinks')}
                                style={{
                                    padding: '0.5rem 1rem',
                                    borderRadius: '10px',
                                    border: `1px solid ${salesTypeFilter === 'drinks' ? 'transparent' : colors.border}`,
                                    background: salesTypeFilter === 'drinks' ? '#7c3aed' : colors.surface,
                                    color: salesTypeFilter === 'drinks' ? 'white' : colors.text,
                                    fontWeight: '800',
                                    fontSize: '0.85rem',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s',
                                    boxShadow: salesTypeFilter === 'drinks' ? '0 4px 12px rgba(124, 58, 237, 0.25)' : 'none'
                                }}
                            >
                                🍷 Solo Bebida ({filteredSales.filter(s => isDrinksOnlySale(s)).length})
                            </button>
                        </div>

                        {(() => {
                            const displayedSales = filteredSales.filter(sale => {
                                if (salesTypeFilter === 'dining') return !isDrinksOnlySale(sale);
                                if (salesTypeFilter === 'drinks') return isDrinksOnlySale(sale);
                                return true;
                            });

                            if (displayedSales.length === 0) {
                                return (
                                    <div className="glass-panel" style={{ padding: '4rem', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                                        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🔍</div>
                                        <p style={{ fontSize: '1.2rem', marginBottom: '0.5rem' }}>No se han encontrado registros para este periodo y filtro.</p>
                                        <p style={{ fontSize: '0.9rem' }}>Prueba a cambiar el filtro arriba (ej: pulsando en "Semana", "Mes" o "Todas") o pulsa el botón "Refrescar Datos".</p>
                                        {syncStatus.sales.error && (
                                            <div style={{ marginTop: '1rem', color: '#ef4444', fontSize: '0.8rem', padding: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '8px' }}>
                                                Error de conexión: {syncStatus.sales.error}
                                            </div>
                                        )}
                                    </div>
                                );
                            }

                            return (
                                <div className="glass-panel animate-in" style={{ padding: '1.5rem', overflowX: 'auto' }}>
                                    {isMobile ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                            {displayedSales.sort((a, b) => new Date(b.date) - new Date(a.date)).map((sale) => {
                                                const isDrink = isDrinksOnlySale(sale);
                                                const dinersCount = parseInt(sale.diners) || 0;
                                                return (
                                                <React.Fragment key={sale.id}>
                                                <div style={{ 
                                                    padding: '1.25rem', background: colors.surface, borderRadius: '16px', 
                                                    marginBottom: '1rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                                                    border: expandedSale === sale.id ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
                                                    transition: 'all 0.2s' 
                                                }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', cursor: 'pointer' }} onClick={() => setExpandedSale(expandedSale === sale.id ? null : sale.id)}>
                                                        <span style={{ fontSize: '0.8rem', color: colors.textMuted, fontWeight: '700' }}>{new Date(sale.date).toLocaleString()}</span>
                                                        <div style={{ textAlign: 'right' }}>
                                                            {sale.discount_amount > 0 && <div style={{ fontSize: '0.7rem', color: colors.danger, fontWeight: '800' }}>Desc: -{sale.discount_amount.toFixed(2)}€</div>}
                                                            {sale.is_invitation && <div style={{ fontSize: '0.7rem', color: colors.warning, fontWeight: '800' }}>🎁 INVITACIÓN</div>}
                                                            <span style={{ fontWeight: '900', color: colors.text, fontSize: '1.1rem' }}>{parseFloat(sale.total || 0).toFixed(2)}€</span>
                                                        </div>
                                                    </div>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                            <div style={{ fontSize: '0.9rem', color: colors.textMuted, fontWeight: '600' }}>
                                                                Mesa: <b style={{ color: colors.text }}>{(sale.tableId || '-').toString().replace('table-', 'T')}</b>
                                                            </div>
                                                            {isDrink ? (
                                                                <span style={{
                                                                    background: 'rgba(168, 85, 247, 0.15)',
                                                                    color: '#7c3aed',
                                                                    padding: '2px 8px',
                                                                    borderRadius: '6px',
                                                                    fontSize: '0.72rem',
                                                                    fontWeight: '800'
                                                                }}>
                                                                    🍷 Solo Bebida
                                                                </span>
                                                            ) : (
                                                                <span style={{
                                                                    background: 'rgba(5, 150, 105, 0.15)',
                                                                    color: '#059669',
                                                                    padding: '2px 8px',
                                                                    borderRadius: '6px',
                                                                    fontSize: '0.72rem',
                                                                    fontWeight: '800'
                                                                }}>
                                                                    🍽️ Comida {dinersCount > 0 ? `(${dinersCount}p)` : ''}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                            <span style={{
                                                                padding: '6px 12px', borderRadius: '8px',
                                                                background: sale.paymentMethod === 'Efectivo' ? '#059669' : '#4f46e5',
                                                                color: '#ffffff',
                                                                boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
                                                                fontSize: '0.75rem', fontWeight: '900',
                                                                textTransform: 'uppercase', letterSpacing: '0.02em'
                                                            }}>
                                                                {sale.paymentMethod}
                                                            </span>
                                                            <button onClick={() => setExpandedSale(expandedSale === sale.id ? null : sale.id)} style={{ background: '#f1f5f9', border: 'none', padding: '0.4rem', borderRadius: '8px', color: colors.textMuted }}><Info size={18} /></button>
                                                            <button onClick={() => handleReprint(sale)} style={{ background: 'rgba(16, 185, 129, 0.1)', border: 'none', padding: '0.4rem', borderRadius: '8px', color: colors.success }}><Printer size={18} /></button>
                                                            <button onClick={() => handleDeleteSale(sale.id)} style={{ background: 'rgba(239, 68, 68, 0.1)', border: 'none', padding: '0.4rem', borderRadius: '8px', color: colors.danger }}><Trash2 size={16} /></button>
                                                        </div>
                                                    </div>

                                                    <AnimatePresence>
                                                        {expandedSale === sale.id && (
                                                            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                                                                <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: `1px solid ${colors.border}`, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                                                    <div style={{ fontSize: '0.75rem', color: colors.textMuted, fontWeight: '800', letterSpacing: '0.05em' }}>DETALLE DE PEDIDO</div>
                                                                    { (typeof sale.items === 'string' ? JSON.parse(sale.items) : (sale.items || [])).map((item, idx) => (
                                                                        <div key={idx} style={{ padding: '0.75rem', background: '#f8fafc', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                                                <span style={{ fontWeight: '700', color: colors.text, fontSize: '0.85rem' }}>{item.quantity}x {item.name}</span>
                                                                                {item.notes && <span style={{ color: colors.warning, fontSize: '0.7rem', fontWeight: '600' }}>📝 {item.notes}</span>}
                                                                            </div>
                                                                            <span style={{ fontWeight: '800', color: colors.success }}>{(item.price * item.quantity).toFixed(2)}€</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </motion.div>
                                                        )}
                                                    </AnimatePresence>
                                                </div>
                                                </React.Fragment>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                                            <thead>
                                                <tr style={{ background: 'rgba(255,255,255,0.05)', borderBottom: `1px solid rgba(255,255,255,0.1)` }}>
                                                    <th style={{ padding: '1.25rem', textAlign: 'left', color: '#ffffff', fontWeight: '800', letterSpacing: '0.05em' }}>FECHA Y HORA</th>
                                                    <th style={{ padding: '1.25rem', textAlign: 'left', color: '#ffffff', fontWeight: '800', letterSpacing: '0.05em' }}>TICKET</th>
                                                    <th style={{ padding: '1.25rem', textAlign: 'left', color: '#ffffff', fontWeight: '800', letterSpacing: '0.05em' }}>MESA</th>
                                                    <th style={{ padding: '1.25rem', textAlign: 'left', color: '#ffffff', fontWeight: '800', letterSpacing: '0.05em' }}>METODO</th>
                                                    <th style={{ padding: '1.25rem', textAlign: 'right', color: '#ffffff', fontWeight: '800', letterSpacing: '0.05em' }}>TOTAL</th>
                                                    <th style={{ padding: '1.25rem', textAlign: 'center', color: '#ffffff', fontWeight: '800', letterSpacing: '0.05em' }}>ACCIONES</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {displayedSales.sort((a, b) => new Date(b.date) - new Date(a.date)).map((sale) => {
                                                    const isDrink = isDrinksOnlySale(sale);
                                                    const dinersCount = parseInt(sale.diners) || 0;
                                                    return (
                                                    <React.Fragment key={sale.id}>
                                                        <tr 
                                                            style={{ 
                                                                borderBottom: `1px solid ${colors.border}`, 
                                                                cursor: 'pointer', 
                                                                background: expandedSale === sale.id ? 'rgba(59, 130, 246, 0.03)' : 'transparent',
                                                                transition: 'all 0.2s' 
                                                            }}
                                                            onClick={() => setExpandedSale(expandedSale === sale.id ? null : sale.id)}
                                                        >
                                                            <td style={{ padding: '1.25rem', color: colors.text, fontWeight: '600' }}>{new Date(sale.date).toLocaleString()}</td>
                                                            <td style={{ padding: '1.25rem', fontFamily: 'monospace', color: colors.textMuted, fontWeight: '700' }}>#{sale.ticket_number || sale.id?.toString().slice(-6).toUpperCase()}</td>
                                                            <td style={{ padding: '1.25rem', color: colors.text, fontWeight: '700' }}>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                                    <span>{(sale.tableId || '-').toString().replace('table-', 'T')}</span>
                                                                    {isDrink ? (
                                                                        <span style={{
                                                                            background: 'rgba(168, 85, 247, 0.15)',
                                                                            color: '#7c3aed',
                                                                            padding: '2px 8px',
                                                                            borderRadius: '6px',
                                                                            fontSize: '0.72rem',
                                                                            fontWeight: '800'
                                                                        }}>
                                                                            🍷 Bebida
                                                                        </span>
                                                                    ) : (
                                                                        <span style={{
                                                                            background: 'rgba(5, 150, 105, 0.15)',
                                                                            color: '#059669',
                                                                            padding: '2px 8px',
                                                                            borderRadius: '6px',
                                                                            fontSize: '0.72rem',
                                                                            fontWeight: '800'
                                                                        }}>
                                                                            🍽️ Comida {dinersCount > 0 ? `(${dinersCount}p)` : ''}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td style={{ padding: '1.25rem' }}>
                                                                <span style={{
                                                                    padding: '6px 14px', borderRadius: '10px',
                                                                    background: sale.paymentMethod === 'Efectivo' ? '#059669' : '#4f46e5',
                                                                    color: '#ffffff',
                                                                    boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
                                                                    fontSize: '0.8rem', fontWeight: '900',
                                                                    textTransform: 'uppercase', letterSpacing: '0.02em'
                                                                }}>
                                                                    {sale.paymentMethod}
                                                                </span>
                                                            </td>
                                                            <td style={{ padding: '1.25rem', textAlign: 'right' }}>
                                                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                                                                    <span style={{ fontSize: '1.1rem', fontWeight: '900', color: '#ffffff' }}>{parseFloat(sale.total || 0).toFixed(2)}€</span>
                                                                    {sale.discount_amount > 0 && <span style={{ fontSize: '0.7rem', color: colors.danger, fontWeight: '800' }}>Desc: -{sale.discount_amount.toFixed(2)}€</span>}
                                                                </div>
                                                            </td>
                                                            <td style={{ padding: '1.25rem', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                                                                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                                                    <button onClick={() => handleReprint(sale)} title="Reimprimir" style={{ padding: '0.5rem', borderRadius: '10px', border: 'none', background: 'rgba(16, 185, 129, 0.1)', color: colors.success, cursor: 'pointer' }}><Printer size={18} /></button>
                                                                    <button onClick={() => handleDeleteSale(sale.id)} title="Borrar" style={{ padding: '0.5rem', borderRadius: '10px', border: 'none', background: 'rgba(239, 68, 68, 0.1)', color: colors.danger, cursor: 'pointer' }}><Trash2 size={18} /></button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                        {expandedSale === sale.id && (
                                                            <tr style={{ background: '#f8fafc' }}>
                                                                <td colSpan={6} style={{ padding: '1.5rem', borderBottom: `1px solid ${colors.border}` }}>
                                                                    <div style={{ fontSize: '0.8rem', color: colors.textMuted, fontWeight: '800', marginBottom: '1rem', letterSpacing: '0.05em' }}>DETALLE DE LA TRANSACCIÓN</div>
                                                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '1rem' }}>
                                                                        {(typeof sale.items === 'string' ? JSON.parse(sale.items) : (sale.items || [])).map((item, idx) => (
                                                                            <div key={idx} style={{ padding: '1rem', background: 'white', borderRadius: '12px', boxShadow: '0 2px 4px rgba(0,0,0,0.02)', border: `1px solid ${colors.border}` }}>
                                                                                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '800', fontSize: '0.9rem', color: colors.text }}>
                                                                                    <span>{item.quantity}x {item.name}</span>
                                                                                    <span style={{ color: '#ffffff' }}>{(item.price * item.quantity).toFixed(2)}€</span>
                                                                                </div>
                                                                                {item.notes && <div style={{ marginTop: '0.4rem', color: colors.warning, fontSize: '0.75rem', fontWeight: '600' }}>📝 {item.notes}</div>}
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </React.Fragment>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    )}
                                </div>
                            );
                        })()}
                    </div>
                )}

                {/* --- MENU VIEW --- */}
                {activeSection === 'menu' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                        {/* Summary Headers */}
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
                            gap: isMobile ? '0.75rem' : '1rem'
                        }}>
                            {[
                                { type: 'Estrella', label: 'Estrellas', icon: '⭐', color: colors.warning, desc: 'Alta Pop / Alta Margen', strategy: 'Mantener calidad.' },
                                { type: 'Vaca Lechera', label: 'Vacas', icon: '🐮', color: colors.success, desc: 'Alta Pop / Bajo Margen', strategy: 'Optimizar costes.' },
                                { type: 'Puzzle', label: 'Puzzles', icon: '❓', color: colors.primary, desc: 'Baja Pop / Alta Margen', strategy: 'Promocionar más.' },
                                { type: 'Perro', label: 'Perros', icon: '🐕', color: colors.danger, desc: 'Baja Pop / Bajo Margen', strategy: 'Eliminar o cambiar.' }
                            ].map(group => (
                                <div key={group.type} style={{ 
                                    padding: '1.25rem', background: colors.surface, borderRadius: '16px',
                                    border: `1px solid ${colors.border}`, borderTop: `4px solid ${group.color}`,
                                    boxShadow: '0 4px 12px rgba(0,0,0,0.03)'
                                }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
                                        <span style={{ fontSize: '1.25rem' }}>{group.icon}</span>
                                        <b style={{ color: colors.text, fontSize: '0.9rem', fontWeight: '800' }}>{group.label}</b>
                                    </div>
                                    <div style={{ fontSize: '0.75rem', color: colors.textMuted, marginBottom: '0.75rem', lineHeight: '1.4' }}>{group.desc}</div>
                                    <div style={{ fontSize: '0.75rem', fontWeight: '700', color: group.color, background: `${group.color}10`, padding: '0.5rem', borderRadius: '8px' }}>
                                        💡 {group.strategy}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* List by Groups */}
                        {['Estrella', 'Vaca Lechera', 'Puzzle', 'Perro'].map(type => {
                            const groupItems = menuMatrix.filter(i => i.type === type);
                            if (groupItems.length === 0) return null;

                            return (
                                <div key={type} style={{ background: colors.surface, padding: '1.5rem', borderRadius: '20px', border: `1px solid ${colors.border}`, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                                    <h3 style={{ margin: '0 0 1.5rem 0', display: 'flex', alignItems: 'center', gap: '0.75rem', color: colors.text, fontWeight: '800' }}>
                                        {type === 'Estrella' && <TrendingUp size={20} color={colors.warning} />}
                                        {type === 'Vaca Lechera' && <TrendingUp size={20} color={colors.success} />}
                                        {type === 'Puzzle' && <TrendingUp size={20} color={colors.primary} />}
                                        {type === 'Perro' && <TrendingUp size={20} color={colors.danger} />}
                                        {type === 'Estrella' ? 'Favoritos del Cliente' :
                                            type === 'Vaca Lechera' ? 'Clásicos Populares' :
                                                type === 'Puzzle' ? 'Oportunidades de Mejora' : 'Revisión Necesaria'}
                                        <span style={{ fontSize: '0.9rem', color: colors.textMuted, fontWeight: '600' }}>({groupItems.length} productos)</span>
                                    </h3>

                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.25rem' }}>
                                        {groupItems.map(item => (
                                            <div key={item.id} style={{ 
                                                padding: '1rem', background: '#f8fafc', borderRadius: '16px', 
                                                display: 'flex', gap: '1rem', alignItems: 'center', border: `1px solid ${colors.border}`
                                            }}>
                                                <div style={{
                                                    width: '64px', height: '64px',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    fontSize: '1.5rem', background: 'white',
                                                    borderRadius: '12px', overflow: 'hidden', border: `1px solid ${colors.border}`,
                                                    boxShadow: '0 2px 4px rgba(0,0,0,0.03)'
                                                }}>
                                                    {(String(item.image || '').startsWith('data:image') || String(item.image || '').startsWith('http') || String(item.image || '').startsWith('/'))
                                                        ? <img src={item.image} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                        : item.image || '🍽️'}
                                                </div>
                                                <div style={{ flex: 1 }}>
                                                    <div style={{ fontWeight: '800', fontSize: '0.95rem', color: colors.text, marginBottom: '0.25rem' }}>{item.name}</div>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                                                        <span style={{ color: colors.textMuted, fontWeight: '600' }}>Ventas: <b style={{ color: colors.text }}>{item.sold}</b></span>
                                                        <span style={{ color: colors.success, fontWeight: '800' }}>+{item.margin.toFixed(2)}€ marg.</span>
                                                    </div>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: colors.textMuted, marginTop: '0.25rem' }}>
                                                        <span>Coste: {item.cost.toFixed(2)}€ | PVP: {parseFloat(item.price).toFixed(2)}€</span>
                                                        <span style={{ fontWeight: '700', color: colors.primary }}>Ganancia: {(item.margin * item.sold).toFixed(2)}€</span>
                                                    </div>
                                                    <div style={{ height: '6px', background: 'white', borderRadius: '3px', marginTop: '0.75rem', overflow: 'hidden', border: `1px solid ${colors.border}` }}>
                                                        <div style={{ 
                                                            width: `${Math.min((item.sold / 50) * 100, 100)}%`, 
                                                            height: '100%', 
                                                            background: type === 'Estrella' ? colors.warning : colors.primary,
                                                            borderRadius: '3px'
                                                        }} />
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}

                        {menuMatrix.length === 0 && (
                            <div style={{ textAlign: 'center', padding: '5rem', color: colors.textMuted, background: colors.surface, borderRadius: '24px', border: `1px dashed ${colors.border}` }}>
                                <UtensilsCrossed size={48} style={{ marginBottom: '1.5rem', opacity: 0.3 }} />
                                         <p style={{ fontSize: '0.9rem' }}>Realiza algunas ventas para generar la matriz de ingeniería de menú.</p>
                            </div>
                        )}
                    </div>
                )}

                {/* --- CASH CLOSE VIEW --- */}
                {activeSection === 'cash' && (
                    <div style={{ background: colors.surface, borderRadius: '24px', overflow: 'hidden', border: `1px solid ${colors.border}`, boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
                        <div style={{ padding: isMobile ? '1.5rem' : '2.5rem', borderBottom: `1px solid ${colors.border}`, background: '#f8fafc' }}>
                            <h2 style={{ margin: '0 0 0.5rem 0', fontSize: isMobile ? '1.25rem' : '1.75rem', fontWeight: '800', color: colors.text }}>Cierre de Caja (Z)</h2>
                            <p style={{ color: colors.textMuted, fontSize: '0.95rem', fontWeight: '500' }}>Verifica el efectivo y genera el reporte fiscal del día.</p>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '0' }}>
                            {/* LEFT: SUMMARY */}
                            <div style={{ padding: isMobile ? '1.5rem' : '2.5rem', borderRight: isMobile ? 'none' : `1px solid ${colors.border}`, borderBottom: isMobile ? `1px solid ${colors.border}` : 'none' }}>
                                <h3 style={{ marginBottom: '1.5rem', color: colors.warning, fontSize: '1.1rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <Receipt size={20} /> Resumen del Sistema
                                </h3>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '1.25rem', background: '#f1f5f9', borderRadius: '12px', fontSize: '0.95rem', fontWeight: '600' }}>
                                        <span style={{ color: colors.textMuted }}>Ventas Totales</span>
                                        <span style={{ fontWeight: '800', color: colors.text }}>{dashboardStats.totalRevenue.toFixed(2)}€</span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '1.25rem', background: '#f1f5f9', borderRadius: '12px', fontSize: '0.95rem', fontWeight: '600' }}>
                                        <span style={{ color: colors.textMuted }}>Cobros Tarjeta</span>
                                        <span style={{ fontWeight: '800', color: colors.primary }}>{dashboardStats.cardRaw.toFixed(2)}€</span>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '1.25rem', background: `${colors.primary}08`, borderRadius: '12px', border: `2px dashed ${colors.primary}40`, fontSize: '0.95rem', fontWeight: '600' }}>
                                        <span style={{ color: colors.primary }}>Fondo de Caja</span>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                            <input 
                                                type="number" 
                                                value={startingCash} 
                                                onChange={(e) => setStartingCash(e.target.value)} 
                                                placeholder="0.00"
                                                style={{ width: '80px', textAlign: 'right', background: 'transparent', border: 'none', borderBottom: `2px solid ${colors.primary}`, color: colors.primary, fontWeight: '800', outline: 'none' }}
                                            />
                                            <span style={{ color: colors.primary }}>€</span>
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '1.5rem', background: `${colors.success}08`, borderRadius: '16px', border: `1px solid ${colors.success}30`, fontSize: '1rem' }}>
                                        <span style={{ color: colors.success, fontWeight: '800' }}>Efectivo Esperado</span>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                                            <span style={{ fontWeight: '900', color: colors.success, fontSize: '1.4rem' }}>{expectedCash.toFixed(2)}€</span>
                                            <span style={{ fontSize: '0.75rem', color: colors.success, fontWeight: '600' }}>(Ventas {dashboardStats.cashRaw.toFixed(2)} + Fondo)</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* RIGHT: ACTION */}
                            <div style={{ padding: isMobile ? '2.5rem 1.5rem' : '2.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'center', background: '#f8fafc' }}>
                                <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                                    <AlertCircle size={48} color={colors.textMuted} style={{ margin: '0 auto 1.5rem auto', opacity: 0.5 }} />
                                    <p style={{ fontSize: '0.95rem', color: colors.textMuted, fontWeight: '600', lineHeight: '1.6' }}>
                                        Al realizar el Cierre Z, se generará un registro inmutable de las ventas de hoy y se reseteará el acumulado diario.
                                    </p>
                                </div>

                                {cashCloses.some(c => new Date(c.date).toDateString() === new Date().toDateString()) ? (
                                    <div style={{ textAlign: 'center', padding: '2.5rem', background: `${colors.success}10`, borderRadius: '20px', border: `1px solid ${colors.success}30`, boxShadow: '0 4px 12px rgba(16, 185, 129, 0.05)' }}>
                                        <CheckCircle size={40} color={colors.success} style={{ marginBottom: '1rem' }} />
                                        <h3 style={{ color: colors.success, margin: 0, fontSize: '1.25rem', fontWeight: '800' }}>Caja Cerrada</h3>
                                        <p style={{ margin: '0.75rem 0 0 0', fontSize: '0.9rem', color: colors.textMuted, fontWeight: '600' }}>El cierre para el día de hoy ya ha sido registrado.</p>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => setIsCloseModalOpen(true)}
                                        disabled={dashboardStats.totalRevenue === 0}
                                        style={{
                                            padding: '1.25rem',
                                            background: dashboardStats.totalRevenue > 0 ? colors.success : '#e2e8f0',
                                            color: 'white',
                                            border: 'none', borderRadius: '16px',
                                            fontSize: '1.1rem', fontWeight: '900',
                                            cursor: dashboardStats.totalRevenue > 0 ? 'pointer' : 'not-allowed',
                                            boxShadow: dashboardStats.totalRevenue > 0 ? `0 10px 15px -3px ${colors.success}40` : 'none',
                                            transition: 'all 0.2s'
                                        }}
                                    >
                                        EJECUTAR CIERRE Z
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* HISTORY */}
                        <div style={{ padding: '2rem', borderTop: `1px solid ${colors.border}` }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '800', color: colors.text }}>Historial de Cierres Recientes</h3>
                                <Calendar size={20} color={colors.textMuted} />
                            </div>
                            <div style={{ display: 'flex', gap: '1.25rem', overflowX: 'auto', paddingBottom: '1.5rem' }}>
                                {cashCloses.length === 0 ? (
                                    <div style={{ padding: '3rem', textAlign: 'center', width: '100%', color: colors.textMuted, background: '#f8fafc', borderRadius: '16px', border: `1px dashed ${colors.border}` }}>
                                        No hay registros de cierres anteriores.
                                    </div>
                                ) : (
                                    cashCloses.sort((a,b) => new Date(b.date) - new Date(a.date)).map(close => (
                                        <div
                                            key={close.id}
                                            style={{
                                                minWidth: '240px', padding: '1.25rem', background: 'white',
                                                borderRadius: '16px', border: `1px solid ${colors.border}`,
                                                boxShadow: '0 2px 6px rgba(0,0,0,0.02)', cursor: 'pointer',
                                                transition: 'transform 0.2s, box-shadow 0.2s'
                                            }}
                                            onClick={() => {
                                                if (confirm(`¿Reimprimir Cierre Z del ${new Date(close.date).toLocaleDateString()}?`)) {
                                                    printCashCloseTicket(close, restaurantInfo);
                                                }
                                            }}
                                            onMouseEnter={(e) => {
                                                e.currentTarget.style.transform = 'translateY(-4px)';
                                                e.currentTarget.style.boxShadow = '0 10px 20px rgba(0,0,0,0.05)';
                                            }}
                                            onMouseLeave={(e) => {
                                                e.currentTarget.style.transform = 'translateY(0)';
                                                e.currentTarget.style.boxShadow = '0 2px 6px rgba(0,0,0,0.02)';
                                            }}
                                        >
                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                                                <span style={{ fontSize: '0.8rem', color: colors.textMuted, fontWeight: '700' }}>{new Date(close.date).toLocaleDateString()}</span>
                                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                    <Printer size={16} color={colors.primary} onClick={(e) => { e.stopPropagation(); printCashCloseTicket(close, restaurantInfo); }} />
                                                    <Trash2 size={16} color={colors.danger} onClick={(e) => { e.stopPropagation(); deleteCashClose(close.id); }} />
                                                </div>
                                            </div>
                                            <div style={{ fontSize: '1.5rem', fontWeight: '900', color: colors.text, marginBottom: '0.5rem' }}>{parseFloat(close.total || 0).toFixed(2)}€</div>
                                            <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.8rem' }}>
                                                <span style={{ color: colors.success, fontWeight: '700' }}>Ef: {parseFloat(close.efectivo || 0).toFixed(2)}€</span>
                                                <span style={{ color: colors.primary, fontWeight: '700' }}>Tj: {parseFloat(close.tarjeta || 0).toFixed(2)}€</span>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* --- PRODUCTS VIEW --- */}
                {activeSection === 'products' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                        {/* Search and Filters */}
                        <div style={{ 
                            background: colors.surface, borderRadius: '16px', 
                            padding: '1rem 1.5rem', display: 'flex', flexDirection: isMobile ? 'column' : 'row', gap: '1rem',
                            alignItems: isMobile ? 'stretch' : 'center',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.03)', border: `1px solid ${colors.border}`
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, background: '#f8fafc', padding: '0.5rem 1rem', borderRadius: '12px', border: `1px solid ${colors.border}` }}>
                                <Search size={18} color={colors.textMuted} />
                                <input 
                                    type="text"
                                    placeholder="Buscar producto o categoría..."
                                    value={productSearch}
                                    onChange={(e) => setProductSearch(e.target.value)}
                                    style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', color: colors.text, fontWeight: '500' }}
                                />
                                {productSearch && <button onClick={() => setProductSearch('')} style={{ background: 'none', border: 'none', color: colors.textMuted, cursor: 'pointer' }}><CloseIcon size={16}/></button>}
                            </div>
                            {isMobile && (
                                <button
                                    onClick={exportProductsCSV}
                                    style={{
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                                        padding: '0.75rem', background: 'white', color: colors.text, border: `1px solid ${colors.border}`,
                                        borderRadius: '12px', cursor: 'pointer', fontWeight: '700'
                                    }}
                                >
                                    <Download size={18} /> Exportar CSV
                                </button>
                            )}
                        </div>

                        {/* KPI Summary Row */}
                        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '1rem' }}>
                            <div style={{ padding: '1.25rem', background: colors.surface, borderRadius: '16px', border: `1px solid ${colors.border}`, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                                <div style={{ fontSize: '0.75rem', fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', marginBottom: '0.25rem' }}>Total Unidades Vendidas</div>
                                <div style={{ fontSize: '1.5rem', fontWeight: '900', color: colors.text }}>
                                    {periodProductsSold.reduce((acc, p) => acc + p.sold, 0)} uds.
                                </div>
                            </div>
                            <div style={{ padding: '1.25rem', background: colors.surface, borderRadius: '16px', border: `1px solid ${colors.border}`, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                                <div style={{ fontSize: '0.75rem', fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', marginBottom: '0.25rem' }}>Producto Más Vendido</div>
                                <div style={{ fontSize: '1.2rem', fontWeight: '900', color: colors.primary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {periodProductsSold.length > 0 
                                        ? [...periodProductsSold].sort((a,b) => b.sold - a.sold)[0].name 
                                        : 'Ninguno'} 
                                    <span style={{ fontSize: '0.85rem', color: colors.text, fontWeight: '700', marginLeft: '0.5rem' }}>
                                        ({periodProductsSold.length > 0 ? [...periodProductsSold].sort((a,b) => b.sold - a.sold)[0].sold : 0} uds)
                                    </span>
                                </div>
                            </div>
                            <div style={{ padding: '1.25rem', background: colors.surface, borderRadius: '16px', border: `1px solid ${colors.border}`, boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                                <div style={{ fontSize: '0.75rem', fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', marginBottom: '0.25rem' }}>Producto Más Rentable</div>
                                <div style={{ fontSize: '1.2rem', fontWeight: '900', color: colors.success, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {periodProductsSold.length > 0 
                                        ? [...periodProductsSold].sort((a,b) => b.profit - a.profit)[0].name 
                                        : 'Ninguno'}
                                    <span style={{ fontSize: '0.85rem', color: colors.text, fontWeight: '700', marginLeft: '0.5rem' }}>
                                        ({periodProductsSold.length > 0 ? [...periodProductsSold].sort((a,b) => b.profit - a.profit)[0].profit.toFixed(2) : 0}€)
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Products Sold Table */}
                        <div style={{ background: colors.surface, borderRadius: '20px', border: `1px solid ${colors.border}`, boxShadow: '0 4px 12px rgba(0,0,0,0.02)', padding: '1.5rem', overflowX: 'auto' }}>
                            {sortedPeriodProducts.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '3rem', color: colors.textMuted }}>
                                    No se encontraron productos vendidos en este periodo o con la búsqueda actual.
                                </div>
                            ) : (
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                                    <thead>
                                        <tr style={{ borderBottom: `2px solid ${colors.border}` }}>
                                            {[
                                                { label: 'Producto', field: 'name' },
                                                { label: 'Categoría', field: 'category' },
                                                { label: 'Uds. Vendidas', field: 'sold' },
                                                { label: 'Ingresos', field: 'revenue' },
                                                { label: 'Coste Total', field: 'totalCost' },
                                                { label: 'Margen Neto', field: 'profit' }
                                            ].map((col) => (
                                                <th 
                                                    key={col.field}
                                                    onClick={() => {
                                                        if (productSortField === col.field) {
                                                            setProductSortAsc(!productSortAsc);
                                                        } else {
                                                            setProductSortField(col.field);
                                                            setProductSortAsc(col.field === 'name' || col.field === 'category');
                                                        }
                                                    }}
                                                    style={{ 
                                                        padding: '1rem', textAlign: col.field === 'name' || col.field === 'category' ? 'left' : 'right', 
                                                        color: colors.text, fontWeight: '800', cursor: 'pointer', userSelect: 'none'
                                                    }}
                                                >
                                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', justifyContent: col.field === 'name' || col.field === 'category' ? 'flex-start' : 'flex-end' }}>
                                                        {col.label}
                                                        {productSortField === col.field && (productSortAsc ? ' ↑' : ' ↓')}
                                                    </div>
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sortedPeriodProducts.map((p, idx) => (
                                            <tr key={idx} style={{ borderBottom: `1px solid ${colors.border}`, transition: 'background 0.2s' }}>
                                                <td style={{ padding: '1rem', fontWeight: '700', color: colors.text }}>{p.name}</td>
                                                <td style={{ padding: '1rem', color: colors.textMuted, textTransform: 'capitalize' }}>{p.category}</td>
                                                <td style={{ padding: '1rem', textAlign: 'right', fontWeight: '800', color: colors.text }}>{p.sold}</td>
                                                <td style={{ padding: '1rem', textAlign: 'right', fontWeight: '700', color: colors.text }}>{p.revenue.toFixed(2)}€</td>
                                                <td style={{ padding: '1rem', textAlign: 'right', color: colors.textMuted }}>{p.totalCost.toFixed(2)}€</td>
                                                <td style={{ padding: '1rem', textAlign: 'right', fontWeight: '900', color: p.profit >= 0 ? colors.success : colors.danger }}>
                                                    {p.profit.toFixed(2)}€
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                )}

                {/* --- EXPENSES VIEW --- */}
                {activeSection === 'expenses' && (
                    <ExpenseManagement />
                )}

                {/* --- STAFF EXPENSES VIEW --- */}
                {activeSection === 'staff_expenses' && (
                    <StaffExpensesManagement />
                )}
            </div>

            {/* --- INVOICE DATA MODAL --- */}
            <AnimatePresence>
                {invoiceModal.isOpen && (
                    <div style={{
                        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                        background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(8px)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem'
                    }}>
                        <motion.div
                            initial={{ opacity: 0, y: 30 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 30 }}
                            style={{ 
                                width: '100%', maxWidth: '450px', padding: '2.5rem', 
                                background: colors.surface, borderRadius: '24px', 
                                border: `1px solid ${colors.border}`, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.15)',
                                position: 'relative' 
                            }}
                        >
                            <button
                                onClick={() => setInvoiceModal({ ...invoiceModal, isOpen: false })}
                                style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', background: '#f1f5f9', border: 'none', borderRadius: '12px', padding: '0.5rem', cursor: 'pointer', color: colors.textMuted }}
                            >
                                <CloseIcon size={20} />
                            </button>

                            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                                <div style={{ width: '60px', height: '60px', borderRadius: '16px', background: `${colors.primary}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem auto' }}>
                                    <FileText color={colors.primary} size={30} />
                                </div>
                                <h3 style={{ margin: 0, color: colors.text, fontSize: '1.5rem', fontWeight: '800' }}>Factura Proforma</h3>
                                <p style={{ color: colors.textMuted, fontSize: '0.9rem', marginTop: '0.5rem' }}>Completa los datos fiscales del cliente.</p>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', color: colors.text, fontWeight: '700', marginBottom: '0.5rem' }}>Nombre / Razón Social</label>
                                    <input
                                        type="text"
                                        value={invoiceModal.customerData.name}
                                        onChange={(e) => setInvoiceModal({ ...invoiceModal, customerData: { ...invoiceModal.customerData, name: e.target.value } })}
                                        style={{ width: '100%', padding: '1rem', background: '#f8fafc', border: `1px solid ${colors.border}`, borderRadius: '12px', color: colors.text, fontWeight: '600', outline: 'none' }}
                                        placeholder="Ej: Juan Pérez S.L."
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', color: colors.text, fontWeight: '700', marginBottom: '0.5rem' }}>NIF / CIF</label>
                                    <input
                                        type="text"
                                        value={invoiceModal.customerData.nif}
                                        onChange={(e) => setInvoiceModal({ ...invoiceModal, customerData: { ...invoiceModal.customerData, nif: e.target.value } })}
                                        style={{ width: '100%', padding: '1rem', background: '#f8fafc', border: `1px solid ${colors.border}`, borderRadius: '12px', color: colors.text, fontWeight: '600', outline: 'none' }}
                                        placeholder="Ej: B12345678"
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.85rem', color: colors.text, fontWeight: '700', marginBottom: '0.5rem' }}>Domicilio Fiscal</label>
                                    <input
                                        type="text"
                                        value={invoiceModal.customerData.address}
                                        onChange={(e) => setInvoiceModal({ ...invoiceModal, customerData: { ...invoiceModal.customerData, address: e.target.value } })}
                                        style={{ width: '100%', padding: '1rem', background: '#f8fafc', border: `1px solid ${colors.border}`, borderRadius: '12px', color: colors.text, fontWeight: '600', outline: 'none' }}
                                        placeholder="Ej: Calle Gran Vía 123, Madrid"
                                    />
                                </div>

                                <button
                                    onClick={() => {
                                        const { sale, customerData } = invoiceModal;
                                        printBillTicket(
                                            sale.tableName || `Mesa ${sale.tableId?.toString().replace('table-', '') || '?'}`,
                                            JSON.parse(sale.items || '[]'),
                                            parseFloat(sale.original_total || sale.total),
                                            restaurantInfo,
                                            sale.discount_percent || 0,
                                            sale.is_invitation || false,
                                            sale.id,
                                            customerData
                                        );
                                        setInvoiceModal({ ...invoiceModal, isOpen: false });
                                    }}
                                    disabled={!invoiceModal.customerData.name || !invoiceModal.customerData.nif}
                                    style={{
                                        width: '100%', padding: '1.25rem', marginTop: '1rem',
                                        background: (!invoiceModal.customerData.name || !invoiceModal.customerData.nif) ? '#e2e8f0' : colors.primary,
                                        border: 'none', borderRadius: '16px',
                                        color: 'white', fontWeight: '900', cursor: 'pointer',
                                        boxShadow: (!invoiceModal.customerData.name || !invoiceModal.customerData.nif) ? 'none' : `0 10px 15px -3px ${colors.primary}40`,
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    IMPRIMIR FACTURA
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* --- QUICK EXPENSE MODAL --- */}
            <AnimatePresence>
                {quickExpenseModal.isOpen && (
                    <div style={{
                        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                        background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(8px)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '1rem'
                    }}>
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            style={{ 
                                width: '100%', maxWidth: '450px', padding: '2rem', 
                                background: colors.surface, borderRadius: '24px', 
                                border: `1px solid ${colors.border}`, boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
                                position: 'relative' 
                            }}
                        >
                            <button
                                onClick={() => setQuickExpenseModal({ isOpen: false, type: 'staff' })}
                                style={{ position: 'absolute', top: '1.25rem', right: '1.25rem', background: '#f1f5f9', border: 'none', borderRadius: '12px', padding: '0.5rem', cursor: 'pointer', color: colors.textMuted }}
                            >
                                <CloseIcon size={20} />
                            </button>

                            <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                                <div style={{ 
                                    width: '56px', height: '56px', borderRadius: '16px', 
                                    background: quickExpenseModal.type === 'staff' ? `${colors.primary}15` : `${colors.warning}15`, 
                                    display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.75rem auto' 
                                }}>
                                    {quickExpenseModal.type === 'staff' ? <Users color={colors.primary} size={28} /> : <DollarSign color={colors.warning} size={28} />}
                                </div>
                                <h3 style={{ margin: 0, color: colors.text, fontSize: '1.35rem', fontWeight: '800' }}>
                                    {quickExpenseModal.type === 'staff' ? 'Añadir Gasto de Personal' : 'Añadir Gasto Vario'}
                                </h3>
                                <p style={{ color: colors.textMuted, fontSize: '0.85rem', marginTop: '0.35rem' }}>
                                    {quickExpenseModal.type === 'staff' ? 'Sueldos, extras de camareros, servicio de limpieza...' : 'Compras rápidas, pan, hielo, suministros puntuales...'}
                                </p>
                            </div>

                            <form onSubmit={handleSaveQuickExpense} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                <div>
                                    <label style={{ display: 'block', fontSize: '0.8rem', color: colors.text, fontWeight: '700', marginBottom: '0.35rem' }}>Concepto *</label>
                                    <input
                                        type="text"
                                        required
                                        value={quickExpForm.concept}
                                        onChange={(e) => setQuickExpForm({ ...quickExpForm, concept: e.target.value })}
                                        style={{ width: '100%', padding: '0.85rem', background: '#f8fafc', border: `1px solid ${colors.border}`, borderRadius: '12px', color: colors.text, fontWeight: '600', outline: 'none' }}
                                        placeholder={quickExpenseModal.type === 'staff' ? "Ej: Extra camarero Juan (Turno Noche)" : "Ej: Compras pan / hielo"}
                                    />
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '0.8rem', color: colors.text, fontWeight: '700', marginBottom: '0.35rem' }}>Importe (€) *</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            required
                                            value={quickExpForm.amount}
                                            onChange={(e) => setQuickExpForm({ ...quickExpForm, amount: e.target.value })}
                                            style={{ width: '100%', padding: '0.85rem', background: '#f8fafc', border: `1px solid ${colors.border}`, borderRadius: '12px', color: colors.danger, fontWeight: '800', outline: 'none' }}
                                            placeholder="0.00"
                                        />
                                    </div>
                                    <div>
                                        <label style={{ display: 'block', fontSize: '0.8rem', color: colors.text, fontWeight: '700', marginBottom: '0.35rem' }}>Forma de Pago</label>
                                        <select
                                            value={quickExpForm.paymentMethod}
                                            onChange={(e) => setQuickExpForm({ ...quickExpForm, paymentMethod: e.target.value })}
                                            style={{ width: '100%', padding: '0.85rem', background: '#f8fafc', border: `1px solid ${colors.border}`, borderRadius: '12px', color: colors.text, fontWeight: '700', outline: 'none' }}
                                        >
                                            <option value="Efectivo">💵 Efectivo (Caja)</option>
                                            <option value="Tarjeta">💳 Tarjeta / Banco</option>
                                        </select>
                                    </div>
                                </div>

                                {quickExpenseModal.type !== 'staff' && (
                                    <div>
                                        <label style={{ display: 'block', fontSize: '0.8rem', color: colors.text, fontWeight: '700', marginBottom: '0.35rem' }}>Categoría</label>
                                        <select
                                            value={quickExpForm.category}
                                            onChange={(e) => setQuickExpForm({ ...quickExpForm, category: e.target.value })}
                                            style={{ width: '100%', padding: '0.85rem', background: '#f8fafc', border: `1px solid ${colors.border}`, borderRadius: '12px', color: colors.text, fontWeight: '700', outline: 'none' }}
                                        >
                                            <option value="Varios">Varios / Compras</option>
                                            <option value="Alimentación">Alimentación / Género</option>
                                            <option value="Bebidas">Bebidas / Cervezas</option>
                                            <option value="Mantenimiento">Mantenimiento / Limpieza</option>
                                        </select>
                                    </div>
                                )}

                                <div>
                                    <label style={{ display: 'block', fontSize: '0.8rem', color: colors.text, fontWeight: '700', marginBottom: '0.35rem' }}>Notas u Observaciones (Opcional)</label>
                                    <textarea
                                        value={quickExpForm.notes}
                                        onChange={(e) => setQuickExpForm({ ...quickExpForm, notes: e.target.value })}
                                        rows={2}
                                        style={{ width: '100%', padding: '0.75rem', background: '#f8fafc', border: `1px solid ${colors.border}`, borderRadius: '12px', color: colors.text, outline: 'none', resize: 'none', fontSize: '0.85rem' }}
                                        placeholder="Detalles adicionales..."
                                    />
                                </div>

                                <button
                                    type="submit"
                                    style={{
                                        width: '100%', padding: '1rem', marginTop: '0.5rem',
                                        background: quickExpenseModal.type === 'staff' ? colors.primary : '#0284c7',
                                        border: 'none', borderRadius: '14px',
                                        color: 'white', fontWeight: '900', cursor: 'pointer',
                                        boxShadow: '0 4px 12px rgba(0,0,0,0.15)', fontSize: '1rem'
                                    }}
                                >
                                    GUARDAR GASTO
                                </button>
                            </form>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default Analytics;
