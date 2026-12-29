import type { LearningRoadmap } from "./learning-roadmap";

export function courseJumpDestination(roadmap: LearningRoadmap, courseId: string) {
  const nodes = roadmap.stages.flatMap((stage) => stage.units.flatMap((unit) => unit.nodes));
  const own = nodes.filter((node) => node.courseId === courseId);
  if (!own.length) return null;
  // Enter a locked course or move past the current course.
  if (own[0].state === "locked") return { node: own[0], label: "Học vượt tới khóa này" };
  if (!own.some((node) => node.state === "current")) return null;
  const next = nodes[nodes.indexOf(own[own.length - 1]) + 1];
  if (next?.state === "locked") return { node: next, label: "Học vượt khóa này" };
  const last = own.find(node => node.order === own[own.length - 1].order)!;
  return last.state === "locked" ? { node: last, label: last.part ? "Học vượt tới điểm cuối" : "Học vượt tới bài cuối" } : null;
}
