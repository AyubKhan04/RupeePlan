// Week 7 text: voice, typing in your script, the first-visit tour and saving for a trip.
export const en7 = {
  voice: {
    speak: "Speak",
    sayAmount: "Say the amount",
    stop: "Stop",
    working: "Writing it down…",
    listening: "Listening… speak now",
    hint: "Speak instead of typing. Your browser asks for the microphone first.",
    denied: "Microphone is blocked. Allow it in your browser's address bar, or type instead.",
    noSpeech: "We didn't hear anything. Try again a little closer to the microphone.",
    failed: "Voice didn't work this time. Please type instead.",
    limit: "Voice has been used a lot today. Please type, or try again tomorrow.",
    read: "Read aloud",
    stopReading: "Stop reading",
    planLine: "{plan}: about {amount} after {years} years, from {invested} put in",
  },
  typing: {
    toggle: "Type in English letters and get {example} (word changes after a space)",
    example: "your language's script",
  },
  tour: {
    step: "Step {n} of {total}",
    skip: "Skip",
    back: "Back",
    next: "Next",
    done: "Let's start",
    steps: [
      { icon: "💬", title: "Answer a few short questions", body: "About 7 taps: your age group, how much and for how long. No name, phone or sign-up." },
      { icon: "📊", title: "See three plans side by side", body: "Safe, Balanced and Growth plans appear on the right and change as you answer. Every number shows how it was worked out." },
      { icon: "💾", title: "Keep it, print it, share it", body: "Save the plan on this computer, print it for your bank visit, or send it on WhatsApp. Nothing is stored about you." },
    ],
  },
  switchLang: {
    ask: "You're typing in {lang}. Switch the site to {lang}?",
    yes: "Yes, switch",
    no: "No, thanks",
  },
  saveTrip: {
    title: "Save for this trip",
    months: "Months until you travel",
    monthsValue: "{n} months",
    each: "Put aside {amount} a month",
    rd: "In a bank Recurring Deposit (RD) at about {rate}% a year. Any bank or post office can open one.",
    savings: "In your savings account (about {rate}% a year). For less than 6 months an RD isn't worth it.",
    result: "You pay in {paid} and get about {final} back ({interest} interest).",
    note: "Rounded up to the next ₹100 so you reach the goal. Rates vary by bank.",
  },
};
