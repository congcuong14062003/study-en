import { generateVAPIDKeys } from "web-push";
import { readFileSync, appendFileSync } from "node:fs";
const env = readFileSync(".env", "utf8");
if (/^VAPID_(PRIVATE|PUBLIC)_KEY=.+/m.test(env.replaceAll('=""', '='))) {
  throw new Error("Đã có khóa VAPID. Hãy giữ lại khóa đang dùng.");
}
const keys = generateVAPIDKeys();
appendFileSync(".env", `\nVAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}\n`);
