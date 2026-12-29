import test from "node:test";
import assert from "node:assert/strict";
import { buildLearningRoadmap } from "../src/lib/learning-roadmap";
import { courseJumpDestination } from "../src/lib/roadmap-course-jump";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { JourneyMascot, mascotExpressions, type MascotPose } from "../src/components/course/journey-mascot";

const courses = ["A1", "A2"].map((level) => ({ id: level, title: level, level, premium: false, lessons: [1, 2, 3].map((order) => ({ id: `${level}-${order}`, title: `${level} ${order}`, description: "Learn", order })) }));
test("a course entrance lets learners test out of their current course or into a later course", () => {
  const roadmap = buildLearningRoadmap("en", courses, []);
  assert.equal(courseJumpDestination(roadmap, "A1")?.node.id, "A2-1");
  assert.equal(courseJumpDestination(roadmap, "A1")?.label, "Học vượt khóa này");
  assert.equal(courseJumpDestination(roadmap, "A2")?.node.id, "A2-1");
  assert.equal(courseJumpDestination(roadmap, "A2")?.label, "Học vượt tới khóa này");
});
test("completed courses do not offer a backwards jump; the last course names its final-lesson destination accurately", () => {
  const roadmap = buildLearningRoadmap("en", courses, ["A1-1", "A1-2", "A1-3"]);
  assert.equal(courseJumpDestination(roadmap, "A1"), null);
  assert.equal(courseJumpDestination(roadmap, "A2")?.node.id, "A2-3");
  assert.equal(courseJumpDestination(roadmap, "A2")?.label, "Học vượt tới bài cuối");
  assert.equal(courseJumpDestination(roadmap, "unknown"), null);
});
test("course jump gates retain Premium restrictions", () => {
  const roadmap = buildLearningRoadmap("en", courses.map((course) => ({ ...course, premium: course.id === "A2" })), []);
  assert.equal(courseJumpDestination(roadmap, "A2"), null);
});
test("Mây has accessible original vector poses and decorative instances are hidden from assistive technology", () => {
  const rendered = new Set<string>();
  for (const pose of Object.keys(mascotExpressions) as MascotPose[]) {
    const markup = renderToStaticMarkup(createElement(JourneyMascot, { pose }));
    assert.match(markup, /Mây, chú cú tím/);
    assert.ok(markup.includes(mascotExpressions[pose]));
    rendered.add(markup.replace(/class="[^"]*"|aria-label="[^"]*"/g, ""));
    assert.match(renderToStaticMarkup(createElement(JourneyMascot, { pose, decorative: true })), /aria-hidden="true"/);
  }
  assert.equal(rendered.size, 8, "each expression has distinct artwork, beyond its accessible label");
});
