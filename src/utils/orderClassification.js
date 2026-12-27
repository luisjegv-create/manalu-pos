/**
 * Helper utilities for classifying orders and sales as "Solo Bebida" vs "Mesa Comida"
 */

export const isDrinksOnlyTable = (table) => {
    if (!table) return false;
    if (table.isDrinksOnly === true || table.orderType === 'drinks') return true;
    if (table.diners === 0 || table.diners === '0') return true;
    return false;
};

export const isDrinksOnlySale = (sale) => {
    if (!sale) return false;

    // 1. Explicit properties
    if (sale.isDrinksOnly === true || sale.orderType === 'drinks') return true;
    if (sale.isDrinksOnly === false || sale.orderType === 'dining') return false;

    // 2. Customer info JSON check (checked BEFORE diners === 0 so mixed secondary parts keep dining classification)
    if (sale.customer_info) {
        try {
            const parsed = typeof sale.customer_info === 'string' ? JSON.parse(sale.customer_info) : sale.customer_info;
            if (parsed) {
                if (parsed.isDrinksOnly === true || parsed.orderType === 'drinks') return true;
                if (parsed.isDrinksOnly === false || parsed.orderType === 'dining') return false;
            }
        } catch (e) {}
    }

    if (sale.diners === 0 || sale.diners === '0') return true;

    // 3. Fallback: analyse sold items
    const rawItems = sale.items;
    let items = [];
    if (typeof rawItems === 'string') {
        try {
            if (rawItems.startsWith('[')) items = JSON.parse(rawItems);
        } catch (e) {}
    } else if (Array.isArray(rawItems)) {
        items = rawItems;
    }

    if (items.length > 0) {
        const isDrinkItem = (item) => {
            const cat = (item.category || '').toLowerCase().trim();
            const name = (item.name || '').toLowerCase().trim();

            // Known drink categories
            const drinkCats = [
                'bebidas', 'bebida', 'vinos', 'vino', 'cafes', 'cafe', 
                'cervezas', 'cerveza', 'copas', 'licores', 'refrescos', 'cocteles', 'cocktails'
            ];
            if (drinkCats.includes(cat)) return true;

            // Food keyword detection (if these are present, definitely food)
            const foodKeywords = [
                'tapa', 'tapas', 'racion', 'raciones', 'ración', 'bocadillo', 'bocadillos', 
                'montadito', 'montaditos', 'plato', 'platos', 'ensalada', 'ensaladas',
                'patatas', 'bravas', 'croqueta', 'croquetas', 'hamburguesa', 'postre', 
                'postres', 'tarta', 'tarta de queso', 'secreto', 'pluma', 'solomillo',
                'calamares', 'chipirones', 'pulpo', 'sepia', 'oreja', 'morcilla', 'chorizo',
                'alitas', 'pollo', 'pescado', 'carne', 'pan', 'entrecot', 'chuleton', 'chuletón'
            ];
            if (foodKeywords.some(kw => name.includes(kw))) {
                return false;
            }

            // Common drink keywords
            const drinkKeywords = [
                'caña', 'cana', 'cerveza', 'tubo', 'jarra', 'tercio', 'doble', 'botellin',
                'vino', 'tinto', 'blanco', 'verdejo', 'ribera', 'rioja', 'rosado', 'cava',
                'agua', 'coca cola', 'coca-cola', 'fanta', 'aquarius', 'nestea', 'sprite',
                'tonica', 'tónica', 'zumo', 'batido', 'cafe', 'café', 'cortado', 'carajillo',
                'descafeinado', 'poleo', 'manzanilla', 'infusion', 'infusión', 'te ', 'té',
                'copa', 'cubata', 'gin', 'ron', 'whisky', 'vodka', 'vermut', 'vermouth',
                'chupito', 'licor', 'baileys', 'orujo', 'pacharan', 'pacharàn', 'ginebra'
            ];
            if (drinkKeywords.some(kw => name.includes(kw))) {
                return true;
            }

            return false;
        };

        const hasFood = items.some(item => !isDrinkItem(item));
        if (!hasFood) {
            return true;
        }
    }

    return false;
};

const normalizeTicketText = (str) =>
    String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const hasWordMatch = (text, keywords) =>
    keywords.some((kw) => new RegExp(`(^|[^a-z0-9])${escapeRegex(kw)}([^a-z0-9]|$)`, 'i').test(text));

/**
 * Returns the display sort group for customer receipt items:
 * 1 = Bebidas (bebidas, vinos, cervezas, refrescos, etc.)
 * 2 = Comidas (raciones, carnes, pescados, mariscos, bocatas, hamburguesas, infantiles, tapas, etc.)
 * 3 = Postres
 * 4 = Cafés (cafés e infusiones)
 * 5 = Otros / líneas de pago parcial
 */
export const getCustomerTicketCategoryOrder = (item) => {
    if (!item) return 5;

    const cat = normalizeTicketText(item.category);
    const name = normalizeTicketText(item.name);

    // Non-product payment lines stay at the very end
    if (
        item.id === 'payment-credit' ||
        item.id === 'partial-payment' ||
        item.id === 'mixed-payment-part' ||
        cat === 'pagos'
    ) {
        return 5;
    }

    const coffeeKeywords = [
        'cafe', 'cafes', 'cortado', 'carajillo', 'descafeinado',
        'capuchino', 'cappuccino', 'expreso', 'espresso',
        'poleo', 'manzanilla', 'infusion', 'infusiones', 'te', 'tila'
    ];

    // 3. Postres (by category)
    const dessertCats = ['postres', 'postre', 'dulces', 'helados', 'tartas', 'reposteria'];
    if (cat && (dessertCats.includes(cat) || cat.includes('postre'))) {
        return 3;
    }

    // 4. Cafés e infusiones (by category, after postres)
    const coffeeCats = ['cafes', 'cafe', 'infusiones', 'infusion'];
    if (cat && (coffeeCats.includes(cat) || cat.includes('cafe') || cat.includes('infusion'))) {
        return 4;
    }

    // 1. Bebidas (by category: bebidas, vinos, etc.)
    const drinkCats = [
        'bebidas', 'bebida', 'vinos', 'vino',
        'cervezas', 'cerveza', 'copas', 'licores', 'refrescos',
        'aguas', 'agua', 'vermuts', 'vermut', 'combinados',
        'cocteles', 'cocktails'
    ];
    if (
        cat &&
        (drinkCats.includes(cat) ||
            cat.includes('bebida') ||
            cat.includes('vino') ||
            cat.includes('cerveza') ||
            cat.includes('refresco') ||
            cat.includes('licor'))
    ) {
        // If a coffee/infusion was saved inside general "bebidas", still place it after postres
        if ((cat === 'bebidas' || cat === 'bebida') && hasWordMatch(name, coffeeKeywords)) {
            return 4;
        }
        return 1;
    }

    // 2. Comidas (by category)
    const foodCats = [
        'raciones', 'carnes', 'pescados', 'mariscos', 'bocatas', 'bocadillos',
        'hamburguesas', 'platos_infantiles', 'infantiles', 'tapas',
        'comida', 'comidas', 'entrantes', 'ensaladas', 'montaditos', 'platos', 'alimentos'
    ];
    if (cat && foodCats.includes(cat)) {
        return 2;
    }

    // Fallback by product name when category is missing or custom
    const dessertKeywords = [
        'postre', 'postres', 'tarta', 'tartas', 'flan', 'helado', 'helados',
        'brownie', 'coulant', 'tiramisu', 'natillas', 'arroz con leche',
        'crema catalana', 'sorbete', 'torrija', 'cheesecake', 'pudin',
        'profiteroles', 'mousse', 'pastel', 'bizcocho', 'fruta'
    ];
    if (hasWordMatch(name, dessertKeywords)) {
        return 3;
    }

    if (hasWordMatch(name, coffeeKeywords)) {
        return 4;
    }

    const foodKeywords = [
        'tapa', 'tapas', 'racion', 'raciones', 'bocadillo', 'bocadillos', 'bocata', 'bocatas',
        'montadito', 'montaditos', 'plato', 'platos', 'ensalada', 'ensaladas',
        'patatas', 'bravas', 'croqueta', 'croquetas', 'hamburguesa', 'hamburguesas',
        'secreto', 'pluma', 'solomillo', 'calamares', 'chipirones', 'pulpo', 'sepia',
        'oreja', 'morcilla', 'chorizo', 'alitas', 'pollo', 'pescado', 'carne', 'pan',
        'entrecot', 'chuleton', 'jamon', 'queso', 'tortilla', 'boquerones'
    ];
    if (hasWordMatch(name, foodKeywords)) {
        return 2;
    }

    const drinkKeywords = [
        'cana', 'canas', 'cerveza', 'cervezas', 'tubo', 'jarra', 'tercio', 'doble', 'botellin',
        'vino', 'tinto', 'blanco', 'verdejo', 'ribera', 'rioja', 'rosado', 'cava',
        'agua', 'coca cola', 'coca-cola', 'fanta', 'aquarius', 'nestea', 'sprite',
        'tonica', 'zumo', 'batido', 'copa', 'cubata', 'gin', 'ron',
        'whisky', 'vodka', 'vermut', 'vermouth', 'chupito', 'licor', 'baileys',
        'orujo', 'pacharan', 'ginebra', 'refresco', 'mosto', 'clara', 'radler'
    ];
    if (hasWordMatch(name, drinkKeywords)) {
        return 1;
    }

    // Default to Comidas
    return 2;
};

/**
 * Returns a new array of bill items sorted for the customer ticket:
 * 1. Bebidas, 2. Comidas, 3. Postres, 4. Cafés (preserving relative order within each group).
 */
export const sortBillItemsForCustomer = (items = []) => {
    if (!Array.isArray(items)) return [];
    return items
        .map((item, index) => ({
            item,
            index,
            order: getCustomerTicketCategoryOrder(item)
        }))
        .sort((a, b) => (a.order - b.order) || (a.index - b.index))
        .map(({ item }) => item);
};
