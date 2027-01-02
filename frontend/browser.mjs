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
  await p.getByRole("button", {name:/^Show password/}).click();
  assert.equal(await p.locator("[name=password]").getAttribute("type"), "text");
  await p.getByRole("button", {name:/^Hide password/}).click();
  for(const width of [1920,1366,375]){
    await p.setViewportSize({width,height:960});
    await shot("signin-"+width);
  }
  await p.setViewportSize({width:1440,height:960});
  await shot("signin");
  await p.getByRole("link", { name: "Create an account" }).click();
  await p.waitForURL("**/signup");
  await p.waitForSelector("form");
  await shot("signup");
  await p.setViewportSize({width:375,height:820});
  await shot("signup-mobile");
  await p.setViewportSize({width:1440,height:960});
  await p.fill("[name=name]", "Ananya Rao");
  await p.fill("[name=email]", "demo" + Date.now() + "@example.org");
  await p.fill("[name=password]", crypto.randomUUID());
  await p.getByRole("button", {name:/^Create account/}).click();
  await p.waitForSelector("progress");
  await p.locator("main select").nth(1).selectOption("Computer Science");
  await p.locator("main select").nth(2).selectOption("3");
  await shot("welcome");
  for (let i = 0; i < 4; i++) await p.getByRole("button", {name:/^Continue/}).click();
  await p.getByRole("button", {name:/^Save and continue/}).click();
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
  await p.locator("aside .nav-heading").filter({ hasText: "Practice" }).click();
  assert.equal(await p.locator('aside a[href="/quiz"]').isVisible(), false);
  await p.keyboard.press("Control+k");
  await p.locator(".finder input:focus").waitFor();
  await p.locator(".finder input").fill("ಪದಕೋಶ");
  await p.locator('#tool-glossary[aria-selected="true"] [lang="kn"]').waitFor();
  await p.locator(".finder input").fill("");
  await p.keyboard.type("quiz");
  await p.keyboard.press("Enter");
  await p.waitForURL("**/quiz");
  await p.locator('aside a[href="/quiz"][aria-current]').waitFor();
  await p.keyboard.press("Meta+k");
  await p.locator(".finder input:focus").waitFor();
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  await p.waitForURL("**/library");
  await p.locator("aside .nav-heading").filter({ hasText: "Practice" }).click();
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
    if (name === "glossary") {
      const search = p.getByRole("searchbox", { name: "Search glossary" });
      const terms = p.locator(".glossary-list button span");
      await terms.first().waitFor();
      assert.ok((await terms.count()) <= 8);
      await search.fill("  PACKET  ");
      await p.locator(".glossary-card h2").filter({ hasText: /packet/i }).waitFor();
      await button("Flip card");
      await p.locator(".glossary-card p").waitFor();
      for (const language of ["English", "Kannada"]) {
        await p.getByRole("button", { name: language + " definition" }).waitFor();
      }
      await search.fill("");
      assert.equal(await p.locator(".glossary-card p").count(), 0);
    }
    if (name === "revision") {
      await button("Make short notes");
      const first = p.getByLabel("Note 1", { exact: true });
      await first.waitFor();
      assert.ok((await first.inputValue()).length > 10);
      await first.fill("Networks divide messages into smaller packets.");
      await button("Save notes");
      await p.getByText("Notes saved.", { exact: true }).waitFor();
      await p.reload();
      await p.locator(".short-notes li").first().waitFor();
      assert.match(await p.locator(".short-notes li").first().innerText(), /Networks divide/);
      await button("Edit notes");
      await button("Add point");
      await button("Cancel");
    }
    if (name === "profile") {
      await p.locator(".hub-header").waitFor();
      for (const width of [1920,1366,375]) {
        await p.setViewportSize({width,height:960});
        if (width===375) await button("More");
        const labels=p.locator("aside nav a .bilingual");
        assert.equal(await labels.count(),15);
        assert.ok(await labels.evaluateAll(nodes=>nodes.every(n=>
          n.lastChild.lang==="kn" && n.lastChild.getBoundingClientRect().top >= n.firstChild.getBoundingClientRect().bottom - 1)));
        await shot("sidebar-"+width);
        if (width===375) await p.keyboard.press("Escape");
        await shot("profile-"+width);
        for(const tab of ["details","progress","accessibility","settings","overview"]){
          await p.locator('.hub-tabs a[href$="='+tab+'"]').click();
          await p.waitForURL("**/profile?tab="+tab);
          if (tab==="details") {
            assert.equal(await p.locator(".hub-form select").nth(2).inputValue(),"Computer Science");
            await shot("details-"+width);
          }
          if(tab==="progress")await p.waitForSelector(".topic-insights");
          if(tab==="settings"){
            await p.locator("main button").filter({hasText:"Sign out"}).click();
            await p.locator("dialog[open] #signout-title").waitFor();
            await p.keyboard.press("Escape");
          }
          if (width===375 && tab!=="details") await shot("hub-"+tab);
        }
      }
      await p.setViewportSize({width:1440,height:960});
      await p.locator(".hub-header .btn").click();
      await p.locator(".hub-form input").first().fill("Ananya Rao S");
      const beforeGuard = p.waitForEvent("dialog");
      await p.locator(".hub-tabs a").first().click();
      assert.match((await beforeGuard).message(),/Discard unsaved/);
      await p.locator(".hub-stats").waitFor();
      await p.locator(".hub-header .btn").click();
      await p.locator(".hub-form input").first().fill("Ananya Rao S");
      await p.locator(".hub-form .primary").click();
      await p.getByText("Profile saved.", {exact:true}).waitFor();
      await p.reload();
      await p.locator(".hub-form").waitFor();
      assert.equal(await p.locator(".hub-header h1").innerText(),"Ananya Rao S");
      await p.locator('.hub-tabs a[href$="=overview"]').click();
      await p.goBack();
      await p.locator(".hub-form").waitFor();
      await p.goForward();
      await p.locator(".hub-stats").waitFor();
      await p.locator(".hub-header .btn").click();
      await p.locator(".hub-form input").first().fill("Discard this");
      const backGuard = p.waitForEvent("dialog");
      await p.evaluate(()=>window.history.back());
      assert.match((await backGuard).message(), /Discard unsaved/);
      await p.locator(".hub-stats").waitFor();
      await p.locator(".hub-header .btn").click();
      await p.locator(".hub-form input").first().fill("Discard from finder");
      await p.keyboard.press("Control+k");
      await p.locator(".finder input").fill("revision");
      const finderGuard = p.waitForEvent("dialog");
      await p.keyboard.press("Enter");
      assert.match((await finderGuard).message(), /Discard unsaved/);
      await p.waitForURL("**/revision");
      await p.locator('aside a[href="/profile"]').click();
      await p.locator(".hub-stats").waitFor();
    }
    if (name === "progress") {
      await p.waitForSelector(".topic-name");
      await p.waitForSelector(".impact-history .impact-report");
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
      source.includes(question.replace("____", c.slice(3)) + "."),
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
  await p.route("**/api/doc/*/impact", route=>route.abort(), {times:1});
  await button("Review with local tutor");
  await p.locator(".impact-review").getByText(/Showing saved feedback/).waitFor();
  await button("Retry follow-up");
  await p.getByRole("button",{name:"Save and exit"}).waitFor({timeout:20000});
  await p.waitForSelector(".impact-review", { timeout: 20000 });
  await shot("local-review");
  await button("Next topic");
  await button("Test my improvement");
  const options = p.locator(".paper .option");
  await options.nth(2).click();
  await button("Mark for review");
  await button("Next question");
  const second = await p.locator(".paper h3").innerText();
  await button("Save and exit");
  await p.getByRole("button", { name: "Resume learning impact" }).waitFor();
  await p.reload();
  await button("Resume learning impact");
  await options.first().waitFor();
  assert.equal(await p.locator(".paper h3").innerText(), second);
  await button("Previous");
  assert.equal(await options.nth(2).getAttribute("aria-pressed"), "true");
  await button("Unmark");
  for (let i = 0; i < 2; i++) {
    await button("Next question");
    await options.first().click();
  }
  await button("Submit assessment");
  await p.waitForSelector(".impact-report");
  assert.equal(await p.locator(".impact-report tbody tr").count(), 2);
  await shot("impact-report");
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("impact-report-mobile");
  await p.setViewportSize({ width: 1440, height: 960 });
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
