/**
 * Notificações do navegador (Chrome) quando o total de pendências do usuário sobe.
 * Fase 1: só com aba do FGP aberta; polling leve + permissão Notification API.
 */

const FGP_PENDENCIAS_BROWSER_NOTIF_POLL_MS = 3 * 60 * 1000;
const FGP_PENDENCIAS_BROWSER_NOTIF_DECLINED_KEY = 'fgp_pendencias_browser_notif_declined';
const FGP_PENDENCIAS_BROWSER_NOTIF_ASKED_KEY = 'fgp_pendencias_browser_notif_asked';
const FGP_PENDENCIAS_NOTIF_TAG = 'fgp-pendencias-new';

let pendenciasBrowserNotifWatcherStarted = false;
let pendenciasBrowserNotifPollTimer = null;
let pendenciasBrowserNotifPollInFlight = false;
let pendenciasBrowserNotifBaselineReady = false;
let pendenciasBrowserNotifLastTotal = 0;
let pendenciasBrowserNotifPermissionPromptTimer = null;

function isBrowserPendenciasNotificationSupported() {
    return typeof window !== 'undefined' && 'Notification' in window;
}

function canUsePendenciasBrowserNotifications() {
    if (!isBrowserPendenciasNotificationSupported()) {
        return false;
    }
    if (typeof currentUser === 'undefined' || !currentUser?.id) {
        return false;
    }
    if (typeof canAccessPendencias === 'function' && !canAccessPendencias()) {
        return false;
    }
    return Notification.permission === 'granted';
}

function resetPendenciasBrowserNotificationBaseline() {
    pendenciasBrowserNotifBaselineReady = false;
    pendenciasBrowserNotifLastTotal = 0;
}

function getPendenciasBrowserNotificationIconUrl() {
    const origin = window.location?.origin || '';
    if (!origin) return undefined;
    return `${origin}/images/fgp_logo.png`;
}

function showPendenciasBrowserNotification(previousTotal, newTotal) {
    if (!canUsePendenciasBrowserNotifications()) {
        return;
    }

    const prev = Number(previousTotal);
    const next = Number(newTotal);
    if (!Number.isFinite(next) || next <= 0) {
        return;
    }
    if (!Number.isFinite(prev) || next <= prev) {
        return;
    }

    const delta = next - prev;
    const body = delta === 1
        ? 'Há 1 nova pendência para você.'
        : `Há ${delta} novas pendências (${next} no total).`;

    try {
        const notification = new Notification('FGP - Pendências', {
            body,
            icon: getPendenciasBrowserNotificationIconUrl(),
            tag: FGP_PENDENCIAS_NOTIF_TAG,
            renotify: true
        });

        notification.onclick = () => {
            try {
                window.focus();
            } catch (_ignored) {}
            if (typeof showPendencias === 'function') {
                showPendencias();
            }
            notification.close();
        };
    } catch (error) {
        console.warn('showPendenciasBrowserNotification:', error);
    }
}

function handlePendenciasUserTotalCountForBrowserNotification(total) {
    if (!canUsePendenciasBrowserNotifications()) {
        return;
    }

    const count = Number(total);
    if (!Number.isFinite(count) || count < 0) {
        return;
    }

    if (!pendenciasBrowserNotifBaselineReady) {
        pendenciasBrowserNotifBaselineReady = true;
        pendenciasBrowserNotifLastTotal = count;
        return;
    }

    if (count > pendenciasBrowserNotifLastTotal) {
        showPendenciasBrowserNotification(pendenciasBrowserNotifLastTotal, count);
    }

    pendenciasBrowserNotifLastTotal = count;
}

async function requestPendenciasBrowserNotificationPermission() {
    if (!isBrowserPendenciasNotificationSupported()) {
        return Notification?.permission || 'denied';
    }
    if (Notification.permission !== 'default') {
        return Notification.permission;
    }
    try {
        return await Notification.requestPermission();
    } catch (error) {
        console.warn('requestPendenciasBrowserNotificationPermission:', error);
        return Notification.permission;
    }
}

function markPendenciasBrowserNotificationPromptAnswered(declined) {
    try {
        localStorage.setItem(FGP_PENDENCIAS_BROWSER_NOTIF_ASKED_KEY, '1');
        if (declined) {
            localStorage.setItem(FGP_PENDENCIAS_BROWSER_NOTIF_DECLINED_KEY, '1');
        } else {
            localStorage.removeItem(FGP_PENDENCIAS_BROWSER_NOTIF_DECLINED_KEY);
        }
    } catch (_ignored) {}
}

function shouldOfferPendenciasBrowserNotificationPrompt() {
    if (!isBrowserPendenciasNotificationSupported()) {
        return false;
    }
    if (Notification.permission !== 'default') {
        return false;
    }
    if (typeof canAccessPendencias !== 'function' || !canAccessPendencias()) {
        return false;
    }
    try {
        if (localStorage.getItem(FGP_PENDENCIAS_BROWSER_NOTIF_DECLINED_KEY) === '1') {
            return false;
        }
        if (localStorage.getItem(FGP_PENDENCIAS_BROWSER_NOTIF_ASKED_KEY) === '1') {
            return false;
        }
    } catch (_ignored) {
        return false;
    }
    return true;
}

async function runPendenciasBrowserNotificationPoll() {
    if (!canUsePendenciasBrowserNotifications()) {
        return;
    }
    if (document.visibilityState !== 'visible') {
        return;
    }
    if (pendenciasBrowserNotifPollInFlight) {
        return;
    }
    if (typeof refreshAppDocumentTitlePendenciasCount !== 'function') {
        return;
    }

    pendenciasBrowserNotifPollInFlight = true;
    try {
        await refreshAppDocumentTitlePendenciasCount();
    } finally {
        pendenciasBrowserNotifPollInFlight = false;
    }
}

function schedulePendenciasBrowserNotificationPermissionPrompt() {
    if (!shouldOfferPendenciasBrowserNotificationPrompt()) {
        return;
    }
    if (pendenciasBrowserNotifPermissionPromptTimer) {
        clearTimeout(pendenciasBrowserNotifPermissionPromptTimer);
    }

    pendenciasBrowserNotifPermissionPromptTimer = window.setTimeout(() => {
        pendenciasBrowserNotifPermissionPromptTimer = null;
        void offerPendenciasBrowserNotificationPermission();
    }, 2500);
}

async function offerPendenciasBrowserNotificationPermission() {
    if (!shouldOfferPendenciasBrowserNotificationPrompt()) {
        return;
    }
    if (typeof confirmAppDialog !== 'function') {
        return;
    }

    const accepted = await confirmAppDialog(
        'Quer receber avisos do Chrome quando surgirem novas pendências para você? '
        + '(Funciona com o FGP aberto no navegador.)',
        {
            title: 'Notificações de pendências',
            confirmLabel: 'Ativar',
            cancelLabel: 'Agora não'
        }
    );

    markPendenciasBrowserNotificationPromptAnswered(!accepted);

    if (!accepted) {
        return;
    }

    const permission = await requestPendenciasBrowserNotificationPermission();
    if (permission === 'granted') {
        resetPendenciasBrowserNotificationBaseline();
        ensurePendenciasBrowserNotificationPollInterval();
        if (typeof scheduleAppDocumentTitlePendenciasCountRefresh === 'function') {
            scheduleAppDocumentTitlePendenciasCountRefresh(0);
        }
        return;
    }

    if (permission === 'denied') {
        markPendenciasBrowserNotificationPromptAnswered(true);
    }
}

function onPendenciasBrowserNotificationVisibilityChange() {
    if (document.visibilityState !== 'visible') {
        return;
    }
    void runPendenciasBrowserNotificationPoll();
}

function ensurePendenciasBrowserNotificationPollInterval() {
    if (!canUsePendenciasBrowserNotifications()) {
        return;
    }
    if (pendenciasBrowserNotifPollTimer) {
        return;
    }
    pendenciasBrowserNotifPollTimer = window.setInterval(() => {
        void runPendenciasBrowserNotificationPoll();
    }, FGP_PENDENCIAS_BROWSER_NOTIF_POLL_MS);
}

function startPendenciasBrowserNotificationWatcher() {
    if (!pendenciasBrowserNotifWatcherStarted) {
        pendenciasBrowserNotifWatcherStarted = true;
        document.addEventListener('visibilitychange', onPendenciasBrowserNotificationVisibilityChange);
    }

    if (canUsePendenciasBrowserNotifications()) {
        ensurePendenciasBrowserNotificationPollInterval();
        void runPendenciasBrowserNotificationPoll();
        return;
    }

    schedulePendenciasBrowserNotificationPermissionPrompt();
}

function stopPendenciasBrowserNotificationWatcher() {
    if (pendenciasBrowserNotifPermissionPromptTimer) {
        clearTimeout(pendenciasBrowserNotifPermissionPromptTimer);
        pendenciasBrowserNotifPermissionPromptTimer = null;
    }
    if (pendenciasBrowserNotifPollTimer) {
        clearInterval(pendenciasBrowserNotifPollTimer);
        pendenciasBrowserNotifPollTimer = null;
    }
    document.removeEventListener('visibilitychange', onPendenciasBrowserNotificationVisibilityChange);
    pendenciasBrowserNotifWatcherStarted = false;
    resetPendenciasBrowserNotificationBaseline();
}

window.handlePendenciasUserTotalCountForBrowserNotification = handlePendenciasUserTotalCountForBrowserNotification;
window.resetPendenciasBrowserNotificationBaseline = resetPendenciasBrowserNotificationBaseline;
window.startPendenciasBrowserNotificationWatcher = startPendenciasBrowserNotificationWatcher;
window.stopPendenciasBrowserNotificationWatcher = stopPendenciasBrowserNotificationWatcher;