import { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  Club,
  ClubIdentity,
  LibertadoresState,
  OnlineLiveMatchDoc,
  Room,
  UserProfile,
} from '../types/game';
import {
  fillRemainingSquadIfNeeded,
  getRoomTeamSize,
  hydrateLibertadoresForViewer,
  hydrateRoomForViewer,
  isHumanClub,
  sanitizeMarketListingsForRoom,
} from '../utils/engine';
import { RemoteRoomDoc, db } from './firebase';

export interface OnlineLeagueStatePayload {
  roomId: string;
  hostUid: string;
  syncVersion: number;
  currentRound: number;
  totalRounds: number;
  status: Room['status'];
  nextTickAt: number;
  roundMatchWindowEndsAt?: number;
  room: Room;
  libertadores?: LibertadoresState;
  updatedByUid: string;
  updatedAt?: unknown;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => (item === undefined ? null : stripUndefinedDeep(item))) as unknown as T;
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function dehydrateRoomForStorage(room: Room): Room {
  // Keep stored clubs neutral (`isUser: false`) so every client computes `c.isUser` via `c.ownerUid === uid`.
  // Also cap very long event logs on old finished fixtures to keep Firestore document compact (< 400 KiB).
  const sanitizedFixtures = room.fixtures.map((f) => ({
    ...f,
    events: f.events.length > 40 ? f.events.slice(-40) : f.events,
  }));
  return stripUndefinedDeep({
    ...room,
    fixtures: sanitizedFixtures,
    clubs: room.clubs.map((c) => ({
      ...c,
      isUser: false,
    })),
  });
}

function dehydrateLibertadoresForStorage(lib: LibertadoresState): LibertadoresState {
  return stripUndefinedDeep({
    ...lib,
    groups: lib.groups.map((g) => ({
      ...g,
      entries: g.entries.map((e) => ({
        ...e,
        isUser: false,
      })),
    })),
  });
}

export function leagueStateDocRef(roomId: string) {
  return doc(db, 'rooms', roomId, 'state', 'league');
}

export function liveMatchDocRef(roomId: string, fixtureId: string) {
  return doc(db, 'rooms', roomId, 'liveMatches', fixtureId);
}

export async function fetchOnlineLeagueState(
  roomId: string
): Promise<OnlineLeagueStatePayload | null> {
  const snap = await getDoc(leagueStateDocRef(roomId));
  if (!snap.exists()) return null;
  return snap.data() as OnlineLeagueStatePayload;
}

export function subscribeOnlineLeagueState(
  roomId: string,
  viewerUid: string,
  onData: (payload: {
    raw: OnlineLeagueStatePayload;
    room: Room;
    libertadores?: LibertadoresState;
  } | null) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    leagueStateDocRef(roomId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const raw = snap.data() as OnlineLeagueStatePayload;
      const hydratedRoom = hydrateRoomForViewer(raw.room, viewerUid);
      const hydratedLib = raw.libertadores
        ? hydrateLibertadoresForViewer(raw.libertadores, viewerUid)
        : undefined;
      onData({
        raw,
        room: hydratedRoom,
        libertadores: hydratedLib,
      });
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Erro ao sincronizar sala online:', err.message);
    }
  );
}

export async function initOrJoinOnlineLeagueRoom(params: {
  remoteRoom: RemoteRoomDoc;
  user: User;
  profile: UserProfile;
  identity: ClubIdentity;
  buildInitialRoom: () => Room;
}): Promise<{ room: Room; libertadores?: LibertadoresState }> {
  const { remoteRoom, user, profile, identity, buildInitialRoom } = params;
  const ref = leagueStateDocRef(remoteRoom.roomId);

  const result = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);

    if (!snap.exists()) {
      const created = buildInitialRoom();
      const targetSize = getRoomTeamSize(created);
      const assignedClubs = created.clubs.map((c, idx) =>
        idx === 0
          ? {
              ...c,
              ownerUid: user.uid,
              isUser: false,
              managerName: profile.name,
              managerCode: profile.userCode,
              identity,
            }
          : { ...c, isUser: false }
      );
      const firstClub = assignedClubs[0];
      const nextRoom: Room = {
        ...created,
        id: remoteRoom.roomId,
        onlineRoomId: remoteRoom.roomId,
        hostUid: remoteRoom.hostUid,
        hostIsPlaying: remoteRoom.hostIsPlaying ?? true,
        syncVersion: 1,
        inviteCode: remoteRoom.inviteCode,
        isMultiplayerFriendRoom: true,
        auction: {
          ...created.auction,
          isStarted: true,
          isOpen: true,
          cardEndsAt: Date.now() + 3500,
        },
        clubs: assignedClubs.map((c) => ({ ...c, roomId: remoteRoom.roomId })),
        fixtures: created.fixtures.map((f) => ({ ...f, roomId: remoteRoom.roomId })),
        marketListings: created.marketListings.map((l) => ({ ...l, roomId: remoteRoom.roomId })),
        members: firstClub
          ? [
              {
                userCode: profile.userCode,
                userName: profile.name,
                clubId: firstClub.id,
                ownerUid: user.uid,
                addedDirectlyByOwner: false,
                joinedAt: Date.now(),
              },
            ]
          : [],
      };
      const cleanRoom = dehydrateRoomForStorage({
        ...nextRoom,
        marketListings: sanitizeMarketListingsForRoom(nextRoom),
      });
      // Adjust targetSize safely if needed
      void targetSize;

      const payload: OnlineLeagueStatePayload = stripUndefinedDeep({
        roomId: remoteRoom.roomId,
        hostUid: remoteRoom.hostUid,
        syncVersion: 1,
        currentRound: cleanRoom.currentRound,
        totalRounds: cleanRoom.totalRounds,
        status: cleanRoom.status,
        nextTickAt: cleanRoom.nextTickAt,
        roundMatchWindowEndsAt: cleanRoom.roundMatchWindowEndsAt,
        room: cleanRoom,
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      tx.set(ref, payload);
      return { room: cleanRoom, libertadores: undefined };
    }

    const existing = snap.data() as OnlineLeagueStatePayload;
    const existingRoom = existing.room;
    const existingIdx = existingRoom.clubs.findIndex((c) => c.ownerUid === user.uid);

    if (existingIdx >= 0) {
      // User already owns a club in this room — preserve EVERYTHING (players, budget, schedule, auction)!
      const ownedClub = existingRoom.clubs[existingIdx];
      const shouldApplyIdentityOnly =
        !existingRoom.auction.finalized &&
        ownedClub.players.length === 0 &&
        ownedClub.identity.shortName !== identity.shortName;

      if (!shouldApplyIdentityOnly) {
        return { room: existingRoom, libertadores: existing.libertadores };
      }

      const updatedClubs = existingRoom.clubs.map((c, idx) =>
        idx === existingIdx
          ? {
              ...c,
              managerName: profile.name,
              managerCode: profile.userCode,
              identity,
            }
          : c
      );
      const nextRoom = dehydrateRoomForStorage({
        ...existingRoom,
        syncVersion: (existing.syncVersion || 1) + 1,
        clubs: updatedClubs,
      });
      tx.update(
        ref,
        stripUndefinedDeep({
          syncVersion: nextRoom.syncVersion ?? 2,
          room: nextRoom,
          updatedByUid: user.uid,
          updatedAt: serverTimestamp(),
        })
      );
      return { room: nextRoom, libertadores: existing.libertadores };
    }

    // New friend joining an initialized room: claim the first available bot slot
    const botIdx = existingRoom.clubs.findIndex((c) => !isHumanClub(c));
    if (botIdx < 0) {
      // Room already full of real human managers
      return { room: existingRoom, libertadores: existing.libertadores };
    }

    const targetSize = getRoomTeamSize(existingRoom);
    const botClub = existingRoom.clubs[botIdx];
    let claimedClub: Club = {
      ...botClub,
      ownerUid: user.uid,
      isUser: false,
      managerName: profile.name,
      managerCode: profile.userCode,
      identity,
    };

    if (existingRoom.auction.finalized) {
      claimedClub = fillRemainingSquadIfNeeded(
        claimedClub,
        existingRoom.competition,
        targetSize
      );
    }

    const updatedClubs = existingRoom.clubs.map((c, idx) =>
      idx === botIdx ? claimedClub : c
    );
    const updatedMembers = [
      ...existingRoom.members.filter((m) => m.ownerUid !== user.uid && m.clubId !== claimedClub.id),
      {
        userCode: profile.userCode,
        userName: profile.name,
        clubId: claimedClub.id,
        ownerUid: user.uid,
        addedDirectlyByOwner: false,
        joinedAt: Date.now(),
      },
    ];

    const nextVersion = (existing.syncVersion || 1) + 1;
    const ensureRunningAuction =
      !existingRoom.auction.finalized && !existingRoom.auction.isStarted;
    const nextRoom = dehydrateRoomForStorage({
      ...existingRoom,
      syncVersion: nextVersion,
      clubs: updatedClubs,
      members: updatedMembers,
      auction: ensureRunningAuction
        ? {
            ...existingRoom.auction,
            isStarted: true,
            isOpen: true,
            cardEndsAt: existingRoom.auction.cardEndsAt || Date.now() + 3500,
          }
        : existingRoom.auction,
    });

    tx.update(
      ref,
      stripUndefinedDeep({
        syncVersion: nextVersion,
        room: nextRoom,
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      })
    );
    return { room: nextRoom, libertadores: existing.libertadores };
  });

  return {
    room: hydrateRoomForViewer(result.room, user.uid),
    libertadores: result.libertadores
      ? hydrateLibertadoresForViewer(result.libertadores, user.uid)
      : undefined,
  };
}

export async function mutateOnlineLeagueState(
  roomId: string,
  viewerUid: string,
  mutator: (current: { room: Room; libertadores?: LibertadoresState }) => {
    room: Room;
    libertadores?: LibertadoresState;
  } | null
): Promise<{ applied: boolean; room?: Room; libertadores?: LibertadoresState }> {
  const ref = leagueStateDocRef(roomId);
  const outcome = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return null;

    const current = snap.data() as OnlineLeagueStatePayload;
    const hydratedRoom = hydrateRoomForViewer(current.room, viewerUid);
    const hydratedLib = current.libertadores
      ? hydrateLibertadoresForViewer(current.libertadores, viewerUid)
      : undefined;

    const next = mutator({
      room: hydratedRoom,
      libertadores: hydratedLib,
    });
    if (!next) return null;

    const nextVersion = (current.syncVersion || 1) + 1;
    const cleanRoom = dehydrateRoomForStorage({
      ...next.room,
      onlineRoomId: roomId,
      hostUid: current.hostUid,
      syncVersion: nextVersion,
      isMultiplayerFriendRoom: true,
    });
    const cleanLib = next.libertadores
      ? dehydrateLibertadoresForStorage(next.libertadores)
      : undefined;

    const updatePayload: Record<string, unknown> = {
      syncVersion: nextVersion,
      currentRound: cleanRoom.currentRound,
      totalRounds: cleanRoom.totalRounds,
      status: cleanRoom.status,
      nextTickAt: cleanRoom.nextTickAt,
      room: cleanRoom,
      updatedByUid: viewerUid,
      updatedAt: serverTimestamp(),
    };
    if (cleanRoom.roundMatchWindowEndsAt !== undefined) {
      updatePayload.roundMatchWindowEndsAt = cleanRoom.roundMatchWindowEndsAt;
    }
    if (cleanLib !== undefined) {
      updatePayload.libertadores = cleanLib;
    }

    tx.update(ref, stripUndefinedDeep(updatePayload));
    return {
      room: hydrateRoomForViewer(cleanRoom, viewerUid),
      libertadores: cleanLib ? hydrateLibertadoresForViewer(cleanLib, viewerUid) : undefined,
    };
  });

  if (!outcome) return { applied: false };
  return { applied: true, room: outcome.room, libertadores: outcome.libertadores };
}

export function subscribeOnlineLiveMatch(
  roomId: string,
  fixtureId: string,
  onData: (doc: OnlineLiveMatchDoc | null) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    liveMatchDocRef(roomId, fixtureId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as OnlineLiveMatchDoc);
    },
    (err) => {
      if (onError) onError(err);
      else console.warn('Erro ao sincronizar partida ao vivo:', err.message);
    }
  );
}

export async function publishOnlineLiveMatchSnapshot(
  roomId: string,
  fixtureId: string,
  uid: string,
  payload: Omit<OnlineLiveMatchDoc, 'roomId' | 'fixtureId' | 'updatedByUid' | 'updatedAt'>
): Promise<void> {
  const ref = liveMatchDocRef(roomId, fixtureId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const trimmedEvents =
      payload.events.length > 60 ? payload.events.slice(-60) : payload.events;
    if (!snap.exists()) {
      tx.set(
        ref,
        stripUndefinedDeep({
          ...payload,
          events: trimmedEvents,
          roomId,
          fixtureId,
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        })
      );
      return;
    }

    const existing = snap.data() as OnlineLiveMatchDoc;
    // Preserve any fresher away manager tactical/2x/halftime updates when authority pushes a tick
    const keepAwayUpdate =
      existing.awayUid &&
      existing.awayUid !== existing.authorityUid &&
      (existing.awayPendingTacticsAt ?? 0) > (payload.awayPendingTacticsAt ?? 0);

    tx.set(
      ref,
      stripUndefinedDeep({
        ...payload,
        events: trimmedEvents,
        agreed2xAway: existing.awayUid ? existing.agreed2xAway : payload.agreed2xAway,
        halftimeReadyAway: existing.awayUid ? existing.halftimeReadyAway : payload.halftimeReadyAway,
        awayPendingTactics: keepAwayUpdate
          ? existing.awayPendingTactics
          : payload.awayPendingTactics,
        awayPendingOnPitchIds: keepAwayUpdate
          ? existing.awayPendingOnPitchIds
          : payload.awayPendingOnPitchIds,
        awayPendingSubsUsed: keepAwayUpdate
          ? existing.awayPendingSubsUsed
          : payload.awayPendingSubsUsed,
        awayPendingTacticsAt: keepAwayUpdate
          ? existing.awayPendingTacticsAt
          : payload.awayPendingTacticsAt,
        seq: Math.max(payload.seq, (existing.seq ?? 0) + 1),
        roomId,
        fixtureId,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      })
    );
  });
}

export async function submitAwayLiveMatchPatch(
  roomId: string,
  fixtureId: string,
  uid: string,
  patch: Partial<
    Pick<
      OnlineLiveMatchDoc,
      | 'awayTactics'
      | 'awayPendingTactics'
      | 'awayPendingOnPitchIds'
      | 'awayPendingSubsUsed'
      | 'awayPendingTacticsAt'
      | 'agreed2xAway'
      | 'halftimeReadyAway'
    >
  >
): Promise<void> {
  const ref = liveMatchDocRef(roomId, fixtureId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const existing = snap.data() as OnlineLiveMatchDoc;
    tx.update(
      ref,
      stripUndefinedDeep({
        ...patch,
        seq: (existing.seq ?? 0) + 1,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      })
    );
  });
}

export async function ensureLiveMatchExists(
  roomId: string,
  fixtureId: string,
  docData: OnlineLiveMatchDoc
): Promise<void> {
  const ref = liveMatchDocRef(roomId, fixtureId);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(
      ref,
      stripUndefinedDeep({
        ...docData,
        roomId,
        fixtureId,
        updatedAt: serverTimestamp(),
      })
    );
  }
}
