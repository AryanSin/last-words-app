"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shouldTriggerMessage = void 0;
const MS_PER_DAY = 1000 * 60 * 60 * 24;
const shouldTriggerMessage = (message, user) => {
    const triggerAfterDays = message.triggerAfterDays ?? user.defaultTriggerAfterDays;
    if (!triggerAfterDays || triggerAfterDays <= 0)
        return false;
    const lastLoginMs = new Date(user.lastLoginAt).getTime();
    if (Number.isNaN(lastLoginMs))
        return false;
    return Date.now() - lastLoginMs >= triggerAfterDays * MS_PER_DAY;
};
exports.shouldTriggerMessage = shouldTriggerMessage;
