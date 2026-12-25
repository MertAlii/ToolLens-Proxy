import { useState } from "react";
import { Badge, Banner, Button, Dialog, DialogHeader, Divider, Text } from "@astryxdesign/core";
import { BellRing, RotateCcw, ShieldAlert, Sparkles, Trash2 } from "lucide-react";
import { api } from "../../lib/api";
import { useDataCache } from "../../lib/dataCache";
import { playNotificationSound } from "../../lib/sound";
import { useApp } from "../../lib/theme";
import type { LiveTestResponse } from "../../lib/types";
import { APP_VERSION_TAG } from "../../lib/version";

export function DeveloperModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const {
    resolvedLang,
    setShowSplash,
    setUiScale,
    setReducedMotion,
    settings,
  } = useApp();
  const {
    sendTestNotification,
    setGuardEvents,
    setGuardPins,
    setSkillsData,
    setScans,
    setProjects,
  } = useDataCache();
  const tr = resolvedLang === "tr";

  const [notifBusy, setNotifBusy] = useState(false);
  const [notifSent, setNotifSent] = useState<string | null>(null);
  const [proxyBusy, setProxyBusy] = useState(false);
  const [proxyResult, setProxyResult] = useState<LiveTestResponse | null>(null);
  const [proxyError, setProxyError] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const handleOpenChange = (next: boolean) => {
    if (!next) onClose();
  };

  const handleReplayWelcome = () => {
    setShowSplash(true);
    onClose();
  };

  const handleTestNotification = async () => {
    if (notifBusy) return;
    setNotifBusy(true);
    setNotifSent(null);
    try {
      const created = await sendTestNotification();
      if (!created) {
        if (settings.notification_sound !== false) {
          playNotificationSound("high");
        }
        setNotifSent(tr ? "Yerel ses çalındı (API yanıt vermedi)" : "Played chime (API unavailable)");
      } else {
        setNotifSent(tr ? "Test bildirimi gönderildi" : "Test notification sent");
      }
    } catch {
      if (settings.notification_sound !== false) {
        playNotificationSound("high");
      }
      setNotifSent(tr ? "Bildirim gönderilemedi" : "Failed to send notification");
    } finally {
      setNotifBusy(false);
    }
  };

  const handleResetUi = () => {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("toollens.")) toRemove.push(k);
      }
      for (const k of toRemove) localStorage.removeItem(k);
      localStorage.removeItem("toollens.theme");
      localStorage.removeItem("toollens.lang");
      localStorage.removeItem("toollens.uiScale");
      localStorage.removeItem("toollens.fontScale");
      localStorage.removeItem("toollens.reducedMotion");
      localStorage.removeItem("toollens.sidebarCollapsed");
      localStorage.removeItem("toollens.onboarding_completed");
      localStorage.removeItem("toollens.terms_accepted");
      localStorage.removeItem("toollens.initial_pc_scan_done");
    } catch {
      // ignore storage errors
    }
    setUiScale(1);
    setReducedMotion("system");
    window.location.reload();
  };

  const handleFactoryReset = async () => {
    if (resetBusy) return;
    setResetBusy(true);
    setResetError(null);
    try {
      await api.factoryReset(false);
      try {
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith("toollens.") || k.startsWith("toollens_"))) {
            toRemove.push(k);
          }
        }
        for (const k of toRemove) localStorage.removeItem(k);
      } catch {
        // ignore storage errors
      }
      setGuardEvents([]);
      setGuardPins([]);
      setSkillsData(null);
      setScans([]);
      setProjects([]);
      setUiScale(1);
      setReducedMotion("system");
      window.location.href = "/";
    } catch (err) {
      setResetError(err instanceof Error ? err.message : String(err));
      setResetBusy(false);
    }
  };

  const handleLiveProxyTest = async () => {
    if (proxyBusy) return;
    setProxyBusy(true);
    setProxyResult(null);
    setProxyError(null);
    try {
      const res = await api.runLiveTest();
      setProxyResult(res);
    } catch (err) {
      setProxyError(err instanceof Error ? err.message : String(err));
    } finally {
      setProxyBusy(false);
    }
  };

  const rowClass =
    "flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5";

  return (
    <Dialog
      isOpen={open}
      onOpenChange={handleOpenChange}
      width="min(540px, 94vw)"
      maxHeight="88dvh"
      padding={0}
      purpose="info"
    >
      <div
        className="flex flex-col overflow-hidden"
        style={{ background: "var(--color-background-surface)" }}
        data-testid="developer-modal"
      >
        <div className="px-5 pt-5 pb-4 shrink-0 border-b border-[var(--border)]">
          <DialogHeader
            title={tr ? "Geliştirici Seçenekleri" : "Developer Options"}
            subtitle={
              tr
                ? "İç tanılama, bildirim, önbellek sıfırlama ve proxy test araçları."
                : "Internal diagnostics, notifications, UI reset, and proxy test tools."
            }
            onOpenChange={handleOpenChange}
          />
        </div>

        <div className="overflow-y-auto mac-scroll divide-y divide-[var(--border)]">
          <div className={rowClass}>
            <div className="flex items-start gap-3 min-w-0">
              <Sparkles size={17} strokeWidth={1.75} className="shrink-0 mt-0.5" style={{ color: "var(--color-text-secondary)" }} />
              <div className="min-w-0 space-y-0.5">
                <Text size="sm" weight="medium" color="primary" display="block">
                  {tr ? "Karşılama ekranını tekrar izle" : "Replay welcome screen"}
                </Text>
                <Text type="supporting" size="xsm" color="secondary" display="block">
                  {tr
                    ? "Başlangıç tanıtım ve kurulum akışını yeniden açar."
                    : "Re-opens the onboarding intro and setup flow."}
                </Text>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              label={tr ? "Aç" : "Replay"}
              onClick={handleReplayWelcome}
            />
          </div>

          <div className="px-4 py-3.5 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <BellRing size={17} strokeWidth={1.75} className="shrink-0 mt-0.5" style={{ color: "var(--color-text-secondary)" }} />
                <div className="min-w-0 space-y-0.5">
                  <Text size="sm" weight="medium" color="primary" display="block">
                    {tr ? "Test bildirimi gönder" : "Send test notification"}
                  </Text>
                  <Text type="supporting" size="xsm" color="secondary" display="block">
                    {tr
                      ? "Bildirim merkezini ve uyarı sesini doğrular."
                      : "Verifies the notification center and alert sound."}
                  </Text>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                isLoading={notifBusy}
                label={tr ? "Gönder" : "Send"}
                onClick={() => void handleTestNotification()}
              />
            </div>
            {notifSent && (
              <div className="pl-7">
                <Badge variant="info" label={notifSent} />
              </div>
            )}
          </div>

          <div className={rowClass}>
            <div className="flex items-start gap-3 min-w-0">
              <RotateCcw size={17} strokeWidth={1.75} className="shrink-0 mt-0.5" style={{ color: "var(--color-text-secondary)" }} />
              <div className="min-w-0 space-y-0.5">
                <Text size="sm" weight="medium" color="primary" display="block">
                  {tr ? "UI Sıfırla" : "Reset UI"}
                </Text>
                <Text type="supporting" size="xsm" color="secondary" display="block">
                  {tr
                    ? "Tüm localStorage tercihlerini temizler ve uygulamayı yeniler."
                    : "Clears all toollens.* local preferences and reloads the app."}
                </Text>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              label={tr ? "Sıfırla" : "Reset"}
              data-testid="dev-reset-ui-btn"
              onClick={handleResetUi}
            />
          </div>

          <div className="px-4 py-3.5 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <ShieldAlert size={17} strokeWidth={1.75} className="shrink-0 mt-0.5" style={{ color: "var(--color-text-secondary)" }} />
                <div className="min-w-0 space-y-0.5">
                  <Text size="sm" weight="medium" color="primary" display="block">
                    {tr ? "Canlı Proxy Saldırı Testi" : "Live Proxy Attack Test"}
                  </Text>
                  <Text type="supporting" size="xsm" color="secondary" display="block">
                    {tr
                      ? "Rug-pull, prompt injection ve DLP engellemelerini canlı test eder."
                      : "Runs synthetic rug-pull, prompt injection, and DLP proxy checks."}
                  </Text>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                isLoading={proxyBusy}
                label={tr ? "Çalıştır" : "Run"}
                data-testid="dev-live-proxy-test-btn"
                onClick={() => void handleLiveProxyTest()}
              />
            </div>

            {proxyResult && (
              <Banner
                status={proxyResult.passed ? "success" : "error"}
                title={
                  proxyResult.passed
                    ? tr
                      ? "Test Başarılı"
                      : "Test Passed"
                    : tr
                      ? "Test Başarısız"
                      : "Test Failed"
                }
                description={
                  [
                    proxyResult.rug_pull_code !== undefined ? `rug:${proxyResult.rug_pull_code}` : "",
                    proxyResult.injection_code !== undefined ? `inj:${proxyResult.injection_code}` : "",
                    proxyResult.dlp_code !== undefined ? `dlp:${proxyResult.dlp_code}` : "",
                    proxyResult.details || "",
                  ]
                    .filter(Boolean)
                    .join(" · ") || undefined
                }
              />
            )}

            {proxyError && (
              <Banner
                status="error"
                title={tr ? "Proxy Test Hatası" : "Proxy Test Error"}
                description={proxyError}
              />
            )}
          </div>

          <div className="px-4 py-3.5 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <Trash2 size={17} strokeWidth={1.75} className="shrink-0 mt-0.5" style={{ color: "var(--critical)" }} />
                <div className="min-w-0 space-y-0.5">
                  <Text size="sm" weight="medium" color="primary" display="block">
                    {tr ? "Her şeyi sıfırla" : "Factory reset"}
                  </Text>
                  <Text type="supporting" size="xsm" color="secondary" display="block">
                    {tr
                      ? "Taramaları, projeleri, sohbetleri, eklenti önbelleğini, ayarları ve pinleri siler; uygulamayı ilk açılış ekranıyla başlatır."
                      : "Erases scans, projects, chats, skill cache, settings, and pins, then reopens from the welcome screen."}
                  </Text>
                </div>
              </div>
              {!confirmResetOpen && (
                <Button
                  variant="secondary"
                  size="sm"
                  label={tr ? "Her şeyi sıfırla" : "Reset all"}
                  data-testid="dev-factory-reset-btn"
                  onClick={() => {
                    setResetError(null);
                    setConfirmResetOpen(true);
                  }}
                />
              )}
            </div>

            {confirmResetOpen && (
              <div
                className="rounded-[var(--r-md)] border p-3 space-y-2.5"
                style={{
                  borderColor: "var(--critical)",
                  background: "var(--critical-bg)",
                }}
                data-testid="dev-factory-reset-confirm"
              >
                <Text size="xsm" color="primary" display="block">
                  {tr
                    ? "Tüm yerel veriler (projeler, taramalar, sohbetler, skill önbelleği, ayarlar ve pinler) silinecek. Benchmark git deposu önbelleği korunur. Emin misiniz?"
                    : "All local data (projects, scans, chats, skill cache, settings, and pins) will be erased. The benchmark git cache is kept. Are you sure?"}
                </Text>
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    isDisabled={resetBusy}
                    label={tr ? "Vazgeç" : "Cancel"}
                    onClick={() => setConfirmResetOpen(false)}
                  />
                  <Button
                    variant="destructive"
                    size="sm"
                    isLoading={resetBusy}
                    label={tr ? "Evet, her şeyi sil" : "Yes, erase everything"}
                    data-testid="dev-factory-reset-confirm-btn"
                    onClick={() => void handleFactoryReset()}
                  />
                </div>
              </div>
            )}

            {resetError && (
              <Banner
                status="error"
                title={tr ? "Sıfırlama Hatası" : "Reset Error"}
                description={resetError}
              />
            )}
          </div>
        </div>

        <Divider />
        <div
          className="px-5 py-3 flex items-center justify-between gap-2 shrink-0"
          style={{ background: "var(--color-background-card)" }}
        >
          <Text size="2xs" color="secondary">
            ToolLens {APP_VERSION_TAG}
          </Text>
          <Button variant="ghost" size="sm" label={tr ? "Kapat" : "Close"} onClick={onClose} />
        </div>
      </div>
    </Dialog>
  );
}
