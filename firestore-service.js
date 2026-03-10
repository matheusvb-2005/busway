// firestore-service.js - VERSÃO V8 (compatível com seu código)


// ========== HELPER: Get Timestamp ==========
function getTimestamp() {
    return firebase.firestore.FieldValue.serverTimestamp();
}

// ========== USUÁRIOS ==========

/**
 * Busca dados de um usuário
 * @param {string} userId - ID do usuário
 * @returns {Promise<Object|null>}
 */
async function getUserData(userId) {
    try {

        const doc = await db.collection('users').doc(userId).get();

        if (doc.exists) {
            return doc.data();
        } else {
            return null;
        }
    } catch (error) {
        return null;
    }
}

/**
 * Cria um novo usuário
 * @param {string} userId - ID do usuário
 * @param {Object} userData - Dados do usuário
 * @returns {Promise<Object>}
 */
async function createUser(userId, userData) {
    try {

        const defaultData = {
            balance: 0,
            isAdmin: false,
            createdAt: getTimestamp(),
            ...userData
        };

        await db.collection('users').doc(userId).set(defaultData);

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Atualiza dados do usuário
 * @param {string} userId - ID do usuário
 * @param {Object} updates - Campos a atualizar
 * @returns {Promise<Object>}
 */
async function updateUserData(userId, updates) {
    try {

        await db.collection('users').doc(userId).update(updates);

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// ========== SALDO ==========

/**
 * Busca saldo do usuário
 * @param {string} userId - ID do usuário
 * @returns {Promise<number>}
 */
async function getUserBalance(userId) {
    const userData = await getUserData(userId);
    return userData?.balance || 0;
}

/**
 * Adiciona saldo (recarga)
 * @param {string} userId - ID do usuário
 * @param {number} amount - Valor a adicionar
 * @returns {Promise<Object>}
 */
async function rechargeBalance(userId, amount) {
    try {

        // Validações
        if (!userId) {
            throw new Error('userId inválido');
        }

        if (!amount || isNaN(amount) || amount <= 0) {
            throw new Error('Valor inválido para recarga');
        }

        const result = await db.runTransaction(async (transaction) => {
            const userRef = db.collection('users').doc(userId);
            const userDoc = await transaction.get(userRef);

            let currentBalance = 0;

            if (!userDoc.exists) {

                // Criar usuário automaticamente com saldo inicial já somado
                currentBalance = 0;
                const newBalance = currentBalance + amount;

                transaction.set(userRef, {
                    balance: newBalance,
                    isAdmin: false,
                    createdAt: getTimestamp()
                });

            } else {
                currentBalance = userDoc.data().balance || 0;
                const newBalance = currentBalance + amount;


                // Atualizar saldo
                transaction.update(userRef, { balance: newBalance });
            }

            const finalBalance = currentBalance + amount;

            // Registrar transação (COMPATÍVEL COM SEU CÓDIGO)
            const transactionRef = db.collection('transactions').doc();
            transaction.set(transactionRef, {
                userId: userId,
                type: 'income',        // ← Seu padrão atual
                category: 'recarga',   // ← Seu padrão atual
                amount: amount,
                balance_after: finalBalance,
                timestamp: getTimestamp(),
                status: 'completed',
                description: `Recarga de R$ ${amount.toFixed(2)}`
            });

            return { oldBalance: currentBalance, newBalance: finalBalance };
        });

        return { success: true, ...result };

    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Compra passagem (debita do saldo)
 * @param {string} userId - ID do usuário
 * @param {string} routeId - ID da rota
 * @param {number} price - Preço
 * @returns {Promise<Object>}
 */
async function purchaseTicket(userId, routeId, price) {
    try {

        const result = await db.runTransaction(async (transaction) => {
            const userRef = db.collection('users').doc(userId);
            const userDoc = await transaction.get(userRef);

            if (!userDoc.exists) {
                throw new Error('Usuário não encontrado');
            }

            const currentBalance = userDoc.data().balance || 0;

            if (currentBalance < price) {
                throw new Error('Saldo insuficiente');
            }

            const newBalance = currentBalance - price;
            const ticketId = 'TICKET_' + Date.now();

            // Atualizar saldo
            transaction.update(userRef, { balance: newBalance });

            // Registrar transação (COMPATÍVEL COM SEU CÓDIGO)
            const transactionRef = db.collection('transactions').doc();
            transaction.set(transactionRef, {
                userId: userId,
                type: 'expense',       // ← Seu padrão atual
                category: 'transporte', // ← Seu padrão atual
                amount: price,
                balance_after: newBalance,
                timestamp: getTimestamp(),
                status: 'completed',
                ticketId: ticketId,
                routeId: routeId,
                description: `Passagem - Rota ${routeId}`
            });

            return {
                oldBalance: currentBalance,
                newBalance: newBalance,
                ticketId: ticketId
            };
        });

        return { success: true, ...result };

    } catch (error) {
        return { success: false, error: error.message };
    }
}

// ========== TRANSAÇÕES ==========

/**
 * Busca transações do usuário
 * @param {string} userId - ID do usuário
 * @param {number} limit - Quantidade máxima
 * @returns {Promise<Array>}
 */
async function getTransactions(userId, limit = 10) {
    try {
        const snapshot = await db.collection('transactions')
            .where('userId', '==', userId)
            .orderBy('timestamp', 'desc')
            .limit(limit)
            .get();

        const transactions = [];
        snapshot.forEach(doc => {
            transactions.push({ id: doc.id, ...doc.data() });
        });

        return transactions;
    } catch (error) {
        return [];
    }
}

// ========== FAVORITOS ==========

/**
 * Adiciona rota aos favoritos
 * @param {string} userId - ID do usuário
 * @param {string} routeId - ID da rota
 * @returns {Promise<Object>}
 */
async function addFavorite(userId, routeId) {
    try {
        await db.collection('favorites').add({
            userId: userId,
            routeId: routeId,
            createdAt: getTimestamp()
        });
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Busca favoritos do usuário
 * @param {string} userId - ID do usuário
 * @returns {Promise<Array>}
 */
async function getFavorites(userId) {
    try {
        const snapshot = await db.collection('favorites')
            .where('userId', '==', userId)
            .get();

        const favorites = [];
        snapshot.forEach(doc => {
            favorites.push({ id: doc.id, ...doc.data() });
        });

        return favorites;
    } catch (error) {
        return [];
    }
}

/**
 * Remove favorito
 * @param {string} favoriteId - ID do favorito
 * @returns {Promise<Object>}
 */
async function removeFavorite(favoriteId) {
    try {
        await db.collection('favorites').doc(favoriteId).delete();
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// ========== TEMPO REAL ==========

/**
 * Observa mudanças no saldo
 * @param {string} userId - ID do usuário
 * @param {Function} callback - Função chamada quando muda
 * @returns {Function} Função para cancelar observer
 */
function watchBalance(userId, callback) {
    return db.collection('users').doc(userId)
        .onSnapshot(doc => {
            if (doc.exists) {
                callback(doc.data().balance || 0);
            }
        });
}

/**
 * Observa mudanças nas transações
 * @param {string} userId - ID do usuário
 * @param {Function} callback - Função chamada quando muda
 * @returns {Function} Função para cancelar observer
 */
function watchTransactions(userId, callback) {
    return db.collection('transactions')
        .where('userId', '==', userId)
        .orderBy('timestamp', 'desc')
        .onSnapshot(snapshot => {
            const transactions = [];
            snapshot.forEach(doc => {
                transactions.push({ id: doc.id, ...doc.data() });
            });
            callback(transactions);
        });
}

// ========== VIAGENS (TRIPS) ==========

/**
 * Cria registro de viagem
 * @param {string} userId - ID do usuário
 * @param {Object} tripData - Dados da viagem
 * @returns {Promise<Object>}
 */
async function createTrip(userId, tripData) {
    try {

        const trip = {
            userId: userId,
            routeId: tripData.routeId,
            routeName: tripData.routeName,
            routeNumber: tripData.routeNumber,
            origin: tripData.origin,
            destination: tripData.destination,
            price: tripData.price,
            timestamp: getTimestamp(),
            status: 'completed',
            ...tripData
        };

        const tripRef = await db.collection('trips').add(trip);

        return { success: true, tripId: tripRef.id };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Busca histórico de viagens do usuário
 * @param {string} userId - ID do usuário
 * @param {number} limit - Quantidade máxima
 * @returns {Promise<Array>}
 */
async function getTripHistory(userId, limit = 20) {
    try {
        const snapshot = await db.collection('trips')
            .where('userId', '==', userId)
            .orderBy('timestamp', 'desc')
            .limit(limit)
            .get();

        const trips = [];
        snapshot.forEach(doc => {
            trips.push({ id: doc.id, ...doc.data() });
        });

        return trips;
    } catch (error) {
        return [];
    }
}

/**
 * Cancela uma viagem
 * @param {string} tripId - ID da viagem
 * @returns {Promise<Object>}
 */
async function cancelTrip(tripId) {
    try {
        await db.collection('trips').doc(tripId).update({
            status: 'cancelled',
            cancelledAt: getTimestamp()
        });
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// ========== PREFERÊNCIAS DO USUÁRIO ==========

/**
 * Busca preferências do usuário
 * @param {string} userId - ID do usuário
 * @returns {Promise<Object|null>}
 */
async function getUserPreferences(userId) {
    try {
        const userData = await getUserData(userId);
        return userData?.preferences || null;
    } catch (error) {
        return null;
    }
}

/**
 * Atualiza preferências do usuário
 * @param {string} userId - ID do usuário
 * @param {Object} preferences - Preferências a atualizar
 * @returns {Promise<Object>}
 */
async function updateUserPreferences(userId, preferences) {
    try {

        await db.collection('users').doc(userId).update({
            preferences: preferences
        });

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// ========== NOTIFICAÇÕES ==========

/**
 * Cria uma notificação para o usuário
 * @param {string} userId - ID do usuário
 * @param {Object} notificationData - Dados da notificação
 * @returns {Promise<Object>}
 */
async function createNotification(userId, notificationData) {
    try {
        const notification = {
            userId: userId,
            title: notificationData.title,
            message: notificationData.message,
            type: notificationData.type || 'info',
            read: false,
            createdAt: getTimestamp(),
            ...notificationData
        };

        const notifRef = await db.collection('notifications').add(notification);
        return { success: true, notificationId: notifRef.id };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Busca notificações do usuário
 * @param {string} userId - ID do usuário
 * @param {boolean} unreadOnly - Apenas não lidas
 * @returns {Promise<Array>}
 */
async function getNotifications(userId, unreadOnly = false) {
    try {
        let query = db.collection('notifications')
            .where('userId', '==', userId)
            .orderBy('createdAt', 'desc');

        if (unreadOnly) {
            query = query.where('read', '==', false);
        }

        const snapshot = await query.limit(50).get();

        const notifications = [];
        snapshot.forEach(doc => {
            notifications.push({ id: doc.id, ...doc.data() });
        });

        return notifications;
    } catch (error) {
        return [];
    }
}

/**
 * Marca notificação como lida
 * @param {string} notificationId - ID da notificação
 * @returns {Promise<Object>}
 */
async function markNotificationAsRead(notificationId) {
    try {
        await db.collection('notifications').doc(notificationId).update({
            read: true,
            readAt: getTimestamp()
        });
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Deleta uma notificação
 * @param {string} notificationId - ID da notificação
 * @returns {Promise<Object>}
 */
async function deleteNotification(notificationId) {
    try {
        await db.collection('notifications').doc(notificationId).delete();
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Observa notificações em tempo real
 * @param {string} userId - ID do usuário
 * @param {Function} callback - Função chamada quando muda
 * @returns {Function} Função para cancelar observer
 */
function watchNotifications(userId, callback) {
    return db.collection('notifications')
        .where('userId', '==', userId)
        .orderBy('createdAt', 'desc')
        .limit(50)
        .onSnapshot(snapshot => {
            const notifications = [];
            snapshot.forEach(doc => {
                notifications.push({ id: doc.id, ...doc.data() });
            });
            callback(notifications);
        });
}

// ========== FUNÇÕES ADMIN ==========

/**
 * Busca todos os usuários (apenas admin)
 * @param {number} limit - Quantidade máxima
 * @returns {Promise<Array>}
 */
async function getAllUsers(limit = 100) {
    try {
        const snapshot = await db.collection('users')
            .limit(limit)
            .get();

        const users = [];
        snapshot.forEach(doc => {
            users.push({ id: doc.id, ...doc.data() });
        });

        return users;
    } catch (error) {
        return [];
    }
}

/**
 * Busca estatísticas gerais (apenas admin)
 * @returns {Promise<Object>}
 */
async function getStatistics() {
    try {
        // Total de usuários
        const usersSnapshot = await db.collection('users').get();
        const totalUsers = usersSnapshot.size;

        // Total de transações
        const transactionsSnapshot = await db.collection('transactions').get();
        const totalTransactions = transactionsSnapshot.size;

        // Total de viagens
        const tripsSnapshot = await db.collection('trips').get();
        const totalTrips = tripsSnapshot.size;

        // Calcular receita total
        let totalRevenue = 0;
        transactionsSnapshot.forEach(doc => {
            const data = doc.data();
            if (data.type === 'income' && data.status === 'completed') {
                totalRevenue += data.amount || 0;
            }
        });

        return {
            totalUsers,
            totalTransactions,
            totalTrips,
            totalRevenue
        };
    } catch (error) {
        return {
            totalUsers: 0,
            totalTransactions: 0,
            totalTrips: 0,
            totalRevenue: 0
        };
    }
}

/**
 * Atualiza status de admin de um usuário
 * @param {string} userId - ID do usuário
 * @param {boolean} isAdmin - Novo status admin
 * @returns {Promise<Object>}
 */
async function updateAdminStatus(userId, isAdmin) {
    try {
        await db.collection('users').doc(userId).update({
            isAdmin: isAdmin
        });
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// ========== ROTAS (ROUTES) ==========

/**
 * Busca todas as rotas ativas
 * @param {boolean} includeInactive - Incluir rotas inativas
 * @returns {Promise<Array>}
 */
async function getRoutes(includeInactive = false) {
    try {
        let query = db.collection('routes');

        if (!includeInactive) {
            query = query.where('active', '==', true);
        }

        const snapshot = await query.orderBy('number', 'asc').get();

        const routes = [];
        snapshot.forEach(doc => {
            routes.push({ id: doc.id, ...doc.data() });
        });

        return routes;
    } catch (error) {
        return [];
    }
}

/**
 * Busca rota por ID
 * @param {string} routeId - ID da rota
 * @returns {Promise<Object|null>}
 */
async function getRouteById(routeId) {
    try {
        const doc = await db.collection('routes').doc(routeId).get();

        if (doc.exists) {
            return { id: doc.id, ...doc.data() };
        }
        return null;
    } catch (error) {
        return null;
    }
}

/**
 * Busca rotas entre origem e destino
 * @param {string} originName - Nome da origem
 * @param {string} destinationName - Nome do destino
 * @returns {Promise<Array>}
 */
async function searchRoutes(originName, destinationName) {
    try {
        const allRoutes = await getRoutes();

        const originLower = originName.toLowerCase();
        const destLower = destinationName.toLowerCase();

        // Buscar rotas que contenham origem e destino no nome ou paradas
        const filtered = allRoutes.filter(route => {
            const routeName = (route.name || '').toLowerCase();
            const origin = (route.origin?.name || '').toLowerCase();
            const destination = (route.destination?.name || '').toLowerCase();

            const hasOrigin = routeName.includes(originLower) ||
                            origin.includes(originLower);
            const hasDestination = routeName.includes(destLower) ||
                                  destination.includes(destLower);

            return hasOrigin && hasDestination;
        });

        return filtered;
    } catch (error) {
        return [];
    }
}

/**
 * Cria nova rota (ADMIN)
 * @param {Object} routeData - Dados da rota
 * @returns {Promise<Object>}
 */
async function createRoute(routeData) {
    try {
        const route = {
            number: routeData.number,
            name: routeData.name,
            origin: routeData.origin,
            destination: routeData.destination,
            stops: routeData.stops || [],
            price: routeData.price || 4.50,
            duration: routeData.duration || '',
            distance: routeData.distance || '',
            frequency: routeData.frequency || '',
            operatingHours: routeData.operatingHours || { start: '05:00', end: '23:00' },
            path: routeData.path || [],
            active: routeData.active !== false,
            featured: routeData.featured || false,
            createdAt: getTimestamp(),
            updatedAt: getTimestamp()
        };

        const docRef = await db.collection('routes').add(route);

        return { success: true, routeId: docRef.id };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Atualiza rota existente (ADMIN)
 * @param {string} routeId - ID da rota
 * @param {Object} updates - Campos a atualizar
 * @returns {Promise<Object>}
 */
async function updateRoute(routeId, updates) {
    try {
        await db.collection('routes').doc(routeId).update({
            ...updates,
            updatedAt: getTimestamp()
        });

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Deleta/desativa rota (ADMIN)
 * @param {string} routeId - ID da rota
 * @param {boolean} hardDelete - Se true, deleta permanentemente
 * @returns {Promise<Object>}
 */
async function deleteRoute(routeId, hardDelete = false) {
    try {
        if (hardDelete) {
            await db.collection('routes').doc(routeId).delete();
        } else {
            await db.collection('routes').doc(routeId).update({
                active: false,
                updatedAt: getTimestamp()
            });
        }

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Observa mudanças nas rotas em tempo real
 * @param {Function} callback - Função chamada quando muda
 * @returns {Function} Função para cancelar observer
 */
function watchRoutes(callback) {
    return db.collection('routes')
        .where('active', '==', true)
        .orderBy('number', 'asc')
        .onSnapshot(snapshot => {
            const routes = [];
            snapshot.forEach(doc => {
                routes.push({ id: doc.id, ...doc.data() });
            });
            callback(routes);
        });
}

// ========== PARADAS (STOPS) ==========

/**
 * Busca todas as paradas
 * @param {boolean} includeInactive - Incluir paradas inativas
 * @returns {Promise<Array>}
 */
async function getStops(includeInactive = false) {
    try {
        let query = db.collection('stops');

        if (!includeInactive) {
            query = query.where('active', '==', true);
        }

        const snapshot = await query.orderBy('name', 'asc').get();

        const stops = [];
        snapshot.forEach(doc => {
            stops.push({ id: doc.id, ...doc.data() });
        });

        return stops;
    } catch (error) {
        return [];
    }
}

/**
 * Busca parada por ID
 * @param {string} stopId - ID da parada
 * @returns {Promise<Object|null>}
 */
async function getStopById(stopId) {
    try {
        const doc = await db.collection('stops').doc(stopId).get();

        if (doc.exists) {
            return { id: doc.id, ...doc.data() };
        }
        return null;
    } catch (error) {
        return null;
    }
}

/**
 * Busca paradas de uma rota específica
 * @param {string} routeNumber - Número da rota
 * @returns {Promise<Array>}
 */
async function getStopsByRoute(routeNumber) {
    try {
        const snapshot = await db.collection('stops')
            .where('routes', 'array-contains', routeNumber)
            .where('active', '==', true)
            .get();

        const stops = [];
        snapshot.forEach(doc => {
            stops.push({ id: doc.id, ...doc.data() });
        });

        return stops;
    } catch (error) {
        return [];
    }
}

/**
 * Busca paradas próximas a uma localização
 * @param {number} lat - Latitude
 * @param {number} lon - Longitude
 * @param {number} radiusKm - Raio de busca em km (padrão 2km)
 * @returns {Promise<Array>}
 */
async function getNearbyStops(lat, lon, radiusKm = 2) {
    try {
        // Firestore não tem query geoespacial nativo, então buscamos todas e filtramos
        const allStops = await getStops();

        // Função auxiliar para calcular distância (Haversine)
        const getDistance = (lat1, lon1, lat2, lon2) => {
            const R = 6371; // Raio da Terra em km
            const dLat = (lat2 - lat1) * Math.PI / 180;
            const dLon = (lon2 - lon1) * Math.PI / 180;
            const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
                     Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                     Math.sin(dLon/2) * Math.sin(dLon/2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
            return R * c;
        };

        // Filtrar por distância
        const nearby = allStops.filter(stop => {
            if (!stop.location) return false;
            const distance = getDistance(lat, lon, stop.location.lat, stop.location.lon);
            stop.distance = distance; // Adicionar distância ao objeto
            return distance <= radiusKm;
        });

        // Ordenar por distância
        nearby.sort((a, b) => a.distance - b.distance);

        return nearby;
    } catch (error) {
        return [];
    }
}

/**
 * Cria nova parada (ADMIN)
 * @param {Object} stopData - Dados da parada
 * @returns {Promise<Object>}
 */
async function createStop(stopData) {
    try {
        const stop = {
            name: stopData.name,
            shortName: stopData.shortName || stopData.name,
            location: stopData.location,
            address: stopData.address || '',
            routes: stopData.routes || [],
            facilities: stopData.facilities || {
                covered: false,
                bench: false,
                accessibility: false,
                lighting: false
            },
            active: stopData.active !== false,
            createdAt: getTimestamp(),
            updatedAt: getTimestamp()
        };

        const docRef = await db.collection('stops').add(stop);

        return { success: true, stopId: docRef.id };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Atualiza parada existente (ADMIN)
 * @param {string} stopId - ID da parada
 * @param {Object} updates - Campos a atualizar
 * @returns {Promise<Object>}
 */
async function updateStop(stopId, updates) {
    try {
        await db.collection('stops').doc(stopId).update({
            ...updates,
            updatedAt: getTimestamp()
        });

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Deleta/desativa parada (ADMIN)
 * @param {string} stopId - ID da parada
 * @param {boolean} hardDelete - Se true, deleta permanentemente
 * @returns {Promise<Object>}
 */
async function deleteStop(stopId, hardDelete = false) {
    try {
        if (hardDelete) {
            await db.collection('stops').doc(stopId).delete();
        } else {
            await db.collection('stops').doc(stopId).update({
                active: false,
                updatedAt: getTimestamp()
            });
        }

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// ========== NOTIFICAÇÕES FIRESTORE (melhorado) ==========

/**
 * Cria notificação no Firestore
 * @param {string} userId - ID do usuário
 * @param {Object} notificationData - Dados da notificação
 * @returns {Promise<Object>}
 */
async function createFirestoreNotification(userId, notificationData) {
    try {
        const notification = {
            userId: userId,
            title: notificationData.title,
            message: notificationData.message,
            type: notificationData.type || 'info',
            routeId: notificationData.routeId || null,
            stopId: notificationData.stopId || null,
            actionUrl: notificationData.actionUrl || null,
            read: false,
            readAt: null,
            priority: notificationData.priority || 'normal',
            persistent: notificationData.persistent || false,
            expiresAt: notificationData.expiresAt || null,
            createdAt: getTimestamp()
        };

        const docRef = await db.collection('notifications').add(notification);

        return { success: true, notificationId: docRef.id };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Busca notificações do usuário do Firestore
 * @param {string} userId - ID do usuário
 * @param {boolean} unreadOnly - Apenas não lidas
 * @param {number} limit - Limite de resultados
 * @returns {Promise<Array>}
 */
async function getFirestoreNotifications(userId, unreadOnly = false, limit = 50) {
    try {
        let query = db.collection('notifications')
            .where('userId', '==', userId)
            .orderBy('createdAt', 'desc');

        if (unreadOnly) {
            query = query.where('read', '==', false);
        }

        const snapshot = await query.limit(limit).get();

        const notifications = [];
        snapshot.forEach(doc => {
            notifications.push({ id: doc.id, ...doc.data() });
        });

        return notifications;
    } catch (error) {
        return [];
    }
}

/**
 * Marca notificação como lida no Firestore
 * @param {string} notificationId - ID da notificação
 * @returns {Promise<Object>}
 */
async function markFirestoreNotificationAsRead(notificationId) {
    try {
        await db.collection('notifications').doc(notificationId).update({
            read: true,
            readAt: getTimestamp()
        });

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Marca todas as notificações do usuário como lidas
 * @param {string} userId - ID do usuário
 * @returns {Promise<Object>}
 */
async function markAllNotificationsAsRead(userId) {
    try {
        const snapshot = await db.collection('notifications')
            .where('userId', '==', userId)
            .where('read', '==', false)
            .get();

        const batch = db.batch();
        snapshot.forEach(doc => {
            batch.update(doc.ref, {
                read: true,
                readAt: getTimestamp()
            });
        });

        await batch.commit();

        return { success: true, count: snapshot.size };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Deleta notificação do Firestore
 * @param {string} notificationId - ID da notificação
 * @returns {Promise<Object>}
 */
async function deleteFirestoreNotification(notificationId) {
    try {
        await db.collection('notifications').doc(notificationId).delete();

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Observa notificações do usuário em tempo real
 * @param {string} userId - ID do usuário
 * @param {Function} callback - Função chamada quando muda
 * @returns {Function} Função para cancelar observer
 */
function watchFirestoreNotifications(userId, callback) {
    return db.collection('notifications')
        .where('userId', '==', userId)
        .orderBy('createdAt', 'desc')
        .limit(50)
        .onSnapshot(snapshot => {
            const notifications = [];
            snapshot.forEach(doc => {
                notifications.push({ id: doc.id, ...doc.data() });
            });
            callback(notifications);
        });
}

// ========== CONFIGURAÇÕES DO SISTEMA ==========

/**
 * Busca configuração do sistema
 * @param {string} configType - Tipo de configuração (pricing, features, messages)
 * @returns {Promise<Object|null>}
 */
async function getConfig(configType) {
    try {
        const doc = await db.collection('config').doc(configType).get();

        if (doc.exists) {
            return doc.data();
        }
        return null;
    } catch (error) {
        return null;
    }
}

/**
 * Atualiza configuração do sistema (ADMIN)
 * @param {string} configType - Tipo de configuração
 * @param {Object} updates - Campos a atualizar
 * @returns {Promise<Object>}
 */
async function updateConfig(configType, updates) {
    try {
        await db.collection('config').doc(configType).set({
            ...updates,
            updatedAt: getTimestamp()
        }, { merge: true });

        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

/**
 * Observa configuração em tempo real
 * @param {string} configType - Tipo de configuração
 * @param {Function} callback - Função chamada quando muda
 * @returns {Function} Função para cancelar observer
 */
function watchConfig(configType, callback) {
    return db.collection('config').doc(configType)
        .onSnapshot(doc => {
            if (doc.exists) {
                callback(doc.data());
            }
        });
}

