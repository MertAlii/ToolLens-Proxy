import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { api, getIpcToken } from "./api";
import { type SkillAiMode, type SkillScanProgress } from "./skillsStream";
import { makeInitialSkillsProgress, runSkillsStreamWithFallback } from "./skillsCacheRunner";
import {
  type BenchmarkProgress,
  makeInitialBenchmarkProgress,
  streamBenchmarkRun,
} from "./benchmarkStream";
import { playNotificationSound } from "./sound";
import { useApp } from "./theme";
import { sendNativeNotification } from "./windowBridge";
import type { ChatMessage } from "../components/layout/CopilotMessages";
import type {
  AiProviderInfo,
  BackendLogEntry,
  BenchmarkStatusResponse,
  Finding,
  GuardStatus,
  LocalClientInfo,
  LocalMcpEntry,
  NotificationItem,
  PinEntry,
  ProjectItem,
  ProxyEvent,
  ScanHistoryItem,
  SkillDiscoverResponse,
} from "./types";

interface DataCacheValue {
  scans: ScanHistoryItem[];
  setScans: React.Dispatch<React.SetStateAction<ScanHistoryItem[]>>;
  refreshScans: () => Promise<void>;

  projects: ProjectItem[];
  setProjects: React.Dispatch<React.SetStateAction<ProjectItem[]>>;
  refreshProjects: () => Promise<void>;
  activeProjectId: string | null;
  setActiveProjectId: React.Dispatch<React.SetStateAction<string | null>>;

  guardStatus: GuardStatus | null;
  setGuardStatus: React.Dispatch<React.SetStateAction<GuardStatus | null>>;
  guardLoaded: boolean;
  guardClients: LocalClientInfo[];
  guardServers: LocalMcpEntry[];
  guardPins: PinEntry[];
  setGuardPins: React.Dispatch<React.SetStateAction<PinEntry[]>>;
  guardEvents: ProxyEvent[];
  setGuardEvents: React.Dispatch<React.SetStateAction<ProxyEvent[]>>;
  trifecta: Finding[];
  shadowing: Finding[];
  sseConnected: boolean;
  refreshGuard: () => Promise<void>;

  skillsData: SkillDiscoverResponse | null;
  setSkillsData: React.Dispatch<React.SetStateAction<SkillDiscoverResponse | null>>;
  skillsBusy: boolean;
  skillsProgress: SkillScanProgress | null;
  loadCachedSkills: () => Promise<void>;
  refreshSkills: (force?: boolean, aiMode?: SkillAiMode) => Promise<void>;
  cancelSkillsScan: () => Promise<number>;

  benchmarkStatus: BenchmarkStatusResponse | null;
  setBenchmarkStatus: React.Dispatch<React.SetStateAction<BenchmarkStatusResponse | null>>;
  refreshBenchmark: () => Promise<void>;
  benchmarkRunning: boolean;
  benchmarkProgress: BenchmarkProgress | null;
  benchmarkError: string | null;
  setBenchmarkError: React.Dispatch<React.SetStateAction<string | null>>;
  runBenchmark: (aiTriage?: boolean) => Promise<void>;
  cancelBenchmark: () => void;

  aiProviders: AiProviderInfo[];
  refreshAiProviders: () => Promise<AiProviderInfo[]>;

  logs: BackendLogEntry[];
  logsPaused: boolean;
  setLogsPaused: React.Dispatch<React.SetStateAction<boolean>>;
  clearLogs: () => void;

  terminalOpen: boolean;
  setTerminalOpen: React.Dispatch<React.SetStateAction<boolean>>;

  copilotMessages: ChatMessage[];
  setCopilotMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  copilotStreaming: boolean;
  setCopilotStreaming: React.Dispatch<React.SetStateAction<boolean>>;
  copilotSessionId: string;
  setCopilotSessionId: React.Dispatch<React.SetStateAction<string>>;

  notifications: NotificationItem[];
  unreadNotifications: number;
  notificationToasts: NotificationItem[];
  dismissToast: (id: string) => void;
  markNotificationsRead: (id?: string | null) => Promise<void>;
  clearNotifications: () => Promise<void>;
  sendTestNotification: () => Promise<NotificationItem | null>;
}

const DataCacheContext = createContext<DataCacheValue | null>(null);

export function DataCacheProvider({ children }: { children: React.ReactNode }) {
  const { settings, settingsLoaded, showSplash } = useApp();
  const location = useLocation();
  const appReady =
    settingsLoaded && Boolean(settings.onboarding_completed && settings.terms_accepted) && !showSplash;
  const notifSoundRef = useRef(settings.notification_sound !== false);
  useEffect(() => { notifSoundRef.current = settings.notification_sound !== false; }, [settings.notification_sound]);
  const [scans, setScans] = useState<ScanHistoryItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [guardStatus, setGuardStatus] = useState<GuardStatus | null>(null);
  const [guardLoaded, setGuardLoaded] = useState(false);
  const [guardClients, setGuardClients] = useState<LocalClientInfo[]>([]);
  const [guardServers, setGuardServers] = useState<LocalMcpEntry[]>([]);
  const [guardPins, setGuardPins] = useState<PinEntry[]>([]);
  const [guardEvents, setGuardEvents] = useState<ProxyEvent[]>([]);
  const [trifecta, setTrifecta] = useState<Finding[]>([]);
  const [shadowing, setShadowing] = useState<Finding[]>([]);
  const [sseConnected, setSseConnected] = useState(false);

  const [skillsData, setSkillsData] = useState<SkillDiscoverResponse | null>(null);
  const [skillsBusy, setSkillsBusy] = useState(false);
  const [skillsProgress, setSkillsProgress] = useState<SkillScanProgress | null>(null);
  const skillsAbortRef = useRef<AbortController | null>(null);
  const [benchmarkStatus, setBenchmarkStatus] = useState<BenchmarkStatusResponse | null>(null);
  const [benchmarkRunning, setBenchmarkRunning] = useState(false);
  const [benchmarkProgress, setBenchmarkProgress] = useState<BenchmarkProgress | null>(null);
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);
  const benchmarkAbortRef = useRef<AbortController | null>(null);
  const [aiProviders, setAiProviders] = useState<AiProviderInfo[]>([]);

  const [logs, setLogs] = useState<BackendLogEntry[]>([]);
  const [logsPaused, setLogsPaused] = useState(false);
  const logsPausedRef = useRef(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [copilotMessages, setCopilotMessages] = useState<ChatMessage[]>([]);
  const [copilotStreaming, setCopilotStreaming] = useState(false);
  const [copilotSessionId, setCopilotSessionId] = useState("");
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationToasts, setNotificationToasts] = useState<NotificationItem[]>([]);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => { logsPausedRef.current = logsPaused; }, [logsPaused]);

  const refreshScans = useCallback(async () => {
    try { setScans(await api.listScans()); } catch { /* keep cache */ }
  }, []);

  const refreshProjects = useCallback(async () => {
    try { setProjects(await api.getProjects()); } catch { /* keep cache */ }
  }, []);

  const refreshGuard = useCallback(async () => {
    try {
      const [stRes, clRes, pinRes, localRes] = await Promise.allSettled([
        api.guardStatus(),
        api.guardClients(),
        api.guardPins(),
        api.localClients(),
      ]);
      if (stRes.status === "fulfilled") {
        setGuardStatus(stRes.value);
        if (stRes.value.recent_events?.length) {
          setGuardEvents((prev) => {
            const seen = new Set(prev.map((e) => e.event_id));
            const merged = [...prev, ...stRes.value.recent_events!.filter((e) => !seen.has(e.event_id))];
            return merged.slice(0, 100);
          });
        } else {
          setGuardEvents((prev) =>
            prev.filter((e) => Boolean(e.metadata?.synthetic) || e.server_name === "live-test-server"),
          );
        }
      }
      if (clRes.status === "fulfilled") {
        setGuardClients(clRes.value.clients);
        setGuardServers(clRes.value.allServers);
      }
      if (pinRes.status === "fulfilled") setGuardPins(pinRes.value);
      if (localRes.status === "fulfilled") {
        setTrifecta(localRes.value.trifecta ?? []);
        setShadowing(localRes.value.shadowing ?? []);
      }
    } finally {
      setGuardLoaded(true);
    }
  }, []);

  const loadCachedSkills = useCallback(async () => {
    try { setSkillsData(await api.getCachedSkills()); } catch { /* keep cache */ }
  }, []);

  const cancelSkillsScan = useCallback(async (): Promise<number> => {
    const active = skillsAbortRef.current;
    skillsAbortRef.current = null;
    active?.abort();
    setSkillsBusy(false);
    setSkillsProgress(null);
    await new Promise((r) => window.setTimeout(r, 150));
    try {
      const cached = await api.getCachedSkills();
      setSkillsData(cached);
      const aiDone = cached.items.filter((i) => i.ai_reviewed).length;
      return aiDone || cached.items.length;
    } catch {
      return 0;
    }
  }, []);

  const refreshSkills = useCallback(async (force = false, aiMode: SkillAiMode = "all") => {
    skillsAbortRef.current?.abort();
    const ctrl = new AbortController();
    skillsAbortRef.current = ctrl;
    setSkillsBusy(true);
    setSkillsProgress(makeInitialSkillsProgress());
    try {
      const res = await runSkillsStreamWithFallback(
        { force, aiMode }, ctrl.signal,
        (ev) => { if (!ctrl.signal.aborted) setSkillsProgress(ev); },
        (updated) => {
          if (ctrl.signal.aborted) return;
          setSkillsData((prev) =>
            prev ? { ...prev, items: prev.items.map((it) => (it.path.toLowerCase() === updated.path.toLowerCase() ? updated : it)) } : prev,
          );
        },
      );
      if (res && !ctrl.signal.aborted) setSkillsData(res);
    } finally {
      if (skillsAbortRef.current === ctrl) {
        skillsAbortRef.current = null;
        setSkillsBusy(false);
        setSkillsProgress(null);
      }
    }
  }, []);

  const refreshBenchmark = useCallback(async () => {
    try { setBenchmarkStatus(await api.benchmarkStatus()); } catch { /* keep cache */ }
  }, []);

  const cancelBenchmark = useCallback(() => {
    const active = benchmarkAbortRef.current;
    benchmarkAbortRef.current = null;
    active?.abort();
    setBenchmarkRunning(false);
    setBenchmarkProgress(null);
  }, []);

  const runBenchmark = useCallback(async (aiTriage = false) => {
    if (benchmarkAbortRef.current) return;
    const ctrl = new AbortController();
    benchmarkAbortRef.current = ctrl;
    setBenchmarkRunning(true);
    setBenchmarkError(null);
    setBenchmarkProgress(makeInitialBenchmarkProgress());
    try {
      const report = await streamBenchmarkRun(
        (ev) => {
          if (!ctrl.signal.aborted) setBenchmarkProgress(ev);
        },
        ctrl.signal,
        Boolean(aiTriage),
      );
      if (!ctrl.signal.aborted) {
        setBenchmarkStatus((prev) => ({
          ...(prev ?? { datasets: {} }),
          datasets: report.datasets ?? prev?.datasets ?? {},
          latest_result: report,
        }));
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        setBenchmarkError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (benchmarkAbortRef.current === ctrl) {
        benchmarkAbortRef.current = null;
        setBenchmarkRunning(false);
        setBenchmarkProgress(null);
      }
    }
  }, []);

  const refreshAiProviders = useCallback(async () => {
    try { const list = await api.aiProviders(); setAiProviders(list); return list; } catch { return []; }
  }, []);

  const logsWanted = appReady && (terminalOpen || location.pathname === "/terminal");

  useEffect(() => {
    if (!appReady) return;
    void refreshScans();
    void refreshProjects();
    void refreshGuard();
    void loadCachedSkills();
    api.getNotifications().then((res) => {
      const items = res.items ?? [];
      for (const it of items) seenNotifIdsRef.current.add(it.id);
      setNotifications(items);
    }).catch(() => {});
    const timer = window.setTimeout(() => {
      void refreshAiProviders();
    }, 800);
    return () => window.clearTimeout(timer);
  }, [appReady, refreshScans, refreshProjects, refreshGuard, loadCachedSkills, refreshAiProviders]);

  useEffect(() => {
    if (!appReady || !location.pathname.startsWith("/benchmark") || benchmarkStatus) return;
    void refreshBenchmark();
  }, [appReady, location.pathname, benchmarkStatus, refreshBenchmark]);

  // Single unified SSE stream (proxy_event + notification) to preserve HTTP/1.1 connection pool
  const pushIncomingNotification = useCallback((item: NotificationItem) => {
    if (!item?.id || seenNotifIdsRef.current.has(item.id)) return;
    seenNotifIdsRef.current.add(item.id);
    setNotifications((prev) => [item, ...prev.filter((x) => x.id !== item.id)].slice(0, 100));
    setNotificationToasts((prev) => [item, ...prev.filter((x) => x.id !== item.id)].slice(0, 4));
    const isTr = (document.documentElement.lang || "tr").toLowerCase().startsWith("tr");
    const nTitle = isTr ? item.title_tr : item.title_en;
    const nBody = isTr ? item.body_tr : item.body_en;
    if (notifSoundRef.current) playNotificationSound(item.severity);
    void sendNativeNotification(nTitle, nBody).then((sent) => {
      if (!sent && typeof Notification !== "undefined" && Notification.permission === "granted") {
        try { new Notification(nTitle, { body: nBody }); } catch { /* ignore */ }
      }
    });
    window.setTimeout(() => {
      setNotificationToasts((prev) => prev.filter((t) => t.id !== item.id));
    }, 5200);
  }, []);

  useEffect(() => {
    if (!appReady) return;
    const token = getIpcToken();
    const url = token
      ? `/api/system/events/stream?token=${encodeURIComponent(token)}`
      : "/api/system/events/stream";
    let es: EventSource | null = null;
    const ingestProxy = (raw: string) => {
      try {
        const parsed = JSON.parse(raw) as ProxyEvent;
        if (!parsed?.event_id) return;
        let isNew = false;
        setGuardEvents((prev) => {
          if (prev.some((e) => e.event_id === parsed.event_id)) return prev;
          isNew = true;
          return [parsed, ...prev].slice(0, 100);
        });
        const isSynthetic = Boolean(parsed.metadata?.synthetic) || parsed.server_name === "live-test-server";
        if (isNew && !isSynthetic) {
          const act = (parsed.action || "").toLowerCase();
          const isBlock = act === "block" || act === "blocked" || act === "deny";
          const isAllow = act === "allow" || act === "allowed";
          if (isBlock || isAllow) {
            setGuardStatus((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                events_count: (prev.events_count ?? 0) + 1,
                blocked_count: (prev.blocked_count ?? 0) + (isBlock ? 1 : 0),
                allowed_count: (prev.allowed_count ?? 0) + (isAllow ? 1 : 0),
              };
            });
          }
        }
      } catch {
        // ignore keepalive
      }
    };
    const ingestNotif = (raw: string) => {
      try {
        const parsed = JSON.parse(raw) as NotificationItem;
        if (parsed?.id) pushIncomingNotification(parsed);
      } catch {
        // ignore keepalive
      }
    };
    const timer = window.setTimeout(() => {
      try {
        es = new EventSource(url);
        es.onopen = () => setSseConnected(true);
        es.onerror = () => setSseConnected(false);
        es.addEventListener("proxy_event", (ev) => ingestProxy((ev as MessageEvent).data));
        es.addEventListener("notification", (ev) => ingestNotif((ev as MessageEvent).data));
      } catch {
        setSseConnected(false);
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      es?.close();
    };
  }, [appReady, pushIncomingNotification]);

  // Lightweight log polling (frees socket immediately; avoids holding a 2nd/3rd SSE connection)
  useEffect(() => {
    if (!logsWanted) return;
    let active = true;
    const fetchLogs = () => {
      if (logsPausedRef.current) return;
      api.getSystemLogs(200).then((rows) => {
        if (active && !logsPausedRef.current) setLogs(rows);
      }).catch(() => {});
    };
    api.getSystemLogs(200).then((initial) => {
      if (active) setLogs(initial);
    }).catch(() => {});
    const timer = window.setInterval(fetchLogs, 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [logsWanted]);

  // Global Ctrl+J shortcut to toggle Console/Terminal drawer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setTerminalOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const clearLogs = useCallback(() => setLogs([]), []);
  const dismissToast = useCallback((id: string) => {
    setNotificationToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const markNotificationsRead = useCallback(async (id: string | null = null) => {
    setNotifications((prev) => prev.map((n) => (id === null || n.id === id ? { ...n, read: true } : n)));
    try { await api.markNotificationsRead(id); } catch { /* optimistic */ }
  }, []);

  const clearNotifications = useCallback(async () => {
    setNotifications([]);
    setNotificationToasts([]);
    try { await api.clearNotifications(); } catch { /* optimistic */ }
  }, []);

  const sendTestNotification = useCallback(async (): Promise<NotificationItem | null> => {
    try {
      const created = await api.sendTestNotification();
      if (created?.id) pushIncomingNotification(created);
      return created;
    } catch {
      return null;
    }
  }, [pushIncomingNotification]);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const value = useMemo<DataCacheValue>(
    () => ({
      scans, setScans, refreshScans,
      projects, setProjects, refreshProjects, activeProjectId, setActiveProjectId,
      guardStatus, setGuardStatus, guardLoaded, guardClients, guardServers, guardPins, setGuardPins,
      guardEvents, setGuardEvents, trifecta, shadowing, sseConnected, refreshGuard,
      skillsData, setSkillsData, skillsBusy, skillsProgress, loadCachedSkills, refreshSkills, cancelSkillsScan,
      benchmarkStatus, setBenchmarkStatus, refreshBenchmark,
      benchmarkRunning, benchmarkProgress, benchmarkError, setBenchmarkError, runBenchmark, cancelBenchmark,
      aiProviders, refreshAiProviders,
      logs, logsPaused, setLogsPaused, clearLogs,
      terminalOpen, setTerminalOpen,
      copilotMessages, setCopilotMessages, copilotStreaming, setCopilotStreaming, copilotSessionId, setCopilotSessionId,
      notifications, unreadNotifications, notificationToasts, dismissToast,
      markNotificationsRead, clearNotifications, sendTestNotification,
    }),
    [
      scans, refreshScans, projects, refreshProjects, activeProjectId,
      guardStatus, guardLoaded, guardClients, guardServers, guardPins, guardEvents, trifecta, shadowing, sseConnected, refreshGuard,
      skillsData, skillsBusy, skillsProgress, loadCachedSkills, refreshSkills, cancelSkillsScan,
      benchmarkStatus, refreshBenchmark, benchmarkRunning, benchmarkProgress, benchmarkError, runBenchmark, cancelBenchmark,
      aiProviders, refreshAiProviders, logs, logsPaused, clearLogs, terminalOpen,
      copilotMessages, copilotStreaming, copilotSessionId,
      notifications, unreadNotifications, notificationToasts, dismissToast,
      markNotificationsRead, clearNotifications, sendTestNotification,
    ],
  );

  return <DataCacheContext.Provider value={value}>{children}</DataCacheContext.Provider>;
}

export function useDataCache(): DataCacheValue {
  const ctx = useContext(DataCacheContext);
  if (!ctx) throw new Error("useDataCache must be used within DataCacheProvider");
  return ctx;
}
