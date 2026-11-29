import type express from 'express';
import { DuelRateWindow } from './duelSecurity';

export function mountLocalDuelHttp(
  app: express.Express,
  requireUser: (req: express.Request, res: express.Response) => Promise<{ id: string } | null>,
  query: (text: string, params: unknown[]) => Promise<Record<string, any>[]>,
) {
  const rates = new DuelRateWindow();
  const readUser = async (req: express.Request, res: express.Response) => {
    if (!rates.allow(`ip:${req.socket.remoteAddress || 'unknown'}`, 240)) {
      res.set('Retry-After', '60').status(429).json({ error: 'Terlalu banyak permintaan' });
      return null;
    }
    const user = await requireUser(req, res);
    if (user && !rates.allow(`user:${user.id}`, 120)) {
      res.set('Retry-After', '60').status(429).json({ error: 'Terlalu banyak permintaan' });
      return null;
    }
    return user;
  };
  app.all('/api/world3d/presence', async (req, res) => {
    try {
      if (!await readUser(req, res)) return;
      // Local Express cannot host the shared Durable Object presence service.
      return res.status(503).json({ error: 'Mode online belum tersedia di server ini. Peta tetap dapat digunakan dalam mode solo.' });
    } catch {
      return res.status(503).json({ error: 'Presence online belum tersedia.' });
    }
  });
  app.get('/api/duel/live-matches', async (req, res) => {
    try {
      const user = await readUser(req, res);
      if (!user) return;
      const rows = await query(
        `select le.id, le.event_type, le.created_at
           from learning_events le join children c on c.id=le.child_id
          where le.user_id=$1 and c.user_id=$1 and le.status='verified'
            and le.created_at >= now() - interval '30 days'
          order by le.created_at desc limit 15`, [user.id]
      );
      return res.json({ success: true, matches: rows.map((row) => ({
        id: row.id, player1Name: 'Aktivitas Santri', player1Avatar: '🌟', player1School: 'Cahaya Tahfiz',
        player2Name: null, player2Avatar: null, player2School: null, winnerName: null,
        scoreDisplay: row.event_type, category: row.event_type,
        timeAgoText: new Date(row.created_at).toLocaleString('id-ID'), timestamp: new Date(row.created_at).getTime(),
      })) });
    } catch {
      return res.status(500).json({ error: 'Gagal membaca aktivitas' });
    }
  });
}
