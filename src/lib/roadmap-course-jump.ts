import type { LearningRoadmap } from "./learning-roadmap";

export function courseJumpDestination(roadmap: LearningRoadmap, courseId: string) {
  const nodes = roadmap.stages.flatMap((stage) => stage.units.flatMap((unit) => unit.nodes));
  const own = nodes.filter((node) => node.courseId === courseId);
  if (!own.length) return null;
  // At a locked course, test into it. At the current course, test its material and continue past it.
  if (own[0].state === "locked") return { node: own[0], label: "Học vượt tới khóa này" };
  if (!own.some((node) => node.state === "current")) return null;
  const next = nodes[nodes.indexOf(own[own.length - 1]) + 1];
  if (next?.state === "locked") return { node: next, label: "Học vượt khóa này" };
  const last = own[own.length - 1];
  return last.state === "locked" ? { node: last, label: "Học vượt tới bài cuối" } : null;
}
