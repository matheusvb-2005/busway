// HISTORY.JS - INTEGRADO COM FIRESTORE
document.addEventListener('DOMContentLoaded', async function() {
    const filterBtn = document.getElementById('filterBtn');
    const filtersPanel = document.getElementById('filtersPanel');
    const clearFiltersBtn = document.getElementById('clearFiltersBtn');
    const periodFilter = document.getElementById('periodFilter');
    const routeFilter = document.getElementById('routeFilter');
    const locationFilter = document.getElementById('locationFilter');
    const tripsList = document.getElementById('tripsList');
    const emptyState = document.getElementById('emptyState');
    const notification = document.getElementById('notification');

    let currentUserId = null;
    let allTrips = [];
    let unsubscribers = [];

    function showNotification(message, type = 'info') {
        notification.textContent = message;
        notification.className = `notification show ${type}`;

        setTimeout(() => {
            notification.classList.remove('show');
        }, 3000);
    }

    function checkSession() {
        const session = sessionStorage.getItem('buswaySession');

        if (!session) {
            showNotification('Sessão expirada. Redirecionando para login...', 'error');
            setTimeout(() => {
                window.location.href = 'index.html';
            }, 1500);
            return null;
        }

        const sessionData = JSON.parse(session);
        currentUserId = sessionData.uid || sessionData.id;
        return sessionData;
    }

    function formatDate(dateString) {
        const date = dateString?.toDate ? dateString.toDate() : new Date(dateString);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'Agora mesmo';
        if (diffMins < 60) return `Há ${diffMins} min`;
        if (diffHours < 24) {
            if (diffHours === 1) return 'Há 1 hora';
            return `Há ${diffHours} horas`;
        }
        if (diffDays === 1) return 'Ontem';
        if (diffDays < 7) return `Há ${diffDays} dias`;

        return date.toLocaleDateString('pt-BR', {
            day: 'numeric',
            month: 'short',
            year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
        });
    }

    function formatDateTime(dateString) {
        const date = dateString?.toDate ? dateString.toDate() : new Date(dateString);
        return date.toLocaleDateString('pt-BR', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    // Carregar viagens do Firestore
    async function loadTripsFromFirestore() {
        if (!currentUserId) return;

        try {
            // Buscar viagens do Firestore
            allTrips = await getTripHistory(currentUserId, 100);

            // Aplicar filtros padrão
            loadTrips();
        } catch (error) {
            showNotification('Erro ao carregar histórico', 'error');
            allTrips = [];
        }
    }

    function loadTrips(filters = {}) {
        try {
            let filteredTrips = [...allTrips];

            // Aplicar filtro de período
            if (filters.period && filters.period !== 'all') {
                const now = new Date();
                let startDate;

                switch(filters.period) {
                    case 'today':
                        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                        break;
                    case 'week':
                        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                        break;
                    case 'month':
                        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
                        break;
                    case 'year':
                        startDate = new Date(now.getFullYear(), 0, 1);
                        break;
                }

                filteredTrips = filteredTrips.filter(trip => {
                    const tripDate = trip.timestamp?.toDate ? trip.timestamp.toDate() : new Date(trip.timestamp);
                    return tripDate >= startDate;
                });
            }

            // Aplicar filtro de rota
            if (filters.route) {
                const routeLower = filters.route.toLowerCase();
                filteredTrips = filteredTrips.filter(trip =>
                    trip.routeNumber?.toLowerCase().includes(routeLower) ||
                    trip.routeName?.toLowerCase().includes(routeLower)
                );
            }

            // Aplicar filtro de localização
            if (filters.location) {
                const locationLower = filters.location.toLowerCase();
                filteredTrips = filteredTrips.filter(trip =>
                    trip.origin?.toLowerCase().includes(locationLower) ||
                    trip.destination?.toLowerCase().includes(locationLower)
                );
            }

            // Ordenar por data (mais recente primeiro)
            filteredTrips.sort((a, b) => {
                const dateA = a.timestamp?.toDate ? a.timestamp.toDate() : new Date(a.timestamp || 0);
                const dateB = b.timestamp?.toDate ? b.timestamp.toDate() : new Date(b.timestamp || 0);
                return dateB - dateA;
            });

            renderTrips(filteredTrips);
            updateStats(filteredTrips);
        } catch (e) {
            showNotification('Erro ao filtrar histórico de viagens', 'error');
        }
    }

    function renderTrips(trips) {
        if (trips.length === 0) {
            tripsList.style.display = 'none';
            emptyState.style.display = 'block';
            return;
        }

        tripsList.style.display = 'flex';
        emptyState.style.display = 'none';

        tripsList.innerHTML = trips.map(trip => {
            const date = trip.timestamp?.toDate ? trip.timestamp.toDate() : new Date(trip.timestamp);
            const price = trip.price || 4.50;

            return `
                <div class="trip-item">
                    <div class="trip-header">
                        <div class="trip-route">
                            <div class="route-badge">${trip.routeNumber || 'N/A'}</div>
                            <div class="trip-route-info">
                                <h3>${trip.routeName || 'Linha ' + (trip.routeNumber || 'N/A')}</h3>
                                <p>${trip.origin || 'Origem'} → ${trip.destination || 'Destino'}</p>
                            </div>
                        </div>
                        <div class="trip-price">R$ ${price.toFixed(2).replace('.', ',')}</div>
                    </div>
                    <div class="trip-details">
                        <div class="trip-detail">
                            <svg viewBox="0 0 24 24" fill="none">
                                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" stroke="currentColor" stroke-width="2"/>
                                <circle cx="12" cy="9" r="2" fill="currentColor"/>
                            </svg>
                            <div class="trip-detail-text">
                                <div class="trip-detail-label">Origem</div>
                                <div class="trip-detail-value">${trip.origin || 'N/A'}</div>
                            </div>
                        </div>
                        <div class="trip-detail">
                            <svg viewBox="0 0 24 24" fill="none">
                                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" stroke="currentColor" stroke-width="2"/>
                                <circle cx="12" cy="9" r="2" fill="currentColor"/>
                            </svg>
                            <div class="trip-detail-text">
                                <div class="trip-detail-label">Destino</div>
                                <div class="trip-detail-value">${trip.destination || 'N/A'}</div>
                            </div>
                        </div>
                        <div class="trip-detail">
                            <svg viewBox="0 0 24 24" fill="none">
                                <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/>
                                <path d="M12 6v6l4 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                            </svg>
                            <div class="trip-detail-text">
                                <div class="trip-detail-label">Data e Hora</div>
                                <div class="trip-detail-value">${formatDateTime(trip.timestamp)}</div>
                            </div>
                        </div>
                    </div>
                    <div class="trip-footer">
                        <span class="trip-date">${formatDate(trip.timestamp)}</span>
                        <div class="trip-actions">
                            <button class="btn-action" onclick="window.location.href='routes.html'">Fazer novamente</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function updateStats(trips) {
        const totalTrips = trips.length;
        const totalSpent = trips.reduce((sum, trip) => sum + (trip.price || 4.50), 0);

        // Calcular dias ativos (dias únicos com viagens)
        const uniqueDays = new Set();
        trips.forEach(trip => {
            const date = trip.timestamp?.toDate ? trip.timestamp.toDate() : new Date(trip.timestamp);
            const dayStr = date.toISOString().split('T')[0];
            uniqueDays.add(dayStr);
        });
        const daysActive = uniqueDays.size;

        const totalTripsEl = document.getElementById('totalTrips');
        const totalSpentEl = document.getElementById('totalSpent');
        const daysActiveEl = document.getElementById('daysActive');

        if (totalTripsEl) totalTripsEl.textContent = totalTrips;
        if (totalSpentEl) totalSpentEl.textContent = `R$ ${totalSpent.toFixed(2).replace('.', ',')}`;
        if (daysActiveEl) daysActiveEl.textContent = daysActive;
    }

    function applyFilters() {
        const filters = {
            period: periodFilter.value,
            route: routeFilter.value.trim(),
            location: locationFilter.value.trim()
        };
        loadTrips(filters);
    }

    // Event Listeners
    if (filterBtn) {
        filterBtn.addEventListener('click', () => {
            const isVisible = filtersPanel.style.display !== 'none';
            filtersPanel.style.display = isVisible ? 'none' : 'grid';
        });
    }

    if (clearFiltersBtn) {
        clearFiltersBtn.addEventListener('click', () => {
            periodFilter.value = 'all';
            routeFilter.value = '';
            locationFilter.value = '';
            loadTrips();
        });
    }

    if (periodFilter) periodFilter.addEventListener('change', applyFilters);
    if (routeFilter) routeFilter.addEventListener('input', applyFilters);
    if (locationFilter) locationFilter.addEventListener('input', applyFilters);

    // Aplicar tema
    function applyTheme(theme) {
        if (theme === 'dark') {
            document.body.classList.add('dark-theme');
        } else if (theme === 'auto') {
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            if (prefersDark) {
                document.body.classList.add('dark-theme');
            } else {
                document.body.classList.remove('dark-theme');
            }
        } else {
            document.body.classList.remove('dark-theme');
        }
    }

    async function initTheme() {
        if (currentUserId) {
            try {
                const preferences = await getUserPreferences(currentUserId);
                const theme = preferences?.theme || 'light';
                applyTheme(theme);

                if (theme === 'auto') {
                    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
                        applyTheme('auto');
                    });
                }
            } catch (error) {
                applyTheme('light');
            }
        }
    }

    // Inicialização
    const session = checkSession();
    if (session) {
        await loadTripsFromFirestore();
        await initTheme();
    }

});
