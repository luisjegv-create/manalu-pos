import { sortBillItemsForCustomer } from './orderClassification';

export const printKitchenTicket = (tableName, items, note = '', headerTitle = 'ORDEN COCINA') => {
    const printWindow = window.open('', '_blank', 'width=400,height=600');

    if (!printWindow) {
        alert('Por favor, permite las ventanas emergentes para imprimir.');
        return;
    }

    const date = new Date().toLocaleDateString();
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>${headerTitle} - ${tableName}</title>
            <style>
                body {
                    font-family: Arial, Helvetica, sans-serif;
                    font-weight: bold;
                    width: 300px; /* Ancho típico térmica */
                    margin: 0 auto;
                    padding: 10px;
                    color: black;
                }
                .header {
                    text-align: center;
                    border-bottom: 2px dashed black;
                    padding-bottom: 10px;
                    margin-bottom: 10px;
                }
                .title {
                    font-size: 1.2rem;
                    font-weight: bold;
                    margin: 0;
                }
                .meta {
                    font-size: 0.9rem;
                    margin-top: 5px;
                }
                .table-name {
                    font-size: 1.5rem;
                    font-weight: 900;
                    margin: 10px 0;
                    text-align: center;
                    border: 2px solid black;
                    padding: 5px;
                }
                .items {
                    width: 100%;
                    border-collapse: collapse;
                    margin-bottom: 15px;
                }
                .item-row {
                    border-bottom: 1px dashed #ccc;
                }
                .qty {
                    font-weight: bold;
                    font-size: 1.2rem;
                    width: 40px;
                    text-align: center;
                    vertical-align: top;
                }
                .name {
                    font-size: 1.1rem;
                    padding-left: 10px;
                    font-weight: bold;
                }
                .note {
                    margin-top: 10px;
                    border-top: 1px solid black;
                    padding-top: 5px;
                    font-style: italic;
                    font-weight: bold;
                }
                @media print {
                    @page { margin: 0; size: auto; }
                    body { margin: 10px; }
                }
            </style>
        </head>
        <body>
            <div class="header">
                <h1 class="title">${headerTitle}</h1>
                <div class="meta">${date} - ${time}</div>
            </div>
            
            <div class="table-name">
                ${tableName}
            </div>

            <table class="items">
                ${items.map(item => `
                    <tr class="item-row" ${item.isIndividual ? 'style="border-bottom: 2px dashed black;"' : ''}>
                        <td class="qty"><span style="${item.isIndividual ? 'font-size: 1.4rem; padding-bottom: 10px; display: inline-block;' : ''}">${item.quantity}</span></td>
                        <td class="name" style="${item.isIndividual ? 'padding-bottom: 15px;' : ''}">
                            ${item.isPriority ? '<div style="color: red; font-weight: bold; font-size: 1.1rem; margin-bottom: 2px;">*** URGENTE *** ⚡</div>' : ''}
                            <span style="${item.isIndividual ? 'font-size: 1.3rem; font-weight: 900;' : ''}">${item.name}</span>
                            ${item.isShared ? '<div style="font-size:1.1rem; font-weight:900; color: white; background: black; padding: 4px; border-radius: 4px; text-align: center; margin-top: 4px; border: 2px solid black; letter-spacing: 1px;">[PARA COMPARTIR] 🍽️</div>' : ''}
                            ${item.isIndividual ? '<div style="font-size:1.1rem; font-weight:900; color: black; background: white; padding: 4px; border-radius: 4px; text-align: center; margin-top: 4px; border: 2px solid black; letter-spacing: 1px;">[INDIVIDUAL - NO COMPARTIR] 👤</div>' : ''}
                            ${item.selectedModifiers ? `<div style="font-size:0.8rem; font-weight:normal; color: #333;">• ${Object.values(item.selectedModifiers).join(', ')}</div>` : ''}
                            ${item.notes ? `<div style="font-size:0.9rem; font-weight:bold; color: black; background: #eee; padding: 2px; margin-top: 4px;">NOTA: ${item.notes}</div>` : ''}
                            ${item.isIndividual ? '<div style="margin-top: 10px; border-bottom: 2px solid black;"></div>' : ''}
                        </td>
                    </tr>
                `).join('')}
            </table>

            ${note ? `<div class="note">NOTA: ${note}</div>` : ''}

            <script>
                function doPrint() {
                    if (window._printed) return;
                    window._printed = true;
                    window.print();
                    setTimeout(function() { window.close(); }, 300);
                }
                if (document.readyState === 'complete') {
                    doPrint();
                } else {
                    window.addEventListener('load', doPrint);
                    document.addEventListener('DOMContentLoaded', doPrint);
                    setTimeout(doPrint, 100);
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
};

export const printServiceTickets = (tableName, foodItems, drinkItems) => {
    const barItems = [...(foodItems || []), ...(drinkItems || [])];
    const hasFood = foodItems && foodItems.length > 0;
    const hasBar = barItems && barItems.length > 0;

    if (!hasFood && !hasBar) return;

    const printWindow = window.open('', '_blank', 'width=400,height=800');
    if (!printWindow) {
        alert('Por favor, permite las ventanas emergentes para imprimir los tickets.');
        return;
    }

    const date = new Date().toLocaleDateString();
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const generateTicketBody = (items, headerTitle) => {
        return `
            <div class="ticket-container" style="page-break-after: always; margin-bottom: 20px;">
                <div class="header" style="text-align: center; border-bottom: 2px dashed black; padding-bottom: 10px; margin-bottom: 10px;">
                    <h1 class="title" style="font-size: 1.2rem; font-weight: bold; margin: 0;">${headerTitle}</h1>
                    <div class="meta" style="font-size: 0.9rem; margin-top: 5px;">${date} - ${time}</div>
                </div>
                
                <div class="table-name" style="font-size: 1.5rem; font-weight: 900; margin: 10px 0; text-align: center; border: 2px solid black; padding: 5px;">
                    ${tableName}
                </div>

                <table class="items" style="width: 100%; border-collapse: collapse; margin-bottom: 15px;">
                    ${items.map(item => `
                        <tr class="item-row" style="border-bottom: 1px dashed #ccc; ${item.isIndividual ? 'border-bottom: 2px dashed black;' : ''}">
                            <td class="qty" style="font-weight: bold; font-size: 1.2rem; width: 40px; text-align: center; vertical-align: top;">
                                <span style="${item.isIndividual ? 'font-size: 1.4rem; padding-bottom: 10px; display: inline-block;' : ''}">${item.quantity}</span>
                            </td>
                            <td class="name" style="font-size: 1.1rem; padding-left: 10px; font-weight: bold; ${item.isIndividual ? 'padding-bottom: 15px;' : ''}">
                                ${item.isPriority ? '<div style="color: red; font-weight: bold; font-size: 1.1rem; margin-bottom: 2px;">*** URGENTE *** ⚡</div>' : ''}
                                <span style="${item.isIndividual ? 'font-size: 1.3rem; font-weight: 900;' : ''}">${item.name}</span>
                                ${item.isShared ? '<div style="font-size:1.1rem; font-weight:900; color: white; background: black; padding: 4px; border-radius: 4px; text-align: center; margin-top: 4px; border: 2px solid black; letter-spacing: 1px;">[PARA COMPARTIR] 🍽️</div>' : ''}
                                ${item.isIndividual ? '<div style="font-size:1.1rem; font-weight:900; color: black; background: white; padding: 4px; border-radius: 4px; text-align: center; margin-top: 4px; border: 2px solid black; letter-spacing: 1px;">[INDIVIDUAL - NO COMPARTIR] 👤</div>' : ''}
                                ${item.selectedModifiers ? `<div style="font-size:0.8rem; font-weight:normal; color: #333;">• ${Object.values(item.selectedModifiers).join(', ')}</div>` : ''}
                                ${item.notes ? `<div style="font-size:0.9rem; font-weight:bold; color: black; background: #eee; padding: 2px; margin-top: 4px;">NOTA: ${item.notes}</div>` : ''}
                                ${item.isIndividual ? '<div style="margin-top: 10px; border-bottom: 2px solid black;"></div>' : ''}
                            </td>
                        </tr>
                    `).join('')}
                </table>
                <div style="text-align: center; border-top: 2px dashed black; padding-top: 10px; margin-top: 10px;">--- CORTAR AQUÍ ---</div>
            </div>
        `;
    };

    let bodyContent = '';
    if (hasFood) bodyContent += generateTicketBody(foodItems, 'ORDEN COCINA');
    if (hasBar) bodyContent += generateTicketBody(barItems, 'ORDEN BARRA');

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>Tickets de Servicio - ${tableName}</title>
            <style>
                body {
                    font-family: Arial, Helvetica, sans-serif;
                    font-weight: bold;
                    width: 300px;
                    margin: 0 auto;
                    padding: 10px;
                    color: black;
                }
                @media print {
                    @page { margin: 0; size: auto; }
                    body { margin: 10px; }
                }
            </style>
        </head>
        <body>
            ${bodyContent}
            <script>
                function doPrint() {
                    if (window._printed) return;
                    window._printed = true;
                    window.print();
                    setTimeout(function() { window.close(); }, 300);
                }
                if (document.readyState === 'complete') {
                    doPrint();
                } else {
                    window.addEventListener('load', doPrint);
                    document.addEventListener('DOMContentLoaded', doPrint);
                    setTimeout(doPrint, 100);
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
};

import { format } from 'date-fns';
import { es } from 'date-fns/locale';

const getCleanCompanyInfo = (info = {}) => {
    let name = info.name || 'Luis Jesus García-Valcárcel López-Tofiño';
    if (!name || name.toLowerCase().includes('tapas y bocatas') || name.toLowerCase().includes('tapas & bocatas') || name.toLowerCase().includes('manalu eventos')) {
        name = 'Luis Jesus García-Valcárcel López-Tofiño';
    }

    let businessName = info.businessName || 'Manalú "La Taberna"';
    if (!businessName || businessName.toLowerCase().includes('tapas y bocatas') || businessName.toLowerCase().includes('tapas & bocatas')) {
        businessName = 'Manalú "La Taberna"';
    }

    return {
        ...info,
        name,
        businessName,
        address: info.address || 'C/ Principal 123',
        nif: info.nif || info.cif || '12345678A',
        phone: info.phone || '600 000 000',
        logo: info.logo || '/logo-principal.png'
    };
};

export const printDepositTicket = (depositData, companyInfo = {}) => {
    const company = getCleanCompanyInfo(companyInfo);
    const printWindow = window.open('', '', 'width=400,height=600');

    if (!printWindow) {
        alert('Por favor, permite las ventanas emergentes para imprimir.');
        return;
    }

    const date = format(new Date(), 'dd/MM/yyyy', { locale: es });
    const time = format(new Date(), 'HH:mm', { locale: es });

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>Recibo de Depósito - ${depositData.customerName}</title>
            <style>
                body {
                    font-family: Arial, Helvetica, sans-serif;
                    font-weight: bold;
                    width: 300px;
                    margin: 0 auto;
                    padding: 10px;
                    color: black;
                }
                .header {
                    text-align: center;
                    margin-bottom: 20px;
                }
                .company-name {
                    font-size: 1.2rem;
                    font-weight: bold;
                    margin-bottom: 5px;
                }
                .meta {
                    font-size: 0.8rem;
                    margin-bottom: 5px;
                    color: #333;
                }
                .separator {
                    border-bottom: 1px dashed black;
                    margin: 10px 0;
                }
                .title {
                    font-size: 1.1rem;
                    font-weight: bold;
                    margin-bottom: 10px;
                    text-align: center;
                }
                .details {
                    font-size: 0.9rem;
                    margin-bottom: 15px;
                }
                .details div {
                    margin-bottom: 3px;
                }
                .amount {
                    font-size: 1.5rem;
                    font-weight: bold;
                    text-align: center;
                    margin-top: 15px;
                    padding: 10px 0;
                    border-top: 2px solid black;
                    border-bottom: 2px solid black;
                }
                .footer {
                    text-align: center;
                    margin-top: 20px;
                    font-size: 0.8rem;
                }
                @media print {
                    @page { margin: 0; size: auto; }
                    body { margin: 10px; }
                }
            </style>
        </head>
        <body>
            <div class="header">
                ${company.logo ? `<div style="text-align: center; margin-bottom: 8px;"><img src="${company.logo}" style="max-width: 140px; max-height: 70px; object-fit: contain;" /></div>` : ''}
                <div class="company-name" style="font-size: 1.3rem; font-weight: 900;">${company.businessName}</div>
                <div class="meta" style="font-size: 0.85rem; font-weight: bold;">${company.name}</div>
                <div class="meta">${company.address}</div>
                <div class="meta">NIF/CIF: ${company.nif}</div>
                <div class="separator"></div>
                <div class="title">${depositData.type === 'payment' ? 'RECIBO DE DEPÓSITO' : 'DEVOLUCIÓN DE DEPÓSITO'}</div>
                <div class="meta">
                    FECHA: ${date} - ${time}
                </div>
                <div class="separator"></div>
            </div>

            <div class="details">
                <div><strong>Nº Recibo:</strong> ${depositData.receiptNumber || 'N/A'}</div>
                <div><strong>Cliente:</strong> ${depositData.customerName}</div>
                <div><strong>Concepto:</strong> ${depositData.concept}</div>
                ${depositData.notes ? `<div><strong>Notas:</strong> ${depositData.notes}</div>` : ''}
            </div>

            <div class="amount">
                ${depositData.type === 'payment' ? 'IMPORTE RECIBIDO:' : 'IMPORTE DEVUELTO:'} ${depositData.amount.toFixed(2)}€
            </div>

            <div class="footer">
                ${depositData.type === 'payment' ? 'Gracias por su confianza.' : 'Devolución procesada correctamente.'}<br>
                www.manalulataberna.es<br>
                www.manalueventos.com
            </div>

            <script>
                function doPrint() {
                    if (window._printed) return;
                    window._printed = true;
                    window.print();
                    setTimeout(function() { window.close(); }, 300);
                }
                if (document.readyState === 'complete') {
                    doPrint();
                } else {
                    window.addEventListener('load', doPrint);
                    document.addEventListener('DOMContentLoaded', doPrint);
                    setTimeout(doPrint, 100);
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
};

export const printBillTicket = (tableName, items, total, companyInfo = {}, discountPercent = 0, isInvitation = false, ticketNumber = '', customerData = null, taxRateOverride = null, amountReceived = 0, cardTips = 0, paymentDetails = null) => {
    const company = getCleanCompanyInfo(companyInfo);
    const printWindow = window.open('', '', 'width=400,height=600');

    if (!printWindow) {
        alert('Por favor, permite las ventanas emergentes para imprimir.');
        return;
    }

    const date = new Date().toLocaleDateString();
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const discountAmount = (total * discountPercent) / 100;
    const finalTotal = isInvitation ? 0 : Math.max(0, total - discountAmount);

    const received = parseFloat(paymentDetails?.cashReceived || amountReceived) || 0;
    const change = received > finalTotal ? received - finalTotal : (parseFloat(paymentDetails?.change) || 0);
    const tips = parseFloat(cardTips) || 0;

    // Tax Breakdown (Spain standard for hospitality: 10%, Rental: 21%)
    const taxRate = taxRateOverride !== null ? taxRateOverride : 0.10;
    const baseTotal = finalTotal / (1 + taxRate);
    const taxAmount = finalTotal - baseTotal;

    const sortedItems = sortBillItemsForCustomer(items);

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>Ticket - ${tableName}</title>
            <style>
                body {
                    font-family: Arial, Helvetica, sans-serif;
                    font-weight: bold;
                    width: 300px;
                    margin: 0 auto;
                    padding: 10px;
                    color: black;
                }
                .header {
                    text-align: center;
                    margin-bottom: 20px;
                }
                .company-name {
                    font-size: 1.2rem;
                    font-weight: bold;
                    margin-bottom: 5px;
                }
                .meta {
                    font-size: 0.8rem;
                    margin-bottom: 5px;
                    color: #333;
                }
                .separator {
                    border-bottom: 1px dashed black;
                    margin: 10px 0;
                }
                .items-table {
                    width: 100%;
                    font-size: 0.9rem;
                    margin-bottom: 10px;
                }
                .item-row td {
                    padding: 2px 0;
                }
                .qty { width: 30px; text-align: center; }
                .name { text-align: left; }
                .price { text-align: right; }
                
                .totals {
                    margin-top: 10px;
                    border-top: 2px solid black;
                    padding-top: 5px;
                }
                .total-row {
                    display: flex;
                    justify-content: space-between;
                    font-size: 0.9rem;
                    margin-bottom: 2px;
                }
                .discount-row {
                    color: #d32f2f;
                    font-style: italic;
                    border-top: 1px dashed #ccc;
                    padding-top: 5px;
                    margin-bottom: 5px;
                }
                .grand-total {
                    font-size: 1.5rem;
                    font-weight: bold;
                    margin-top: 5px;
                }
                .footer {
                    text-align: center;
                    margin-top: 20px;
                    font-size: 0.8rem;
                }
                @media print {
                    @page { margin: 0; size: auto; }
                    body { margin: 10px; }
                }
            </style>
        </head>
        <body>
            <div class="header">
                ${company.logo ? `<div style="text-align: center; margin-bottom: 8px;"><img src="${company.logo}" style="max-width: 160px; max-height: 80px; object-fit: contain;" /></div>` : ''}
                <div class="company-name" style="font-size: 1.3rem; font-weight: 900; margin-bottom: 4px;">${company.businessName}</div>
                <div class="meta" style="font-size: 0.8rem; font-weight: bold; margin-bottom: 2px;">${company.name}</div>
                <div style="font-size: 0.7rem; color: #666; margin-bottom: 5px;">Razón Social</div>
                <div class="meta">${company.address}</div>
                <div class="meta">NIF/CIF: ${company.nif}</div>
                <div class="separator"></div>
                ${paymentDetails?.isPartial ? `
                    <div style="background: black; color: white; padding: 4px; font-size: 0.85rem; font-weight: bold; text-align: center; margin-bottom: 6px; border-radius: 4px; text-transform: uppercase;">
                        *** COBRO PARCIAL ${paymentDetails.dinerPartText ? `· ${paymentDetails.dinerPartText}` : ''} ***
                    </div>
                ` : ''}
                <div style="font-weight: bold; font-size: 1.1rem; margin-bottom: 5px;">
                    ${customerData ? 'FACTURA' : 'TICKET'} Nº: ${ticketNumber || 'BORRADOR'}
                </div>
                
                ${customerData ? `
                    <div style="text-align: left; background: #eee; padding: 5px; margin-bottom: 10px; font-size: 0.8rem; border: 1px solid #ccc;">
                        <div style="font-weight: bold; text-decoration: underline; margin-bottom: 3px;">DATOS DEL CLIENTE:</div>
                        <div>${customerData.name}</div>
                        <div>NIF/CIF: ${customerData.nif}</div>
                        <div>DOMICILIO: ${customerData.address}</div>
                    </div>
                ` : ''}

                <div class="meta">
                    MESA: ${tableName} <br>
                    FECHA: ${date} - ${time}
                </div>
                <div class="separator"></div>
            </div>

            <table class="items-table">
                <tr style="font-weight:bold; font-size:0.8rem;">
                    <td class="qty">Cant</td>
                    <td class="name">Prod</td>
                    <td class="price">Tot</td>
                </tr>
                ${sortedItems.map(item => `
                    <tr class="item-row">
                        <td class="qty">${item.quantity}</td>
                        <td class="name">
                            ${item.name} ${item.isInvitation ? '<span style="font-size:0.7rem; font-weight:bold;">(Invitación)</span>' : ''}
                            ${item.notes ? `<div style="font-size:0.7rem; font-style:italic;">(${item.notes})</div>` : ''}
                        </td>
                        <td class="price">${(item.isInvitation ? 0 : (item.price * item.quantity)).toFixed(2)}€</td>
                    </tr>
                `).join('')}
            </table>

            <div class="totals">
                <div class="total-row">
                    <span>Subtotal Orig:</span>
                    <span>${total.toFixed(2)}€</span>
                </div>
                
                ${(discountPercent > 0 || isInvitation) ? `
                    <div class="total-row discount-row">
                        <span>DESC ${isInvitation ? '(100%)' : '(' + discountPercent + '%)'}:</span>
                        <span>-${(isInvitation ? total : discountAmount).toFixed(2)}€</span>
                    </div>
                ` : ''}

                <div class="total-row">
                    <span>Base Imp. (${(taxRate * 100).toFixed(0)}%):</span>
                    <span>${baseTotal.toFixed(2)}€</span>
                </div>
                <div class="total-row">
                    <span>IVA (${(taxRate * 100).toFixed(0)}%):</span>
                    <span>${taxAmount.toFixed(2)}€</span>
                </div>

                <div class="total-row grand-total">
                    <span>TOTAL:</span>
                    <span>${finalTotal.toFixed(2)}€</span>
                </div>

                ${tips > 0 ? `
                    <div class="total-row" style="margin-top: 5px; font-style: italic; color: #444;">
                        <span>Propina Tarjeta:</span>
                        <span>${tips.toFixed(2)}€</span>
                    </div>
                ` : ''}

                ${paymentDetails?.method === 'Mixto' ? `
                    <div class="separator"></div>
                    <div style="font-weight: bold; font-size: 0.95rem; margin-bottom: 4px;">FORMA DE PAGO: MIXTO</div>
                    <div class="total-row">
                        <span>• Efectivo:</span>
                        <span>${parseFloat(paymentDetails.cashAmount || 0).toFixed(2)}€</span>
                    </div>
                    ${(paymentDetails.cashReceived > 0 || received > 0) ? `
                        <div class="total-row" style="font-size: 0.8rem; color: #444; padding-left: 8px;">
                            <span>Entregado: ${parseFloat(paymentDetails.cashReceived || received).toFixed(2)}€ | Cambio: ${parseFloat(paymentDetails.change || change).toFixed(2)}€</span>
                        </div>
                    ` : ''}
                    <div class="total-row">
                        <span>• Tarjeta:</span>
                        <span>${parseFloat(paymentDetails.cardAmount || 0).toFixed(2)}€</span>
                    </div>
                ` : paymentDetails?.method ? `
                    <div class="separator"></div>
                    <div class="total-row" style="font-weight: bold;">
                        <span>FORMA DE PAGO:</span>
                        <span>${paymentDetails.method.toUpperCase()}</span>
                    </div>
                    ${(paymentDetails.method === 'Efectivo' && received > 0) ? `
                        <div class="total-row" style="font-size: 0.8rem; color: #444;">
                            <span>Entregado:</span>
                            <span>${received.toFixed(2)}€</span>
                        </div>
                        <div class="total-row" style="font-size: 0.8rem; color: #444; font-weight: bold;">
                            <span>Cambio:</span>
                            <span>${change.toFixed(2)}€</span>
                        </div>
                    ` : ''}
                ` : received > 0 ? `
                    <div class="separator"></div>
                    <div class="total-row">
                        <span>Entregado:</span>
                        <span>${received.toFixed(2)}€</span>
                    </div>
                    <div class="total-row" style="font-weight: bold;">
                        <span>Cambio:</span>
                        <span>${change.toFixed(2)}€</span>
                    </div>
                ` : ''}

                ${(paymentDetails?.remainingBalance !== undefined && paymentDetails.remainingBalance > 0.01) ? `
                    <div class="separator" style="border-bottom: 2px dashed black; margin-top: 8px;"></div>
                    <div class="total-row" style="font-size: 1.05rem; font-weight: 900; background: #eee; padding: 4px;">
                        <span>PENDIENTE EN MESA:</span>
                        <span>${parseFloat(paymentDetails.remainingBalance).toFixed(2)}€</span>
                    </div>
                ` : paymentDetails?.isFinal ? `
                    <div class="separator" style="border-bottom: 2px dashed black; margin-top: 8px;"></div>
                    <div style="font-size: 0.95rem; font-weight: 900; text-align: center; padding: 4px; background: #eee; border: 1px solid black;">
                        ¡CUENTA TOTALMENTE SALDADA!
                    </div>
                ` : ''}
            </div>

            <div class="footer">
                ¡Gracias por su visita!<br>
                www.manalulataberna.es<br>
                www.manalueventos.com
            </div>

            <script>
                function doPrint() {
                    if (window._printed) return;
                    window._printed = true;
                    window.print();
                    setTimeout(function() { window.close(); }, 300);
                }
                if (document.readyState === 'complete') {
                    doPrint();
                } else {
                    window.addEventListener('load', doPrint);
                    document.addEventListener('DOMContentLoaded', doPrint);
                    setTimeout(doPrint, 100);
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
};

export const printA4Invoice = (event, companyInfo = {}) => {
    const company = getCleanCompanyInfo(companyInfo);
    const printWindow = window.open('', '', 'width=800,height=1000');

    if (!printWindow) {
        alert('Por favor, permite las ventanas emergentes para imprimir.');
        return;
    }

    const date = format(new Date(event.date), 'dd/MM/yyyy', { locale: es });
    const issueDate = format(new Date(), 'dd/MM/yyyy HH:mm', { locale: es });

    // Calculate totals
    const taxRate = event.taxRate || 0.10;
    const total = event.total || 0;
    const baseAmount = total / (1 + taxRate);
    const taxAmount = total - baseAmount;

    // Prepare items list
    let itemsHtml = '';
    if (event.isVenueOnly) {
        itemsHtml = `
            <tr>
                <td style="padding: 10px; border: 1px solid #eee;">1</td>
                <td style="padding: 10px; border: 1px solid #eee;">ALQUILER DE LOCAL / ESPACIO</td>
                <td style="padding: 10px; border: 1px solid #eee; text-align: right;">${(event.venuePrice || 0).toFixed(2)}€</td>
                <td style="padding: 10px; border: 1px solid #eee; text-align: right;">${(event.venuePrice || 0).toFixed(2)}€</td>
            </tr>
        `;
    } else if (event.selectedMenus && event.selectedMenus.length > 0) {
        itemsHtml = event.selectedMenus.map(m => `
            <tr>
                <td style="padding: 10px; border: 1px solid #eee;">${m.quantity}</td>
                <td style="padding: 10px; border: 1px solid #eee;">SERVICIO DE CATERING / MENÚ: ${m.name || 'Menú Evento'}</td>
                <td style="padding: 10px; border: 1px solid #eee; text-align: right;">${(m.price || 0).toFixed(2)}€</td>
                <td style="padding: 10px; border: 1px solid #eee; text-align: right;">${((m.price || 0) * m.quantity).toFixed(2)}€</td>
            </tr>
        `).join('');
    }

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>Factura ${event.invoiceNumber || 'Borrador'}</title>
            <style>
                body {
                    font-family: 'Arial', sans-serif;
                    line-height: 1.6;
                    color: #333;
                    max-width: 800px;
                    margin: 0 auto;
                    padding: 40px;
                }
                .invoice-header {
                    display: flex;
                    justify-content: space-between;
                    margin-bottom: 40px;
                    border-bottom: 2px solid #f4f4f4;
                    padding-bottom: 20px;
                }
                .company-info h1 {
                    margin: 0;
                    color: #1a1a1a;
                    font-size: 24px;
                }
                .invoice-title {
                    text-align: right;
                }
                .invoice-title h2 {
                    margin: 0;
                    color: #2563eb;
                    font-size: 28px;
                }
                .details-grid {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 40px;
                    margin-bottom: 40px;
                }
                .section-title {
                    font-weight: bold;
                    text-transform: uppercase;
                    font-size: 12px;
                    color: #666;
                    margin-bottom: 10px;
                    border-bottom: 1px solid #eee;
                }
                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-bottom: 30px;
                }
                th {
                    background: #f8fafc;
                    text-align: left;
                    padding: 12px 10px;
                    border: 1px solid #eee;
                    font-size: 13px;
                }
                .totals-table {
                    width: 250px;
                    margin-left: auto;
                }
                .totals-table td {
                    padding: 8px 10px;
                }
                .grand-total {
                    font-size: 18px;
                    font-weight: bold;
                    background: #2563eb;
                    color: white;
                }
                .footer {
                    margin-top: 60px;
                    font-size: 11px;
                    color: #999;
                    text-align: center;
                    border-top: 1px solid #eee;
                    padding-top: 20px;
                }
                @media print {
                    body { padding: 0; margin: 0; }
                    @page { size: A4; margin: 1cm; }
                }
            </style>
        </head>
        <body>
            <div class="invoice-header">
                <div class="company-info">
                    <h1>${company.name}</h1>
                    <p>
                        ${company.businessName}<br>
                        ${company.address}<br>
                        NIF/CIF: ${company.nif}<br>
                        Tel: ${company.phone}
                    </p>
                </div>
                <div class="invoice-title">
                    <h2>FACTURA</h2>
                    <p>
                        <strong>Nº:</strong> ${event.invoiceNumber || 'BORRADOR'}<br>
                        <strong>Fecha Emisión:</strong> ${issueDate}
                    </p>
                </div>
            </div>

            <div class="details-grid">
                <div>
                    <div class="section-title">CLIENTE / RECEPTOR</div>
                    <p>
                        <strong>${event.name}</strong><br>
                        ${event.clientNif ? `NIF/CIF: ${event.clientNif}<br>` : ''}
                        ${event.clientAddress ? `${event.clientAddress}` : ''}
                    </p>
                </div>
                <div>
                    <div class="section-title">DETALLES DEL EVENTO</div>
                    <p>
                        <strong>Fecha Evento:</strong> ${date}<br>
                        <strong>Asistentes:</strong> ${event.guests} pax<br>
                        <strong>Tipo:</strong> ${event.isVenueOnly ? 'Solo Alquiler' : 'Evento con Menú'}
                    </p>
                </div>
            </div>

            <table>
                <thead>
                    <tr>
                        <th style="width: 60px;">Cant.</th>
                        <th>Descripción / Concepto</th>
                        <th style="text-align: right; width: 100px;">P. Unitario</th>
                        <th style="text-align: right; width: 100px;">Total</th>
                    </tr>
                </thead>
                <tbody>
                    ${itemsHtml}
                </tbody>
            </table>

            <table class="totals-table">
                <tr>
                    <td>Base Imponible:</td>
                    <td style="text-align: right;">${baseAmount.toFixed(2)}€</td>
                </tr>
                <tr>
                    <td>IVA (${(taxRate * 100).toFixed(0)}%):</td>
                    <td style="text-align: right;">${taxAmount.toFixed(2)}€</td>
                </tr>
                <tr class="grand-total">
                    <td>TOTAL:</td>
                    <td style="text-align: right;">${total.toFixed(2)}€</td>
                </tr>
            </table>

            ${event.depositAmount > 0 ? `
                <div style="margin-top: 20px; font-size: 13px; color: #666; font-style: italic;">
                    Nota: Se ha tenido en cuenta el depósito previo de ${event.depositAmount.toFixed(2)}€ 
                    (${event.depositStatus === 'paid' ? 'COBRADO' : 'PENDIENTE'}).
                </div>
            ` : ''}

            <div class="footer">
                De acuerdo con la Ley de Protección de Datos (RGPD)...<br>
                Gracias por confiar en Manalú "La Taberna".<br>
                www.manalulataberna.es
            </div>

            <script>
                window.onload = function() {
                    window.print();
                    // window.close(); // Optional: close after print
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
};

export const printRestockList = (items) => {
    const printWindow = window.open('', '', 'width=800,height=600');

    if (!printWindow) {
        alert('Por favor, permite las ventanas emergentes para imprimir.');
        return;
    }

    const date = new Date().toLocaleDateString();

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>Lista de Reposición</title>
            <style>
                body {
                    font-family: 'Arial', sans-serif;
                    margin: 20px;
                    color: black;
                }
                .header {
                    text-align: center;
                    border-bottom: 2px solid black;
                    padding-bottom: 10px;
                    margin-bottom: 20px;
                }
                table {
                    width: 100%;
                    border-collapse: collapse;
                }
                th, td {
                    border: 1px solid #ddd;
                    padding: 8px;
                    text-align: left;
                }
                th {
                    background-color: #f2f2f2;
                }
                tr:nth-child(even) {
                    background-color: #f9f9f9;
                }
                .critical {
                    color: red;
                    font-weight: bold;
                }
                @media print {
                    @page { margin: 2cm; }
                    body { margin: 0; }
                }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>Lista de Reposición</h1>
                <p>Fecha: ${date}</p>
            </div>
            
            <table>
                <thead>
                    <tr>
                        <th>Ingrediente</th>
                        <th>Stock Actual</th>
                        <th>Stock Crítico</th>
                        <th>Proveedor</th>
                    </tr>
                </thead>
                <tbody>
                    ${items.map(item => `
                        <tr>
                            <td>${item.name}</td>
                            <td class="critical">${item.quantity} ${item.unit || ''}</td>
                            <td>${item.critical || 5} ${item.unit || ''}</td>
                            <td>${item.provider || 'Sin asignar'}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <script>
                window.onload = function() {
                    window.print();
                    setTimeout(function() { window.close(); }, 500);
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
};
export const printCashCloseTicket = (closeData, companyInfo = {}) => {
    const company = getCleanCompanyInfo(companyInfo);
    const printWindow = window.open('', '', 'width=400,height=600');

    if (!printWindow) {
        alert('Por favor, permite las ventanas emergentes para imprimir.');
        return;
    }

    const date = new Date(closeData.date || new Date()).toLocaleDateString();
    const time = new Date(closeData.date || new Date()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const grossRevenue = parseFloat(closeData.total || 0);
    const cashSales = parseFloat(closeData.efectivo || 0);
    const cardSales = parseFloat(closeData.tarjeta || 0);
    const startingCash = parseFloat(closeData.fondo_caja || 0);
    const staffExp = parseFloat(closeData.staffExp || 0);
    const otherExp = parseFloat(closeData.otherExp || 0);
    const totalExp = parseFloat(closeData.totalExp || (staffExp + otherExp));
    const cashExpenses = parseFloat(closeData.cashExpenses || 0);
    const expectedCashInDrawer = closeData.efectivo_esperado !== undefined ? parseFloat(closeData.efectivo_esperado) : (startingCash + cashSales - cashExpenses);
    const netProfit = closeData.netProfit !== undefined ? parseFloat(closeData.netProfit) : (grossRevenue - totalExp);

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>CIERRE Z Y BALANCE - ${date}</title>
            <style>
                body {
                    font-family: 'Courier New', Courier, monospace;
                    width: 300px;
                    margin: 0 auto;
                    padding: 10px;
                    color: black;
                }
                .header {
                    text-align: center;
                    border-bottom: 2px solid black;
                    padding-bottom: 10px;
                    margin-bottom: 15px;
                }
                .title {
                    font-size: 1.3rem;
                    font-weight: bold;
                    margin: 5px 0 0 0;
                }
                .meta {
                    font-size: 0.85rem;
                }
                .section {
                    margin-bottom: 12px;
                    border-bottom: 1px dashed #666;
                    padding-bottom: 8px;
                }
                .row {
                    display: flex;
                    justify-content: space-between;
                    margin-bottom: 4px;
                    font-size: 0.95rem;
                }
                .label { font-weight: normal; }
                .value { font-weight: bold; }
                .total-row {
                    border-top: 2px solid black;
                    margin-top: 5px;
                    padding-top: 5px;
                    font-size: 1.1rem;
                }
                .net-row {
                    border-top: 2px double black;
                    border-bottom: 2px double black;
                    margin-top: 6px;
                    padding: 6px 0;
                    font-size: 1.2rem;
                    background: #f8fafc;
                }
                .footer {
                    text-align: center;
                    margin-top: 15px;
                    font-size: 0.8rem;
                    font-style: italic;
                }
                @media print {
                    @page { margin: 0; size: auto; }
                    body { margin: 10px; }
                }
            </style>
        </head>
        <body>
            <div class="header">
                ${company.logo ? `<div style="text-align: center; margin-bottom: 6px;"><img src="${company.logo}" style="max-width: 140px; max-height: 70px; object-fit: contain;" /></div>` : ''}
                <div style="font-weight: bold; font-size: 1.1rem;">
                    ${company.businessName}
                </div>
                <h1 class="title">CIERRE DE CAJA (Z)</h1>
                <div class="meta">FECHA: ${date} - HORA: ${time}</div>
            </div>

            <div class="section">
                <div class="row">
                    <span class="label">Tickets Emitidos:</span>
                    <span class="value">${closeData.salesCount || 0}</span>
                </div>
            </div>

            <div class="section">
                <div class="row">
                    <span class="label">Cobros Efectivo:</span>
                    <span class="value">${cashSales.toFixed(2)}€</span>
                </div>
                <div class="row">
                    <span class="label">Cobros Tarjeta:</span>
                    <span class="value">${cardSales.toFixed(2)}€</span>
                </div>
                ${closeData.cardTips > 0 ? `
                    <div class="row" style="padding-left: 10px; font-style: italic; font-size: 0.85rem;">
                        <span class="label">(Propina Tarjeta):</span>
                        <span class="value">${(closeData.cardTips || 0).toFixed(2)}€</span>
                    </div>
                ` : ''}
                <div class="row total-row">
                    <span class="label">FACTURACIÓN BRUTA:</span>
                    <span class="value">${grossRevenue.toFixed(2)}€</span>
                </div>
            </div>

            <div class="section">
                <div style="font-weight: bold; font-size: 0.9rem; margin-bottom: 4px;">DESGLOSE DE GASTOS:</div>
                <div class="row">
                    <span class="label">Gastos Personal:</span>
                    <span class="value">-${staffExp.toFixed(2)}€</span>
                </div>
                <div class="row">
                    <span class="label">Gastos Varios:</span>
                    <span class="value">-${otherExp.toFixed(2)}€</span>
                </div>
                <div class="row" style="font-weight: bold; border-top: 1px dashed #aaa; padding-top: 3px; margin-top: 3px;">
                    <span class="label">TOTAL GASTOS:</span>
                    <span class="value">-${totalExp.toFixed(2)}€</span>
                </div>
            </div>

            <div class="section">
                <div style="font-weight: bold; font-size: 0.9rem; margin-bottom: 4px;">CONTROL DE CAJA Y CAMBIO:</div>
                <div class="row">
                    <span class="label">Cambio Inic. (Fondo):</span>
                    <span class="value">+${startingCash.toFixed(2)}€</span>
                </div>
                <div class="row">
                    <span class="label">Gastos en Efectivo:</span>
                    <span class="value">-${cashExpenses.toFixed(2)}€</span>
                </div>
                <div class="row total-row">
                    <span class="label">EFECTIVO EN CAJA:</span>
                    <span class="value">${expectedCashInDrawer.toFixed(2)}€</span>
                </div>
            </div>

            <div class="net-row row">
                <span class="label" style="font-weight: 900;">INGRESO NETO REAL:</span>
                <span class="value" style="font-weight: 900;">${netProfit.toFixed(2)}€</span>
            </div>

            ${closeData.notes ? `
                <div class="section" style="margin-top: 10px;">
                    <div style="font-size: 0.8rem; font-weight: bold; margin-bottom: 3px;">OBSERVACIONES:</div>
                    <div style="font-size: 0.8rem;">${closeData.notes}</div>
                </div>
            ` : ''}

            <div class="footer">
                Sistema Manalú POS/Gestión<br>
                www.manalulataberna.es
            </div>

            <script>
                function doPrint() {
                    if (window._printed) return;
                    window._printed = true;
                    window.print();
                    setTimeout(function() { window.close(); }, 300);
                }
                if (document.readyState === 'complete') {
                    doPrint();
                } else {
                    window.addEventListener('load', doPrint);
                    document.addEventListener('DOMContentLoaded', doPrint);
                    setTimeout(doPrint, 100);
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
};

export const printEventInventoryA4 = (inventoryItems, companyInfo = {}) => {
    const printWindow = window.open('', '', 'width=800,height=1000');

    if (!printWindow) {
        alert('Por favor, permite las ventanas emergentes para imprimir.');
        return;
    }

    const date = new Date().toLocaleDateString('es-ES');

    // Group items by category
    const groupedItems = inventoryItems.reduce((acc, item) => {
        const cat = item.category || 'Otros';
        if (!acc[cat]) acc[cat] = [];
        acc[cat].push(item);
        return acc;
    }, {});

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>Anexo de Inventario</title>
            <style>
                body {
                    font-family: 'Arial', sans-serif;
                    line-height: 1.6;
                    color: #333;
                    max-width: 800px;
                    margin: 0 auto;
                    padding: 40px;
                }
                .invoice-header {
                    display: flex;
                    justify-content: space-between;
                    margin-bottom: 40px;
                    border-bottom: 2px solid #f4f4f4;
                    padding-bottom: 20px;
                }
                .company-info h1 {
                    margin: 0;
                    color: #1a1a1a;
                    font-size: 24px;
                }
                .invoice-title {
                    text-align: right;
                }
                .invoice-title h2 {
                    margin: 0;
                    color: #2563eb;
                    font-size: 28px;
                }
                .section-title {
                    font-weight: bold;
                    text-transform: uppercase;
                    font-size: 14px;
                    color: #2563eb;
                    margin-top: 30px;
                    margin-bottom: 10px;
                    border-bottom: 2px solid #eee;
                    padding-bottom: 5px;
                }
                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-bottom: 20px;
                }
                th {
                    background: #f8fafc;
                    text-align: left;
                    padding: 10px;
                    border: 1px solid #eee;
                    font-size: 13px;
                }
                td {
                    padding: 8px 10px;
                    border: 1px solid #eee;
                    font-size: 13px;
                }
                .footer {
                    margin-top: 60px;
                    font-size: 11px;
                    color: #999;
                    text-align: center;
                    border-top: 1px solid #eee;
                    padding-top: 20px;
                }
                .signature-block {
                    margin-top: 60px;
                    display: flex;
                    justify-content: space-between;
                }
                .signature-box {
                    width: 45%;
                    text-align: center;
                    border-top: 1px solid #333;
                    padding-top: 10px;
                }
                @media print {
                    body { padding: 0; margin: 0; }
                    @page { size: A4; margin: 1.5cm; }
                    .page-break { page-break-before: always; }
                }
            </style>
        </head>
        <body>
            <div class="invoice-header">
                <div class="company-info">
                    <h1>${companyInfo.name || 'Luis Jesus García-Valcárcel López-Tofiño'}</h1>
                    <p>
                        ${companyInfo.businessName || 'Manalú "La Taberna"'}<br>
                        ${companyInfo.address || 'C/ Principal 123'}<br>
                        NIF/CIF: ${companyInfo.nif || companyInfo.cif || '12345678A'}
                    </p>
                </div>
                <div class="invoice-title">
                    <h2>ANEXO INVENTARIO</h2>
                    <p>
                        <strong>Documento Adjunto a Contrato</strong><br>
                        <strong>Fecha Emisión:</strong> ${date}
                    </p>
                </div>
            </div>

            <div style="margin-bottom: 30px; font-size: 14px;">
                <p>
                    El presente documento detalla el inventario de mobiliario, maquinaria y elementos presentes en las instalaciones 
                    de <strong>${companyInfo.businessName || 'MANALU EVENTOS'}</strong>. Este anexo forma parte indivisible del contrato 
                    de arrendamiento / prestación de servicios del espacio.
                </p>
            </div>

            ${Object.entries(groupedItems).map(([category, items]) => `
                <div class="section-title">${category}</div>
                <table>
                    <thead>
                        <tr>
                            <th style="width: 80px; text-align: center;">Cantidad</th>
                            <th>Descripción del Artículo</th>
                            <th style="width: 150px;">Estado / Observaciones</th>
                            <th style="width: 80px; text-align: center;">Check</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${items.map(item => `
                            <tr>
                                <td style="text-align: center; font-weight: bold;">${item.quantity}</td>
                                <td>${item.name}</td>
                                <td style="font-size: 11px; color: #666;">${item.notes || ''}</td>
                                <td style="text-align: center;">[ &nbsp;&nbsp; ]</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `).join('')}

            <div class="signature-block">
                <div class="signature-box">
                    <strong>Por la Empresa (Arrendador)</strong><br><br><br><br>
                    Fdo: _________________________
                </div>
                <div class="signature-box">
                    <strong>El Cliente (Arrendatario)</strong><br><br><br><br>
                    Fdo: _________________________
                </div>
            </div>

            <div class="footer">
                Manalú "La Taberna" | El cliente declara recibir los elementos listados en perfecto estado y se compromete a su devolución en idénticas condiciones.
                <br>www.manalulataberna.es
            </div>

            <script>
                window.onload = function() {
                    window.print();
                    // window.close(); // Optional: close after print
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
};

export const printDailyReport = (stats, categoryStats, periodInfo, companyInfo = {}) => {
    const printWindow = window.open('', '', 'width=800,height=1000');

    if (!printWindow) {
        alert('Por favor, permite las ventanas emergentes para imprimir el reporte.');
        return;
    }

    const date = new Date().toLocaleDateString('es-ES');
    const time = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>Reporte de Ventas - ${periodInfo.label}</title>
            <style>
                body {
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                    line-height: 1.6;
                    color: #334155;
                    max-width: 800px;
                    margin: 0 auto;
                    padding: 30px;
                    background-color: #f8fafc;
                }
                .report-container {
                    background: white;
                    padding: 40px;
                    border-radius: 8px;
                    box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);
                }
                .header {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-start;
                    border-bottom: 2px solid #e2e8f0;
                    padding-bottom: 20px;
                    margin-bottom: 30px;
                }
                .business-info h1 {
                    margin: 0;
                    color: #1e293b;
                    font-size: 24px;
                    font-weight: 800;
                }
                .business-details {
                    font-size: 13px;
                    color: #64748b;
                    margin-top: 5px;
                }
                .report-meta {
                    text-align: right;
                }
                .report-title {
                    font-size: 18px;
                    font-weight: 700;
                    color: #4f46e5;
                    margin: 0;
                }
                .period-badge {
                    display: inline-block;
                    background: #f1f5f9;
                    padding: 4px 12px;
                    border-radius: 20px;
                    font-size: 12px;
                    font-weight: 600;
                    margin-top: 8px;
                }
                .stats-grid {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 20px;
                    margin-bottom: 40px;
                }
                .stat-card {
                    padding: 20px;
                    background: #f8fafc;
                    border: 1px solid #e2e8f0;
                    border-radius: 12px;
                    text-align: center;
                }
                .stat-label {
                    font-size: 12px;
                    color: #64748b;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    font-weight: 600;
                    margin-bottom: 8px;
                }
                .stat-value {
                    font-size: 22px;
                    font-weight: 800;
                    color: #1e293b;
                }
                .section-title {
                    font-size: 16px;
                    font-weight: 700;
                    color: #1e293b;
                    margin: 30px 0 15px 0;
                    padding-left: 10px;
                    border-left: 4px solid #4f46e5;
                }
                .payment-section {
                    display: flex;
                    gap: 30px;
                    margin-bottom: 30px;
                }
                .payment-item {
                    flex: 1;
                    padding: 15px;
                    border-radius: 10px;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                }
                .cash-bg { background: #ecfdf5; border: 1px solid #10b98133; }
                .card-bg { background: #eff6ff; border: 1px solid #3b82f633; }
                .tip-bg { background: #fffbeb; border: 1px solid #f59e0b33; }
                
                table {
                    width: 100%;
                    border-collapse: collapse;
                }
                th {
                    text-align: left;
                    padding: 12px;
                    background: #f1f5f9;
                    font-size: 13px;
                    color: #475569;
                    border-bottom: 2px solid #e2e8f0;
                }
                td {
                    padding: 12px;
                    font-size: 14px;
                    border-bottom: 1px solid #f1f5f9;
                }
                .bar-container {
                    width: 100px;
                    height: 8px;
                    background: #e2e8f0;
                    border-radius: 4px;
                    display: inline-block;
                    margin-left: 10px;
                    overflow: hidden;
                }
                .bar-fill {
                    height: 100%;
                    border-radius: 4px;
                }
                .footer {
                    margin-top: 50px;
                    padding-top: 20px;
                    border-top: 1px solid #e2e8f0;
                    text-align: center;
                    font-size: 11px;
                    color: #94a3b8;
                }
                @media print {
                    body { background: white; padding: 0; }
                    .report-container { box-shadow: none; padding: 0; }
                    @page { margin: 25mm; }
                }
            </style>
        </head>
        <body>
            <div class="report-container">
                <div class="header">
                    <div class="business-info">
                        <h1>${companyInfo.name || 'Luis Jesus García-Valcárcel López-Tofiño'}</h1>
                        <div class="business-details">
                            ${companyInfo.businessName || 'Manalú "La Taberna"'}<br>
                            ${companyInfo.address || 'C/ Principal 123'}<br>
                            NIF/CIF: ${companyInfo.nif || companyInfo.cif || '12345678A'}
                        </div>
                    </div>
                    <div class="report-meta">
                        <h2 class="report-title">REPORTE DE ESTADÍSTICAS</h2>
                        <div class="period-badge">${periodInfo.label}</div>
                        <div style="font-size: 11px; margin-top: 5px; color: #64748b;">
                            Generado: ${date} - ${time}<br>
                            Tramo Horario: ${periodInfo.hours || 'Todo el día'}
                        </div>
                    </div>
                </div>

                <div class="stats-grid">
                    <div class="stat-card">
                        <div class="stat-label">Ventas Totales</div>
                        <div class="stat-value">${stats.totalRevenue.toFixed(2)}€</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-label">${stats.drinksTicketCount > 0 ? 'Comensales Comida' : 'Comensales'}</div>
                        <div class="stat-value">${(stats.diningDiners !== undefined && stats.drinksTicketCount > 0 ? stats.diningDiners : stats.totalDiners) || 0}</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-label">${stats.drinksTicketCount > 0 ? 'Tkt Medio Comida' : 'Ticket Medio'}</div>
                        <div class="stat-value">${((stats.drinksTicketCount > 0 && stats.diningAvgTicket !== undefined) ? stats.diningAvgTicket : stats.avgTicket).toFixed(2)}€</div>
                    </div>
                </div>
                ${stats.drinksTicketCount > 0 ? `
                <div style="margin-top: 12px; margin-bottom: 6px; font-size: 0.85rem; color: #334155; background: #f8fafc; padding: 10px 14px; border-radius: 10px; border: 1px solid #e2e8f0; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px;">
                    <span>🍽️ <b>Mesas Comida (${stats.diningTicketCount || 0}):</b> ${(stats.diningAvgTicket || 0).toFixed(2)}€ med. | ${(stats.diningAvgPerDiner || 0).toFixed(2)}€/pers.</span>
                    <span>🍷 <b>Solo Bebida (${stats.drinksTicketCount}):</b> ${(stats.drinksAvgTicket || 0).toFixed(2)}€ med.</span>
                </div>
                ` : ''}

                <div class="section-title">Métodos de Cobro</div>
                <div class="payment-section">
                    <div class="payment-item cash-bg">
                        <span style="font-weight: 600; color: #065f46;">Efectivo</span>
                        <span style="font-weight: 800; color: #065f46;">${stats.cashRaw.toFixed(2)}€</span>
                    </div>
                    <div class="payment-item card-bg">
                        <span style="font-weight: 600; color: #1e40af;">Tarjeta</span>
                        <span style="font-weight: 800; color: #1e40af;">${stats.cardRaw.toFixed(2)}€</span>
                    </div>
                    <div class="payment-item tip-bg">
                        <span style="font-weight: 600; color: #92400e;">Propina (T)</span>
                        <span style="font-weight: 800; color: #92400e;">${stats.cardTipsRaw.toFixed(2)}€</span>
                    </div>
                </div>

                <div class="section-title">Ventas por Categoría</div>
                <table>
                    <thead>
                        <tr>
                            <th>Categoría</th>
                            <th>Unid.</th>
                            <th>Ingresos</th>
                            <th>% sobre Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${categoryStats.map(cat => {
                            const percent = stats.totalRevenue > 0 ? (cat.revenue / stats.totalRevenue) * 100 : 0;
                            return `
                                <tr>
                                    <td style="font-weight: 600;">${cat.name}</td>
                                    <td>${cat.count}</td>
                                    <td style="font-weight: 700;">${cat.revenue.toFixed(2)}€</td>
                                    <td>
                                        ${percent.toFixed(1)}%
                                        <div class="bar-container">
                                            <div class="bar-fill" style="width: ${percent}%; background: ${cat.color || '#4f46e5'};"></div>
                                        </div>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>

                <div class="stats-grid" style="margin-top: 30px; grid-template-columns: repeat(2, 1fr);">
                    <div class="stat-card">
                        <div class="stat-label">${stats.drinksTicketCount > 0 ? 'Gasto Medio x Comensal (Comida)' : 'Gasto Medio x Comensal'}</div>
                        <div class="stat-value" style="color: #4f46e5;">${((stats.drinksTicketCount > 0 && stats.diningAvgPerDiner !== undefined) ? stats.diningAvgPerDiner : stats.avgPerDiner).toFixed(2)}€</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-label">Total Tickets</div>
                        <div class="stat-value">${stats.ticketCount}</div>
                    </div>
                </div>

                <div class="footer">
                    Reporte automático generado por Sistema Manalú POS/Gestión.<br>
                    www.manalulataberna.es | www.manalueventos.com
                </div>
            </div>

            <script>
                window.onload = function() {
                    window.print();
                    // window.close(); // Opcional
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
};

export const printDailyTicketReport = (stats, categoryStats, periodProducts, periodInfo, companyInfo = {}) => {
    const printWindow = window.open('', '', 'width=400,height=700');

    if (!printWindow) {
        alert('Por favor, permite las ventanas emergentes para imprimir el reporte.');
        return;
    }

    const date = new Date().toLocaleDateString('es-ES');
    const time = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

    const sortedProducts = [...periodProducts].sort((a, b) => b.sold - a.sold);

    const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
            <title>Ticket Estadísticas - ${periodInfo.label}</title>
            <style>
                body {
                    font-family: 'Courier New', Courier, monospace;
                    width: 290px;
                    margin: 0 auto;
                    padding: 5px;
                    color: black;
                    font-size: 13px;
                    line-height: 1.4;
                }
                .header {
                    text-align: center;
                    border-bottom: 2px solid black;
                    padding-bottom: 8px;
                    margin-bottom: 12px;
                }
                .title {
                    font-size: 1.1rem;
                    font-weight: bold;
                    margin: 4px 0;
                    text-transform: uppercase;
                }
                .meta {
                    font-size: 0.8rem;
                }
                .section {
                    margin-bottom: 12px;
                    border-bottom: 1px dashed black;
                    padding-bottom: 8px;
                }
                .section-title {
                    font-weight: bold;
                    text-align: center;
                    margin-bottom: 6px;
                    font-size: 0.9rem;
                    text-transform: uppercase;
                    border-top: 1px dashed black;
                    padding-top: 4px;
                }
                .row {
                    display: flex;
                    justify-content: space-between;
                    margin-bottom: 3px;
                }
                .bold { font-weight: bold; }
                .product-table {
                    width: 100%;
                    border-collapse: collapse;
                    font-size: 12px;
                }
                .product-table th {
                    border-bottom: 1px solid black;
                    text-align: left;
                    font-weight: bold;
                }
                .product-table td {
                    padding: 3px 0;
                }
                .footer {
                    text-align: center;
                    margin-top: 15px;
                    font-size: 0.75rem;
                }
                @media print {
                    @page { margin: 0; size: auto; }
                    body { margin: 5px; }
                }
            </style>
        </head>
        <body>
            <div class="header">
                <div style="font-weight: bold; font-size: 0.95rem;">
                    ${companyInfo.businessName || companyInfo.name || 'Manalú "La Taberna"'}
                </div>
                <div class="title">INFORME DE GESTIÓN</div>
                <div class="meta">PERIODO: ${periodInfo.label.toUpperCase()}</div>
                <div class="meta">TRAMO: ${periodInfo.hours || 'TODO EL DÍA'}</div>
                <div class="meta">IMPRESO: ${date} ${time}</div>
            </div>

            <div class="section">
                <div class="section-title">RESUMEN GENERAL</div>
                <div class="row">
                    <span>Facturación:</span>
                    <span class="bold">${stats.totalRevenue.toFixed(2)}€</span>
                </div>
                <div class="row">
                    <span>Tickets Totales:</span>
                    <span class="bold">${stats.ticketCount}</span>
                </div>
                ${stats.drinksTicketCount > 0 ? `
                <div class="row" style="font-size: 0.85em; padding-left: 8px;">
                    <span>- Mesas Comida:</span>
                    <span>${stats.diningTicketCount || 0}</span>
                </div>
                <div class="row" style="font-size: 0.85em; padding-left: 8px;">
                    <span>- Solo Bebida:</span>
                    <span>${stats.drinksTicketCount || 0}</span>
                </div>
                ` : ''}
                <div class="row">
                    <span>${stats.drinksTicketCount > 0 ? 'Comensales Comida:' : 'Comensales:'}</span>
                    <span class="bold">${(stats.diningDiners !== undefined && stats.drinksTicketCount > 0 ? stats.diningDiners : stats.totalDiners) || 0}</span>
                </div>
                <div class="row">
                    <span>${stats.drinksTicketCount > 0 ? 'Tkt Medio Comida:' : 'Ticket Medio:'}</span>
                    <span class="bold">${((stats.drinksTicketCount > 0 && stats.diningAvgTicket !== undefined) ? stats.diningAvgTicket : stats.avgTicket).toFixed(2)}€</span>
                </div>
                ${stats.drinksTicketCount > 0 ? `
                <div class="row" style="font-size: 0.85em; padding-left: 8px;">
                    <span>Tkt Medio Bebida:</span>
                    <span>${(stats.drinksAvgTicket || 0).toFixed(2)}€</span>
                </div>
                ` : ''}
                <div class="row">
                    <span>${stats.drinksTicketCount > 0 ? 'Gasto x Pers Comida:' : 'Gasto x Pers:'}</span>
                    <span class="bold">${((stats.drinksTicketCount > 0 && stats.diningAvgPerDiner !== undefined) ? stats.diningAvgPerDiner : stats.avgPerDiner).toFixed(2)}€</span>
                </div>
            </div>

            <div class="section">
                <div class="section-title">MÉTODOS DE COBRO</div>
                <div class="row">
                    <span>Efectivo:</span>
                    <span class="bold">${stats.cashRaw.toFixed(2)}€</span>
                </div>
                <div class="row">
                    <span>Tarjeta:</span>
                    <span class="bold">${stats.cardRaw.toFixed(2)}€</span>
                </div>
                <div class="row">
                    <span>Propinas (TJ):</span>
                    <span class="bold">${stats.cardTipsRaw.toFixed(2)}€</span>
                </div>
            </div>

            <div class="section">
                <div class="section-title">VENTAS POR CATEGORÍA</div>
                ${categoryStats.map(cat => `
                    <div class="row">
                        <span>${cat.name}:</span>
                        <span>${cat.count} uds / <b>${cat.revenue.toFixed(2)}€</b></span>
                    </div>
                `).join('')}
            </div>

            <div class="section" style="border-bottom: none; padding-bottom: 0;">
                <div class="section-title">VENTAS POR PRODUCTO</div>
                <table class="product-table">
                    <thead>
                        <tr>
                            <th style="width: 70%; text-align: left;">Cant Articulo</th>
                            <th style="width: 30%; text-align: right;">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${sortedProducts.map(p => `
                            <tr>
                                <td>${p.sold}x ${p.name.slice(0, 22)}</td>
                                <td style="text-align: right;">${p.revenue.toFixed(2)}€</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>

            <div class="footer">
                * FIN DE INFORME *<br>
                SISTEMA GESTIÓN MANALÚ "LA TABERNA"
            </div>

            <script>
                function doPrint() {
                    if (window._printed) return;
                    window._printed = true;
                    window.print();
                    setTimeout(function() { window.close(); }, 300);
                }
                if (document.readyState === 'complete') {
                    doPrint();
                } else {
                    window.addEventListener('load', doPrint);
                    document.addEventListener('DOMContentLoaded', doPrint);
                    setTimeout(doPrint, 100);
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
};
