"use client";

import { useData } from "@/hooks/use-data";
import type { AdminUserActivity } from "@/lib/admin-activity";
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
  const { data, loading, error, refresh } = useData<AdminUserActivity>(`/admin/users/${encodeURIComponent(userId)}/activity`);
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="admin-activity-dialog">
        <DialogTitle>Hoạt động học hôm nay</DialogTitle>
        <DialogDescription>Hoạt động đã được hệ thống ghi nhận, theo giờ Việt Nam (UTC+7).</DialogDescription>
        {loading ? <LoadingSkeleton /> : error ? <ErrorState message={error} retry={refresh} /> : data && (
          <>
            <div className="admin-activity-user">
              <UserAvatar image={data.user.image} name={data.user.name} />
              <div><strong>{data.user.name || "Học viên"}</strong><p>{data.user.email}</p>
                <p>Đăng ký: {adminDateTime(data.user.createdAt)}</p></div>
            </div>
            <div className="admin-activity-summary">
              <div><span>Ngày</span><strong>{data.date.split("-").reverse().join("/")}</strong></div>
              <div><span>Thời gian được ghi nhận</span><strong>{Math.floor(data.summary.seconds / 60)} phút {data.summary.seconds % 60} giây</strong></div>
              <div><span>XP hôm nay</span><strong>{data.summary.xp} XP</strong></div>
            </div>
            <p className="field-help">Phiên học đã mở chưa đồng nghĩa với hoàn thành. Danh sách chỉ phản ánh các hoạt động có lưu lịch sử.</p>
            <Button variant="outline" size="sm" onClick={refresh}>Làm mới</Button>
            {data.events.length ? (
              <ol className="admin-activity-list">
                {data.events.map((event) => (
                  <li key={event.id}>
                    <time dateTime={event.at}>{adminDateTime(event.at)}</time>
                    <div><Badge>{event.kind}</Badge><h3>{event.title}</h3><p>{event.detail}</p></div>
                  </li>
                ))}
              </ol>
            ) : <EmptyState title="Chưa ghi nhận hoạt động học hôm nay" description="Học viên chưa có hoạt động được lưu trong ngày này." />}
            {data.truncated && <p className="notice">Chỉ hiển thị các hoạt động gần nhất (tối đa 300 mục). Thời gian và XP phía trên vẫn là tổng đã ghi nhận của cả ngày.</p>}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
