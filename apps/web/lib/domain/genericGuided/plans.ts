/**
 * Plans for the lesson programs. The learner writes each program from its plan; no program is given to paste.
 * A plan says what the program must do, in order. It never shows the code and never shows the output.
 * Programs that only create practice data (make_*.py) and the data tables for SQL steps stay as they are.
 * Rewritten lessons are listed here as they are done; the rest still use the full program in code.ts.
 */
export const PLANS: Record<string, string[]> = {
  d12_py: [
    'Ask for the cash, card and UPI sales, one input() each. Turn every answer into a number with float().',
    'Add the three amounts to get the total.',
    'Print the total with two decimal places.',
    'If the total is zero, print “No sales today”. Otherwise print the cash share as a percentage with one decimal place: cash ÷ total × 100.',
  ],
  d13_py: [
    'Write a function grade(avg) that returns “A” for 85 and above, “B” for 70 and above, “C” for 50 and above, and “Fail” for anything lower. Check the highest band first.',
    'Loop over the averages 85, 84.9, 70, 50 and 49.5. Print each average with its grade.',
    'After the loop, set avg to 90 and fees_paid to False.',
    'A student is eligible only when the grade is not “Fail” and the fees are paid. Write that with and.',
    'Print one line: the average, whether the fees were paid, and “eligible” or “not eligible”.',
  ],
};
