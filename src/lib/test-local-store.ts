import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// For tests that write to the local JSON store. Import it before anything else: `storage.ts` fixes
// its folder when it loads, and a later `chdir` would let the test overwrite the developer's data.
delete process.env.SUPABASE_URL;
const home = process.cwd();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mi-periodico-test-"));
process.chdir(dir);
process.on("exit", () => {
  process.chdir(home);
  fs.rmSync(dir, { recursive: true, force: true });
});
