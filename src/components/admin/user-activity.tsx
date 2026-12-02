"use client";

import { useState } from "react";
import { useData } from "@/hooks/use-data";
import { vietnamDayRange, type AdminUserActivity, type AdminUserHistory } from "@/lib/admin-activity";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { UserAvatar } from "@/components/ui/user-avatar";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/states";

export function adminDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
  }).format(date);
}

export function UserActivityDialog({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [cursors, setCursors] = useState<string[]>([]);
  const before = cursors.at(-1);
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="admin-activity-dialog">
        <DialogTitle>Lịch sử học của học viên</DialogTitle>
        <DialogDescription>Các ngày có hoạt động học được lưu từ lúc tạo tài khoản, theo giờ Việt Nam (UTC+7).</DialogDescription>
        <HistoryPage key={before || "latest"} userId={userId} before={before}
          onOlder={(date) => setCursors([...cursors, date])}
          onNewer={cursors.length ? () => setCursors(cursors.slice(0, -1)) : undefined} />
      </DialogContent>
    </Dialog>
  );
}

function HistoryPage({ userId, before, onOlder, onNewer }: {
  userId: string; before?: string; onOlder: (date: string) => void; onNewer?: () => void;
}) {
  const { data, loading, error, refresh } = useData<AdminUserHistory>(
    `/admin/users/${encodeURIComponent(userId)}/history${before ? `?before=${before}` : ""}`,
  );
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  if (loading) return <LoadingSkeleton />;
  if (error) return <ErrorState message={error} retry={refresh} />;
  if (!data) return null;
  const date = selectedDate || data.days[0]?.date || data.today;
  return (
    <>
      <div className="admin-activity-user">
        <UserAvatar image={data.user.image} name={data.user.name} />
        <div><strong>{data.user.name || "Học viên"}</strong><p>{data.user.email}</p>
          <p>Đăng ký: {adminDateTime(data.user.createdAt)}</p></div>
      </div>
      <p className="field-help">Chọn ngày để xem nội dung đã học. Những lần chỉ truy cập website mà chưa có hoạt động được lưu sẽ không xuất hiện trong lịch sử cũ.</p>
      <div className="admin-history-toolbar">
        <label>Chọn ngày
          <input type="date" value={date} min={vietnamDayRange(new Date(data.user.createdAt)).date} max={data.today}
            onChange={(e) => { if (e.target.value) setSelectedDate(e.target.value); }} />
        </label>
        <Button size="sm" variant="outline" onClick={() => setSelectedDate(data.today)}>Hôm nay</Button>
        <Button size="sm" variant="outline" onClick={refresh}>Làm mới lịch sử</Button>
      </div>
      {data.days.length ? (
        <div className="admin-history-days" aria-label="Các ngày có hoạt động học">
          {data.days.map((day) => (
            <button key={day.date} type="button" aria-pressed={date === day.date}
              className={date === day.date ? "active" : ""} onClick={() => setSelectedDate(day.date)}>
              <strong>{day.date.split("-").reverse().join("/")}</strong>
              <span>{Math.floor(day.seconds / 60)} phút · {day.xp} XP</span>
            </button>
          ))}
        </div>
      ) : <p className="notice">Chưa có ngày học nào được ghi nhận.</p>}
      <div className="admin-history-toolbar">
        <Button size="sm" variant="outline" disabled={!onNewer} onClick={onNewer}>Ngày mới hơn</Button>
        <Button size="sm" variant="outline" disabled={!data.hasOlder}
          onClick={() => { if (data.nextBefore) onOlder(data.nextBefore); }}>Ngày cũ hơn</Button>
      </div>
      <ActivityDetails key={date} userId={userId} date={date} />
    </>
  );
}

function ActivityDetails({ userId, date }: { userId: string; date: string }) {
  const { data, loading, error, refresh } = useData<AdminUserActivity>(
    `/admin/users/${encodeURIComponent(userId)}/activity?date=${date}`,
  );
  return (
    <section aria-label="Chi tiết ngày học" className="admin-history-details">
      {loading ? <LoadingSkeleton /> : error ? <ErrorState message={error} retry={refresh} /> : data && (
          <>
            <div className="admin-activity-summary">
              <div><span>Ngày</span><strong>{data.date.split("-").reverse().join("/")}</strong></div>
              <div><span>Thời gian được ghi nhận</span><strong>{Math.floor(data.summary.seconds / 60)} phút {data.summary.seconds % 60} giây</strong></div>
              <div><span>XP trong ngày</span><strong>{data.summary.xp} XP</strong></div>
            </div>
            <p className="field-help">Phiên học đã mở chưa đồng nghĩa với hoàn thành. Danh sách chỉ phản ánh các hoạt động có lưu lịch sử.</p>
            <Button variant="outline" size="sm" onClick={refresh}>Làm mới chi tiết</Button>
            {data.events.length ? (
              <ol className="admin-activity-list">
                {data.events.map((event) => (
                  <li key={event.id}>
                    <time dateTime={event.at}>{adminDateTime(event.at)}</time>
                    <div><Badge>{event.kind}</Badge><h3>{event.title}</h3><p>{event.detail}</p></div>
                  </li>
                ))}
              </ol>
            ) : <EmptyState title="Chưa ghi nhận hoạt động học trong ngày đã chọn" description="Học viên chưa có hoạt động được lưu trong ngày này." />}
            {data.truncated && <p className="notice">Chỉ hiển thị các hoạt động gần nhất (tối đa 300 mục). Thời gian và XP phía trên vẫn là tổng đã ghi nhận của cả ngày.</p>}
          </>
        )}
    </section>
  );
}
