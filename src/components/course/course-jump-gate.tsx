"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FastForward } from "lucide-react";
import { useData } from "@/hooks/use-data";
import { api } from "@/lib/utils";
import { toast } from "sonner";
import { courseJumpDestination } from "@/lib/roadmap-course-jump";
import type { LearningRoadmap } from "@/lib/learning-roadmap";
import { RoadmapCheckpointDialog } from "./roadmap-checkpoint-dialog";

export function CourseJumpGate({ courseId, signedIn }: { courseId: string; signedIn: boolean }) {
  const { data, refresh } = useData<LearningRoadmap>("/roadmap");
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const destination = data ? courseJumpDestination(data, courseId) : null;
  // Keep the destination stable while passing the test changes the roadmap.
  const [target, setTarget] = useState<{ id: string; title: string } | null>(null);
  if (!destination && !open) return null;
  return <><div className="course-entry-jump"><div><strong>Đã biết phần kiến thức này?</strong><p>Kiểm tra học vượt ngay đầu khóa học · Đạt 80% để mở điểm đến.</p></div><button type="button" onClick={() => { if (!signedIn) { router.push("/login?callbackUrl=" + encodeURIComponent(`/courses/${courseId}`)); return; } if (destination) { setTarget(destination.node); setOpen(true); } }}><FastForward size={20} />{destination?.label || "Học vượt"}</button></div>{open && target && <RoadmapCheckpointDialog target={target} onClose={() => setOpen(false)} onUnlocked={refresh} onStart={async (lessonId) => { try { const result = await api<{ href: string }>("/roadmap/start", { method: "POST", body: JSON.stringify({ lessonId }) }); router.push(result.href); } catch (error) { toast.error((error as Error).message); } }} />}</>;
}
