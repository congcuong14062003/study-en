declare module "web-push" {
  export function sendNotification(
    subscription: { endpoint: string; keys: { auth: string; p256dh: string } },
    payload: string,
    options: { TTL: number; timeout: number; vapidDetails: { subject: string; publicKey: string; privateKey: string } },
  ): Promise<unknown>;
}
