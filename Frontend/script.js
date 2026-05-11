const API_URL = 'http://localhost:3000';
let jwtToken = null;

// DOM Elements
const btnLogin = document.getElementById('btnLogin');
const tokenStatus = document.getElementById('tokenStatus');
const subSection = document.getElementById('subSection');
const btnSubscribe = document.getElementById('btnSubscribe');
const subResponse = document.getElementById('subResponse');
const btnWebhookSuccess = document.getElementById('btnWebhookSuccess');
const btnWebhookFail = document.getElementById('btnWebhookFail');
const webhookResponse = document.getElementById('webhookResponse');
const btnCheckHealth = document.getElementById('btnCheckHealth');
const healthResponse = document.getElementById('healthResponse');
const invoiceIdInput = document.getElementById('invoiceId');
const subIdInput = document.getElementById('subscriptionId');

// Helpers
const showResponse = (element, data, isError = false) => {
    element.classList.remove('hidden');
    element.className = `response-box ${isError ? 'error' : ''}`;
    element.textContent = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
};

// 1. Simular Login
btnLogin.addEventListener('click', async () => {
    try {
        const response = await fetch(`${API_URL}/auth/login`, { method: 'POST' });
        const data = await response.json();
        
        jwtToken = data.access_token; 
        tokenStatus.textContent = 'Token JWT obtenido y guardado: ' + jwtToken.substring(0, 15) + '...';
        
        // Habilitar sección de suscripción
        subSection.classList.remove('disabled');
        btnSubscribe.disabled = false;
    } catch (err) {
        tokenStatus.textContent = 'Error: No se pudo conectar al backend. ¿Está corriendo?';
        tokenStatus.classList.add('error');
    }
});

// 2. Suscribirse
btnSubscribe.addEventListener('click', async () => {
    try {
        const planId = document.querySelector('input[name="plan"]:checked').value;
        
        // Petición al backend
        const response = await fetch(`${API_URL}/billing/subscribe`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${jwtToken}`
            },
            body: JSON.stringify({
                planId: planId,
                paymentMethodId: 'pm_card_visa'
            })
        });

        const data = await response.json();
        
        // Aquí auto-generamos IDs falsos para el paso 3
        invoiceIdInput.value = 'in_' + Math.random().toString(36).substring(7);
        subIdInput.value = 'sub_' + Math.random().toString(36).substring(7);

        showResponse(subResponse, data, !response.ok);
    } catch (err) {
        showResponse(subResponse, err.message, true);
    }
});

// 3. Simular Webhook
const triggerWebhook = async (type) => {
    try {
        const invId = invoiceIdInput.value || 'in_mock';
        const subId = subIdInput.value || 'sub_mock';

        const payload = {
            id: 'evt_' + Math.random().toString(36).substring(7),
            type: type,
            data: {
                object: {
                    id: invId,
                    subscription: subId,
                    amount_paid: 5000,
                    currency: 'usd'
                }
            }
        };

        const response = await fetch(`${API_URL}/webhooks/stripe`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                // Simulamos la firma (backend fallará si no está en modo test)
                'stripe-signature': 't=123,v1=mock_signature'
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();
        showResponse(webhookResponse, data, !response.ok);
    } catch (err) {
        showResponse(webhookResponse, err.message, true);
    }
};

btnWebhookSuccess.addEventListener('click', () => triggerWebhook('invoice.payment_succeeded'));
btnWebhookFail.addEventListener('click', () => triggerWebhook('invoice.payment_failed'));

// 4. Chequear Salud
btnCheckHealth.addEventListener('click', async () => {
    try {
        const response = await fetch(`${API_URL}/health`);
        const data = await response.json();
        showResponse(healthResponse, data, !response.ok);
    } catch (err) {
        showResponse(healthResponse, err.message, true);
    }
});
