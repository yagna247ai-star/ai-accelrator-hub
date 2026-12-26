/**
 * Season path templates (docs/HACKATHON_SEASON_TEMPLATE_SPEC.md §2, §3.6). A template fills a season's path and,
 * for weeks that have no build task yet, its weekly tasks. Staff edit everything after applying it.
 * First template: the SLN Data Analytics season (decision S2). A blank six-level shape is offered for any other hackathon.
 */
import type { SeasonPathInput } from './seasonPathCore';
import { SLN_PROJECT_PATH, SLN_PROJECT_TASKS } from './seasonProjectTemplate';

export type TemplateTask = { week: number; title: string; brief: string; levelCode: string; activityIdx: number };
export type PathTemplate = { code: string; name: string; description: string; path: SeasonPathInput; tasks: TemplateTask[] };

const task = (week: number, title: string, youGet: string) => ({
  key: 'build-task', title, kind: 'task' as const, minutes: 90, points: 0,
  whatYouDo: 'Build this week\'s task and submit your proof. A reviewer checks it and you can fix and resubmit.',
  youGet, youLeaveWith: [youGet], stages: [],
});

const SLN_DA: SeasonPathInput = {
  template: 'sln-da-path-v1',
  name: 'SLN Data Season',
  levels: [
    {
      week: 1,
      title: 'Know your data and set up your tools',
      subtitle: 'See how the season works, learn the three shapes of data, and set up everything you need.',
      words: [
        { term: 'Dataset', meaning: 'a collection of related data, like one table of student visits.' },
        { term: 'Row', meaning: 'one record in a table, like one visit.' },
        { term: 'Column', meaning: 'one kind of fact about every row, like the visit date.' },
        { term: 'CSV', meaning: 'a plain text file of a table, one row per line, values separated by commas.' },
        { term: 'Insight', meaning: 'something true you found in the data that helps someone decide.' },
      ],
      getReady: [
        { item: 'Laptop charged' },
        { item: 'A Google account', why: 'You open the practice data in Google Sheets in Activity 2.' },
        { item: 'Notes app open', why: 'Write down every new word and question as you go.' },
      ],
      classHours: 2,
      agenda: [
        { title: 'How the six weeks work', minutes: 20 },
        { title: 'Data in every shape', minutes: 50 },
        { title: 'Set up your tools together', minutes: 50 },
      ],
      activities: [
        {
          key: 'how-it-works', title: 'How this season works', kind: 'cards', minutes: 15, points: 20,
          purpose: 'Know what happens each week, how points work and what you show on Demo Day, so nothing surprises you.',
          whatYouDo: 'Read each card and tap the gold button. Tap all of them to finish. There is no test.',
          youGet: 'a clear picture of the six weeks and how you earn points.',
          youLeaveWith: ['The weekly rhythm', 'How points and ranks work', 'What Demo Day asks of you'],
          stages: [
            { name: 'The season', cards: [
              { title: 'One Level each week', body: 'Each Sunday a new Level opens after the live class. It has a few short activities and one build task.', whatItIs: 'A Level is one week of the season.' },
              { title: 'Activities before the task', body: 'Activities teach you what the task needs. Do them in order the first time; you can come back any time.' },
              { title: 'The build task', body: 'Every Level ends with a task you build and submit as proof. A reviewer reads it and may ask for changes.' },
            ] },
            { name: 'Points', cards: [
              { title: 'You earn points for real work', body: 'Activities give a few points when you finish them. The build task gives the most, after review.' },
              { title: 'Points go to your ranks', body: 'Your points from Level 1 on count in this hackathon\'s ranks, so steady work each week matters more than one big push.' },
            ] },
            { name: 'Demo Day', cards: [
              { title: 'Show what you built', body: 'After the last Level you show your work in five minutes: the question, what you did, what you found.' },
              { title: 'Keep your proof', body: 'Save every task\'s proof as you go. Demo Day is easy when the pieces already exist.' },
            ] },
          ],
        },
        {
          key: 'data-shapes', title: 'Data in every shape', kind: 'cards', minutes: 20, points: 20,
          purpose: 'Real data arrives in three shapes. Knowing which one you have tells you which tool to use.',
          whatYouDo: 'Read each card and tap the gold button. Tap all of them to finish.',
          youGet: 'the three shapes of data and the words to describe a table.',
          youLeaveWith: ['Structured, semi-structured and unstructured data', 'Rows, columns and types'],
          stages: [
            { name: 'Shapes', cards: [
              { title: 'Structured data', body: 'Fixed rows and columns, like a spreadsheet of fees paid. SQL and spreadsheets read it directly.', whatItIs: 'Data that already fits a table.' },
              { title: 'Semi-structured data', body: 'Data with labels but no fixed table, like a JSON form submission with nested answers.', whatItIs: 'Data with tags or nesting that you flatten into rows.' },
              { title: 'Unstructured data', body: 'Free text, images or audio, like counsellor call notes. You turn it into fields before counting.', whatItIs: 'Data with no fields until you make them.' },
            ] },
            { name: 'Tables', cards: [
              { title: 'Rows and columns', body: 'A row is one thing (a student, a visit). A column is one fact about every row (name, date, amount).' },
              { title: 'Types matter', body: 'Numbers add up, dates sort in time, text is grouped. A number stored as text will not add up until you fix it.' },
              { title: 'One question first', body: 'Before touching data, write the question you want answered. It decides which columns you need.' },
            ] },
          ],
        },
        task(1, 'Week 1 task: your data inventory', 'a list of the data you have, its shape and one question for it.'),
      ],
    },
    {
      week: 2,
      title: 'Ask questions with SQL',
      subtitle: 'Read, filter, join and summarise tables, and check that your answers are right.',
      words: [
        { term: 'SELECT', meaning: 'choose the columns you want to see.' },
        { term: 'WHERE', meaning: 'keep only the rows that match a condition.' },
        { term: 'JOIN', meaning: 'put two tables together using a column they share.' },
        { term: 'GROUP BY', meaning: 'make one row per group, like one row per course.' },
        { term: 'NULL', meaning: 'an empty value. It is not zero and not an empty string.' },
      ],
      getReady: [
        { item: 'Open the free SQL practice site', why: 'You run every query in the browser, nothing to install.' },
        { item: 'Your Week 1 question', why: 'You answer it with SQL this week.' },
      ],
      classHours: 2,
      agenda: [
        { title: 'SQL in five moves', minutes: 60 },
        { title: 'Joins without surprises', minutes: 40 },
        { title: 'Check your answer', minutes: 20 },
      ],
      activities: [
        {
          key: 'sql-moves', title: 'SQL in five moves', kind: 'cards', minutes: 25, points: 20,
          purpose: 'Most analysis questions need only five SQL moves. Learn them in the order you will use them.',
          whatYouDo: 'Read each card and tap the gold button. Try each query on the practice site as you read.',
          youGet: 'the five SQL moves that answer most questions.',
          youLeaveWith: ['SELECT, WHERE and ORDER BY', 'JOIN', 'GROUP BY with COUNT, SUM and AVG'],
          stages: [
            { name: 'Read', cards: [
              { title: 'SELECT the columns', body: 'List only the columns your question needs. Fewer columns make the result easier to read and check.' },
              { title: 'WHERE keeps rows', body: 'WHERE filters rows before anything else happens. Test one condition at a time.' },
              { title: 'ORDER BY sorts', body: 'Sort the result so the answer is at the top. Add LIMIT to see only the first few rows.' },
            ] },
            { name: 'Combine', cards: [
              { title: 'JOIN two tables', body: 'Join on the column both tables share, like student_id. An INNER JOIN keeps only rows that match on both sides.', whatItIs: 'Putting tables side by side by a shared key.' },
              { title: 'LEFT JOIN keeps everyone', body: 'A LEFT JOIN keeps every row from the first table, even with no match. Use it to find who is missing.' },
            ] },
            { name: 'Summarise', cards: [
              { title: 'GROUP BY makes groups', body: 'GROUP BY course gives one row per course. Every other column must be summarised with COUNT, SUM or AVG.' },
              { title: 'HAVING filters groups', body: 'WHERE filters rows; HAVING filters groups after they are summed, like courses with more than 20 students.' },
            ] },
          ],
        },
        {
          key: 'sql-checks', title: 'Write queries that are right', kind: 'cards', minutes: 15, points: 20,
          purpose: 'A query that runs is not always right. Three quick checks catch most mistakes.',
          whatYouDo: 'Read each card and tap the gold button.',
          youGet: 'three checks that tell you when a query is wrong.',
          youLeaveWith: ['Row-count checks', 'NULL traps', 'Duplicate rows after a join'],
          stages: [
            { name: 'Checks', cards: [
              { title: 'Count the rows', body: 'Count rows before and after each step. If a join turns 200 students into 450 rows, something repeated.' },
              { title: 'Watch for NULL', body: 'NULL is not equal to anything, not even NULL. Use IS NULL, and remember COUNT(column) skips NULLs.' },
              { title: 'Check one case by hand', body: 'Pick one student and check their numbers by hand. If one is right, the logic is likely right.' },
            ] },
          ],
        },
        task(2, 'Week 2 task: answer your question with SQL', 'a working query that answers your question, and its checked result.'),
      ],
    },
    {
      week: 3,
      title: 'Python for data',
      subtitle: 'Write small Python programs that read data, decide and repeat, one step at a time.',
      words: [
        { term: 'Variable', meaning: 'a name that holds a value, like total = 0.' },
        { term: 'List', meaning: 'values in order, like [12, 15, 9].' },
        { term: 'Dictionary', meaning: 'values found by a key, like {"name": "Asha", "fee": 2000}.' },
        { term: 'Loop', meaning: 'repeat the same steps for every item.' },
        { term: 'Function', meaning: 'a named set of steps you can run again.' },
      ],
      getReady: [
        { item: 'Open Google Colab', why: 'You write and run Python in the browser.' },
        { item: 'A small CSV from Week 1', why: 'You read it with Python this week.' },
      ],
      classHours: 2,
      agenda: [
        { title: 'Python building blocks', minutes: 50 },
        { title: 'Read a file and loop over it', minutes: 40 },
        { title: 'Small steps, checked often', minutes: 30 },
      ],
      activities: [
        {
          key: 'python-blocks', title: 'Python building blocks', kind: 'cards', minutes: 20, points: 20,
          purpose: 'Five building blocks cover the Python you need for data work this season.',
          whatYouDo: 'Read each card and tap the gold button. Type each example in Colab and run it.',
          youGet: 'the five Python blocks you use with data.',
          youLeaveWith: ['Variables and types', 'Lists and dictionaries', 'If, loops and functions'],
          stages: [
            { name: 'Values', cards: [
              { title: 'Variables hold values', body: 'fee = 2000 stores a number. name = "Asha" stores text. Print them to see what they hold.' },
              { title: 'Lists and dictionaries', body: 'A list keeps values in order. A dictionary finds a value by its key. A table row is often a dictionary.' },
            ] },
            { name: 'Logic', cards: [
              { title: 'if decides', body: 'if fee > 1500: runs the indented lines only when the condition is true. Add else for the other case.' },
              { title: 'for repeats', body: 'for row in rows: runs the same lines for every row. Most data work is a loop over rows.' },
              { title: 'Functions name steps', body: 'def late_fee(days): wraps steps you use again. Give it a clear name and test it on one value.' },
            ] },
          ],
        },
        {
          key: 'small-steps', title: 'Think in small steps', kind: 'cards', minutes: 15, points: 20,
          purpose: 'Long programs fail in confusing ways. Small, checked steps keep you moving.',
          whatYouDo: 'Read each card and tap the gold button.',
          youGet: 'a way to write code that works the first time more often.',
          youLeaveWith: ['Plan in comments first', 'Run after every step', 'Read error messages calmly'],
          stages: [
            { name: 'Method', cards: [
              { title: 'Plan in comments', body: 'Write the steps as comments first: read the file, keep paid rows, add the fees. Then fill in code under each.' },
              { title: 'Run after each step', body: 'Print the result after every step. When something breaks, you know exactly which step did it.' },
              { title: 'Errors are directions', body: 'Read the last line of an error first. It names the problem and the line. Fix that one thing and run again.' },
            ] },
          ],
        },
        task(3, 'Week 3 task: a Python program for your data', 'a short program that reads your data and answers one question.'),
      ],
    },
    {
      week: 4,
      title: 'Clean and analyse with pandas',
      subtitle: 'Load a table, fix what is wrong with it, and answer questions in a few lines.',
      words: [
        { term: 'DataFrame', meaning: 'a table in pandas, with rows and named columns.' },
        { term: 'Missing value', meaning: 'an empty cell, shown as NaN in pandas.' },
        { term: 'Duplicate', meaning: 'a row that appears more than once.' },
        { term: 'Merge', meaning: 'the pandas version of a SQL JOIN.' },
      ],
      getReady: [
        { item: 'Colab notebook from Week 3' },
        { item: 'Your dataset, with its problems', why: 'Real data has gaps and repeats; that is what you fix this week.' },
      ],
      classHours: 2,
      agenda: [
        { title: 'Load and look', minutes: 30 },
        { title: 'The cleaning checklist', minutes: 50 },
        { title: 'Group, count and compare', minutes: 40 },
      ],
      activities: [
        {
          key: 'cleaning', title: 'The cleaning checklist', kind: 'cards', minutes: 20, points: 20,
          purpose: 'Most wrong answers come from dirty data. The same checklist works on every dataset.',
          whatYouDo: 'Read each card and tap the gold button.',
          youGet: 'a checklist you run on every new dataset.',
          youLeaveWith: ['Look before you clean', 'Fix missing values and duplicates', 'Fix types and labels'],
          stages: [
            { name: 'Look', cards: [
              { title: 'head, info and describe', body: 'head() shows the first rows, info() shows types and empty counts, describe() shows ranges. Look before changing anything.' },
            ] },
            { name: 'Fix', cards: [
              { title: 'Missing values', body: 'Decide per column: drop the row, fill a sensible value, or keep it and say so. Write down what you chose and why.' },
              { title: 'Duplicates', body: 'drop_duplicates() removes repeated rows. Check which columns make a row unique before you drop anything.' },
              { title: 'Types and labels', body: 'Turn dates into dates and numbers into numbers. Make labels consistent: "Hyd", "hyderabad" and "Hyderabad" are one city.' },
            ] },
          ],
        },
        {
          key: 'analyse', title: 'From question to answer', kind: 'cards', minutes: 15, points: 20,
          purpose: 'With clean data, most answers are a group, a count and a comparison.',
          whatYouDo: 'Read each card and tap the gold button.',
          youGet: 'the three pandas moves that answer most questions.',
          youLeaveWith: ['groupby and agg', 'Sorting and top-N', 'Comparing groups fairly'],
          stages: [
            { name: 'Answer', cards: [
              { title: 'groupby and agg', body: 'df.groupby("course")["fee"].sum() gives total fees per course. It is GROUP BY in one line.' },
              { title: 'Top and bottom', body: 'sort_values and head(5) show the top five. Always look at the bottom five too.' },
              { title: 'Compare fairly', body: 'Compare rates, not totals: drop-outs per 100 students, not drop-outs. A big course always has bigger totals.' },
            ] },
          ],
        },
        task(4, 'Week 4 task: a clean table and three answers', 'a cleaned dataset, the steps you took, and three answered questions.'),
      ],
    },
    {
      week: 5,
      title: 'Tell the story with a dashboard',
      subtitle: 'Turn your answers into a dashboard and a short insight someone can act on.',
      words: [
        { term: 'Measure', meaning: 'a number you calculate, like total fees.' },
        { term: 'Dimension', meaning: 'a way to slice a number, like by month or by course.' },
        { term: 'KPI', meaning: 'the one number that shows whether things are going well.' },
        { term: 'Star schema', meaning: 'one table of events in the middle, joined to tables that describe them.' },
      ],
      getReady: [
        { item: 'Power BI Desktop or Looker Studio open', why: 'Either works; use what your laptop runs.' },
        { item: 'Your clean table from Week 4' },
      ],
      classHours: 2,
      agenda: [
        { title: 'Pick the right chart', minutes: 40 },
        { title: 'Build a one-page dashboard', minutes: 50 },
        { title: 'Write the insight', minutes: 30 },
      ],
      activities: [
        {
          key: 'dashboard-rules', title: 'Dashboard design rules', kind: 'cards', minutes: 20, points: 20,
          purpose: 'A dashboard is read in seconds. A few rules decide whether it is understood.',
          whatYouDo: 'Read each card and tap the gold button.',
          youGet: 'rules for a dashboard people understand at a glance.',
          youLeaveWith: ['One KPI on top', 'The right chart for the question', 'Less, but clearer'],
          stages: [
            { name: 'Layout', cards: [
              { title: 'The KPI goes first', body: 'Put the one number that matters top left, large. Everything else explains it.' },
              { title: 'One question per chart', body: 'Give each chart a title that is the answer, like "Evening batches lose the most students".' },
            ] },
            { name: 'Charts', cards: [
              { title: 'Bars compare, lines show time', body: 'Use bars to compare groups and lines for change over time. Avoid pie charts with more than three slices.' },
              { title: 'Cut the clutter', body: 'Remove gridlines, 3D effects and extra colours. Use one colour, and a second only to highlight.' },
            ] },
          ],
        },
        {
          key: 'insight', title: 'Write the insight', kind: 'cards', minutes: 15, points: 20,
          purpose: 'The dashboard shows; the insight tells someone what to do next.',
          whatYouDo: 'Read each card and tap the gold button.',
          youGet: 'a three-line insight format you can use anywhere.',
          youLeaveWith: ['What, so what, now what'],
          stages: [
            { name: 'Insight', cards: [
              { title: 'What', body: 'State the finding with its number: "Evening batches lose 1 in 4 students by week three."' },
              { title: 'So what', body: 'Say why it matters: "That is about 40 students a term and their fees."' },
              { title: 'Now what', body: 'Suggest one action you could test: "Call evening students after their first missed class."' },
            ] },
          ],
        },
        task(5, 'Week 5 task: your dashboard and insight', 'a one-page dashboard and a three-line insight.'),
      ],
    },
    {
      week: 6,
      title: 'AI-assisted analysis and Demo Day',
      subtitle: 'Use AI to work faster without trusting it blindly, then prepare your five-minute demo.',
      words: [
        { term: 'Prompt', meaning: 'the message you type to the AI.' },
        { term: 'LLM', meaning: 'the kind of AI model behind ChatGPT and similar tools.' },
        { term: 'Hallucination', meaning: 'an answer the AI makes up and states as fact.' },
        { term: 'Context', meaning: 'the background you give the AI so it answers for your case.' },
      ],
      getReady: [
        { item: 'An AI assistant you can use', why: 'Any chat assistant works for this Level.' },
        { item: 'Your tasks from Weeks 1 to 5', why: 'Your demo is built from them.' },
      ],
      classHours: 2,
      agenda: [
        { title: 'Prompting for SQL and Python', minutes: 50 },
        { title: 'Check what AI gives you', minutes: 30 },
        { title: 'Demo rehearsal', minutes: 40 },
      ],
      activities: [
        {
          key: 'ai-prompting', title: 'Ask AI so it helps your analysis', kind: 'cards', minutes: 20, points: 20,
          purpose: 'AI writes SQL and Python quickly when you ask well, and confidently wrong when you do not.',
          whatYouDo: 'Read each card and tap the gold button.',
          youGet: 'a way to ask AI for code you can trust after checking.',
          youLeaveWith: ['Give context first', 'Ask for small pieces', 'Check every answer'],
          stages: [
            { name: 'Ask', cards: [
              { title: 'Give context first', body: 'Paste your column names and one sample row, and say what you want: "Total fees per course, highest first."' },
              { title: 'Ask for one step', body: 'Ask for one query or one function at a time. Small answers are easier to check.' },
            ] },
            { name: 'Check', cards: [
              { title: 'Run it and count', body: 'Run the code and use your Week 2 checks: row counts, NULLs, one case by hand.' },
              { title: 'Ask it to explain', body: 'Ask the AI to explain each line. If the explanation does not match what the code does, do not use it.' },
              { title: 'Keep an AI log', body: 'Note what you asked, what you used and what you changed. Reviewers and employers trust work they can trace.' },
            ] },
          ],
        },
        {
          key: 'demo-prep', title: 'Prepare your demo', kind: 'cards', minutes: 15, points: 20,
          purpose: 'Five minutes is short. A fixed outline keeps your demo clear and on time.',
          whatYouDo: 'Read each card and tap the gold button.',
          youGet: 'a five-minute demo outline.',
          youLeaveWith: ['The question', 'What you did', 'What you found and what to do'],
          stages: [
            { name: 'Outline', cards: [
              { title: 'Minute 1: the question', body: 'Who has the problem and what they need to decide. One sentence each.' },
              { title: 'Minutes 2 to 3: what you did', body: 'The data, the cleaning, the analysis. Show, do not read: one screen each.' },
              { title: 'Minutes 4 to 5: what you found', body: 'Your insight in What, So what, Now what. End with the one action you recommend.' },
            ] },
          ],
        },
        task(6, 'Week 6 task: your final project and demo', 'your finished project, an AI log and a five-minute demo.'),
      ],
    },
  ],
};

const BLANK: SeasonPathInput = {
  template: 'blank-path-v1',
  name: '',
  levels: Array.from({ length: 6 }, (_, i) => ({
    week: i + 1,
    title: `Level ${i + 1}`,
    subtitle: '',
    words: [],
    getReady: [],
    classHours: 2,
    agenda: [],
    activities: [
      {
        key: 'learn', title: 'Learn', kind: 'cards' as const, minutes: 15, points: 20,
        whatYouDo: 'Read each card and tap the gold button.', youGet: '', youLeaveWith: [],
        stages: [{ name: 'Learn', cards: [{ title: 'First card', body: 'Replace this text.' }] }],
      },
      task(i + 1, `Week ${i + 1} task`, 'this week\'s build task, reviewed.'),
    ],
  })),
};

export const PATH_TEMPLATES: PathTemplate[] = [
  {
    code: 'sln-da-real-project-v1',
    name: 'SLN real project season (recommended)',
    description: 'Week 0 finds each participant\'s niche and client; Levels 1–6 build one real project for that client by doing: SQL answers, clean data, an automatic report, a live dashboard, an AI assistant, outreach and Demo Day. AI-checked proof at every step.',
    path: SLN_PROJECT_PATH,
    tasks: SLN_PROJECT_TASKS,
  },
  {
    code: 'sln-da-path-v1',
    name: 'SLN Data Analytics season',
    description: 'Six Levels: data shapes, SQL, Python, pandas, dashboards, AI-assisted analysis and Demo Day. Each week has learning cards and one build task.',
    path: SLN_DA,
    tasks: [
      { week: 1, title: 'Your data inventory', brief: 'List the data you can use for your project: each source, its shape (structured, semi-structured or unstructured), its columns, and one question you want it to answer.', levelCode: 'DA01_FUNDAMENTALS', activityIdx: 5 },
      { week: 2, title: 'Answer your question with SQL', brief: 'Load your table into the SQL practice site and write the query that answers your Week 1 question. Show the query, the result and your three checks.', levelCode: 'DA02_SQL', activityIdx: 5 },
      { week: 3, title: 'A Python program for your data', brief: 'Write a short Python program in Colab that reads your CSV and answers one question. Plan it in comments first, and run after each step.', levelCode: 'DA03_PYTHON_FUNDAMENTALS', activityIdx: 5 },
      { week: 4, title: 'A clean table and three answers', brief: 'Clean your dataset in pandas using the checklist, write down each step and why, and answer three questions with groupby.', levelCode: 'DA04_PYTHON_ANALYTICS', activityIdx: 5 },
      { week: 5, title: 'Your dashboard and insight', brief: 'Build a one-page dashboard from your clean table, with the KPI on top, and write a three-line insight: What, So what, Now what.', levelCode: 'DA05_POWER_BI', activityIdx: 5 },
      { week: 6, title: 'Your final project and demo', brief: 'Bring your work together: the question, the data, the cleaning, the analysis, the dashboard and an AI log. Prepare your five-minute demo.', levelCode: 'DA06_AI_FOR_ANALYTICS', activityIdx: 5 },
    ],
  },
  {
    code: 'blank-path-v1',
    name: 'Blank six-level path',
    description: 'The same shape with placeholder content: six Levels, each with one cards activity and one build task. Use it for any new hackathon.',
    path: BLANK,
    tasks: [],
  },
];

export const pathTemplate = (code: string) => PATH_TEMPLATES.find(t => t.code === code) ?? null;
