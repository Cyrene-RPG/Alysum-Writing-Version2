import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');

test('public directory, private owner reads, and owner-only updates', async () => {
    const db = new PGlite();
    try {
        await db.exec(`
            CREATE ROLE anon;
            CREATE ROLE authenticated;
            CREATE SCHEMA auth;
            CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
                SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
            $$;
            GRANT USAGE ON SCHEMA auth TO authenticated;
            CREATE TABLE public.users (id uuid PRIMARY KEY, username text, email text, beta_read_notes_by_book jsonb);
            ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
            CREATE POLICY users_select_public ON public.users FOR SELECT USING (true);
            CREATE POLICY users_update_own ON public.users FOR UPDATE TO authenticated USING (auth.uid() = id);
            GRANT SELECT ON public.users TO anon, authenticated;
            GRANT SELECT (email) ON public.users TO PUBLIC;
            GRANT UPDATE ON public.users TO authenticated;
            INSERT INTO public.users VALUES
                ('00000000-0000-0000-0000-000000000001','writer','writer@example.test','{}'),
                ('00000000-0000-0000-0000-000000000002','reader','reader@example.test','{}');
        `);
        for (const file of ['profile-privacy-01-owner-access.sql', 'profile-privacy-02-public-fields.sql']) {
            const sql = await readFile(new URL('../../../supabase/live-site/' + file, import.meta.url), 'utf8');
            await db.exec(sql);
            await db.exec(sql);
        }
        await db.exec('ALTER TABLE public.users ADD COLUMN future_private_field text');
        for (const role of ['anon', 'authenticated']) {
            await db.exec('SET ROLE ' + role);
            assert.equal((await db.query('SELECT id, username FROM public.users')).rows.length, 2);
            for (const column of ['email', 'beta_read_notes_by_book', 'future_private_field', '*']) {
                await assert.rejects(db.query('SELECT ' + column + ' FROM public.users'), { code: '42501' });
            }
            await db.exec('RESET ROLE');
        }
        await db.exec('SET ROLE anon');
        await assert.rejects(db.query('SELECT * FROM public.my_profile()'), { code: '42501' });
        await db.exec("RESET ROLE; SET ROLE authenticated; SET request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001'");
        assert.deepEqual((await db.query('SELECT email FROM public.my_profile()')).rows, [{email: 'writer@example.test'}]);
        assert.equal((await db.query("UPDATE public.users SET beta_read_notes_by_book = '{}' WHERE username = 'reader' RETURNING id")).rows.length, 0);
        assert.equal((await db.query("UPDATE public.users SET beta_read_notes_by_book = '{}' WHERE username = 'writer' RETURNING id")).rows.length, 1);
    } finally {
        await db.close();
    }
});
