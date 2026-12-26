import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import test from 'node:test';
import { appleClient, distribute, scan } from './testflight.mjs';

const env = {
  APP_ID: '123456', GROUP_ID: 'b34a02de-b60a-4738-b986-5f59f3498c7f',
  VERSION: '1.0.0', BUILD: '5.1'
};
const groupRef = { type: 'betaGroups', id: env.GROUP_ID };
const buildRef = { type: 'builds', id: 'this-build' };
const relationships = { build: { data: buildRef } };
const noWait = async () => {};

// A new upload with the automatic internal group already attached. Simulate
// Apple's JSON:API responses and check exactly which resources get changed.
function fixture() {
  const writes = [];
  const group = { name: 'Families', isInternalGroup: false };
  const release = { platform: 'IOS', version: env.VERSION };
  const attrs = { version: env.BUILD, processingState: 'VALID', expired: false, buildAudienceType: 'APP_STORE_ELIGIBLE' };
  const detail = { externalBuildState: 'READY_FOR_BETA_SUBMISSION', autoNotifyEnabled: false };
  const groups = [{ type: 'betaGroups', id: 'internal' }];
  const included = [
    { type: 'apps', id: env.APP_ID, attributes: { bundleId: 'net.saturnhq.artstudio' } },
    { type: 'preReleaseVersions', id: 'release', attributes: release },
    { type: 'buildBetaDetails', id: 'detail', attributes: detail }
  ];
  const available = {
    data: [{ ...buildRef, attributes: attrs, relationships: { betaGroups: { data: groups } } }], included
  };
  async function api(method, path, data) {
    if (method === 'GET') {
      const url = new URL(path, 'https://api.appstoreconnect.apple.com/v1/');
      if (url.pathname === '/v1/betaGroups/' + env.GROUP_ID) {
        assert.equal(url.searchParams.get('include'), 'app');
        return {
          data: { ...groupRef, attributes: group },
          included: [{ type: 'apps', id: env.APP_ID, attributes: { bundleId: 'net.saturnhq.artstudio' } }]
        };
      }
      assert.equal(url.pathname, '/v1/builds');
      for (const [name, value] of Object.entries({
        app: env.APP_ID, version: env.BUILD, 'preReleaseVersion.version': env.VERSION, 'preReleaseVersion.platform': 'IOS'
      })) assert.equal(url.searchParams.get('filter[' + name + ']'), value);
      return structuredClone(available);
    }
    writes.push({ method, path, data });
    switch (method + ' ' + path) {
      case 'POST betaBuildLocalizations':
        assert.deepEqual(data.relationships, relationships);
        assert.equal(data.attributes.locale, 'en-US');
        included.push({ ...data, id: 'notes' });
        break;
      case 'PATCH betaBuildLocalizations/notes':
        assert.equal(data.id, 'notes');
        included.find(x => x.id === 'notes').attributes.whatsNew = data.attributes.whatsNew;
        break;
      case 'PATCH buildBetaDetails/detail':
        assert.deepEqual(data, { type: 'buildBetaDetails', id: 'detail', attributes: { autoNotifyEnabled: true } });
        detail.autoNotifyEnabled = true;
        break;
      case 'POST builds/this-build/relationships/betaGroups':
        assert.deepEqual(data, [groupRef]);
        groups.push(...data);
        break;
      case 'POST betaAppReviewSubmissions':
        assert.deepEqual(data, { type: 'betaAppReviewSubmissions', relationships });
        assert.deepEqual(groups.map(x => x.id), ['internal', env.GROUP_ID]);
        assert.equal(detail.autoNotifyEnabled, true);
        assert(included.some(x => x.attributes.locale === 'en-US' && x.attributes.whatsNew));
        detail.externalBuildState = 'WAITING_FOR_BETA_REVIEW';
        break;
      default: assert.fail('Unexpected mutation: ' + method + ' ' + path);
    }
  }
  return { group, attrs, release, detail, included, groups, writes, api, available };
}

test('signs short-lived ES256 requests to Apple and never logs response bodies', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const api = appleClient({
    KEY_ID: 'test_key', ISSUER_ID: 'test_issuer', PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' })
  }, async (url, options) => {
    assert.equal(url, 'https://api.appstoreconnect.apple.com/v1/betaAppReviewSubmissions');
    assert.equal(options.redirect, 'error');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { data: { type: 'betaAppReviewSubmissions', relationships } });
    const [header, payload, signature] = options.headers.Authorization.slice('Bearer '.length).split('.');
    const decode = s => JSON.parse(Buffer.from(s, 'base64url'));
    assert.deepEqual(decode(header), { alg: 'ES256', kid: 'test_key', typ: 'JWT' });
    const { iat, exp, iss, aud } = decode(payload);
    assert.equal(iss, 'test_issuer');
    assert.equal(aud, 'appstoreconnect-v1');
    assert.equal(exp - iat, 300);
    assert(verify('sha256', Buffer.from(header + '.' + payload),
      { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
    return Response.json({ errors: [{ code: 'FORBIDDEN', detail: 'private details' }] }, { status: 403 });
  });
  await assert.rejects(api('POST', 'betaAppReviewSubmissions', { type: 'betaAppReviewSubmissions', relationships }),
    { message: 'POST betaAppReviewSubmissions returned 403 FORBIDDEN' });
});

test('waits for the exact build, sets notes and automatic release, then submits only once', async () => {
  const f = fixture();
  let reads = 0;
  const api = async (method, path, data) => {
    if (method === 'GET' && path.startsWith('builds?')) {
      if (++reads === 1) return { data: [] };
      if (reads === 2) return { data: [{ ...buildRef, attributes: { ...f.attrs, processingState: 'PROCESSING' } }] };
    }
    return f.api(method, path, data);
  };
  const notes = 'Draw on the paper, then turn your device.';
  assert.match(await distribute({ ...env, WHAT_TO_TEST: notes }, api, true, noWait), /submitted/);
  assert.equal(f.writes[0].data.attributes.whatsNew, notes);
  assert.deepEqual(f.writes.map(x => x.path), ['betaBuildLocalizations', 'buildBetaDetails/detail',
    'builds/this-build/relationships/betaGroups', 'betaAppReviewSubmissions']);
  for (const state of ['WAITING_FOR_BETA_REVIEW', 'IN_BETA_REVIEW', 'BETA_APPROVED', 'IN_BETA_TESTING']) {
    f.detail.externalBuildState = state;
    await distribute(env, api, true, noWait);
    await distribute(env, api, false, noWait);
  }
  assert.equal(f.writes.length, 4);
});

test('fills blank English instructions and leaves prior notes and translations alone', async () => {
  for (const original of ['', 'From the release manager']) {
    const f = fixture();
    f.included.push({ type: 'betaBuildLocalizations', id: 'translation', attributes: { locale: 'fr-FR', whatsNew: 'Bonjour' } },
      { type: 'betaBuildLocalizations', id: 'notes', attributes: { locale: 'en-US', whatsNew: original } });
    await distribute(env, f.api, true, noWait);
    assert.equal(f.included.at(-2).attributes.whatsNew, 'Bonjour');
    if (original) assert.equal(f.included.at(-1).attributes.whatsNew, original);
    else assert.match(f.included.at(-1).attributes.whatsNew, /TestFlight/);
  }
});

test('adds an already approved build to Families without resubmitting or renotifying', async () => {
  const f = fixture();
  f.detail.autoNotifyEnabled = true;
  f.detail.externalBuildState = 'BETA_APPROVED';
  assert.match(await distribute(env, f.api, true, noWait), /approved/);
  assert.deepEqual(f.writes.map(x => x.path), ['builds/this-build/relationships/betaGroups']);
});

test('a lagging status after submission never results in a duplicate', async () => {
  const f = fixture();
  const api = async (method, path, data) => {
    const result = await f.api(method, path, data);
    if (path === 'betaAppReviewSubmissions') {
      f.detail.externalBuildState = 'READY_FOR_BETA_SUBMISSION';
      f.included.push({ type: 'betaAppReviewSubmissions', id: 'review', attributes: { betaReviewState: 'WAITING_FOR_REVIEW' } });
      throw Object.assign(new Error('Conflict'), { status: 409 });
    }
    return result;
  };
  assert.match(await distribute(env, api, true, noWait), /submitted/);
  assert.equal(f.writes.filter(x => x.path === 'betaAppReviewSubmissions').length, 1);
});

test('verification is read-only, even if the group or auto-notification is missing', async () => {
  const f = fixture();
  f.detail.externalBuildState = 'BETA_APPROVED';
  await assert.rejects(distribute(env, f.api), /not yet configured/);
  f.groups.push(groupRef);
  await assert.rejects(distribute(env, f.api), /automatic notification: false/);
  assert.equal(f.writes.length, 0);
});

test('retries temporary read failures and never blindly retries a failed write', async () => {
  const f = fixture();
  let retries = 0, attempts = 0;
  const api = async (method, path, data) => {
    if (method === 'GET' && retries < 2) {
      throw Object.assign(new Error('temporary'), { status: [429, 503][retries++] });
    }
    if (path === 'betaAppReviewSubmissions') {
      attempts++;
      throw Object.assign(new Error('review conflict'), { status: 409 });
    }
    return f.api(method, path, data);
  };
  await assert.rejects(distribute(env, api, true, noWait), /review conflict/);
  assert.equal(retries, 2);
  assert.equal(attempts, 1);
  // A new run can resume if the metadata and groups were already set.
  assert.match(await distribute(env, f.api, true, noWait), /submitted/);
  assert.equal(f.writes.length, 4);
});

test('stops on mismatches, ambiguous results, rejection and compliance issues without writing', async () => {
  for (const change of [
    f => { f.group.name = 'Other'; }, f => { f.group.isInternalGroup = true; },
    f => { f.included[0].id = 'another-app'; },
    f => { f.release.platform = 'TV_OS'; }, f => { f.release.version = '1.0.1'; },
    f => { f.attrs.version = '5.2'; }, f => { f.attrs.expired = true; },
    f => { f.attrs.buildAudienceType = 'INTERNAL_ONLY'; }, f => { f.attrs.processingState = 'INVALID'; },
    f => { f.available.data.push(f.available.data[0]); },
    f => { f.detail.externalBuildState = 'MISSING_EXPORT_COMPLIANCE'; },
    f => { f.detail.externalBuildState = 'BETA_REJECTED'; },
    f => { f.detail.externalBuildState = 'UNKNOWN'; }
  ]) {
    const f = fixture();
    change(f);
    await assert.rejects(distribute(env, f.api, true, noWait), /Expected|Unexpected|Expired|processing|Ambiguous|Check the build/);
    assert.equal(f.writes.length, 0);
  }
});

const scanEnv = { ...env, TESTFLIGHT_FROM: '2026-12-26T07:07:20Z' };
const now = Date.parse('2026-12-26T08:00:00Z');

function listPage(f, { date = '2026-12-26T07:12:00Z', next } = {}) {
  const page = structuredClone(f.available);
  const row = page.data[0];
  row.attributes.uploadedDate = date;
  row.relationships.preReleaseVersion = { data: { type: 'preReleaseVersions', id: 'release' } };
  row.relationships.buildBetaDetail = { data: { type: 'buildBetaDetails', id: 'detail' } };
  if (next) page.links = { next };
  return page;
}

function listing(f, list) {
  return (method, path, data) => {
    const query = new URLSearchParams(path.split('?')[1]);
    if (method === 'GET' && path.startsWith('builds?') && !query.has('filter[version]')) {
      assert.equal(query.get('filter[app]'), env.APP_ID);
      assert.equal(query.get('filter[preReleaseVersion.platform]'), 'IOS');
      assert.equal(query.get('filter[processingState]'), 'VALID');
      assert.equal(query.get('filter[buildAudienceType]'), 'APP_STORE_ELIGIBLE');
      assert.equal(query.get('filter[expired]'), 'false');
      assert.equal(query.get('sort'), '-uploadedDate');
      return list(query);
    }
    return f.api(method, path, data);
  };
}

test('finds a separate upload on a later page, submits it once, then leaves it alone', async () => {
  const f = fixture();
  const api = listing(f, query => {
    if (!query.has('cursor')) {
      return listPage(f, { date: '2026-12-26T07:59:00Z', next: 'https://api.appstoreconnect.apple.com/v1/builds?cursor=second' });
    }
    assert.equal(query.get('cursor'), 'second');
    return listPage(f);
  });
  assert.match(await scan(scanEnv, api, noWait, now), /submitted/);
  assert.match(await scan(scanEnv, api, noWait, now), /no new eligible/);
  assert.equal(f.writes.length, 4);
});

test('the scan excludes old, new-in-progress, expired, internal-only and blocked uploads', async () => {
  for (const change of [
    f => { f.attrs.expired = true; }, f => { f.attrs.buildAudienceType = 'INTERNAL_ONLY'; },
    f => { f.attrs.processingState = 'PROCESSING'; }, f => { f.release.platform = 'MAC_OS'; },
    f => { f.detail.externalBuildState = 'BETA_REJECTED'; },
    f => { f.detail.externalBuildState = 'MISSING_EXPORT_COMPLIANCE'; },
    f => { f.detail.externalBuildState = 'IN_EXPORT_COMPLIANCE_REVIEW'; },
    () => '2026-12-26T07:07:19Z', () => '2026-12-26T07:59:01Z'
  ]) {
    const f = fixture();
    const date = change(f);
    await scan(scanEnv, listing(f, () => listPage(f, { date })), noWait, now);
    assert.equal(f.writes.length, 0);
  }
});

test('the scan needs a cutoff and rechecks the precise Apple build ID before any write', async t => {
  const f = fixture();
  const other = listPage(f);
  other.data[0].id = 'different-upload';
  const api = listing(f, () => other);
  const log = t.mock.method(console, 'error', () => {});
  await assert.rejects(scan(env, api, noWait, now), /TESTFLIGHT_FROM/);
  await assert.rejects(scan(scanEnv, api, noWait, now), /1 TestFlight build/);
  assert.match(log.mock.calls[0].arguments.join(' '), /different build/);
  assert.equal(f.writes.length, 0);
});

function withNewerBuild(f, state, version = env.VERSION) {
  const page = listPage(f);
  const newer = structuredClone(page.data[0]);
  newer.id = 'newer-build';
  newer.attributes.version = '6.1';
  newer.attributes.uploadedDate = '2026-12-26T07:42:00Z';
  newer.relationships.preReleaseVersion.data.id = 'another-release';
  newer.relationships.buildBetaDetail.data.id = 'another-detail';
  newer.relationships.betaGroups.data.push(groupRef);
  page.data.unshift(newer);
  page.included.push(
    { type: 'preReleaseVersions', id: 'another-release', attributes: { platform: 'IOS', version } },
    { type: 'buildBetaDetails', id: 'another-detail', attributes: { externalBuildState: state, autoNotifyEnabled: true } }
  );
  return page;
}

test('waits for a review of the same version, then picks up deferred builds', async () => {
  const f = fixture();
  let state = 'IN_BETA_REVIEW';
  const api = listing(f, () => withNewerBuild(f, state));
  assert.match(await scan(scanEnv, api, noWait, now), /1 build\(s\) queued/);
  assert.equal(f.writes.length, 0);
  state = 'BETA_APPROVED';
  assert.match(await scan(scanEnv, api, noWait, now), /submitted/);
  assert.equal(f.writes.length, 4);

  const other = fixture();
  const parallel = listing(other, () => withNewerBuild(other, 'WAITING_FOR_BETA_REVIEW', '1.1.0'));
  assert.match(await scan(scanEnv, parallel, noWait, now), /submitted/);
  assert.equal(other.writes.length, 4);
});

test('submits the oldest build first when multiple builds of a version are ready', async () => {
  const f = fixture();
  const api = listing(f, () => withNewerBuild(f, 'READY_FOR_BETA_SUBMISSION'));
  const result = await scan(scanEnv, api, noWait, now);
  assert.match(result, /5\.1.*submitted/);
  assert.match(result, /1 build\(s\) queued/);
  assert.equal(f.writes.length, 4);
});

test('a build missing beta details is reported without blocking a healthy upload', async t => {
  const f = fixture();
  const page = withNewerBuild(f, 'IN_BETA_REVIEW');
  delete page.data[0].relationships;
  const log = t.mock.method(console, 'error', () => {});
  await assert.rejects(scan(scanEnv, listing(f, () => page), noWait, now), /1 TestFlight build/);
  assert.match(log.mock.calls[0].arguments.join(' '), /6\.1.*missing/);
  assert.equal(f.writes.length, 4);
});
