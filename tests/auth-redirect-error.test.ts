import assert from "node:assert/strict";
import test from "node:test";
import { authRedirectErrorMessage } from "../src/lib/auth-redirect-error";

test("offers account selection or password login for an account conflict", () => {
  assert.match(
    authRedirectErrorMessage("OAuthAccountNotLinked"),
    /Google.*chọn lại tài khoản.*email và mật khẩu/i,
  );
  assert.doesNotMatch(authRedirectErrorMessage("OAuthAccountNotLinked"), /tài khoản riêng|không thể gộp|Facebook/i);
});

test("does not expose arbitrary error query parameters", () => {
  assert.equal(authRedirectErrorMessage(null), "");
  assert.doesNotMatch(authRedirectErrorMessage("<script>alert(1)</script>"), /script/);
});

test("explains access denied without claiming a single cause", () => {
  assert.match(authRedirectErrorMessage("AccessDenied"), /Nếu bạn.*chưa xác thực/i);
});
