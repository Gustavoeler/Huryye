import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  AdminPlayerDoc,
  ChampionsFormat,
  FeedbackCategory,
  FeedbackReportDoc,
  FeedbackStatus,
  MarketRule,
  PlayerContactDoc,
  PlayerRegistrationDoc,
  PrizeEventDoc,
  RoomFormat,
  ScheduleMode,
  TeamSizeMode,
} from '../types/game';

export const ADMIN_EMAIL = 'guhzin75@gmail.com';
export const ADMIN_EMAILS = ['guhzin75@gmail.com'];

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Verifique sua conexão com o Firebase.');
    }
  }
}

export function isVerifiedAdminUser(user: User | null): boolean {
  if (!user) return false;
  const email = user.email?.trim().toLowerCase() ?? '';
  return ADMIN_EMAILS.includes(email) && user.emailVerified === true;
}

export interface AuthErrorDetails {
  code: string;
  message: string;
  canOpenNewTab: boolean;
}

export function describeGoogleAuthError(err: unknown): AuthErrorDetails {
  const rawCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const code =
    rawCode ||
    (rawMessage.match(/auth\/[a-z0-9-]+/i)?.[0] ?? 'unknown');

  if (code.includes('popup-closed-by-user')) {
    return {
      code,
      message: 'Login cancelado. Clique novamente para entrar com sua conta Google.',
      canOpenNewTab: false,
    };
  }
  if (code.includes('cancelled-popup-request')) {
    return {
      code,
      message: 'Já existe uma tentativa de login em andamento. Aguarde e tente novamente.',
      canOpenNewTab: false,
    };
  }
  if (code.includes('popup-blocked')) {
    return {
      code,
      message:
        'O navegador bloqueou a janela pop-up do Google. Libere os pop-ups para este site ou abra o app em uma nova aba para entrar.',
      canOpenNewTab: true,
    };
  }
  if (code.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'domínio atual';
    return {
      code,
      message: `Domínio (${host}) não autorizado no Firebase Authentication. Adicione este domínio nas configurações do Firebase.`,
      canOpenNewTab: false,
    };
  }
  if (code.includes('operation-not-allowed')) {
    return {
      code,
      message: 'O provedor Google não está ativado no Firebase Authentication deste projeto.',
      canOpenNewTab: false,
    };
  }
  if (code.includes('network-request-failed')) {
    return {
      code,
      message: 'Sem conexão com os servidores do Google. Verifique sua internet e tente novamente.',
      canOpenNewTab: false,
    };
  }

  return {
    code,
    message: `Não foi possível entrar com Google (${code}). Verifique se pop-ups estão liberados ou abra em uma nova aba.`,
    canOpenNewTab: true,
  };
}

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function sanitizeString(value: string, maxLength: number, fallback: string): string {
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed.length > 0 ? trimmed : fallback;
}

export function normalizeHttpsUrl(rawUrl: string): { valid: boolean; value: string; error?: string } {
  const trimmed = rawUrl.trim().slice(0, 240);
  if (!trimmed) return { valid: true, value: '' };
  if (!trimmed.startsWith('https://')) {
    return {
      valid: false,
      value: trimmed,
      error: 'O link do grupo WhatsApp deve começar com https:// (ex: https://chat.whatsapp.com/...).',
    };
  }
  return { valid: true, value: trimmed };
}

export interface RemoteAppConfig {
  prizeValueText: string;
  prizeHeadline: string;
  whatsappGroupUrl: string;
  whatsappLabel: string;
  libertadoresBonusBaseM: number;
  libertadoresBonusStepXM: number;
  updatedByUid?: string;
  updatedAt?: Timestamp;
}

export interface RemoteRoomDoc {
  roomId: string;
  inviteCode: string;
  name: string;
  hostUid: string;
  hostName: string;
  competition: 'BRASILEIRAO' | 'CHAMPIONS';
  format: RoomFormat;
  scheduleMode: ScheduleMode;
  matchDurationMinutes: 3 | 5 | 10;
  marketRule: MarketRule;
  maxPlayers: number;
  startingBudgetM?: number;
  teamSize?: TeamSizeMode;
  hostIsPlaying?: boolean;
  eventId?: string;
  eventRoomNumber?: number;
  championsFormat?: ChampionsFormat;
  isPrizeEvent?: boolean;
  memberCount: number;
  memberUids: string[];
  status: 'LOBBY' | 'AUCTION' | 'IN_PROGRESS' | 'FINISHED';
  isPublic: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RemoteRoomMemberDoc {
  uid: string;
  displayName: string;
  userCode: string;
  clubFullName: string;
  clubShortName: string;
  clubSigla: string;
  primaryColor: string;
  readyForAuction: boolean;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export async function syncUserProfileDocs(
  user: User,
  displayName: string,
  userCode: string,
  favoriteClubName = ''
): Promise<void> {
  const safeName = sanitizeString(displayName, 40, 'Técnico Copa');
  const safeCode = sanitizeString(userCode, 20, `CM-${user.uid.slice(0, 6).toUpperCase()}`);
  const safeClub = favoriteClubName.trim().slice(0, 40);
  const safeEmail = sanitizeString(user.email || 'usuario@google.com', 120, 'usuario@google.com');

  const publicPath = `users/${user.uid}/public/profile`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'public', 'profile'), {
      uid: user.uid,
      displayName: safeName,
      userCode: safeCode,
      favoriteClubName: safeClub,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, publicPath);
  }

  const privatePath = `users/${user.uid}/private/info`;
  try {
    const privRef = doc(db, 'users', user.uid, 'private', 'info');
    const existing = await getDoc(privRef);
    if (!existing.exists()) {
      await setDoc(privRef, {
        uid: user.uid,
        email: safeEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (existing.data()?.email !== safeEmail) {
      await updateDoc(privRef, {
        email: safeEmail,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }
}

export function subscribeAppConfig(
  onData: (config: RemoteAppConfig | null) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'appConfig/global';
  const ref = doc(db, 'appConfig', 'global');
  return onSnapshot(
    ref,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(snapshot.data() as RemoteAppConfig);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export async function saveAppConfig(
  user: User,
  payload: Omit<RemoteAppConfig, 'updatedByUid' | 'updatedAt'>
): Promise<void> {
  if (!isVerifiedAdminUser(user)) {
    throw new Error('Apenas a conta de administrador autorizada pode editar o prêmio e o grupo.');
  }
  const urlCheck = normalizeHttpsUrl(payload.whatsappGroupUrl);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.error || 'Link do WhatsApp inválido.');
  }

  const path = 'appConfig/global';
  try {
    await setDoc(doc(db, 'appConfig', 'global'), {
      prizeValueText: sanitizeString(payload.prizeValueText, 40, 'R$ 1.000,00'),
      prizeHeadline: sanitizeString(
        payload.prizeHeadline,
        100,
        'Participe de evento e concorra a prêmio'
      ),
      whatsappGroupUrl: urlCheck.value,
      whatsappLabel: sanitizeString(payload.whatsappLabel, 50, 'Entrar no Grupo do WhatsApp'),
      libertadoresBonusBaseM: Math.max(0, Math.min(500, Number(payload.libertadoresBonusBaseM) || 30)),
      libertadoresBonusStepXM: Math.max(0, Math.min(200, Number(payload.libertadoresBonusStepXM) || 15)),
      updatedByUid: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function generateSixCharCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export interface CreateRemoteRoomParams {
  name: string;
  competition: 'BRASILEIRAO' | 'CHAMPIONS';
  format: RoomFormat;
  scheduleMode: ScheduleMode;
  matchDurationMinutes: 3 | 5 | 10;
  marketRule: MarketRule;
  maxPlayers: number;
  startingBudgetM?: number;
  teamSize?: TeamSizeMode;
  hostIsPlaying?: boolean;
  isPublic: boolean;
  eventId?: string;
  eventRoomNumber?: number;
  championsFormat?: ChampionsFormat;
  isPrizeEvent?: boolean;
}

export async function createMultiplayerRoom(
  user: User,
  displayName: string,
  userCode: string,
  params: CreateRemoteRoomParams
): Promise<RemoteRoomDoc> {
  let inviteCode = generateSixCharCode();
  for (let attempt = 0; attempt < 4; attempt++) {
    const checkRef = doc(db, 'rooms', inviteCode);
    try {
      const snap = await getDoc(checkRef);
      if (!snap.exists()) break;
      inviteCode = generateSixCharCode();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `rooms/${inviteCode}`);
    }
  }

  const safeName = sanitizeString(params.name, 48, `Sala ${inviteCode}`);
  const safeHost = sanitizeString(displayName, 40, 'Técnico Anfitrião');
  const safeCode = sanitizeString(userCode, 20, `CM-${user.uid.slice(0, 6).toUpperCase()}`);
  const maxPlayers = Math.max(2, Math.min(12, Math.round(params.maxPlayers || 12)));
  const startingBudgetM = Math.max(100, Math.min(2000, Math.round(params.startingBudgetM ?? 500)));
  const teamSize: TeamSizeMode = params.teamSize === 5 ? 5 : 11;
  const hostIsPlaying = params.hostIsPlaying === false && isVerifiedAdminUser(user) ? false : true;

  const roomPayload: RemoteRoomDoc = {
    roomId: inviteCode,
    inviteCode,
    name: safeName,
    hostUid: user.uid,
    hostName: safeHost,
    competition: params.competition,
    format: params.format,
    scheduleMode: params.scheduleMode,
    matchDurationMinutes: params.matchDurationMinutes,
    marketRule: params.marketRule,
    maxPlayers,
    startingBudgetM,
    teamSize,
    hostIsPlaying,
    ...(params.eventId ? { eventId: params.eventId } : {}),
    ...(params.eventRoomNumber ? { eventRoomNumber: params.eventRoomNumber } : {}),
    ...(params.championsFormat ? { championsFormat: params.championsFormat } : {}),
    ...(typeof params.isPrizeEvent === 'boolean' ? { isPrizeEvent: params.isPrizeEvent } : {}),
    memberCount: hostIsPlaying ? 1 : 0,
    memberUids: hostIsPlaying ? [user.uid] : [],
    status: 'LOBBY',
    isPublic: params.isPublic,
  };

  const roomRef = doc(db, 'rooms', inviteCode);
  const batch = writeBatch(db);
  batch.set(roomRef, {
    ...roomPayload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (hostIsPlaying) {
    const memberRef = doc(db, 'rooms', inviteCode, 'members', user.uid);
    batch.set(memberRef, {
      uid: user.uid,
      displayName: safeHost,
      userCode: safeCode,
      clubFullName: 'A Definir',
      clubShortName: 'A DEFINIR',
      clubSigla: 'NEW',
      primaryColor: '#059669',
      readyForAuction: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${inviteCode}`);
  }

  return roomPayload;
}

export async function joinMultiplayerRoomByCode(
  user: User,
  displayName: string,
  userCode: string,
  rawInviteCode: string
): Promise<{ ok: true; room: RemoteRoomDoc } | { ok: false; error: string }> {
  const cleanCode = rawInviteCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
    return {
      ok: false,
      error: 'Informe um código de sala válido com 6 caracteres (letras e números).',
    };
  }

  const roomRef = doc(db, 'rooms', cleanCode);
  let roomSnap;
  try {
    roomSnap = await getDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `rooms/${cleanCode}`);
  }

  if (!roomSnap.exists()) {
    return {
      ok: false,
      error: `Nenhuma sala encontrada com o código ${cleanCode}.`,
    };
  }

  const roomData = roomSnap.data() as RemoteRoomDoc;
  if (roomData.memberUids.includes(user.uid)) {
    return { ok: true, room: roomData };
  }
  if (roomData.status === 'FINISHED') {
    return { ok: false, error: 'Esta sala já encerrou a temporada.' };
  }
  if (roomData.memberCount >= roomData.maxPlayers) {
    return { ok: false, error: 'Esta sala já está lotada.' };
  }

  const safeName = sanitizeString(displayName, 40, 'Técnico Convidado');
  const safeCode = sanitizeString(userCode, 20, `CM-${user.uid.slice(0, 6).toUpperCase()}`);
  const nextMemberUids = [...roomData.memberUids, user.uid];

  const memberRef = doc(db, 'rooms', cleanCode, 'members', user.uid);
  const batch = writeBatch(db);
  batch.update(roomRef, {
    memberUids: nextMemberUids,
    memberCount: nextMemberUids.length,
    updatedAt: serverTimestamp(),
  });
  batch.set(memberRef, {
    uid: user.uid,
    displayName: safeName,
    userCode: safeCode,
    clubFullName: 'A Definir',
    clubShortName: 'A DEFINIR',
    clubSigla: 'NEW',
    primaryColor: '#059669',
    readyForAuction: false,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${cleanCode}`);
  }

  return {
    ok: true,
    room: {
      ...roomData,
      memberUids: nextMemberUids,
      memberCount: nextMemberUids.length,
    },
  };
}

export async function updateRoomMemberClub(
  roomId: string,
  user: User,
  params: {
    displayName: string;
    clubFullName: string;
    clubShortName: string;
    clubSigla: string;
    primaryColor: string;
    readyForAuction: boolean;
  }
): Promise<void> {
  const path = `rooms/${roomId}/members/${user.uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'members', user.uid), {
      displayName: sanitizeString(params.displayName, 40, 'Técnico'),
      clubFullName: sanitizeString(params.clubFullName, 40, 'Clube Futebol'),
      clubShortName: sanitizeString(params.clubShortName, 18, 'CLUBE'),
      clubSigla: sanitizeString(params.clubSigla.toUpperCase(), 4, 'CLU'),
      primaryColor: sanitizeString(params.primaryColor, 12, '#059669'),
      readyForAuction: Boolean(params.readyForAuction),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRemoteRoomStatus(
  roomId: string,
  status: 'LOBBY' | 'AUCTION' | 'IN_PROGRESS' | 'FINISHED'
): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribePublicRooms(
  onData: (rooms: RemoteRoomDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'rooms';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as RemoteRoomDoc)
        .filter((r) => r.status !== 'FINISHED');
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeMyRooms(
  uid: string,
  onData: (rooms: RemoteRoomDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'rooms';
  const q = query(
    collection(db, path),
    where('memberUids', 'array-contains', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as RemoteRoomDoc));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeHostedRooms(
  uid: string,
  onData: (rooms: RemoteRoomDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'rooms';
  const q = query(
    collection(db, path),
    where('hostUid', '==', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as RemoteRoomDoc));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeRoomMembers(
  roomId: string,
  onData: (members: RemoteRoomMemberDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `rooms/${roomId}/members`;
  const q = query(collection(db, 'rooms', roomId, 'members'), limit(12));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as RemoteRoomMemberDoc));
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

// --- PLAYER CONTACTS (PHONE / WHATSAPP) ---

export function extractPhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 13);
}

export function formatBrazilianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export function isValidBrazilianPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

export function buildWhatsAppDirectUrl(phone: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }
  return `https://wa.me/${digits}`;
}

export async function getMyPlayerContact(user: User): Promise<PlayerContactDoc | null> {
  const path = `playerContacts/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'playerContacts', user.uid));
    if (!snap.exists()) return null;
    return snap.data() as PlayerContactDoc;
  } catch (error) {
    console.warn('Could not read own playerContact:', error);
    return null;
  }
}

export async function saveUserPhoneContact(
  user: User,
  params: {
    displayName: string;
    userCode: string;
    phone: string;
    favoriteClubName?: string;
  }
): Promise<PlayerContactDoc> {
  const path = `playerContacts/${user.uid}`;
  const formattedPhone = formatBrazilianPhone(params.phone).slice(0, 24);
  if (!isValidBrazilianPhone(formattedPhone)) {
    throw new Error('Informe um número válido com DDD (ex: (11) 99999-9999).');
  }
  const email = sanitizeString(user.email || `${user.uid}@copamanager.app`, 120, 'sem-email@copamanager.app');
  const displayName = sanitizeString(params.displayName, 40, 'Técnico');
  const userCode = sanitizeString(params.userCode, 20, `CM-${user.uid.slice(0, 6).toUpperCase()}`);
  const favoriteClubName = (params.favoriteClubName || '').trim().slice(0, 40);

  try {
    const contactRef = doc(db, 'playerContacts', user.uid);
    const existing = await getDoc(contactRef);
    const payload = {
      uid: user.uid,
      displayName,
      userCode,
      email,
      phone: formattedPhone,
      favoriteClubName,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(contactRef, payload);

    // Mirror phone into users/{uid}/private/info if it exists
    try {
      const privRef = doc(db, 'users', user.uid, 'private', 'info');
      const privSnap = await getDoc(privRef);
      if (privSnap.exists()) {
        await updateDoc(privRef, {
          email,
          phone: formattedPhone,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-blocking secondary mirror
    }

    return {
      uid: user.uid,
      displayName,
      userCode,
      email,
      phone: formattedPhone,
      favoriteClubName,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPlayerContacts(): Promise<PlayerContactDoc[]> {
  const path = 'playerContacts';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PlayerContactDoc)
      .sort((a, b) => {
        const ta =
          a.updatedAt instanceof Timestamp
            ? a.updatedAt.toMillis()
            : 0;
        const tb =
          b.updatedAt instanceof Timestamp
            ? b.updatedAt.toMillis()
            : 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// --- BUGS, PROBLEMS, FEEDBACK & SUGGESTIONS ---

function makeReportId(uid: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `fb_${Date.now().toString(36)}_${uid.slice(0, 6)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export async function submitFeedbackReport(
  user: User,
  params: {
    userName: string;
    userCode: string;
    userPhone?: string;
    category: FeedbackCategory;
    title: string;
    description: string;
    screenContext?: string;
  }
): Promise<FeedbackReportDoc> {
  const reportId = makeReportId(user.uid);
  const path = `feedbackReports/${reportId}`;
  const title = params.title.trim().slice(0, 80);
  const description = params.description.trim().slice(0, 1000);
  if (title.length < 3) {
    throw new Error('Escreva um título curto com pelo menos 3 caracteres.');
  }
  if (description.length < 5) {
    throw new Error('Descreva o bug, problema ou feedback com pelo menos 5 caracteres.');
  }

  const userName = sanitizeString(params.userName, 40, 'Técnico');
  const userCode = sanitizeString(params.userCode, 20, `CM-${user.uid.slice(0, 6).toUpperCase()}`);
  const userPhone = (params.userPhone || '').trim().slice(0, 24);
  const screenContext = (params.screenContext || '').trim().slice(0, 60);

  const payload = {
    reportId,
    uid: user.uid,
    userName,
    userCode,
    userPhone,
    category: params.category,
    title,
    description,
    screenContext,
    status: 'ABERTO' as FeedbackStatus,
    adminNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'feedbackReports', reportId), payload);
    return {
      ...payload,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchFeedbackReports(
  user: User,
  isAdmin: boolean
): Promise<FeedbackReportDoc[]> {
  const path = 'feedbackReports';
  try {
    const q = isAdmin
      ? query(collection(db, path), limit(200))
      : query(collection(db, path), where('uid', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as FeedbackReportDoc)
      .sort((a, b) => {
        const ta = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateFeedbackReportStatus(
  reportId: string,
  status: FeedbackStatus,
  adminNote: string
): Promise<void> {
  const path = `feedbackReports/${reportId}`;
  try {
    await updateDoc(doc(db, 'feedbackReports', reportId), {
      status,
      adminNote: adminNote.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFeedbackReport(reportId: string): Promise<void> {
  const path = `feedbackReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'feedbackReports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- ADMIN PLAYERS DIRECTORY & LOGIN HISTORY ---

export interface AdminPlayerSessionPayload {
  displayName: string;
  userCode: string;
  favoriteClubName?: string;
  clubOvr?: number;
  clubAvgAge?: number;
  clubPlayersCount?: number;
  clubBudgetM?: number;
  activeRoomCode?: string;
  activeRoomName?: string;
  lastScreen?: string;
}

function clampNum(val: number | undefined, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, Math.round(n * 10) / 10));
}

export async function recordAdminPlayerLogin(
  user: User,
  params: AdminPlayerSessionPayload
): Promise<void> {
  if (!user.emailVerified) return;
  const ref = doc(db, 'adminPlayers', user.uid);
  const email = sanitizeString(user.email || `${user.uid}@copamanager.app`, 120, 'sem-email@copamanager.app');
  const displayName = sanitizeString(params.displayName, 40, 'Técnico');
  const userCode = sanitizeString(params.userCode, 20, `CM-${user.uid.slice(0, 6).toUpperCase()}`);
  const favoriteClubName = (params.favoriteClubName || '').trim().slice(0, 48);
  const activeRoomCode = (params.activeRoomCode || '').trim().slice(0, 16);
  const activeRoomName = (params.activeRoomName || '').trim().slice(0, 48);
  const lastScreen = (params.lastScreen || 'LOBBY').trim().slice(0, 40);
  const clubOvr = clampNum(params.clubOvr, 0, 120, 0);
  const clubAvgAge = clampNum(params.clubAvgAge, 0, 60, 0);
  const clubPlayersCount = Math.round(clampNum(params.clubPlayersCount, 0, 80, 0));
  const clubBudgetM = clampNum(params.clubBudgetM, -1000, 100000, 0);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        userCode,
        email,
        favoriteClubName,
        clubOvr,
        clubAvgAge,
        clubPlayersCount,
        clubBudgetM,
        activeRoomCode,
        activeRoomName,
        lastScreen,
        loginCount: 1,
        firstLoginAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const prev = snap.data() as Partial<AdminPlayerDoc>;
      const prevCount = typeof prev.loginCount === 'number' && prev.loginCount >= 1 ? Math.floor(prev.loginCount) : 1;
      await updateDoc(ref, {
        displayName,
        userCode,
        email,
        favoriteClubName: favoriteClubName || prev.favoriteClubName || '',
        clubOvr: clubOvr > 0 ? clubOvr : clampNum(prev.clubOvr, 0, 120, 0),
        clubAvgAge: clubAvgAge > 0 ? clubAvgAge : clampNum(prev.clubAvgAge, 0, 60, 0),
        clubPlayersCount: clubPlayersCount > 0 ? clubPlayersCount : Math.round(clampNum(prev.clubPlayersCount, 0, 80, 0)),
        clubBudgetM: clubPlayersCount > 0 ? clubBudgetM : clampNum(prev.clubBudgetM, -1000, 100000, 0),
        activeRoomCode: activeRoomCode || prev.activeRoomCode || '',
        activeRoomName: activeRoomName || prev.activeRoomName || '',
        lastScreen,
        loginCount: Math.min(1000000, prevCount + 1),
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Falha ao registrar sessão do jogador no painel ADM:', err);
  }
}

export async function updateAdminPlayerSnapshot(
  user: User,
  params: AdminPlayerSessionPayload
): Promise<void> {
  if (!user.emailVerified) return;
  const ref = doc(db, 'adminPlayers', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await recordAdminPlayerLogin(user, params);
      return;
    }
    const prev = snap.data() as Partial<AdminPlayerDoc>;
    const prevCount = typeof prev.loginCount === 'number' && prev.loginCount >= 1 ? Math.floor(prev.loginCount) : 1;
    await updateDoc(ref, {
      displayName: sanitizeString(params.displayName, 40, prev.displayName || 'Técnico'),
      userCode: sanitizeString(params.userCode, 20, prev.userCode || `CM-${user.uid.slice(0, 6).toUpperCase()}`),
      email: sanitizeString(user.email || prev.email || `${user.uid}@copamanager.app`, 120, 'sem-email@copamanager.app'),
      favoriteClubName: (params.favoriteClubName ?? prev.favoriteClubName ?? '').trim().slice(0, 48),
      clubOvr: clampNum(params.clubOvr ?? prev.clubOvr, 0, 120, 0),
      clubAvgAge: clampNum(params.clubAvgAge ?? prev.clubAvgAge, 0, 60, 0),
      clubPlayersCount: Math.round(clampNum(params.clubPlayersCount ?? prev.clubPlayersCount, 0, 80, 0)),
      clubBudgetM: clampNum(params.clubBudgetM ?? prev.clubBudgetM, -1000, 100000, 0),
      activeRoomCode: (params.activeRoomCode ?? prev.activeRoomCode ?? '').trim().slice(0, 16),
      activeRoomName: (params.activeRoomName ?? prev.activeRoomName ?? '').trim().slice(0, 48),
      lastScreen: (params.lastScreen ?? prev.lastScreen ?? 'LOBBY').trim().slice(0, 40),
      loginCount: prevCount,
      lastLoginAt: prev.lastLoginAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Falha ao atualizar snapshot do clube no painel ADM:', err);
  }
}

export async function fetchAdminPlayers(): Promise<AdminPlayerDoc[]> {
  const path = 'adminPlayers';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AdminPlayerDoc)
      .sort((a, b) => {
        const ta = a.lastLoginAt instanceof Timestamp ? a.lastLoginAt.toMillis() : 0;
        const tb = b.lastLoginAt instanceof Timestamp ? b.lastLoginAt.toMillis() : 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllRoomsAdmin(): Promise<RemoteRoomDoc[]> {
  const path = 'rooms';
  try {
    const q = query(collection(db, path), limit(120));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as RemoteRoomDoc)
      .sort((a, b) => {
        const ta = a.updatedAt instanceof Timestamp ? a.updatedAt.toMillis() : 0;
        const tb = b.updatedAt instanceof Timestamp ? b.updatedAt.toMillis() : 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchRoomMembersAdmin(roomId: string): Promise<RemoteRoomMemberDoc[]> {
  const path = `rooms/${roomId}/members`;
  try {
    const snap = await getDocs(collection(db, 'rooms', roomId, 'members'));
    return snap.docs.map((d) => d.data() as RemoteRoomMemberDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateRoomAdmin(
  roomId: string,
  patch: Partial<Pick<RemoteRoomDoc, 'status' | 'isPublic' | 'name'>>
): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.status) payload.status = patch.status;
    if (typeof patch.isPublic === 'boolean') payload.isPublic = patch.isPublic;
    if (typeof patch.name === 'string' && patch.name.trim().length > 0) {
      payload.name = sanitizeString(patch.name, 48, 'Sala');
    }
    await updateDoc(doc(db, 'rooms', roomId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRoomAdmin(roomId: string): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- PRIZE EVENTS (1..6 BRASILEIRÃO ROOMS -> CHAMPIONS) ---

export function computeChampionsPlan(roomCount: number): {
  roomCount: number;
  qualifiedPerRoom: number;
  totalQualified: number;
  championsFormat: ChampionsFormat;
  championsStageLabel: string;
  explanation: string;
} {
  const count = Math.max(1, Math.min(6, Math.round(roomCount || 6)));
  const qualifiedPerRoom = 4;
  const totalQualified = count * qualifiedPerRoom;

  if (count === 6) {
    return {
      roomCount: 6,
      qualifiedPerRoom,
      totalQualified,
      championsFormat: 'GROUPS_AND_KNOCKOUT',
      championsStageLabel: 'Fase de Grupos (6 grupos de 4) → Mata-Mata',
      explanation: '6 Brasileirões classificam os 4 melhores de cada sala (24 times). Na Champions: 6 grupos de 4 times e depois Mata-Mata até a Final.',
    };
  }
  if (count === 5) {
    return {
      roomCount: 5,
      qualifiedPerRoom,
      totalQualified,
      championsFormat: 'GROUPS_AND_KNOCKOUT',
      championsStageLabel: 'Fase de Grupos (5 grupos de 4) → Mata-Mata',
      explanation: '5 Brasileirões classificam 20 times (Top 4 de cada sala). Como há times suficientes, a Champions tem Fase de Grupos (5 grupos de 4) e depois Mata-Mata.',
    };
  }
  if (count === 4) {
    return {
      roomCount: 4,
      qualifiedPerRoom,
      totalQualified,
      championsFormat: 'GROUPS_AND_KNOCKOUT',
      championsStageLabel: 'Fase de Grupos (4 grupos de 4) → Quartas → Final',
      explanation: '4 Brasileirões classificam 16 times (Top 4 de cada sala). Na Champions: 4 grupos de 4 times e os 2 melhores de cada avançam para Quartas, Semi e Final.',
    };
  }
  if (count === 3) {
    return {
      roomCount: 3,
      qualifiedPerRoom,
      totalQualified,
      championsFormat: 'GROUPS_AND_KNOCKOUT',
      championsStageLabel: 'Fase de Grupos (3 grupos de 4) → Mata-Mata',
      explanation: '3 Brasileirões classificam 12 times (Top 4 de cada sala). Na Champions: 3 grupos de 4 times e os melhores avançam para o Mata-Mata até a Final.',
    };
  }
  if (count === 2) {
    return {
      roomCount: 2,
      qualifiedPerRoom,
      totalQualified,
      championsFormat: 'KNOCKOUT_ONLY',
      championsStageLabel: 'Direto no Mata-Mata (Quartas → Semi → Final)',
      explanation: '2 Brasileirões classificam 8 times (Top 4 de cada sala). Vai direto para o Mata-Mata da Champions começando nas Quartas de Final.',
    };
  }
  return {
    roomCount: 1,
    qualifiedPerRoom,
    totalQualified,
    championsFormat: 'KNOCKOUT_ONLY',
    championsStageLabel: 'Direto no Mata-Mata (Semifinal → Final)',
    explanation: '1 Brasileirão classifica o G4 (4 melhores). Vai direto para o Mata-Mata da Champions com Semifinal e Final valendo o prêmio.',
  };
}

export interface CreatePrizeEventParams {
  name: string;
  prizeText: string;
  roomCount: 1 | 2 | 3 | 4 | 5 | 6;
  format: RoomFormat;
  scheduleMode: ScheduleMode;
  matchDurationMinutes: 3 | 5 | 10;
  marketRule: MarketRule;
  maxPlayers: number;
  startingBudgetM: number;
  teamSize: TeamSizeMode;
  isPublic: boolean;
}

export async function createPrizeEventWithRooms(
  user: User,
  displayName: string,
  userCode: string,
  params: CreatePrizeEventParams
): Promise<{ event: PrizeEventDoc; rooms: RemoteRoomDoc[] }> {
  if (!isVerifiedAdminUser(user)) {
    throw new Error('Apenas guhzin75@gmail.com pode criar eventos oficiais com prêmio.');
  }

  const plan = computeChampionsPlan(params.roomCount);
  const eventId = `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`.replace(/[^a-zA-Z0-9_-]/g, '');
  const baseName = sanitizeString(params.name, 40, 'Copa Premiada');
  const prizeText = (params.prizeText || '').trim().slice(0, 40);
  const maxPlayers = Math.max(2, Math.min(12, Math.round(params.maxPlayers || 12)));
  const startingBudgetM = Math.max(100, Math.min(2000, Math.round(params.startingBudgetM || 500)));
  const teamSize: TeamSizeMode = params.teamSize === 5 ? 5 : 11;
  const safeHost = sanitizeString(displayName, 40, 'Administrador');

  const createdRooms: RemoteRoomDoc[] = [];
  for (let i = 1; i <= plan.roomCount; i++) {
    const roomName = sanitizeString(
      plan.roomCount === 1 ? baseName : `${baseName} · Sala ${i}`,
      48,
      `Sala ${i}`
    );
    const room = await createMultiplayerRoom(user, safeHost, userCode, {
      name: roomName,
      competition: 'BRASILEIRAO',
      format: params.format,
      scheduleMode: params.scheduleMode,
      matchDurationMinutes: params.matchDurationMinutes,
      marketRule: params.marketRule,
      maxPlayers,
      startingBudgetM,
      teamSize,
      isPublic: params.isPublic,
      hostIsPlaying: false,
      eventId,
      eventRoomNumber: i,
      championsFormat: plan.championsFormat,
      isPrizeEvent: true,
    });
    createdRooms.push(room);
  }

  const eventPayload: PrizeEventDoc = {
    eventId,
    name: sanitizeString(baseName, 60, 'Copa Premiada'),
    prizeText,
    roomCount: plan.roomCount,
    championsFormat: plan.championsFormat,
    championsStageLabel: plan.championsStageLabel.slice(0, 80),
    qualifiedPerRoom: plan.qualifiedPerRoom,
    totalQualified: plan.totalQualified,
    roomIds: createdRooms.map((r) => r.roomId),
    roomCodes: createdRooms.map((r) => r.inviteCode),
    competition: 'BRASILEIRAO',
    format: params.format,
    scheduleMode: params.scheduleMode,
    matchDurationMinutes: params.matchDurationMinutes,
    marketRule: params.marketRule,
    maxPlayers,
    startingBudgetM,
    teamSize,
    isPublic: params.isPublic,
    hostUid: user.uid,
    hostName: safeHost,
    status: 'ACTIVE',
  };

  try {
    await setDoc(doc(db, 'prizeEvents', eventId), {
      ...eventPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `prizeEvents/${eventId}`);
  }

  return {
    event: {
      ...eventPayload,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    },
    rooms: createdRooms,
  };
}

export async function fetchPrizeEventsAdmin(): Promise<PrizeEventDoc[]> {
  const path = 'prizeEvents';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PrizeEventDoc)
      .sort((a, b) => {
        const ta = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deletePrizeEventWithRooms(event: PrizeEventDoc): Promise<void> {
  try {
    await Promise.all(
      (event.roomIds || []).map((rid) => deleteDoc(doc(db, 'rooms', rid)).catch(() => undefined))
    );
    await deleteDoc(doc(db, 'prizeEvents', event.eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `prizeEvents/${event.eventId}`);
  }
}

// --- ROOM LOOKUP & PLAYER REGISTRATION SPREADSHEET ---

export async function lookupRoomByCode(
  user: User,
  rawInviteCode: string
): Promise<{ ok: true; room: RemoteRoomDoc; alreadyMember: boolean } | { ok: false; error: string }> {
  const cleanCode = rawInviteCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
    return {
      ok: false,
      error: 'Informe um código de sala válido com 6 caracteres (letras e números).',
    };
  }
  try {
    const snap = await getDoc(doc(db, 'rooms', cleanCode));
    if (!snap.exists()) {
      return {
        ok: false,
        error: `Nenhuma sala encontrada com o código ${cleanCode}.`,
      };
    }
    const roomData = snap.data() as RemoteRoomDoc;
    const alreadyMember = roomData.memberUids.includes(user.uid);
    if (!alreadyMember && roomData.status === 'FINISHED') {
      return { ok: false, error: 'Esta sala já encerrou a temporada.' };
    }
    if (!alreadyMember && roomData.memberCount >= roomData.maxPlayers) {
      return { ok: false, error: 'Esta sala já está lotada.' };
    }
    return { ok: true, room: roomData, alreadyMember };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `rooms/${cleanCode}`);
  }
}

export function normalizeInstagramHandle(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/[/?#].*$/, '')
    .replace(/\s+/g, '')
    .replace(/^@+/, '');
  if (!cleaned) return '';
  return `@${cleaned.slice(0, 39)}`;
}

export function buildInstagramUrl(handle: string): string | null {
  const user = handle.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '');
  if (!user) return null;
  return `https://instagram.com/${user}`;
}

export async function getMyPlayerRegistration(userId: string): Promise<PlayerRegistrationDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'playerRegistrations', userId));
    return snap.exists() ? (snap.data() as PlayerRegistrationDoc) : null;
  } catch {
    return null;
  }
}

export async function savePlayerRegistration(
  user: User,
  params: {
    displayName: string;
    age: number;
    whatsapp: string;
    instagram: string;
    userCode: string;
    room: RemoteRoomDoc;
  }
): Promise<PlayerRegistrationDoc> {
  const displayName = params.displayName.trim().slice(0, 60);
  if (displayName.length < 2) {
    throw new Error('Informe seu nome completo (pelo menos 2 letras).');
  }
  const age = Math.round(Number(params.age));
  if (!Number.isFinite(age) || age < 10 || age > 99) {
    throw new Error('Informe uma idade válida entre 10 e 99 anos.');
  }
  const formattedPhone = formatBrazilianPhone(params.whatsapp).slice(0, 24);
  if (!isValidBrazilianPhone(formattedPhone)) {
    throw new Error('Informe um WhatsApp válido com DDD (ex: (11) 99999-9999).');
  }
  const instagram = normalizeInstagramHandle(params.instagram);
  if (instagram.length < 2) {
    throw new Error('Informe seu @ do Instagram (ex: @seunome).');
  }

  const email = sanitizeString(user.email || `${user.uid}@copamanager.app`, 120, 'sem-email@copamanager.app');
  const userCode = sanitizeString(params.userCode, 20, `CM-${user.uid.slice(0, 6).toUpperCase()}`);
  const ref = doc(db, 'playerRegistrations', user.uid);
  const path = `playerRegistrations/${user.uid}`;

  try {
    const existing = await getDoc(ref);
    const payload = {
      uid: user.uid,
      displayName,
      age,
      whatsapp: formattedPhone,
      instagram,
      email,
      userCode,
      roomId: params.room.roomId.slice(0, 16),
      roomName: params.room.name.slice(0, 48),
      inviteCode: params.room.inviteCode.slice(0, 16),
      eventId: (params.room.eventId || '').slice(0, 128),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);

    // Mirror WhatsApp into playerContacts so existing contact lists stay in sync
    try {
      await saveUserPhoneContact(user, {
        displayName: displayName.slice(0, 40),
        userCode,
        phone: formattedPhone,
      });
    } catch {
      // Non-blocking secondary mirror
    }

    return {
      ...payload,
      createdAt: existing.exists() ? existing.data().createdAt : Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPlayerRegistrationsAdmin(): Promise<PlayerRegistrationDoc[]> {
  const path = 'playerRegistrations';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PlayerRegistrationDoc)
      .sort((a, b) => {
        const ta = a.updatedAt instanceof Timestamp ? a.updatedAt.toMillis() : 0;
        const tb = b.updatedAt instanceof Timestamp ? b.updatedAt.toMillis() : 0;
        return tb - ta;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
