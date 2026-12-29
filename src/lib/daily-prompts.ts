import { annualPrompt } from "./annual-curriculum";
// Curated, deterministic SMS curriculum. Never include the habit name or personal details.
// Each track has ten tailored milestones and shares the other twenty days.
import { namesSensitiveHabit } from "./parse";
import { toSmsText } from "./inbound";

const tailoredDays = [1,2,3,4,5,6,7,14,21,28] as const;
const tracks: Record<string, readonly string[]> = {
  "social-media": [
    "Pick one reason you want your attention back. Write it down where you'll see it tomorrow.",
    "Move distracting shortcuts off your home screen and turn off nonessential notifications.",
    "Choose one place where your phone stays out of reach, starting today.",
    "When you reach for your phone out of boredom, take a short walk or read a page instead.",
    "Set a time to contact someone directly. A real conversation beats a reflex.",
    "Make the first 30 minutes of your morning screen-free. Choose what you'll do instead.",
    "Notice what you had more time for this week. Put one of those things on next week's calendar.",
    "Plan one uninterrupted hour today for something you genuinely enjoy.",
    "Choose a boundary for your next unstructured evening. Make the alternative easy to start.",
    "Decide which digital boundaries you want to keep over the coming months. Write them down."
  ],
  "shopping": [
    "Write down what you would rather use your discretionary money for. Keep that goal visible.",
    "Remove saved payment details from tempting sites if you can do so without disrupting essentials.",
    "Unsubscribe from one promotional email list. Make the next unnecessary purchase less convenient.",
    "When something catches your eye, put it on a list instead of buying it. Review it tomorrow.",
    "Choose one free activity you enjoy and make time for it today.",
    "Before a nonessential purchase, ask whether it serves a need or a passing feeling.",
    "Review the discretionary purchases you avoided. Estimate only what you actually would have spent.",
    "Pick one trigger for an impulse decision. Plan a different response before it shows up.",
    "Set a clear rule for nonessential purchases next week. Keep bills and essentials separate.",
    "Choose one lasting spending boundary. Decide how you'll use the money you actually save."
  ],
  "streaming": [
    "Choose something meaningful to do with one part of your evening. Put it on the calendar.",
    "Turn off autoplay or remove one tempting shortcut. Give yourself a natural stopping point.",
    "Set out something enjoyable for tonight before you settle in: a book, a puzzle, or a project.",
    "Notice when you reach for the remote without a plan. Pause and decide what you actually want.",
    "Make a plan with someone for an evening this week, even if it's just a walk or a call.",
    "Give yourself a restful evening that doesn't require a screen. Keep it simple.",
    "Look back at the hours you made available this week. What was the best use of them?",
    "Plan an alternative for the next evening when you're tired and want an easy distraction.",
    "Choose a regular time for rest, connection, or a hobby. Protect it on your calendar.",
    "Write down what a deliberate evening looks like for you over the coming months."
  ],
  "alcohol": [
    "Write down your reason for starting. Keep it private or share it with someone you trust.",
    "Make a plan for your usual difficult hour. Choose an activity and someone you can contact.",
    "Decide what you'll say if someone offers you something you've chosen to avoid.",
    "Tell a trusted person what support would look like for you this week.",
    "Plan a social activity that fits your goal and gives you an easy way to leave if needed.",
    "Notice the situations that make your goal harder. Make one small change to your plans.",
    "Reflect on what felt different this week. Identify one helpful choice you can repeat.",
    "Look ahead at your next social event. Plan how to get support or leave if you need to.",
    "Choose a reliable person to check in with when a difficult day is coming.",
    "Decide what support and boundaries you want in place for the next month."
  ],
  "sugar": [
    "Choose a specific optional treat you want to change. Keep regular, satisfying meals in your day.",
    "Plan one enjoyable alternative for a usual treat time. Don't skip meals to compensate.",
    "Notice the situation that makes your chosen change hard, without judging yourself.",
    "Make sure you have satisfying food available when you're busy or away from home.",
    "Choose an enjoyable non-food activity for a moment when you want comfort or a break.",
    "If your plan isn't supporting your wellbeing, adjust it with a qualified professional.",
    "Reflect on whether your change is serving you. Keep nourishment and flexibility a priority.",
    "Plan ahead for a social meal. You can enjoy time with people without judging what you eat.",
    "Notice which routines help you feel well. Keep the ones that support regular meals.",
    "Choose a sustainable next step that supports your wellbeing, without rigid food rules."
  ],
  "junk-food": [
    "Choose one convenience routine you'd like to change. Keep regular, satisfying meals in your day.",
    "Pick an easy meal you enjoy that fits your schedule. Make the ingredients available.",
    "Plan what you'll eat on your busiest day so you're not left without a satisfying option.",
    "Notice whether stress, time, or convenience is driving the routine you're changing.",
    "Choose one simple meal to make or share with someone this week.",
    "Keep a practical option available for days when cooking isn't possible.",
    "Reflect on what made eating feel easier this week. Repeat one helpful routine.",
    "Plan for an upcoming busy day. Make sure you have enough food and a flexible backup.",
    "Choose one realistic routine you could keep even when life gets busy.",
    "Write down what makes meals easier and more enjoyable. Keep that as your next step."
  ],
  "porn": [
    "Write down what you want more room for in your life. Keep your reason somewhere private.",
    "Identify one setting where the old routine usually starts. Change one part of that setting.",
    "Keep devices out of a place where you tend to fall into the old routine, if practical.",
    "Plan what you'll do when you feel bored, lonely, or stressed. Pick one small action.",
    "Choose a way to connect with someone you trust today.",
    "Set up an evening routine that helps you unwind and get enough rest.",
    "Think about the situations you handled differently this week. What helped most?",
    "Choose one practical boundary for a situation you know is difficult.",
    "Practice asking for support without needing to share details you want to keep private.",
    "Decide which boundaries and supportive routines you want to keep next month."
  ],
  "nicotine": [
    "Write down your reason for starting and identify a trusted source of quit support.",
    "Identify the part of your usual routine where the urge is strongest. Plan a different activity.",
    "Choose a short, accessible activity you can do when a difficult moment arrives.",
    "Tell someone you trust how they can support you without pressure or judgment.",
    "Plan a different routine for your usual break today. Make it easy to follow.",
    "If you need more help, a clinician or free quitline can help you choose safe support.",
    "Reflect on what helped this week. Make that support easier to reach next week.",
    "Plan for a setting where others may not share your goal. Choose an exit and a contact.",
    "Make a list of supportive people or services you can reach before a difficult moment.",
    "Choose the routines and professional support you want to carry into the next month."
  ],
  "gambling": [
    "Write down what you want to protect. Reach out to trusted support if money or safety is at risk.",
    "Remove one tempting shortcut or promotional notification if you can do so safely.",
    "Plan a different activity during a time that usually pulls you into the old routine.",
    "Keep essential bills and spending separate. Ask a qualified adviser for help if needed.",
    "Choose a person you can contact before making a decision you might regret.",
    "Consider available account limits or exclusion tools and professional support.",
    "Reflect on what helped you avoid the old routine. Don't try to win back past losses.",
    "Plan ahead for an event that tends to trigger the old routine. Choose another activity.",
    "Keep support contact details somewhere easy to find. You don't have to manage this alone.",
    "Choose lasting boundaries and support for the next month. Protect essentials first."
  ]
};
const shared: readonly string[] = [
  "Write down one reason you want to make this change. Keep it somewhere private.",
  "Notice when the old routine starts. Change one small thing about that setting.",
  "Choose an alternative action that takes less than ten minutes. Have it ready.",
  "Tell someone you trust what kind of encouragement would help.",
  "Make your chosen alternative easy to start before a difficult moment arrives.",
  "Name one situation that is likely to test your goal. Plan your response now.",
  "Look back on this week. What helped you most? Keep that one thing.",
  "Choose a small activity that gives you something you value, and make time for it.",
  "Notice what happens just before an urge. You can learn from it without judging yourself.",
  "Practice waiting ten minutes before acting on a difficult impulse. Choose what to do meanwhile.",
  "Make one adjustment to your environment that supports your goal.",
  "Think about what you are making room for, not only what you're leaving behind.",
  "Plan your next difficult hour before it arrives. Keep the plan simple.",
  "Take stock of your progress. What is working, and what needs to change?",
  "Pick one person or activity that helps you feel connected. Make time for it today.",
  "Prepare a backup plan for a day when your usual routine falls apart.",
  "Make the next good choice easier. Put what you need within reach.",
  "Notice a small improvement you've experienced. Write it down for yourself.",
  "Choose a way to rest that supports your goal. Keep it realistic.",
  "Practice saying no to one optional thing that doesn't serve your priorities.",
  "Review the last three weeks. A hard day doesn't erase the choices that helped you.",
  "Think of a situation you handled well. What made the difference?",
  "Pick a realistic boundary that you can keep on a busy day.",
  "Use a few minutes today for something you've been putting off and genuinely value.",
  "Plan how to get back on track after an off-plan day. One next step is enough.",
  "Ask yourself what kind of support would help next week. Make a plan to get it.",
  "Choose one routine you want to preserve throughout the year.",
  "Think about your next month. Write down a practical boundary and a source of support.",
  "Review your original reason for starting. Decide what still matters to you.",
  "Look at what you've learned in your first month. Pick one next step that you can actually sustain."
];

/** Reject unsafe or oversized overrides before they reach a lock screen. */
export function safeDailyPrompt(body: string | null | undefined): string | undefined {
  if (!body) return undefined;
  const clean = body.replaceAll("{habit}", "this habit").trim();
  return clean && clean.length <= 175 && toSmsText(clean) === clean && !namesSensitiveHabit(clean)
    ? clean
    : undefined;
}

export function dailyPrompt(slug: string, day: number): string | undefined {
  if (!Number.isInteger(day) || day < 1 || day > 365) return undefined;
  if (day > shared.length) return safeDailyPrompt(annualPrompt(day));
  const index = (tailoredDays as readonly number[]).indexOf(day);
  const track = Object.prototype.hasOwnProperty.call(tracks, slug) ? tracks[slug] : undefined;
  return safeDailyPrompt(index >= 0 ? track?.[index] : undefined) ?? safeDailyPrompt(shared[day - 1]);
}
