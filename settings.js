// SETTINGS.JS - INTEGRADO COM FIRESTORE
document.addEventListener('DOMContentLoaded', async function() {
    const userNameElement = document.getElementById('userName');
    const logoutBtn = document.getElementById('logoutBtn');
    const notification = document.getElementById('notification');
    const passwordModal = document.getElementById('passwordModal');
    const changePasswordBtn = document.getElementById('changePasswordBtn');
    const closePasswordModal = document.getElementById('closePasswordModal');
    const cancelPasswordBtn = document.getElementById('cancelPasswordBtn');
    const submitPasswordBtn = document.getElementById('submitPasswordBtn');
    const saveSettingsBtn = document.getElementById('saveSettingsBtn');
    const autoRechargeCheckbox = document.getElementById('autoRecharge');
    const autoRechargeConfig = document.getElementById('autoRechargeConfig');
    const autoRechargeAmount = document.getElementById('autoRechargeAmount');

    let currentUserId = null;
    let currentUser = null;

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

        if (sessionData.isAdmin) {
            showNotification('Redirecionando para painel administrativo...', 'info');
            setTimeout(() => {
                window.location.href = 'dashboard.html';
            }, 1000);
            return null;
        }

        return sessionData;
    }

    async function loadUserInfo() {
        const session = checkSession();

        if (session) {
            userNameElement.textContent = session.name;
            document.getElementById('userEmail').textContent = session.email || 'Email não disponível';

            // Obter usuário Firebase atual
            currentUser = firebase.auth().currentUser;
        }
    }

    async function loadSettings() {
        if (!currentUserId) return;

        try {
            // Carregar preferências do Firestore
            const preferences = await getUserPreferences(currentUserId);

            if (preferences) {
                // Notificações
                const notif = preferences.notifications || {};
                document.getElementById('notifSystem').checked = notif.system !== false;
                document.getElementById('notifTransport').checked = notif.transport !== false;
                document.getElementById('notifFinancial').checked = notif.financial !== false;
                document.getElementById('notifPromotions').checked = notif.promotions === true;
                document.getElementById('notifFavoriteRoutes').checked = notif.favoriteRoutes !== false;
                document.getElementById('notifBrowser').checked = notif.browser === true;

                // Tema e idioma
                document.getElementById('themeSelect').value = preferences.theme || 'light';
                document.getElementById('languageSelect').value = preferences.language || 'pt-BR';

                // Recarga automática
                if (preferences.autoRecharge) {
                    document.getElementById('autoRecharge').checked = preferences.autoRecharge.enabled || false;
                    if (preferences.autoRecharge.enabled) {
                        autoRechargeConfig.style.display = 'flex';
                        autoRechargeAmount.style.display = 'flex';
                    }
                    document.getElementById('rechargeThreshold').value = preferences.autoRecharge.threshold || 10;
                    document.getElementById('rechargeAmount').value = preferences.autoRecharge.amount || 50;
                }

                // Privacidade
                const privacy = preferences.privacy || {};
                document.getElementById('shareLocation').checked = privacy.location !== false;
                document.getElementById('shareAnalytics').checked = privacy.analytics === true;
            }

        } catch (error) {
            showNotification('Erro ao carregar configurações', 'error');
        }
    }

    async function saveSettings() {
        if (!currentUserId) {
            showNotification('Usuário não identificado', 'error');
            return;
        }

        try {
            // Coletar todas as configurações
            const notifSettings = {
                system: document.getElementById('notifSystem').checked,
                transport: document.getElementById('notifTransport').checked,
                financial: document.getElementById('notifFinancial').checked,
                promotions: document.getElementById('notifPromotions').checked,
                favoriteRoutes: document.getElementById('notifFavoriteRoutes').checked,
                browser: document.getElementById('notifBrowser').checked
            };

            const autoRechargeSettings = {
                enabled: document.getElementById('autoRecharge').checked,
                threshold: parseFloat(document.getElementById('rechargeThreshold').value) || 10,
                amount: parseFloat(document.getElementById('rechargeAmount').value) || 50
            };

            const privacySettings = {
                location: document.getElementById('shareLocation').checked,
                analytics: document.getElementById('shareAnalytics').checked
            };

            const theme = document.getElementById('themeSelect').value;
            const language = document.getElementById('languageSelect').value;

            // Salvar no Firestore
            const preferences = {
                theme: theme,
                language: language,
                notifications: notifSettings,
                autoRecharge: autoRechargeSettings,
                privacy: privacySettings,
                updatedAt: new Date()
            };

            await updateUserPreferences(currentUserId, preferences);

            // Solicitar permissão de notificações do navegador se ativado
            if (notifSettings.browser && 'Notification' in window && Notification.permission === 'default') {
                Notification.requestPermission().then(permission => {
                    if (permission === 'granted') {
                        showNotification('Permissão de notificações concedida!', 'success');
                    }
                });
            }

            showNotification('Configurações salvas com sucesso!', 'success');

            // Aplicar tema se mudou
            applyTheme(theme);

        } catch (error) {
            showNotification('Erro ao salvar configurações', 'error');
        }
    }

    function applyTheme(theme) {
        if (theme === 'dark') {
            document.body.classList.add('dark-theme');
        } else if (theme === 'auto') {
            // Detectar preferência do sistema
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

    // Aplicar tema ao carregar
    async function initTheme() {
        if (!currentUserId) return;

        try {
            const preferences = await getUserPreferences(currentUserId);
            const theme = preferences?.theme || 'light';
            applyTheme(theme);

            // Se for automático, ouvir mudanças na preferência do sistema
            if (theme === 'auto') {
                window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
                    applyTheme('auto');
                });
            }
        } catch (error) {
            applyTheme('light');
        }
    }

    async function changePassword() {
        const currentPassword = document.getElementById('currentPassword').value;
        const newPassword = document.getElementById('newPassword').value;
        const confirmPassword = document.getElementById('confirmPassword').value;

        // Validações
        if (!currentPassword || !newPassword || !confirmPassword) {
            showNotification('Por favor, preencha todos os campos', 'error');
            return;
        }

        if (newPassword.length < 6) {
            showNotification('A nova senha deve ter pelo menos 6 caracteres', 'error');
            return;
        }

        if (newPassword !== confirmPassword) {
            showNotification('As senhas não coincidem', 'error');
            return;
        }

        // Usar Firebase Auth para alterar senha
        if (!currentUser) {
            showNotification('Usuário não autenticado', 'error');
            return;
        }

        try {
            // Re-autenticar o usuário com a senha atual
            const credential = firebase.auth.EmailAuthProvider.credential(
                currentUser.email,
                currentPassword
            );

            await currentUser.reauthenticateWithCredential(credential);

            // Alterar para a nova senha
            await currentUser.updatePassword(newPassword);

            // Limpar campos
            document.getElementById('currentPassword').value = '';
            document.getElementById('newPassword').value = '';
            document.getElementById('confirmPassword').value = '';

            // Fechar modal
            passwordModal.classList.remove('show');
            passwordModal.style.display = 'none';

            showNotification('Senha alterada com sucesso!', 'success');
        } catch (error) {

            if (error.code === 'auth/wrong-password') {
                showNotification('Senha atual incorreta', 'error');
            } else if (error.code === 'auth/weak-password') {
                showNotification('Senha muito fraca', 'error');
            } else if (error.code === 'auth/requires-recent-login') {
                showNotification('Por favor, faça login novamente e tente alterar a senha', 'error');
            } else {
                showNotification('Erro ao alterar senha: ' + error.message, 'error');
            }
        }
    }

    // Event Listeners
    logoutBtn.addEventListener('click', () => {
        showNotification('Saindo...', 'info');
        sessionStorage.removeItem('buswaySession');
        firebase.auth().signOut();

        setTimeout(() => {
            window.location.href = 'index.html';
        }, 1000);
    });

    changePasswordBtn.addEventListener('click', () => {
        // Verificar se o usuário fez login com email/senha
        if (currentUser && currentUser.providerData[0].providerId === 'google.com') {
            showNotification('Usuários que fizeram login com Google não podem alterar a senha aqui. Use as configurações do Google.', 'info');
            return;
        }

        passwordModal.classList.add('show');
        passwordModal.style.display = 'flex';
    });

    closePasswordModal.addEventListener('click', () => {
        passwordModal.classList.remove('show');
        passwordModal.style.display = 'none';
    });

    cancelPasswordBtn.addEventListener('click', () => {
        passwordModal.classList.remove('show');
        passwordModal.style.display = 'none';
        document.getElementById('currentPassword').value = '';
        document.getElementById('newPassword').value = '';
        document.getElementById('confirmPassword').value = '';
    });

    submitPasswordBtn.addEventListener('click', changePassword);

    // Fechar modal ao clicar fora
    passwordModal.addEventListener('click', (e) => {
        if (e.target === passwordModal) {
            passwordModal.classList.remove('show');
            passwordModal.style.display = 'none';
        }
    });

    saveSettingsBtn.addEventListener('click', saveSettings);

    // Mostrar/ocultar configurações de recarga automática
    autoRechargeCheckbox.addEventListener('change', () => {
        if (autoRechargeCheckbox.checked) {
            autoRechargeConfig.style.display = 'flex';
            autoRechargeAmount.style.display = 'flex';
        } else {
            autoRechargeConfig.style.display = 'none';
            autoRechargeAmount.style.display = 'none';
        }
    });

    // Inicialização
    await loadUserInfo();
    await loadSettings();
    await initTheme();

    // Verificar sessão periodicamente
    setInterval(() => {
        checkSession();
    }, 60000);

});
