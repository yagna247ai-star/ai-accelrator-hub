/**
 * Worked micro-niches for Week 0 "See your niche" (docs/HACKATHON_SEASON_PROJECT_SPEC.md AC-12). A participant can start from one,
 * change any line, and finalise it; the values then fill every later prompt. Each one is data-driven: one kind of small business,
 * one area, one number to improve, and data the owner already has. Pure module: used by the browser.
 */
export type NicheExample = { id: string; label: string; city: string; values: Record<'niche' | 'client' | 'problem' | 'why_you' | 'solution' | 'kpi' | 'dataset' | 'price', string> };

export const NICHE_EXAMPLES: NicheExample[] = [
  { id: 'dental-kukatpally', city: 'Hyderabad', label: '🦷 Dental clinics · Kukatpally, Hyderabad', values: {
    niche: 'Repeat-visit reports for 2-chair dental clinics in Kukatpally, Hyderabad',
    client: 'Smile Care, a 2-chair dental clinic in Kukatpally',
    problem: 'About 4 in 10 patients never come back for their 6-month check-up, and the clinic finds out months later',
    why_you: 'I did billing at a hospital for 3 years, and my cousin runs a dental clinic',
    solution: 'A weekly list of patients due for a check-up, and a live dashboard of repeat visits, built from the clinic billing sheet',
    kpi: 'repeat visits per month',
    dataset: 'the billing sheet: date, patient ID, treatment, bill amount, payment mode, doctor',
    price: '₹4,000 for the first month, then ₹1,500 a month' } },
  { id: 'pharmacy-vijayawada', city: 'Vijayawada', label: '💊 Medical shops · Vijayawada', values: {
    niche: 'Slow-stock and expiry alerts for medical shops in Vijayawada',
    client: 'Sri Sai Medicals, a single medical shop near Benz Circle, Vijayawada',
    problem: 'Medicines expire on the shelf because nobody sees which items have not sold in 60 days',
    why_you: 'I have worked in pharma distribution and know how shop owners order stock',
    solution: 'A weekly slow-stock and near-expiry list, and a dashboard of stock value by age, from the billing software export',
    kpi: 'expired stock in rupees per month',
    dataset: 'the billing software export: date, medicine, batch, expiry date, quantity sold, stock left, purchase price',
    price: '₹5,000 for setup, then ₹1,500 a month' } },
  { id: 'coaching-ameerpet', city: 'Hyderabad', label: '🎓 Coaching centres · Ameerpet, Hyderabad', values: {
    niche: 'Fee-collection dashboards for coaching centres in Ameerpet, Hyderabad',
    client: 'TechPath Academy, a 150-student IT coaching centre in Ameerpet',
    problem: 'Fees pile up unpaid because the office tracks instalments in a notebook and follows up late',
    why_you: 'I studied at an Ameerpet institute and still know the office staff at three of them',
    solution: 'A daily list of overdue instalments with phone numbers, and a dashboard of fees due by batch',
    kpi: 'fees overdue in rupees',
    dataset: 'the admissions sheet: student ID, batch, course fee, instalment dates, amounts paid, payment mode',
    price: '₹6,000 for the first project' } },
  { id: 'bakery-koramangala', city: 'Bengaluru', label: '🥐 Bakeries · Koramangala, Bengaluru', values: {
    niche: 'Daily sales and wastage reports for bakeries in Koramangala, Bengaluru',
    client: 'Crust & Crumb, a bakery with 2 outlets in Koramangala',
    problem: 'They bake the same amount every day, so 15% of items are thrown away on slow days',
    why_you: 'I worked in a food delivery company and understand daily sales patterns',
    solution: 'A daily sales-versus-baked report by item and weekday, with a suggested bake quantity for tomorrow',
    kpi: 'wastage in rupees per day',
    dataset: 'the POS export and the bake sheet: date, outlet, item, quantity baked, quantity sold, price',
    price: '₹5,000 for the first month' } },
  { id: 'salon-annanagar', city: 'Chennai', label: '💇 Salons · Anna Nagar, Chennai', values: {
    niche: 'Booking no-show tracking for salons in Anna Nagar, Chennai',
    client: 'Glow Studio, a 4-chair unisex salon in Anna Nagar',
    problem: 'One in five booked customers does not turn up, and weekend slots go empty',
    why_you: 'My sister runs a salon and I already manage her WhatsApp bookings',
    solution: 'A weekly no-show report by customer and time slot, and a reminder list for tomorrow’s bookings',
    kpi: 'no-shows per week',
    dataset: 'the booking sheet: date, time slot, customer phone, service, stylist, showed up yes or no, bill amount',
    price: '₹3,500 a month' } },
  { id: 'gym-pune', city: 'Pune', label: '🏋️ Gyms · Kothrud, Pune', values: {
    niche: 'Membership renewal reports for neighbourhood gyms in Kothrud, Pune',
    client: 'IronFit, a 300-member gym in Kothrud',
    problem: 'Members quietly stop coming two months before renewal, and most of them do not renew',
    why_you: 'I have trained at three gyms in Kothrud and know the owners',
    solution: 'A weekly at-risk list of members whose visits dropped, and a renewal dashboard by month',
    kpi: 'renewal rate per month',
    dataset: 'the attendance and membership sheets: member ID, join date, plan, renewal date, check-in dates',
    price: '₹4,000 for the first month, then ₹2,000 a month' } },
  { id: 'kirana-indore', city: 'Indore', label: '🛒 Kirana stores · Indore', values: {
    niche: 'Credit (udhaar) collection reports for kirana stores in Indore',
    client: 'Sharma General Store, a busy kirana store in Vijay Nagar, Indore',
    problem: 'Customer credit keeps growing and the owner does not know who owes what for how long',
    why_you: 'My father runs a kirana store and I keep his books',
    solution: 'A weekly list of customers with credit older than 30 days, and a dashboard of total credit over time',
    kpi: 'credit outstanding in rupees',
    dataset: 'the khata entries typed into a sheet: date, customer, amount given on credit, amount paid back',
    price: '₹2,500 a month' } },
  { id: 'textile-surat', city: 'Surat', label: '🧵 Textile wholesalers · Surat', values: {
    niche: 'Order and payment-delay reports for saree wholesalers in Surat',
    client: 'Laxmi Textiles, a saree wholesaler in Ring Road market, Surat',
    problem: 'Retailers pay late and the owner cannot see which buyers are always slow',
    why_you: 'I worked as an accountant in the Surat textile market for 4 years',
    solution: 'A weekly payment-delay report by buyer, and a dashboard of orders and dues by city',
    kpi: 'average days to get paid',
    dataset: 'the Tally export: invoice date, buyer, city, invoice amount, payment date, amount received',
    price: '₹8,000 for the first project' } },
  { id: 'restaurant-kochi', city: 'Kochi', label: '🍛 Restaurants · Kochi', values: {
    niche: 'Menu profit reports for family restaurants in Kochi',
    client: 'Malabar Kitchen, a 40-seat family restaurant in Edappally, Kochi',
    problem: 'The owner does not know which dishes sell a lot but make little profit',
    why_you: 'I managed a restaurant counter and know how kitchen costs work',
    solution: 'A monthly menu report of sales and profit per dish, and a dashboard of the top and bottom 10 dishes',
    kpi: 'profit per dish per month',
    dataset: 'the POS sales export and a sheet of dish costs: date, dish, quantity, price, cost per plate',
    price: '₹5,000 for the first month' } },
  { id: 'diagnostics-lucknow', city: 'Lucknow', label: '🧪 Diagnostic labs · Lucknow', values: {
    niche: 'Test-turnaround reports for small diagnostic labs in Lucknow',
    client: 'CarePlus Diagnostics, a pathology lab in Gomti Nagar, Lucknow',
    problem: 'Reports are late on busy days, and doctors stop referring patients',
    why_you: 'I worked as a lab technician and know where the delays happen',
    solution: 'A daily turnaround report by test and shift, and a dashboard of late reports by referring doctor',
    kpi: 'reports delivered late per week',
    dataset: 'the lab register: sample time, test, referring doctor, report ready time, delivered time',
    price: '₹6,000 for setup, then ₹2,000 a month' } },
  { id: 'tuition-jaipur', city: 'Jaipur', label: '📚 Home tuition agencies · Jaipur', values: {
    niche: 'Tutor-to-student matching reports for home tuition agencies in Jaipur',
    client: 'Gyan Tutors, a home tuition agency with 60 tutors in Jaipur',
    problem: 'Parents wait days for a tutor, and many go to another agency',
    why_you: 'I tutored for two agencies and saw how slowly they match',
    solution: 'A daily open-requests list by area and subject, and a dashboard of days to match',
    kpi: 'average days to match a tutor',
    dataset: 'the enquiry sheet: date, area, class, subject, tutor assigned, date assigned, fee',
    price: '₹4,000 for the first month' } },
  { id: 'auto-garage-nagpur', city: 'Nagpur', label: '🔧 Two-wheeler garages · Nagpur', values: {
    niche: 'Service-reminder reports for two-wheeler garages in Nagpur',
    client: 'Speed Auto Works, a two-wheeler service garage in Dharampeth, Nagpur',
    problem: 'Customers forget their next service and go to whichever garage is nearest',
    why_you: 'I ride with a bike club of 200 people and know the garage owners',
    solution: 'A weekly list of vehicles due for service with phone numbers, and a dashboard of repeat customers',
    kpi: 'repeat services per month',
    dataset: 'the job-card book typed into a sheet: date, vehicle number, model, km reading, work done, bill amount, phone',
    price: '₹3,000 a month' } },
];

/** How many examples show before "Show more". */
export const NICHE_FIRST = 5;

/** A prompt to find more data-driven micro-niches with any AI, from the participant's own Week 0 answers. */
export const MORE_NICHES_PROMPT = 'I live in {{city}}. I understand {{industry}}. People I can reach: {{reach}}.\n'
  + 'Suggest 5 data-driven micro-niches for a beginner data analyst in India. For each: one kind of small business in one area of my city, '
  + 'the one number the owner wants to improve, the data they already keep (a register, billing software, a sheet), a 6-week project I can build '
  + 'with Google Sheets, SQL, Python, Looker Studio and AI, and a first-project price in rupees. Put them in a table, best first.';

export const nicheExample = (id: string) => NICHE_EXAMPLES.find(x => x.id === id) ?? null;

/**
 * Worked answers for later generate steps (Level 5 "Write your offer"), built from the participant's own project values,
 * so "Use a worked example" fills lines that fit their niche. A key with no builder here gets no example button.
 */
export const OUTPUT_EXAMPLES: Record<string, (v: Record<string, string>) => string> = {
  offer: v => `Every Monday, ${v.client} gets a one-page report on ${v.kpi}, a live dashboard and an assistant that answers questions about their own data. ${v.price}.`,
  opening: v => `Hi, I help businesses like ${v.client} with a simple weekly report. Many owners tell me: ${lower(v.problem)}. I made a free sample report on ${v.kpi} for a business like yours. Can I show you in 10 minutes this week?`,
};
const lower = (x = '') => (x ? x[0].toLowerCase() + x.slice(1) : x);

/** Worked lines for every output of a generate step, or null if any output has no builder. */
export function workedOutputs(keys: string[], values: Record<string, string>): Record<string, string> | null {
  if (!keys.length || !keys.every(k => OUTPUT_EXAMPLES[k])) return null;
  return Object.fromEntries(keys.map(k => [k, OUTPUT_EXAMPLES[k](values).slice(0, 600)]));
}
