import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
const home = await readFile(new URL('../src/Homepage.jsx', import.meta.url), 'utf8');
const styles = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
const homepageStyles = await readFile(new URL('../src/homepage.css', import.meta.url), 'utf8');

test('authenticated navigation keeps Directory and Templates in the dashboard shell', () => {
  assert.match(app, /path="\/directory" element=\{user\?<Dashboard[^>]*initialView="directory"\/>:<DirectoryPage user=\{null\}\/>\}/);
  assert.match(app, /path="\/templates" element=\{user\?<Dashboard[^>]*initialView="templates"\/>:<GalleryPage user=\{null\}\/>\}/);
  const dashboard = app.slice(app.indexOf('function Dashboard'), app.indexOf('function CardsGrid'));
  for (const label of ["['overview','Dashboard'", "['cards','My cards'", "['templates','Templates'", "['directory','Directory'", "['connections','Saved connections'", "['inquiries','Inquiries'", "['settings','Account settings'"]) assert.ok(dashboard.includes(label), label);
  assert.match(dashboard, /<LanguageSelector\/>/);
});

test('card editor separates internal card name and implements explicit save and leave actions', () => {
  const editor = app.slice(app.indexOf('function EditorPage'), app.indexOf('function ConnectionAction'));
  for (const required of ['cardName:card.cardName', 'label="Card Name"', 'Save Card', 'Save as Draft', 'Unsaved changes', 'Cancel', 'Apply this template design?']) assert.ok(editor.includes(required), required);
  assert.match(editor, /\/save-draft/);
  assert.match(editor, /\/save'/);
  assert.ok(!/properties-save[^<]*<Icon name="check"/.test(editor));
});

test('My Cards separates drafts from saved cards by lifecycle status and uses the internal name', async () => {
  const dashboard = app.slice(app.indexOf('function Dashboard'), app.indexOf('function CardsGrid'));
  const cards = app.slice(app.indexOf('function CardsGrid'), app.indexOf('function EmptyState'));
  assert.match(cards, /partitionCards\(cards\)/);
  assert.match(cards, /Saved Cards/);
  assert.match(cards, /<h2>Drafts<\/h2>/);
  assert.match(cards, /className="card-count-label">\{saved\.length\}/);
  assert.match(cards, /className="card-count-label">\{drafts\.length\}/);
  assert.match(cards, /typeof card\.cardName==='string'.*'My Business Card'/);
  assert.match(cards, /Delete Card<\/button>/);
  assert.match(cards, /button-publish/);
  assert.match(styles, /\.dashboard-cards\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\);grid-auto-rows:370px/);
  assert.match(styles, /@media\(max-width:720px\)\{\.dashboard-cards\{grid-template-columns:minmax\(0,1fr\);grid-auto-rows:370px/);
  assert.match(styles, /\.dashboard-card\{height:370px\}/);
  assert.match(styles, /\.dashboard-card-actions\{margin-top:9px;padding-top:0\}/);
  assert.match(styles, /\.dashboard-card-actions \.button-publish \{ border:1px solid #cf624a; background:#e26d52; color:#fff/);
  assert.match(app, /<CardsGrid cards=\{cards\} publishBusy=\{publishBusy\}/);
  assert.match(dashboard, /routeLocation\.state\?\.dashboardView\|\|initialView/);
  assert.match(dashboard, /PUBLISHED CARDS/);
  assert.match(dashboard, /DRAFT CARDS/);
  assert.match(dashboard, /SAVED CARDS/);
  assert.match(dashboard, /Other profiles you saved/);
  assert.match(dashboard, /cardsLoadError\?<div className="empty-state" role="alert"/);
});

test('Directory has a true no-profiles state and no irrelevant card-management actions', () => {
  const directory = app.slice(app.indexOf('function DirectoryPage'), app.indexOf('function PublicPage'));
  assert.match(directory, /No public profiles yet/);
  assert.match(directory, /No public profiles match these filters/);
  assert.ok(!directory.includes("hasUnlistedCard"));
  assert.ok(!directory.includes('Manage my card'));
  assert.ok(!directory.includes('Explore templates'));
  assert.match(directory, /'Find people'}<\/button>/);
});

test('homepage defines its feature collection and exposes Directory early in navigation', () => {
  assert.match(home, /const features\s*=/);
  assert.match(home, /features\.map\(/);
  assert.match(home, /<a href="\#directory">Directory<\/a>/);
  assert.ok(home.indexOf('id="directory"') < home.indexOf('id="templates"'));
  assert.match(home, /href="#directory"/);
});

test('homepage community preview only opens a profile from its explicit arrow and requires sign-in for guests', () => {
  const community = home.slice(home.indexOf('id="directory"'), home.indexOf('id="templates"'));
  assert.match(community, /<div className="community-person-link">[\s\S]*<Link className="community-arrow"[^>]*to=\{user\?[^}]*\/login\?returnTo=/);
  assert.doesNotMatch(community, /<Link className="community-person-link"/);
  assert.match(home, /navigate\('\/login\?returnTo='\+encodeURIComponent\(cardSaveReturnPath\(card\.slug\)\)\)/);
  assert.match(home, /api=\{api\} navigate=\{navigate\}/);
});

test('saved connection actions route to the authenticated Connections view after save and from its empty state', () => {
  const dashboard = app.slice(app.indexOf('function Dashboard'), app.indexOf('function CardsGrid'));
  const publicPage = app.slice(app.indexOf('function PublicPage'), app.indexOf('function InquiryForm'));
  const panel = app.slice(app.indexOf('function SavedConnectionsPanel'), app.indexOf('function CardsGrid'));
  assert.match(publicPage, /savedResult\?\.id&&<Link[^>]*to=\{savedConnectionPath\(savedResult\.id\)\}>Open Saved Connections/);
  assert.match(publicPage, /SR\(\{id:result\.savedConnectionId,alreadySaved:result\.alreadySaved\}\)/);
  assert.match(panel, /to="\/directory">Browse the directory/);
  assert.match(dashboard, /routeLocation\.state\?\.dashboardView\|\|initialView/);
  assert.match(app, /function savedConnectionPath|savedConnectionPath\(savedResult\.id\)/);
});

test('Templates and Directory headings use reduced top spacing within their existing containers', () => {
  assert.match(styles, /\.gallery-page \.gallery-heading\{padding-top:16px\}/);
  assert.match(styles, /\.directory-page \.directory-intro\{padding-top:18px\}/);
});

test('saved categories use a popup and Favorites shares the category filter control', () => {
  const panel = app.slice(app.indexOf('function SavedConnectionsPanel'), app.indexOf('function CardsGrid'));
  assert.match(panel, /categoryDialog&&/);
  assert.ok(panel.includes('className="button button-small add-category-button"'));
  assert.match(panel, /value="favorites">Favorites/);
  assert.ok(!panel.includes('checked={favorites}'));
  assert.ok(panel.includes("category==='favorites'?x.isFavorite"));
  assert.match(panel, /saved-category-name.*aria-pressed=\{category===item\.id\}/);
  assert.match(panel, /const selectedCategory=categories\.find/);
  assert.match(panel, /saved-note-preview/);
  assert.match(panel, /rows="2" maxLength="500"/);
  assert.match(panel, /className="saved-category-item"/);
});

test('public card navigation reflects its source and public card fields come from the saved profile', () => {
  const publicPage = app.slice(app.indexOf('function PublicPage'), app.indexOf('function InquiryForm'));
  const cards = app.slice(app.indexOf('function CardsGrid'), app.indexOf('function EmptyState'));
  assert.match(cards, /state=\{\{cardSource:'my-cards'\}\}>View live/);
  assert.match(publicPage, /cardSource==='my-cards'\?'\/profile':'\/directory'/);
  assert.match(publicPage, /Back to My Cards/);
  assert.match(publicPage, /Back to Directory/);
  assert.match(publicPage, /profile\.bio/);
  assert.match(publicPage, /profile\.bookingUrl|card\.bookingUrl/);
  assert.match(publicPage, /profile\.location/);
  assert.match(publicPage, /profile\.links/);
  assert.match(publicPage, /companyLogo=\{card\.companyLogo\}/);
  assert.match(app, /\/company-logo/);
  assert.doesNotMatch(app.slice(app.indexOf('function CardFace'), app.indexOf('function GalleryPage')), /item\.id==='gridline'\?'EC'/);
});

test('password change deliberately ends the invalidated session and notifies before login', () => {
  const dashboard = app.slice(app.indexOf('function Dashboard'), app.indexOf('function CardsGrid'));
  const auth = app.slice(app.indexOf('function AuthPage'), app.indexOf('function ForgotPage'));
  assert.match(dashboard, /passwordChange\)\{await logout\(\);navigate\('\/login\?passwordChanged=1'\)/);
  assert.match(auth, /passwordChanged=searchParams\.get\('passwordChanged'\)==='1'/);
  assert.match(auth, /Password changed successfully\. Please log in again\./);
  assert.match(dashboard, /New passwords do not match/);
});

test('editor toolbar keeps undo, redo and language only before lifecycle save controls', () => {
  const editor = app.slice(app.indexOf('function EditorPage'), app.indexOf('function ConnectionAction'));
  const toolbar = editor.slice(editor.indexOf('className="editor-history"'), editor.indexOf('</header>'));
  assert.match(toolbar, /title="Undo"/);
  assert.match(toolbar, /title="Redo"/);
  assert.match(toolbar, /<LanguageSelector\/>/);
  assert.doesNotMatch(toolbar, /> Preview<\/button>/);
  assert.match(toolbar, /save-draft-action/);
  assert.match(editor, /canvas-open-preview/);
  assert.match(editor, />Back to Dashboard<\/button>/);
  assert.doesNotMatch(editor, />Discard Changes<\/button>/);
});

test('card deletion requires a themed dashboard confirmation before calling the owned delete API', () => {
  const dashboard = app.slice(app.indexOf('function Dashboard'), app.indexOf('function SavedConnectionsPanel'));
  assert.match(dashboard, /deleteTarget&&/);
  assert.match(app, /function ConfirmDialog\([\s\S]*role="alertdialog"/);
  assert.match(dashboard, /onConfirm=\{confirmRemove\}/);
  assert.match(dashboard, /api\('\/cards\/'\+deleteTarget\._id,\{method:'DELETE'\}\)/);
  assert.doesNotMatch(dashboard, /window\.confirm\([^)]*Delete this card/);
});

test('global toast notifications are fixed, expire, and clear on navigation', async () => {
  const notifications = await readFile(new URL('../src/notifications.jsx', import.meta.url), 'utf8');
  const styles = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(app, /<NotificationProvider>/);
  assert.match(app, /function Status\([\s\S]*return null/);
  assert.match(notifications, /useEffect\(\(\) => \{\s*if \(previousPath\.current !== pathname\) clear\(\)/);
  assert.match(notifications, /type === 'error' \? 6500 : 3800/);
  assert.match(notifications, /setToasts\(current => \[\.\.\.current, \{ id, type, message: text \}\]\.slice\(-4\)\)/);
  assert.match(styles, /\.toast-viewport\{position:fixed/);
  assert.doesNotMatch(app, /window\.confirm\(/);
  assert.match(app, /clearToasts\(\);E\(''\);U\(''\);V\(id\)/);
});

test('password visibility toggle is shared by login and signup', () => {
  assert.match(app, /function PasswordToggle\(/);
  const auth = app.slice(app.indexOf('function AuthPage'), app.indexOf('function ForgotPage'));
  assert.match(auth, /<PasswordToggle visible=\{showPassword\} onToggle=\{\(\)=>SP\(value=>!value\)\}/);
});

test('Saved Connections category delete uses themed confirmation and preserves uncategorized connections', () => {
  const dashboard = app.slice(app.indexOf('function Dashboard'), app.indexOf('function SavedConnectionsPanel'));
  assert.match(dashboard, /confirmDeleteCategory/);
  assert.match(dashboard, /Category deleted\. Saved connections were kept\./);
  assert.match(dashboard, /method:'DELETE'/);
  assert.match(dashboard, /onConfirm=\{confirmDeleteCategory\}/);
});

test('publishing uses the existing card endpoint, validates required profile fields, and guides incomplete cards to the editor', () => {
  const dashboard = app.slice(app.indexOf('function Dashboard'), app.indexOf('function SavedConnectionsPanel'));
  const editor = app.slice(app.indexOf('function EditorPage'), app.indexOf('function ConnectionAction'));
  assert.match(dashboard, /\/cards\/\x27\+card\._id\+\x27\/publish/);
  assert.doesNotMatch(dashboard, /navigate\('\/editor\/.*publish=required/);
  assert.match(dashboard, /catch\(e\)\{U\(''\);E\(e\.message\)\}finally\{PB\(null\)\}/);
  assert.match(editor, /card\.profile\?\.name\?\.trim\(\)\|\|!card\.profile\?\.title\?\.trim\(\)/);
  assert.match(editor, /Add your name and professional title before publishing/);
  assert.ok(editor.includes("+'/publish',{method:'POST'}"));
});

test('homepage Monogram preview fits its card canvas without changing the first two showcase designs', () => {
  const showcase = home.slice(home.indexOf('const showcaseTemplates'), home.indexOf('function MiniCard'));
  assert.match(showcase, /\['afterhours','gridline','monogram'\]/);
  assert.match(homepageStyles, /\.showcase-card-link \.card-monogram \{ position:relative; width:100%; min-width:0; aspect-ratio:1\.78; overflow:hidden/);
  assert.match(homepageStyles, /\.card-monogram \.bc-copy \{ box-sizing:border-box; width:69%; height:100%;/);
  assert.match(homepageStyles, /\.card-monogram \.bc-copy strong \{ max-width:100%; margin:3px 0 0; font-size:14px; line-height:1\.12; overflow-wrap:anywhere/);
  assert.doesNotMatch(homepageStyles, /\.showcase-card-link \.business-card\s*\{[^}]*overflow:\s*hidden/);
});

test('authenticated root route waits for validated session and opens dashboard, while invalid sessions remain public', () => {
  assert.match(app, /api\('\/auth\/me'\)\.then\(d=>setUser\(d\.user\)\)\.catch\(\(\)=>\{\}\)\.finally\(\(\)=>setLoading\(false\)\)/);
  assert.match(app, /\{loading\?<div className="app-loading"/);
  assert.match(app, /<Route path="\/" element=\{user\?<Navigate to="\/profile" replace\/>:<Homepage user=\{null\} api=\{api\}\/>\}/);
  assert.match(app, /<Route path="\/login" element=\{user\?<Navigate to="\/profile" replace\/>:/);
  assert.match(app, /<Route path="\/signup" element=\{user\?<Navigate to="\/profile" replace\/>:/);
});

test('public cards return to their source and preserve in-app directory filters', () => {
  const publicPage = app.slice(app.indexOf('function PublicPage'), app.indexOf('function InquiryForm'));
  const directory = app.slice(app.indexOf('function DirectoryPage'), app.indexOf('function PublicPage'));
  assert.match(publicPage, /cardSource==='my-cards'\?'\/profile':'\/directory'/);
  assert.match(publicPage, /Back to My Cards/);
  assert.match(publicPage, /Back to Directory/);
  assert.doesNotMatch(publicPage, /<AppHeader/);
  assert.match(directory, /state=\{\{directoryFilters:\{query,location,company\}\}\}/);
  assert.match(directory, /routerLocation\.state\?\.directoryFilters\?\.query/);
  assert.match(styles, /\.public-card-nav \{/);
});

test('inquiry form guards repeated submissions and reports success only after backend confirmation', () => {
  const form = app.slice(app.indexOf('function InquiryForm'), app.indexOf('function InquiryInbox'));
  assert.match(form, /submitting=React\.useRef\(false\)/);
  assert.match(form, /if\(submitting\.current\)return/);
  assert.match(form, /result\?\.ok!==true/);
  assert.match(form, /formNode\.reset\(\);S\(true\)/);
  const inbox = app.slice(app.indexOf('function InquiryInbox'), app.indexOf('function downloadPng'));
  assert.match(inbox, /item\.card\.profileName/);
  assert.match(inbox, /item\.message/);
  assert.match(inbox, /No inquiries yet/);
});
