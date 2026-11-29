import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { DUEL_QUESTIONS_CATALOG } from '../data/duelQuestionsData';
import { DuelSocketGate, DuelRateWindow, duelMembership, publicDuelQuestion, type DuelIdentity } from './duelSecurity';

// --- WebSocket Duel Server Implementation ---
interface DuelPlayerSession {
  ws: WebSocket | null;
  id: string;
  name: string;
  avatar: string;
  schoolName?: string;
  isHost: boolean;
  isReady: boolean;
  hp: number;
  score: number;
  comboStreak: number;
  isBot?: boolean;
  hasAnsweredCurrentRound?: boolean;
}

export interface DuelLiveRoom {
  roomCode: string;
  category: string;
  status: 'waiting' | 'countdown' | 'in_game' | 'round_result' | 'game_over';
  host: DuelPlayerSession;
  guest?: DuelPlayerSession;
  currentRound: number;
  totalRounds: number;
  questions: any[];
  botTimer?: any;
  createdTime: number;
}


/** Express-only transport. Cloudflare worker.ts does not host /ws/duel;
 * shared/global Worker matchmaking requires a separate server-owned service.
 */
export function attachDuelServer(server: Server, options: {
  authenticate: (token: string, childId: string) => Promise<DuelIdentity | null>;
  production: boolean;
  bots?: Array<{ name: string; avatar: string; school: string; baseSpeed: number }>;
  onMatch?: (room: DuelLiveRoom, winner: any) => void;
}) {
  const NATURAL_USER_BOTS = options.bots || [];
  const recordMatchToLiveFeed = options.onMatch || (() => {});
  const activeRooms = new Map<string, DuelLiveRoom>();
  const clientRoomMap = new Map<WebSocket, string>();

  function broadcastRoom(room: DuelLiveRoom, type: string, payload: any) {
    const msg = JSON.stringify({ type, payload });
    if (room.host.ws && room.host.ws.readyState === WebSocket.OPEN) {
      room.host.ws.send(msg);
    }
    if (room.guest?.ws && room.guest.ws.readyState === WebSocket.OPEN) {
      room.guest.ws.send(msg);
    }
  }

  function getSafeRoomSnapshot(room: DuelLiveRoom) {
    return {
      roomCode: room.roomCode,
      category: room.category,
      status: room.status,
      currentRound: room.currentRound,
      totalRounds: room.totalRounds,
      host: {
        id: room.host.id,
        name: room.host.name,
        avatar: room.host.avatar,
        schoolName: room.host.schoolName,
        isHost: true,
        isReady: room.host.isReady,
        hp: room.host.hp,
        score: room.host.score,
        comboStreak: room.host.comboStreak,
        isBot: !!room.host.isBot,
      },
      guest: room.guest
        ? {
            id: room.guest.id,
            name: room.guest.name,
            avatar: room.guest.avatar,
            schoolName: room.guest.schoolName,
            isHost: false,
            isReady: room.guest.isReady,
            hp: room.guest.hp,
            score: room.guest.score,
            comboStreak: room.guest.comboStreak,
            isBot: !!room.guest.isBot,
          }
        : undefined,
      currentQuestion:
        room.status === 'in_game' || room.status === 'round_result'
          ? publicDuelQuestion(room.questions[room.currentRound % room.questions.length])
          : undefined,
    };
  }

  const wss = new WebSocketServer({ server, path: '/ws/duel', maxPayload: 8192, perMessageDeflate: false });
  const duelRates = new DuelRateWindow();
  const disposeRoom = (room: DuelLiveRoom) => {
    if (room.botTimer) clearTimeout(room.botTimer);
    activeRooms.delete(room.roomCode);
    for (const player of [room.host, room.guest]) {
      if (player?.ws && clientRoomMap.get(player.ws) === room.roomCode) clientRoomMap.delete(player.ws);
    }
  };
  const roomExpiry = setInterval(() => {
    for (const room of activeRooms.values()) {
      if (Date.now() - room.createdTime > 15 * 60_000) {
        broadcastRoom(room, 'OPPONENT_DISCONNECTED', { message: 'Masa aktif ruangan berakhir.' });
        disposeRoom(room);
      }
    }
  }, 60_000);
  roomExpiry.unref();
  wss.on('close', () => clearInterval(roomExpiry));

  wss.on('connection', (ws: WebSocket, request) => {
    if (wss.clients.size > 512 || !duelRates.allow(`ip:${request.socket.remoteAddress || 'unknown'}`, 30)) {
      ws.close(1013, 'Terlalu banyak koneksi');
      return;
    }
    const gate = new DuelSocketGate(ws, options.authenticate, duelRates);
    const authTimeout = setTimeout(() => { if (!gate.identity) ws.close(1008, 'Autentikasi diperlukan'); }, 5000);
    authTimeout.unref();
    ws.on('error', () => { /* ws closes malformed/oversized frames itself. */ });
    ws.on('message', async (raw, binary) => {
      try {
        const frame = await gate.accept(Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer), binary);
        if (!frame || ws.readyState !== WebSocket.OPEN) return;
        clearTimeout(authTimeout);
        const { type, payload } = frame;
        const identity = gate.identity!;
        if (['CREATE_ROOM', 'JOIN_ROOM', 'QUICK_MATCH'].includes(type)) {
          const existing = duelMembership(ws, undefined, clientRoomMap.get(ws), activeRooms);
          if (existing?.status === 'game_over') disposeRoom(existing);
          else if (existing) {
            ws.send(JSON.stringify({ type: 'JOIN_ERROR', payload: { message: 'Tinggalkan ruangan aktif terlebih dahulu.' } }));
            return;
          }
          if (type === 'CREATE_ROOM' && activeRooms.size >= 256) {
            ws.send(JSON.stringify({ type: 'JOIN_ERROR', payload: { message: 'Arena sedang penuh.' } }));
            return;
          }
        }

        // 1. CREATE_ROOM
        if (type === 'CREATE_ROOM') {
          const roomCode = `SANTRI-${randomUUID().toUpperCase()}`;
          // Pick 5 random questions from catalog
          const shuffled = [...DUEL_QUESTIONS_CATALOG].sort(() => 0.5 - Math.random()).slice(0, 5);

          const room: DuelLiveRoom = {
            roomCode,
            category: payload.category || 'mix',
            status: 'waiting',
            host: {
              ws,
              id: identity.id,
              name: identity.name,
              avatar: identity.avatar,
              schoolName: identity.schoolName,
              isHost: true,
              isReady: false,
              hp: 100,
              score: 0,
              comboStreak: 0,
            },
            currentRound: 0,
            totalRounds: 5,
            questions: shuffled,
            createdTime: Date.now(),
          };

          activeRooms.set(roomCode, room);
          clientRoomMap.set(ws, roomCode);

          ws.send(
            JSON.stringify({
              type: 'ROOM_CREATED',
              payload: getSafeRoomSnapshot(room),
            })
          );
        }

        // 2. JOIN_ROOM
        else if (type === 'JOIN_ROOM') {
          const code = (payload.roomCode || '').toUpperCase().trim();
          const room = activeRooms.get(code);

          if (!room) {
            ws.send(JSON.stringify({ type: 'JOIN_ERROR', payload: { message: `Ruangan ${code} tidak ditemukan.` } }));
            return;
          }
          if (room.status !== 'waiting' || room.host.id === identity.id) {
            ws.send(JSON.stringify({ type: 'JOIN_ERROR', payload: { message: 'Ruangan tidak tersedia.' } }));
            return;
          }
          if (room.guest && !room.guest.isBot) {
            ws.send(JSON.stringify({ type: 'JOIN_ERROR', payload: { message: `Ruangan ${code} sudah penuh (2 santri).` } }));
            return;
          }

          room.guest = {
            ws,
            id: identity.id,
            name: identity.name,
            avatar: identity.avatar,
            schoolName: identity.schoolName,
            isHost: false,
            isReady: false,
            hp: 100,
            score: 0,
            comboStreak: 0,
          };

          clientRoomMap.set(ws, code);
          broadcastRoom(room, 'ROOM_UPDATED', getSafeRoomSnapshot(room));
        }

        // 3. QUICK_MATCH (Instant matching with real peer or Natural User Bot)
        else if (type === 'QUICK_MATCH') {
          // Look for an open room with 1 human waiting
          let foundRoom: DuelLiveRoom | null = null;
          for (const r of activeRooms.values()) {
            if (r.status === 'waiting' && !r.guest && r.host.id !== identity.id) {
              foundRoom = r;
              break;
            }
          }

          if (foundRoom) {
            // Join as human guest!
            foundRoom.guest = {
              ws,
              id: identity.id,
              name: identity.name,
              avatar: identity.avatar,
              schoolName: identity.schoolName,
              isHost: false,
              isReady: true,
              hp: 100,
              score: 0,
              comboStreak: 0,
            };
            foundRoom.host.isReady = true;
            clientRoomMap.set(ws, foundRoom.roomCode);
            broadcastRoom(foundRoom, 'ROOM_UPDATED', getSafeRoomSnapshot(foundRoom));

            // Start countdown directly
            foundRoom.status = 'countdown';
            broadcastRoom(foundRoom, 'COUNTDOWN_START', { seconds: 3, room: getSafeRoomSnapshot(foundRoom) });
            setTimeout(() => {
              if (activeRooms.get(foundRoom!.roomCode) === foundRoom && foundRoom!.status === 'countdown') {
                foundRoom!.status = 'in_game';
                broadcastRoom(foundRoom!, 'MATCH_STARTED', getSafeRoomSnapshot(foundRoom!));
              }
            }, 3000);
          } else {
            if (activeRooms.size >= 256) {
              ws.send(JSON.stringify({ type: 'MATCHMAKING_UNAVAILABLE', message: 'Arena sedang penuh.' }));
              return;
            }
            // Bots are useful for local UX testing only. Never let a production
            // WebSocket session create synthetic opponents or feed production
            // match statistics.
            if (options.production || NATURAL_USER_BOTS.length === 0) {
              ws.send(JSON.stringify({ type: 'MATCHMAKING_UNAVAILABLE', message: 'Matchmaking production menunggu lawan santri nyata.' }));
              return;
            }
            // Create a room and spawn a Natural User Bot (development only).
            const roomCode = `SANTRI-${randomUUID().toUpperCase()}`;
            const shuffled = [...DUEL_QUESTIONS_CATALOG].sort(() => 0.5 - Math.random()).slice(0, 5);
            const randomBot = NATURAL_USER_BOTS[Math.floor(Math.random() * NATURAL_USER_BOTS.length)];

            const room: DuelLiveRoom = {
              roomCode,
              category: 'mix',
              status: 'waiting',
              host: {
                ws,
                id: identity.id,
                name: identity.name,
                avatar: identity.avatar,
                schoolName: identity.schoolName,
                isHost: true,
                isReady: true,
                hp: 100,
                score: 0,
                comboStreak: 0,
              },
              guest: {
                ws: null,
                id: `bot-${Date.now()}`,
                name: randomBot.name,
                avatar: randomBot.avatar,
                schoolName: randomBot.school,
                isHost: false,
                isReady: true,
                hp: 100,
                score: 0,
                comboStreak: 0,
                isBot: true,
              },
              currentRound: 0,
              totalRounds: 5,
              questions: shuffled,
              createdTime: Date.now(),
            };

            activeRooms.set(roomCode, room);
            clientRoomMap.set(ws, roomCode);

            // Send notification that friend bot has joined
            ws.send(JSON.stringify({ type: 'ROOM_CREATED', payload: getSafeRoomSnapshot(room) }));

            // Countdown to match
            setTimeout(() => {
              if (activeRooms.get(roomCode) === room && room.status === 'waiting') {
                room.status = 'countdown';
                broadcastRoom(room, 'COUNTDOWN_START', { seconds: 3, room: getSafeRoomSnapshot(room) });

                setTimeout(() => {
                  if (activeRooms.get(roomCode) === room && room.status === 'countdown') {
                    room.status = 'in_game';
                    broadcastRoom(room, 'MATCH_STARTED', getSafeRoomSnapshot(room));
                    triggerBotTurn(room);
                  }
                }, 3000);
              }
            }, 1200);
          }
        }

        // 4. TOGGLE_READY
        else if (type === 'TOGGLE_READY') {
          const room = duelMembership(ws, payload.roomCode, clientRoomMap.get(ws), activeRooms);
          if (!room || room.status !== 'waiting') return;

          if (room.host.ws === ws) room.host.isReady = payload.isReady;
          if (room.guest?.ws === ws) room.guest.isReady = payload.isReady;

          broadcastRoom(room, 'ROOM_UPDATED', getSafeRoomSnapshot(room));

          // If both players ready, start match countdown
          if (room.host.isReady && room.guest?.isReady) {
            room.status = 'countdown';
            broadcastRoom(room, 'COUNTDOWN_START', { seconds: 3, room: getSafeRoomSnapshot(room) });
            setTimeout(() => {
              if (activeRooms.get(room.roomCode) === room && room.status === 'countdown') {
                room.status = 'in_game';
                broadcastRoom(room, 'MATCH_STARTED', getSafeRoomSnapshot(room));
                if (room.guest?.isBot) {
                  triggerBotTurn(room);
                }
              }
            }, 3000);
          }
        }

        // 5. SUBMIT_ANSWER
        else if (type === 'SUBMIT_ANSWER') {
          const room = duelMembership(ws, payload.roomCode, clientRoomMap.get(ws), activeRooms);
          if (!room || room.status !== 'in_game' || payload.roundIndex !== room.currentRound || !room.guest) return;

          const isHost = room.host.ws === ws;
          const player = isHost ? room.host : room.guest!;
          const opponent = isHost ? room.guest! : room.host;

          if (player.hasAnsweredCurrentRound) return;
          player.hasAnsweredCurrentRound = true;

          const currentQ = room.questions[room.currentRound % room.questions.length];
          if (payload.optionIndex >= currentQ.options.length) return;
          const isCorrect = payload.optionIndex === currentQ.correctIndex;

          if (isCorrect) {
            player.comboStreak += 1;
            const damage = 20 + Math.min(10, player.comboStreak * 2);
            opponent.hp = Math.max(0, opponent.hp - damage);
            player.score += 25 + player.comboStreak * 5;
          } else {
            player.comboStreak = 0;
          }

          broadcastRoom(room, 'ROUND_RESULT', {
            room: getSafeRoomSnapshot(room),
            attackerName: player.name,
            isCorrect,
            damageDealt: isCorrect ? 20 : 0,
            feedback: isCorrect ? 'hit' : 'miss',
          });

          // Check if match over (HP = 0 or last round)
          if (room.host.hp <= 0 || (room.guest && room.guest.hp <= 0) || (room.currentRound >= room.totalRounds - 1 && room.host.hasAnsweredCurrentRound && room.guest?.hasAnsweredCurrentRound)) {
            room.status = 'game_over';
            const winner = room.host.score > (room.guest?.score || 0) ? room.host : room.guest;
            recordMatchToLiveFeed(room, winner);
            broadcastRoom(room, 'GAME_OVER', {
              room: getSafeRoomSnapshot(room),
              winner: winner ? { name: winner.name, avatar: winner.avatar, score: winner.score } : null,
              isDraw: room.host.score === (room.guest?.score || 0),
            });
          } else if (room.host.hasAnsweredCurrentRound && room.guest?.hasAnsweredCurrentRound) {
            // Next Round after 2.5s
            room.status = 'round_result';
            setTimeout(() => {
              if (activeRooms.get(room.roomCode) === room && room.status === 'round_result') {
                room.status = 'in_game';
                room.currentRound += 1;
                room.host.hasAnsweredCurrentRound = false;
                if (room.guest) room.guest.hasAnsweredCurrentRound = false;

                broadcastRoom(room, 'NEXT_ROUND', getSafeRoomSnapshot(room));

                if (room.guest?.isBot) {
                  triggerBotTurn(room);
                }
              }
            }, 2500);
          }
        }

        // 6. SEND_EMOTE
        else if (type === 'SEND_EMOTE') {
          const room = duelMembership(ws, payload.roomCode, clientRoomMap.get(ws), activeRooms);
          if (!room) return;

          const isHost = room.host.ws === ws;
          const sender = isHost ? room.host : room.guest!;
          broadcastRoom(room, 'EMOTE_RECEIVED', {
            senderName: sender.name,
            senderAvatar: sender.avatar,
            emote: payload.emote || '✨',
          });
        }
        else if (type === 'LEAVE_ROOM') {
          const room = duelMembership(ws, payload.roomCode, clientRoomMap.get(ws), activeRooms);
          if (!room) return;
          broadcastRoom(room, 'OPPONENT_DISCONNECTED', { message: 'Santri meninggalkan ruangan.' });
          disposeRoom(room);
        }
      } catch (err) {
        console.warn('[WS Handler Error]', err);
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      const roomCode = clientRoomMap.get(ws);
      if (roomCode) {
        const room = activeRooms.get(roomCode);
        if (room && (room.host.ws === ws || room.guest?.ws === ws)) {
          broadcastRoom(room, 'OPPONENT_DISCONNECTED', { message: 'Lawan tanding telah meninggalkan arena.' });
          disposeRoom(room);
        }
        clientRoomMap.delete(ws);
      }
    });
  });

  // Dynamic Natural User Bot AI logic in match
  function triggerBotTurn(room: DuelLiveRoom) {
    if (!room.guest?.isBot || room.status !== 'in_game') return;

    const currentQ = room.questions[room.currentRound % room.questions.length];
    // Dynamic difficulty calibration:
    // If player HP is low, bot makes mistakes (60% accuracy). If player is doing great, bot has 80% accuracy.
    const playerHp = room.host.hp;
    const botAccuracy = playerHp < 35 ? 0.60 : 0.82;
    const isBotCorrect = Math.random() < botAccuracy;
    const botOption = isBotCorrect
      ? currentQ.correctIndex
      : (currentQ.correctIndex + 1 + Math.floor(Math.random() * 3)) % 4;

    const botDelay = 3200 + Math.random() * 2200; // Realistic delay 3.2s - 5.4s

    room.botTimer = setTimeout(() => {
      if (room.status !== 'in_game' || activeRooms.get(room.roomCode) !== room) return;

      const bot = room.guest!;
      const player = room.host;
      if (bot.hasAnsweredCurrentRound) return;
      bot.hasAnsweredCurrentRound = true;

      if (isBotCorrect) {
        bot.comboStreak += 1;
        const damage = 20 + Math.min(8, bot.comboStreak * 2);
        player.hp = Math.max(0, player.hp - damage);
        bot.score += 25 + bot.comboStreak * 5;
      } else {
        bot.comboStreak = 0;
      }

      broadcastRoom(room, 'ROUND_RESULT', {
        room: getSafeRoomSnapshot(room),
        attackerName: bot.name,
        isCorrect: isBotCorrect,
        damageDealt: isBotCorrect ? 20 : 0,
        feedback: isBotCorrect ? 'hit' : 'miss',
      });

      // Check if match over
      if (player.hp <= 0 || bot.hp <= 0 || (room.currentRound >= room.totalRounds - 1 && player.hasAnsweredCurrentRound && bot.hasAnsweredCurrentRound)) {
        room.status = 'game_over';
        const winner = player.score > bot.score ? player : bot;
        recordMatchToLiveFeed(room, winner);
        broadcastRoom(room, 'GAME_OVER', {
          room: getSafeRoomSnapshot(room),
          winner: { name: winner.name, avatar: winner.avatar, score: winner.score },
          isDraw: player.score === bot.score,
        });
      } else if (player.hasAnsweredCurrentRound && bot.hasAnsweredCurrentRound) {
        room.status = 'round_result';
        setTimeout(() => {
          if (activeRooms.get(room.roomCode) === room && room.status === 'round_result') {
            room.status = 'in_game';
            room.currentRound += 1;
            player.hasAnsweredCurrentRound = false;
            bot.hasAnsweredCurrentRound = false;
            broadcastRoom(room, 'NEXT_ROUND', getSafeRoomSnapshot(room));
            triggerBotTurn(room);
          }
        }, 2500);
      }
    }, botDelay);
  }

  return wss;
}
