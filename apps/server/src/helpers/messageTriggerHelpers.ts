import { minimalMessageWithUser } from "../interfaces/messageInterfaces";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export const shouldTriggerMessage = (
  message: Pick<minimalMessageWithUser, "triggerAfterDays">,
  user: {
    lastLoginAt: Date | string;
    defaultTriggerAfterDays?: number | null;
  },
) => {
  const triggerAfterDays =
    message.triggerAfterDays ?? user.defaultTriggerAfterDays;

  if (!triggerAfterDays || triggerAfterDays <= 0) return false;

  const lastLoginMs = new Date(user.lastLoginAt).getTime();
  if (Number.isNaN(lastLoginMs)) return false;

  return Date.now() - lastLoginMs >= triggerAfterDays * MS_PER_DAY;
};
