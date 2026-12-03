import { afterEach, describe, expect, it, vi } from "vitest";
import prisma from "../../src/config/prisma";
import { pushNotificationService } from "../../src/services/pushNotificationService";

describe("pushNotificationService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends Expo tokens with high priority & channelId and prunes DeviceNotRegistered tokens", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [
            { status: "ok", id: "ticket-1" },
            {
              status: "error",
              message: "Token is not registered",
              details: { error: "DeviceNotRegistered" },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const deleteManySpy = vi
      .spyOn(prisma.deviceToken, "deleteMany")
      .mockResolvedValue({ count: 1 } as any);

    const results = await pushNotificationService.sendPushNotification(
      ["ExponentPushToken[valid-1]", "ExponentPushToken[dead-2]"],
      {
        title: "Test Reminder",
        body: "Please check in",
        data: { type: "HEARTBEAT_REMINDER" },
      },
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const body = JSON.parse((fetchSpy.mock.calls[0]?.[1] as RequestInit).body as string);
    expect(body[0]).toMatchObject({
      to: "ExponentPushToken[valid-1]",
      channelId: "inactivity-reminders",
      priority: "high",
      sound: "default",
    });

    expect(results).toEqual([
      { token: "ExponentPushToken[valid-1]", status: "ok" },
      {
        token: "ExponentPushToken[dead-2]",
        status: "error",
        message: "Token is not registered",
      },
    ]);

    expect(deleteManySpy).toHaveBeenCalledWith({
      where: { token: { in: ["ExponentPushToken[dead-2]"] } },
    });
  });

  it("returns error statuses instead of empty array when Expo API returns HTTP failure", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ errors: [{ message: "Invalid payload" }] }), {
        status: 400,
      }),
    );

    const results = await pushNotificationService.sendPushNotification(
      ["ExponentPushToken[valid-1]"],
      {
        title: "Test",
        body: "Body",
      },
    );

    expect(results).toEqual([
      {
        token: "ExponentPushToken[valid-1]",
        status: "error",
        message: "Invalid payload",
      },
    ]);
  });
});
