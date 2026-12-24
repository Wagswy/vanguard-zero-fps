import { initializeApp, getApps, deleteApp, FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  ref,
  set,
  get,
  push,
  onValue,
  onChildAdded,
  onDisconnect,
  remove,
  Database,
  Unsubscribe
} from 'firebase/database';
import { MatchConfig, PlayerState, RoomListing, WeaponId } from '../types';
import { FirebaseClientConfig, getFirebaseConfig } from './firebaseConfig';

export interface NetTransformPacket {
  t: 'pos';
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  c: boolean;
  s: boolean;
  a: boolean;
  hp: number;
  w: WeaponId;
  k: number;
  d: number;
  sc: number;
}

export interface NetCombatEvent {
  t: 'shot' | 'hit' | 'kill' | 'grenade';
  fromId: string;
  targetId?: string;
  damage?: number;
  headshot?: boolean;
  weaponId?: WeaponId;
  ox?: number;
  oy?: number;
  oz?: number;
  dx?: number;
  dy?: number;
  dz?: number;
}

interface PeerLink {
  pc: RTCPeerConnection;
  unreliable: RTCDataChannel | null;
  reliable: RTCDataChannel | null;
  connected: boolean;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

export class NetworkManager {
  private app: FirebaseApp | null = null;
  private db: Database | null = null;
  private localId: string;
  private roomCode: string | null = null;
  private isHost = false;
  private hostId: string | null = null;
  private peers = new Map<string, PeerLink>();
  private unsubs: Unsubscribe[] = [];
  private useRtdbFallback = false;
  private lastTransformSent = 0;

  public onRemoteTransform?: (pkt: NetTransformPacket) => void;
  public onCombatEvent?: (ev: NetCombatEvent) => void;
  public onPlayerJoined?: (id: string, name: string, team: PlayerState['team']) => void;
  public onPlayerLeft?: (id: string) => void;

  constructor(localId: string) {
    this.localId = localId;
    this.initFromSavedConfig();
  }

  public isConfigured(): boolean {
    return this.db !== null;
  }

  public getStatusLabel(): string {
    if (!this.roomCode) return 'LOCAL / BOTS';
    if (!this.db) return 'OFFLINE SOLO';
    if (this.useRtdbFallback) return `FIREBASE SYNC (${this.roomCode})`;
    const activePeers = Array.from(this.peers.values()).filter((p) => p.connected).length;
    return activePeers > 0
      ? `WEBRTC P2P (${activePeers} PEER${activePeers > 1 ? 'S' : ''})`
      : `ONLINE ROOM ${this.roomCode}`;
  }

  public initFromSavedConfig(): boolean {
    const cfg = getFirebaseConfig();
    if (!cfg) return false;
    return this.connectFirebase(cfg);
  }

  public connectFirebase(cfg: FirebaseClientConfig): boolean {
    try {
      const existing = getApps();
      for (const a of existing) {
        deleteApp(a).catch(() => {});
      }
      this.app = initializeApp(cfg, `vz_${Date.now()}`);
      this.db = getDatabase(this.app);
      return true;
    } catch (err) {
      console.warn('Firebase init failed:', err);
      this.db = null;
      return false;
    }
  }

  public generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  public async listPublicRooms(): Promise<RoomListing[]> {
    if (!this.db) return [];
    try {
      const snap = await get(ref(this.db, 'rooms'));
      if (!snap.exists()) return [];
      const raw = snap.val() as Record<string, { meta?: MatchConfig & { updatedAt?: number }; players?: Record<string, unknown> }>;
      const now = Date.now();
      const rooms: RoomListing[] = [];
      for (const [code, data] of Object.entries(raw)) {
        if (!data.meta || !data.meta.isPublic) continue;
        const updatedAt = data.meta.updatedAt || now;
        if (now - updatedAt > 30 * 60 * 1000) continue; // prune stale
        const playerCount = data.players ? Object.keys(data.players).length : 0;
        if (playerCount <= 0) continue;
        rooms.push({
          code,
          name: data.meta.roomName || `Room ${code}`,
          mapId: data.meta.mapId,
          modeId: data.meta.modeId,
          playerCount,
          maxPlayers: data.meta.maxPlayers || 8,
          isPublic: true,
          hostId: data.meta.hostId,
          updatedAt
        });
      }
      return rooms.sort((a, b) => b.updatedAt - a.updatedAt);
    } catch {
      return [];
    }
  }

  public async createRoom(config: MatchConfig, localPlayer: PlayerState): Promise<boolean> {
    if (!this.db) return false;
    this.leaveRoom();
    this.roomCode = config.roomCode;
    this.isHost = true;
    this.hostId = this.localId;
    this.useRtdbFallback = false;

    const roomRef = ref(this.db, `rooms/${config.roomCode}`);
    await set(ref(this.db, `rooms/${config.roomCode}/meta`), {
      ...config,
      hostId: this.localId,
      updatedAt: Date.now()
    });

    const playerRef = ref(this.db, `rooms/${config.roomCode}/players/${this.localId}`);
    await set(playerRef, {
      id: localPlayer.id,
      name: localPlayer.name,
      team: localPlayer.team,
      joinedAt: Date.now()
    });
    onDisconnect(playerRef).remove();
    onDisconnect(roomRef).remove();

    this.subscribeRoom(config.roomCode);
    return true;
  }

  public async joinRoom(code: string, localPlayer: PlayerState): Promise<MatchConfig | null> {
    if (!this.db) return null;
    const upper = code.trim().toUpperCase();
    const metaSnap = await get(ref(this.db, `rooms/${upper}/meta`));
    if (!metaSnap.exists()) return null;

    const config = metaSnap.val() as MatchConfig;
    this.leaveRoom();
    this.roomCode = upper;
    this.isHost = false;
    this.hostId = config.hostId;
    this.useRtdbFallback = false;

    const playerRef = ref(this.db, `rooms/${upper}/players/${this.localId}`);
    await set(playerRef, {
      id: localPlayer.id,
      name: localPlayer.name,
      team: localPlayer.team,
      joinedAt: Date.now()
    });
    onDisconnect(playerRef).remove();

    this.subscribeRoom(upper);
    // Initiate WebRTC handshake with host
    if (this.hostId && this.hostId !== this.localId) {
      this.initiateWebRTC(this.hostId).catch(() => {
        this.useRtdbFallback = true;
      });
    }
    return config;
  }

  private subscribeRoom(code: string): void {
    if (!this.db) return;

    // Track players joining/leaving
    const playersRef = ref(this.db, `rooms/${code}/players`);
    const known = new Set<string>([this.localId]);
    this.unsubs.push(
      onValue(playersRef, (snap) => {
        const val = (snap.val() || {}) as Record<string, { id: string; name: string; team: PlayerState['team'] }>;
        const currentIds = new Set(Object.keys(val));
        for (const [id, info] of Object.entries(val)) {
          if (!known.has(id)) {
            known.add(id);
            this.onPlayerJoined?.(id, info.name, info.team);
          }
        }
        for (const id of Array.from(known)) {
          if (id !== this.localId && !currentIds.has(id)) {
            known.delete(id);
            this.closePeer(id);
            this.onPlayerLeft?.(id);
          }
        }
      })
    );

    // WebRTC signaling inbox
    const sigRef = ref(this.db, `rooms/${code}/signals/${this.localId}`);
    this.unsubs.push(
      onChildAdded(sigRef, (snap) => {
        const msg = snap.val() as { from: string; type: string; payload: unknown };
        remove(snap.ref).catch(() => {});
        if (!msg || msg.from === this.localId) return;
        this.handleSignal(msg.from, msg.type, msg.payload).catch(() => {
          this.useRtdbFallback = true;
        });
      })
    );

    // RTDB fallback state listener (always active when fallback triggers or peer not yet connected)
    const stateRef = ref(this.db, `rooms/${code}/state`);
    this.unsubs.push(
      onValue(stateRef, (snap) => {
        const all = snap.val() as Record<string, NetTransformPacket> | null;
        if (!all) return;
        for (const [id, pkt] of Object.entries(all)) {
          if (id !== this.localId && pkt) {
            this.onRemoteTransform?.(pkt);
          }
        }
      })
    );

    // RTDB fallback combat events
    const evRef = ref(this.db, `rooms/${code}/events`);
    const startTs = Date.now();
    this.unsubs.push(
      onChildAdded(evRef, (snap) => {
        const ev = snap.val() as (NetCombatEvent & { ts?: number }) | null;
        if (!ev || ev.fromId === this.localId) return;
        if (ev.ts && ev.ts < startTs - 1500) return;
        this.onCombatEvent?.(ev);
      })
    );
  }

  private async initiateWebRTC(targetId: string): Promise<void> {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const link: PeerLink = { pc, unreliable: null, reliable: null, connected: false };
    this.peers.set(targetId, link);

    const unreliable = pc.createDataChannel('transforms', { ordered: false, maxRetransmits: 0 });
    const reliable = pc.createDataChannel('events', { ordered: true });
    link.unreliable = unreliable;
    link.reliable = reliable;
    this.wireChannels(targetId, link);

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.sendSignal(targetId, 'ice', e.candidate.toJSON());
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') link.connected = true;
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        link.connected = false;
        this.useRtdbFallback = true;
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.sendSignal(targetId, 'offer', offer);
  }

  private async handleSignal(from: string, type: string, payload: unknown): Promise<void> {
    let link = this.peers.get(from);
    if (type === 'offer') {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      link = { pc, unreliable: null, reliable: null, connected: false };
      this.peers.set(from, link);

      pc.ondatachannel = (ev) => {
        if (ev.channel.label === 'transforms') link!.unreliable = ev.channel;
        else link!.reliable = ev.channel;
        this.wireChannels(from, link!);
      };
      pc.onicecandidate = (e) => {
        if (e.candidate) this.sendSignal(from, 'ice', e.candidate.toJSON());
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') link!.connected = true;
        if (pc.connectionState === 'failed') {
          link!.connected = false;
          this.useRtdbFallback = true;
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await this.sendSignal(from, 'answer', answer);
    } else if (type === 'answer' && link) {
      await link.pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
    } else if (type === 'ice' && link) {
      await link.pc.addIceCandidate(new RTCIceCandidate(payload as RTCIceCandidateInit));
    }
  }

  private wireChannels(_peerId: string, link: PeerLink): void {
    const attach = (ch: RTCDataChannel | null) => {
      if (!ch) return;
      ch.onopen = () => {
        link.connected = true;
      };
      ch.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data as string);
          if (parsed.t === 'pos') {
            this.onRemoteTransform?.(parsed as NetTransformPacket);
            // Host relays to other peers in star topology
            if (this.isHost) {
              this.broadcastRaw(ev.data as string, false, parsed.id);
            }
          } else {
            this.onCombatEvent?.(parsed as NetCombatEvent);
            if (this.isHost) {
              this.broadcastRaw(ev.data as string, true, parsed.fromId);
            }
          }
        } catch {
          // ignore malformed packet
        }
      };
    };
    attach(link.unreliable);
    attach(link.reliable);
  }

  private async sendSignal(targetId: string, type: string, payload: unknown): Promise<void> {
    if (!this.db || !this.roomCode) return;
    await push(ref(this.db, `rooms/${this.roomCode}/signals/${targetId}`), {
      from: this.localId,
      type,
      payload
    });
  }

  private broadcastRaw(json: string, reliable: boolean, excludeId?: string): boolean {
    let sentAny = false;
    for (const [peerId, link] of this.peers.entries()) {
      if (peerId === excludeId) continue;
      const ch = reliable ? link.reliable : link.unreliable;
      if (ch && ch.readyState === 'open') {
        ch.send(json);
        sentAny = true;
      }
    }
    return sentAny;
  }

  public sendTransform(p: PlayerState): void {
    if (!this.roomCode) return;
    const now = performance.now();
    if (now - this.lastTransformSent < 40) return; // 25 Hz
    this.lastTransformSent = now;

    const pkt: NetTransformPacket = {
      t: 'pos',
      id: p.id,
      x: Math.round(p.x * 100) / 100,
      y: Math.round(p.y * 100) / 100,
      z: Math.round(p.z * 100) / 100,
      yaw: Math.round(p.yaw * 1000) / 1000,
      pitch: Math.round(p.pitch * 1000) / 1000,
      c: p.crouching,
      s: p.sprinting,
      a: p.alive,
      hp: Math.round(p.hp),
      w: p.weaponId,
      k: p.kills,
      d: p.deaths,
      sc: p.score
    };

    const sentP2P = !this.useRtdbFallback && this.broadcastRaw(JSON.stringify(pkt), false);
    if (!sentP2P && this.db) {
      set(ref(this.db, `rooms/${this.roomCode}/state/${p.id}`), pkt).catch(() => {});
    }
  }

  public sendCombatEvent(ev: NetCombatEvent): void {
    if (!this.roomCode) return;
    const sentP2P = !this.useRtdbFallback && this.broadcastRaw(JSON.stringify(ev), true);
    if (!sentP2P && this.db) {
      push(ref(this.db, `rooms/${this.roomCode}/events`), { ...ev, ts: Date.now() }).catch(() => {});
    }
  }

  private closePeer(id: string): void {
    const link = this.peers.get(id);
    if (link) {
      link.unreliable?.close();
      link.reliable?.close();
      link.pc.close();
      this.peers.delete(id);
    }
  }

  public leaveRoom(): void {
    for (const u of this.unsubs) u();
    this.unsubs = [];
    for (const id of Array.from(this.peers.keys())) {
      this.closePeer(id);
    }
    if (this.db && this.roomCode) {
      remove(ref(this.db, `rooms/${this.roomCode}/players/${this.localId}`)).catch(() => {});
      remove(ref(this.db, `rooms/${this.roomCode}/state/${this.localId}`)).catch(() => {});
    }
    this.roomCode = null;
    this.isHost = false;
    this.hostId = null;
  }
}
