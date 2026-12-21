import webpush from 'web-push';
import { config } from '../config.js';
import { BallRecord } from '../cricket/types.js';
import { MatchRepository } from '../db/repository.js';

export class PushService {
  public readonly publicKey: string;
  private enabled = false;

  constructor(private readonly repo: MatchRepository) {
    let pub = config.vapidPublicKey;
    let priv = config.vapidPrivateKey;
    if (!pub || !priv) {
      const generated = webpush.generateVAPIDKeys();
      pub = generated.publicKey;
      priv = generated.privateKey;
    }
    this.publicKey = pub;
    try {
      webpush.setVapidDetails(config.vapidSubject, pub, priv);
      this.enabled = true;
    } catch (err) {
      console.warn('[push] VAPID setup failed:', (err as Error).message);
    }
  }

  async notifyWicket(matchId: string, ball: BallRecord, scoreText: string): Promise<void> {
    if (!this.enabled || !ball.isWicket) return;
    const subs = await this.repo.getPushSubscriptions(matchId);
    if (subs.length === 0) return;

    const payload = JSON.stringify({
      title: `WICKET! ${ball.dismissedPlayer || ball.batter} OUT`,
      body: `${ball.wicketType.toUpperCase()} by ${ball.bowler} · ${scoreText}`,
      matchId,
      seq: ball.seq,
    });

    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: sub.keys as { p256dh: string; auth: string } },
            payload
          );
        } catch (err: unknown) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await this.repo.deletePushSubscription(sub.endpoint);
          }
        }
      })
    );
  }
}
