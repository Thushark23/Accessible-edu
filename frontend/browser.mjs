import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
let browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  let p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  let url = process.env.TEST_URL || "http://127.0.0.1:8739";
  let errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("dialog", (d) => d.accept());
  p.setDefaultTimeout(9000);
  mkdirSync("../screenshots", { recursive: true });
  let shot = async (name) => {
    await p.waitForTimeout(450);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      path: "../screenshots/" + name + ".png",
      fullPage: true,
    });
    if (
      await p.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 2,
      )
    )
      errors.push("Overflow " + name);
    console.log(name);
  };
  let button = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  // Exercise the real voice matcher without requesting microphone permission.
  const command = async (transcript) => {
    await p.evaluate((text) => {
      window.SpeechRecognition = class {
        start() {
          this.onresult({ results: [[{ transcript: text }]] });
        }
      };
    }, transcript);
    await button("Voice commands");
  };
  await p.goto(url);
  await p.waitForSelector("h1");
  // Check actual English playback samples, not just speech start/end events.
  await p.evaluate(() => {
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      AudioBufferSourceNode.prototype.start = original;
      window.readerMeter = this.context.createAnalyser();
      this.connect(window.readerMeter);
      return original.apply(this, args);
    };
  });
  const speechResponse = (language) => p.waitForResponse(
    (r) => r.url().endsWith("/api/speech") &&
      r.request().postDataJSON().language === language,
    { timeout: 20000 },
  );
  const english = speechResponse("en");
  await button("Read aloud");
  assert.equal((await english).request().postDataJSON().language, "en");
  await p.waitForFunction(() => {
    const meter = window.readerMeter;
    if (!meter) return false;
    const samples = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(samples);
    return samples.some((sample) => Math.abs(sample) > 0.01);
  });
  await button("Stop reading");
  // No settings change is needed to read Kannada, even without a device voice.
  await button("Kannada");
  const clip = speechResponse("kn");
  const nextSentence = p.waitForRequest(
    (r) => r.url().endsWith("/api/speech") &&
      r.postDataJSON().text.includes("Photosynthesis"),
    { timeout: 20000 },
  );
  await button("Read aloud");
  const audio = await clip;
  assert.equal(audio.status(), 200);
  assert.equal(audio.headers()["content-type"], "audio/wav");
  assert.equal(audio.request().postDataJSON().language, "kn");
  assert.equal((await audio.body()).subarray(0, 4).toString(), "RIFF");
  const mixed = (await nextSentence).postDataJSON();
  assert.equal(mixed.language, "kn");
  assert.match(mixed.text, /[ಅ-೯].*Photosynthesis.*[ಅ-೯]/u);
  await button("Stop reading");
  await button("Simple English");
  await shot("landing");
  for (let width of [390, 820]) {
    await p.setViewportSize({ width, height: 900 });
    await shot("landing-" + width);
  }
  await p.setViewportSize({ width: 1440, height: 960 });
  await p.goto(url + "/signin");
  await p.waitForSelector("form");
  await button("Show password");
  assert.equal(await p.locator("[name=password]").getAttribute("type"), "text");
  await button("Hide password");
  await shot("signin");
  await p.getByRole("link", { name: "Create an account" }).click();
  await p.waitForURL("**/signup");
  await p.waitForSelector("form");
  await shot("signup");
  await p.fill("[name=name]", "Ananya Rao");
  await p.fill("[name=email]", "demo" + Date.now() + "@example.org");
  await p.fill("[name=password]", crypto.randomUUID());
  await button("Create account");
  await p.waitForSelector("progress");
  await shot("welcome");
  for (let i = 0; i < 4; i++) await button("Continue");
  await button("Save and continue");
  await p.waitForSelector(".drop");
  await shot("dashboard-first");
  await p.locator('a[href="/upload"]').click();
  await shot("upload");
  await p.setInputFiles("input[type=file]", "../sample.pdf");
  await p.fill('input[placeholder*="Computer"]', "Computer Networks");
  await button("Upload and analyse");
  await p
    .getByText("Uploaded successfully", { exact: false })
    .waitFor({ timeout: 40000 });
  await button("Go to My library");
  await button("Overview");
  await shot("overview");
  await button("Practice");
  assert.equal(await p.locator('aside a[href="/quiz"]').isVisible(), false);
  await p.keyboard.press("Control+k");
  await p.locator(".finder input:focus").waitFor();
  await p.keyboard.type("quiz");
  await p.keyboard.press("Enter");
  await p.waitForURL("**/quiz");
  await p.locator('aside a[href="/quiz"][aria-current]').waitFor();
  await p.keyboard.press("Meta+k");
  await p.locator(".finder input:focus").waitFor();
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  await p.waitForURL("**/library");
  await button("Practice");
  let go = async (name) => {
    await p.locator('aside a[href="/' + name + '"]').click();
    if (name === "study") {
      await button("Select notes from library");
      await p.locator(".note-choice").first().click();
      await p.waitForSelector(".reader");
    }
    if (name === "diagram") {
      await button("Search diagrams");
      const input = p.getByRole("textbox", { name: "Search diagrams" });
      const results = p.locator(".diagram-results button");
      await input.fill("no-such-diagram");
      assert.equal(await results.count(), 0);
      await input.fill("page 2");
      assert.equal(await results.count(), 1);
      await input.press("Enter");
      await p.locator('main img[src$="/file/2"]').waitFor();
      await button("Search diagrams");
      await input.fill("packet");
      await input.press("ArrowDown");
      await p.locator(".diagram-results button:focus").waitFor();
      await p.keyboard.press("Enter");
      await p.locator('main img[src$="/file/1"]').waitFor();
    }
    if (name === "progress") {
      await p.waitForSelector(".topic-name");
      assert.equal(await p.locator(".topic-name svg").count(), 0);
      assert.equal(await p.locator('aside a[href="/gaps"]').count(), 0);
      await button("History");
      await p.waitForSelector(".attempt-entry");
      await button("Close history");
    }
    await shot(name);
  };
  await command("Open assessments.");
  await p.waitForURL("**/quiz");
  await shot("quiz");
  await command("Start quiz");
  await p.waitForSelector(".option");
  await command("Select option one");
  assert.equal(
    await p.locator(".option").first().getAttribute("aria-pressed"),
    "true",
  );
  await shot("question");
  for (let i = 0; i < 3; i++) {
    let question = await p.locator(".paper h3").innerText();
    let choices = await p.locator(".option").allTextContents();
    let source =
      "Networks divide messages into smaller packets. Each packet travels through routers to reach its destination. Packets carry addresses that identify the destination. Congestion occurs when incoming traffic exceeds available capacity. Routers store waiting packets in buffers. A full buffer can cause packet loss.";
    let match = choices.findIndex((c) =>
      source.includes(question.replace("____", c.slice(3))),
    );
    await p
      .locator(".option")
      .nth(i === 2 ? (match + 1) % 4 : Math.max(match, 0))
      .click();
    if (i < 2) await button("Next question");
  }
  await button("Submit assessment");
  await p.waitForSelector(".ring");
  await shot("results");
  for (let n of [
    "dashboard",
    "library",
    "study",
    "tutor",
    "diagram",
    "glossary",
    "videos",
    "coach",
    "revision",
    "progress",
    "profile",
    "accessibility",
    "settings",
  ])
    await go(n);
  for (let width of [390, 820]) {
    await p.setViewportSize({ width, height: 900 });
    await button("More");
    await p.locator("dialog[open] aside").waitFor();
    await p.keyboard.press("Escape");
    await p.locator(".bottom-bar a[href='/dashboard']").click();
    await p.waitForURL("**/dashboard");
    for (let n of ["study", "dashboard", "progress", "quiz"]) {
      await p.goto(url + "/" + n + (n === "study" ? "?read=1" : ""));
      await p.waitForSelector(".workspace article");
      await shot(n + "-" + width);
    }
  }
  await button("Accessibility settings");
  const size = p.locator("dialog[open] input[type=range]").first();
  await size.press("Home");
  for (let i = 14; i < 22; i++) await size.press("ArrowRight");
  await p.getByLabel("High contrast").check();
  await p.keyboard.press("Escape");
  assert.equal(
    await p.locator("html").evaluate((el) => getComputedStyle(el).fontSize),
    "22px",
  );
  await p.locator("body.high").waitFor();
  await command("Open dashboard");
  await p.waitForURL("**/dashboard");
  for (let width of [390, 820, 1440]) {
    await p.setViewportSize({ width, height: 960 });
    await shot("dashboard-high-" + width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
