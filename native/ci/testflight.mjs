// Run after altool reports VALID. The separate verification path only reads
// App Store Connect. Neither path creates a public App Store submission.
import { createPrivateKey, sign } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const DEFAULT_NOTES = 'Try drawing in Little Artists and Studio. Switch tools, zoom and rotate your device, then save and reopen a drawing. Please report any unexpected changes to your artwork or tools through TestFlight, along with your device model and the steps you took.';
const pending = ['WAITING_FOR_BETA_REVIEW', 'IN_BETA_REVIEW'];
const approved = ['BETA_APPROVED', 'READY_FOR_BETA_TESTING', 'IN_BETA_TESTING'];
const required = (ok, message) => { if (!ok) throw new Error(message); };

// Sign a short-lived team token in memory. Never follow redirects with it or
// print the response body, which can contain account and tester information.
export function appleClient({ KEY_ID, ISSUER_ID, PRIVATE_KEY }, send = fetch) {
  required(KEY_ID && ISSUER_ID && PRIVATE_KEY, 'Missing App Store Connect team key');
  const key = createPrivateKey(PRIVATE_KEY);
  const encode = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = encode({ alg: 'ES256', kid: KEY_ID, typ: 'JWT' });
  return async (method, path, data) => {
    const iat = Math.floor(Date.now() / 1000);
    const payload = encode({ iss: ISSUER_ID, iat, exp: iat + 300, aud: 'appstoreconnect-v1' });
    const input = header + '.' + payload;
    const signature = sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
    const token = input + '.' + signature.toString('base64url');
    const response = await send('https://api.appstoreconnect.apple.com/v1/' + path, {
      method, redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: data && JSON.stringify({ data })
    });
    if (response.status === 204) return;
    const body = await response.json().catch(() => null);
    if (response.ok && body?.data) return body;
    const code = body?.errors?.[0]?.code;
    const reason = /^[A-Z0-9_.-]+$/.test(code) ? ' ' + code : '';
    const error = new Error(method + ' ' + path.split('?')[0] + ' returned ' + response.status + reason);
    error.status = response.status;
    throw error;
  };
}

// Retry transient reads. An interrupted write is only retried by starting
// another run, which first checks whether Apple already applied it.
function reader(api, wait) {
  return async path => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await api('GET', path);
      } catch (error) {
        const transient = error.status === 429 || error.status >= 500 ||
          error.name === 'TimeoutError' || error.cause?.code?.startsWith('UND_ERR_');
        if (!transient || attempt >= 3) throw error;
        await wait(10000 * (attempt + 1));
      }
    }
  };
}

async function checkGroup(get, { APP_ID, GROUP_ID }) {
  required(/^\d+$/.test(APP_ID) && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(GROUP_ID),
    'Check APP_STORE_APP_ID and TESTFLIGHT_FAMILIES_GROUP_ID in the GitHub environment');
  const group = await get('betaGroups/' + GROUP_ID + '?include=app&fields[apps]=bundleId');
  const app = group.included?.find(item => item.type === 'apps');
  required(group.data.id === GROUP_ID && group.data.attributes.name === 'Families' &&
    group.data.attributes.isInternalGroup === false && app?.id === APP_ID &&
    app.attributes.bundleId === 'net.saturnhq.artstudio', 'Expected the external Families group for Rainbow Attic');
}

// One build only. Build numbers can be reused across marketing versions.
async function readBuild(get, { APP_ID, VERSION, BUILD, GROUP_ID }) {
  const query = new URLSearchParams({
    'filter[app]': APP_ID, 'filter[version]': BUILD,
    'filter[preReleaseVersion.version]': VERSION, 'filter[preReleaseVersion.platform]': 'IOS',
    include: 'app,preReleaseVersion,buildBetaDetail,betaGroups,betaBuildLocalizations,betaAppReviewSubmission',
    'fields[apps]': 'bundleId',
    'limit[betaGroups]': '50', 'limit[betaBuildLocalizations]': '50'
  });
  const { data, included = [], links } = await get('builds?' + query);
  if (data.length === 0) return; // The upload can take time to appear in the API.
  required(data.length === 1 && !links?.next, 'Ambiguous build selection');
  const { id, attributes: build, relationships } = data[0];
  required(build.version === BUILD && id, 'Unexpected build number');
  if (build.processingState === 'PROCESSING') return;
  required(build.processingState === 'VALID', 'Build processing failed or is invalid');
  required(build.expired === false && build.buildAudienceType === 'APP_STORE_ELIGIBLE', 'Expired or ineligible build');
  const find = type => included.find(item => item.type === type);
  required(find('apps')?.id === APP_ID, 'Unexpected app for this build');
  const release = find('preReleaseVersions')?.attributes;
  required(release?.version === VERSION && release.platform === 'IOS', 'Unexpected version or platform');
  const detail = find('buildBetaDetails');
  const state = detail?.attributes.externalBuildState;
  if (!state || state === 'PROCESSING') return;
  const review = find('betaAppReviewSubmissions')?.attributes.betaReviewState;
  required(review !== 'REJECTED' && ['READY_FOR_BETA_SUBMISSION', ...pending, ...approved].includes(state),
    'Check the build in App Store Connect before continuing: ' + (review === 'REJECTED' ? review : state));
  const groups = relationships.betaGroups;
  required(Array.isArray(groups?.data) && !groups.links?.next && !(groups.meta?.paging?.total > groups.data.length),
    'Incomplete list of groups for this build');
  return {
    id, detailId: detail.id, notify: detail.attributes.autoNotifyEnabled,
    assigned: groups.data.some(group => group.id === GROUP_ID),
    english: included.find(item => item.type === 'betaBuildLocalizations' && item.attributes.locale === 'en-US'),
    state, review
  };
}

export async function distribute(env, api, submit = false, wait = sleep) {
  const { VERSION, BUILD, GROUP_ID, WHAT_TO_TEST } = env;
  const notes = WHAT_TO_TEST?.trim() || DEFAULT_NOTES;
  const validNumber = value => /^\d+(?:\.\d+){0,2}$/.test(value);
  required(validNumber(VERSION) && validNumber(BUILD), 'Specify an exact numeric version and build');
  required(notes.length <= 4000, 'What to Test exceeds 4,000 characters');
  const get = reader(api, wait);
  await checkGroup(get, env);

  // Re-read Apple's state after each set of writes. Never send a second review
  // request just because the first one has not appeared in a read yet.
  const writes = new Map();
  async function once(method, path, data) {
    if (writes.get(path)) throw writes.get(path);
    if (writes.has(path)) return;
    writes.set(path, null);
    try {
      await api(method, path, data);
    } catch (error) {
      if (error.status !== 409) throw error;
      // Another submission may already have won the race. Verify on the next read.
      writes.set(path, error);
    }
  }

  let buildId = env.EXPECTED_BUILD_ID;
  for (let attempt = 0; attempt < 31; attempt++) {
    if (attempt) await wait(10000);
    const build = await readBuild(get, env);
    if (!build) continue;
    const { id, detailId, assigned, notify, english, state, review } = build;
    buildId ??= id;
    required(id === buildId, 'Apple returned a different build during submission');
    const reviewed = approved.includes(state) || review === 'APPROVED';
    const submitted = reviewed || pending.includes(state) || ['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(review);
    if (assigned && notify && submitted) {
      return 'Families — ' + VERSION + ' (' + BUILD + ') — ' +
        (reviewed ? 'approved' : 'submitted for TestFlight review') + ', automatic distribution enabled';
    }
    required(submit, 'Build is not yet configured for Families. State: ' + state +
      ', assigned: ' + assigned + ', automatic notification: ' + notify);

    const relationships = { build: { data: { type: 'builds', id } } };
    const needsNotes = !submitted && !english?.attributes.whatsNew?.trim();
    if (needsNotes) {
      // Keep any existing instructions, including translations and manual edits.
      const type = 'betaBuildLocalizations';
      if (english) {
        await once('PATCH', type + '/' + english.id, { type, id: english.id, attributes: { whatsNew: notes } });
      } else {
        await once('POST', type, { type, attributes: { locale: 'en-US', whatsNew: notes }, relationships });
      }
    }
    if (!notify) {
      await once('PATCH', 'buildBetaDetails/' + detailId, {
        type: 'buildBetaDetails', id: detailId, attributes: { autoNotifyEnabled: true }
      });
    }
    if (needsNotes || !notify) continue;
    if (!assigned) {
      await once('POST', 'builds/' + id + '/relationships/betaGroups', [{ type: 'betaGroups', id: GROUP_ID }]);
      continue;
    }
    if (!submitted) {
      await once('POST', 'betaAppReviewSubmissions', { type: 'betaAppReviewSubmissions', relationships });
    }
  }
  throw new Error('Timed out waiting for Apple to confirm TestFlight distribution. Check the existing build.');
}

// Pick up uploads from Xcode, Transporter and other services. Re-scan the
// unexpired window so a delayed build or a missed run is picked up next time.
export async function scan(env, api, wait = sleep, now = Date.now()) {
  const start = Date.parse(env.TESTFLIGHT_FROM);
  required(Number.isFinite(start) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(env.TESTFLIGHT_FROM),
    'Set TESTFLIGHT_FROM to the UTC time when automatic distribution started');
  const get = reader(api, wait);
  await checkGroup(get, env);
  const query = new URLSearchParams({
    'filter[app]': env.APP_ID, 'filter[preReleaseVersion.platform]': 'IOS',
    'filter[expired]': 'false', 'filter[processingState]': 'VALID',
    'filter[buildAudienceType]': 'APP_STORE_ELIGIBLE',
    include: 'preReleaseVersion,buildBetaDetail,betaGroups', 'limit[betaGroups]': '50',
    sort: '-uploadedDate', limit: '100'
  });
  const candidates = new Map();
  const reviewing = new Set();
  let blocked = 0, deferred = 0, failed = 0;
  for (;;) {
    const { data, included = [], links } = await get('builds?' + query);
    const lookup = new Map(included.map(item => [item.type + '/' + item.id, item.attributes]));
    let older = false;
    for (const { id, attributes: build, relationships } of data) {
      const uploaded = Date.parse(build.uploadedDate);
      if (!Number.isFinite(uploaded)) {
        console.error('TestFlight build', build.version, 'has no upload date');
        failed++;
        continue;
      }
      if (uploaded < start) older = true;
      if (build.expired || build.processingState !== 'VALID' || build.buildAudienceType !== 'APP_STORE_ELIGIBLE') continue;
      const release = lookup.get('preReleaseVersions/' + relationships?.preReleaseVersion?.data?.id);
      const detail = lookup.get('buildBetaDetails/' + relationships?.buildBetaDetail?.data?.id);
      // Apple's one-review-per-version limit includes a build submitted manually
      // or by the release job, even while it's too new for us to change it.
      if (release?.platform === 'IOS' && pending.includes(detail?.externalBuildState)) reviewing.add(release.version);
      // Give the release job first chance to apply its own What to Test text.
      if (uploaded < start || now - uploaded < 5 * 60 * 1000) continue;
      if (!release || !detail) {
        console.error('TestFlight build', build.version, 'is missing version or beta details');
        failed++;
        continue;
      }
      if (release.platform !== 'IOS') continue;
      const state = detail.externalBuildState;
      const needsReview = state === 'READY_FOR_BETA_SUBMISSION';
      if (!needsReview) {
        if (![...approved, ...pending].includes(state)) { blocked++; continue; }
        const assigned = relationships.betaGroups?.data?.some(group => group.id === env.GROUP_ID);
        if (assigned && detail.autoNotifyEnabled) continue;
      }
      candidates.set(id, { VERSION: release.version, BUILD: build.version, EXPECTED_BUILD_ID: id, needsReview });
    }
    if (older || !links?.next) break;
    // Only use the pagination cursor. Keep the Apple host and app filters fixed.
    const cursor = new URL(links.next).searchParams.get('cursor');
    required(cursor && cursor !== query.get('cursor'), 'Invalid build pagination cursor');
    query.set('cursor', cursor);
  }
  const results = [];
  for (const { needsReview, ...target } of [...candidates.values()].reverse()) {
    if (needsReview && reviewing.has(target.VERSION)) { deferred++; continue; }
    try {
      results.push(await distribute({ ...env, ...target }, api, true, wait));
      if (needsReview) reviewing.add(target.VERSION);
    } catch (error) {
      // One build awaiting attention must not prevent other uploads from being tested.
      console.error('TestFlight build', target.BUILD, error.message);
      failed++;
    }
  }
  if (deferred) results.push(deferred + ' build(s) queued until the next check after review of the same version.');
  if (blocked) results.push(blocked + ' build(s) ineligible for automatic submission. Check App Store Connect.');
  if (failed) throw new Error(failed + ' TestFlight build(s) could not be distributed. See the errors above.');
  return results.join('\n') || 'Families — no new eligible iOS builds need submission.';
}

if (import.meta.main) {
  try {
    const mode = process.argv[2];
    required(['--check', '--submit', '--scan'].includes(mode), 'Use --check, --submit or --scan');
    const api = appleClient(process.env);
    const result = mode === '--scan' ? await scan(process.env, api) : await distribute(process.env, api, mode === '--submit');
    console.log(result);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, result + '\n');
  } catch (error) {
    console.error('TestFlight:', error.message);
    process.exitCode = 1;
  }
}
