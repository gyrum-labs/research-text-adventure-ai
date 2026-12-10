import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const { startSessionServer } = await import(pathToFileURL(resolve('src/server/server.ts')));

let browser;
let server;

before(async () => {
  server = await startSessionServer({ staticRoot: resolve('dist/web') });
  browser = await chromium.launch({ executablePath: process.env.MEDIA_BROWSER_PATH });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function open(t, scenario) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.addInitScript(() => {
    globalThis.mediaAttempts = [];
    const play = globalThis.HTMLMediaElement.prototype.play;
    globalThis.HTMLMediaElement.prototype.play = function () {
      globalThis.mediaAttempts.push(this);
      return play.call(this);
    };
  });
  await page.goto(server.url);
  await page.getByRole('combobox', { name: 'Scenario' }).selectOption(scenario);
  const startingRoom = { 'martian-storm': 'Habitat', 'mission-impossible': 'Briefing Room', 'archive-exhibit': 'Foyer' }[scenario];
  await page.waitForFunction(room =>
    globalThis.document.querySelector('#terminal .output')?.textContent.includes(room), startingRoom);
  return page;
}

async function command(page, input) {
  const box = page.locator('#terminal .command');
  await box.fill(input);
  await box.press('Enter');
  await page.waitForFunction(() => globalThis.document.querySelector('#terminal .command')?.value === '');
}

function scene(page, file) {
  return page.locator(`figure img[src$="/${file}.jpg"]`).waitFor({ timeout: 2500 });
}

function playing(page, file, offset = 0) {
  return page.waitForFunction(({ name, start }) => globalThis.mediaAttempts.slice(start).some(audio =>
    audio.src.endsWith(`/${name}.mp3`) && audio.currentTime > 0),
  { name: file, start: offset }, { timeout: 9000 });
}

async function route(page, steps) {
  const figure = page.locator('figure img');
  for (const [input, picture] of steps) {
    const previous = await figure.getAttribute('src');
    const offset = await page.evaluate(() => globalThis.mediaAttempts.length);
    await command(page, input);
    await scene(page, picture);
    if (!previous.endsWith(`/${picture}.jpg`)) {
      const sound = picture.startsWith('end-') ? `${picture}-effect` : picture;
      await playing(page, sound, offset);
    } else {
      assert.equal(await page.evaluate(() => globalThis.mediaAttempts.length), offset);
    }
  }
}

const kestrelWin = [
  ['go north', 'room-garage'], ['open tool chest', 'moment-open-tool-chest'], ['take key', 'moment-take-key'],
  ['unlock fuel drum with key', 'moment-unlock-fuel-drum'], ['take fuel can', 'moment-take-fuel-can'],
  ['fill generator with fuel can', 'moment-the-generator-starts'], ['take spare pack', 'moment-take-spare-pack'],
  ['go south', 'room-habitat'], ['go east', 'room-radio'], ['read safety card', 'moment-read-safety-card'],
  ['load transmitter with spare pack', 'end-success'],
];
const kestrelLoss = [
  ['go east', 'room-radio'], ['read safety card', 'moment-read-safety-card'],
  ['take old pack', 'moment-read-safety-card'], ['load transmitter with old pack', 'end-failure'],
];

const nightingaleSetup = [
  ['take keycard', 'moment-take-keycard'], ['go corridor', 'room-corridor'],
  ['open locker', 'moment-open-locker'], ['take cutters', 'moment-open-locker'],
  ['read manual', 'moment-read-the-manual'], ['unlock vault door with keycard', 'moment-unlock-the-vault-door'],
  ['go vault', 'room-vault'],
];
const nightingaleWin = [
  ...nightingaleSetup, ['cut yellow wire with cutters', 'moment-the-bomb-is-dead'],
  ['unlock safe with 4821', 'moment-the-safe-opens'], ['take case', 'end-success'],
];
const nightingaleLoss = [...nightingaleSetup, ['cut red wire with cutters', 'end-failure']];

for (const [world, initial, clueCommand, clue, win, loss] of [
  ['martian-storm', 'room-habitat', 'read wall screen', 'read-screen', kestrelWin, kestrelLoss],
  ['mission-impossible', 'room-briefing', 'read wall notice', 'read-paper', nightingaleWin, nightingaleLoss],
]) {
  test(`${world} plays the first clue and keeps illustrations aligned through both endings`, async t => {
    const page = await open(t, world);
    await scene(page, initial);
    await command(page, clueCommand);
    await playing(page, clue);
    await route(page, win);
    await playing(page, 'end-success-voice');
    await command(page, 'reset');
    await scene(page, initial);
    await route(page, loss);
    await playing(page, 'end-failure-voice');
  });
}

test('the requested brief leaves the turn unchanged and a scenario switch stops it', async t => {
  const page = await open(t, 'martian-storm');
  const current = page.locator('#terminal .status');
  const status = await current.textContent();
  assert.equal(await page.evaluate(() => globalThis.mediaAttempts.length), 0);
  const listen = page.getByRole('button', { name: 'Listen to mission brief' });
  await listen.click({ timeout: 2500 });
  await playing(page, 'mission-brief');
  assert.equal(await current.textContent(), status);
  await page.getByRole('combobox', { name: 'Scenario' }).selectOption('mission-impossible');
  await scene(page, 'room-briefing');
  await page.waitForFunction(() => globalThis.mediaAttempts.every(audio =>
    !audio.src.includes('/martian-storm/') || audio.paused));
  assert.equal(await page.evaluate(() => globalThis.mediaAttempts.filter(audio =>
    audio.src.endsWith('/mission-brief.mp3')).length), 1);
});

test('unavailable and muted audio leave typed commands and clue text working', async t => {
  const page = await open(t, 'martian-storm');
  await page.route('**/read-screen.mp3', route => route.abort());
  await command(page, 'read wall screen');
  assert.match(await page.locator('#terminal .output').textContent(), /STORM PROTOCOL/);
  const sound = page.getByRole('button', { name: 'Sound: on' });
  await sound.click({ timeout: 2500 });
  const before = await page.evaluate(() => globalThis.mediaAttempts.length);
  await command(page, 'go north');
  await scene(page, 'room-garage');
  assert.equal(await page.evaluate(() => globalThis.mediaAttempts.length), before);
});

test('a scenario without an installed media pack keeps the title illustration', async t => {
  const page = await open(t, 'archive-exhibit');
  await scene(page, 'title');
  await command(page, 'go workshop');
  await scene(page, 'title');
  assert.equal(await page.evaluate(() => globalThis.mediaAttempts.length), 0);
});

test('the selected adventure fits a viewport with scrollbars and names the tab', async t => {
  const page = await open(t, 'martian-storm');
  await page.setViewportSize({ width: 945, height: 917 });
  await page.addStyleTag({ content: 'html { overflow-y: scroll; scrollbar-gutter: stable; }' });
  const details = await page.evaluate(() => {
    const root = globalThis.document.documentElement;
    return { title: globalThis.document.title, overflows: root.scrollWidth > root.clientWidth };
  });
  assert.deepEqual(details, { title: 'Operation Kestrel', overflows: false });
});
