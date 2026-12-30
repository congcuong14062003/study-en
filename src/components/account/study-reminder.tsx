"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { JourneyMascot } from "@/components/course/journey-mascot";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

type Status = { enabled: boolean; publicKey: string; reminder: { id: string; title: string; body: string; userId: string } | null };
const status = () => api<Status>("/reminders", { cache: "no-store" });
const manage = (action: string, sub: PushSubscription) =>
  api<{ enabled: boolean }>("/reminders/" + action, { method: "POST", body: JSON.stringify(sub) });

const supported = () => window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const blockedHint = "Thông báo đang bị chặn. Mở quyền trang web cạnh thanh địa chỉ, chọn Thông báo → Cho phép, tải lại trang rồi bật trên thiết bị này.";

async function subscribe(key: string) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error(permission === "denied" ? blockedHint : "Bạn có thể bật lại thông báo trong Cài đặt.");
  const registration = await navigator.serviceWorker.register("/study-reminder.js", { scope: "/study-reminder/" });
  const worker = registration.installing || registration.waiting;
  if (!registration.active && worker) await new Promise<void>((resolve, reject) => {
    worker.onstatechange = () => {
      if (worker.state === "activated") resolve();
      if (worker.state === "redundant") reject(new Error("Không kích hoạt được thông báo."));
    };
  });
  const sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await manage("enable", sub);
  window.dispatchEvent(new Event("reminder-device"));
  toast.success("Đã bật thông báo trên thiết bị này.");
  return sub;
}

export function ReminderIndicator({ userId }: { userId: string }) {
  const [promptKey, setPromptKey] = useState("");
  const [due, setDue] = useState(false);
  useEffect(() => {
    let active = true;
    async function check() {
      if (document.hidden) return;
      try {
        const { reminder, publicKey, enabled } = await status();
        if (!active) return;
        setDue(reminder?.userId === userId);
        const seen = "reminder-prompt:" + userId;
        if (enabled && publicKey && supported() && Notification.permission === "default" && !localStorage.getItem(seen)) {
          localStorage.setItem(seen, "1");
          setPromptKey(publicKey);
          return;
        }
        if (!reminder || reminder.userId !== userId || localStorage.getItem(reminder.id)) return;
        localStorage.setItem(reminder.id, "1");
        toast(reminder.title, { description: reminder.body, duration: 12000,
          action: { label: "Học ngay", onClick: () => window.location.assign("/courses") } });
      } catch { /* Retry on focus or the next interval. */ }
    }
    void check();
    const timer = window.setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("reminder-settings", check);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("reminder-settings", check);
    };
  }, [userId]);
  async function allow() {
    setPromptKey("");
    try { await subscribe(promptKey); }
    catch (error) { toast.error((error as Error).message, { duration: 9000 }); }
  }
  return <>
    {due && <span className="notification-dot" title="Đến giờ học" />}
    {promptKey && <Dialog open onOpenChange={() => setPromptKey("")}>
      <DialogContent className="text-center">
        <span className="mx-auto block" style={{width:104, height:110}}><JourneyMascot pose="wave" decorative /></span>
        <DialogTitle>Để Cú Mây nhắc bạn học nhé?</DialogTitle>
        <DialogDescription>Mây sẽ nhắc khi bạn chưa học trong ngày, kể cả khi đóng tab. Bạn có thể đổi giờ hoặc tắt nhắc trong Cài đặt.</DialogDescription>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Button type="button" variant="outline" onClick={() => setPromptKey("")}>Để sau</Button>
          <Button type="button" onClick={allow}>Bật thông báo</Button>
        </div>
      </DialogContent>
    </Dialog>}
  </>;
}

export function DeviceReminder({ enabled }: { enabled: boolean }) {
  const [key, setKey] = useState("");
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("Đang kiểm tra thiết bị…");
  useEffect(() => {
    async function load() {
      if (!supported()) {
        setHint("Cần HTTPS hoặc localhost và trình duyệt hỗ trợ Web Push. Trên iPhone, hãy mở web từ màn hình chính.");
        return;
      }
      const { publicKey } = await status();
      if (!publicKey) return setHint("Máy chủ chưa cấu hình Web Push.");
      const registration = await navigator.serviceWorker.getRegistration("/study-reminder/");
      const sub = await registration?.pushManager.getSubscription();
      setSubscription(sub && (await manage("status", sub)).enabled ? sub : null);
      setKey(publicKey);
      setHint(Notification.permission === "denied" ? blockedHint : "");
    }
    const refresh = () => load().catch(() => setHint("Chưa kiểm tra được thiết bị. Hãy tải lại trang."));
    void refresh();
    window.addEventListener("reminder-device", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("reminder-device", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  async function change(action: "enable" | "disable") {
    setBusy(true);
    try {
      if (action === "enable") {
        setSubscription(await subscribe(key));
        setHint("");
      } else if (subscription) {
        await manage("disable", subscription);
        setSubscription(null);
        await subscription.unsubscribe();
        toast.success("Đã tắt thông báo trên thiết bị này.");
      }
    } catch (error) {
      if (Notification.permission === "denied") setHint(blockedHint);
      toast.error((error as Error).message);
    }
    finally { setBusy(false); }
  }
  return <div className="mt-4 flex flex-wrap items-center gap-3">
    <span style={{width:68, height:72, flexShrink:0}}><JourneyMascot pose="wave" decorative /></span>
    <div style={{ flex: "1 1 220px" }}>
      <strong>Nhận lời nhắc từ Cú Mây</strong>
      <p className="field-help">{hint || (!enabled ? "Bật nhắc học trong ứng dụng và lưu thay đổi để nhận thông báo trình duyệt." :
        subscription ? "Đã bật trên thiết bị này, kể cả khi đóng tab. Giờ nhắc thay đổi sau khi lưu." :
        "Bật thông báo trình duyệt để nhận lời nhắc ngay cả khi đóng tab.")}</p>
    </div>
    {key && <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" disabled={busy || (!subscription && !enabled)}
        onClick={() => change(subscription ? "disable" : "enable")}>{subscription ? "Tắt trên thiết bị này" : "Bật trên thiết bị này"}</Button>
    </div>}
  </div>;
}
