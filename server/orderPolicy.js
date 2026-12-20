export const OTP_MAX_ATTEMPTS = 5;
export const OTP_COOLDOWN_MS = 15 * 60 * 1000;
export const CANCELLABLE_STATUSES = ['Pending', 'Assigned', 'Accepted'];

export function canCancelBeforePickup(status) {
  return CANCELLABLE_STATUSES.includes(status);
}

export function isFullCodCollection(amount, total) {
  return (
    Number.isFinite(Number(amount)) &&
    Number.isFinite(Number(total)) &&
    Number(amount) === Number(total)
  );
}

export function otpLockUntil(attempts, now = Date.now()) {
  return attempts >= OTP_MAX_ATTEMPTS ? new Date(now + OTP_COOLDOWN_MS) : null;
}

export function outstandingCash(orders) {
  return orders.reduce((total, order) => {
    const collected = Number(order.amountCollected ?? 0);
    const remitted = Number(order.amountRemitted ?? 0);
    return total + Math.max(0, collected - remitted);
  }, 0);
}
