import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, getIpcToken } from "./api";
import type {
  AiProviderInfo,
  BackendLogEntry,
  BenchmarkStatusResponse,
  Finding,
  GuardStatus,
  LocalClientInfo,
  LocalMcpEntry,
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
  loadCachedSkills: () => Promise<void>;
  refreshSkills: (force?: boolean) => Promise<void>;

  benchmarkStatus: BenchmarkStatusResponse | null;
  setBenchmarkStatus: React.Dispatch<React.SetStateAction<BenchmarkStatusResponse | null>>;
  refreshBenchmark: () => Promise<void>;

  aiProviders: AiProviderInfo[];
  refreshAiProviders: () => Promise<AiProviderInfo[]>;

  logs: BackendLogEntry[];
  logsPaused: boolean;
  setLogsPaused: React.Dispatch<React.SetStateAction<boolean>>;
  clearLogs: () => void;

  terminalOpen: boolean;
  setTerminalOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const DataCacheContext = createContext<DataCacheValue | null>(null);

export function DataCacheProvider({ children }: { children: React.ReactNode }) {
  const [scans, setScans] = useState<ScanHistoryItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [guardStatus, setGuardStatus] = useState<GuardStatus | null>(null);
  const [guardClients, setGuardClients] = useState<LocalClientInfo[]>([]);
  const [guardServers, setGuardServers] = useState<LocalMcpEntry[]>([]);
  const [guardPins, setGuardPins] = useState<PinEntry[]>([]);
  const [guardEvents, setGuardEvents] = useState<ProxyEvent[]>([]);
  const [trifecta, setTrifecta] = useState<Finding[]>([]);
  const [shadowing, setShadowing] = useState<Finding[]>([]);
  const [sseConnected, setSseConnected] = useState(false);

  const [skillsData, setSkillsData] = useState<SkillDiscoverResponse | null>(null);
  const [skillsBusy, setSkillsBusy] = useState(false);
  const [benchmarkStatus, setBenchmarkStatus] = useState<BenchmarkStatusResponse | null>(null);
  const [aiProviders, setAiProviders] = useState<AiProviderInfo[]>([]);

  const [logs, setLogs] = useState<BackendLogEntry[]>([]);
  const [logsPaused, setLogsPaused] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);

  const refreshScans = useCallback(async () => {
    try {
      const list = await api.listScans();
      setScans(list);
    } catch {
      // keep cache
    }
  }, []);

  const refreshProjects = useCallback(async () => {
    try {
      const list = await api.getProjects();
      setProjects(list);
    } catch {
      // keep cache
    }
  }, []);

  const refreshGuard = useCallback(async () => {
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
  }, []);

  const loadCachedSkills = useCallback(async () => {
    try {
      const res = await api.getCachedSkills();
      setSkillsData(res);
    } catch {
      // keep cache
    }
  }, []);

  const refreshSkills = useCallback(async (force = false) => {
    setSkillsBusy(true);
    try {
      const res = await api.discoverSkills({ refresh: force, force });
      setSkillsData(res);
    } catch {
      // keep existing cache
    } finally {
      setSkillsBusy(false);
    }
  }, []);

  const refreshBenchmark = useCallback(async () => {
    try {
      const res = await api.benchmarkStatus();
      setBenchmarkStatus(res);
    } catch {
      // keep cache
    }
  }, []);

  const refreshAiProviders = useCallback(async () => {
    try {
      const list = await api.aiProviders();
      setAiProviders(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  // Preload everything once on boot so route switches NEVER flash loading
  useEffect(() => {
    void refreshScans();
    void refreshProjects();
    void refreshGuard();
    void loadCachedSkills();
    void refreshBenchmark();
    void refreshAiProviders();
    api
      .getSystemLogs(200)
      .then((initial) => setLogs(initial))
      .catch(() => {});
  }, [refreshScans, refreshProjects, refreshGuard, loadCachedSkills, refreshBenchmark, refreshAiProviders]);

  // Single persistent global Guard SSE stream
  useEffect(() => {
    const token = getIpcToken();
    const url = token
      ? `/api/guard/events/stream?token=${encodeURIComponent(token)}`
      : "/api/guard/events/stream";
    let es: EventSource | null = null;
    const ingest = (raw: string) => {
      try {
        const parsed = JSON.parse(raw) as ProxyEvent;
        if (!parsed?.event_id) return;
        setGuardEvents((prev) => {
          if (prev.some((e) => e.event_id === parsed.event_id)) return prev;
          return [parsed, ...prev].slice(0, 100);
        });
      } catch {
        // ignore keepalive
      }
    };
    try {
      es = new EventSource(url);
      es.onopen = () => setSseConnected(true);
      es.onerror = () => setSseConnected(false);
      es.onmessage = (m) => ingest(m.data);
      es.addEventListener("proxy_event", (ev) => ingest((ev as MessageEvent).data));
    } catch {
      setSseConnected(false);
    }
    return () => es?.close();
  }, []);

  // Persistent Live Backend Log SSE stream (/api/system/logs/stream)
  useEffect(() => {
    const token = getIpcToken();
    const url = token
      ? `/api/system/logs/stream?token=${encodeURIComponent(token)}`
      : "/api/system/logs/stream";
    let es: EventSource | null = null;
    const ingest = (raw: string) => {
      try {
        const parsed = JSON.parse(raw) as BackendLogEntry;
        if (!parsed?.message) return;
        setLogs((prev) => {
          if (prev.some((l) => l.id === parsed.id && parsed.id !== undefined)) return prev;
          return [...prev, parsed].slice(-400);
        });
      } catch {
        // ignore
      }
    };
    try {
      es = new EventSource(url);
      es.addEventListener("log_line", (ev) => {
        if (!logsPaused) ingest((ev as MessageEvent).data);
      });
      es.onmessage = (m) => {
        if (!logsPaused) ingest(m.data);
      };
    } catch {
      // ignore if backend lacks log stream
    }
    return () => es?.close();
  }, [logsPaused]);

  // Global Ctrl+J shortcut to toggle macOS Console/Terminal drawer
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

  const value = useMemo<DataCacheValue>(
    () => ({
      scans,
      setScans,
      refreshScans,
      projects,
      setProjects,
      refreshProjects,
      activeProjectId,
      setActiveProjectId,
      guardStatus,
      setGuardStatus,
      guardClients,
      guardServers,
      guardPins,
      setGuardPins,
      guardEvents,
      setGuardEvents,
      trifecta,
      shadowing,
      sseConnected,
      refreshGuard,
      skillsData,
      setSkillsData,
      skillsBusy,
      loadCachedSkills,
      refreshSkills,
      benchmarkStatus,
      setBenchmarkStatus,
      refreshBenchmark,
      aiProviders,
      refreshAiProviders,
      logs,
      logsPaused,
      setLogsPaused,
      clearLogs,
      terminalOpen,
      setTerminalOpen,
    }),
    [
      scans,
      refreshScans,
      projects,
      refreshProjects,
      activeProjectId,
      guardStatus,
      guardClients,
      guardServers,
      guardPins,
      guardEvents,
      trifecta,
      shadowing,
      sseConnected,
      refreshGuard,
      skillsData,
      skillsBusy,
      loadCachedSkills,
      refreshSkills,
      benchmarkStatus,
      refreshBenchmark,
      aiProviders,
      refreshAiProviders,
      logs,
      logsPaused,
      clearLogs,
      terminalOpen,
    ],
  );

  return <DataCacheContext.Provider value={value}>{children}</DataCacheContext.Provider>;
}

export function useDataCache(): DataCacheValue {
  const ctx = useContext(DataCacheContext);
  if (!ctx) throw new Error("useDataCache must be used within DataCacheProvider");
  return ctx;
}
