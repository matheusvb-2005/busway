// DASHBOARD.JS (ADMIN) - INTEGRADO COM FIRESTORE
document.addEventListener('DOMContentLoaded', async function() {
    const sidebar = document.querySelector('.sidebar');
    const mainContent = document.querySelector('.main-content');
    const menuToggle = document.getElementById('menuToggle');
    const navItems = document.querySelectorAll('.nav-item');
    const sections = document.querySelectorAll('.content-section');
    const sectionTitle = document.getElementById('sectionTitle');
    const logoutBtn = document.getElementById('logoutBtn');
    const notification = document.getElementById('notification');

    const userNameElement = document.getElementById('userName');
    const userRoleElement = document.getElementById('userRole');
    const userInitialElement = document.getElementById('userInitial');

    const totalUsersElement = document.getElementById('totalUsers');
    const activeUsersElement = document.getElementById('activeUsers');
    const adminCountElement = document.getElementById('adminCount');
    const newTodayElement = document.getElementById('newToday');
    const usersTableBody = document.getElementById('usersTableBody');

    let currentUserId = null;
    let allUsers = [];
    let allTransactions = [];
    let allTrips = [];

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

    async function loadUserInfo() {
        const session = checkSession();

        if (session) {
            userNameElement.textContent = session.name;
            userRoleElement.textContent = session.isAdmin ? 'Admin' : 'Usuário';
            userInitialElement.textContent = session.name.charAt(0).toUpperCase();

            if (!session.isAdmin) {
                showNotification('Redirecionando para dashboard de usuário...', 'info');
                setTimeout(() => {
                    window.location.href = 'user-dashboard.html';
                }, 1000);
                return;
            }

            await updateStats();
        }
    }

    async function updateStats() {
        try {
            // Buscar estatísticas do Firestore
            const stats = await getStatistics();

            if (stats) {
                totalUsersElement.textContent = stats.totalUsers || 0;
                adminCountElement.textContent = stats.totalAdmins || 0;
                newTodayElement.textContent = stats.newUsersToday || 0;
                activeUsersElement.textContent = stats.activeUsers || 0;
            }

            // Buscar todos os usuários
            allUsers = await getAllUsers(100);
            updateUsersTable(allUsers);

            // Buscar atividades recentes
            await updateRecentActivities();

        } catch (error) {
            showNotification('Erro ao carregar dados', 'error');
        }
    }

    async function updateRecentActivities() {
        const activityList = document.getElementById('activityList');
        if (!activityList) return;

        try {
            // Coletar atividades de diferentes fontes
            const activities = [];

            // 1. Adicionar transações financeiras (apenas as mais recentes)
            const recentTransactions = await getRecentTransactionsForAdmin(20);
            recentTransactions.forEach(transaction => {
                activities.push({
                    type: transaction.type,
                    category: transaction.category || 'geral',
                    description: transaction.description || 'Transação',
                    amount: transaction.amount,
                    timestamp: transaction.timestamp?.toDate ? transaction.timestamp.toDate() : new Date(transaction.timestamp),
                    icon: transaction.type === 'income' ? '💰' : '💳',
                    color: transaction.type === 'income' ? 'success' : 'danger',
                    userId: transaction.userId
                });
            });

            // 2. Adicionar novos usuários
            const today = new Date();
            const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());

            allUsers.forEach(user => {
                const createdDate = user.createdAt?.toDate ? user.createdAt.toDate() : new Date(user.createdAt);
                if (createdDate >= todayStart) {
                    activities.push({
                        type: 'user',
                        category: 'cadastro',
                        description: `Novo usuário: ${user.name || 'Sem nome'}`,
                        timestamp: createdDate,
                        icon: '👤',
                        color: 'info'
                    });
                }
            });

            // 3. Adicionar viagens recentes
            const recentTrips = await getRecentTripsForAdmin(10);
            recentTrips.forEach(trip => {
                activities.push({
                    type: 'trip',
                    category: 'transporte',
                    description: `Viagem: ${trip.routeName || 'Linha ' + (trip.routeNumber || 'N/A')}`,
                    timestamp: trip.timestamp?.toDate ? trip.timestamp.toDate() : new Date(trip.timestamp),
                    icon: '🚌',
                    color: 'primary'
                });
            });

            // Ordenar por timestamp (mais recente primeiro)
            activities.sort((a, b) => b.timestamp - a.timestamp);

            // Limitar às 10 atividades mais recentes
            const recentActivities = activities.slice(0, 10);

            // Renderizar atividades
            if (recentActivities.length === 0) {
                activityList.innerHTML = '<p class="no-activity">Nenhuma atividade recente</p>';
            } else {
                activityList.innerHTML = recentActivities.map(activity => {
                    const time = formatTimeAgo(activity.timestamp);
                    const amountDisplay = activity.amount ?
                        `<span class="activity-amount ${activity.type}">${activity.type === 'income' ? '+' : '-'}R$ ${activity.amount.toFixed(2)}</span>` : '';

                    return `
                        <div class="activity-item ${activity.color}">
                            <div class="activity-icon">${activity.icon}</div>
                            <div class="activity-content">
                                <div class="activity-description">
                                    ${activity.description}
                                    ${amountDisplay}
                                </div>
                                <div class="activity-meta">
                                    <span class="activity-category">${activity.category}</span>
                                    <span class="activity-time">${time}</span>
                                </div>
                            </div>
                        </div>
                    `;
                }).join('');
            }

        } catch (error) {
            activityList.innerHTML = '<p class="no-activity">Erro ao carregar atividades</p>';
        }
    }

    // Funções auxiliares para buscar dados (usam firestore-service.js)
    async function getRecentTransactionsForAdmin(limit) {
        try {
            // Buscar do Firestore - todas as transações ordenadas por data
            const transactionsRef = db.collection('transactions')
                .orderBy('timestamp', 'desc')
                .limit(limit);

            const snapshot = await transactionsRef.get();
            const transactions = [];

            snapshot.forEach(doc => {
                transactions.push({
                    id: doc.id,
                    ...doc.data()
                });
            });

            return transactions;
        } catch (error) {
            return [];
        }
    }

    async function getRecentTripsForAdmin(limit) {
        try {
            // Buscar do Firestore - todas as viagens ordenadas por data
            const tripsRef = db.collection('trips')
                .orderBy('timestamp', 'desc')
                .limit(limit);

            const snapshot = await tripsRef.get();
            const trips = [];

            snapshot.forEach(doc => {
                trips.push({
                    id: doc.id,
                    ...doc.data()
                });
            });

            return trips;
        } catch (error) {
            return [];
        }
    }

    function formatTimeAgo(timestamp) {
        const now = new Date();
        const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
        const diff = Math.floor((now - date) / 1000); // diferença em segundos

        if (diff < 60) return 'Agora mesmo';
        if (diff < 3600) return `${Math.floor(diff / 60)} min atrás`;
        if (diff < 86400) return `${Math.floor(diff / 3600)}h atrás`;
        if (diff < 604800) return `${Math.floor(diff / 86400)} dias atrás`;

        return date.toLocaleDateString('pt-BR');
    }

    function updateUsersTable(users) {
        if (!usersTableBody) return;

        usersTableBody.innerHTML = '';

        users.forEach(user => {
            const row = document.createElement('tr');
            const createdDate = user.createdAt?.toDate ?
                user.createdAt.toDate().toLocaleDateString('pt-BR') :
                new Date(user.createdAt).toLocaleDateString('pt-BR');

            row.innerHTML = `
                <td>${user.name || 'Sem nome'}</td>
                <td>${user.email || 'Sem email'}</td>
                <td><span class="user-badge ${user.isAdmin ? 'admin' : 'user'}">${user.isAdmin ? 'Admin' : 'Usuário'}</span></td>
                <td>${createdDate}</td>
                <td>
                    <button class="btn-secondary" onclick="window.toggleAdminStatus('${user.id}', ${!user.isAdmin})">
                        ${user.isAdmin ? 'Remover Admin' : 'Tornar Admin'}
                    </button>
                </td>
            `;

            usersTableBody.appendChild(row);
        });
    }

    // Tornar função global para poder ser chamada de inline onclick
    window.toggleAdminStatus = async function(userId, makeAdmin) {
        try {
            const result = await updateAdminStatus(userId, makeAdmin);

            if (result.success) {
                showNotification(
                    makeAdmin ? 'Usuário promovido a Admin' : 'Privilégios de Admin removidos',
                    'success'
                );
                await updateStats(); // Recarregar tabela
            } else {
                showNotification('Erro ao atualizar status: ' + result.error, 'error');
            }
        } catch (error) {
            showNotification('Erro ao atualizar status do usuário', 'error');
        }
    };

    window.editUser = function(userId) {
        showNotification('Edição de usuários em desenvolvimento', 'info');
    };

    menuToggle?.addEventListener('click', () => {
        sidebar.classList.toggle('collapsed');
        mainContent.classList.toggle('expanded');
    });

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();

            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');

            const sectionId = item.dataset.section;
            sections.forEach(section => {
                section.classList.remove('active');
                if (section.id === sectionId + 'Section') {
                    section.classList.add('active');
                }
            });

            const titles = {
                overview: 'Visão Geral',
                users: 'Usuários',
                routes: 'Rotas',
                analytics: 'Análises',
                settings: 'Configurações'
            };

            sectionTitle.textContent = titles[sectionId] || 'Dashboard';

            if (window.innerWidth <= 768) {
                sidebar.classList.add('collapsed');
                mainContent.classList.add('expanded');
            }
        });
    });

    logoutBtn.addEventListener('click', () => {
        showNotification('Saindo...', 'info');
        sessionStorage.removeItem('buswaySession');
        firebase.auth().signOut();

        setTimeout(() => {
            window.location.href = 'index.html';
        }, 1000);
    });

    document.getElementById('addUserBtn')?.addEventListener('click', () => {
        showNotification('Adição de usuários em desenvolvimento', 'info');
    });

    document.getElementById('darkMode')?.addEventListener('change', function() {
        if (this.checked) {
            document.body.classList.add('dark-mode');
            showNotification('Modo escuro ativado', 'success');
        } else {
            document.body.classList.remove('dark-mode');
            showNotification('Modo claro ativado', 'success');
        }
    });

    document.getElementById('notifications')?.addEventListener('change', function() {
        if (this.checked) {
            showNotification('Notificações ativadas', 'success');
        } else {
            showNotification('Notificações desativadas', 'info');
        }
    });

    document.querySelectorAll('.btn-secondary').forEach(btn => {
        if (!btn.onclick) {
            btn.addEventListener('click', function() {
                showNotification(`${this.textContent} - Em desenvolvimento`, 'info');
            });
        }
    });

    await loadUserInfo();

    setInterval(() => {
        checkSession();
    }, 60000);

});
