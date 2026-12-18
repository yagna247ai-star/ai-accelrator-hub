/**
 * The design phase of the SLN real project season (docs/HACKATHON_SEASON_PROJECT_SPEC.md §2.6). Each Level gets one
 * "Design it first" activity, placed before that Level's build: the six-step system design method (clarify, numbers,
 * API and data, design, deep dive, bottlenecks) applied to the block the learner is about to build for their client,
 * with chain-of-thought prompts, a free Colab lab that shows the hidden trap, and an AI mock interview.
 * Generated from scratch labs; edit the text here, keep {{key}} only for Week 0 values.
 */
type Step = Record<string, unknown> & { kind: string; title: string };
const read = (title: string, body: string, extra: Partial<Step> = {}): Step => ({ kind: 'read', title, body, ...extra });
const doit = (title: string, instructions: string[], link?: { label: string; url: string }): Step => ({ kind: 'do', title, instructions, ...(link ? { link } : {}) });
const prompt = (title: string, body: string, text: string, extra: Partial<Step> = {}): Step => ({ kind: 'prompt', title, body, prompt: text, ...extra });
const proof = (title: string, body: string, checklist: string[], o: { kind?: 'link' | 'text'; hosts?: string[]; minChars?: number; takeaway?: string } = {}): Step => ({
  kind: 'proof', title, body, checklist, proofKind: o.kind ?? 'link', hosts: o.hosts ?? [], minChars: o.minChars ?? 20, ...(o.takeaway ? { takeaway: o.takeaway } : {}),
});

const COLAB = { label: 'Open Colab', url: 'https://colab.research.google.com' };
const COLAB_HOSTS = ['colab.research.google.com', 'drive.google.com', 'github.com'];

/** Chain-of-thought clarify: the AI reasons under fixed headings before it designs anything. */
export const clarifyCot = (part: string) => `You are a senior system designer coaching me. I am building ${part} for {{client}} in {{city}}. Their main number: {{kpi}}. Their data: {{dataset}}.
Do not design anything yet. Think step by step and show your reasoning under these headings:
1. Who uses it, and what are the 2 or 3 things it must do?
2. What is out of scope for a first version, and why?
3. Which numbers must I confirm (users, rows or actions per day, the busiest hour), and what is your best guess for each?
4. What must never be lost or wrong, and what can be a little late?
5. How fast must each action feel?
Then list the 5 questions I should ask the owner. Next to each, write how the answer would change the design.`;

/** The AI interviewer: one question at a time, a hint after each, a score on the four things interviewers judge. */
export const interviewer = (part: string, questions: string[]) => `Act as a system design interviewer. The question is: "Design ${part} for {{client}} in {{city}}."
Ask me these follow-up questions ONE AT A TIME and wait for my answer before the next:
${questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}
After each answer, think step by step about what I got right and what I missed, then give me one hint.
At the end, score me 1 to 5 on: handling a vague problem, technical depth, explaining clearly, and taking hints. One line of why for each.`;

const interviewProof = proof('Your interview answers', 'Paste your answers in your own words, and the score the AI gave you.', ['An answer to each question', 'Each answer says what it fixes and what it costs', 'The AI\'s score and one thing you will do better'], { kind: 'text', minChars: 300 });

const lab = (n: string, what: string, code: string, experiments: string[], shows: string[]) => ({ name: `Lab ${n}`, steps: [
  doit(`Open a notebook for Lab ${n}`, ['Open Colab and create a new notebook.', `Name it "Lab ${n} – {{client}}".`, 'Paste the lab code into the first cell next.'], COLAB),
  read(`Lab ${n} code`, what, { code }),
  doit('Experiments', experiments, COLAB),
  proof(`Share your Lab ${n} notebook`, 'In Colab: Share → Anyone with the link → Viewer. Run every cell first so the outputs show. Paste the link.', ['A Colab link anyone can open', ...shows], { hosts: COLAB_HOSTS }),
] });

const design = (key: string, title: string, o: { purpose: string; whereYouAre: string; youLeaveWith: string[]; nextUp: string; minutes?: number }, flow: unknown[]) => ({
  key, title, kind: 'steps' as const, minutes: o.minutes ?? 40, points: 30,
  purpose: o.purpose, whereYouAre: o.whereYouAre, youLeaveWith: o.youLeaveWith, nextUp: o.nextUp, flow,
});

// ── Week 0 ──────────────────────────────────────────────────────────────────────────────────────────────────
export const DESIGN_W0 = design('design-thinking', 'Think like a system designer', {
  purpose: 'Learn the six steps you will use before every build this season, and what interviewers and clients really judge.',
  whereYouAre: 'You have a niche and a client. Before you build anything, learn to design it on paper first.',
  youLeaveWith: ['The six steps', 'Five questions to ask {{client}}'],
  nextUp: 'Level 1: design the data store, then build it.',
  minutes: 25,
}, [
  { name: 'The method', steps: [
    read('What interviewers and clients judge', 'Not a perfect answer. Four habits: (1) you turn a vague ask into clear requirements, (2) you go deep on the part that matters, (3) you explain your thinking out loud, (4) you take a hint and change course.', { takeaway: 'A design is a set of choices, each with a cost. Say the cost.' }),
    read('The six steps', '1 Clarify: who uses it, what it must do, what is out of scope.\n2 Numbers: rough sizes (rows a day, users, the busy hour).\n3 API and data: the calls and the tables.\n4 Plain design: the simplest version that works.\n5 Deep dive: the one part that breaks first, and the fix.\n6 Bottlenecks: what fails at 10× and what you would watch.\n\nEvery Level this season starts with these six steps for the block you are about to build.', { takeaway: 'Design first, build second. Ten minutes on paper saves hours in code.' }),
  ] },
  { name: '1 Clarify', steps: [
    prompt('Chain-of-thought: clarify your whole project', 'The AI must reason under fixed headings before it suggests anything. Read its reasoning, not just the list at the end.', clarifyCot('a Client Insight Kit (data, weekly report, live dashboard and an AI assistant)')),
    proof('Your five questions for the owner', 'Paste the five questions you would ask {{client}}, each with one line on how the answer changes what you build.', ['Five questions for {{client}}', 'For each, how the answer changes the design', 'In your own words, not a copy of the AI'], { kind: 'text', minChars: 250, takeaway: 'Ask these on your first call with a real owner in Level 5.' }),
  ] },
]);

// ── Level 1: the data store (from the news-feed problem: count on write or on read) ─────────────────────────────
export const DESIGN_W1 = design('design-data', 'Design it first: the data store', {
  purpose: 'Decide what to store and when to add things up, before you write the first query.',
  whereYouAre: 'You are about to make {{client}}\'s data and ask it questions. First, size it and shape it.',
  youLeaveWith: ['Your numbers and tables on one page', 'Lab A: count on write or on read'],
  nextUp: 'Build it: make the data and get your first answers.',
}, [
  { name: '1 Clarify', steps: [
    prompt('Chain-of-thought: clarify', 'Reuse the Week 0 method on this block.', clarifyCot('the data store and first SQL answers')),
  ] },
  { name: '2–3 Numbers and tables', steps: [
    prompt('Chain-of-thought: estimate out loud', 'Make the AI show every multiplication, then check one line yourself with a calculator.', 'Think step by step and show each multiplication.\n{{client}} has [guess] customers or sales a day. Each row is about 200 bytes.\nWork out: rows a day, rows in 3 years, megabytes in 3 years, and how many times a day the owner and staff look at the numbers.\nThen say: is this read-heavy or write-heavy, and does it fit in Google Sheets (10 lakh cells), SQLite, or does it need a real database?\nLast, list the 2 or 3 tables I need, with columns and the key column for each.'),
    read('A worked check', 'A clinic with 60 visits a day: 60 × 365 × 3 ≈ 66,000 rows. At 200 bytes that is about 13 MB. Small.\nThe owner and 4 staff open the numbers 20 times a day: reads are low too.\nSo SQLite or Sheets is enough. Do not build for a million users you do not have.', { takeaway: 'Numbers stop you from over-building. Most small-business data fits on a laptop.' }),
  ] },
  { name: '4–5 Design and deep dive', steps: [
    read('Count on write or count on read?', 'On read: every time someone opens the numbers, add up all the rows. Simple, always right, slow when rows and opens grow.\nOn write: keep a running total per day; each new row adds to it once. Fast to open, but a late correction must update the saved total too, or it is wrong.\nBig feeds do both: on write for most things, on read for the few that change a lot.', { takeaway: 'Name what each choice fixes and what it costs.' }),
  ] },
  lab('A', 'Paste and run. 90 days of 2,000 sales a day, opened 300 times a day. It counts rows touched each way, then corrects one old sale.', "# Lab A: count on write or count on read? Your client's dashboard needs today's total.\nimport random\nrandom.seed(1)\nSALES_PER_DAY, OPENS_PER_DAY, DAYS = 2000, 300, 90\nrows = [(d, random.randint(100, 900)) for d in range(DAYS) for _ in range(SALES_PER_DAY)]\n\n# Way 1: on read. Every time the owner opens the dashboard, add up that day's rows.\nread_work = OPENS_PER_DAY * DAYS * SALES_PER_DAY\n# Way 2: on write. Keep a running total per day; each new sale adds to it once.\ntotals, write_work = {}, 0\nfor d, amount in rows:\n    totals[d] = totals.get(d, 0) + amount\n    write_work += 1\nprint(\"rows touched, on read :\", f\"{read_work:,}\")\nprint(\"rows touched, on write:\", f\"{write_work:,}\")\n\n# The trap: a sale from day 10 is corrected (refund) after its total was saved.\nday, old, new = 10, rows[10 * SALES_PER_DAY][1], 0\nrows[10 * SALES_PER_DAY] = (day, new)\ntrue_total = sum(a for d, a in rows if d == day)\nprint(\"saved total day 10:\", totals[day], \"| true total:\", true_total, \"| wrong by\", totals[day] - true_total)\n# Fix: a correction must also update the saved total (or recompute that one day).\ntotals[day] += new - old\nprint(\"after fixing the saved total:\", totals[day] == true_total)", ['Write down the two "rows touched" numbers.', 'Change OPENS_PER_DAY to 5. Which way wins now?', 'Comment out the fix line. How wrong is day 10?', 'In a text cell, write which way you will use for {{client}}, and why.'], ['Both "rows touched" numbers', 'The day-10 correction, before and after the fix', 'Your choice for {{client}} and why']),
  { name: '6 Bottlenecks and interview', steps: [
    prompt('AI mock interview', 'Answer in your own words. Short, clear answers score higher.', interviewer('the data store for the Client Insight Kit', ['{{client}} opens five more branches. What changes in your tables?', 'A refund arrives for a sale from last month. How does your total stay right?', 'Two staff upload the same day\'s file. What happens, and how do you stop double counting?'])),
    interviewProof,
  ] },
]);

// ── Level 2: the cleaning pipeline (reruns and duplicates) ───────────────────────────────────────────────────
export const DESIGN_W2 = design('design-cleaning', 'Design it first: a cleaning step you can rerun', {
  purpose: 'Make sure running the cleaning twice gives the same answer as running it once.',
  whereYouAre: 'Before you write cleaning code, decide what "clean" means for {{client}} and what happens on a rerun.',
  youLeaveWith: ['Your cleaning rules', 'An answer to the rerun question'],
  nextUp: 'Build it: clean the data in Colab.',
  minutes: 30,
}, [
  { name: '1 Clarify', steps: [
    prompt('Chain-of-thought: clarify', 'What must never be wrong in {{client}}\'s data?', clarifyCot('a data cleaning step')),
  ] },
  { name: '4–5 Design and deep dive', steps: [
    read('Plain design', 'Raw file in → checks (blanks, duplicates, spellings, dates) → fixes, one step each → clean file out. Never change the raw file; always write a new one.', { takeaway: 'Keep the raw data. Then any mistake can be undone by rerunning.' }),
    read('Deep dive: the rerun', 'If the same file is loaded twice and rows are only appended, every total doubles. The fix is a key: each row has an id (bill number, visit id) and a load replaces rows with the same key instead of adding them. Running it twice then gives the same result as once. That property has a name: idempotent.', { takeaway: 'Ask of every data step: what happens if it runs twice?' }),
  ] },
  { name: '6 Bottlenecks and interview', steps: [
    prompt('AI mock interview', 'Answer in your own words.', interviewer('a cleaning step for the Client Insight Kit', ['The same file is uploaded twice. Walk me through what your step does.', 'A row has no id. How do you find duplicates then, and what can go wrong?', 'The file grows to 50 lakh rows and Colab runs out of memory. What do you change?'])),
    interviewProof,
  ] },
]);

// ── Level 3: report delivery (from the notification problem: queues, retries, sent once) ─────────────────────────
export const DESIGN_W3 = design('design-delivery', 'Design it first: a report that arrives once', {
  purpose: 'A report that arrives twice, or never, costs trust. Design the delivery before you automate it.',
  whereYouAre: 'Your report will write itself. Next it must reach {{client}} every Monday, on WhatsApp or email, exactly when expected.',
  youLeaveWith: ['A delivery design with retries and a dead-letter list', 'Lab B: duplicates with and without an idempotency key'],
  nextUp: 'Build it: the weekly report script.',
}, [
  { name: '1 Clarify', steps: [
    prompt('Chain-of-thought: clarify', 'Who gets the report, on which channel, and what if it fails?', clarifyCot('a weekly report sent every Monday on WhatsApp or email')),
  ] },
  { name: '4–5 Design and deep dive', steps: [
    read('Plain design', 'Every Monday 8 am: build the report → put one job per owner in a queue → a sender takes each job and sends it → on failure, retry up to 3 times with a growing wait → after 3 failures, park it on a dead-letter list for a person to check.', { takeaway: 'A queue lets the sender fail and retry without losing the job.' }),
    read('Deep dive: why "exactly once" is a promise you cannot keep', 'If WhatsApp delivers the message but the reply is lost (a timeout), you cannot tell it arrived, so you retry and the owner gets it twice. Give each job a key like "owner-week-49"; skip any job whose key is already marked sent. That removes most duplicates. A few from timeouts stay, so say "at least once, almost never twice".', { takeaway: 'Retries cause duplicates. Keys remove most of them. Be honest about the rest.' }),
  ] },
  lab('B', 'Paste and run. 40 owners, a bug that queues 5 of them twice, and a provider that sometimes fails or times out after delivering.', "# Lab B: send the weekly report once, even when WhatsApp fails or times out.\nimport random\nrandom.seed(7)\nOWNERS = [f\"owner{i}\" for i in range(40)]\ndef provider(msg):\n    r = random.random()\n    if r < 0.15: return \"failed\"              # never delivered\n    if r < 0.25: return \"timeout\"             # delivered, but we never heard back\n    return \"ok\"\n\ndef run(use_key, max_tries=3):\n    delivered, sent_keys, dead = {}, set(), []\n    queue = [(o, f\"{o}-week-49\") for o in OWNERS] + [(o, f\"{o}-week-49\") for o in OWNERS[:5]]  # a bug queues 5 twice\n    for owner, key in queue:\n        if use_key and key in sent_keys:\n            continue                          # already sent this week's report: skip\n        for attempt in range(max_tries):\n            res = provider(owner)\n            if res in (\"ok\", \"timeout\"):\n                delivered[owner] = delivered.get(owner, 0) + 1\n            if res == \"ok\":\n                sent_keys.add(key); break\n        else:\n            dead.append(owner)                # after 3 tries, park it for a human\n    dupes = sum(n - 1 for n in delivered.values() if n > 1)\n    return len(delivered), dupes, len(dead)\nfor use_key in (False, True):\n    got, dupes, dead = run(use_key)\n    print(f\"idempotency key={use_key}: owners reached {got}/40, duplicates {dupes}, dead letters {dead}\")", ['Write down duplicates and dead letters, with and without the key.', 'Set the failure chance to 0. What is left?', 'Change max_tries to 1 and to 5. What happens to dead letters and duplicates?', 'In a text cell, explain the duplicates that the key cannot remove.'], ['Output with and without the idempotency key', 'Your max_tries experiment', 'Two lines on why exactly-once is not possible']),
  { name: '6 Bottlenecks and interview', steps: [
    prompt('AI mock interview', 'Answer in your own words.', interviewer('weekly report delivery', ['WhatsApp is down on Monday morning. What does the owner see, and when?', 'You grow to 2,000 owners and they all get the report at 8 am. What breaks first?', 'An owner says "stop sending these". Where does that rule live, and who checks it?'])),
    interviewProof,
  ] },
]);

// ── Level 4: the dashboard (from the short-link problem: a cache for a hot item) ─────────────────────────────────
export const DESIGN_W4 = design('design-dashboard', 'Design it first: a dashboard that stays fast', {
  purpose: 'Decide how fresh the numbers must be, and protect the data source when everyone opens the same page.',
  whereYouAre: 'Before you build the dashboard, decide how it gets its data and how old the numbers may be.',
  youLeaveWith: ['A freshness decision for {{kpi}}', 'Lab C: source reads with and without a cache'],
  nextUp: 'Build it: the live dashboard in Looker Studio.',
}, [
  { name: '1 Clarify', steps: [
    prompt('Chain-of-thought: clarify', 'Who opens it, when, and how fresh must {{kpi}} be?', clarifyCot('a live dashboard with {{kpi}} on top')),
  ] },
  { name: '4–5 Design and deep dive', steps: [
    read('Plain design', 'Sheet or database → dashboard tool → phone. Every open asks the source for the numbers.', { takeaway: 'Fine for one owner. Not fine when 30 managers open it at 9 am Monday.' }),
    read('Deep dive: the cache', 'Most opens are for the same page. Keep a copy of its numbers in memory for a set time (Looker Studio calls this data freshness). The first open reads the source; the rest read the copy. The cost: numbers can be as old as the cache time. Choose that time from the owner\'s answer to "how fresh must this be?"', { takeaway: 'A cache trades freshness for speed. The owner decides how much.' }),
  ] },
  lab('C', 'Paste and run. 300 opens in 30 minutes, most of them for the chain summary. It counts reads from the source with no cache, a 15-minute cache and a 60-minute cache.', "# Lab C: Monday 9 am, every branch manager opens the same dashboard. Does the sheet survive?\nimport random\nrandom.seed(2)\nVIEWS = 300\npages = [\"chain-summary\", \"branch-1\", \"branch-2\", \"branch-3\", \"branch-4\"]\nweights = [80, 5, 5, 5, 5]                       # most people open the summary\ndef run(use_cache, ttl_minutes=15):\n    cache, source_reads = {}, 0\n    for i in range(VIEWS):\n        minute = i // 10                          # 300 views over 30 minutes\n        page = random.choices(pages, weights)[0]\n        hit = cache.get(page)\n        if use_cache and hit and minute - hit[1] < ttl_minutes:\n            continue                              # served from memory\n        source_reads += 1                         # ask the sheet / database\n        cache[page] = (\"data\", minute)\n    return source_reads\nprint(\"source reads, no cache:\", run(False))\nprint(\"source reads, cache 15 min:\", run(True))\nprint(\"source reads, cache 60 min:\", run(True, 60))\n# The trap: with a 60-minute cache, a sale at 9:05 does not show until 10:00.", ['Write down the three "source reads" numbers.', 'Change the weights to [20, 20, 20, 20, 20]. What changes, and why?', 'Pick the cache time you would use for {{client}}, and say why in one line.', 'Find the data freshness setting in Looker Studio and note what you set it to.'], ['All three "source reads" numbers', 'Your cache time for {{client}} and why']),
  { name: '6 Bottlenecks and interview', steps: [
    prompt('AI mock interview', 'Answer in your own words.', interviewer('a live dashboard', ['The owner sees yesterday\'s number at 10 am and calls you. What happened?', 'The sheet hits its size limit. What do you move to, and what changes in the dashboard?', 'A manager should see only their branch. Where do you enforce that?'])),
    interviewProof,
  ] },
]);

// ── Level 5: the assistant (from the rate-limiter problem: fair use and cost) ────────────────────────────────────
export const DESIGN_W5 = design('design-assistant', 'Design it first: a fair-use limit for the assistant', {
  purpose: 'Every AI answer costs money. Stop one person, or one script, from spending the whole budget.',
  whereYouAre: 'Before you build the ask-your-data assistant, decide who may ask how much, and what they see when they hit the limit.',
  youLeaveWith: ['A fair-use rule for {{client}}', 'Lab D: token bucket vs fixed window'],
  nextUp: 'Build it: the ask-your-data assistant.',
}, [
  { name: '1 Clarify', steps: [
    prompt('Chain-of-thought: clarify', 'Who asks, how often, and what does each answer cost?', clarifyCot('an AI assistant that answers questions about the data')),
  ] },
  { name: '2–3 Numbers', steps: [
    prompt('Chain-of-thought: estimate the cost', 'Show every step.', 'Think step by step and show each multiplication.\n{{client}} has [guess] staff. Each asks [guess] questions a day. Each answer uses about 2,000 tokens. Assume ₹0.40 per answer.\nWork out the cost per day and per month. Then work out the cost if one script asks 10,000 questions in an hour.\nLast, suggest a per-person limit that is fair for real staff and stops the script.'),
  ] },
  { name: '4–5 Design and deep dive', steps: [
    read('Deep dive: how to count', 'Fixed window: up to 10 a minute, the count resets on the minute. Simple, but 10 at 0:59 and 10 at 1:00 means 20 in two seconds.\nToken bucket: each person has a bucket of 10 tokens that refills at 10 a minute; each question takes one. Bursts are capped and steady use is fine.\nWhen the limit is hit, answer "429: try again in N seconds", not silence.', { takeaway: 'Keep the counts in one shared place, or two servers each allow the full limit.' }),
  ] },
  lab('D', 'Paste and run. 15 questions in 3 seconds through a token bucket, then a burst of 20 across a minute boundary through both methods.', "# Lab D: a fair-use limit for the ask-your-data assistant, so one user cannot burn the AI budget.\nclass TokenBucket:\n    def __init__(self, capacity, per_minute):\n        self.capacity, self.rate = capacity, per_minute / 60\n        self.tokens, self.last = capacity, 0.0\n    def allow(self, now):\n        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)\n        self.last = now\n        if self.tokens >= 1:\n            self.tokens -= 1\n            return True, 0\n        return False, round((1 - self.tokens) / self.rate, 1)\nb = TokenBucket(capacity=10, per_minute=10)\nfor i in range(15):\n    ok, wait = b.allow(now=i * 0.2)               # 15 questions in 3 seconds\n    print(i + 1, \"answered\" if ok else f\"429 try again in {wait}s\")\n\n# The trap: a fixed window (reset every minute) lets a burst through twice at the boundary.\ndef fixed_window(times, limit=10):\n    counts, ok = {}, 0\n    for t in times:\n        w = int(t // 60)\n        if counts.get(w, 0) < limit:\n            counts[w] = counts.get(w, 0) + 1; ok += 1\n    return ok\nburst = [59 + i * 0.1 for i in range(20)]          # 20 questions from 0:59 to 1:01\nbucket = TokenBucket(10, 10); bucket.last = 59\nprint(\"fixed window let through:\", fixed_window(burst), \"of 20\")\nprint(\"token bucket let through:\", sum(bucket.allow(t)[0] for t in burst), \"of 20\")\nprint(\"AI cost per question ₹0.40 → a script asking 10,000 times costs ₹\", 10000 * 0.40)", ['Write down how many of the 15 were answered and the retry time.', 'Make capacity 3 but keep 10 a minute. What changes for a burst?', 'Make two buckets for the same person (two servers) and alternate 20 questions between them. How many get through?', 'In a text cell, write the limit you will use for {{client}}\'s assistant.'], ['The 429 lines and the retry times', 'The fixed-window leak vs the token bucket', 'Your limit for {{client}}']),
  { name: '6 Bottlenecks and interview', steps: [
    prompt('AI mock interview', 'Answer in your own words.', interviewer('a fair-use limit for an AI assistant', ['The limit store goes down. Do you let every question through, or block them all? Why?', 'The owner wants no limit for themselves. How?', 'The AI provider limits you too. What does a user see when that happens?'])),
    interviewProof,
  ] },
]);

// ── Level 6: the whole system and a full mock interview ──────────────────────────────────────────────────────
export const DESIGN_W6 = design('design-whole', 'Your whole system, and a full design interview', {
  purpose: 'Show the kit as one designed system, and practise explaining it the way an interviewer or a client will ask.',
  whereYouAre: 'All five blocks are built. Put the design on one page before your case study and demo.',
  youLeaveWith: ['DESIGN.md in your repository', 'A full AI mock interview and your score'],
  nextUp: 'Write your case study and record your demo.',
  minutes: 60,
}, [
  { name: 'One page', steps: [
    prompt('Chain-of-thought: the design doc', 'Give the AI your real choices from Levels 1–5. It drafts; you correct.', 'Think step by step. Write DESIGN.md for my Client Insight Kit for {{client}} in {{city}}.\nMy choices: data store [count on write or on read, and why]; cleaning [how reruns stay safe]; report delivery [queue, retries, key]; dashboard [cache time and why]; assistant [fair-use limit].\nSections: Requirements, Numbers, Diagram (as a list of boxes and arrows), One line per part: what it fixes and what it costs, The first bottleneck at 10× and how I would see it coming. Simple English.'),
    doit('Draw and publish it', ['Draw the boxes and arrows in Excalidraw and export a PNG.', 'Add DESIGN.md and the PNG to your client-insight-kit repository.', 'Link DESIGN.md from your README.'], { label: 'Open Excalidraw', url: 'https://excalidraw.com' }),
    proof('Show DESIGN.md', 'Paste the link to DESIGN.md on GitHub.', ['A github.com link to DESIGN.md', 'It has a diagram', 'Each part says what it fixes and what it costs', 'It names the first bottleneck'], { hosts: ['github.com'] }),
  ] },
  { name: 'Full interview', steps: [
    prompt('AI mock interview: 45 minutes', 'Do this like the real thing: out loud, then type your answer.', interviewer('a data insight system for a small business', ['Clarify: what would you ask me before designing?', 'Estimate: how much data and how many reads a day?', 'Walk me through the plain design.', 'Which part breaks first at 10×, and what is your fix?', 'The report was sent twice to an owner. Why, and what did you do about it?', 'How do you keep the AI assistant\'s cost under control?'])),
    interviewProof,
  ] },
]);
