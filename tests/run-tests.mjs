import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import test from 'node:test';

const TEST_PORT = '3499';
const TEST_TOKEN = 'test-security-token-xyz-12345';
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

async function waitForServer(proc) {
  for (let i = 0; i < 40; i++) {
    if (proc.exitCode !== null) {
      throw new Error(`Server exited early with code ${proc.exitCode}`);
    }
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server did not become healthy in time');
}

test('Phase 1 Security + API & AI Agent verification', async (t) => {
  // Start a mock capture server to prove server GEMINI_API_KEY never leaks to custom baseUrl
  let mockHitCount = 0;
  const mockServer = http.createServer((_req, res) => {
    mockHitCount += 1;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const mockPort = mockServer.address().port;

  const serverProc = spawn('node', ['dist-server/server.mjs'], {
    env: {
      ...process.env,
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: TEST_PORT,
      CUTFLOW_API_TOKEN: TEST_TOKEN,
      GEMINI_API_KEY: '',
    },
    stdio: 'ignore',
  });

  t.after(() => {
    if (!serverProc.killed) serverProc.kill('SIGKILL');
    mockServer.closeAllConnections?.();
    mockServer.close();
  });

  await waitForServer(serverProc);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${TEST_TOKEN}`,
  };

  // 1. Health check is minimal & public
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.projectCount, undefined);

  // 2. Unauthenticated requests MUST get 401
  for (const path of ['/api/projects', '/api/tasks', '/api/ai/agent', '/api/ai/models']) {
    const unauth = await fetch(`${BASE_URL}${path}`, {
      method: path.startsWith('/api/ai') ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: path.startsWith('/api/ai') ? JSON.stringify({ message: 'hi' }) : undefined,
    });
    assert.equal(unauth.status, 401, `${path} should reject unauthenticated requests`);
  }

  // 3. SSRF & Server Key Leak Proof: custom/loopback baseUrl with empty apiKey must NEVER hit mock server
  const ssrfRes = await fetch(`${BASE_URL}/api/ai/models`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      aiConfig: {
        provider: 'gemini',
        apiKey: '',
        baseUrl: `http://127.0.0.1:${mockPort}`,
      },
    }),
  });
  assert.equal(ssrfRes.status, 400);
  assert.equal(mockHitCount, 0, 'Server must NEVER send requests or keys to custom loopback baseUrl');

  // 4. Authenticated Project + Task CRUD
  const createProjRes = await fetch(`${BASE_URL}/api/projects`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      title: 'Automated QA Test Reel',
      clientName: 'QA Studio',
      deadline: '2026-12-25',
      videoType: 'REELS',
      aspectRatio: '9:16',
      priority: 'HIGH',
      rawFootageLink: 'D:\\Footage\\QA_Reel',
    }),
  });
  assert.equal(createProjRes.status, 201);
  const { project } = await createProjRes.json();
  assert.ok(project.id);
  assert.ok(project.deadline.startsWith('2026-12-25'), 'Deadline YYYY-MM-DD must not shift across timezones');

  const createTaskRes = await fetch(`${BASE_URL}/api/tasks`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      dateKey: '2026-12-20',
      title: 'QA Task Item',
      priority: 'HIGH',
      reminderDaysBefore: 1,
      projectId: project.id,
      subtasks: [{ id: 'sub-1', text: 'Sync audio', done: false }],
    }),
  });
  assert.equal(createTaskRes.status, 201);
  const { task } = await createTaskRes.json();
  assert.equal(task.subtasks?.length, 1);
  assert.equal(task.subtasks[0].text, 'Sync audio');

  // Verify subtasks persist across PATCH
  const patchTaskRes = await fetch(`${BASE_URL}/api/tasks/${task.id}`, {
    method: 'PATCH',
    headers: authHeaders,
    body: JSON.stringify({
      subtasks: [{ id: 'sub-1', text: 'Sync audio', done: true }],
    }),
  });
  assert.equal(patchTaskRes.status, 200);
  const { task: patchedTask } = await patchTaskRes.json();
  assert.equal(patchedTask.subtasks[0].done, true);

  // 4b. AI Agent: Questions must NEVER produce create actions
  const aiQuestionRes = await fetch(`${BASE_URL}/api/ai/agent`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      message: 'کدوم پروژه فوری‌تره؟',
      lang: 'fa',
      aiConfig: { enabled: false },
    }),
  });
  assert.equal(aiQuestionRes.status, 200);
  const aiQuestion = await aiQuestionRes.json();
  assert.equal(Array.isArray(aiQuestion.actions), true);
  assert.equal(aiQuestion.actions.length, 0, 'Questions must return 0 actions');

  // 4c. AI Agent: Persian relative date ("۳ روز دیگه") resolves to local +3 days
  const localPlusDays = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
  const aiDateRes = await fetch(`${BASE_URL}/api/ai/agent`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      message: 'برای ۳ روز دیگه یه تسک تدوین بساز',
      lang: 'fa',
      aiConfig: { enabled: false },
    }),
  });
  assert.equal(aiDateRes.status, 200);
  const aiDate = await aiDateRes.json();
  assert.equal(aiDate.actions.length, 1);
  assert.equal(aiDate.actions[0].type, 'CREATE_TASK');
  assert.equal(aiDate.actions[0].dateKey, localPlusDays(3));

  // 4d. Public read-only client tracking portal hides internal fields
  const trackRes = await fetch(`${BASE_URL}/api/track/${project.trackingCode}`);
  assert.equal(trackRes.status, 200);
  const trackBody = await trackRes.json();
  assert.equal(trackBody.project.trackingCode, project.trackingCode);
  assert.equal(trackBody.project.clientContact, undefined);
  assert.equal(trackBody.project.briefSummary, undefined);

  // 5. Public intake returns ONLY trackingCode
  const intakeRes = await fetch(`${BASE_URL}/api/intake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clientName: 'Public Tester',
      clientContact: 'test@example.com',
      title: 'Intake Test Clip',
      videoType: 'REELS',
      aspectRatio: '9:16',
      deadline: '2026-12-28',
      rawFootageLink: 'https://example.com/raw',
      notes: 'Test note',
      lang: 'en',
    }),
  });
  const intakeErr = intakeRes.status !== 201 ? await intakeRes.clone().text() : '';
  assert.equal(intakeRes.status, 201, intakeErr);
  const intakeBody = await intakeRes.json();
  assert.ok(typeof intakeBody.trackingCode === 'string' && intakeBody.trackingCode.startsWith('CF-'));
  assert.equal(intakeBody.project, undefined);
  assert.equal(intakeBody.isDemo, undefined);

  // Cleanup created records
  const allProjects = await (await fetch(`${BASE_URL}/api/projects`, { headers: authHeaders })).json();
  const intakeProj = allProjects.projects.find((p) => p.trackingCode === intakeBody.trackingCode);
  if (intakeProj) {
    await fetch(`${BASE_URL}/api/projects/${intakeProj.id}`, { method: 'DELETE', headers: authHeaders });
  }
  await fetch(`${BASE_URL}/api/tasks/${task.id}`, { method: 'DELETE', headers: authHeaders });
  await fetch(`${BASE_URL}/api/projects/${project.id}`, { method: 'DELETE', headers: authHeaders });
});
