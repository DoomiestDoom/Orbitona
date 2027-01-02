import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readPostcard } from '../../src/engine/postcardShare.ts';
import { discoveries } from '../../src/engine/tourCatalog.ts';
import { galleryPageSize } from '../../src/engine/discoveryGallery.ts';
import { checkComposingEscape, offlineTest } from './offline.mjs';

async function checkDiscoveries(page, button) {
  const viewer = page.getByRole('dialog', { name: 'Discoveries' });
  const title = viewer.getByRole('heading');
  const launcher = button('Today’s discovery');
  const progress = () => page.evaluate(() => localStorage.getItem('orbitona.tour.v1'));
  const before = await progress();
  const date = await button('Simulation date').textContent();
  await launcher.tap();
  await viewer.waitFor();
  const first = await title.textContent();
  assert.equal(first, 'Saturn');
  assert.match(await viewer.locator('.tour-fact').textContent(), /Cassini Division/);
  assert.equal(await page.locator('canvas:not(.hdr-output)').count(), 1);
  assert.ok(await page.locator('.hud').isHidden());
  // Reduced motion starts the flyby paused. Browsing doesn't change this preference.
  await button('Play flyby').tap();
  await button('Pause flyby').tap();

  // Arrow keys must keep working when the next flyby has no size to compare.
  await button('Compare Saturn with Earth').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await title.textContent(), 'WASP-28');
  assert.ok(await button('Compare WASP-28 with Earth').evaluate((el) => el.matches(':focus')));
  await page.keyboard.press('ArrowRight');
  assert.equal(await title.textContent(), '2015 TA361');
  assert.equal(await viewer.locator('.discovery-scale').count(), 0);
  assert.ok(await button('Flyby gallery').evaluate((el) => el.matches(':focus')));
  await page.keyboard.press('ArrowLeft');
  assert.equal(await title.textContent(), 'WASP-28');
  assert.ok(await button('Flyby gallery').evaluate((el) => el.matches(':focus')));
  await page.keyboard.press('ArrowLeft');
  assert.equal(await title.textContent(), first);

  await button('Flyby gallery').tap();
  const gallery = page.getByRole('dialog', { name: 'Flyby gallery' });
  const tiles = gallery.locator('.flyby-open');
  const position = viewer.locator('.gallery-trigger span');
  const stops = discoveries(new Date(2026, 11, 19));
  const total = stops.length;
  assert.equal(await tiles.count(), galleryPageSize);
  assert.equal(await gallery.getByRole('status').textContent(), total.toLocaleString() + ' flybys');
  assert.deepEqual(await tiles.first().locator('.flyby-art').evaluate(async (art) => {
    const image = new Image();
    image.src = getComputedStyle(art).backgroundImage.slice(5, -2);
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  }), [1280, 1200]);
  await page.keyboard.press('ArrowRight');
  await gallery.locator('.flyby-open:focus').filter({ hasText: stops[1].title }).waitFor();
  const preview = tiles.nth(1).locator('canvas[data-ready=true]');
  await preview.waitFor();
  assert.ok(await preview.evaluate((canvas) => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let lit = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 50) lit++;
    return lit > 500;
  }));
  await button('Next page').tap();
  assert.equal(await tiles.first().locator('strong').textContent(), stops[galleryPageSize].title);
  await button('Previous page').tap();
  assert.equal(await tiles.first().locator('strong').textContent(), first);
  assert.ok(await tiles.first().evaluate((tile) => !tile.matches(':focus')));

  // Keep paging until the pressed button becomes disabled, then resume in the grid.
  await button('Next page').press('Enter');
  assert.ok(await button('Next page').evaluate((el) => el.matches(':focus')));
  await button('Previous page').press('Enter');
  assert.ok(await button('Previous page').isDisabled());
  assert.ok(await tiles.first().evaluate((tile) => tile.matches(':focus')));
  const search = gallery.getByRole('searchbox', { name: 'Search flybys' });
  await search.fill('Uranus');
  await button('Next page').press('Enter');
  assert.ok(await button('Next page').isDisabled());
  assert.ok(await tiles.first().evaluate((tile) => tile.matches(':focus')));
  await page.keyboard.press('ArrowRight');
  assert.ok(await tiles.nth(1).evaluate((tile) => tile.matches(':focus')));
  // Reselecting the current filter keeps both the page and the grid's tab stop.
  await button('All').press('Enter');
  assert.ok(await button('Next page').isDisabled());
  assert.equal(await tiles.nth(1).getAttribute('tabindex'), '0');
  await button('Solar System').press('Enter');
  assert.equal(await button('Solar System').getAttribute('aria-pressed'), 'true');
  assert.ok(await button('Previous page').isDisabled());
  assert.equal(await tiles.first().getAttribute('tabindex'), '0');
  assert.equal(await search.inputValue(), 'Uranus');
  await search.fill('');

  await button('Beyond').press('Enter');
  const beyond = stops.filter((d) => d.system !== 'Solar System');
  assert.equal(await gallery.getByRole('status').textContent(), beyond.length.toLocaleString() + ' flybys');
  // Wrapping uses the whole filter, including flybys on other pages.
  await tiles.first().press('Enter');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await title.textContent(), beyond.at(-1).title);
  assert.equal(await position.textContent(), beyond.length + ' / ' + beyond.length);
  await button('Flyby gallery').press('Enter');
  assert.ok(await tiles.last().evaluate((tile) => tile.matches('[aria-current=true]:focus')));
  assert.equal(await button('Beyond').getAttribute('aria-pressed'), 'true');
  await checkComposingEscape(page, search, 'TRAPPIST-1');
  for (const key of ['ArrowDown', 'Enter', 'Escape']) {
    const allowed = await search.evaluate((input, key) =>
      input.dispatchEvent(new KeyboardEvent('keydown', {
        key, isComposing: true, bubbles: true, cancelable: true,
      })), key);
    assert.equal(allowed, key !== 'Escape', key);
    assert.ok(await search.evaluate((input) => input.matches(':focus')), key);
    assert.equal(await search.inputValue(), 'TRAPPIST-1');
  }
  for (const key of ['ArrowDown', 'Enter']) {
    await search.press(key);
    assert.ok(await tiles.first().evaluate((tile) => tile.matches(':focus')), key);
  }
  await button('View TRAPPIST-1 e flyby').tap();
  assert.equal(await position.textContent(), '5 / 8');
  await button('Next discovery').tap();
  assert.equal(await title.textContent(), 'TRAPPIST-1 f');
  await button('Flyby gallery').press('Enter');
  assert.equal(await search.inputValue(), 'TRAPPIST-1');
  assert.ok(await button('View TRAPPIST-1 f flyby').evaluate((tile) => tile.matches(':focus')));
  // Cancelled edits leave the active results alone. Clearing them keeps the flyby.
  await search.fill('Saturn');
  await button('Solar System').press('Enter');
  await search.press('Escape');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await title.textContent(), 'TRAPPIST-1 e');
  await button('Show all flybys, clear Beyond · TRAPPIST-1').press('Enter');
  assert.ok(await button('Flyby gallery').evaluate((el) => el.matches(':focus')));
  assert.equal(await title.textContent(), 'TRAPPIST-1 e');
  const absolute = stops.findIndex((d) => d.id === 'planet/TRAPPIST-1 e') + 1;
  assert.equal(await position.textContent(), absolute + ' / ' + total);
  await button('Flyby gallery').press('Enter');
  assert.equal(await search.inputValue(), '');
  assert.equal(await button('All').getAttribute('aria-pressed'), 'true');
  await search.fill('TRAPPIST-1 e');
  assert.equal(await tiles.count(), 1);
  await button('Favorite TRAPPIST-1 e').tap();
  await search.fill('');
  await button('Favorites').press('Enter');
  assert.equal(await tiles.count(), 1);
  await button('View TRAPPIST-1 e flyby').tap();
  assert.equal(await title.textContent(), 'TRAPPIST-1 e');
  assert.equal(await position.textContent(), '1 / 1');
  assert.ok(await button('Previous discovery').isDisabled());
  assert.ok(await button('Next discovery').isDisabled());
  await button('Play flyby').waitFor();
  const compare = button('Compare TRAPPIST-1 e with Earth');
  assert.match(await compare.textContent(), /0\.921× Earth’s diameter/);
  await compare.tap();
  await page.getByRole('dialog', { name: 'Compare sizes & spin' }).waitFor();
  assert.ok(await viewer.isHidden());
  assert.match(await button('First body').textContent(), /Earth/);
  assert.match(await button('Second body').textContent(), /TRAPPIST-1 e/);
  assert.ok(await button('Spin').isDisabled());
  await button('Overlay').press('Enter');
  await page.keyboard.press('Escape');
  await viewer.locator('.discovery-scale:focus').waitFor();
  assert.equal(await title.textContent(), 'TRAPPIST-1 e');
  await button('Play flyby').waitFor();
  await button('Flyby gallery').press('Enter');
  assert.equal(await tiles.count(), 1);
  await page.keyboard.press('Escape');
  await viewer.locator('.gallery-trigger:focus').waitFor();
  // Removing this flyby from Favorites keeps the view and the underlying
  // search. Adding it back shouldn't silently narrow the list again.
  await button('Flyby gallery').press('Enter');
  await search.fill('TRAPPIST-1');
  await button('View TRAPPIST-1 e flyby').press('Enter');
  assert.equal(await position.textContent(), '1 / 1');
  for (const saved of ['false', 'true']) {
    await button('Favorite TRAPPIST-1 e').tap();
    assert.equal(await button('Favorite TRAPPIST-1 e').getAttribute('aria-pressed'), saved);
    assert.equal(await position.textContent(), '5 / 8');
  }
  await button('Back to today').press('Enter');
  assert.equal(await position.textContent(), '1 / ' + total);
  await button('Make a postcard').tap();
  const editor = page.getByRole('dialog', { name: 'Make a postcard' });
  const message = editor.getByRole('textbox', { name: 'Message' });
  assert.match(await message.inputValue(), /Cassini Division/);
  const frames = editor.getByRole('radiogroup', { name: 'Flyby frame' });
  const original = frames.getByRole('radio', { name: 'Original frame' });
  const later = frames.getByRole('radio', { name: '17.3 seconds into flyby' });
  assert.equal(await frames.getByRole('radio').count(), 5);
  assert.ok(await original.isChecked());
  await original.press('ArrowRight');
  assert.ok(await later.isChecked());
  const greeting = 'Sending a little starlight from Saturn ✨';
  await message.fill(greeting);
  // A synthetic keydown would miss the browser's native dialog cancellation.
  const ime = await page.context().newCDPSession(page);
  await ime.send('Input.imeSetComposition', { text: 'ほし', selectionStart: 2, selectionEnd: 2 });
  assert.equal(await message.inputValue(), greeting + 'ほし');
  await page.keyboard.press('Escape');
  assert.ok(await editor.isVisible());
  assert.ok(await message.evaluate((input) => input.matches(':focus')));
  await ime.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
  await ime.detach();
  assert.equal(await message.inputValue(), greeting);
  await message.press('ArrowLeft');
  await button('Square').tap();
  assert.ok(await later.isChecked());
  const link = editor.getByRole('link', { name: 'Download PNG' });
  await link.waitFor();
  // Thumbnails are drawn one per animation frame after the full preview.
  await page.waitForFunction(() => {
    const tiles = [...document.querySelectorAll('.card-frames canvas')];
    return tiles.length === 5 && tiles.every((tile) => tile.getContext('2d').getImageData(0, 0, 1, 1).data[3]);
  });
  assert.equal(await frames.locator('canvas').evaluateAll((tiles) =>
    new Set(tiles.map((tile) => tile.toDataURL())).size), 5);
  const [download] = await Promise.all([page.waitForEvent('download'), link.tap()]);
  assert.equal(download.suggestedFilename(), 'orbitona-saturn-square.png');
  const png = readFileSync(await download.path());
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 1200]);
  assert.ok(png.includes(greeting) && !png.includes('Cassini Division'));
  assert.ok(png.includes('https://creativecommons.org/licenses/by/4.0/'));
  // Intercept only the clipboard. Even the standalone app must give a
  // recipient a public URL without disclosing a local filesystem path.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (value) => { window.postcardLink = value; } },
    });
  });
  const share = editor.getByRole('button', { name: 'Share', exact: true });
  await share.tap();
  await editor.getByText(/Postcard link copied/).waitFor();
  const shared = await page.evaluate(() => {
    delete navigator.clipboard;
    return window.postcardLink;
  });
  assert.match(shared, /^https:\/\/orbitona\.com\/p\/saturn\/#c1[\w-]+$/);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
  await share.tap();
  const manual = editor.getByRole('textbox', { name: 'Postcard link' });
  assert.equal(await manual.inputValue(), shared);
  assert.ok(await manual.evaluate((el) => el.selectionStart === 0 && el.selectionEnd === el.value.length));
  await page.evaluate(() => { delete navigator.clipboard; });
  // A successful encoding must include the rings and planet above the text.
  assert.ok(await editor.locator('.card-preview canvas').evaluate((canvas) => {
    const pixels = canvas.getContext('2d').getImageData(200, 210, 800, 490).data;
    let lit = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 90) lit++;
    return lit > 10000;
  }));
  // A different frame must invalidate the old link and PNG, even with
  // the same format and caption. The paused flyby is still at its start.
  await original.tap();
  assert.ok(await manual.isHidden());
  assert.equal(await message.inputValue(), greeting);
  const [initial] = await Promise.all([page.waitForEvent('download'), link.tap()]);
  assert.ok(!png.equals(readFileSync(await initial.path())));
  await message.press('Escape');
  await viewer.locator('.discovery-camera:focus').waitFor();
  assert.equal(await title.textContent(), first);
  await button('Play flyby').waitFor();
  assert.equal(await page.locator('canvas:not(.hdr-output)').count(), 1);

  await button('Next discovery').tap();
  assert.notEqual(await title.textContent(), first);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await title.textContent(), first);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await position.textContent(), total + ' / ' + total);
  await button('Flyby gallery').tap();
  assert.equal(await tiles.count(), total % galleryPageSize || galleryPageSize);
  assert.equal(await tiles.last().getAttribute('aria-current'), 'true');
  await page.keyboard.press('Escape');
  await button('Back to today').tap();
  assert.equal(await title.textContent(), first);
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'detached' });
  await page.locator('.discover:focus').waitFor();
  assert.equal(await button('Simulation date').textContent(), date);
  assert.equal(await progress(), before);
  assert.ok(await button('Rewind one checkpoint').isDisabled());
  await launcher.press('Enter');
  await viewer.waitFor();
  assert.equal(await title.textContent(), first);
  await button('Flyby gallery').press('Enter');
  await button('Favorites').press('Enter');
  assert.equal(await tiles.count(), 1);
  await button('Favorite TRAPPIST-1 e').press('Enter');
  await gallery.locator('.gallery-empty button:focus').waitFor();
  await button('Back to flyby').press('Enter');
  await button('Explore ' + first).tap();
  await viewer.waitFor({ state: 'detached' });
  await page.getByRole('heading', { name: first, exact: true }).waitFor();
  assert.equal(await progress(), before);

  // Reopen tomorrow, still offline. The shared card must be the same PNG
  // despite the daily shuffle, with a direct route into yesterday’s flyby.
  await page.clock.setFixedTime(new Date(2026, 11, 20, 12));
  await launcher.press('Enter');
  assert.equal(await title.textContent(), stops[1].title);
  await button('Close discoveries').tap();
  // Decode the new public route, then test compatibility with an old
  // fragment-only link on this same file:// page.
  const { hash, pathname } = new URL(shared);
  const card = readPostcard(hash, pathname);
  assert.equal(card.seconds, 11 * Math.PI / 2);
  const fields = [card.id, card.format, card.message, card.seconds, card.sky];
  const legacy = '#postcard=1.' + Buffer.from(JSON.stringify(fields)).toString('base64url');
  await page.evaluate((fragment) => { location.hash = fragment; }, legacy);
  const received = page.getByRole('dialog', { name: 'Shared postcard' });
  await received.getByRole('heading', { name: 'Postcard from Saturn' }).waitFor();
  assert.ok((await received.getByRole('img').getAttribute('aria-label')).includes(greeting));
  const [copy] = await Promise.all([
    page.waitForEvent('download'),
    received.getByRole('link', { name: 'Download PNG' }).tap(),
  ]);
  assert.ok(png.equals(readFileSync(await copy.path())), 'The recipient gets the same credited PNG');
  await button('View flyby').tap();
  assert.equal(await title.textContent(), first);
  await button('Play flyby').waitFor();
  const flybyUrl = page.url();
  await button('Compare Saturn with Earth').press('Enter');
  assert.match(await button('Second body').textContent(), /Saturn/);
  await button('Close comparison').tap();
  await viewer.locator('.discovery-scale:focus').waitFor();
  await button('Play flyby').waitFor();
  assert.equal(page.url(), flybyUrl);
  await button('Favorite Saturn').tap();
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'detached' });
  assert.equal(new URL(page.url()).hash, '');
  assert.equal(await progress(), before);
  // The screensaver can loop just this favorite, including after an offline reload.
  // Closing the postcard restores focus on the next frame. Wait for that
  // handoff before sending Enter to Settings.
  await page.locator('.discover:focus').waitFor();
  await button('Settings').press('Enter');
  await button('Preferences').press('Enter');
  const picker = page.getByRole('combobox', { name: 'Destinations' });
  assert.equal(await picker.inputValue(), 'all');
  await picker.selectOption({ label: 'Favorites · 1' });
  await button('Start now').press('Enter');
  const caption = page.locator('.tour-explore');
  assert.equal(await caption.textContent(), 'Saturn');
  await page.keyboard.press('Escape');
  await page.reload();
  await button('Start screensaver').press('Enter');
  assert.equal(await caption.textContent(), 'Saturn');
  await page.keyboard.press('Escape');
  assert.equal(await progress(), before);
}

async function checkSupportLink(container) {
  const support = container.getByRole('link', { name: /^Support / });
  assert.ok(await support.isVisible());
  assert.equal(await support.getAttribute('href'), 'https://ko-fi.com/doomiestdoom');
  assert.equal(await support.getAttribute('target'), '_blank');
  assert.match(await support.getAttribute('rel'), /\bnoreferrer\b/);
}

async function checkGuide(page, button, activate) {
  const guide = page.locator('dialog.guide');
  const title = guide.locator('h2');
  const picker = guide.getByRole('combobox', { name: 'Tour stop' });
  await guide.getByText('Welcome to Orbitona', { exact: true }).waitFor();
  await checkSupportLink(guide);
  await button('Start tour').tap();
  await picker.waitFor();
  await page.evaluate(() => document.fonts.ready);

  // Discover the actual controls independently of the tour. A new control
  // without a hint or a missing stop should fail the same build that adds it.
  const controls = await page.locator('.hud > :is(header, nav, footer) :is(button, a)').evaluateAll((buttons) =>
    buttons.map((el) => ({
      name: (el.getAttribute('aria-label') || el.textContent).trim().replace(/ \(\d+\)$/, ''),
      visible: !!el.getClientRects().length,
      hint: el.dataset.guide?.trim(),
      step: el.dataset.step,
    })),
  );
  const choices = await picker.locator('option').allTextContents();
  assert.match(controls.find((c) => c.name === 'Asteroid belt').hint, /Dots.*Arrows.*Shift/);
  for (const { name, visible, hint, step } of controls) {
    assert.ok(hint, `Missing guide text for ${name}`);
    if (visible) assert.ok(choices.includes(name), `Missing tour stop for ${name}`);
    if (step !== undefined) assert.match(step, /^\d+$/, name);
  }
  const steps = controls.filter((c) => c.visible && c.step !== undefined).sort((a, b) => a.step - b.step);
  assert.equal(new Set(steps.map((c) => Number(c.step))).size, steps.length);
  assert.deepEqual(
    steps.slice(0, 2).map((c) => c.name),
    ['Explore', 'Search objects'],
  );

  // The tool strip moves from the bottom to the left edge on rotation.
  const checkPosition = () =>
    page.waitForFunction(
      (step) => {
        const target = document.querySelector(`.hud [data-step="${step}"]`).getBoundingClientRect();
        const card = document.querySelector('.guide-card')?.getBoundingClientRect();
        const spot = document.querySelector('.guide-spot')?.getBoundingClientRect();
        if (!card || !spot) return false;
        const x = target.left + target.width / 2;
        const y = target.top + target.height / 2;
        if (x < spot.left || x > spot.right || y < spot.top || y > spot.bottom) return false;
        return (
          card.bottom <= spot.top ||
          card.top >= spot.bottom ||
          card.right <= spot.left ||
          card.left >= spot.right
        );
      },
      steps[0].step,
      { timeout: 20000 },
    );
  await checkPosition();
  await page.setViewportSize({ width: 844, height: 390 });
  await checkPosition();
  await page.setViewportSize({ width: 390, height: 844 });
  await checkPosition();
  await page.keyboard.press('/');
  await page.keyboard.press('f');
  assert.equal(await page.locator('.object-finder, .tour-caption').count(), 0);
  // A tap on a destructive tool in the tour should only explain it.
  const nova = await page.locator('.tools button[aria-label^="Supernova"]').boundingBox();
  assert.ok(nova);
  await page.touchscreen.tap(nova.x + nova.width / 2, nova.y + nova.height / 2);
  assert.equal(await title.textContent(), 'Supernova');
  await checkSupportLink(guide);
  assert.equal(await page.locator('.tools button[aria-pressed="true"]').getAttribute('data-step'), '1');
  await activate('Resume');
  await activate('Next');
  assert.equal(await title.textContent(), 'Search objects');
  assert.match(await guide.locator('#guide-description').textContent(), /dwarf planets/i);
  await activate('Back');
  for (const [index, step] of steps.entries()) {
    assert.equal(await title.textContent(), step.name);
    if (step.name === 'Start screensaver') {
      assert.match(await guide.locator('#guide-description').textContent(), /favorite flybys/i);
    }
    if (step.name === 'Save and load') {
      assert.match(await guide.locator('#guide-description').textContent(), /Rewind history.*Save copy.*without rewinding/);
    }
    if (step.name === 'Moons & belts') {
      assert.match(await guide.locator('#guide-description').textContent(), /TNO moons.*Orbits.*Longest period.*QW322.*18 seconds/);
      assert.match(await guide.locator('#guide-description').textContent(), /Jupiter.*Moon balance.*Play orbit/);
    }
    if (step.name === 'Exoplanets') {
      assert.match(await guide.locator('#guide-description').textContent(), /TRAPPIST-1 e.*Transit.*Midpoint.*Path height/);
      assert.match(await guide.locator('#guide-description').textContent(), /Kepler-16.*Closest and Farthest/);
    }
    if (step.name === 'Stellar evolution') {
      assert.match(await guide.locator('#guide-description').textContent(), /Mercury.*Orbit contact.*Venus/);
    }
    if (step.name === 'Experiments') {
      assert.match(await guide.locator('#guide-description').textContent(), /Compare sizes & spin.*Spin.*second name.*Closest period.*Mars.*Earth/);
      assert.match(await guide.locator('#guide-description').textContent(), /Gravity drop.*Half time.*Half height/);
      assert.match(await guide.locator('#guide-description').textContent(), /Light travel time.*Sun to Earth.*One way.*arrival arrows.*Moon.*Round trip/);
    }
    if (step.name === 'Playback speed') {
      assert.match(await guide.locator('#guide-description').textContent(), /Watch Sun evolve.*Min gap.*Peak/);
    }
    await checkSupportLink(guide);
    await activate(index === steps.length - 1 ? 'Finish' : 'Next');
  }
  await guide.waitFor({ state: 'hidden' });
  await page.reload();
  await page.getByText('10 bodies', { exact: true }).waitFor();
  assert.equal(await guide.isVisible(), false);
  await checkSupportLink(page.getByRole('navigation', { name: 'Simulation options' }));
  await activate('Controls');
  assert.equal(await button('What’s new').count(), 0);
  await checkSupportLink(page.getByRole('region', { name: 'Controls' }));
  await activate('Replay tour');
  await picker.waitFor();
  assert.equal(await title.textContent(), 'Explore');
  const extra = controls.find((c) => c.visible && c.step === undefined);
  assert.ok(extra);
  await picker.selectOption({ label: extra.name });
  assert.equal(await title.textContent(), extra.name);
  await picker.selectOption({ label: 'Milky Way' });
  assert.match(await guide.locator('#guide-description').textContent(), /Galactic orbit.*From center.*Orbital speed.*Disk height/);
  assert.match(await guide.locator('#guide-description').textContent(), /Vega.*Compare.*Sky angle.*3D gap/);
  await picker.selectOption({ label: 'Today’s discovery' });
  assert.match(await guide.locator('#guide-description').textContent(), /Gallery.*swipe/i);
  await picker.selectOption({ label: 'Galaxy Collision scene' });
  assert.match(await guide.locator('#guide-description').textContent(), /Origins.*tidal tails/);
  await picker.selectOption({ label: 'Orbit Challenge scene' });
  assert.match(await guide.locator('#guide-description').textContent(), /dial.*latest planet.*360°/);
  await picker.selectOption({ label: 'Orbit drop' });
  assert.match(await guide.locator('#guide-description').textContent(), /Drag outward.*Prograde.*Shift/);
  await button('Skip tour').tap();
  await guide.waitFor({ state: 'hidden' });

  // Simulate an earlier release with no Search and a different Explore hint.
  // Only the two affected stops should appear in the optional update tour.
  await page.evaluate(() => {
    const key = 'orbitona.guide';
    const history = JSON.parse(localStorage.getItem(key)).map((s) => JSON.parse(s));
    const previous = history.filter(([title]) => title !== 'Search objects');
    previous.find(([title]) => title === 'Explore')[1] = 'Previous hint';
    localStorage.setItem(key, JSON.stringify(previous.map((entry) => JSON.stringify(entry))));
  });
  await page.reload();
  await button('Controls').waitFor();
  assert.equal(await guide.isVisible(), false);
  // The update marker must not push the discovery button into the calendar.
  for (const width of [320, 384, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const support = await page.locator('header a.support-link').boundingBox();
    assert.ok(support.width >= 30 && support.x + support.width <= width, 'Support link at ' + width);
    assert.ok(await page.locator('.scene-select span').evaluate((el) => el.scrollWidth <= el.clientWidth),
      'Clipped scene name at ' + width);
    const date = await button('Simulation date').boundingBox();
    const discover = await button('Today’s discovery').boundingBox();
    assert.ok(date.x + date.width <= discover.x, 'Overlapping shortcuts at ' + width);
  }
  await activate('Controls');
  await activate('What’s new');
  await picker.waitFor();
  await checkSupportLink(guide);
  const changes = [await title.textContent()];
  await activate('Next');
  changes.push(await title.textContent());
  assert.deepEqual(changes.sort(), ['Explore', 'Search objects']);
  await activate('Finish');
  await guide.waitFor({ state: 'hidden' });
}

offlineTest(
  'offline first-use tour, discovery flybys and postcard downloads',
  async ({ page, button, activate, count }) => {
    await checkGuide(page, button, activate);
    // Browse a known local discovery independently of the simulation date.
    await page.clock.setFixedTime(new Date(2026, 11, 19, 12));
    await checkDiscoveries(page, button);
    await page.clock.setFixedTime(new Date('2028-02-28T23:59:30Z'));
    await page.reload();
    await count(10);
    await button('Play').waitFor();
  },
);
