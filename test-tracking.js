// Teste para verificar o funcionamento do rastreamento

// Verificar se as bibliotecas estão carregadas
if (typeof L === 'undefined') {
} else {
}

// Verificar se existem rotas
if (typeof realRoutes === 'undefined') {
} else {
}

// Verificar elementos do DOM
const elements = [
    'mapContainer',
    'trackingSection',
    'trackingLine',
    'trackingETA',
    'trackingNextStop',
    'trackingSpeed'
];

elements.forEach(id => {
    const element = document.getElementById(id);
    if (element) {
    } else {
    }
});

// Função de teste para rastreamento
function testTracking() {
    
    // Usar a primeira rota disponível
    if (realRoutes && realRoutes.length > 0) {
        const testRoute = realRoutes[0];
        
        // Simular clique no botão de rastrear
        setTimeout(() => {
            startTracking(testRoute.id);
        }, 2000);
    } else {
    }
}

// Executar teste após carregar página
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', testTracking);
} else {
    testTracking();
}

// Monitorar mudanças no mapa
let mapCheckInterval = setInterval(() => {
    if (window.map) {
        clearInterval(mapCheckInterval);
    } else {
    }
}, 1000);

// Teste manual - exposição de função global
window.forceTestTracking = function() {
    
    if (realRoutes && realRoutes.length > 0) {
        startTracking(realRoutes[0].id);
    } else {
    }
};

