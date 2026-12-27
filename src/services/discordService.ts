import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { AVATAR_COLORS } from '../lib/constants';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ALLOWED_AUDIO_MIMES,
  type AllowedAudioMime,
  type AudioClipDoc,
  type AudioScopeKind,
  type ChannelDoc,
  type ChannelType,
  LIMITS,
  type SdpPayload,
  type ServerDoc,
  type ServerIconKey,
  type UserProfile,
  type UserStatus,
} from '../types/app';
import { formatDuration } from '../lib/notifications';

function cleanId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

function makeFriendCode(uid: string): string {
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase().padEnd(4, 'X');
  const num = String((Date.now() % 9000) + 1000);
  return `EVL-${suffix}${num.slice(0, 2)}`;
}

function makeInviteCode(name: string): string {
  const stem = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'EVIL';
  const rand = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  return `${stem}-${rand.padEnd(4, '7')}`;
}

export function sanitizeUsername(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_.\-]/g, '_').slice(0, LIMITS.USERNAME_MAX);
  return cleaned.length >= LIMITS.USERNAME_MIN ? cleaned : `evil_${Math.floor(100 + Math.random() * 899)}`;
}

export function sanitizeChannelName(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\-_]/g, '')
    .slice(0, LIMITS.CHANNEL_NAME_MAX);
  return cleaned || 'general';
}

export function deterministicPairId(a: string, b: string): string {
  return [a, b].sort().join('_').slice(0, LIMITS.ID_MAX);
}

/**
 * Ensures public profile (/profiles/{uid}) and isolated private record (/usersPrivate/{uid}) exist on sign-in.
 */
export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const uid = user.uid;
  const profilePath = `profiles/${uid}`;
  const privatePath = `usersPrivate/${uid}`;

  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const baseName = (user.displayName || user.email?.split('@')[0] || 'Evil Member').trim();
    const displayName = baseName.slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Evil Member';
    const rawUsername = user.email?.split('@')[0] || baseName.replace(/\s+/g, '_');
    const username = sanitizeUsername(rawUsername);
    const avatarColor = AVATAR_COLORS[uid.charCodeAt(0) % AVATAR_COLORS.length];
    const photoURL = (user.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX);

    const profileData = {
      uid,
      username,
      usernameLower: username.toLowerCase(),
      displayName,
      friendCode: makeFriendCode(uid),
      bio: '',
      avatarColor,
      photoURL,
      status: 'online' as UserStatus,
      isOnline: true,
      lastSeenAt: serverTimestamp(),
      customStatus: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const privateData = {
      uid,
      email: (user.email || '').slice(0, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'profiles', uid), profileData);
    batch.set(doc(db, 'usersPrivate', uid), privateData);
    await batch.commit();

    return {
      ...profileData,
      lastSeenAt: null,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${profilePath} | ${privatePath}`);
  }
}

export function sanitizePhotoUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) return trimmed.slice(0, LIMITS.PHOTO_URL_MAX);
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= LIMITS.PHOTO_URL_MAX ? trimmed : '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href.slice(0, LIMITS.PHOTO_URL_MAX);
    }
    return '';
  } catch {
    return '';
  }
}

export async function updateUserPresence(uid: string, isOnline: boolean) {
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      isOnline,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Best-effort heartbeat; avoid crashing UI during tab unload/network blip
  }
}

export async function listAllServersForOwner(max = 50): Promise<ServerDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'servers'), limit(max)));
    return snap.docs.map((d) => d.data() as ServerDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'servers');
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    username: string;
    bio: string;
    avatarColor: string;
    bannerColor?: string;
    pronouns?: string;
    photoURL?: string;
    status: UserStatus;
    customStatus: string;
  }
) {
  const username = sanitizeUsername(updates.username);
  const path = `profiles/${uid}`;
  const payload: Record<string, unknown> = {
    displayName: updates.displayName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Evil Member',
    username,
    usernameLower: username.toLowerCase(),
    bio: updates.bio.trim().slice(0, LIMITS.BIO_MAX),
    avatarColor: /^#[0-9a-fA-F]{6}$/.test(updates.avatarColor) ? updates.avatarColor : '#dc2626',
    status: updates.status,
    customStatus: updates.customStatus.trim().slice(0, LIMITS.CUSTOM_STATUS_MAX),
    updatedAt: serverTimestamp(),
  };
  if (updates.bannerColor !== undefined && /^#[0-9a-fA-F]{6}$/.test(updates.bannerColor)) {
    payload.bannerColor = updates.bannerColor;
  }
  if (updates.pronouns !== undefined) {
    payload.pronouns = updates.pronouns.trim().slice(0, 32);
  }
  if (updates.photoURL !== undefined) {
    payload.photoURL = sanitizePhotoUrl(updates.photoURL);
  }
  try {
    await updateDoc(doc(db, 'profiles', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Search/lookup public profile by usernameLower or exact friendCode.
 */
export async function findProfileByQuery(rawQuery: string): Promise<UserProfile | null> {
  const qText = rawQuery.trim();
  if (!qText) return null;
  try {
    const asCode = qText.toUpperCase();
    if (/^[A-Z0-9\-]{4,16}$/.test(asCode) && asCode.includes('-')) {
      const snapCode = await getDocs(
        query(collection(db, 'profiles'), where('friendCode', '==', asCode), limit(1))
      );
      if (!snapCode.empty) return snapCode.docs[0].data() as UserProfile;
    }

    const asUser = qText.toLowerCase().replace(/^@/, '');
    const snapUser = await getDocs(
      query(collection(db, 'profiles'), where('usernameLower', '==', asUser), limit(1))
    );
    if (!snapUser.empty) return snapUser.docs[0].data() as UserProfile;
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}

export async function listDiscoverProfiles(max = 20): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'profiles'), limit(max)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}

export async function sendFriendRequest(sender: UserProfile, target: UserProfile) {
  if (sender.uid === target.uid) {
    throw new Error('You cannot send a friend request to yourself.');
  }
  const reqId = deterministicPairId(sender.uid, target.uid);
  const path = `friendRequests/${reqId}`;
  try {
    const existing = await getDoc(doc(db, 'friendRequests', reqId));
    if (existing.exists()) {
      const status = existing.data().status;
      if (status === 'accepted') throw new Error('You are already friends with this user.');
      if (status === 'pending') throw new Error('A friend request is already pending.');
      // Re-create if previously declined
      await deleteDoc(doc(db, 'friendRequests', reqId));
    }

    const sName = (sender.displayName || 'Evil Member').trim().slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Evil Member';
    const rName = (target.displayName || 'Evil Member').trim().slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Evil Member';
    const sUser = sanitizeUsername(sender.username || sName);
    const rUser = sanitizeUsername(target.username || rName);

    await setDoc(doc(db, 'friendRequests', reqId), {
      id: reqId,
      senderId: sender.uid,
      receiverId: target.uid,
      senderName: sName,
      senderUsername: sUser,
      receiverName: rName,
      receiverUsername: rUser,
      participants: [sender.uid, target.uid].sort(),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('yourself'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondFriendRequest(requestId: string, status: 'accepted' | 'declined') {
  const path = `friendRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeFriendEdge(requestId: string) {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Creates a server in 2 strictly ordered commits to satisfy isServerOwner rule on channels and channel existence rule on messages.
 */
export async function createServer(
  owner: UserProfile,
  opts: {
    name: string;
    iconKey: ServerIconKey;
    accentColor: string;
    description?: string;
    seedWelcomeLinks?: boolean;
  }
): Promise<{ serverId: string; defaultChannelId: string; inviteCode: string }> {
  const serverId = cleanId('srv');
  const serverName = opts.name.trim().slice(0, LIMITS.SERVER_NAME_MAX) || 'EVIL Server';
  const inviteCode = makeInviteCode(serverName);

  // Batch 1: Server doc + Owner member doc + User membership index + Invite lookup
  try {
    const b1 = writeBatch(db);
    b1.set(doc(db, 'servers', serverId), {
      id: serverId,
      name: serverName,
      iconKey: opts.iconKey,
      accentColor: opts.accentColor,
      description: (opts.description || '').trim().slice(0, LIMITS.SERVER_DESC_MAX),
      inviteCode,
      ownerId: owner.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    b1.set(doc(db, 'servers', serverId, 'members', owner.uid), {
      uid: owner.uid,
      serverId,
      displayName: owner.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
      username: owner.username.slice(0, LIMITS.USERNAME_MAX),
      avatarColor: owner.avatarColor,
      photoURL: owner.photoURL.slice(0, LIMITS.PHOTO_URL_MAX),
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    b1.set(doc(db, 'userMemberships', owner.uid, 'servers', serverId), {
      serverId,
      serverName,
      iconKey: opts.iconKey,
      accentColor: opts.accentColor,
      role: 'owner',
      joinedAt: serverTimestamp(),
    });
    b1.set(doc(db, 'inviteLookup', inviteCode), {
      inviteCode,
      serverId,
      serverName,
      createdBy: owner.uid,
      createdAt: serverTimestamp(),
    });
    await b1.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `servers/${serverId}`);
  }

  // Batch 2: Default channels
  const generalId = cleanId('ch');
  const linksId = cleanId('ch');
  const voiceId = cleanId('vc');

  try {
    const b2 = writeBatch(db);
    b2.set(doc(db, 'servers', serverId, 'channels', generalId), {
      id: generalId,
      serverId,
      name: 'general',
      type: 'text',
      topic: 'Main hangout — share links, replies, code snippets, and invite friends.',
      createdBy: owner.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    b2.set(doc(db, 'servers', serverId, 'channels', linksId), {
      id: linksId,
      serverId,
      name: 'links-and-drops',
      type: 'text',
      topic: 'Drop clickable URLs, markdown links, docs, and server invites.',
      createdBy: owner.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    b2.set(doc(db, 'servers', serverId, 'channels', voiceId), {
      id: voiceId,
      serverId,
      name: 'night-lounge',
      type: 'voice',
      topic: 'Voice hangout room',
      createdBy: owner.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await b2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `servers/${serverId}/channels`);
  }

  // Step 3 (optional): Starter welcome messages with real working clickable links
  if (opts.seedWelcomeLinks) {
    try {
      const m1 = cleanId('msg');
      const m2 = cleanId('msg');
      const b3 = writeBatch(db);
      b3.set(doc(db, 'servers', serverId, 'channels', generalId, 'messages', m1), {
        id: m1,
        scopeId: generalId,
        authorId: owner.uid,
        authorName: owner.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
        authorAvatarColor: owner.avatarColor,
        authorPhotoURL: owner.photoURL.slice(0, LIMITS.PHOTO_URL_MAX),
        content: `Welcome to **${serverName}** on EVIL discord! Share this invite code with friends: invite:${inviteCode}\nJump over to #links-and-drops or try **bold**, *italic*, \`inline code\`, and ||hidden spoilers||.`,
        replyToId: '',
        replyToAuthor: '',
        replyToPreview: '',
        pinned: true,
        edited: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      b3.set(doc(db, 'servers', serverId, 'channels', linksId, 'messages', m2), {
        id: m2,
        scopeId: linksId,
        authorId: owner.uid,
        authorName: owner.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
        authorAvatarColor: owner.avatarColor,
        authorPhotoURL: owner.photoURL.slice(0, LIMITS.PHOTO_URL_MAX),
        content: `Clickable links test rack — every link opens cleanly or joins in-app:\n- [MDN Web Docs](https://developer.mozilla.org)\n- https://github.com\n- https://youtube.com`,
        replyToId: '',
        replyToAuthor: '',
        replyToPreview: '',
        pinned: false,
        edited: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await b3.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `servers/${serverId}/channels/${generalId}/messages`);
    }
  }

  return { serverId, defaultChannelId: generalId, inviteCode };
}

export async function joinServerByInviteCode(
  user: UserProfile,
  rawCode: string
): Promise<{ serverId: string; serverName: string }> {
  const code = rawCode.trim().toUpperCase().replace(/^INVITE:/, '').replace(/^https?:\/\/[^/]+\/invite\//, '');
  if (!code || !/^[A-Z0-9\-]{4,20}$/.test(code)) {
    throw new Error('Enter a valid invite code (e.g. SYND-4A2B).');
  }

  try {
    const invSnap = await getDoc(doc(db, 'inviteLookup', code));
    if (!invSnap.exists()) {
      throw new Error('Invite code not found. Double check the code and try again.');
    }
    const { serverId } = invSnap.data() as { serverId: string };
    const srvSnap = await getDoc(doc(db, 'servers', serverId));
    if (!srvSnap.exists()) {
      throw new Error('This server no longer exists.');
    }
    const srv = srvSnap.data() as ServerDoc;

    const existingMem = await getDoc(doc(db, 'servers', serverId, 'members', user.uid));
    if (existingMem.exists()) {
      return { serverId, serverName: srv.name };
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'servers', serverId, 'members', user.uid), {
      uid: user.uid,
      serverId,
      displayName: user.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
      username: user.username.slice(0, LIMITS.USERNAME_MAX),
      avatarColor: user.avatarColor,
      photoURL: user.photoURL.slice(0, LIMITS.PHOTO_URL_MAX),
      role: 'member',
      joinedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'userMemberships', user.uid, 'servers', serverId), {
      serverId,
      serverName: srv.name,
      iconKey: srv.iconKey,
      accentColor: srv.accentColor,
      role: 'member',
      joinedAt: serverTimestamp(),
    });
    await batch.commit();

    return { serverId, serverName: srv.name };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Invite code') ||
        error.message.includes('valid invite') ||
        error.message.includes('no longer exists'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `inviteLookup/${code}`);
  }
}

export async function updateServerMeta(
  ownerUid: string,
  serverId: string,
  updates: { name: string; description: string; iconKey: ServerIconKey; accentColor: string }
) {
  try {
    const cleanName = updates.name.trim().slice(0, LIMITS.SERVER_NAME_MAX) || 'EVIL Server';
    const membershipRef = doc(db, 'userMemberships', ownerUid, 'servers', serverId);
    const membershipSnap = await getDoc(membershipRef).catch(() => null);
    const b = writeBatch(db);
    b.update(doc(db, 'servers', serverId), {
      name: cleanName,
      description: updates.description.trim().slice(0, LIMITS.SERVER_DESC_MAX),
      iconKey: updates.iconKey,
      accentColor: updates.accentColor,
      updatedAt: serverTimestamp(),
    });
    if (membershipSnap?.exists()) {
      b.update(membershipRef, {
        serverName: cleanName,
        iconKey: updates.iconKey,
        accentColor: updates.accentColor,
      });
    }
    await b.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `servers/${serverId}`);
  }
}

export async function leaveServer(uid: string, serverId: string) {
  try {
    const b = writeBatch(db);
    b.delete(doc(db, 'servers', serverId, 'members', uid));
    b.delete(doc(db, 'userMemberships', uid, 'servers', serverId));
    await b.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `servers/${serverId}/members/${uid}`);
  }
}

export async function deleteServerByOwner(ownerUid: string, server: ServerDoc) {
  try {
    const membershipRef = doc(db, 'userMemberships', ownerUid, 'servers', server.id);
    const membershipSnap = await getDoc(membershipRef).catch(() => null);
    const b = writeBatch(db);
    b.delete(doc(db, 'servers', server.id));
    if (membershipSnap?.exists()) {
      b.delete(membershipRef);
    }
    b.delete(doc(db, 'inviteLookup', server.inviteCode));
    await b.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `servers/${server.id}`);
  }
}

export async function createChannel(
  ownerUid: string,
  serverId: string,
  opts: { name: string; type: ChannelType; topic: string }
): Promise<ChannelDoc> {
  const channelId = cleanId(opts.type === 'voice' ? 'vc' : 'ch');
  const data = {
    id: channelId,
    serverId,
    name: sanitizeChannelName(opts.name),
    type: opts.type,
    topic: opts.topic.trim().slice(0, LIMITS.CHANNEL_TOPIC_MAX),
    createdBy: ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'servers', serverId, 'channels', channelId), data);
    return { ...data, createdAt: null, updatedAt: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `servers/${serverId}/channels/${channelId}`);
  }
}

export async function deleteChannel(serverId: string, channelId: string) {
  try {
    await deleteDoc(doc(db, 'servers', serverId, 'channels', channelId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `servers/${serverId}/channels/${channelId}`);
  }
}

export async function getOrCreateDmChannel(uidA: string, uidB: string): Promise<string> {
  const dmId = deterministicPairId(uidA, uidB);
  const path = `dmChannels/${dmId}`;
  try {
    const snap = await getDoc(doc(db, 'dmChannels', dmId));
    if (snap.exists()) return dmId;
    await setDoc(doc(db, 'dmChannels', dmId), {
      id: dmId,
      participants: [uidA, uidB].sort(),
      lastMessagePreview: '',
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return dmId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function sendChannelMessage(
  author: UserProfile,
  serverId: string,
  channelId: string,
  content: string,
  replyTo?: { id: string; authorName: string; preview: string } | null
) {
  const trimmed = content.trim().slice(0, LIMITS.MESSAGE_MAX);
  if (!trimmed) return;
  const msgId = cleanId('msg');
  const path = `servers/${serverId}/channels/${channelId}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'servers', serverId, 'channels', channelId, 'messages', msgId), {
      id: msgId,
      scopeId: channelId,
      authorId: author.uid,
      authorName: author.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
      authorAvatarColor: author.avatarColor,
      authorPhotoURL: author.photoURL.slice(0, LIMITS.PHOTO_URL_MAX),
      content: trimmed,
      replyToId: replyTo?.id || '',
      replyToAuthor: (replyTo?.authorName || '').slice(0, LIMITS.DISPLAY_NAME_MAX),
      replyToPreview: (replyTo?.preview || '').slice(0, LIMITS.REPLY_PREVIEW_MAX),
      pinned: false,
      edited: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function sendDmMessage(
  author: UserProfile,
  dmId: string,
  content: string,
  replyTo?: { id: string; authorName: string; preview: string } | null
) {
  const trimmed = content.trim().slice(0, LIMITS.MESSAGE_MAX);
  if (!trimmed) return;
  const msgId = cleanId('msg');
  const path = `dmChannels/${dmId}/messages/${msgId}`;
  try {
    const b = writeBatch(db);
    b.set(doc(db, 'dmChannels', dmId, 'messages', msgId), {
      id: msgId,
      scopeId: dmId,
      authorId: author.uid,
      authorName: author.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
      authorAvatarColor: author.avatarColor,
      authorPhotoURL: author.photoURL.slice(0, LIMITS.PHOTO_URL_MAX),
      content: trimmed,
      replyToId: replyTo?.id || '',
      replyToAuthor: (replyTo?.authorName || '').slice(0, LIMITS.DISPLAY_NAME_MAX),
      replyToPreview: (replyTo?.preview || '').slice(0, LIMITS.REPLY_PREVIEW_MAX),
      pinned: false,
      edited: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const previewRaw = trimmed.replace(
      /\[\[voice:[a-zA-Z0-9_\-]+:([0-9]+(?:\.[0-9]+)?)\]\]/g,
      (_m, dur) => `🎤 Voice message (${formatDuration(Number(dur) || 0)})`
    );
    b.update(doc(db, 'dmChannels', dmId), {
      lastMessagePreview: previewRaw.slice(0, LIMITS.DM_PREVIEW_MAX),
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await b.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function editMessage(
  target: { kind: 'server'; serverId: string; channelId: string } | { kind: 'dm'; dmId: string },
  messageId: string,
  content: string
) {
  const trimmed = content.trim().slice(0, LIMITS.MESSAGE_MAX);
  if (!trimmed) return;
  const ref =
    target.kind === 'server'
      ? doc(db, 'servers', target.serverId, 'channels', target.channelId, 'messages', messageId)
      : doc(db, 'dmChannels', target.dmId, 'messages', messageId);
  try {
    await updateDoc(ref, {
      content: trimmed,
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, ref.path);
  }
}

export async function togglePinMessage(
  target: { kind: 'server'; serverId: string; channelId: string } | { kind: 'dm'; dmId: string },
  messageId: string,
  pinned: boolean
) {
  const ref =
    target.kind === 'server'
      ? doc(db, 'servers', target.serverId, 'channels', target.channelId, 'messages', messageId)
      : doc(db, 'dmChannels', target.dmId, 'messages', messageId);
  try {
    await updateDoc(ref, {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, ref.path);
  }
}

export async function deleteMessage(
  target: { kind: 'server'; serverId: string; channelId: string } | { kind: 'dm'; dmId: string },
  messageId: string
) {
  const ref =
    target.kind === 'server'
      ? doc(db, 'servers', target.serverId, 'channels', target.channelId, 'messages', messageId)
      : doc(db, 'dmChannels', target.dmId, 'messages', messageId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, ref.path);
  }
}

export async function toggleReaction(
  target: { kind: 'server'; serverId: string; channelId: string } | { kind: 'dm'; dmId: string },
  messageId: string,
  uid: string,
  emoji: string,
  hasReacted: boolean
) {
  const safeEmojiKey = Array.from(emoji).map((c) => c.codePointAt(0)?.toString(16)).join('_');
  const reactionId = `${uid}_${safeEmojiKey}`.slice(0, LIMITS.ID_MAX);
  const ref =
    target.kind === 'server'
      ? doc(db, 'servers', target.serverId, 'channels', target.channelId, 'messages', messageId, 'reactions', reactionId)
      : doc(db, 'dmChannels', target.dmId, 'messages', messageId, 'reactions', reactionId);

  try {
    if (hasReacted) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        uid,
        emoji: emoji.slice(0, LIMITS.EMOJI_MAX),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ref.path);
  }
}

export async function joinOrUpdateVoiceState(
  user: UserProfile,
  serverId: string,
  channelId: string,
  muted: boolean,
  deafened: boolean
) {
  const ref = doc(db, 'servers', serverId, 'voiceStates', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        channelId,
        displayName: user.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
        avatarColor: user.avatarColor,
        muted,
        deafened,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        serverId,
        channelId,
        displayName: user.displayName.slice(0, LIMITS.DISPLAY_NAME_MAX),
        avatarColor: user.avatarColor,
        muted,
        deafened,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ref.path);
  }
}

export async function leaveVoiceState(serverId: string, uid: string) {
  const ref = doc(db, 'servers', serverId, 'voiceStates', uid);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, ref.path);
  }
}

export function normalizeAudioMime(rawMime: string): AllowedAudioMime {
  const clean = rawMime.trim().toLowerCase().replace(/\s+/g, '');
  if ((ALLOWED_AUDIO_MIMES as readonly string[]).includes(clean)) {
    return clean as AllowedAudioMime;
  }
  if (clean.startsWith('audio/webm')) return 'audio/webm';
  if (clean.startsWith('audio/mp4') || clean.startsWith('audio/aac') || clean.startsWith('audio/x-m4a')) {
    return 'audio/mp4';
  }
  if (clean.startsWith('audio/ogg')) return 'audio/ogg';
  if (clean.startsWith('audio/wav')) return 'audio/wav';
  return 'audio/webm';
}

export async function saveAudioClip(params: {
  authorId: string;
  scopeKind: AudioScopeKind;
  serverId: string;
  scopeId: string;
  mimeType: string;
  durationSec: number;
  dataBase64: string;
}): Promise<{ clipId: string; durationSec: number }> {
  const clipId = cleanId('aud');
  const safeBase64 = params.dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!safeBase64) {
    throw new Error('Recording is empty.');
  }
  if (safeBase64.length > LIMITS.AUDIO_BASE64_MAX) {
    throw new Error('Voice message is too large. Try recording a shorter clip (under 30 seconds).');
  }
  const durationSec = Math.max(0.5, Math.min(LIMITS.AUDIO_DURATION_MAX, Number(params.durationSec.toFixed(1)) || 1));
  const mimeType = normalizeAudioMime(params.mimeType);
  const ref = doc(db, 'audioClips', clipId);
  try {
    await setDoc(ref, {
      id: clipId,
      authorId: params.authorId,
      scopeKind: params.scopeKind,
      serverId: params.scopeKind === 'server' ? params.serverId : '',
      scopeId: params.scopeId,
      mimeType,
      durationSec,
      dataBase64: safeBase64,
      createdAt: serverTimestamp(),
    });
    return { clipId, durationSec };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ref.path);
  }
}

export async function getAudioClip(clipId: string): Promise<AudioClipDoc | null> {
  const ref = doc(db, 'audioClips', clipId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return snap.data() as AudioClipDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, ref.path);
  }
}

export async function createCallDoc(params: {
  caller: UserProfile;
  callee: { uid: string; displayName: string };
  offer: SdpPayload;
}): Promise<string> {
  const callId = cleanId('call');
  const ref = doc(db, 'calls', callId);
  const callerName = (params.caller.displayName || 'Evil Member').trim().slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Evil Member';
  const calleeName = (params.callee.displayName || 'Evil Member').trim().slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Evil Member';
  const participants = [params.caller.uid, params.callee.uid].sort();

  try {
    await setDoc(ref, {
      id: callId,
      callerId: params.caller.uid,
      callerName,
      calleeId: params.callee.uid,
      calleeName,
      participants,
      status: 'ringing',
      offer: {
        type: 'offer',
        sdp: params.offer.sdp.slice(0, LIMITS.SDP_MAX),
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return callId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ref.path);
  }
}

export async function answerCallDoc(callId: string, answer: SdpPayload) {
  const ref = doc(db, 'calls', callId);
  try {
    await updateDoc(ref, {
      status: 'accepted',
      answer: {
        type: 'answer',
        sdp: answer.sdp.slice(0, LIMITS.SDP_MAX),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, ref.path);
  }
}

export async function endCallDoc(callId: string, status: 'declined' | 'ended') {
  const ref = doc(db, 'calls', callId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const current = snap.data().status;
    if (current === 'declined' || current === 'ended') return;
    await updateDoc(ref, {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, ref.path);
  }
}

export async function sendCallRenegotiateOffer(params: {
  callId: string;
  senderId: string;
  offer: SdpPayload;
  seq: number;
  screenSharerId?: string;
}) {
  const ref = doc(db, 'calls', params.callId);
  try {
    const payload: Record<string, unknown> = {
      renegotiateBy: params.senderId,
      renegotiateOffer: {
        type: 'offer',
        sdp: params.offer.sdp.slice(0, LIMITS.SDP_MAX),
      },
      renegotiateSeq: params.seq,
      updatedAt: serverTimestamp(),
    };
    if (typeof params.screenSharerId === 'string') {
      payload.screenSharerId = params.screenSharerId;
    }
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, ref.path);
  }
}

export async function sendCallRenegotiateAnswer(params: {
  callId: string;
  answer: SdpPayload;
  seq: number;
}) {
  const ref = doc(db, 'calls', params.callId);
  try {
    await updateDoc(ref, {
      renegotiateAnswer: {
        type: 'answer',
        sdp: params.answer.sdp.slice(0, LIMITS.SDP_MAX),
      },
      renegotiateAnswerSeq: params.seq,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, ref.path);
  }
}

export async function addCallIceCandidate(
  callId: string,
  side: 'callerCandidates' | 'calleeCandidates',
  uid: string,
  candidate: RTCIceCandidateInit
) {
  if (!candidate.candidate) return;
  const candId = cleanId('ice');
  const ref = doc(db, 'calls', callId, side, candId);
  try {
    await setDoc(ref, {
      candidate: String(candidate.candidate).slice(0, LIMITS.ICE_CANDIDATE_MAX),
      sdpMid: String(candidate.sdpMid ?? '0').slice(0, LIMITS.ICE_SDPMID_MAX),
      sdpMLineIndex: typeof candidate.sdpMLineIndex === 'number' ? candidate.sdpMLineIndex : 0,
      uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, ref.path);
  }
}

export async function deleteCallSignals(callId: string) {
  try {
    const [callerSnap, calleeSnap] = await Promise.all([
      getDocs(query(collection(db, 'calls', callId, 'callerCandidates'), limit(100))),
      getDocs(query(collection(db, 'calls', callId, 'calleeCandidates'), limit(100))),
    ]);
    const b = writeBatch(db);
    callerSnap.docs.forEach((d) => b.delete(d.ref));
    calleeSnap.docs.forEach((d) => b.delete(d.ref));
    await b.commit();
  } catch {
    // Best-effort cleanup
  }
}

export async function deleteCallDoc(callId: string) {
  try {
    await deleteCallSignals(callId);
    await deleteDoc(doc(db, 'calls', callId));
  } catch {
    // Best-effort cleanup; ignore if already deleted by peer
  }
}
