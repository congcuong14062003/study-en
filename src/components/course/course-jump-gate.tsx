"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FastForward } from "lucide-react";
import { useData } from "@/hooks/use-data";
import { api } from "@/lib/utils";
import { toast } from "sonner";
import { courseJumpDestination } from "@/lib/roadmap-course-jump";
import type { LearningRoadmap } from "@/lib/learning-roadmap";

export function CourseJumpGate({ courseId, signedIn }: { courseId: string; signedIn: boolean }) {
  const { data, refresh } = useData<LearningRoadmap>("/roadmap");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const destination = data && courseJumpDestination(data, courseId);
  if (!destination) return null;

  async function jump(lessonId: string) {
    if (busy) return;
    if (!signedIn) {
      router.push("/login?callbackUrl=" + encodeURIComponent(`/courses/${courseId}`));
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ href: string }>("/roadmap/jump", {
        method: "POST", body: JSON.stringify({ lessonId }),
      });
      router.push(result.href);
    } catch (error) {
      toast.error((error as Error).message);
      refresh();
      setBusy(false);
    }
  }

  return <div className="course-entry-jump">
    <div><strong>Đã biết phần kiến thức này?</strong><p>Học ngay bài “{destination.node.title}”. Bạn có thể quay lại các bài trước bất cứ lúc nào.</p></div>
    <button type="button" disabled={busy} onClick={() => void jump(destination.node.id)}>
      <FastForward size={20} />{busy ? "Đang mở bài…" : destination.label}
    </button>
  </div>;
}
