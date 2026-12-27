import type { Timestamp } from 'firebase/firestore';

export type UserStatus = 'online' | 'idle' | 'dnd' | 'invisible';
export type ServerIconKey = 'syndicate' | 'vault' | 'arcade' | 'monogram';
export type MemberRole = 'owner' | 'admin' | 'member';
export type ChannelType = 'text' | 'voice';
export type FriendRequestStatus = 'pending' | 'accepted' | 'declined';

/**
 * Synchronized validation limits & patterns from firebase-blueprint.json
 */
export const LIMITS = {
  ID_MAX: 128,
  USERNAME_MIN: 2,
  USERNAME_MAX: 32,
  DISPLAY_NAME_MAX: 40,
  BIO_MAX: 240,
  CUSTOM_STATUS_MAX: 80,
  PHOTO_URL_MAX: 80000,
  SERVER_NAME_MAX: 50,
  SERVER_DESC_MAX: 200,
  INVITE_CODE_MAX: 20,
  CHANNEL_NAME_MAX: 40,
  CHANNEL_TOPIC_MAX: 160,
  MESSAGE_MAX: 2000,
  REPLY_PREVIEW_MAX: 120,
  DM_PREVIEW_MAX: 120,
  EMOJI_MAX: 16,
  AUDIO_BASE64_MAX: 450000,
  AUDIO_DURATION_MAX: 60,
  AUDIO_RECORD_MAX_SEC: 30,
  SDP_MAX: 60000,
  ICE_CANDIDATE_MAX: 2000,
  ICE_SDPMID_MAX: 64,
} as const;

export const ALLOWED_AUDIO_MIMES = [
  'audio/webm',
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/ogg',
  'audio/ogg;codecs=opus',
  'audio/wav',
] as const;

export type AllowedAudioMime = (typeof ALLOWED_AUDIO_MIMES)[number];

export const PATTERNS = {
  ID: /^[a-zA-Z0-9_\-]+$/,
  USERNAME: /^[a-zA-Z0-9_.\-]+$/,
  USERNAME_LOWER: /^[a-z0-9_.\-]+$/,
  COLOR: /^#[0-9a-fA-F]{6}$/,
  INVITE_CODE: /^[A-Z0-9\-]+$/,
} as const;

export interface UserProfile {
  uid: string;
  username: string;
  usernameLower: string;
  displayName: string;
  friendCode: string;
  bio: string;
  avatarColor: string;
  bannerColor?: string;
  pronouns?: string;
  photoURL: string;
  status: UserStatus;
  isOnline?: boolean;
  lastSeenAt?: Timestamp | null;
  customStatus: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FriendRequest {
  id: string;
  senderId: string;
  receiverId: string;
  senderName: string;
  senderUsername: string;
  receiverName: string;
  receiverUsername: string;
  participants: [string, string];
  status: FriendRequestStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ServerDoc {
  id: string;
  name: string;
  iconKey: ServerIconKey;
  accentColor: string;
  description: string;
  inviteCode: string;
  ownerId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserServerMembership {
  serverId: string;
  serverName: string;
  iconKey: ServerIconKey;
  accentColor: string;
  role: MemberRole;
  joinedAt?: Timestamp | null;
}

export interface ServerMember {
  uid: string;
  serverId: string;
  displayName: string;
  username: string;
  avatarColor: string;
  photoURL: string;
  role: MemberRole;
  joinedAt?: Timestamp | null;
}

export interface ChannelDoc {
  id: string;
  serverId: string;
  name: string;
  type: ChannelType;
  topic: string;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MessageDoc {
  id: string;
  scopeId: string;
  authorId: string;
  authorName: string;
  authorAvatarColor: string;
  authorPhotoURL: string;
  content: string;
  replyToId: string;
  replyToAuthor: string;
  replyToPreview: string;
  pinned: boolean;
  edited: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MessageReaction {
  id: string;
  uid: string;
  emoji: string;
  createdAt?: Timestamp | null;
}

export interface VoiceStateDoc {
  uid: string;
  serverId: string;
  channelId: string;
  displayName: string;
  avatarColor: string;
  muted: boolean;
  deafened: boolean;
  updatedAt?: Timestamp | null;
}

export interface DMChannelDoc {
  id: string;
  participants: [string, string];
  lastMessagePreview: string;
  lastMessageAt?: Timestamp | null;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type CallStatus = 'ringing' | 'accepted' | 'declined' | 'ended';

export interface SdpPayload {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface CallDoc {
  id: string;
  callerId: string;
  callerName: string;
  calleeId: string;
  calleeName: string;
  participants: [string, string];
  status: CallStatus;
  offer: SdpPayload;
  answer?: SdpPayload;
  renegotiateBy?: string;
  renegotiateOffer?: SdpPayload;
  renegotiateAnswer?: SdpPayload;
  renegotiateSeq?: number;
  renegotiateAnswerSeq?: number;
  screenSharerId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface IceCandidateDoc {
  candidate: string;
  sdpMid: string;
  sdpMLineIndex: number;
  uid: string;
  createdAt?: Timestamp | null;
}

export type AudioScopeKind = 'server' | 'dm';

export interface AudioClipDoc {
  id: string;
  authorId: string;
  scopeKind: AudioScopeKind;
  serverId: string;
  scopeId: string;
  mimeType: AllowedAudioMime;
  durationSec: number;
  dataBase64: string;
  createdAt?: Timestamp | null;
}

export type NotificationKind = 'dm' | 'friend' | 'mention' | 'call' | 'bot' | 'test';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAtMs: number;
  read: boolean;
  target?:
    | { kind: 'friends' }
    | { kind: 'bot' }
    | { kind: 'dm'; dmId: string; peerId: string }
    | { kind: 'server'; serverId: string; channelId: string }
    | { kind: 'call'; callId: string };
}

export type ActiveView =
  | { kind: 'friends' }
  | { kind: 'bot' }
  | { kind: 'profile'; userId: string }
  | { kind: 'dm'; dmId: string; peerId: string }
  | { kind: 'server'; serverId: string; channelId: string };
