// Signs in through the real web app with disposable accounts and opens every page each role is offered.
// Runs only against a local, disposable database.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import path from "node:path";
import * as argon2 from "argon2";
import { PrismaClient } from "../../src/generated/prisma";

const WEB = "http://localhost:3000";
const API = "http://localhost:4000/api/v1";
const OUT = path.resolve(__dirname, "../../../web/out");
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".txt": "text/plain", ".woff2": "font/woff2" };
const ROLES = ["OFFICER_CANDIDATE", "SUPER_ADMIN", "RECRUITMENT_OFFICER", "INSTRUCTOR", "DISCIPLINARY_OFFICER"];
// Pages a role must be refused when typing the address directly.
const REFUSED: Record<string, string[]> = {
  OFFICER_CANDIDATE: ["/staff", "/staff/handoffs", "/staff/command"],
  RECRUITMENT_OFFICER: ["/staff/discipline", "/staff/command", "/staff/grading"],
  INSTRUCTOR: ["/staff/applications", "/staff/command"],
  DISCIPLINARY_OFFICER: ["/staff/command", "/staff/grading"],
};

if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "") || process.env.NODE_ENV === "production") {
  throw new Error("The browser test only runs against a local disposable database.");
}

const server = createServer((request, response) => {
  const url = decodeURIComponent((request.url ?? "/").split("?")[0]!).replace(/\/+$/, "");
  const names = url === "" ? ["index.html"] : path.extname(url) ? [url] : [`${url}.html`, `${url}/index.html`];
  void (async () => {
    for (const name of names) {
      const file = path.join(OUT, name);
      if (!file.startsWith(OUT)) break;
      try {
        const body = await readFile(file);
        response.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }).end(body);
        return;
      } catch { /* try the next name */ }
    }
    response.writeHead(404).end("Not found");
  })();
});

async function main() {
  const { chromium } = createRequire(`${process.env.PLAYWRIGHT_DIR}/`)("playwright");
  const prisma = new PrismaClient();
  const problems: string[] = [];
  const userIds: string[] = [];
  const password = `Ci-${randomUUID()}`;
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  // Stays under the API's own rate limit instead of weakening it.
  const recent: number[] = [];
  const pace = async () => {
    for (;;) {
      while (recent.length && Date.now() - recent[0]! > 60_000) recent.shift();
      if (recent.length < 70) return;
      await new Promise((done) => setTimeout(done, 2_000));
    }
  };
  await new Promise<void>((done) => server.listen(3000, done));
  const browser = await chromium.launch();
  try {
    for (const role of ROLES) {
      const email = `e2e-${randomUUID()}@example.test`;
      const user = await prisma.user.create({ data: { email, passwordHash, displayName: `E2E ${role}`, status: "ACTIVE", emailVerifiedAt: new Date(), roles: { create: { role: { connect: { key: role } } } } } });
      userIds.push(user.id);
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      let where = "/login";
      page.on("request", (request: any) => { if (request.url().startsWith(API)) recent.push(Date.now()); });
      page.on("pageerror", (error: Error) => problems.push(`${role} ${where}: script error: ${error.message}`));
      page.on("response", (response: any) => {
        const url: string = response.url();
        // 401 is expected before sign-in; anything else failing on an offered page is a defect.
        if (url.startsWith(API) && response.status() >= 400 && response.status() !== 401) problems.push(`${role} ${where}: ${response.status()} from ${url.slice(API.length)}`);
      });
      const open = async (route: string) => {
        await pace();
        where = route;
        await page.goto(WEB + route, { waitUntil: "networkidle" });
      };

      await open("/login");
      await page.fill("#identifier", email);
      await page.fill("#password", password);
      await page.click("button[type=submit]");
      const home = role === "OFFICER_CANDIDATE" ? "/applicant" : "/staff";
      await page.waitForURL(new RegExp(`${home}/?$`), { timeout: 20_000 });
      where = home;
      if (role === "OFFICER_CANDIDATE") {
        await page.waitForSelector("h1", { timeout: 20_000 });
      } else {
        await page.waitForSelector(".portal-side a", { timeout: 20_000 });
      }
      await page.waitForLoadState("networkidle");

      const offered: string[] = role === "OFFICER_CANDIDATE"
        ? await page.$eval("a[href]", (links: any[]) => links.map((link) => link.getAttribute("href")))
        : await page.$eval(".portal-side nav a", (links: any[]) => links.map((link) => link.getAttribute("href")));
      const routes = [...new Set(offered)].filter((href) =>
        href.startsWith("/staff") || href.startsWith("/candidate") || href.startsWith("/applicant") ||
        href === "/apply" || href === "/track" || href === "/notifications"
      );
      console.log(`E2E ${role} is offered: ${routes.join(" ")}`);

      for (const route of routes) {
        await page.setViewportSize({ width: 1280, height: 800 });
        await open(route);
        for (const width of [1280, 390]) {
          await page.setViewportSize({ width, height: 800 });
          await page.waitForTimeout(250);
          const found = await page.evaluate(() => {
            const doc = (globalThis as any).document;
            return {
              overflow: doc.documentElement.scrollWidth - doc.documentElement.clientWidth,
              heading: Boolean(doc.querySelector("h1, h2")),
              text: (doc.body.innerText as string),
              errors: [...doc.querySelectorAll(".form-error")].map((node: any) => node.textContent as string),
            };
          });
          if (found.overflow > 1) problems.push(`${role} ${route} @${width}: ${found.overflow}px horizontal overflow`);
          if (!found.heading) problems.push(`${role} ${route} @${width}: no heading`);
          for (const bad of ["Access denied.", "Sign in required.", "Could not load"]) if (found.text.includes(bad)) problems.push(`${role} ${route} @${width}: shows "${bad}"`);
          if (found.errors.length) problems.push(`${role} ${route} @${width}: error message: ${found.errors.join(" | ")}`);
        }
      }

      // The staff portal's phone menu opens and closes from the keyboard.
      if (role !== "OFFICER_CANDIDATE") {
        await open(home);
        await page.setViewportSize({ width: 390, height: 800 });
        await page.click(".portal-bottom button");
        const opened = await page.waitForSelector(".portal-close", { state: "visible", timeout: 3_000 }).then(() => true, () => false);
        if (!opened) problems.push(`${role}: phone menu did not open`);
        else if (!(await page.evaluate(() => (globalThis as any).document.activeElement?.classList.contains("portal-close")))) problems.push(`${role}: focus did not move into the phone menu`);
        await page.keyboard.press("Escape");
        await page.waitForTimeout(400);
        if (await page.locator(".portal-chrome.is-open").count()) problems.push(`${role}: phone menu did not close`);
      }

      for (const route of REFUSED[role] ?? []) {
        await open(route);
        if (!(await page.getByText("Access denied.").count())) problems.push(`${role} ${route}: was not refused`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
    await prisma.auditEvent.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
  const unique = [...new Set(problems)];
  for (const problem of unique) console.log(`E2E PROBLEM ${problem}`);
  if (unique.length) process.exitCode = 1;
  else console.log("E2E all pages passed");
}

void main().catch((error) => { console.error("E2E crashed", error); process.exit(1); });
