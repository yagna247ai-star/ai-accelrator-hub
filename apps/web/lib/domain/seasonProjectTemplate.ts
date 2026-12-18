/**
 * SLN "one real project" season (docs/HACKATHON_SEASON_PROJECT_SPEC.md §2.4, §2.5). Week 0 finds the participant's niche
 * and client; Levels 1–6 build one running project for that client, the Client Insight Kit, one block per Level.
 * Every activity is written as a session post: Where you are → stages of steps you do → Action items → Next up.
 * {{key}} is filled with the participant's own values (set in Week 0).
 * Thinking stages (§2.6, seasonProjectDesign.ts): each build activity starts by thinking the block through and ends by explaining it.
 */
import type { SeasonPathInput } from './seasonPathCore';
import type { TemplateTask } from './seasonPathTemplates';
import { THINK_W0, THINK_W1, THINK_W2, THINK_W3, THINK_W4, THINK_W5, THINK_W6 } from './seasonProjectDesign';

type Step = Record<string, unknown> & { kind: string; title: string };
const read = (title: string, body: string, extra: Partial<Step> = {}): Step => ({ kind: 'read', title, body, ...extra });
const doit = (title: string, instructions: string[], link?: { label: string; url: string }, extra: Partial<Step> = {}): Step => ({ kind: 'do', title, instructions, ...(link ? { link } : {}), ...extra });
const prompt = (title: string, body: string, text: string, extra: Partial<Step> = {}): Step => ({ kind: 'prompt', title, body, prompt: text, ...extra });
const check = (title: string, items: string[], extra: Partial<Step> = {}): Step => ({ kind: 'check', title, items, ...extra });
const proof = (title: string, body: string, checklist: string[], o: { kind?: 'link' | 'text'; hosts?: string[]; minChars?: number; example?: string; takeaway?: string } = {}): Step => ({
  kind: 'proof', title, body, checklist, proofKind: o.kind ?? 'link', hosts: o.hosts ?? [], minChars: o.minChars ?? 20, ...(o.example ? { example: o.example } : {}), ...(o.takeaway ? { takeaway: o.takeaway } : {}),
});
const task = (title: string, youGet: string) => ({
  key: 'build-task', title, kind: 'task' as const, minutes: 90, points: 0,
  whatYouDo: 'Put this Level\'s block together and submit it for review. A reviewer checks it; fix and resubmit if asked.',
  youGet, youLeaveWith: [youGet], stages: [],
});

const LEVELS = [
  // ── Week 0 ────────────────────────────────────────────────────────────────────────────────────────────────
  {
    week: 0,
    title: 'Find your niche and pick your project',
    subtitle: 'Answer a few questions about you, get a niche that fits you, check it is real, and set up your tools. Everything after this builds on it.',
    words: [
      { term: 'Niche', meaning: 'one kind of client with one problem, like "clinics in Pune that lose patients to no-shows".' },
      { term: 'KPI', meaning: 'the one number the client watches to know if things are going well.' },
      { term: 'Proof', meaning: 'something anyone can open and check: a link, a result, a screenshot.' },
    ],
    getReady: [
      { item: 'A Google account', why: 'Sheets, Colab and Looker Studio all sign in with it.' },
      { item: 'A GitHub account', why: 'Your project and your portfolio live there.' },
      { item: '30 quiet minutes', why: 'The niche questions work best when you answer honestly, not quickly.' },
    ],
    classHours: 2,
    agenda: [
      { title: 'How the season works: one project, six blocks', minutes: 20 },
      { title: 'Find your niche, live', minutes: 50 },
      { title: 'Set up the toolkit together', minutes: 40 },
      { title: 'Questions', minutes: 10 },
    ],
    activities: [
      {
        key: 'find-niche', title: 'Find your data niche', kind: 'steps', minutes: 35, points: 30,
        purpose: 'Turn what you already know into a niche a business would pay for, and the project you will build for it this season.',
        whereYouAre: 'This is the start. You do not need to know data analytics yet. You need to know yourself: your work, your city, the people you can reach.',
        youLeaveWith: ['Your niche in one line', 'Your ideal client and their problem', 'Your project for the season', 'A starting price'],
        nextUp: 'Set up your toolkit, so you can open your client\'s data in Level 1.',
        flow: [
          { name: 'Answer', steps: [
            read('One project, six blocks', 'This season you build one real project for one kind of client. Each Level adds one block: first answers, clean data, an automatic report, a live dashboard, an AI assistant, and a demo. The better your niche, the more real every block feels.', { takeaway: 'A narrow niche beats a big one: "clinics in Pune" is easier to sell to than "healthcare".' }),
            { kind: 'ask', title: 'Tell us about you', body: 'Short, honest answers. There are no wrong ones.', fields: [
              { key: 'work', label: 'What work do you do now (or did last)?', placeholder: 'e.g. accounts executive at a distributor' },
              { key: 'years', label: 'How many years of work experience do you have?', kind: 'choice', options: ['Student', 'Under 2', '2 to 5', '5 to 10', 'More than 10'] },
              { key: 'industry', label: 'Which kind of business do you understand best?', placeholder: 'e.g. pharmacies, coaching centres, textile shops' },
              { key: 'city', label: 'Which city or area do you live or sell in?' },
              { key: 'reach', label: 'Who could you reach with one phone call?', kind: 'long', placeholder: 'e.g. my uncle runs 3 medical shops; a friend manages a gym' },
              { key: 'problems', label: 'What problems have you seen these businesses struggle with?', kind: 'long', placeholder: 'e.g. they do not know which products are slow; stock runs out' },
              { key: 'tools', label: 'Which tools are you comfortable with?', placeholder: 'e.g. Excel, Tally, WhatsApp, a bit of SQL' },
              { key: 'goal', label: 'What do you want from this season?', kind: 'choice', options: ['My first paying client', 'A better job in data', 'Grow my own business'] },
            ] },
          ] },
          { name: 'Your niche', steps: [
            { kind: 'generate', title: 'See your niche', body: 'The AI reads your answers and suggests a niche that fits you. Change any line you do not like, or type your own.\n\nA good niche is a micro-niche: one kind of small business, in one area, with one number to improve. For example:\n- Repeat-visit reports for 2-chair dental clinics in Kukatpally, Hyderabad (number: repeat visits per month)\n- Slow-stock alerts for medical shops in Vijayawada (number: expired stock in rupees)\n- Fee-collection dashboards for coaching centres in Ameerpet (number: fees overdue)\n- Daily sales and wastage reports for bakeries in Koramangala, Bengaluru (number: wastage per day)\n- Booking no-show tracking for salons in Anna Nagar, Chennai (number: no-shows per week)\n\n"Healthcare analytics" is too wide. "Dental clinics in Kukatpally" is a niche you can phone tomorrow.', instruction: 'Suggest one narrow data analytics niche for this person in India: one kind of small business in their city, one data problem they have, and why this person is the right one to solve it (use their work, industry and reach). The solution is a small data project the person can build in six weeks with Google Sheets, SQL, Python, Looker Studio and AI. The price is a first-project price in rupees, fair for a small business.', outputs: [
              { key: 'niche', label: 'Your niche in one line' },
              { key: 'client', label: 'Your ideal client' },
              { key: 'problem', label: 'Their problem', long: true },
              { key: 'why_you', label: 'Why you', long: true },
              { key: 'solution', label: 'Your data solution', long: true },
              { key: 'kpi', label: 'The one number they care about' },
              { key: 'dataset', label: 'The data they already have', long: true },
              { key: 'price', label: 'Your first-project price' },
            ], takeaway: 'You can change your niche any time this week. After Week 0 it stays, so every block adds up.' },
          ] },
          { name: 'Is it real?', steps: [
            prompt('Check the problem with AI', 'Ask an AI to argue against your niche. A niche that survives questions is a niche you can sell.', 'I want to offer this data service in India: {{niche}}.\nMy client: {{client}}. Their problem: {{problem}}.\nAct as a sceptical owner of this kind of business in {{city}}. Ask me the 5 hardest questions you would ask before paying {{price}} for it. Then tell me which question I must answer first.'),
            proof('Show that this problem is real', 'Find three public pages that show businesses like {{client}} have this problem or pay to fix it: a job post, a news story, a forum thread, a tool they buy, a review. Paste the three links, one per line, with one line on what each shows.', ['Three different links, each starting with https://', 'Each link has one line saying what it shows', 'The links are about {{client}} or businesses like them, not a general article on data'], { kind: 'text', minChars: 120, example: 'https://… — a Pune clinic hiring a "front desk + reports" person, so someone does reports by hand today.', takeaway: 'Real demand leaves traces. If you cannot find three, make the niche narrower or change it.' }),
          ] },
          { name: 'Your project', steps: [
            read('Your project: the Client Insight Kit', 'For {{client}} you will build: (1) first answers from their data with SQL, (2) a clean dataset with Python, (3) a weekly report that writes itself, (4) a live dashboard with {{kpi}} on top, (5) an AI assistant that answers questions about the data, and (6) a demo and a one-page offer at {{price}}.', { takeaway: 'Every Level ends with something you can show a client. By Level 6 you have a kit, not a certificate.' }),
          ] },
        ],
      },
      {
        key: 'toolkit', title: 'Set up your data toolkit', kind: 'steps', minutes: 30, points: 20,
        purpose: 'Open every tool once now, so nothing blocks you later.',
        whereYouAre: 'You have your niche. Now set up the five free tools your project uses.',
        youLeaveWith: ['Google Sheets, Colab and Looker Studio ready', 'A GitHub repository for your project'],
        nextUp: 'Talk to AI like a data analyst, using your own niche.',
        flow: [
          { name: 'Have this ready', steps: [
            check('Accounts you need', ['I can sign in to my Google account', 'I have a GitHub account (or I will create one in the next step)', 'I am on a laptop, not a phone, for the setup']),
          ] },
          { name: 'Set up', steps: [
            doit('Open Google Sheets', ['Open the link and sign in.', 'Create a blank spreadsheet.', 'Name it "{{niche}} – data".'], { label: 'Open Google Sheets', url: 'https://sheets.new' }),
            doit('Open Google Colab', ['Open the link and sign in with the same Google account.', 'Create a new notebook.', 'In the first cell type print("hello {{city}}") and press Shift + Enter.'], { label: 'Open Colab', url: 'https://colab.research.google.com' }),
            doit('Open Looker Studio', ['Open the link and sign in.', 'Accept the terms if it asks (it is free).', 'You will build your dashboard here in Level 4.'], { label: 'Open Looker Studio', url: 'https://lookerstudio.google.com' }),
            doit('Create your project repository', ['Sign in to GitHub (or sign up).', 'Create a new public repository named client-insight-kit.', 'Tick "Add a README file" and create it.'], { label: 'New GitHub repository', url: 'https://github.com/new' }),
            proof('Show your repository', 'Paste the link to your new repository.', ['A github.com link to a repository (not just your profile)', 'The repository has a README'], { hosts: ['github.com'], example: 'https://github.com/your-name/client-insight-kit' }),
          ] },
        ],
      },
      {
        key: 'talk-to-ai', title: 'Talk to AI like a data analyst', kind: 'steps', minutes: 35, points: 20,
        purpose: 'See the difference a clear prompt makes, and write the context card you will reuse all season.',
        whereYouAre: 'Your tools are ready. Most of your project is built with AI as a helper, so learn to brief it well.',
        youLeaveWith: ['Your context card, ready to paste into any AI'],
        nextUp: 'Level 1: create your client\'s data and get your first answers with SQL.',
        flow: [
          { name: 'Weak vs strong', steps: [
            prompt('Run a weak prompt', 'Send this. Notice how general the answer is.', 'How can data help a business?'),
            prompt('Run a strong prompt', 'Now send this one. Same AI, very different answer.', 'You are a data analyst for {{client}} in {{city}}.\nTheir problem: {{problem}}.\nThe one number they care about: {{kpi}}.\nList the 5 questions their data should answer first, and for each, the columns I would need.', { takeaway: 'Role + context + the exact output you want. That is most of prompting.' }),
          ] },
          { name: 'Context card', steps: [
            read('Your context card', 'Paste this at the start of any AI chat about your project:\n\nI am building a data project for {{client}} in {{city}}. Their problem: {{problem}}. Their main number: {{kpi}}. Their data: {{dataset}}. I use Google Sheets, SQL, Python in Colab and Looker Studio. Explain simply and give me steps I can follow.', { takeaway: 'Save it in your notes. You will paste it many times this season.' }),
            proof('Show your best AI answer', 'Paste the 5 questions the AI gave you from the strong prompt, with your own one-line note on which one matters most and why.', ['Five questions about {{client}}\'s data', 'Your own note on which matters most, and why'], { kind: 'text', minChars: 150 }),
          ] },
          ...THINK_W0.after,
        ],
      },
    ],
  },
  // ── Level 1 ───────────────────────────────────────────────────────────────────────────────────────────────
  {
    week: 1,
    title: 'Your client\'s data and first answers',
    subtitle: 'Create a realistic dataset for your client, load it, and answer their first questions with SQL.',
    words: [
      { term: 'Table', meaning: 'rows and columns, like one sheet.' },
      { term: 'Query', meaning: 'a question to the data, written in SQL.' },
      { term: 'GROUP BY', meaning: 'put rows into groups and count or add per group.' },
    ],
    getReady: [{ item: 'Your context card from Week 0' }, { item: 'Your Google Sheet open' }],
    classHours: 2,
    agenda: [{ title: 'Make the data', minutes: 30 }, { title: 'SQL you need, live', minutes: 60 }, { title: 'Break it, fix it', minutes: 20 }, { title: 'Questions', minutes: 10 }],
    activities: [
      {
        key: 'first-answers', title: 'First answers for your client', kind: 'steps', minutes: 105, points: 40,
        purpose: 'Get three answers your client would actually want, from data that looks like theirs.',
        whereYouAre: 'You have a niche, a client and tools. Now give the project its first real block: data and answers.',
        youLeaveWith: ['A 300-row dataset shaped like your client\'s', 'Three SQL answers with the queries'],
        nextUp: 'Level 2: the data is messy. You will clean it with Python.',
        flow: [
          ...THINK_W1.before,
          { name: 'Make the data', steps: [
            prompt('Ask AI for realistic data', 'Real clients rarely hand over data in week one, so start with data shaped exactly like theirs. You will swap in real data when you get it.', 'You are helping me build a data project for {{client}} in {{city}}.\nTheir data: {{dataset}}. Their main number: {{kpi}}.\nWrite Python for Google Colab that creates a realistic CSV with 300 rows for the last 90 days, with 6 to 8 columns that fit this business (include a date column and a column for {{kpi}}). Add a few realistic problems: 5 blank cells, 3 duplicate rows, one column with mixed spellings. Save it as client_data.csv and download it.'),
            doit('Run it and get your CSV', ['Paste the code into a new Colab cell and run it.', 'If it shows an error, paste the error back to the AI and ask for a fix.', 'Download client_data.csv to your laptop.', 'Import it into your Google Sheet (File → Import → Upload).'], { label: 'Open Colab', url: 'https://colab.research.google.com' }),
          ] },
          { name: 'Ask with SQL', steps: [
            doit('Load the data into SQL', ['Open SQLite Online.', 'Use File → Open (or Import) and choose client_data.csv.', 'Name the table client_data.', 'Run SELECT * FROM client_data LIMIT 5; to see it.'], { label: 'Open SQLite Online', url: 'https://sqliteonline.com' }),
            read('The four lines that answer most questions', 'Most business questions are the same shape: pick columns, filter rows, group, sort.', { code: 'SELECT column_a, COUNT(*) AS how_many, SUM(amount) AS total\nFROM client_data\nWHERE date >= \'2026-10-01\'\nGROUP BY column_a\nORDER BY total DESC;', takeaway: 'SELECT what, FROM where, WHERE which rows, GROUP BY per what.' }),
            prompt('Get your three questions as SQL', 'Let AI draft the queries, then run and check every one yourself.', 'My table client_data has these columns: [paste the first row of your sheet].\nWrite 3 SQLite queries that answer the questions {{client}} would ask first about {{kpi}}. Explain each in one line.'),
            read('Break it, then fix it', 'Run a query with GROUP BY but leave a column in SELECT that is not grouped or counted. Look at the odd result. Then fix it by grouping by that column or removing it.', { takeaway: 'Every column in SELECT is either grouped or summarised. If an answer looks odd, check that first.' }),
          ] },
          { name: 'Prove it', steps: [
            proof('Show your three answers', 'Paste each query and its result (copy the first rows), and one line on what it means for {{client}}.', ['Three SQL queries that run', 'The result of each', 'One line per answer in plain words for {{client}}'], { kind: 'text', minChars: 300 }),
          ] },
          ...THINK_W1.after,
        ],
      },
      task('First answers for your client', 'Your dataset and three answered questions'),
    ],
  },
  // ── Level 2 ───────────────────────────────────────────────────────────────────────────────────────────────
  {
    week: 2,
    title: 'Clean your client\'s data with Python',
    subtitle: 'Find every problem in the data and fix it in a Colab notebook, step by step.',
    words: [
      { term: 'pandas', meaning: 'the Python library for tables.' },
      { term: 'DataFrame', meaning: 'a table inside pandas.' },
      { term: 'Duplicate', meaning: 'the same row twice; it makes totals wrong.' },
    ],
    getReady: [{ item: 'client_data.csv from Level 1' }],
    classHours: 2,
    agenda: [{ title: 'Why clean data matters', minutes: 15 }, { title: 'pandas cleaning, live', minutes: 70 }, { title: 'Break it, fix it', minutes: 25 }, { title: 'Questions', minutes: 10 }],
    activities: [
      {
        key: 'clean-data', title: 'Clean data you can trust', kind: 'steps', minutes: 90, points: 40,
        purpose: 'A wrong total loses a client faster than no total. Clean the data before you build anything on it.',
        whereYouAre: 'You have answers, but they came from messy data. This block makes them trustworthy.',
        youLeaveWith: ['A cleaning notebook anyone can rerun', 'client_clean.csv'],
        nextUp: 'Level 3: make the weekly report write itself.',
        flow: [
          ...THINK_W2.before,
          { name: 'Load', steps: [
            read('Load the table', 'Upload client_data.csv to Colab (Files panel → Upload), then load it.', { code: 'import pandas as pd\ndf = pd.read_csv("client_data.csv")\ndf.info()\ndf.head()' }),
          ] },
          { name: 'Find the problems', steps: [
            read('Three checks, every time', 'Count blanks, count duplicates, and look at the unique values of every text column.', { code: 'print(df.isna().sum())\nprint("duplicates:", df.duplicated().sum())\nfor c in df.select_dtypes("object"):\n    print(c, df[c].unique()[:15])', takeaway: 'Blanks, duplicates, spellings. Check all three before you trust a number.' }),
            prompt('Ask AI to write the cleaning', 'Give the AI what you found, not the whole file.', '{{niche}}. I loaded client_data.csv in pandas. Here is what df.info(), the blank counts, duplicates and unique values show: [paste]. Write pandas code that fixes each problem, one step per cell, with a comment saying why. End by saving client_clean.csv.'),
          ] },
          { name: 'Fix and check', steps: [
            doit('Run and check each step', ['Run one cell at a time.', 'After each cell, rerun the three checks.', 'Write one comment per step on why you did it.', 'Download client_clean.csv.']),
            read('Break it, then fix it', 'Parse the date column without a format and look for dates that moved to the wrong month. Then give pd.to_datetime the exact format.', { code: 'df["date"] = pd.to_datetime(df["date"], format="%Y-%m-%d")', takeaway: 'Dates are the most common silent error. Always set the format.' }),
            proof('Share your notebook', 'In Colab, Share → Anyone with the link → Viewer. Paste the link.', ['A Colab link anyone can open', 'Each cleaning step has a comment saying why', 'It ends by saving client_clean.csv'], { hosts: ['colab.research.google.com', 'drive.google.com'] }),
          ] },
          ...THINK_W2.after,
        ],
      },
      task('Clean data you can trust', 'A rerunnable cleaning notebook and a clean dataset'),
    ],
  },
  // ── Level 3 ───────────────────────────────────────────────────────────────────────────────────────────────
  {
    week: 3,
    title: 'A weekly report that writes itself',
    subtitle: 'Turn your answers into one Python script that builds your client\'s weekly report, and keep it on GitHub.',
    words: [
      { term: 'Function', meaning: 'a named block of code you can run again with one line.' },
      { term: 'Commit', meaning: 'a saved version of your files on GitHub.' },
    ],
    getReady: [{ item: 'client_clean.csv' }, { item: 'Your GitHub repository' }],
    classHours: 2,
    agenda: [{ title: 'From notebook to script', minutes: 30 }, { title: 'The weekly report, live', minutes: 60 }, { title: 'Push to GitHub', minutes: 20 }, { title: 'Questions', minutes: 10 }],
    activities: [
      {
        key: 'weekly-report', title: 'Automate the weekly report', kind: 'steps', minutes: 105, points: 40,
        purpose: 'Clients pay for what saves them time every week. A report that writes itself is that.',
        whereYouAre: 'Your data is clean. Now the answers should arrive every week without you.',
        youLeaveWith: ['weekly_report.py on GitHub', 'A sample weekly report for {{client}}'],
        nextUp: 'Level 4: put {{kpi}} on a live dashboard.',
        flow: [
          ...THINK_W3.before,
          { name: 'Plan', steps: [
            read('What the report says', 'A weekly report has three parts: this week\'s {{kpi}} vs last week, the top 3 and bottom 3 by one column, and one line on what to do next.', { takeaway: 'Short beats complete. Your client reads it on a phone.' }),
          ] },
          { name: 'Build', steps: [
            prompt('Ask AI for the script', 'Use your context card first, then this.', 'Write a Python script weekly_report.py that reads client_clean.csv, compares the last 7 days with the 7 days before for {{kpi}}, lists the top 3 and bottom 3 by the most useful column, and writes report.md in simple English for {{client}}. Put each part in a function with a docstring.'),
            doit('Run it in Colab', ['Paste the script into a cell and run it.', 'Open report.md and read it as {{client}} would.', 'Fix anything that reads oddly; ask the AI if stuck.']),
            read('Break it, then fix it', 'Delete the last 7 days from the data and run again. Make the script say "not enough data for this week" instead of crashing.', { takeaway: 'Real data has gaps. A report that fails politely keeps the client\'s trust.' }),
          ] },
          { name: 'Ship', steps: [
            doit('Push to GitHub', ['In your repository, Add file → Upload files.', 'Upload weekly_report.py and report.md.', 'Write a commit message like "Weekly report v1" and commit.'], { label: 'Open GitHub', url: 'https://github.com' }),
            proof('Show the script on GitHub', 'Paste the link to weekly_report.py in your repository.', ['A github.com link to weekly_report.py', 'The script has functions with docstrings', 'report.md is in the repository too'], { hosts: ['github.com'] }),
          ] },
          ...THINK_W3.after,
        ],
      },
      task('A weekly report that writes itself', 'An automatic weekly report on GitHub'),
    ],
  },
  // ── Level 4 ───────────────────────────────────────────────────────────────────────────────────────────────
  {
    week: 4,
    title: 'A live dashboard for your client',
    subtitle: 'Build a one-page dashboard with your main number on top, share a live link, and write the insight.',
    words: [
      { term: 'Dashboard', meaning: 'one page of charts that answers the client\'s main questions at a glance.' },
      { term: 'Insight', meaning: 'What happened, so what, now what.' },
    ],
    getReady: [{ item: 'client_clean.csv in your Google Sheet' }],
    classHours: 2,
    agenda: [{ title: 'What a client looks at first', minutes: 20 }, { title: 'Looker Studio, live', minutes: 70 }, { title: 'Write the insight', minutes: 20 }, { title: 'Questions', minutes: 10 }],
    activities: [
      {
        key: 'live-dashboard', title: 'Build the live dashboard', kind: 'steps', minutes: 105, points: 40,
        purpose: 'A live link is the easiest thing to show a client, and the hardest thing to argue with.',
        whereYouAre: 'Clean data, a weekly report. Now make it visible on one page.',
        youLeaveWith: ['A live dashboard link', 'A three-line insight for {{client}}'],
        nextUp: 'Level 5: let {{client}} ask the data questions in plain words.',
        flow: [
          ...THINK_W4.before,
          { name: 'Build', steps: [
            doit('Connect your data', ['Put client_clean.csv into a new tab of your Google Sheet.', 'In Looker Studio: Create → Report → Google Sheets → choose that tab.', 'Name the report "{{client}} – dashboard".'], { label: 'Open Looker Studio', url: 'https://lookerstudio.google.com' }),
            check('The one-page layout', ['A scorecard for {{kpi}} at the top, with change vs the previous period', 'A time chart of {{kpi}} by day or week', 'A bar chart of the top items', 'A date filter', 'A title your client understands']),
          ] },
          { name: 'Share', steps: [
            doit('Share the live link', ['Share → Manage access → Anyone with the link can view.', 'Open the link in a private window to check it works.']),
            proof('Show the live dashboard', 'Paste the view link.', ['A lookerstudio.google.com link that opens without signing in', '{{kpi}} is on top'], { hosts: ['lookerstudio.google.com', 'datastudio.google.com'] }),
          ] },
          { name: 'Insight', steps: [
            proof('Write the insight', 'Three lines for {{client}}: What happened (with a number), So what (why it matters to them), Now what (one action).', ['A "What" line with a real number from your dashboard', 'A "So what" line about {{client}}', 'A "Now what" line with one clear action'], { kind: 'text', minChars: 120, takeaway: 'Clients buy the "Now what". The charts just make it believable.' }),
          ] },
          ...THINK_W4.after,
        ],
      },
      task('A live dashboard for your client', 'A live dashboard and a written insight'),
    ],
  },
  // ── Level 5 ───────────────────────────────────────────────────────────────────────────────────────────────
  {
    week: 5,
    title: 'An AI assistant and your first client conversations',
    subtitle: 'Let the data answer plain questions with AI, then take your kit to real people.',
    words: [
      { term: 'API key', meaning: 'a password that lets your code use an AI model. Never put it in your code.' },
      { term: 'System message', meaning: 'the instructions that tell the AI who it is and how to answer.' },
    ],
    getReady: [{ item: 'Your dashboard link' }, { item: 'A free Gemini API key from Google AI Studio' }],
    classHours: 2,
    agenda: [{ title: 'Ask-your-data assistant, live', minutes: 60 }, { title: 'Your offer and outreach', minutes: 40 }, { title: 'Questions', minutes: 20 }],
    activities: [
      {
        key: 'ai-assistant', title: 'Ask-your-data assistant', kind: 'steps', minutes: 95, points: 40,
        purpose: 'Owners do not read charts; they ask questions. Give {{client}} an assistant that answers from their own numbers.',
        whereYouAre: 'Data, report, dashboard. The last build block is an AI helper on top of them.',
        youLeaveWith: ['A Colab assistant that answers questions about client_clean.csv'],
        nextUp: 'Take your kit to five real people.',
        flow: [
          ...THINK_W5.before,
          { name: 'Set up', steps: [
            doit('Get a Gemini API key', ['Open Google AI Studio and sign in.', 'Create an API key.', 'In Colab, open the key icon (Secrets) and add GOOGLE_API_KEY with the key. Never paste it into a cell.'], { label: 'Open Google AI Studio', url: 'https://aistudio.google.com/apikey' }),
          ] },
          { name: 'Build', steps: [
            read('The assistant in a few lines', 'The AI gets a system message (who it is), a small summary of the data, and the owner\'s question.', { code: 'from google.colab import userdata\nfrom langchain_google_genai import ChatGoogleGenerativeAI\nfrom langchain.messages import SystemMessage, HumanMessage\n\nllm = ChatGoogleGenerativeAI(model="gemini-flash-latest", api_key=userdata.get("GOOGLE_API_KEY"))\nsummary = df.describe(include="all").to_string()[:4000]\nsystem = SystemMessage(f"You answer questions for {{client}} using only this data summary. If the data cannot answer, say so.\\n{summary}")\nprint(llm.invoke([system, HumanMessage("Which week had the best {{kpi}}?")]).text)', takeaway: 'The model only knows what you send it. Send a summary, not the whole file.' }),
            read('Break it, then fix it', 'Ask a follow-up like "and the week before?" in a new call. It forgets. Fix it by keeping a list of messages and sending the whole list each time.', { takeaway: 'Models do not remember. Memory is the history you send again.' }),
          ] },
          { name: 'Prove it', steps: [
            proof('Show three questions it answered', 'Paste three owner-style questions and the assistant\'s answers, and mark any answer that was wrong.', ['Three questions {{client}} would ask', 'The assistant\'s answers', 'A note on any wrong answer and why'], { kind: 'text', minChars: 250 }),
          ] },
          ...THINK_W5.after,
        ],
      },
      {
        key: 'first-client', title: 'Talk to five real people', kind: 'steps', minutes: 45, points: 40,
        purpose: 'A project becomes a business the day a real owner sees it.',
        whereYouAre: 'Your kit works. Now show it to the people you named in Week 0.',
        youLeaveWith: ['A one-line offer', 'Five conversations started'],
        nextUp: 'Level 6: ship the kit and demo it.',
        flow: [
          { name: 'Your offer', steps: [
            { kind: 'generate', title: 'Write your offer', body: 'One line and a price. Change it until you would say it out loud.', instruction: 'Write a one-line offer for {{client}} in {{city}} based on this solution: {{solution}}. Mention the weekly report, the live dashboard and the assistant in plain words, and a first-month price near {{price}}. Also write a short WhatsApp opening message (under 60 words) that asks for a 15-minute call, not a sale.', outputs: [
              { key: 'offer', label: 'Your one-line offer', long: true },
              { key: 'opening', label: 'Your opening message', long: true },
            ] },
          ] },
          { name: 'Reach out', steps: [
            read('Who to message', 'Start with the people you wrote in Week 0: {{reach}}. Then ask each one: "who else has this problem?"', { takeaway: 'Warm people first. A referral is worth ten cold messages.' }),
            doit('Send five messages', ['Send your opening message to five owners or managers, one at a time.', 'Attach or link your dashboard as the example.', 'Write down who you sent it to and the date.']),
            proof('Show your outreach', 'List the five people (first name and business type only, no phone numbers), the date, and any reply.', ['Five people, first name and business type only', 'The date each message was sent', 'Any replies, and your next step'], { kind: 'text', minChars: 150, takeaway: 'No reply is a reply too. Follow up once after three days.' }),
          ] },
        ],
      },
      task('An AI assistant and five conversations', 'A working assistant and your first outreach'),
    ],
  },
  // ── Level 6 ───────────────────────────────────────────────────────────────────────────────────────────────
  {
    week: 6,
    title: 'Ship it and Demo Day',
    subtitle: 'Turn your kit into a case study, record a demo, and present it.',
    words: [{ term: 'Case study', meaning: 'the story of a project: the problem, what you built, and the result.' }],
    getReady: [{ item: 'All your links: repository, notebook, dashboard' }],
    classHours: 3,
    agenda: [{ title: 'Case study, live', minutes: 40 }, { title: 'Demo Day', minutes: 120 }, { title: 'What next', minutes: 20 }],
    activities: [
      {
        key: 'ship-demo', title: 'Your case study and demo', kind: 'steps', minutes: 90, points: 50,
        purpose: 'The kit is built. Make it easy for the next client, or employer, to say yes.',
        whereYouAre: 'Six blocks done. This is the one people will see first.',
        youLeaveWith: ['A case study on GitHub', 'A 3-minute demo video', 'Your Demo Day slot'],
        nextUp: 'Send your case study to the five people from Level 5, and keep going.',
        flow: [
          ...THINK_W6.before,
          { name: 'Case study', steps: [
            prompt('Draft the README', 'Your repository README becomes the case study.', 'Write a README for my GitHub repository client-insight-kit. Sections: The client ({{client}}), The problem ({{problem}}), What I built (SQL answers, cleaning notebook, weekly report, live dashboard, AI assistant), Results (I will fill in numbers), How to run it, Links. Simple English, short paragraphs.'),
            doit('Publish it', ['Paste the README into your repository and add your real links and numbers.', 'Commit with the message "Case study".']),
          ] },
          { name: 'Demo', steps: [
            check('Your 3-minute demo', ['30 seconds: who the client is and their problem', '90 seconds: the dashboard and the assistant answering a question', '30 seconds: the weekly report', '30 seconds: your offer and price']),
            proof('Share your demo video', 'Record your screen with Loom, or upload to YouTube (unlisted) or Google Drive (anyone with the link). Paste the link.', ['A link that opens without signing in', 'About 3 minutes', 'Shows the dashboard and the assistant working'], { hosts: ['loom.com', 'youtube.com', 'youtu.be', 'drive.google.com'] }),
            proof('Share your case study', 'Paste the link to your repository README.', ['A github.com link to client-insight-kit', 'The README has the client, problem, what you built and links'], { hosts: ['github.com'] }),
          ] },
          ...THINK_W6.after,
        ],
      },
      task('Your final project and demo', 'A shipped kit, a case study and a demo'),
    ],
  },
];

// The step helpers build plain objects; checkPath (and the AC-9 test) validates the whole template against the schema.
export const SLN_PROJECT_PATH = { template: 'sln-da-real-project-v1', name: 'SLN Real Project Season', levels: LEVELS } as unknown as SeasonPathInput;

export const SLN_PROJECT_TASKS: TemplateTask[] = [
  { week: 1, title: 'First answers for your client', brief: 'Create a dataset shaped like your client\'s, load it into SQL, and answer three questions your client would ask first. Submit the queries, results and one plain line per answer.', levelCode: 'DA01_FUNDAMENTALS', activityIdx: 5 },
  { week: 2, title: 'Clean data you can trust', brief: 'Clean your client\'s dataset in a Colab notebook: blanks, duplicates, spellings, dates. One step per cell with a comment on why. Submit the shared notebook link and client_clean.csv.', levelCode: 'DA02_SQL', activityIdx: 5 },
  { week: 3, title: 'A weekly report that writes itself', brief: 'Write weekly_report.py that compares this week with last week for your main number and writes a short report for your client. Submit the GitHub link and a sample report.', levelCode: 'DA03_PYTHON_FUNDAMENTALS', activityIdx: 5 },
  { week: 4, title: 'A live dashboard for your client', brief: 'Build a one-page Looker Studio dashboard with your main number on top and share a live view link. Add a three-line insight: What, So what, Now what.', levelCode: 'DA04_PYTHON_ANALYTICS', activityIdx: 5 },
  { week: 5, title: 'An AI assistant and five conversations', brief: 'Build an ask-your-data assistant in Colab with the key kept in Colab Secrets, and show three answered questions. Send your offer to five real people and log the replies (first names only).', levelCode: 'DA05_POWER_BI', activityIdx: 5 },
  { week: 6, title: 'Your final project and demo', brief: 'Publish your case study README and a 3-minute demo video. Present at Demo Day.', levelCode: 'DA06_AI_FOR_ANALYTICS', activityIdx: 5 },
];
