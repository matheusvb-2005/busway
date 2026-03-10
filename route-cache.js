// Sistema de Cache para Rotas do Firestore
// Reduz leituras do banco e melhora performance

class RouteCache {
    constructor() {
        this.routes = null;
        this.stops = null;
        this.config = {};
        this.lastFetch = {
            routes: null,
            stops: null,
            config: {}
        };
        this.CACHE_DURATION = 60 * 60 * 1000; // 1 hora
        this.listeners = [];
        this.init();
    }

    async init() {
        // Tentar carregar do localStorage primeiro (cache offline)
        this.loadFromLocalStorage();

        // Depois atualizar do Firestore se necessário
        await this.refreshIfNeeded();

        // Configurar listeners em tempo real
        this.setupRealtimeListeners();
    }

    // ========== ROTAS ==========

    async getRoutes(forceRefresh = false) {
        const now = Date.now();
        const cacheExpired = !this.lastFetch.routes ||
                            (now - this.lastFetch.routes) > this.CACHE_DURATION;

        if (forceRefresh || cacheExpired || !this.routes) {
            await this.fetchRoutes();
        }

        return this.routes || [];
    }

    async fetchRoutes() {
        try {
            this.routes = await getRoutes();
            this.lastFetch.routes = Date.now();
            this.saveToLocalStorage('routes', this.routes);
            return this.routes;
        } catch (error) {
            // Se falhar, usar cache local
            return this.routes || [];
        }
    }

    async getRouteById(routeId) {
        const routes = await this.getRoutes();
        return routes.find(r => r.id === routeId);
    }

    async searchRoutes(origin, destination) {
        try {
            // Buscar diretamente do Firestore para queries complexas
            return await searchRoutes(origin, destination);
        } catch (error) {
            // Fallback: buscar no cache local
            const routes = await this.getRoutes();
            const originLower = origin.toLowerCase();
            const destLower = destination.toLowerCase();

            return routes.filter(route => {
                const routeName = (route.name || '').toLowerCase();
                const routeOrigin = (route.origin?.name || '').toLowerCase();
                const routeDest = (route.destination?.name || '').toLowerCase();

                const hasOrigin = routeName.includes(originLower) ||
                                 routeOrigin.includes(originLower);
                const hasDestination = routeName.includes(destLower) ||
                                      routeDest.includes(destLower);

                return hasOrigin && hasDestination;
            });
        }
    }

    // ========== PARADAS ==========

    async getStops(forceRefresh = false) {
        const now = Date.now();
        const cacheExpired = !this.lastFetch.stops ||
                            (now - this.lastFetch.stops) > this.CACHE_DURATION;

        if (forceRefresh || cacheExpired || !this.stops) {
            await this.fetchStops();
        }

        return this.stops || [];
    }

    async fetchStops() {
        try {
            this.stops = await getStops();
            this.lastFetch.stops = Date.now();
            this.saveToLocalStorage('stops', this.stops);
            return this.stops;
        } catch (error) {
            return this.stops || [];
        }
    }

    async getStopById(stopId) {
        const stops = await this.getStops();
        return stops.find(s => s.id === stopId);
    }

    async getNearbyStops(lat, lon, radiusKm = 2) {
        try {
            return await getNearbyStops(lat, lon, radiusKm);
        } catch (error) {
            // Fallback: calcular localmente
            const stops = await this.getStops();

            const getDistance = (lat1, lon1, lat2, lon2) => {
                const R = 6371;
                const dLat = (lat2 - lat1) * Math.PI / 180;
                const dLon = (lon2 - lon1) * Math.PI / 180;
                const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                         Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                         Math.sin(dLon/2) * Math.sin(dLon/2);
                const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
                return R * c;
            };

            const nearby = stops.filter(stop => {
                if (!stop.location) return false;
                const distance = getDistance(lat, lon, stop.location.lat, stop.location.lon);
                stop.distance = distance;
                return distance <= radiusKm;
            });

            nearby.sort((a, b) => a.distance - b.distance);
            return nearby;
        }
    }

    // ========== CONFIGURAÇÕES ==========

    async getConfig(configType, forceRefresh = false) {
        const now = Date.now();
        const cacheExpired = !this.lastFetch.config[configType] ||
                            (now - this.lastFetch.config[configType]) > this.CACHE_DURATION;

        if (forceRefresh || cacheExpired || !this.config[configType]) {
            await this.fetchConfig(configType);
        }

        return this.config[configType] || null;
    }

    async fetchConfig(configType) {
        try {
            this.config[configType] = await getConfig(configType);
            this.lastFetch.config[configType] = Date.now();
            this.saveToLocalStorage(`config_${configType}`, this.config[configType]);
            return this.config[configType];
        } catch (error) {
            return this.config[configType] || null;
        }
    }

    // ========== CONVERSÃO DE FORMATO ==========

    // Converter formato Firestore para formato legacy (compatibilidade)
    convertFirestoreToLegacy(firestoreRoutes) {
        return firestoreRoutes.map(route => ({
            id: route.id,
            number: route.number,
            name: route.name,
            origin: route.origin?.name || route.origin,
            destination: route.destination?.name || route.destination,
            originCoords: route.origin?.lat ?
                [route.origin.lat, route.origin.lon] :
                [-27.0965, -52.6181],
            destinationCoords: route.destination?.lat ?
                [route.destination.lat, route.destination.lon] :
                [-27.0965, -52.6181],
            price: typeof route.price === 'number' ?
                `R$ ${route.price.toFixed(2).replace('.', ',')}` :
                route.price,
            baseDistance: parseFloat(route.distance) || 0,
            baseDuration: parseInt(route.duration) || 0,
            stops: this.convertStopsToLegacy(route),
            active: route.active !== false,
            featured: route.featured || false
        }));
    }

    convertStopsToLegacy(route) {
        if (!route.path || route.path.length === 0) {
            return [];
        }

        return route.path.map((coords, index) => ({
            name: route.stops && route.stops[index] ?
                route.stops[index] :
                `Parada ${index + 1}`,
            coords: Array.isArray(coords) ? coords : [coords.lat, coords.lon]
        }));
    }

    // ========== TEMPO REAL ==========

    setupRealtimeListeners() {
        // Observar mudanças nas rotas
        const unsubRoutes = watchRoutes((routes) => {
            this.routes = routes;
            this.lastFetch.routes = Date.now();
            this.saveToLocalStorage('routes', routes);
            this.notifyListeners('routes', routes);
        });

        this.listeners.push(unsubRoutes);
    }

    // Permitir outros componentes serem notificados de mudanças
    onChange(type, callback) {
        if (!this.changeCallbacks) {
            this.changeCallbacks = {};
        }
        if (!this.changeCallbacks[type]) {
            this.changeCallbacks[type] = [];
        }
        this.changeCallbacks[type].push(callback);
    }

    notifyListeners(type, data) {
        if (this.changeCallbacks && this.changeCallbacks[type]) {
            this.changeCallbacks[type].forEach(callback => callback(data));
        }
    }

    // ========== PERSISTÊNCIA LOCAL ==========

    saveToLocalStorage(key, data) {
        try {
            localStorage.setItem(`busway_cache_${key}`, JSON.stringify({
                data: data,
                timestamp: Date.now()
            }));
        } catch (error) {
            // Ignorar erros de quota excedida
        }
    }

    loadFromLocalStorage() {
        try {
            // Carregar rotas
            const routesCache = localStorage.getItem('busway_cache_routes');
            if (routesCache) {
                const parsed = JSON.parse(routesCache);
                this.routes = parsed.data;
                this.lastFetch.routes = parsed.timestamp;
            }

            // Carregar paradas
            const stopsCache = localStorage.getItem('busway_cache_stops');
            if (stopsCache) {
                const parsed = JSON.parse(stopsCache);
                this.stops = parsed.data;
                this.lastFetch.stops = parsed.timestamp;
            }

            // Carregar configurações
            ['pricing', 'features', 'messages'].forEach(configType => {
                const configCache = localStorage.getItem(`busway_cache_config_${configType}`);
                if (configCache) {
                    const parsed = JSON.parse(configCache);
                    this.config[configType] = parsed.data;
                    this.lastFetch.config[configType] = parsed.timestamp;
                }
            });
        } catch (error) {
            // Ignorar erros de parse
        }
    }

    async refreshIfNeeded() {
        const now = Date.now();

        // Verificar se precisa atualizar rotas
        if (!this.lastFetch.routes || (now - this.lastFetch.routes) > this.CACHE_DURATION) {
            await this.fetchRoutes();
        }

        // Verificar se precisa atualizar paradas
        if (!this.lastFetch.stops || (now - this.lastFetch.stops) > this.CACHE_DURATION) {
            await this.fetchStops();
        }

        // Verificar configurações
        for (const configType of ['pricing', 'features', 'messages']) {
            if (!this.lastFetch.config[configType] ||
                (now - this.lastFetch.config[configType]) > this.CACHE_DURATION) {
                await this.fetchConfig(configType);
            }
        }
    }

    // ========== LIMPEZA ==========

    clearCache() {
        this.routes = null;
        this.stops = null;
        this.config = {};
        this.lastFetch = {
            routes: null,
            stops: null,
            config: {}
        };

        // Limpar localStorage
        ['routes', 'stops', 'config_pricing', 'config_features', 'config_messages'].forEach(key => {
            localStorage.removeItem(`busway_cache_${key}`);
        });
    }

    async forceRefresh() {
        this.clearCache();
        await this.refreshIfNeeded();
    }

    destroy() {
        // Cancelar listeners
        this.listeners.forEach(unsub => unsub());
        this.listeners = [];
    }
}

// Instância global do cache
let routeCache = null;

// Inicializar quando Firebase estiver pronto
if (typeof db !== 'undefined') {
    routeCache = new RouteCache();
} else {
    // Aguardar Firebase carregar
    document.addEventListener('DOMContentLoaded', () => {
        setTimeout(() => {
            if (typeof db !== 'undefined') {
                routeCache = new RouteCache();
            }
        }, 1000);
    });
}

// Exportar para uso global
window.RouteCache = RouteCache;
window.routeCache = routeCache;
