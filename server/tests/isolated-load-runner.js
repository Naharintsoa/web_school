import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';

const databaseUrl = process.env.SULLY_ISOLATED_TEST_DATABASE_URL;
assert.ok(databaseUrl, 'SULLY_ISOLATED_TEST_DATABASE_URL is required.');
assert.equal(process.env.SULLY_ALLOW_ISOLATED_DB_TESTS, '1');
assert.notEqual(process.env.NODE_ENV, 'production');
const parsedDatabaseUrl = new URL(databaseUrl);
assert.equal(parsedDatabaseUrl.hostname, '127.0.0.1');
assert.equal(parsedDatabaseUrl.pathname, '/sully_isolated_test_load');
assert.equal(parsedDatabaseUrl.search, '');

process.env.DATABASE_URL = databaseUrl;
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'isolated-load-test-only';
process.env.INITIAL_ADMIN_PASSWORD = 'isolated-load-test-only';

const scriptPath = fileURLToPath(import.meta.url);
const loadPassword = 'isolated-load-test-password';
const maxVus = 500;
const vuCounts = [300, 500];
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

function percentile(values, ratio) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Number(sorted[Math.ceil(sorted.length * ratio) - 1].toFixed(1));
}

function summarizeLatencies(samples) {
  return Object.fromEntries(Object.entries(samples).map(([name, values]) => [
    name,
    {
      count: values.length,
      p50Ms: percentile(values, 0.5),
      p95Ms: percentile(values, 0.95),
      p99Ms: percentile(values, 0.99),
      maxMs: values.length ? Number(Math.max(...values).toFixed(1)) : null,
    },
  ]));
}

async function runServer() {
  const { initDB, pool } = await import('../db.js');
  await initDB();
  const { app, DEV_ORIGIN } = await import('../app.js');
  const { attachSocketIO } = await import('../socketServer.js');
  const httpServer = attachSocketIO(app, DEV_ORIGIN);
  const dataSyncNamespace = app.locals.dataSync;
  const emitChange = dataSyncNamespace.emit.bind(dataSyncNamespace);
  const exceptRoom = dataSyncNamespace.except.bind(dataSyncNamespace);
  let emittedChanges = 0;
  dataSyncNamespace.emit = (event, ...args) => {
    if (event === 'data:changed') emittedChanges += 1;
    return emitChange(event, ...args);
  };
  dataSyncNamespace.except = (...rooms) => {
    const operator = exceptRoom(...rooms);
    const emit = operator.emit.bind(operator);
    operator.emit = (event, ...args) => {
      if (event === 'data:changed') emittedChanges += 1;
      return emit(event, ...args);
    };
    return operator;
  };
  const eventLoop = monitorEventLoopDelay({ resolution: 20 });
  let sample = null;
  let changesAtSampleStart = 0;
  let peakRss = 0;
  const sampleTimer = setInterval(() => {
    if (sample) peakRss = Math.max(peakRss, process.memoryUsage().rss);
  }, 100);

  httpServer.listen(0, '127.0.0.1', () => {
    process.send({ type: 'ready', port: httpServer.address().port });
  });

  process.on('message', async message => {
    if (message?.type === 'sample:start') {
      peakRss = process.memoryUsage().rss;
      sample = { startedAt: performance.now(), cpu: process.cpuUsage() };
      changesAtSampleStart = emittedChanges;
      eventLoop.reset();
      eventLoop.enable();
    } else if (message?.type === 'sample:stop' && sample) {
      eventLoop.disable();
      const cpu = process.cpuUsage(sample.cpu);
      const wallMs = performance.now() - sample.startedAt;
      const cpuCount = os.availableParallelism?.() ?? os.cpus().length;
      process.send({
        type: 'sample',
        id: message.id,
        wallMs: Number(wallMs.toFixed(1)),
        cpuUserMs: Number((cpu.user / 1000).toFixed(1)),
        cpuSystemMs: Number((cpu.system / 1000).toFixed(1)),
        cpuHostPercent: Number((((cpu.user + cpu.system) / 1000 / wallMs / cpuCount) * 100).toFixed(1)),
        peakRssMb: Number((peakRss / 1024 / 1024).toFixed(1)),
        eventLoopP95Ms: Number((eventLoop.percentile(95) / 1e6).toFixed(1)),
        eventLoopMaxMs: Number((eventLoop.max / 1e6).toFixed(1)),
        changeBroadcasts: emittedChanges - changesAtSampleStart,
      });
      sample = null;
    } else if (message?.type === 'shutdown') {
      clearInterval(sampleTimer);
      httpServer.close(async () => {
        await pool.end();
        process.send({ type: 'stopped' }, () => process.exit(0));
      });
    }
  });
}

function waitForMessage(child, predicate, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      child.off('message', onMessage);
      child.off('exit', onExit);
    };
    function onMessage(message) {
      if (!predicate(message)) return;
      cleanup();
      resolve(message);
    }
    function onExit(code, signal) {
      cleanup();
      reject(new Error(`Local test server exited before responding (code=${code}, signal=${signal}).`));
    }
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timed out waiting for the local test server.'));
    }, timeoutMs);
    child.on('message', onMessage);
    child.once('exit', onExit);
  });
}

async function runLoad() {
  const { default: bcrypt } = await import('bcryptjs');
  const { io: connect } = await import('socket.io-client');
  const { Pool } = await import('pg');
  const { pool, initDB } = await import('../db.js');
  const generatorPool = new Pool({ connectionString: databaseUrl, max: 2 });
  const errors = [];
  let errorCount = 0;
  let serverProcess;
  let generatorPoolEnded = false;
  let poolEnded = false;
  let activeSockets = [];

  function recordError(message) {
    errorCount += 1;
    if (errors.length < 10) errors.push(message);
  }

  try {
    await initDB();
    await generatorPool.query(
      `DELETE FROM archive WHERE student->>'lastName' LIKE 'Load-%'`
    );
    await generatorPool.query(`DELETE FROM students WHERE last_name LIKE 'Load-%'`);
    await generatorPool.query(`DELETE FROM users WHERE id LIKE 'load-user-%'`);
    const passwordHash = await bcrypt.hash(loadPassword, 12);
    await generatorPool.query(
      `INSERT INTO users (id, username, full_name, email, password_hash, role_id, is_active, is_super_admin)
       SELECT 'load-user-' || n, 'loaduser' || lpad(n::text, 4, '0'),
              'Load User ' || n, 'loaduser' || n || '@example.invalid',
              $1, 'super_admin', TRUE, TRUE
       FROM generate_series(1, $2) AS n
       ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash,
         role_id = EXCLUDED.role_id, is_active = TRUE, is_super_admin = TRUE`,
      [passwordHash, maxVus]
    );

    serverProcess = fork(scriptPath, ['--server'], {
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    let missingSmtpWarnings = 0;
    let serverErrorLines = 0;
    const serverDiagnostics = [];
    const captureServerOutput = chunk => {
      const output = chunk.toString();
      const warningMarker = '[mailer] SMTP_USER ou SMTP_PASS non configuré';
      missingSmtpWarnings += output.split(warningMarker).length - 1;
      const diagnosticLines = output.split(/\r?\n/).filter(line => line && !line.includes(warningMarker));
      serverErrorLines += diagnosticLines.length;
      if (serverDiagnostics.length < 10) {
        serverDiagnostics.push(...diagnosticLines.slice(0, 10 - serverDiagnostics.length));
      }
    };
    serverProcess.stdout.on('data', captureServerOutput);
    serverProcess.stderr.on('data', captureServerOutput);

    const readyPromise = waitForMessage(serverProcess, message => message.type === 'ready');
    const ready = await readyPromise;
    const baseUrl = `http://127.0.0.1:${ready.port}`;
    const scenarioResults = [];

    async function databaseSnapshot() {
      const { rows } = await generatorPool.query(
        `SELECT numbackends, xact_commit, xact_rollback, blks_hit, blks_read, deadlocks
         FROM pg_stat_database WHERE datname = current_database()`
      );
      return rows[0];
    }

    for (const vus of vuCounts) {
      const sampleId = `vus-${vus}`;
      const samplePromise = waitForMessage(serverProcess, message =>
        message.type === 'sample' && message.id === sampleId,
      900000);
      const beforeDb = await databaseSnapshot();
      serverProcess.send({ type: 'sample:start' });
      const startedAt = performance.now();
      const generatorCpu = process.cpuUsage();
      const scenarioErrorStart = errorCount;
      const scenarioErrorSampleStart = errors.length;
      const durations = {
        login: [],
        socketConnect: [],
        students: [],
        subjects: [],
        classes: [],
        create: [],
        update: [],
        delete: [],
      };
      let receivedChanges = 0;
      let successfulWrites = 0;
      const clients = [];
      activeSockets = clients;
      console.error(`[load] ${vus} VUs: starting login ramp (max 20 concurrent).`);

      async function timed(name, operation) {
        const started = performance.now();
        try {
          return await operation();
        } finally {
          durations[name].push(performance.now() - started);
        }
      }

      async function request(name, path, cookie, options = {}, expected = [200]) {
        return timed(name, async () => {
          const response = await fetch(`${baseUrl}${path}`, {
            ...options,
            headers: {
              ...(cookie ? { Cookie: cookie } : {}),
              ...(options.headers ?? {}),
            },
            signal: AbortSignal.timeout(60000),
          });
          if (!expected.includes(response.status)) {
            recordError(`${name}: HTTP ${response.status}`);
          }
          return response;
        });
      }

      const loginResults = new Array(vus);
      let nextLogin = 0;
      await Promise.all(Array.from({ length: Math.min(20, vus) }, async () => {
        while (nextLogin < vus) {
          const index = nextLogin++;
          try {
            const username = `loaduser${String(index + 1).padStart(4, '0')}`;
            const response = await request('login', '/api/auth/login', null, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ username, password: loadPassword }),
            });
            if (response.status !== 200) {
              loginResults[index] = null;
              continue;
            }
            const cookie = response.headers.get('set-cookie')?.split(';', 1)[0];
            if (!cookie) {
              recordError('login: missing session cookie');
              loginResults[index] = null;
              continue;
            }
            loginResults[index] = { cookie, clientId: `load-client-${index + 1}`, index };
          } catch (error) {
            recordError(`login: ${error.message}`);
            loginResults[index] = null;
          }
        }
      }));
      const loggedIn = loginResults.filter(Boolean);
      console.error(`[load] ${vus} VUs: ${loggedIn.length} authenticated.`);

      console.error(`[load] ${vus} VUs: opening Socket.IO connections.`);
      const socketResults = await Promise.all(loggedIn.map(async session => {
        const started = performance.now();
        const socket = connect(`${baseUrl}/sync`, {
          transports: ['websocket'],
          forceNew: true,
          reconnection: false,
          timeout: 60000,
          extraHeaders: { Cookie: session.cookie },
          auth: { clientId: session.clientId },
        });
        clients.push(socket);
        socket.on('data:changed', () => { receivedChanges += 1; });
        try {
          await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('sync:ready timeout')), 60000);
            socket.once('sync:ready', () => { clearTimeout(timer); resolve(); });
            socket.once('connect_error', error => { clearTimeout(timer); reject(error); });
          });
          durations.socketConnect.push(performance.now() - started);
          return { ...session, socket };
        } catch (error) {
          recordError(`socket: ${error.message}`);
          socket.disconnect();
          return null;
        }
      }));
      const connected = socketResults.filter(Boolean);
      console.error(`[load] ${vus} VUs: ${connected.length} sockets connected.`);

      await Promise.all(connected.map(async session => {
        const reads = [
          ['students', '/api/students/overview?year=2026-2027&school=sully'],
          ['subjects', '/api/subjects?school=sully'],
          ['classes', '/api/class-teachers?school=sully'],
        ];
        await Promise.all(reads.map(async ([name, path]) => {
          try {
            const response = await request(name, path, session.cookie);
            if (!response.ok) await response.arrayBuffer();
          } catch (error) {
            recordError(`${name}: ${error.message}`);
          }
        }));
      }));
      console.error(`[load] ${vus} VUs: read requests completed.`);

      const writers = connected.filter((_, index) => index % 10 === 0);
      await Promise.all(writers.map(async (session, writerIndex) => {
        try {
          const suffix = `${vus}-${session.index + 1}`;
          const createResponse = await request('create', '/api/students', session.cookie, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Client-Id': session.clientId,
            },
            body: JSON.stringify({
              firstName: `Load ${suffix}`,
              lastName: `Load-${suffix}`,
              grade: '6EME',
              school: 'sully',
              schoolYear: '2026-2027',
              parentInfo: {},
            }),
          }, [201]);
          if (createResponse.status !== 201) return;
          const student = await createResponse.json();
          successfulWrites += 1;

          const updateResponse = await request('update', `/api/students/${student.id}`, session.cookie, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'X-Client-Id': session.clientId,
            },
            body: JSON.stringify({ ...student, firstName: `Load modifié ${suffix}` }),
          });
          if (!updateResponse.ok) return;
          const updatedStudent = await updateResponse.json();
          successfulWrites += 1;

          const deleteResponse = await request('delete', `/api/students/${student.id}`, session.cookie, {
            method: 'DELETE',
            headers: {
              'If-Match': String(updatedStudent.version),
              'X-Client-Id': session.clientId,
            },
          }, [204]);
          if (deleteResponse.status === 204) successfulWrites += 1;
        } catch (error) {
          recordError(`write ${writerIndex}: ${error.message}`);
        }
      }));
      console.error(`[load] ${vus} VUs: ${successfulWrites} write operations succeeded; waiting for event fanout.`);

      const expectedEvents = successfulWrites * Math.max(connected.length - 1, 0);
      const eventDeadline = Date.now() + 10000;
      while (receivedChanges < expectedEvents && Date.now() < eventDeadline) {
        await delay(50);
      }
      if (receivedChanges !== expectedEvents) {
        recordError(`sync fanout expected ${expectedEvents}, received ${receivedChanges}`);
      }

      clients.forEach(socket => socket.disconnect());
      activeSockets = [];
      await delay(2000);
      serverProcess.send({ type: 'sample:stop', id: sampleId });
      const sample = await samplePromise;
      console.error(`[load] ${vus} VUs: performance sample collected.`);
      const afterDb = await databaseSnapshot();
      const generatorCpuDelta = process.cpuUsage(generatorCpu);
      const durationSeconds = (performance.now() - startedAt) / 1000;
      const httpRequests = Object.entries(durations)
        .filter(([name]) => name !== 'socketConnect')
        .reduce((total, [, values]) => total + values.length, 0);
      scenarioResults.push({
        vus,
        durationSeconds: Number(durationSeconds.toFixed(2)),
        httpRequests,
        httpRequestsPerSecond: Number((httpRequests / durationSeconds).toFixed(1)),
        loginConcurrency: Math.min(20, vus),
        authenticated: loggedIn.length,
        socketConnections: connected.length,
        readAndWriteLatency: summarizeLatencies(durations),
        successfulWriteRequests: successfulWrites,
        syncEventsExpected: expectedEvents,
        syncEventsReceived: receivedChanges,
        syncBroadcastsEmitted: sample.changeBroadcasts,
        errors: errorCount - scenarioErrorStart,
        errorSamples: errors.slice(scenarioErrorSampleStart),
        loadGeneratorCpuMs: {
          user: Number((generatorCpuDelta.user / 1000).toFixed(1)),
          system: Number((generatorCpuDelta.system / 1000).toFixed(1)),
        },
        server: {
          cpuUserMs: sample.cpuUserMs,
          cpuSystemMs: sample.cpuSystemMs,
          cpuHostPercent: sample.cpuHostPercent,
          peakRssMb: sample.peakRssMb,
          eventLoopP95Ms: sample.eventLoopP95Ms,
          eventLoopMaxMs: sample.eventLoopMaxMs,
        },
        database: {
          backendsAfterScenario: afterDb.numbackends,
          commits: Number(afterDb.xact_commit) - Number(beforeDb.xact_commit),
          rollbacks: Number(afterDb.xact_rollback) - Number(beforeDb.xact_rollback),
          bufferHits: Number(afterDb.blks_hit) - Number(beforeDb.blks_hit),
          bufferReads: Number(afterDb.blks_read) - Number(beforeDb.blks_read),
          deadlocks: Number(afterDb.deadlocks) - Number(beforeDb.deadlocks),
        },
      });
    }

    const serverExit = new Promise((resolve, reject) => {
      serverProcess.once('exit', code => code === 0
        ? resolve()
        : reject(new Error(`Server child exit ${code}.`)));
    });
    serverProcess.send({ type: 'shutdown' });
    await waitForMessage(serverProcess, message => message.type === 'stopped');
    await serverExit;
    serverProcess = null;

    await generatorPool.query(`DELETE FROM archive WHERE student->>'lastName' LIKE 'Load-%'`);
    await generatorPool.query(`DELETE FROM students WHERE last_name LIKE 'Load-%'`);
    await generatorPool.query(`DELETE FROM users WHERE id LIKE 'load-user-%'`);
    await generatorPool.end();
    generatorPoolEnded = true;
    await pool.end();
    poolEnded = true;

    const cpuCount = os.availableParallelism?.() ?? os.cpus().length;
    console.log(JSON.stringify({
      environment: 'loopback-only PostgreSQL test database; no production traffic',
      database: 'sully_isolated_test_load',
      cpuCount,
      scenarios: scenarioResults,
      serverWarnings: {
        missingSmtpConfiguration: missingSmtpWarnings,
        diagnosticLines: serverErrorLines,
        diagnostics: serverDiagnostics,
      },
    }, null, 2));
    if (errorCount > 0) process.exitCode = 1;
  } finally {
    activeSockets.forEach(socket => socket.disconnect());
    if (serverProcess?.connected) {
      const stopped = waitForMessage(serverProcess, message => message.type === 'stopped');
      const serverExit = new Promise((resolve, reject) => {
        serverProcess.once('exit', code => code === 0
          ? resolve()
          : reject(new Error(`Server child exit ${code}.`)));
      });
      serverProcess.send({ type: 'shutdown' });
      await stopped;
      await serverExit;
    }
    if (!generatorPoolEnded) await generatorPool.end();
    if (!poolEnded) await pool.end();
  }
}

if (process.argv.includes('--server')) {
  await runServer();
} else {
  await runLoad();
}
