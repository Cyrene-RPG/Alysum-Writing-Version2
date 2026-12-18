async function authWithDeadline(request, milliseconds) {
    let timer;
    try {
        return await Promise.race([request, new Promise((_, reject) => {
            timer = setTimeout(() => reject(sessionError('Your sign-in check timed out. Your pending writing has been retained; retry when connected.', 'SAVE_AUTH_REQUIRED')), milliseconds);
        })]);
    } finally { clearTimeout(timer); }
}

function sessionError(message, code) {
    return Object.assign(new Error(message), { code });
}

function verify(session, userId) {
    if (!session?.user?.id) throw sessionError('Sign in again to resume online saving. Your pending writing has been retained on this device.', 'SAVE_AUTH_REQUIRED');
    if (String(session.user.id) !== String(userId)) throw sessionError('The signed-in account changed. Return to the account that opened this book before saving. Your pending writing has been retained.', 'SAVE_ACCOUNT_CHANGED');
    return session;
}

async function refresh(auth, userId, timeout) {
    const result = await authWithDeadline(auth.refreshSession(), timeout);
    if (result.error) throw sessionError('Your sign-in could not be refreshed. Sign in again to resume online saving. Your pending writing has been retained.', 'SAVE_AUTH_REQUIRED');
    return verify(result.data?.session, userId);
}

// Retry only a definitive transaction rejection, never an uncertain write.
export async function saveWithSession(supabase, userId, write, { authTimeoutMs = 8000 } = {}) {
    const auth = supabase.auth;
    let refreshed = false;
    if (auth?.getSession) {
        const result = await authWithDeadline(auth.getSession(), authTimeoutMs);
        if (result.error) throw sessionError('Your sign-in could not be checked. Your pending writing has been retained.', 'SAVE_AUTH_REQUIRED');
        const session = verify(result.data?.session, userId);
        if (session.expires_at && session.expires_at * 1000 <= Date.now() + 30000) {
            if (!auth.refreshSession) throw sessionError('Sign in again to resume online saving. Your pending writing has been retained.', 'SAVE_AUTH_REQUIRED');
            await refresh(auth, userId, authTimeoutMs);
            refreshed = true;
        }
    }
    let result = await write();
    const rejected = error => error && (error.code === '42501' || error.code === 'PGRST301' || error.code === 'PGRST303' || error.status === 401);
    if (rejected(result?.error) && !refreshed && auth?.getSession && auth?.refreshSession) {
        await refresh(auth, userId, authTimeoutMs);
        result = await write();
    }
    return result;
}
