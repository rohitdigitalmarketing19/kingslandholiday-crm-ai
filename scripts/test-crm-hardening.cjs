const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert/strict');
const { pathToFileURL } = require('url');
const root = path.resolve(__dirname, '..');
(async () => {
    process.env.APP_ORIGIN = 'https://crm.kingslandholiday.com';
    const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'kingsland-hardening-'));
    process.chdir(runtime);
    process.env.DATABASE_PATH = path.join(runtime, 'test.db');
    process.env.BACKUP_PATH = path.join(runtime, 'backups');
    for (const key of ['SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_API_KEY', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_KEY', 'SMTP_USER', 'SMTP_PASS', 'EMAIL_USER', 'EMAIL_PASS'])
        process.env[key] = '';
    const load = file => import(pathToFileURL(path.join(root, file)).href);
    const db = await load('server/db/connection.ts');
    await db.initDb();
    await (await load('server/db/schema.ts')).initializeDatabase();
    for (const [id, role, access, permissions] of [['admin', 'Admin', 'Editor', []], ['view', 'Admin', 'ViewOnly', []], ['sales', 'Sales', 'Editor', ['Leads', 'New Inquiry', 'Payments']], ['ops', 'Operations', 'Editor', ['Operations', 'Payments']]])
        await db.runQuery('INSERT INTO users(id,name,email,password,role,status,access_level,permissions) VALUES(?,?,?,?,?,?,?,?)', [id, 'QA ' + id, id + '@example.test', 'test-passphrase', role, 'Active', access, JSON.stringify(permissions)]);
    const express = (await import('express')).default, app = express();
    app.use((await load('server/middleware/security.ts')).securityHeadersMiddleware);
    app.use(express.json());
    app.use('/api', (await load('server/middleware/auth.ts')).apiAuthorization);
    for (const [route, file] of [['users', 'users'], ['leads', 'leads'], ['leads', 'quotes'], ['ops', 'ops'], ['payments', 'payments'], ['settings', 'settings'], ['hotel-rates', 'hotelRates']])
        app.use('/api/' + route, (await load('server/routes/' + file + '.ts')).default);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const results = [];
    async function request(route, method = 'GET', body, cookie = '', extra = {}) { const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...extra }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: response.status, data: response.headers.get('content-type')?.includes('json') ? await response.json() : null, headers: response.headers }; }
    async function login(id) { const result = await request('/users/login', 'POST', { email: id + '@example.test', password: 'test-passphrase' }); assert.equal(result.status, 200); return result.headers.get('set-cookie').split(';')[0]; }
    async function check(name, run) { try {
        await run();
        results.push({ name, pass: true });
        console.log('PASS ' + name);
    }
    catch (error) {
        results.push({ name, pass: false, error: error.message });
        console.error('FAIL ' + name + ': ' + error.message);
    } }
    try {
        const admin = await login('admin'), view = await login('view'), sales = await login('sales'), ops = await login('ops');
        await check('Login hashes legacy password and never returns it', async () => { assert.ok((await db.queryOne("SELECT password FROM users WHERE id='admin'")).password.startsWith('scrypt$')); assert.equal((await request('/users/me', 'GET', null, admin)).data.password, undefined); });
        await check('Cookie is HttpOnly and SameSite Strict', async () => { const result = await request('/users/login', 'POST', { email: 'admin@example.test', password: 'test-passphrase' }); assert.match(result.headers.get('set-cookie'), /HttpOnly/); assert.match(result.headers.get('set-cookie'), /SameSite=Strict/); });
        await check('Forged identity headers cannot authenticate', async () => { assert.equal((await request('/leads', 'GET', null, '', { 'x-user-id': 'admin', 'x-user-role': 'Admin' })).status, 401); });
        await check('Signed-in identity ignores spoofed user headers', async () => assert.equal((await request('/users/me', 'GET', null, sales, { 'x-user-id': 'admin', 'x-user-role': 'Admin' })).data.id, 'sales'));
        await check('Unauthenticated backup and private settings blocked', async () => { for (const route of ['/settings/backup/download', '/settings', '/users', '/leads', '/ops/customers'])
            assert.equal((await request(route)).status, 401); });
        await check('View-only account cannot mutate', async () => assert.equal((await request('/leads', 'POST', { name: 'Forbidden' }, view)).status, 403));
        await check('Operations account cannot download backups or manage users', async () => { assert.equal((await request('/settings/backup/download', 'GET', null, ops)).status, 403); assert.equal((await request('/users', 'GET', null, ops)).status, 403); });
        await check('Trusted reverse-proxy accepts the public CRM origin', async () => { const result = await request('/leads', 'POST', { id: 'qa-proxy', tripId: 'QA-PROXY', name: '[QA] Proxy Save' }, admin, { Host: 'internal-app:5000', Origin: 'https://crm.kingslandholiday.com', 'X-Forwarded-Host': 'crm.kingslandholiday.com', 'X-Forwarded-Proto': 'https' }); assert.equal(result.status, 201); });
        await check('Spoofed forwarded host cannot allow an attacker origin', async () => assert.equal((await request('/leads', 'POST', { name: 'Forbidden' }, admin, { Host: 'internal-app:5000', Origin: 'https://attacker.example', 'X-Forwarded-Host': 'attacker.example' })).status, 403));
        await check('Cross-site mutation rejected', async () => assert.equal((await request('/leads', 'POST', { name: 'Forbidden' }, admin, { Origin: 'https://attacker.example' })).status, 403));
        await request('/leads', 'POST', { id: 'qa-sec', tripId: 'QA-SEC', name: '[QA] Security Booking', assignedTo: 'admin' }, admin);
        await check('Duplicate Trip ID returns a clear conflict without overwriting', async () => { const result = await request('/leads', 'POST', { name: '[QA] Duplicate', tripId: 'QA-SEC' }, admin); assert.equal(result.status, 409); assert.match(result.data.error, /already exists/); });
        await check('Sales cannot read another agent lead', async () => assert.equal((await request('/leads/qa-sec', 'GET', null, sales)).status, 403));
        await check('Sales list contains only assigned records', async () => assert.equal((await request('/leads', 'GET', null, sales)).data.length, 0));
        await check('New sales leads cannot be assigned to a different agent by payload', async () => { const res = await request('/leads', 'POST', { id: 'qa-sales', name: '[QA] Own', assignedTo: 'admin' }, sales); assert.equal(res.status, 201); assert.equal(res.data.assignedTo, 'sales'); });
        const quote = { id: 'qa-sec-quote', packageTitle: 'QA secure quote', finalSellingPrice: 10000, nights: 2 };
        await request('/leads/qa-sec/quotes', 'POST', quote, admin);
        await check('Conversion requires explicit acceptance even with a saved quote', async () => assert.equal((await request('/leads/qa-sec/status', 'PATCH', { status: 'Closed Won' }, admin)).status, 400));
        await check('EMI creation is blocked for an unconverted lead with a priced quote', async () => {
            const res = await request('/payments/installments', 'POST', {
                leadId: 'QA-SEC',
                installments: [{ title: 'Advance', amount: 10000, due_date: '2026-12-01' }]
            }, admin);
            assert.equal(res.status, 409);
            assert.match(res.data.error, /only be created for converted leads/);
            assert.equal(await db.queryOne("SELECT id FROM payment_installments WHERE lead_id='qa-sec'"), null);
        });
        await check('Explicit acceptance converts and captures immutable total', async () => { assert.equal((await request('/leads/qa-sec/quotes/qa-sec-quote/accept', 'POST', {}, admin)).status, 200); assert.equal((await db.queryOne("SELECT total_paise FROM booking_snapshots WHERE lead_id='qa-sec'")).total_paise, 1000000); });
        await check('Accepted quote supports audited edits before completion and cannot be deleted', async () => { assert.equal((await request('/leads/qa-sec/quotes/qa-sec-quote', 'PUT', { ...quote, packageTitle:'Revised itinerary' }, admin)).status, 200); assert.ok(await db.queryOne("SELECT id FROM workflow_events WHERE parent_id='qa-sec' AND event='Quotation revised'")); assert.ok((await request('/leads/qa-sec/quotes/qa-sec-quote', 'DELETE', null, admin)).status >= 400); });
        await check('Creation payload cannot bypass conversion', async () => assert.equal((await request('/leads', 'POST', { id: 'qa-bypass', name: 'Bad', status: 'Closed Won' }, admin)).status, 400));
        await request('/payments/installments', 'POST', { leadId: 'qa-sec', installments: [{ id: 'qa-sec-1', due_date:'2026-12-01', title: 'Advance', amount: 3000, pay_key: 'qa-sec-key-1' }, { id: 'qa-sec-2', due_date:'2026-12-01', title: 'Balance', amount: 7000, pay_key: 'qa-sec-key-2' }] }, admin);
        await check('Partial receipt retains exact received amount and partial state in both desks', async () => { const res = await request('/payments/confirm', 'POST', { payKey: 'qa-sec-key-1', amount: 100.25, refNumber: 'PART-1' }, admin); assert.equal(res.status, 200); assert.equal(res.data.status, 'Partial'); const cust = (await request('/ops/customers/cust-qa-sec', 'GET', null, admin)).data; assert.equal(cust.receivedAmount, 100.25); assert.equal(cust.installments[0].paidAmount, 100.25); assert.equal(cust.installments[0].status, 'Partial'); });
        await check('Repeated receipt is idempotent and actor is recorded', async () => { await request('/payments/confirm', 'POST', { payKey: 'qa-sec-key-1', amount: 100.25, refNumber: 'PART-1' }, admin); assert.equal((await db.queryOne("SELECT COUNT(*) AS count FROM receipt_events WHERE request_key='qa-sec-1'")).count, 1); assert.equal((await db.queryOne("SELECT actor FROM receipt_events WHERE request_key='qa-sec-1'")).actor, 'admin'); });
        await check('Conflicting use of receipt reference rejected', async () => assert.equal((await request('/payments/confirm', 'POST', { payKey: 'qa-sec-key-1', amount: 200, refNumber: 'PART-1' }, admin)).status, 409));
        await check('Invalid monetary values rejected', async () => { for (const amount of [-1, 0, 1.001, 'NaN'])
            assert.equal((await request('/payments/confirm', 'POST', { payKey: 'qa-sec-key-1', amount }, admin)).status, 400); });
        await check('Received amount cannot be reset', async () => assert.equal((await request('/payments/installments/qa-sec-1/status', 'PATCH', { status: 'Pending' }, admin)).status, 409));
        await check('Schedule cannot invent a paid receipt', async () => { const res = await request('/payments/installments', 'POST', { leadId: 'qa-sec', installments: [{ id: 'qa-invent', due_date:'2026-12-01', title: 'Fake', amount: 1, payment_status: 'Paid', paid_amount: 1 }] }, admin); assert.equal(res.status, 400); assert.equal((await db.queryOne("SELECT paid_amount FROM payment_installments WHERE id='qa-sec-1'")).paid_amount, 100.25); });
        await check('Schedule cannot reprice already received money', async () => assert.equal((await request('/payments/installments', 'POST', { leadId: 'qa-sec', installments: [{ id: 'qa-sec-1', due_date:'2026-12-01', title: 'Changed', amount: 1 }] }, admin)).status, 409));
        await check('Operations payment endpoint enforces customer ownership', async () => assert.equal((await request('/ops/customers/cust-qa-sec/payments', 'POST', { installmentId: 'not-this-booking', amount: 100 }, admin)).status, 403));
        await check('Full advance records only remaining delta', async () => { assert.equal((await request('/payments/confirm', 'POST', { payKey: 'qa-sec-key-1', amount: 3000, refNumber: 'PART-2' }, admin)).status, 200); assert.equal((await db.queryOne("SELECT SUM(amount_paise) AS total FROM receipt_events WHERE request_key='qa-sec-1'")).total, 300000); });
        await check('Old receipt retry after full payment remains idempotent', async () => { assert.equal((await request('/payments/confirm', 'POST', { payKey: 'qa-sec-key-1', amount: 100.25, refNumber: 'PART-1' }, admin)).status, 200); assert.equal((await db.queryOne("SELECT paid_amount FROM payment_installments WHERE id='qa-sec-1'")).paid_amount, 3000); });
        const extra = (await request('/payments/links', 'POST', { leadId: 'qa-sec', packageName: 'QA extra', amount: 7000, customerName: 'QA' }, admin)).data;
        await check('Concurrent confirmations cannot exceed booking total', async () => { const responses = await Promise.all([request('/payments/confirm', 'POST', { payKey: 'qa-sec-key-2', amount: 7000, refNumber: 'RACE-1' }, admin), request('/payments/confirm', 'POST', { payKey: extra.pay_key, amount: 7000, refNumber: 'RACE-2' }, admin)]); assert.equal(responses.filter(r => r.status === 200).length, 1); assert.equal(responses.filter(r => r.status === 409).length, 1); assert.equal((await request('/ops/customers/cust-qa-sec', 'GET', null, admin)).data.receivedAmount, 10000); });
        await check('Booked financial history cannot be deleted or reset', async () => { assert.equal((await request('/leads/qa-sec', 'DELETE', null, admin)).status, 409); assert.ok((await request('/ops/reset', 'POST', {}, admin)).status >= 400); });
        await check('Supplier overpayment is rejected', async () => { assert.ok((await request('/ops/customers/cust-qa-sec', 'PUT', { hotelTotalCost: 100, hotelPaymentAmount: 200 }, admin)).status >= 400); });
        await check('Public customer portal can read only a specific payment capability', async () => { assert.equal((await request('/payments/links/' + extra.pay_key)).status, 200); assert.equal((await request('/payments/links')).status, 401); assert.equal((await request('/payments/confirm', 'POST', { payKey: extra.pay_key, amount: 7000 })).status, 401); });
        await check('Gateway secrets never appear in public settings', async () => { await db.runQuery("INSERT INTO payment_settings(key_id,key_secret) VALUES('public-test-key','synthetic-secret')"); const res = await request('/payments/settings'); assert.equal(res.status, 200); assert.equal(res.data.key_secret, undefined); assert.ok(!JSON.stringify(res.data).includes('synthetic-secret')); });
        await check('Blank profile password preserves stored hash', async () => { const before = (await db.queryOne("SELECT password FROM users WHERE id='sales'")).password; assert.equal((await request('/users/sales', 'PUT', { password: '', name: 'QA Sales Updated' }, admin)).status, 200); assert.equal((await db.queryOne("SELECT password FROM users WHERE id='sales'")).password, before); });
        await check('Deactivated user session stops working immediately', async () => { await db.runQuery("UPDATE users SET status='Inactive' WHERE id='ops'"); assert.equal((await request('/ops/customers', 'GET', null, ops)).status, 401); });
        await check('Logout revokes server session', async () => { const session = await login('admin'); assert.equal((await request('/users/logout', 'POST', {}, session)).status, 200); assert.equal((await request('/users/me', 'GET', null, session)).status, 401); });
        await check('Lead save shows server error and sends same-origin session credentials', async () => { const api = await load('services/apiService.ts'); const original = global.fetch; let options; global.fetch = async (_url, opts) => { options = opts; return new Response(JSON.stringify({ error: 'Configure APP_ORIGIN for this domain.', code: 'ORIGIN_NOT_ALLOWED' }), { status: 403 }); }; try {
            await assert.rejects(async () => await api.createLead({ name: 'QA' }), error => error.status === 403 && error.code === 'ORIGIN_NOT_ALLOWED' && error.message.includes('APP_ORIGIN'));
            assert.equal(options.credentials, 'same-origin');
        }
        finally {
            global.fetch = original;
        } });
        await check('Expired lead-save session requests sign-in instead of blaming network', async () => { const api = await load('services/apiService.ts'); const original = global.fetch; global.fetch = async () => new Response(JSON.stringify({ error: 'Please sign in.' }), { status: 401 }); try {
            await assert.rejects(async () => await api.createLead({ name: 'QA' }), error => error.status === 401 && error.message.includes('Sign in again'));
        }
        finally {
            global.fetch = original;
        } });
        await check('Frontend refuses local success after API rejection', async () => { const api = await load('operations-team-portal/src/services/api.ts'); const fetchOriginal = global.fetch; global.fetch = async () => new Response(JSON.stringify({ error: 'Rejected' }), { status: 403 }); try {
            await assert.rejects(async () => await api.createOpsCustomer({ name: 'Must not save' }));
            await assert.rejects(async () => await api.updateOpsCustomer('qa', {}));
            await assert.rejects(async () => await api.recordOpsPayment('qa', 'qa', {}));
        }
        finally {
            global.fetch = fetchOriginal;
        } });
        await check('Login returns generic error for unknown email and wrong password', async () => {
            const unknown = await request('/users/login', 'POST', { email: 'nobody@example.test', password: 'wrong' });
            const wrongPw = await request('/users/login', 'POST', { email: 'admin@example.test', password: 'wrong' });
            assert.equal(unknown.status, 401);
            assert.equal(wrongPw.status, 401);
            assert.equal(unknown.data.error, wrongPw.data.error);
        });
        await check('Security headers and HSTS over HTTPS are present', async () => {
            const res = await request('/users/me', 'GET', null, admin, { 'X-Forwarded-Proto': 'https' });
            assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
            assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
            assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
            assert.match(res.headers.get('content-security-policy') || '', /default-src 'self'/);
            assert.match(res.headers.get('strict-transport-security') || '', /max-age=/);
        });
        await check('Deleting a user revokes their active sessions', async () => {
            const created = await request('/users', 'POST', { name: 'Temp User', email: 'tempuser@example.test', password: 'test-passphrase' }, admin);
            assert.equal(created.status, 201);
            const tempCookie = await login('tempuser');
            assert.equal((await request('/users/me', 'GET', null, tempCookie)).status, 200);
            assert.equal((await request('/users/' + created.data.id, 'DELETE', null, admin)).status, 200);
            assert.equal((await request('/users/me', 'GET', null, tempCookie)).status, 401);
        });
        await check('Login endpoint is rate limited after repeated failures', async () => {
            let lastStatus = 0;
            for (let i = 0; i < 12; i++) {
                lastStatus = (await request('/users/login', 'POST', { email: 'ratelimit@example.test', password: 'wrong' })).status;
                if (lastStatus === 429) break;
            }
            assert.equal(lastStatus, 429);
        });
        await check('Export utility neutralizes spreadsheet formula injection', async () => {
            const src = fs.readFileSync(path.join(root, 'utils', 'accountsExport.ts'), 'utf8');
            assert.ok(src.includes('neutralizeFormulaCell'));
            assert.ok(src.includes('/^[=+\\-@\\t\\r]/'));
        });
    }
    finally {
        server.close();
    }
    const out = path.join(root, 'tmp', 'crm-health', 'hardening-results.json');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(results, null, 2));
    const failed = results.filter(r => !r.pass);
    console.log(`HARDENING: ${results.length - failed.length} passed, ${failed.length} failed.`);
    if (failed.length)
        process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
