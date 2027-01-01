import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BotChatView } from './components/BotChatView';
import { ActiveCallOverlay, IncomingCallModal } from './components/CallOverlay';
import { ChannelSidebar } from './components/ChannelSidebar';
import { ChatView } from './components/ChatView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FriendsView } from './components/FriendsView';
import { MemberList } from './components/MemberList';
import {
  CreateChannelModal,
  CreateServerModal,
  InviteModal,
  JoinServerModal,
  ProfileCardModal,
  ServerSettingsModal,
  UserSettingsModal,
} from './components/Modals';
import { NotificationBannerStack, NotificationBell } from './components/NotificationCenter';
import { ProfilePage } from './components/ProfilePage';
import { ServerRail } from './components/ServerRail';
import { type EmailAuthMode, SignInScreen } from './components/SignInScreen';
import { VoiceRoomView } from './components/VoiceRoomView';
import {
  clearSavedGoogleOAuthToken,
  consumeNativePendingAuthUrl,
  encodeApkAuthToken,
  isApkAuthMode,
  loadSavedGoogleOAuthToken,
  parseApkAuthToken,
  saveGoogleOAuthToken,
} from './lib/apkAuth';
import {
  auth,
  db,
  formatFriendlyAuthError,
  formatFriendlyError,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { formatStyledAnnouncement, loadBotPrefs } from './lib/botPersona';
import {
  type BrowserNotificationState,
  formatDuration,
  getNotificationPermission,
  requestNotificationPermission,
  showBrowserNotification,
} from './lib/notifications';
import { formatMessagePreview } from './lib/richText';
import { isVerifiedOwnerEmail } from './lib/presence';
import {
  playCallEndTone,
  playMessageSound,
  playNotificationChime,
  playVoiceChime,
  startRingtone,
  stopRingtone,
  unlockAudio,
} from './lib/sound';
import {
  addCallIceCandidate,
  answerCallDoc,
  createCallDoc,
  createChannel,
  createServer,
  deleteCallDoc,
  deleteCallSignals,
  deleteChannel,
  deleteMessage,
  deleteServerByOwner,
  editMessage,
  endCallDoc,
  ensureUserProfile,
  getOrCreateDmChannel,
  joinOrUpdateVoiceState,
  joinServerByInviteCode,
  leaveServer,
  leaveVoiceState,
  listAllServersForOwner,
  respondFriendRequest,
  sanitizeUsername,
  saveAudioClip,
  sendCallRenegotiateAnswer,
  sendCallRenegotiateOffer,
  sendChannelMessage,
  sendDmMessage,
  sendFriendRequest,
  togglePinMessage,
  toggleReaction,
  updateServerMeta,
  updateUserPresence,
  updateUserProfile,
} from './services/discordService';
import type {
  ActiveView,
  AppNotification,
  CallDoc,
  ChannelDoc,
  ChannelType,
  DMChannelDoc,
  FriendRequest,
  IceCandidateDoc,
  MessageDoc,
  MessageReaction,
  ServerDoc,
  ServerMember,
  UserProfile,
  UserServerMembership,
  VoiceStateDoc,
} from './types/app';

const ICE_CONFIG: RTCConfiguration = {
  iceCandidatePoolSize: 10,
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
  ],
};

interface ActiveCallState {
  callId: string;
  role: 'caller' | 'callee';
  peerId: string;
  peerName: string;
  connectionState: 'calling' | 'connecting' | 'connected' | 'mic-unavailable' | 'failed';
  connectedAtMs: number | null;
}

function EvilDiscordApp() {
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [apkAuthActive, setApkAuthActive] = useState<boolean>(() => isApkAuthMode());
  const [apkEncodedToken, setApkEncodedToken] = useState<string | null>(() => {
    const saved = loadSavedGoogleOAuthToken();
    return saved ? encodeApkAuthToken(saved) : null;
  });

  const [memberships, setMemberships] = useState<UserServerMembership[]>([]);
  const [activeView, setActiveView] = useState<ActiveView>({ kind: 'friends' });
  const [activeServer, setActiveServer] = useState<ServerDoc | null>(null);
  const [channels, setChannels] = useState<ChannelDoc[]>([]);
  const [members, setMembers] = useState<ServerMember[]>([]);
  const [voiceStates, setVoiceStates] = useState<VoiceStateDoc[]>([]);

  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [dmChannels, setDmChannels] = useState<DMChannelDoc[]>([]);
  const [profilesMap, setProfilesMap] = useState<Record<string, UserProfile>>({});

  const [messages, setMessages] = useState<MessageDoc[]>([]);
  const [reactionsByMessage, setReactionsByMessage] = useState<Record<string, MessageReaction[]>>({});

  const [membersOpen, setMembersOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [activeVoice, setActiveVoice] = useState<{
    serverId: string;
    channelId: string;
    channelName: string;
  } | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [soundsEnabled, setSoundsEnabled] = useState(true);

  // Modals
  const [createServerOpen, setCreateServerOpen] = useState(false);
  const [joinServerCode, setJoinServerCode] = useState<string | null>(null);
  const [createChannelType, setCreateChannelType] = useState<ChannelType | null>(null);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [serverSettingsOpen, setServerSettingsOpen] = useState(false);
  const [ownerEditServer, setOwnerEditServer] = useState<ServerDoc | null>(null);
  const [allServers, setAllServers] = useState<ServerDoc[]>([]);
  const [presenceNow, setPresenceNow] = useState(() => Date.now());
  const [userSettingsOpen, setUserSettingsOpen] = useState(false);
  const [profileCardTarget, setProfileCardTarget] = useState<UserProfile | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    body: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const prevMsgCountRef = useRef(0);

  // Notifications
  const [notifPermission, setNotifPermission] = useState<BrowserNotificationState>(() =>
    getNotificationPermission()
  );
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [banners, setBanners] = useState<AppNotification[]>([]);
  const seenFriendReqIdsRef = useRef<Set<string> | null>(null);
  const seenDmTimesRef = useRef<Map<string, number> | null>(null);
  const seenCallIdsRef = useRef<Set<string> | null>(null);

  // WebRTC Calling
  const [incomingCall, setIncomingCall] = useState<CallDoc | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [callMuted, setCallMuted] = useState(false);
  const [callDeafened, setCallDeafened] = useState(false);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteVideoStream, setRemoteVideoStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [screenSharerId, setScreenSharerId] = useState<string>('');

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localScreenStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioStreamRef = useRef<MediaStream | null>(null);
  const remoteVideoStreamRef = useRef<MediaStream | null>(null);
  const screenSendersRef = useRef<RTCRtpSender[]>([]);
  const renegotiateSeqRef = useRef<number>(0);
  const handledRenegotiateSeqRef = useRef<number>(0);
  const handledAnswerSeqRef = useRef<number>(0);
  const disconnectRetryTimerRef = useRef<number | null>(null);
  const lastIceRestartAtRef = useRef<number>(0);
  const activeCallRef = useRef<ActiveCallState | null>(null);
  const callUnsubsRef = useRef<Array<() => void>>([]);
  const handledCandidateIdsRef = useRef<Set<string>>(new Set());
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const activeDmIdRef = useRef<string | null>(null);
  const profilesMapRef = useRef<Record<string, UserProfile>>({});
  const soundsEnabledRef = useRef(true);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);
  useEffect(() => {
    profilesMapRef.current = profilesMap;
  }, [profilesMap]);
  useEffect(() => {
    soundsEnabledRef.current = soundsEnabled;
  }, [soundsEnabled]);

  const ringTimeoutRef = useRef<number | null>(null);
  const prunedCallIdsRef = useRef<Set<string>>(new Set());
  const firstSeenCallMsRef = useRef<Map<string, number>>(new Map());

  // Unlock Web Audio on any user gesture (stays active across tab switches/suspends)
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const dismissBanner = useCallback((id: string) => {
    setBanners((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const pushNotification = useCallback(
    (opts: {
      kind: AppNotification['kind'];
      title: string;
      body: string;
      target?: AppNotification['target'];
      tag?: string;
      requireInteraction?: boolean;
      forceDesktop?: boolean;
      onClick?: () => void;
    }) => {
      const styled = formatStyledAnnouncement(opts.kind, opts.title, opts.body, loadBotPrefs());
      const id = `ntf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const entry: AppNotification = {
        id,
        kind: opts.kind,
        title: styled.title,
        body: styled.body,
        createdAtMs: Date.now(),
        read: false,
        target: opts.target,
      };
      setNotifications((prev) => [entry, ...prev].slice(0, 25));
      setBanners((prev) => [entry, ...prev].slice(0, 3));
      window.setTimeout(() => {
        setBanners((prev) => prev.filter((b) => b.id !== id));
      }, 6500);

      if (soundsEnabledRef.current && opts.kind !== 'call') {
        playNotificationChime(opts.kind === 'test' || opts.kind === 'bot' ? 'mention' : opts.kind);
      }

      const isUnfocused = document.hidden || !document.hasFocus();
      if (
        opts.forceDesktop ||
        isUnfocused ||
        opts.kind === 'dm' ||
        opts.kind === 'mention' ||
        opts.kind === 'friend' ||
        opts.kind === 'call' ||
        opts.kind === 'test'
      ) {
        showBrowserNotification({
          kind: opts.kind,
          title: styled.title,
          body: styled.body,
          tag: opts.tag || opts.kind,
          requireInteraction: opts.requireInteraction,
          skipStyleWrap: true,
          onClick: opts.onClick,
        });
      }
    },
    []
  );

  const handleRequestNotifications = useCallback(async () => {
    const result = await requestNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      showToast('Desktop notifications enabled!');
      showBrowserNotification({
        title: 'EVIL discord alerts enabled',
        body: 'You will get notified for DMs, calls, mentions, and friend requests.',
        tag: 'welcome',
      });
    } else if (result === 'denied') {
      showToast('Browser blocked notifications. Enable them in site settings.', 'err');
    } else if (result === 'unsupported') {
      showToast('Desktop notifications are not supported in this browser.', 'err');
    }
  }, [showToast]);

  const uid = profile?.uid ?? null;
  const isAppOwner =
    authReady &&
    Boolean(uid) &&
    isVerifiedOwnerEmail(auth.currentUser?.email, auth.currentUser?.emailVerified);
  const activeServerId = activeView.kind === 'server' ? activeView.serverId : null;
  const activeChannelId = activeView.kind === 'server' ? activeView.channelId : null;
  const activeDmId = activeView.kind === 'dm' ? activeView.dmId : null;

  useEffect(() => {
    activeDmIdRef.current = activeDmId;
  }, [activeDmId]);

  // --- Real-time presence heartbeat & periodic UI staleness tick ---
  useEffect(() => {
    const tickId = window.setInterval(() => {
      setPresenceNow(Date.now());
    }, 25_000);
    return () => window.clearInterval(tickId);
  }, []);

  useEffect(() => {
    if (!authReady || !uid) return;
    void updateUserPresence(uid, true);

    const heartbeatId = window.setInterval(() => {
      if (!document.hidden) {
        void updateUserPresence(uid, true);
      }
    }, 30_000);

    const handleVisibility = () => {
      if (!document.hidden) {
        void updateUserPresence(uid, true);
        setPresenceNow(Date.now());
      }
    };

    const handleUnload = () => {
      void updateUserPresence(uid, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      window.clearInterval(heartbeatId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [authReady, uid]);

  // --- App owner: load all servers across EVIL discord ---
  const refreshAllServers = useCallback(async () => {
    if (!isAppOwner) return;
    try {
      const list = await listAllServersForOwner(50);
      setAllServers(list);
    } catch {
      // Errors surfaced via handler if permission fails
    }
  }, [isAppOwner]);

  useEffect(() => {
    if (!isAppOwner) {
      setAllServers([]);
      return;
    }
    void refreshAllServers();
  }, [isAppOwner, refreshAllServers]);

  // --- Auth state + redirect result + APK deep link listener ---
  useEffect(() => {
    getRedirectResult(auth)
      .then((result) => {
        if (!result) return;
        const oauthCred = GoogleAuthProvider.credentialFromResult(result);
        if (oauthCred?.idToken || oauthCred?.accessToken) {
          const encoded = saveGoogleOAuthToken({
            idToken: oauthCred.idToken,
            accessToken: oauthCred.accessToken,
          });
          if (encoded) setApkEncodedToken(encoded);
        }
      })
      .catch((err) => {
        setAuthError(formatFriendlyAuthError(err));
      });

    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setProfile(null);
        setUnverifiedEmail(null);
        setVerificationMessage(null);
        clearSavedGoogleOAuthToken();
        setApkEncodedToken(null);
        setAuthReady(true);
        return;
      }
      if (!user.emailVerified) {
        setProfile(null);
        setUnverifiedEmail(user.email || 'your email');
        setAuthError(null);
        setAuthReady(true);
        return;
      }
      setUnverifiedEmail(null);
      setVerificationMessage(null);
      try {
        const ensured = await ensureUserProfile(user);
        setProfile(ensured);
        setProfilesMap((prev) => ({ ...prev, [ensured.uid]: ensured }));
        setAuthError(null);
      } catch (err) {
        setAuthError(formatFriendlyError(err, 'Failed to initialize account.'));
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // --- Own profile live sync + bounded public directory for Online Now & Discover ---
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubSelf = onSnapshot(
      doc(db, 'profiles', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          setProfilesMap((prev) => ({ ...prev, [data.uid]: data }));
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `profiles/${uid}`)
    );

    const dirQuery = query(collection(db, 'profiles'), limit(35));
    const unsubDir = onSnapshot(
      dirQuery,
      (snap) => {
        const next: Record<string, UserProfile> = {};
        for (const d of snap.docs) {
          const p = d.data() as UserProfile;
          next[p.uid] = p;
        }
        setProfilesMap((prev) => ({ ...prev, ...next }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'profiles')
    );

    return () => {
      unsubSelf();
      unsubDir();
    };
  }, [authReady, uid]);

  // --- User server memberships ---
  useEffect(() => {
    if (!authReady || !uid) return;
    const q = query(collection(db, 'userMemberships', uid, 'servers'), limit(30));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMemberships(snap.docs.map((d) => d.data() as UserServerMembership));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `userMemberships/${uid}/servers`)
    );
    return unsub;
  }, [authReady, uid]);

  // --- Friend requests (+ real notifications on new incoming requests) ---
  useEffect(() => {
    if (!authReady || !uid) {
      seenFriendReqIdsRef.current = null;
      return;
    }
    const q = query(
      collection(db, 'friendRequests'),
      where('participants', 'array-contains', uid),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as FriendRequest);
        if (seenFriendReqIdsRef.current === null) {
          seenFriendReqIdsRef.current = new Set(list.map((r) => r.id));
        } else {
          for (const req of list) {
            if (!seenFriendReqIdsRef.current.has(req.id)) {
              seenFriendReqIdsRef.current.add(req.id);
              if (req.status === 'pending' && req.receiverId === uid) {
                pushNotification({
                  kind: 'friend',
                  title: 'New Friend Request',
                  body: `${req.senderName} (@${req.senderUsername}) wants to be friends`,
                  target: { kind: 'friends' },
                  tag: `fr_${req.id}`,
                  onClick: () => setActiveView({ kind: 'friends' }),
                });
              }
            }
          }
        }
        setFriendRequests(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
    );
    return unsub;
  }, [authReady, uid, pushNotification]);

  // --- Direct message channels (+ real notifications on new DMs) ---
  useEffect(() => {
    if (!authReady || !uid) {
      seenDmTimesRef.current = null;
      return;
    }
    const q = query(
      collection(db, 'dmChannels'),
      where('participants', 'array-contains', uid),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as DMChannelDoc)
          .sort((a, b) => {
            const ta = a.lastMessageAt?.toMillis?.() ?? 0;
            const tb = b.lastMessageAt?.toMillis?.() ?? 0;
            return tb - ta;
          });

        if (seenDmTimesRef.current === null) {
          const init = new Map<string, number>();
          for (const dm of list) {
            init.set(dm.id, dm.lastMessageAt?.toMillis?.() ?? 0);
          }
          seenDmTimesRef.current = init;
        } else {
          for (const dm of list) {
            const prevMs = seenDmTimesRef.current.get(dm.id) ?? 0;
            const curMs = dm.lastMessageAt?.toMillis?.() ?? 0;
            seenDmTimesRef.current.set(dm.id, Math.max(prevMs, curMs));
            if (curMs > prevMs && dm.lastMessagePreview) {
              const peerId = dm.participants.find((id) => id !== uid) || '';
              const peerName = profilesMapRef.current[peerId]?.displayName || 'Direct Message';
              const isViewingThisDm =
                activeDmIdRef.current === dm.id && !document.hidden && document.hasFocus();
              if (!isViewingThisDm && peerId) {
                pushNotification({
                  kind: 'dm',
                  title: peerName,
                  body: dm.lastMessagePreview,
                  target: { kind: 'dm', dmId: dm.id, peerId },
                  tag: `dm_${dm.id}`,
                  onClick: () => setActiveView({ kind: 'dm', dmId: dm.id, peerId }),
                });
              }
            }
          }
        }
        setDmChannels(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'dmChannels')
    );
    return unsub;
  }, [authReady, uid, pushNotification]);

  // --- WebRTC Call Cleanup Helper ---
  const cleanupLocalCall = useCallback(
    (opts?: { playEnd?: boolean; removeSignals?: string; deleteCallAfterMs?: string }) => {
      stopRingtone();
      if (ringTimeoutRef.current !== null) {
        window.clearTimeout(ringTimeoutRef.current);
        ringTimeoutRef.current = null;
      }
      if (disconnectRetryTimerRef.current !== null) {
        window.clearTimeout(disconnectRetryTimerRef.current);
        disconnectRetryTimerRef.current = null;
      }
      callUnsubsRef.current.forEach((u) => {
        try {
          u();
        } catch {
          // Ignore
        }
      });
      callUnsubsRef.current = [];
      handledCandidateIdsRef.current.clear();
      pendingIceRef.current = [];
      screenSendersRef.current = [];
      renegotiateSeqRef.current = 0;
      handledRenegotiateSeqRef.current = 0;
      handledAnswerSeqRef.current = 0;
      lastIceRestartAtRef.current = 0;

      if (pcRef.current) {
        try {
          pcRef.current.ontrack = null;
          pcRef.current.onicecandidate = null;
          pcRef.current.onconnectionstatechange = null;
          pcRef.current.oniceconnectionstatechange = null;
          pcRef.current.close();
        } catch {
          // Ignore
        }
        pcRef.current = null;
      }

      if (localScreenStreamRef.current) {
        localScreenStreamRef.current.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
        localScreenStreamRef.current = null;
      }

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }

      remoteAudioStreamRef.current = null;
      remoteVideoStreamRef.current = null;

      setRemoteStream(null);
      setRemoteVideoStream(null);
      setLocalScreenStream(null);
      setScreenSharerId('');
      setActiveCall(null);
      setCallMuted(false);
      setCallDeafened(false);

      if (opts?.playEnd) playCallEndTone();
      if (opts?.removeSignals) {
        void deleteCallSignals(opts.removeSignals);
      }
      if (opts?.deleteCallAfterMs) {
        const targetId = opts.deleteCallAfterMs;
        window.setTimeout(() => {
          void deleteCallDoc(targetId);
        }, 5000);
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      cleanupLocalCall();
    };
  }, [cleanupLocalCall]);

  // --- Incoming & Active Calls Listener ---
  useEffect(() => {
    if (!authReady || !uid) {
      seenCallIdsRef.current = null;
      prunedCallIdsRef.current.clear();
      firstSeenCallMsRef.current.clear();
      setIncomingCall(null);
      return;
    }
    const q = query(
      collection(db, 'calls'),
      where('participants', 'array-contains', uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as CallDoc);
        const nowMs = Date.now();
        if (seenCallIdsRef.current === null) seenCallIdsRef.current = new Set();

        // Track local first-seen time per call ID so client clock skew can NEVER delete a fresh call
        const activeIds = new Set<string>();
        for (const c of list) {
          activeIds.add(c.id);
          if (!firstSeenCallMsRef.current.has(c.id)) {
            firstSeenCallMsRef.current.set(c.id, nowMs);
          }
        }
        for (const id of Array.from(firstSeenCallMsRef.current.keys())) {
          if (!activeIds.has(id)) {
            firstSeenCallMsRef.current.delete(id);
          }
        }

        // Auto-prune only finished calls or ringing calls observed locally for over 2 minutes
        for (const c of list) {
          if (c.id === activeCallRef.current?.callId) continue;
          const localAgeMs = nowMs - (firstSeenCallMsRef.current.get(c.id) ?? nowMs);
          const isFinished = c.status === 'ended' || c.status === 'declined';
          const isStaleRinging = c.status === 'ringing' && localAgeMs > 120_000;
          if ((isFinished && localAgeMs > 15_000) || isStaleRinging) {
            if (!prunedCallIdsRef.current.has(c.id)) {
              prunedCallIdsRef.current.add(c.id);
              void deleteCallDoc(c.id);
            }
          }
        }

        // Find any active incoming ringing call for this user (clock-skew immune)
        const ringingForMe = list
          .filter((c) => {
            if (c.calleeId !== uid || c.status !== 'ringing') return false;
            if (c.id === activeCallRef.current?.callId) return false;
            const localAgeMs = nowMs - (firstSeenCallMsRef.current.get(c.id) ?? nowMs);
            return localAgeMs < 120_000;
          })
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? nowMs) - (a.createdAt?.toMillis?.() ?? nowMs))[0];

        if (ringingForMe) {
          setIncomingCall(ringingForMe);
          setMobileDrawerOpen(false);
          if (!seenCallIdsRef.current!.has(ringingForMe.id)) {
            seenCallIdsRef.current!.add(ringingForMe.id);
            if (soundsEnabledRef.current) startRingtone(true);
            pushNotification({
              kind: 'call',
              title: 'Incoming Voice Call',
              body: `${ringingForMe.callerName} is calling you on EVIL discord`,
              target: { kind: 'call', callId: ringingForMe.id },
              tag: `call_${ringingForMe.id}`,
              requireInteraction: true,
              forceDesktop: true,
            });
          }
        } else {
          setIncomingCall((prev) => {
            if (!prev) return null;
            const stillRinging = list.some((c) => c.id === prev.id && c.status === 'ringing');
            if (!stillRinging && !activeCallRef.current) {
              stopRingtone();
            }
            return stillRinging ? prev : null;
          });
        }

        // Mark finished calls as seen so new/existing ringing calls always trigger once
        for (const c of list) {
          if (c.status !== 'ringing') {
            seenCallIdsRef.current!.add(c.id);
          }
        }
      },
      (err) => {
        console.error('Calls listener error:', err);
        showToast(formatFriendlyError(err, 'Could not connect incoming call listener.'), 'err');
      }
    );
    return unsub;
  }, [authReady, uid, pushNotification, showToast]);

  // --- Fetch missing peer profiles cleanly (one-time getDoc, cached) ---
  useEffect(() => {
    if (!authReady || !uid) return;
    const needed = new Set<string>();
    for (const r of friendRequests) {
      const other = r.senderId === uid ? r.receiverId : r.senderId;
      if (other && !profilesMap[other]) needed.add(other);
    }
    for (const dm of dmChannels) {
      const other = dm.participants.find((id) => id !== uid);
      if (other && !profilesMap[other]) needed.add(other);
    }
    for (const m of members) {
      if (m.uid && !profilesMap[m.uid]) needed.add(m.uid);
    }
    if (needed.size === 0) return;

    let active = true;
    const batch = Array.from(needed).slice(0, 15);
    Promise.all(
      batch.map((id) =>
        getDoc(doc(db, 'profiles', id))
          .then((s) => (s.exists() ? (s.data() as UserProfile) : null))
          .catch(() => null)
      )
    ).then((results) => {
      if (!active) return;
      const updates: Record<string, UserProfile> = {};
      for (const p of results) {
        if (p) updates[p.uid] = p;
      }
      if (Object.keys(updates).length > 0) {
        setProfilesMap((prev) => ({ ...prev, ...updates }));
      }
    });
    return () => {
      active = false;
    };
  }, [authReady, uid, friendRequests, dmChannels, members, profilesMap]);

  // --- Active server details, channels, members, voice states ---
  useEffect(() => {
    if (!authReady || !uid || !activeServerId) {
      setActiveServer(null);
      setChannels([]);
      setMembers([]);
      setVoiceStates([]);
      return;
    }

    const unsubSrv = onSnapshot(
      doc(db, 'servers', activeServerId),
      (snap) => {
        if (snap.exists()) {
          setActiveServer(snap.data() as ServerDoc);
        } else {
          setActiveServer(null);
          setActiveView({ kind: 'friends' });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `servers/${activeServerId}`)
    );

    const unsubCh = onSnapshot(
      query(collection(db, 'servers', activeServerId, 'channels'), limit(40)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ChannelDoc)
          .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
        setChannels(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `servers/${activeServerId}/channels`)
    );

    const unsubMem = onSnapshot(
      query(collection(db, 'servers', activeServerId, 'members'), limit(50)),
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as ServerMember));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `servers/${activeServerId}/members`)
    );

    const unsubVoice = onSnapshot(
      query(collection(db, 'servers', activeServerId, 'voiceStates'), limit(30)),
      (snap) => {
        setVoiceStates(snap.docs.map((d) => d.data() as VoiceStateDoc));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `servers/${activeServerId}/voiceStates`)
    );

    return () => {
      unsubSrv();
      unsubCh();
      unsubMem();
      unsubVoice();
    };
  }, [authReady, uid, activeServerId]);

  // Auto-select first text channel when switching server
  useEffect(() => {
    if (activeView.kind !== 'server' || channels.length === 0) return;
    const exists = channels.some((c) => c.id === activeView.channelId);
    if (!exists) {
      const firstText = channels.find((c) => c.type === 'text') || channels[0];
      setActiveView({ kind: 'server', serverId: activeView.serverId, channelId: firstText.id });
    }
  }, [activeView, channels]);

  // --- Active channel or DM messages ---
  const activeChannel =
    activeView.kind === 'server'
      ? channels.find((c) => c.id === activeView.channelId) || null
      : null;

  useEffect(() => {
    if (!authReady || !uid) {
      setMessages([]);
      setReactionsByMessage({});
      return;
    }

    let path: string | null = null;
    if (activeServerId && activeChannelId && activeChannel?.type === 'text') {
      path = `servers/${activeServerId}/channels/${activeChannelId}/messages`;
    } else if (activeDmId) {
      path = `dmChannels/${activeDmId}/messages`;
    }

    if (!path) {
      setMessages([]);
      setReactionsByMessage({});
      return;
    }

    prevMsgCountRef.current = 0;
    const targetPath = path;
    const q = query(collection(db, targetPath), orderBy('createdAt', 'asc'), limit(60));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as MessageDoc);
        if (prevMsgCountRef.current > 0 && list.length > prevMsgCountRef.current) {
          const newest = list[list.length - 1];
          if (newest.authorId !== uid) {
            const myUsername = profile?.username?.toLowerCase() || '';
            const myName = profile?.displayName?.toLowerCase() || '';
            const textLower = newest.content.toLowerCase();
            const isMention =
              (myUsername && textLower.includes(`@${myUsername}`)) ||
              (myName && textLower.includes(`@${myName}`));

            if (activeServerId && activeChannelId && (isMention || document.hidden || !document.hasFocus())) {
              pushNotification({
                kind: isMention ? 'mention' : 'dm',
                title: isMention
                  ? `${newest.authorName} mentioned you in #${activeChannel?.name || 'channel'}`
                  : `${newest.authorName} in #${activeChannel?.name || 'channel'}`,
                body: formatMessagePreview(newest.content).slice(0, 120),
                target: { kind: 'server', serverId: activeServerId, channelId: activeChannelId },
                tag: `msg_${newest.id}`,
                onClick: () =>
                  setActiveView({ kind: 'server', serverId: activeServerId, channelId: activeChannelId }),
              });
            } else if (soundsEnabled) {
              playMessageSound();
            }
          }
        }
        prevMsgCountRef.current = list.length;
        setMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, targetPath)
    );
    return unsub;
  }, [
    authReady,
    uid,
    activeServerId,
    activeChannelId,
    activeChannel?.type,
    activeChannel?.name,
    activeDmId,
    soundsEnabled,
    profile?.username,
    profile?.displayName,
    pushNotification,
  ]);

  // Load reactions once per visible message batch (quota-efficient)
  const lastMsgId = messages.length > 0 ? messages[messages.length - 1].id : '';
  useEffect(() => {
    if (!authReady || !uid || messages.length === 0) return;
    let basePath: string | null = null;
    if (activeServerId && activeChannelId && activeChannel?.type === 'text') {
      basePath = `servers/${activeServerId}/channels/${activeChannelId}/messages`;
    } else if (activeDmId) {
      basePath = `dmChannels/${activeDmId}/messages`;
    }
    if (!basePath) return;

    let active = true;
    const recent = messages.slice(-20);
    Promise.all(
      recent.map((m) =>
        getDocs(query(collection(db, basePath!, m.id, 'reactions'), limit(20)))
          .then((s) => ({
            id: m.id,
            list: s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MessageReaction, 'id'>) })),
          }))
          .catch(() => ({ id: m.id, list: [] as MessageReaction[] }))
      )
    ).then((results) => {
      if (!active) return;
      const next: Record<string, MessageReaction[]> = {};
      for (const r of results) {
        if (r.list.length > 0) next[r.id] = r.list;
      }
      setReactionsByMessage(next);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, uid, activeServerId, activeChannelId, activeDmId, lastMsgId]);

  const handleSignIn = async (preferRedirect = false) => {
    setAuthError(null);
    setVerificationMessage(null);
    if (preferRedirect) {
      try {
        await signInWithRedirect(auth, googleProvider);
      } catch (err) {
        setAuthError(formatFriendlyAuthError(err));
      }
      return;
    }
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const oauthCred = GoogleAuthProvider.credentialFromResult(result);
      if (oauthCred?.idToken || oauthCred?.accessToken) {
        const encoded = saveGoogleOAuthToken({
          idToken: oauthCred.idToken,
          accessToken: oauthCred.accessToken,
        });
        if (encoded) setApkEncodedToken(encoded);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setAuthError(formatFriendlyAuthError(redirectErr));
          return;
        }
      }
      setAuthError(formatFriendlyAuthError(err));
    }
  };

  const handleTokenAuth = useCallback(async (rawToken: string) => {
    setAuthError(null);
    setVerificationMessage(null);
    const parsed = parseApkAuthToken(rawToken);
    if (!parsed) {
      setAuthError(
        'That does not look like a valid EVIL discord Sign-In Token. Tap "Sign in with Google (in Chrome)" to get a fresh one.'
      );
      return;
    }
    try {
      const cred = GoogleAuthProvider.credential(parsed.idToken, parsed.accessToken);
      await signInWithCredential(auth, cred);
    } catch {
      setAuthError(
        'That Sign-In Token expired or is invalid. Tap "Sign in with Google (in Chrome)" to grab a fresh one.'
      );
    }
  }, []);

  // Listen for evildiscord://auth#t=... deep links from Chrome into the Android APK
  useEffect(() => {
    const pending = consumeNativePendingAuthUrl();
    if (pending) {
      void handleTokenAuth(pending);
    }
    const onApkAuth = (evt: Event) => {
      const detail = (evt as CustomEvent<string>).detail;
      if (typeof detail === 'string' && detail) {
        void handleTokenAuth(detail);
      }
    };
    window.addEventListener('evil-apk-auth', onApkAuth);
    return () => window.removeEventListener('evil-apk-auth', onApkAuth);
  }, [handleTokenAuth]);

  const handleEmailAuth = async (mode: EmailAuthMode, email: string, password: string) => {
    setAuthError(null);
    setVerificationMessage(null);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        try {
          await sendEmailVerification(cred.user);
          setVerificationMessage('Verification email sent! Check your inbox and Spam folder.');
        } catch (verifyErr) {
          setAuthError(formatFriendlyAuthError(verifyErr));
        }
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err) {
      setAuthError(formatFriendlyAuthError(err));
    }
  };

  const handleResendVerification = async () => {
    const current = auth.currentUser;
    if (!current) return;
    setAuthError(null);
    setVerificationMessage(null);
    try {
      await sendEmailVerification(current);
      setVerificationMessage('New verification email sent! Open the link in your inbox (or Spam folder).');
    } catch (err) {
      setAuthError(formatFriendlyAuthError(err));
    }
  };

  const handleCheckVerified = async () => {
    const current = auth.currentUser;
    if (!current) return;
    setAuthError(null);
    setVerificationMessage(null);
    try {
      await current.reload();
      await current.getIdToken(true);
      if (!current.emailVerified) {
        setAuthError('Your email is not verified yet. Tap the link we sent to your inbox first.');
        return;
      }
      setUnverifiedEmail(null);
      const ensured = await ensureUserProfile(current);
      setProfile(ensured);
      setProfilesMap((prev) => ({ ...prev, [ensured.uid]: ensured }));
    } catch (err) {
      setAuthError(formatFriendlyError(err, 'Could not verify your account yet. Please try again.'));
    }
  };

  const handleSignOutUnverified = async () => {
    setAuthError(null);
    setVerificationMessage(null);
    await signOut(auth);
  };

  const handleTestNotification = useCallback(() => {
    pushNotification({
      kind: 'test',
      title: 'Evil Discord',
      body: 'Test alert delivered!',
      target: { kind: 'bot' },
      tag: 'evil_test',
      forceDesktop: true,
    });
    if (notifPermission !== 'granted') {
      showToast('In-app alert sent! Enable OS alerts in Settings for background pop-ups.');
    }
  }, [notifPermission, pushNotification, showToast]);

  const handleStartDm = async (peer: UserProfile) => {
    if (!profile) return;
    if (peer.uid === profile.uid) {
      setActiveView({ kind: 'profile', userId: profile.uid });
      return;
    }
    try {
      setProfilesMap((prev) => ({ ...prev, [peer.uid]: peer }));
      const dmId = await getOrCreateDmChannel(profile.uid, peer.uid);
      setActiveView({ kind: 'dm', dmId, peerId: peer.uid });
      setMobileDrawerOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open direct message.', 'err');
    }
  };

  const handleSelectServer = (serverId: string) => {
    setActiveView({ kind: 'server', serverId, channelId: 'pending' });
    setMobileDrawerOpen(false);
  };

  const handleCreateServer = async (data: {
    name: string;
    description: string;
    iconKey: ServerDoc['iconKey'];
    accentColor: string;
    seedWelcomeLinks: boolean;
  }) => {
    if (!profile) return;
    const res = await createServer(profile, data);
    setActiveView({ kind: 'server', serverId: res.serverId, channelId: res.defaultChannelId });
    showToast(`Created ${data.name}! Invite code: ${res.inviteCode}`);
  };

  const handleCreateStarterServer = async () => {
    if (!profile) return;
    const res = await createServer(profile, {
      name: 'The Syndicate',
      description: 'EVIL discord HQ — clickable links, voice lounge, and friends.',
      iconKey: 'syndicate',
      accentColor: '#dc2626',
      seedWelcomeLinks: true,
    });
    setActiveView({ kind: 'server', serverId: res.serverId, channelId: res.defaultChannelId });
    showToast(`The Syndicate is live! Invite code: ${res.inviteCode}`);
  };

  const handleJoinServer = async (code: string) => {
    if (!profile) return;
    const res = await joinServerByInviteCode(profile, code);
    setActiveView({ kind: 'server', serverId: res.serverId, channelId: 'pending' });
    showToast(`Joined ${res.serverName}!`);
  };

  const handleJoinVoice = async (ch: ChannelDoc) => {
    if (!profile) return;
    if (activeVoice && activeVoice.serverId !== ch.serverId) {
      await leaveVoiceState(activeVoice.serverId, profile.uid);
    }
    await joinOrUpdateVoiceState(profile, ch.serverId, ch.id, micMuted, deafened);
    setActiveVoice({ serverId: ch.serverId, channelId: ch.id, channelName: ch.name });
    playVoiceChime(true);
    showToast(`Joined ${ch.name}`);
  };

  const handleLeaveVoice = async () => {
    if (!profile || !activeVoice) return;
    await leaveVoiceState(activeVoice.serverId, profile.uid);
    setActiveVoice(null);
    playVoiceChime(false);
  };

  const handleToggleMute = async () => {
    const next = !micMuted;
    setMicMuted(next);
    if (profile && activeVoice) {
      await joinOrUpdateVoiceState(profile, activeVoice.serverId, activeVoice.channelId, next, deafened);
    }
  };

  const handleToggleDeafen = async () => {
    const next = !deafened;
    setDeafened(next);
    if (profile && activeVoice) {
      await joinOrUpdateVoiceState(profile, activeVoice.serverId, activeVoice.channelId, micMuted, next);
    }
  };

  // --- 1-on-1 WebRTC Voice Call Actions ---
  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    const queued = [...pendingIceRef.current];
    pendingIceRef.current = [];
    for (const c of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // Ignore stale ICE candidates
      }
    }
  }, []);

  const acquireMicOrNull = async (): Promise<MediaStream | null> => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return null;
    }
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        return null;
      }
    }
  };

  // Keep remote audio & video streams strictly separated so screen-sharing NEVER resets <audio>.srcObject
  const attachRemoteTrack = (ev: RTCTrackEvent) => {
    const incoming = [ev.track, ...(ev.streams[0]?.getTracks() ?? [])];
    let addedAudio = false;
    let addedVideo = false;

    if (!remoteAudioStreamRef.current) {
      remoteAudioStreamRef.current = new MediaStream();
    }
    if (!remoteVideoStreamRef.current) {
      remoteVideoStreamRef.current = new MediaStream();
    }

    const audioStream = remoteAudioStreamRef.current;
    const videoStream = remoteVideoStreamRef.current;

    for (const track of incoming) {
      if (!track) continue;
      if (track.kind === 'audio') {
        if (!audioStream.getTracks().some((t) => t.id === track.id)) {
          audioStream.addTrack(track);
          addedAudio = true;
        }
      } else if (track.kind === 'video') {
        if (!videoStream.getTracks().some((t) => t.id === track.id)) {
          videoStream.addTrack(track);
          addedVideo = true;
          track.addEventListener('ended', () => {
            videoStream.removeTrack(track);
            const liveVideos = videoStream.getVideoTracks().filter((t) => t.readyState === 'live');
            setRemoteVideoStream(liveVideos.length > 0 ? new MediaStream(liveVideos) : null);
          });
        }
      }
    }

    if (addedAudio) {
      setRemoteStream((prev) => prev || audioStream);
    }
    if (addedVideo) {
      const liveVideos = videoStream.getVideoTracks().filter((t) => t.readyState === 'live');
      setRemoteVideoStream(liveVideos.length > 0 ? new MediaStream(liveVideos) : null);
    }
  };

  const triggerRenegotiation = useCallback(
    async (opts?: { iceRestart?: boolean; screenSharerId?: string }) => {
      const pc = pcRef.current;
      const current = activeCallRef.current;
      const myUid = profile?.uid;
      if (!pc || !current || !myUid) return;
      if (pc.signalingState !== 'stable') return;

      try {
        const seq = Math.max(renegotiateSeqRef.current, handledRenegotiateSeqRef.current) + 1;
        renegotiateSeqRef.current = seq;
        if (opts?.iceRestart) {
          lastIceRestartAtRef.current = Date.now();
          if (typeof pc.restartIce === 'function') pc.restartIce();
        }
        const offer = await pc.createOffer(
          opts?.iceRestart ? { iceRestart: true, offerToReceiveAudio: true } : { offerToReceiveAudio: true }
        );
        await pc.setLocalDescription(offer);
        await sendCallRenegotiateOffer({
          callId: current.callId,
          senderId: myUid,
          offer: { type: 'offer', sdp: offer.sdp || '' },
          seq,
          screenSharerId: opts?.screenSharerId,
        });
      } catch (err) {
        console.error('Renegotiation error:', err);
      }
    },
    [profile?.uid]
  );

  const handleRenegotiationSignal = useCallback(
    async (pc: RTCPeerConnection, data: CallDoc, myUid: string) => {
      // Sync remote screen sharer indicator cleanly
      const nextSharer = data.screenSharerId ?? '';
      setScreenSharerId(nextSharer);
      if (!nextSharer) {
        if (remoteVideoStreamRef.current) {
          remoteVideoStreamRef.current.getTracks().forEach((t) => {
            remoteVideoStreamRef.current?.removeTrack(t);
          });
        }
        setRemoteVideoStream(null);
      }

      // Sync seq counter so future offers we send always beat previous ones
      if (typeof data.renegotiateSeq === 'number' && data.renegotiateSeq > renegotiateSeqRef.current) {
        renegotiateSeqRef.current = data.renegotiateSeq;
      }

      // Incoming renegotiation offer from peer
      if (
        data.renegotiateOffer &&
        data.renegotiateBy &&
        data.renegotiateBy !== myUid &&
        typeof data.renegotiateSeq === 'number' &&
        data.renegotiateSeq > handledRenegotiateSeqRef.current
      ) {
        handledRenegotiateSeqRef.current = data.renegotiateSeq;
        try {
          // Handle rare simultaneous offer glare politely (callee yields, caller keeps)
          if (pc.signalingState !== 'stable') {
            await pc.setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit).catch(() => {});
          }
          await pc.setRemoteDescription(new RTCSessionDescription(data.renegotiateOffer));
          await flushPendingIce(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendCallRenegotiateAnswer({
            callId: data.id,
            answer: { type: 'answer', sdp: answer.sdp || '' },
            seq: data.renegotiateSeq,
          });
        } catch (err) {
          console.error('Failed handling peer renegotiation offer:', err);
        }
        return;
      }

      // Incoming renegotiation answer to our own offer
      if (
        data.renegotiateAnswer &&
        data.renegotiateBy === myUid &&
        typeof data.renegotiateAnswerSeq === 'number' &&
        data.renegotiateAnswerSeq === renegotiateSeqRef.current &&
        data.renegotiateAnswerSeq > handledAnswerSeqRef.current &&
        pc.signalingState === 'have-local-offer'
      ) {
        handledAnswerSeqRef.current = data.renegotiateAnswerSeq;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(data.renegotiateAnswer));
          await flushPendingIce(pc);
        } catch (err) {
          console.error('Failed applying renegotiation answer:', err);
        }
      }
    },
    [flushPendingIce]
  );

  const syncPeerState = (pc: RTCPeerConnection, hasMic: boolean) => {
    const cs = pc.connectionState;
    const ice = pc.iceConnectionState;
    if (cs === 'connected' || ice === 'connected' || ice === 'completed') {
      if (disconnectRetryTimerRef.current !== null) {
        window.clearTimeout(disconnectRetryTimerRef.current);
        disconnectRetryTimerRef.current = null;
      }
      setActiveCall((prev) =>
        prev
          ? {
              ...prev,
              connectionState: hasMic ? 'connected' : 'mic-unavailable',
              connectedAtMs: prev.connectedAtMs || Date.now(),
            }
          : null
      );
    } else if (cs === 'failed' || ice === 'failed') {
      if (disconnectRetryTimerRef.current !== null) {
        window.clearTimeout(disconnectRetryTimerRef.current);
        disconnectRetryTimerRef.current = null;
      }
      setActiveCall((prev) =>
        prev && prev.connectionState !== 'calling'
          ? { ...prev, connectionState: 'failed' }
          : prev
      );
      if (Date.now() - lastIceRestartAtRef.current > 8_000) {
        void triggerRenegotiation({ iceRestart: true });
      }
    } else if (cs === 'disconnected' || ice === 'disconnected') {
      setActiveCall((prev) =>
        prev && prev.connectionState === 'connected'
          ? { ...prev, connectionState: 'connecting' }
          : prev
      );
      if (disconnectRetryTimerRef.current === null) {
        disconnectRetryTimerRef.current = window.setTimeout(() => {
          disconnectRetryTimerRef.current = null;
          if (
            pcRef.current === pc &&
            (pc.iceConnectionState === 'disconnected' || pc.connectionState === 'disconnected') &&
            Date.now() - lastIceRestartAtRef.current > 8_000
          ) {
            void triggerRenegotiation({ iceRestart: true });
          }
        }, 4_000);
      }
    }
  };

  const handleStopScreenShare = useCallback(
    async (notifyPeer = true) => {
      const pc = pcRef.current;
      const stream = localScreenStreamRef.current;
      localScreenStreamRef.current = null;
      setLocalScreenStream(null);

      if (stream) {
        stream.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
      }

      if (pc && screenSendersRef.current.length > 0) {
        for (const sender of screenSendersRef.current) {
          try {
            pc.removeTrack(sender);
          } catch {
            // Ignore if already removed
          }
        }
        screenSendersRef.current = [];
      }

      if (notifyPeer && pc && activeCallRef.current && profile?.uid) {
        setScreenSharerId((prev) => (prev === profile.uid ? '' : prev));
        await triggerRenegotiation({ screenSharerId: '' });
      }
    },
    [profile?.uid, triggerRenegotiation]
  );

  const handleToggleScreenShare = useCallback(async () => {
    if (!profile || !activeCallRef.current || !pcRef.current) return;

    if (localScreenStreamRef.current) {
      await handleStopScreenShare(true);
      showToast('Stopped sharing screen.');
      return;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      showToast('Screen sharing is not supported on this device/browser.', 'err');
      return;
    }

    try {
      let displayStream: MediaStream;
      try {
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 30, max: 60 } },
          audio: true,
        });
      } catch {
        displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      }

      const pc = pcRef.current;
      if (!pc || !activeCallRef.current) {
        displayStream.getTracks().forEach((t) => t.stop());
        return;
      }

      localScreenStreamRef.current = displayStream;
      setLocalScreenStream(displayStream);
      setScreenSharerId(profile.uid);

      const addedSenders: RTCRtpSender[] = [];
      for (const track of displayStream.getTracks()) {
        const sender = pc.addTrack(track, displayStream);
        addedSenders.push(sender);
        if (track.kind === 'video') {
          track.onended = () => {
            void handleStopScreenShare(true);
          };
        }
      }
      screenSendersRef.current = addedSenders;

      await triggerRenegotiation({ screenSharerId: profile.uid });
      showToast('Sharing your screen!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg && !msg.toLowerCase().includes('cancel') && !msg.toLowerCase().includes('denied') && !msg.toLowerCase().includes('permission')) {
        showToast('Could not start screen sharing.', 'err');
      }
    }
  }, [handleStopScreenShare, profile, showToast, triggerRenegotiation]);

  const handleReconnectCallAudio = useCallback(() => {
    if (!pcRef.current || !activeCallRef.current) return;
    unlockAudio();
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !callMuted;
      });
    }
    void triggerRenegotiation({ iceRestart: true });
    showToast('Reconnecting call audio...');
  }, [callMuted, showToast, triggerRenegotiation]);

  const handleStartCall = async (peer: UserProfile) => {
    if (!profile) return;
    if (peer.uid === profile.uid) return;
    if (activeCallRef.current) {
      showToast('You are already in a call. Hang up first.', 'err');
      return;
    }
    if (typeof RTCPeerConnection === 'undefined') {
      showToast('Voice calling is not supported in this browser.', 'err');
      return;
    }

    unlockAudio();
    setMobileDrawerOpen(false);
    setProfilesMap((prev) => ({ ...prev, [peer.uid]: peer }));
    const localStream = await acquireMicOrNull();
    unlockAudio();
    localStreamRef.current = localStream;
    const hasMic = Boolean(localStream);
    if (!hasMic) {
      showToast('Microphone unavailable — joining in listen-only mode.', 'err');
    }

    const pc = new RTCPeerConnection(ICE_CONFIG);
    pcRef.current = pc;
    remoteAudioStreamRef.current = new MediaStream();
    remoteVideoStreamRef.current = new MediaStream();
    pc.ontrack = (ev) => attachRemoteTrack(ev);
    if (localStream) {
      localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    const localIceBuffer: RTCIceCandidateInit[] = [];
    let createdCallId: string | null = null;
    pc.onicecandidate = (ev) => {
      if (!ev.candidate) return;
      const json = ev.candidate.toJSON();
      if (createdCallId) {
        void addCallIceCandidate(createdCallId, 'callerCandidates', profile.uid, json);
      } else {
        localIceBuffer.push(json);
      }
    };

    pc.onconnectionstatechange = () => syncPeerState(pc, hasMic);
    pc.oniceconnectionstatechange = () => syncPeerState(pc, hasMic);

    try {
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      const callId = await createCallDoc({
        caller: profile,
        callee: { uid: peer.uid, displayName: peer.displayName },
        offer: { type: 'offer', sdp: offer.sdp || '' },
      });
      createdCallId = callId;

      for (const c of localIceBuffer) {
        void addCallIceCandidate(callId, 'callerCandidates', profile.uid, c);
      }

      setActiveCall({
        callId,
        role: 'caller',
        peerId: peer.uid,
        peerName: peer.displayName,
        connectionState: 'calling',
        connectedAtMs: null,
      });
      showToast(`Calling ${peer.displayName}...`);
      if (soundsEnabledRef.current) startRingtone(false);

      // Auto-end unanswered call after 45 seconds
      ringTimeoutRef.current = window.setTimeout(() => {
        if (activeCallRef.current?.callId === callId && activeCallRef.current.connectionState === 'calling') {
          showToast(`${peer.displayName} didn't answer.`);
          cleanupLocalCall({ playEnd: true, deleteCallAfterMs: callId });
          void endCallDoc(callId, 'ended');
        }
      }, 45_000);

      const unsubCall = onSnapshot(
        doc(db, 'calls', callId),
        async (snap) => {
          if (!snap.exists()) {
            cleanupLocalCall({ playEnd: true });
            return;
          }
          const data = snap.data() as CallDoc;
          if (data.status === 'declined') {
            showToast(`${peer.displayName} declined the call.`);
            cleanupLocalCall({ playEnd: true, deleteCallAfterMs: callId });
            return;
          }
          if (data.status === 'ended') {
            cleanupLocalCall({ playEnd: true, deleteCallAfterMs: callId });
            return;
          }
          if (data.status === 'accepted' && data.answer && !pc.currentRemoteDescription) {
            if (ringTimeoutRef.current !== null) {
              window.clearTimeout(ringTimeoutRef.current);
              ringTimeoutRef.current = null;
            }
            stopRingtone();
            setActiveCall((prev) =>
              prev ? { ...prev, connectionState: 'connecting' } : null
            );
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
              await flushPendingIce(pc);
              syncPeerState(pc, hasMic);
            } catch {
              showToast('Could not establish voice connection.', 'err');
            }
            return;
          }
          if (data.status === 'accepted' && pc.currentRemoteDescription) {
            await handleRenegotiationSignal(pc, data, profile.uid);
          }
        },
        (err) => {
          console.error('Active call doc error:', err);
          showToast(formatFriendlyError(err, 'Call connection interrupted.'), 'err');
        }
      );

      const unsubIce = onSnapshot(
        query(collection(db, 'calls', callId, 'calleeCandidates'), limit(200)),
        (snap) => {
          snap.docChanges().forEach((change) => {
            if (change.type !== 'added') return;
            if (handledCandidateIdsRef.current.has(change.doc.id)) return;
            handledCandidateIdsRef.current.add(change.doc.id);
            const data = change.doc.data() as IceCandidateDoc;
            const cand: RTCIceCandidateInit = {
              candidate: data.candidate,
              sdpMid: data.sdpMid,
              sdpMLineIndex: data.sdpMLineIndex,
            };
            if (pc.currentRemoteDescription) {
              void pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            } else {
              pendingIceRef.current.push(cand);
            }
          });
        },
        (err) => {
          console.error('Callee ICE listener error:', err);
        }
      );

      callUnsubsRef.current.push(unsubCall, unsubIce);
    } catch (err) {
      cleanupLocalCall();
      showToast(formatFriendlyError(err, 'Could not start voice call.'), 'err');
    }
  };

  const handleAcceptCall = async (call: CallDoc) => {
    if (!profile) return;
    unlockAudio();
    stopRingtone();
    setIncomingCall(null);

    if (typeof RTCPeerConnection === 'undefined') {
      showToast('Voice calling is not supported in this browser.', 'err');
      await endCallDoc(call.id, 'declined');
      return;
    }

    const localStream = await acquireMicOrNull();
    unlockAudio();
    localStreamRef.current = localStream;
    const hasMic = Boolean(localStream);
    if (!hasMic) {
      showToast('Microphone unavailable — answering in listen-only mode.', 'err');
    }

    const pc = new RTCPeerConnection(ICE_CONFIG);
    pcRef.current = pc;
    remoteAudioStreamRef.current = new MediaStream();
    remoteVideoStreamRef.current = new MediaStream();
    pc.ontrack = (ev) => attachRemoteTrack(ev);
    if (localStream) {
      localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.onicecandidate = (ev) => {
      if (!ev.candidate) return;
      void addCallIceCandidate(call.id, 'calleeCandidates', profile.uid, ev.candidate.toJSON());
    };

    pc.onconnectionstatechange = () => syncPeerState(pc, hasMic);
    pc.oniceconnectionstatechange = () => syncPeerState(pc, hasMic);

    setActiveCall({
      callId: call.id,
      role: 'callee',
      peerId: call.callerId,
      peerName: call.callerName,
      connectionState: 'connecting',
      connectedAtMs: null,
    });

    try {
      const unsubCall = onSnapshot(
        doc(db, 'calls', call.id),
        async (snap) => {
          if (!snap.exists()) {
            cleanupLocalCall({ playEnd: true });
            return;
          }
          const data = snap.data() as CallDoc;
          if (data.status === 'ended' || data.status === 'declined') {
            cleanupLocalCall({ playEnd: true, deleteCallAfterMs: call.id });
            return;
          }
          if (data.status === 'accepted' && pc.currentRemoteDescription) {
            await handleRenegotiationSignal(pc, data, profile.uid);
          }
        },
        (err) => {
          console.error('Incoming call doc error:', err);
          showToast(formatFriendlyError(err, 'Call connection interrupted.'), 'err');
        }
      );

      const unsubIce = onSnapshot(
        query(collection(db, 'calls', call.id, 'callerCandidates'), limit(200)),
        (snap) => {
          snap.docChanges().forEach((change) => {
            if (change.type !== 'added') return;
            if (handledCandidateIdsRef.current.has(change.doc.id)) return;
            handledCandidateIdsRef.current.add(change.doc.id);
            const data = change.doc.data() as IceCandidateDoc;
            const cand: RTCIceCandidateInit = {
              candidate: data.candidate,
              sdpMid: data.sdpMid,
              sdpMLineIndex: data.sdpMLineIndex,
            };
            if (pc.currentRemoteDescription) {
              void pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            } else {
              pendingIceRef.current.push(cand);
            }
          });
        },
        (err) => {
          console.error('Caller ICE listener error:', err);
        }
      );

      callUnsubsRef.current.push(unsubCall, unsubIce);

      await pc.setRemoteDescription(new RTCSessionDescription(call.offer));
      await flushPendingIce(pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await answerCallDoc(call.id, { type: 'answer', sdp: answer.sdp || '' });
      syncPeerState(pc, hasMic);
    } catch (err) {
      cleanupLocalCall();
      showToast(formatFriendlyError(err, 'Could not answer call.'), 'err');
    }
  };

  const handleDeclineCall = async (call: CallDoc) => {
    stopRingtone();
    setIncomingCall(null);
    playCallEndTone();
    await endCallDoc(call.id, 'declined');
    window.setTimeout(() => {
      void deleteCallDoc(call.id);
    }, 5000);
  };

  const handleHangUpCall = async () => {
    const current = activeCallRef.current;
    if (!current) return;
    cleanupLocalCall({ playEnd: true, deleteCallAfterMs: current.callId });
    await endCallDoc(current.callId, 'ended');
  };

  const handleToggleCallMute = () => {
    setCallMuted((prev) => {
      const next = !prev;
      if (localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = !next;
        });
      }
      return next;
    });
  };

  const messageTarget =
    activeServerId && activeChannelId && activeChannel?.type === 'text'
      ? ({ kind: 'server', serverId: activeServerId, channelId: activeChannelId } as const)
      : activeDmId
        ? ({ kind: 'dm', dmId: activeDmId } as const)
        : null;

  const handleSendMessage = async (
    content: string,
    replyTo: { id: string; authorName: string; preview: string } | null
  ) => {
    if (!profile || !messageTarget) return;
    if (messageTarget.kind === 'server') {
      await sendChannelMessage(profile, messageTarget.serverId, messageTarget.channelId, content, replyTo);
    } else {
      await sendDmMessage(profile, messageTarget.dmId, content, replyTo);
    }
  };

  const handleSendVoiceMessage = async (
    clip: { mimeType: string; durationSec: number; dataBase64: string },
    replyTo: { id: string; authorName: string; preview: string } | null
  ) => {
    if (!profile || !messageTarget) return;
    const saved = await saveAudioClip({
      authorId: profile.uid,
      scopeKind: messageTarget.kind,
      serverId: messageTarget.kind === 'server' ? messageTarget.serverId : '',
      scopeId: messageTarget.kind === 'server' ? messageTarget.channelId : messageTarget.dmId,
      mimeType: clip.mimeType,
      durationSec: clip.durationSec,
      dataBase64: clip.dataBase64,
    });
    const token = `[[voice:${saved.clipId}:${saved.durationSec}]]`;
    if (messageTarget.kind === 'server') {
      await sendChannelMessage(profile, messageTarget.serverId, messageTarget.channelId, token, replyTo);
    } else {
      await sendDmMessage(profile, messageTarget.dmId, token, replyTo);
    }
    showToast(`Sent voice message (${formatDuration(saved.durationSec)})`);
  };

  const handleToggleReaction = async (msgId: string, emoji: string, hasReacted: boolean) => {
    if (!profile || !messageTarget) return;
    // Optimistic local update
    setReactionsByMessage((prev) => {
      const existing = prev[msgId] || [];
      if (hasReacted) {
        return { ...prev, [msgId]: existing.filter((r) => !(r.uid === profile.uid && r.emoji === emoji)) };
      }
      return {
        ...prev,
        [msgId]: [...existing, { id: `opt_${Date.now()}`, uid: profile.uid, emoji }],
      };
    });
    await toggleReaction(messageTarget, msgId, profile.uid, emoji, hasReacted);
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied to clipboard');
    } catch {
      showToast('Could not copy text', 'err');
    }
  };

  const openProfileCardById = async (targetUid: string, fallback?: ServerMember) => {
    const cached = profilesMap[targetUid];
    if (cached) {
      setProfileCardTarget(cached);
      return;
    }
    const snap = await getDoc(doc(db, 'profiles', targetUid)).catch(() => null);
    if (snap?.exists()) {
      const data = snap.data() as UserProfile;
      setProfilesMap((prev) => ({ ...prev, [data.uid]: data }));
      setProfileCardTarget(data);
    } else if (fallback) {
      setProfileCardTarget({
        uid: fallback.uid,
        username: fallback.username,
        usernameLower: fallback.username.toLowerCase(),
        displayName: fallback.displayName,
        friendCode: '',
        bio: '',
        avatarColor: fallback.avatarColor,
        photoURL: fallback.photoURL,
        status: 'online',
        customStatus: '',
      });
    }
  };

  const pendingRequestCount = friendRequests.filter(
    (r) => r.status === 'pending' && r.receiverId === uid
  ).length;

  if (!authReady) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-[#100e11] text-sm text-[#b9b0bc]">
        Loading EVIL discord...
      </div>
    );
  }

  if (!profile || (apkAuthActive && !new URLSearchParams(window.location.search).has('web'))) {
    if (apkAuthActive || !profile) {
      return (
        <SignInScreen
          onSignIn={handleSignIn}
          onEmailAuth={handleEmailAuth}
          onTokenAuth={handleTokenAuth}
          error={authError}
          unverifiedEmail={unverifiedEmail}
          verificationMessage={verificationMessage}
          onResendVerification={handleResendVerification}
          onCheckVerified={handleCheckVerified}
          onSignOut={handleSignOutUnverified}
          apkAuthMode={apkAuthActive}
          apkEncodedToken={apkEncodedToken}
          apkSignedInEmail={auth.currentUser?.email || null}
          onContinueToWebApp={() => {
            setApkAuthActive(false);
            window.history.replaceState({}, '', window.location.pathname);
          }}
        />
      );
    }
  }

  const dmPeer = activeView.kind === 'dm' ? profilesMap[activeView.peerId] || null : null;
  const isOwner = activeServer?.ownerId === profile.uid || isAppOwner;

  const relationshipForModal = (targetUid: string): 'friend' | 'pending' | 'none' => {
    const rel = friendRequests.find((r) => r.participants.includes(targetUid) && r.status !== 'declined');
    if (rel?.status === 'accepted') return 'friend';
    if (rel?.status === 'pending') return 'pending';
    return 'none';
  };

  const handleSelectNotification = (n: AppNotification) => {
    if (!n.target) return;
    if (n.target.kind === 'friends') {
      setActiveView({ kind: 'friends' });
    } else if (n.target.kind === 'bot') {
      setActiveView({ kind: 'bot' });
    } else if (n.target.kind === 'dm') {
      setActiveView({ kind: 'dm', dmId: n.target.dmId, peerId: n.target.peerId });
    } else if (n.target.kind === 'server') {
      setActiveView({ kind: 'server', serverId: n.target.serverId, channelId: n.target.channelId });
    }
  };

  const notificationBellNode = (
    <NotificationBell
      notifications={notifications}
      permission={notifPermission}
      onRequestPermission={() => void handleRequestNotifications()}
      onSelectNotification={handleSelectNotification}
      onMarkAllRead={() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))}
      onClearAll={() => setNotifications([])}
    />
  );

  return (
    <div className="relative flex h-[100dvh] w-full max-w-[100vw] overflow-hidden bg-[#100e11] text-[#f4f1f4]">
      {/* Mobile drawer backdrop */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/65 backdrop-blur-[1px] md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Rail + Channel Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-30 flex max-w-[100vw] transition-transform duration-200 md:static md:translate-x-0 ${
          mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <ServerRail
          memberships={memberships}
          activeView={activeView}
          pendingRequestCount={pendingRequestCount}
          onSelectFriends={() => {
            setActiveView({ kind: 'friends' });
            setMobileDrawerOpen(false);
          }}
          onSelectServer={handleSelectServer}
          onOpenCreateServer={() => setCreateServerOpen(true)}
          onOpenJoinServer={() => setJoinServerCode('')}
        />
        <ChannelSidebar
          currentUser={profile}
          isAppOwner={isAppOwner}
          presenceNow={presenceNow}
          activeView={activeView}
          activeServer={activeServer}
          channels={channels}
          voiceStates={voiceStates}
          dmChannels={dmChannels}
          profilesMap={profilesMap}
          pendingRequestCount={pendingRequestCount}
          activeVoice={activeVoice}
          micMuted={micMuted}
          deafened={deafened}
          onSelectFriends={() => {
            setActiveView({ kind: 'friends' });
            setMobileDrawerOpen(false);
          }}
          onSelectBot={() => {
            setActiveView({ kind: 'bot' });
            setMobileDrawerOpen(false);
          }}
          onSelectDm={(dmId, peerId) => {
            setActiveView({ kind: 'dm', dmId, peerId });
            setMobileDrawerOpen(false);
          }}
          onSelectChannel={(ch) => {
            if (activeServerId) {
              setActiveView({ kind: 'server', serverId: activeServerId, channelId: ch.id });
            }
            setMobileDrawerOpen(false);
          }}
          onOpenCreateChannel={(t) => setCreateChannelType(t)}
          onDeleteChannel={(ch) => {
            if (!activeServerId) return;
            setConfirmDialog({
              title: `Delete #${ch.name}?`,
              body: 'This will remove the channel from the server sidebar.',
              confirmLabel: 'Delete Channel',
              onConfirm: async () => {
                await deleteChannel(activeServerId, ch.id);
                showToast(`Deleted #${ch.name}`);
              },
            });
          }}
          onOpenInvite={() => setInviteModalOpen(true)}
          onOpenServerSettings={() => setServerSettingsOpen(true)}
          onLeaveServer={() => {
            if (!activeServer) return;
            if (isOwner) {
              setConfirmDialog({
                title: `Delete ${activeServer.name}?`,
                body: 'This deletes the server entry and invite code permanently.',
                confirmLabel: 'Delete Server',
                onConfirm: async () => {
                  await deleteServerByOwner(activeServer.ownerId, activeServer);
                  setActiveView({ kind: 'friends' });
                  if (isAppOwner) void refreshAllServers();
                  showToast(`Deleted ${activeServer.name}`);
                },
              });
            } else {
              setConfirmDialog({
                title: `Leave ${activeServer.name}?`,
                body: 'You can rejoin later using the server invite code.',
                confirmLabel: 'Leave Server',
                onConfirm: async () => {
                  await leaveServer(profile.uid, activeServer.id);
                  setActiveView({ kind: 'friends' });
                  showToast(`Left ${activeServer.name}`);
                },
              });
            }
          }}
          onOpenMyProfile={() => {
            setActiveView({ kind: 'profile', userId: profile.uid });
            setMobileDrawerOpen(false);
          }}
          onOpenUserSettings={() => setUserSettingsOpen(true)}
          onToggleMute={() => void handleToggleMute()}
          onToggleDeafen={() => void handleToggleDeafen()}
          onLeaveVoice={() => void handleLeaveVoice()}
        />
      </div>

      {/* Main Content Area */}
      <main className="flex h-full flex-1 min-w-0 flex-col">
        <div className="flex min-h-0 flex-1 min-w-0">
        {activeView.kind === 'friends' && (
          <FriendsView
            currentUser={profile}
            isAppOwner={isAppOwner}
            presenceNow={presenceNow}
            allServers={allServers}
            friendRequests={friendRequests}
            profilesMap={profilesMap}
            hasServers={memberships.length > 0}
            onStartDm={(peer) => void handleStartDm(peer)}
            onStartCall={(peer) => void handleStartCall(peer)}
            onViewProfile={(peer) => setActiveView({ kind: 'profile', userId: peer.uid })}
            onCreateStarterServer={handleCreateStarterServer}
            onOpenJoinServer={() => setJoinServerCode('')}
            onOpenServer={(srvId) => {
              setActiveView({ kind: 'server', serverId: srvId, channelId: 'pending' });
              setMobileDrawerOpen(false);
            }}
            onRefreshAllServers={() => void refreshAllServers()}
            onEditServer={(srv) => setOwnerEditServer(srv)}
            onDeleteServer={(srv) => {
              setConfirmDialog({
                title: `Delete ${srv.name}?`,
                body: 'This permanently deletes this server and its invite code across EVIL discord.',
                confirmLabel: 'Delete Server',
                onConfirm: async () => {
                  await deleteServerByOwner(srv.ownerId, srv);
                  if (activeServerId === srv.id) {
                    setActiveView({ kind: 'friends' });
                  }
                  void refreshAllServers();
                  showToast(`Deleted ${srv.name}`);
                },
              });
            }}
            onToast={showToast}
            onOpenMobileMenu={() => setMobileDrawerOpen(true)}
            notificationSlot={notificationBellNode}
          />
        )}

        {activeView.kind === 'bot' && (
          <BotChatView
            currentUser={profile}
            onTriggerTestNotification={handleTestNotification}
            onOpenMobileMenu={() => setMobileDrawerOpen(true)}
            notificationSlot={notificationBellNode}
          />
        )}

        {activeView.kind === 'profile' && (() => {
          const targetProfile =
            activeView.userId === profile.uid
              ? profile
              : profilesMap[activeView.userId] || profile;
          const isSelf = targetProfile.uid === profile.uid;
          const edge = friendRequests.find(
            (r) => r.participants.includes(targetProfile.uid) && r.status !== 'declined'
          );
          const rel: 'friend' | 'pending-in' | 'pending-out' | 'none' =
            edge?.status === 'accepted'
              ? 'friend'
              : edge?.status === 'pending'
                ? edge.receiverId === profile.uid
                  ? 'pending-in'
                  : 'pending-out'
                : 'none';
          return (
            <ProfilePage
              target={targetProfile}
              isSelf={isSelf}
              isAppOwner={isAppOwner}
              googlePhotoURL={isSelf ? auth.currentUser?.photoURL || undefined : undefined}
              relationship={rel}
              onBack={() => setActiveView({ kind: 'friends' })}
              onSaveProfile={async (updates) => {
                await updateUserProfile(targetProfile.uid, updates);
                const cleanUsername = sanitizeUsername(updates.username);
                const nextProfile: UserProfile = {
                  ...targetProfile,
                  ...updates,
                  username: cleanUsername,
                  usernameLower: cleanUsername.toLowerCase(),
                };
                if (isSelf) {
                  setProfile(nextProfile);
                }
                setProfilesMap((prev) => ({ ...prev, [targetProfile.uid]: nextProfile }));
                showToast(
                  isSelf
                    ? 'Profile saved and updated live!'
                    : `Updated ${nextProfile.displayName}'s profile live!`
                );
              }}
              onSignOut={async () => {
                if (activeCallRef.current) {
                  await handleHangUpCall();
                }
                if (activeVoice) {
                  await leaveVoiceState(activeVoice.serverId, profile.uid).catch(() => {});
                  setActiveVoice(null);
                }
                await updateUserPresence(profile.uid, false);
                await signOut(auth);
              }}
              onSendDm={(peer) => void handleStartDm(peer)}
              onStartCall={(peer) => void handleStartCall(peer)}
              onAddFriend={async (peer) => {
                try {
                  await sendFriendRequest(profile, peer);
                  showToast(`Sent friend request to ${peer.displayName}`);
                } catch (err) {
                  showToast(formatFriendlyError(err, 'Could not send friend request.'), 'err');
                }
              }}
              onAcceptFriend={async () => {
                if (!edge) return;
                await respondFriendRequest(edge.id, 'accepted');
                showToast(`You are now friends with ${targetProfile.displayName}!`);
              }}
              onToast={showToast}
              onOpenMobileMenu={() => setMobileDrawerOpen(true)}
              notificationSlot={notificationBellNode}
            />
          );
        })()}

        {activeView.kind === 'dm' && (
          <ChatView
            mode="dm"
            title={dmPeer?.displayName || 'Direct Message'}
            subtitle={dmPeer?.customStatus || (dmPeer ? `@${dmPeer.username}` : '')}
            dmPeer={dmPeer}
            messages={messages}
            reactionsByMessage={reactionsByMessage}
            profilesMap={profilesMap}
            currentUid={profile.uid}
            isServerOwner={false}
            isAppOwner={isAppOwner}
            presenceNow={presenceNow}
            showMemberToggle={false}
            membersOpen={false}
            onToggleMembers={() => {}}
            onInviteClick={(code) => setJoinServerCode(code)}
            onSendMessage={handleSendMessage}
            onSendVoiceMessage={handleSendVoiceMessage}
            onStartCall={(peer) => void handleStartCall(peer)}
            activeCallPeerId={activeCall?.peerId ?? null}
            onEditMessage={async (msgId, content) => {
              if (!messageTarget) return;
              try {
                await editMessage(messageTarget, msgId, content);
                showToast('Message updated');
              } catch (err) {
                showToast(formatFriendlyError(err, 'Could not edit message.'), 'err');
              }
            }}
            onDeleteMessage={async (msgId) => {
              if (!messageTarget) return;
              try {
                await deleteMessage(messageTarget, msgId);
                showToast('Message deleted');
              } catch (err) {
                showToast(formatFriendlyError(err, 'Could not delete message.'), 'err');
              }
            }}
            onTogglePin={async (msg) => {
              if (!messageTarget) return;
              try {
                await togglePinMessage(messageTarget, msg.id, !msg.pinned);
              } catch (err) {
                showToast(formatFriendlyError(err, 'Could not update pin.'), 'err');
              }
            }}
            onToggleReaction={handleToggleReaction}
            onCopyText={(t) => void handleCopyText(t)}
            onAuthorClick={(id) => void openProfileCardById(id)}
            onOpenMobileMenu={() => setMobileDrawerOpen(true)}
            onBotTestNotification={handleTestNotification}
            notificationSlot={notificationBellNode}
          />
        )}

        {activeView.kind === 'server' && activeChannel?.type === 'voice' && (
          <>
            <VoiceRoomView
              channel={activeChannel}
              participants={voiceStates.filter((v) => v.channelId === activeChannel.id)}
              currentUid={profile.uid}
              isConnectedHere={
                activeVoice?.serverId === activeChannel.serverId &&
                activeVoice?.channelId === activeChannel.id
              }
              micMuted={micMuted}
              deafened={deafened}
              onJoin={() => void handleJoinVoice(activeChannel)}
              onLeave={() => void handleLeaveVoice()}
              onToggleMute={() => void handleToggleMute()}
              onToggleDeafen={() => void handleToggleDeafen()}
              onOpenMobileMenu={() => setMobileDrawerOpen(true)}
            />
            {membersOpen && (
              <MemberList
                members={members}
                profilesMap={profilesMap}
                presenceNow={presenceNow}
                onSelectMember={(id, fallback) => void openProfileCardById(id, fallback)}
              />
            )}
          </>
        )}

        {activeView.kind === 'server' && activeChannel?.type === 'text' && (
          <>
            <ChatView
              mode="channel"
              title={activeChannel.name}
              subtitle={activeChannel.topic}
              channels={channels}
              messages={messages}
              reactionsByMessage={reactionsByMessage}
              profilesMap={profilesMap}
              currentUid={profile.uid}
              isServerOwner={isOwner}
              isAppOwner={isAppOwner}
              presenceNow={presenceNow}
              showMemberToggle
              membersOpen={membersOpen}
              onToggleMembers={() => setMembersOpen((v) => !v)}
              onChannelClick={(chId) => {
                if (activeServerId) {
                  setActiveView({ kind: 'server', serverId: activeServerId, channelId: chId });
                }
              }}
              onInviteClick={(code) => setJoinServerCode(code)}
              onSendMessage={handleSendMessage}
              onSendVoiceMessage={handleSendVoiceMessage}
              onEditMessage={async (msgId, content) => {
                if (!messageTarget) return;
                try {
                  await editMessage(messageTarget, msgId, content);
                  showToast('Message updated');
                } catch (err) {
                  showToast(formatFriendlyError(err, 'Could not edit message.'), 'err');
                }
              }}
              onDeleteMessage={async (msgId) => {
                if (!messageTarget) return;
                try {
                  await deleteMessage(messageTarget, msgId);
                  showToast('Message deleted');
                } catch (err) {
                  showToast(formatFriendlyError(err, 'Could not delete message.'), 'err');
                }
              }}
              onTogglePin={async (msg) => {
                if (!messageTarget) return;
                try {
                  await togglePinMessage(messageTarget, msg.id, !msg.pinned);
                } catch (err) {
                  showToast(formatFriendlyError(err, 'Could not update pin.'), 'err');
                }
              }}
              onToggleReaction={handleToggleReaction}
              onCopyText={(t) => void handleCopyText(t)}
              onAuthorClick={(id) => void openProfileCardById(id)}
              onOpenMobileMenu={() => setMobileDrawerOpen(true)}
              onBotTestNotification={handleTestNotification}
              notificationSlot={notificationBellNode}
            />
            {membersOpen && (
              <MemberList
                members={members}
                profilesMap={profilesMap}
                presenceNow={presenceNow}
                onSelectMember={(id, fallback) => void openProfileCardById(id, fallback)}
              />
            )}
          </>
        )}

        {activeView.kind === 'server' && !activeChannel && (
          <div className="flex flex-1 items-center justify-center bg-[#201c22] text-sm text-[#8a7f8e]">
            Loading server channels...
          </div>
        )}
        </div>
      </main>

      {/* Modals */}
      {createServerOpen && (
        <CreateServerModal
          onClose={() => setCreateServerOpen(false)}
          onSubmit={handleCreateServer}
        />
      )}
      {joinServerCode !== null && (
        <JoinServerModal
          initialCode={joinServerCode}
          onClose={() => setJoinServerCode(null)}
          onJoin={handleJoinServer}
        />
      )}
      {createChannelType && activeServerId && (
        <CreateChannelModal
          defaultType={createChannelType}
          onClose={() => setCreateChannelType(null)}
          onSubmit={async (data) => {
            const ch = await createChannel(profile.uid, activeServerId, data);
            setActiveView({ kind: 'server', serverId: activeServerId, channelId: ch.id });
            showToast(`Created #${ch.name}`);
          }}
        />
      )}
      {inviteModalOpen && activeServer && (
        <InviteModal
          server={activeServer}
          onClose={() => setInviteModalOpen(false)}
          onToast={(m) => showToast(m)}
        />
      )}
      {(serverSettingsOpen && activeServer) || ownerEditServer ? (
        <ServerSettingsModal
          server={ownerEditServer || activeServer!}
          onClose={() => {
            setServerSettingsOpen(false);
            setOwnerEditServer(null);
          }}
          onSave={async (data) => {
            const target = ownerEditServer || activeServer!;
            await updateServerMeta(target.ownerId, target.id, data);
            if (isAppOwner) void refreshAllServers();
            showToast('Server settings saved');
          }}
        />
      ) : null}
      {userSettingsOpen && (
        <UserSettingsModal
          profile={profile}
          soundsEnabled={soundsEnabled}
          notificationPermission={notifPermission}
          onRequestNotifications={handleRequestNotifications}
          onTestNotification={handleTestNotification}
          onToggleSounds={() => setSoundsEnabled((v) => !v)}
          onSave={async (data) => {
            await updateUserProfile(profile.uid, data);
            const cleanUsername = sanitizeUsername(data.username);
            const nextProfile: UserProfile = {
              ...profile,
              ...data,
              username: cleanUsername,
              usernameLower: cleanUsername.toLowerCase(),
            };
            setProfile(nextProfile);
            setProfilesMap((prev) => ({ ...prev, [profile.uid]: nextProfile }));
            showToast('Profile updated');
          }}
          onSignOut={async () => {
            if (activeCallRef.current) {
              await handleHangUpCall();
            }
            if (activeVoice) {
              await leaveVoiceState(activeVoice.serverId, profile.uid).catch(() => {});
              setActiveVoice(null);
            }
            await updateUserPresence(profile.uid, false);
            await signOut(auth);
            setUserSettingsOpen(false);
          }}
          onClose={() => setUserSettingsOpen(false)}
        />
      )}
      {profileCardTarget && (
        <ProfileCardModal
          profile={profilesMap[profileCardTarget.uid] || profileCardTarget}
          isSelf={profileCardTarget.uid === profile.uid}
          isAppOwner={isAppOwner}
          relationship={relationshipForModal(profileCardTarget.uid)}
          onClose={() => setProfileCardTarget(null)}
          onSendDm={() => void handleStartDm(profileCardTarget)}
          onStartCall={() => void handleStartCall(profileCardTarget)}
          onOpenFullProfile={() => setActiveView({ kind: 'profile', userId: profileCardTarget.uid })}
          onAddFriend={async () => {
            try {
              await sendFriendRequest(profile, profileCardTarget);
              showToast(`Sent friend request to ${profileCardTarget.displayName}`);
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Failed', 'err');
            }
          }}
        />
      )}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#181519] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-white">{confirmDialog.title}</h3>
            <p className="mt-2 text-sm text-[#b9b0bc]">{confirmDialog.body}</p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="rounded-lg px-4 py-2 text-sm text-[#b9b0bc] hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await confirmDialog.onConfirm();
                  setConfirmDialog(null);
                }}
                className="rounded-lg bg-[#dc2626] px-4 py-2 text-sm font-semibold text-white hover:bg-[#ef4444] cursor-pointer"
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incoming & Active 1-on-1 Voice Calls */}
      {incomingCall && !activeCall && (
        <IncomingCallModal
          call={incomingCall}
          callerProfile={profilesMap[incomingCall.callerId]}
          onAccept={(c) => void handleAcceptCall(c)}
          onDecline={(c) => void handleDeclineCall(c)}
        />
      )}
      {activeCall && (
        <ActiveCallOverlay
          peerName={activeCall.peerName}
          peerProfile={profilesMap[activeCall.peerId]}
          connectionState={activeCall.connectionState}
          connectedAtMs={activeCall.connectedAtMs}
          muted={callMuted}
          deafened={callDeafened}
          remoteStream={remoteStream}
          remoteVideoStream={remoteVideoStream}
          localScreenStream={localScreenStream}
          isScreenSharing={Boolean(localScreenStream)}
          screenSharerName={
            screenSharerId
              ? profilesMap[screenSharerId]?.displayName || activeCall.peerName
              : null
          }
          onToggleMute={handleToggleCallMute}
          onToggleDeafen={() => setCallDeafened((v) => !v)}
          onToggleScreenShare={() => void handleToggleScreenShare()}
          onReconnectAudio={handleReconnectCallAudio}
          onHangUp={() => void handleHangUpCall()}
        />
      )}

      {/* Clickable Notification Banners */}
      <NotificationBannerStack
        banners={banners}
        onSelect={handleSelectNotification}
        onDismiss={dismissBanner}
      />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-lg border px-4 py-2.5 text-sm font-medium shadow-2xl ${
            toast.tone === 'err'
              ? 'border-red-500/40 bg-red-950/95 text-red-100'
              : 'border-white/15 bg-[#181519] text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <EvilDiscordApp />
    </ErrorBoundary>
  );
}
