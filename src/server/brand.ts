import { existsSync } from "node:fs";
import { join } from "node:path";

// The bank's logo is not part of this repository. The team drops its own capture into public/brand/
// (see the README there) and every page picks it up; without the file nothing is shown.
export const bankLogo = () =>
  ["svg", "png", "webp", "jpg"].map(ext => `/brand/hncb-logo.${ext}`).find(file => existsSync(join(process.cwd(), "public", file))) ?? null;
