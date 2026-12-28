// Before publishing: does this release tell players what is new? Compares the branch, saved or not, with what is live (origin/main).
// Start: node tools/check-update.cjs
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
const base = git('merge-base', 'origin/main', 'HEAD')[0], files = [...new Set([...git('diff', '--name-only', base), ...git('ls-files', '--others', '--exclude-standard')])].filter(f => !/^(tools|\.claude|\.github)\/|\.md$/.test(f));
const added = new Set([...git('diff', '--name-only', '--diff-filter=A', base), ...git('ls-files', '--others', '--exclude-standard')]), told = files.filter(f => added.has(f) && f.startsWith('supabase/migrations/') && /^select public\.ship_update\(/m.test(fs.readFileSync(path.join(root, f), 'utf8')));
if (files.length && !told.length) { console.error('This release has no entry for the Updates page. Add a migration that calls public.ship_update (see CLAUDE.md).\nChanged: ' + files.slice(0, 12).join(', ')); process.exit(1); }
console.log(files.length ? 'Updates page: told in ' + told.join(', ') : 'Nothing players would notice has changed.');
